"""Owner access must fail clearly and keep Azure SSH restricted to one operator."""
import contextlib
import io
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import MagicMock, patch

AZURE = Path(__file__).resolve().parents[1] / 'azure'
sys.path.insert(0, str(AZURE))
import vm_owner
import vm_verify
sys.path.remove(str(AZURE))


class OwnerTunnelTest(unittest.TestCase):
    def test_startup_timeout_never_announces_an_unopened_tunnel(self):
        process = MagicMock()
        process.poll.return_value = None
        with tempfile.TemporaryDirectory() as directory, \
                patch.object(vm_verify, 'PRIVATE', Path(directory)), \
                patch.object(vm_verify, 'load', return_value={'adminUsername': 'operator', 'publicIp': '192.0.2.10'}), \
                patch.object(vm_verify, 'ssh_options', return_value=[]), \
                patch.object(vm_verify.socket, 'socket'), \
                patch.object(vm_verify.subprocess, 'Popen', return_value=process), \
                patch.object(vm_verify.time, 'monotonic', side_effect=[0, 31]):
            with self.assertRaisesRegex(SystemExit, 'timed out before'):
                with vm_verify.tunnel(18080):
                    self.fail('An unopened tunnel was announced as ready')
        process.terminate.assert_called_once()
        process.wait.assert_called_once_with(timeout=15)

    def test_connection_can_finish_after_the_previous_ten_second_limit(self):
        process = MagicMock()
        process.poll.return_value = None
        available = MagicMock()
        available.__enter__.return_value.getsockname.return_value = ('127.0.0.1', 18080)
        with tempfile.TemporaryDirectory() as directory, \
                patch.object(vm_verify, 'PRIVATE', Path(directory)), \
                patch.object(vm_verify, 'load', return_value={'adminUsername': 'operator', 'publicIp': '192.0.2.10'}), \
                patch.object(vm_verify, 'ssh_options', return_value=[]), \
                patch.object(vm_verify.socket, 'socket', return_value=available), \
                patch.object(vm_verify.socket, 'create_connection', side_effect=[OSError(), MagicMock()]), \
                patch.object(vm_verify.subprocess, 'Popen', return_value=process) as spawn, \
                patch.object(vm_verify.time, 'monotonic', side_effect=[0, 11, 15]), \
                patch.object(vm_verify.time, 'sleep'):
            with vm_verify.tunnel(18080) as origin:
                self.assertEqual(origin, 'http://127.0.0.1:18080')
            command = spawn.call_args.args[0]
            self.assertIn('ServerAliveInterval=15', command)
            self.assertIn('127.0.0.1:18080:127.0.0.1:8080', command)

    def test_ssh_exit_during_startup_fails_instead_of_yielding(self):
        process = MagicMock()
        process.poll.return_value = 255
        with tempfile.TemporaryDirectory() as directory, \
                patch.object(vm_verify, 'PRIVATE', Path(directory)), \
                patch.object(vm_verify, 'load', return_value={'adminUsername': 'operator', 'publicIp': '192.0.2.10'}), \
                patch.object(vm_verify, 'ssh_options', return_value=[]), \
                patch.object(vm_verify.socket, 'socket'), \
                patch.object(vm_verify.subprocess, 'Popen', return_value=process):
            with self.assertRaisesRegex(SystemExit, '--refresh-ip'):
                with vm_verify.tunnel(18080):
                    self.fail('A failed SSH process was announced as ready')
        process.terminate.assert_not_called()
        process.wait.assert_called_once_with(timeout=15)

    def test_lost_tunnel_exits_owner_instead_of_waiting_forever(self):
        with patch.object(vm_owner.time, 'sleep'), \
                patch.object(vm_owner.socket, 'create_connection', side_effect=OSError()):
            with self.assertRaisesRegex(SystemExit, 'connection was lost'):
                vm_owner.monitor_tunnel('http://127.0.0.1:18080')


class OperatorNetworkTest(unittest.TestCase):
    def rule(self):
        return {'access': 'Allow', 'direction': 'Inbound', 'protocol': 'Tcp',
                'destinationPortRange': '22', 'sourcePortRange': '*',
                'destinationAddressPrefix': '*', 'priority': 100,
                'sourceAddressPrefix': '1.1.1.1/32'}

    def state(self):
        return {'deploymentStrategy': 'vm-containers', 'resourceGroup': 'test-group',
                'appName': 'test-app', 'operatorIp': '1.1.1.1'}

    def test_refresh_changes_only_the_existing_ssh_source_to_current_32(self):
        current = '8.8.4.4'
        parameters = {'parameters': {'operatorIp': {'value': '1.1.1.1'}}}
        updated = dict(self.rule(), sourceAddressPrefix=current + '/32')
        with tempfile.TemporaryDirectory() as directory:
            private = Path(directory)
            (private / 'vm-parameters.json').touch()
            with patch.object(vm_owner, 'PRIVATE', private), \
                    patch.object(vm_owner, 'load', side_effect=lambda name: self.state() if name == 'manifest.json' else parameters), \
                    patch.object(vm_owner.urllib.request, 'urlopen', return_value=io.BytesIO(current.encode())), \
                    patch.object(vm_owner, 'az', side_effect=[self.rule(), updated]) as azure, \
                    patch.object(vm_owner, 'save') as save, \
                    contextlib.redirect_stdout(io.StringIO()):
                vm_owner.refresh_operator_ip()
        calls = azure.call_args_list
        self.assertEqual(len(calls), 2)
        self.assertEqual(calls[1].args[:4], ('network', 'nsg', 'rule', 'update'))
        self.assertEqual(calls[1].args[-2:], ('--source-address-prefixes', current + '/32'))
        self.assertIn('operator-ssh', calls[1].args)
        self.assertEqual(save.call_args_list[0].args[1]['operatorIp'], current)
        self.assertEqual(save.call_args_list[1].args[1]['parameters']['operatorIp']['value'], current)

    def test_unexpected_rule_is_not_modified(self):
        with patch.object(vm_owner, 'load', return_value=self.state()), \
                patch.object(vm_owner.urllib.request, 'urlopen', return_value=io.BytesIO(b'8.8.4.4')), \
                patch.object(vm_owner, 'az', return_value=dict(self.rule(), destinationPortRange='443')) as azure, \
                patch.object(vm_owner, 'save') as save:
            with self.assertRaisesRegex(SystemExit, 'does not match'):
                vm_owner.refresh_operator_ip()
        azure.assert_called_once()
        save.assert_not_called()

    def test_private_or_invalid_detected_address_cannot_change_access(self):
        for address in [b'192.168.1.5', b'127.0.0.1', b'not-an-ip', b'::1']:
            with self.subTest(address=address), \
                    patch.object(vm_owner, 'load', return_value=self.state()), \
                    patch.object(vm_owner.urllib.request, 'urlopen', return_value=io.BytesIO(address)), \
                    patch.object(vm_owner, 'az') as azure:
                with self.assertRaises(SystemExit):
                    vm_owner.refresh_operator_ip()
                azure.assert_not_called()


if __name__ == '__main__':
    unittest.main()
