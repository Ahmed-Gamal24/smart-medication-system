#!/usr/bin/env python3
"""Provision an approved staging target using private secure parameters."""
from common import az, load, PRIVATE, ROOT


def main():
    state = load('manifest.json')
    if state.get('deploymentStrategy', 'app-service') != 'app-service':
        raise SystemExit('The private manifest selects another strategy; use that strategy\'s runbook.')
    targets = {'uaenorth': 'rg-dawak-staging', 'francecentral': 'rg-dawak-staging-france'}
    if targets.get(state['location']) != state['resourceGroup']:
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
