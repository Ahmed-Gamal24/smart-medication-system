"""Private desktop access must never broaden SSH destinations or expose credentials."""
import base64
import hashlib
import hmac
from pathlib import Path
import sys
import unittest
import tempfile
import json
from unittest.mock import patch

AZURE = Path(__file__).resolve().parents[1] / 'azure'
sys.path.insert(0, str(AZURE))
import vm_database
from vm_database_access import database_address, forwarding_config
sys.path.remove(str(AZURE))

CONFIG = '''PasswordAuthentication no
PermitRootLogin no
AllowTcpForwarding local
GatewayPorts no
PermitOpen 127.0.0.1:8080
AllowUsers dawakadmin
'''


class DatabaseForwardingTest(unittest.TestCase):
    def test_adds_only_the_current_private_database_and_preserves_other_restrictions(self):
        result = forwarding_config(CONFIG, '172.30.80.3')
        self.assertEqual(result, CONFIG.replace('PermitOpen 127.0.0.1:8080',
                         'PermitOpen 127.0.0.1:8080 172.30.80.3:5432'))

    def test_reapplying_is_idempotent_and_replaces_a_changed_container_address(self):
        first = forwarding_config(CONFIG, '172.30.80.3')
        self.assertEqual(forwarding_config(first, '172.30.80.3'), first)
        result = forwarding_config(first, '172.30.80.4')
        self.assertNotIn('172.30.80.3', result)
        self.assertIn('172.30.80.4:5432', result)

    def test_public_other_subnets_gateway_or_malformed_addresses_are_refused(self):
        for value in ['8.8.8.8', '127.0.0.1', '172.30.81.3', '172.30.80.0', '172.30.80.1',
                      '172.30.80.255', '::1', '172.30.80.3; command']:
            with self.subTest(value=value), self.assertRaises(ValueError):
                database_address(value)

    def test_unexpected_existing_configuration_cannot_be_silently_replaced(self):
        cases = [CONFIG.replace('127.0.0.1:8080', '*'),
                 CONFIG + 'PermitOpen 8.8.8.8:443\n',
                 CONFIG.replace('127.0.0.1:8080', '127.0.0.1:8080 8.8.8.8:443'),
                 CONFIG.replace('127.0.0.1:8080', '127.0.0.1:8080 172.30.80.3:22'),
                 CONFIG + 'Match User other\n']
        for text in cases:
            with self.subTest(text=text), self.assertRaises(ValueError):
                forwarding_config(text, '172.30.80.3')


class ScramVerifierTest(unittest.TestCase):
    def test_scram_keys_match_an_independent_pbkdf2_calculation(self):
        password, salt = 'ASCII-safe-password-123', b'0123456789abcdef'
        value = vm_database.scram_verifier(password, salt)
        mechanism, rounds, keys = value.split('$')
        iterations, encoded_salt = rounds.split(':')
        self.assertEqual(mechanism, 'SCRAM-SHA-256')
        self.assertEqual(int(iterations), 4096)
        self.assertEqual(base64.b64decode(encoded_salt), salt)
        salted = hashlib.pbkdf2_hmac('sha256', password.encode(), salt, int(iterations))
        stored, server = map(base64.b64decode, keys.split(':'))
        client_key = hmac.new(salted, b'Client Key', hashlib.sha256).digest()
        self.assertEqual(stored, hashlib.sha256(client_key).digest())
        self.assertEqual(server, hmac.new(salted, b'Server Key', hashlib.sha256).digest())
        self.assertNotIn(password, value)


class DBeaverLaunchTest(unittest.TestCase):
    def launch_arguments(self, folder, existing):
        root = Path(folder)
        executable = root / '.local-tools/dbeaver/dbeaver/dbeaver'
        executable.parent.mkdir(parents=True)
        executable.touch()
        private = root / 'private'
        private.mkdir()
        if existing:
            sources = private / 'dbeaver-workspace/General/.dbeaver/data-sources.json'
            sources.parent.mkdir(parents=True)
            sources.write_text(json.dumps({'connections': {'fixture': {'name': 'Dawak LIVE'}}}))
        with patch.object(vm_database, 'ROOT', root), patch.object(vm_database, 'PRIVATE', private), \
                patch.object(vm_database.subprocess, 'Popen') as start:
            vm_database.launch(15432)
            return start.call_args.args[0]

    def test_launch_uses_secret_reference_ca_validation_and_manual_commits(self):
        with tempfile.TemporaryDirectory() as directory:
            args = self.launch_arguments(directory, False)
            self.assertIn('-vars', args)
            configuration = args[args.index('-con') + 1]
            for setting in ['password=${dawak.database.password}', 'driver=postgres-jdbc',
                            'prop.sslmode=verify-ca', 'autoCommit=false', 'create=true', 'savePassword=true']:
                self.assertIn(setting, configuration)

    def test_relaunch_reuses_the_saved_connection_instead_of_adding_duplicates(self):
        with tempfile.TemporaryDirectory() as directory:
            args = self.launch_arguments(directory, True)
            self.assertIn('create=false', args[args.index('-con') + 1])


if __name__ == '__main__':
    unittest.main()
