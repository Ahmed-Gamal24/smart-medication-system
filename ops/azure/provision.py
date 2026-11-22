#!/usr/bin/env python3
"""Provision the approved UAE staging topology using private secure parameters."""
from common import az, load, PRIVATE, ROOT


def main():
    state = load('manifest.json')
    if state['location'] != 'uaenorth' or state['resourceGroup'] != 'rg-dawak-staging':
        raise SystemExit('Unexpected deployment target; review the runbook.')
    template = PRIVATE / 'main.json'
    az('bicep', 'build', '--file', str(ROOT / 'ops/azure/main.bicep'), '--outfile', str(template))
    az('group', 'create', '--name', state['resourceGroup'], '--location', state['location'],
       '--tags', 'application=dawak', 'environment=staging', 'purpose=graduation-project')
    params = ['--resource-group', state['resourceGroup'], '--name', 'dawak-staging',
              '--template-file', str(template), '--parameters', '@' + str(PRIVATE / 'parameters.json')]
    az('deployment', 'group', 'validate', *params)
    print('ARM validation passed. Starting infrastructure deployment.', flush=True)
    az('deployment', 'group', 'create', *params, '--no-wait')
    print('Deployment submitted; inspect status before configuring or publishing the application.')


if __name__ == '__main__':
    main()
