"""Preparation must protect deployment secrets and target the selected infrastructure."""
import contextlib
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import stat
import tempfile
import unittest
from unittest.mock import patch


class AzurePreparationTest(unittest.TestCase):
    def test_selected_target_and_private_inputs_cannot_be_overwritten(self):
        source = Path(__file__).resolve().parents[1] / 'azure/prepare.py'
        spec = importlib.util.spec_from_file_location('azure_prepare', source)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        mail = {'MAIL_HOST': 'smtp.example.org', 'MAIL_PORT': '587',
                'MAIL_USERNAME': 'owner@example.org', 'MAIL_PASSWORD': 'synthetic-test-only',
                'MAIL_FROM': 'owner@example.org'}
        for args, strategy, region, parameters in [
            (['prepare.py', '--vm'], 'vm-containers', 'belgiumcentral', 'vm-parameters.json'),
            (['prepare.py'], 'app-service', 'francecentral', 'parameters.json'),
        ]:
            with self.subTest(strategy=strategy), tempfile.TemporaryDirectory() as temporary:
                private = Path(temporary) / 'deployment'
                with patch.object(module, 'PRIVATE', private), patch('sys.argv', args), \
                     patch.object(module, 'read_env', return_value=mail), \
                     patch.object(module.urllib.request, 'urlopen',
                                  return_value=io.BytesIO(b'203.0.113.25')), \
                     contextlib.redirect_stdout(io.StringIO()):
                    module.main()
                    manifest = json.loads((private / 'manifest.json').read_text())
                    self.assertEqual(manifest['deploymentStrategy'], strategy)
                    self.assertEqual(manifest['location'], region)
                    self.assertEqual(json.loads((private / parameters).read_text())['parameters']['location']['value'], region)
                    self.assertEqual(stat.S_IMODE(private.stat().st_mode), 0o700)
                    for name in ['manifest.json', 'credentials.json', parameters]:
                        self.assertEqual(stat.S_IMODE((private / name).stat().st_mode), 0o600)
                    credential_bytes = (private / 'credentials.json').read_bytes()
                    before = hashlib.sha256(credential_bytes).digest()
                    with self.assertRaisesRegex(SystemExit, 'refusing to replace deployment keys'):
                        module.main()
                    self.assertEqual(hashlib.sha256((private / 'credentials.json').read_bytes()).digest(), before)


if __name__ == '__main__':
    unittest.main()
