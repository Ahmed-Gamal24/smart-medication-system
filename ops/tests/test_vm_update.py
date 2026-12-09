"""Deployment gates must reject stale backups and preserve existing-host boundaries."""
import importlib.util
import hashlib
import json
from pathlib import Path
import sys
import unittest
import tempfile
from contextlib import ExitStack
from types import SimpleNamespace
from unittest.mock import patch

AZURE = Path(__file__).resolve().parents[1] / 'azure'
sys.path.insert(0, str(AZURE))
import vm_update
sys.path.remove(str(AZURE))

spec = importlib.util.spec_from_file_location('vm_apply_update', AZURE / 'vm_apply_update.py')
engine = importlib.util.module_from_spec(spec)
spec.loader.exec_module(engine)

catalog_spec = importlib.util.spec_from_file_location('vm_apply_directory', AZURE / 'vm_apply_directory.py')
catalog_engine = importlib.util.module_from_spec(catalog_spec)
catalog_spec.loader.exec_module(catalog_engine)


class OperatorCredentialTest(unittest.TestCase):
    def test_compose_quoted_literal_dollars_are_decoded_without_shell_execution(self):
        literal = 'dollar$value"\\with spaces'
        text = 'OTHER=retained\nMIGRATION_DB_PASSWORD=' + json.dumps(literal).replace('$', '$$') + '\n'
        self.assertEqual(catalog_engine.dotenv_value(text, 'MIGRATION_DB_PASSWORD'), literal)

    def test_missing_or_duplicate_credentials_are_refused(self):
        for text in ['', 'OTHER=not-a-password\n', 'KEY=first\nKEY=second\n']:
            with self.subTest(text=text), self.assertRaises(ValueError):
                catalog_engine.dotenv_value(text, 'KEY')


class BackupGateTest(unittest.TestCase):
    def proof(self):
        return {'origin': 'https://example.test', 'encryptionKeyRetained': True,
                'restoreChecks': {'latestMigration': 18, 'failedMigrations': 0}}

    def test_recent_restored_backup_is_accepted(self):
        vm_update.backup_gate(self.proof(), 'https://example.test', 18, 100, 200)

    def test_stale_future_other_origin_or_other_schema_is_refused(self):
        cases = [({}, 'https://example.test', 18, 100, 200),
                 (self.proof(), 'https://elsewhere.test', 18, 100, 200),
                 (self.proof(), 'https://example.test', 19, 100, 200),
                 (self.proof(), 'https://example.test', 18, 100, 3701),
                 (self.proof(), 'https://example.test', 18, 201, 200)]
        for args in cases:
            with self.subTest(args=args), self.assertRaises(ValueError):
                vm_update.backup_gate(*args)

    def test_failed_migration_or_missing_key_cannot_pass(self):
        data = self.proof()
        data['restoreChecks']['failedMigrations'] = 1
        with self.assertRaises(ValueError):
            vm_update.backup_gate(data, 'https://example.test', 18, 100, 200)
        data = self.proof()
        data['encryptionKeyRetained'] = False
        with self.assertRaises(ValueError):
            vm_update.backup_gate(data, 'https://example.test', 18, 100, 200)


class AtomicConfigurationTest(unittest.TestCase):
    def test_install_replaces_configuration_and_restricts_permissions(self):
        import tempfile
        with tempfile.TemporaryDirectory() as directory:
            source, target = Path(directory) / 'source', Path(directory) / 'app.env'
            source.write_text('NEW=value\n')
            target.write_text('OLD=value\n')
            engine.install(source, target)
            self.assertEqual(target.read_text(), 'NEW=value\n')
            self.assertEqual(target.stat().st_mode & 0o777, 0o600)
            self.assertFalse(target.with_name('app.env.updating').exists())

    def test_unprivileged_execution_cannot_touch_the_host(self):
        with patch.object(engine.os, 'geteuid', return_value=1000), \
                self.assertRaisesRegex(SystemExit, 'Root execution'):
            engine.main()


class ExistingHostUpdateTest(unittest.TestCase):
    def fixture(self, folder):
        root = Path(folder)
        release = root / 'releases' / 'candidate'
        release.mkdir(parents=True)
        old = {'revision': 'a' * 40, 'javaImage': 'eclipse-temurin@sha256:' + '1' * 64,
               'appImage': 'dawak-backend:old'}
        (root / 'release.json').write_text(json.dumps(old))
        (root / '.env').write_text('APP_IMAGE=dawak-backend:old\nPOSTGRES_IMAGE=unchanged\n')
        (root / 'app.env').write_text('EXISTING_SECRET=retained\n')
        (root / 'last-backup-name.txt').write_text('verified-backup.age\n')
        (root / 'last-backup.tar.age').write_bytes(b'verified encrypted archive')
        (release / 'app.jar').write_bytes(b'candidate jar')
        (release / 'Dockerfile').write_text('FROM pinned-base\nCOPY app.jar /app.jar\n')
        proposal = {'expectedCurrentRevision': 'a' * 40, 'revision': 'b' * 40,
                    'jarSha256': hashlib.sha256(b'candidate jar').hexdigest(),
                    'releaseId': 'candidate', 'fromMigration': 18, 'toMigration': 19,
                    'backup': {'name': 'verified-backup.age',
                               'sha256': hashlib.sha256(b'verified encrypted archive').hexdigest()}}
        (release / 'proposal.json').write_text(json.dumps(proposal))
        return root, release

    def run_engine(self, root, release, readiness):
        with ExitStack() as stack:
            stack.enter_context(patch.object(engine, 'ROOT', root))
            stack.enter_context(patch.object(engine.shutil, 'disk_usage', return_value=SimpleNamespace(free=3 * 1024**3)))
            stack.enter_context(patch.object(engine.os, 'geteuid', return_value=0))
            stack.enter_context(patch.object(engine.sys, 'argv', ['apply.py', str(release)]))
            stack.enter_context(patch.object(engine, 'database_state', side_effect=[
                {'latest': 18, 'failed': 0}, {'latest': 19, 'failed': 0}]))
            stack.enter_context(patch.object(engine, 'wait_ready', side_effect=readiness))
            calls = stack.enter_context(patch.object(engine, 'command', return_value='build or compose output'))
            engine.main()
            return calls

    def test_success_recreates_only_app_and_retains_secrets_and_old_configuration(self):
        with tempfile.TemporaryDirectory() as folder:
            root, release = self.fixture(folder)
            calls = self.run_engine(root, release, [None])
            self.assertEqual(json.loads((root / 'release.json').read_text())['revision'], 'b' * 40)
            self.assertEqual((root / 'app.env').read_text(), 'EXISTING_SECRET=retained\n')
            self.assertIn('APP_IMAGE=dawak-backend:candidate', (root / '.env').read_text())
            self.assertIn('APP_IMAGE=dawak-backend:old', (release / 'previous-env').read_text())
            self.assertEqual(calls.call_args_list[-1].args,
                             ('docker', 'compose', 'up', '-d', '--no-deps', 'app'))
            self.assertEqual(calls.call_count, 2)
            self.assertFalse((release / 'runtime-image').exists())

    def test_failed_health_restores_old_app_and_configuration_without_touching_database(self):
        with tempfile.TemporaryDirectory() as folder:
            root, release = self.fixture(folder)
            original = {name: (root / name).read_bytes() for name in ['.env', 'app.env', 'release.json']}
            with self.assertRaisesRegex(RuntimeError, 'health failed'):
                self.run_engine(root, release, [RuntimeError('health failed'), None])
            for name, content in original.items():
                self.assertEqual((root / name).read_bytes(), content)
            self.assertFalse((root / 'app.jar').exists())


if __name__ == '__main__':
    unittest.main()
