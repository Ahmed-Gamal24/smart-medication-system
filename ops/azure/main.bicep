targetScope = 'resourceGroup'

@allowed(['uaenorth', 'francecentral'])
param location string = 'francecentral'
@minLength(4)
@maxLength(12)
param suffix string
param namePrefix string = 'dawak-staging-${suffix}'
param postgresName string = 'dawak-staging-${suffix}-pg'
@secure()
param postgresAdminPassword string
param postgresAdminLogin string = 'dawakoperator'
@description('Public IPv4 of the deployment operator; restricts SCM and the initial deployment.')
param operatorIp string
@allowed(['', '1', '2', '3'])
@description('Empty selects automatic placement. Capability listing is not a capacity reservation.')
param databaseZone string = ''

var prefix = namePrefix
var tags = { application: 'dawak', environment: 'staging', purpose: 'graduation-project' }

resource network 'Microsoft.Network/virtualNetworks@2024-05-01' = {
  name: '${prefix}-vnet'
  location: location
  tags: tags
  properties: {
    addressSpace: { addressPrefixes: ['10.42.0.0/16'] }
    subnets: [
      {
        name: 'application'
        properties: {
          addressPrefix: '10.42.0.0/26'
          delegations: [{ name: 'app-service', properties: { serviceName: 'Microsoft.Web/serverFarms' } }]
        }
      }
      {
        name: 'database'
        properties: {
          addressPrefix: '10.42.1.0/24'
          delegations: [{ name: 'postgres', properties: { serviceName: 'Microsoft.DBforPostgreSQL/flexibleServers' } }]
        }
      }
    ]
  }
}

resource dns 'Microsoft.Network/privateDnsZones@2024-06-01' = {
  name: '${prefix}.private.postgres.database.azure.com'
  location: 'global'
  tags: tags
}
resource dnsLink 'Microsoft.Network/privateDnsZones/virtualNetworkLinks@2024-06-01' = {
  parent: dns
  name: 'application-network'
  location: 'global'
  properties: { registrationEnabled: false, virtualNetwork: { id: network.id } }
}

resource postgres 'Microsoft.DBforPostgreSQL/flexibleServers@2024-08-01' = {
  name: postgresName
  location: location
  tags: tags
  sku: { name: 'Standard_B1ms', tier: 'Burstable' }
  properties: {
    version: '18'
    availabilityZone: empty(databaseZone) ? null : databaseZone
    administratorLogin: postgresAdminLogin
    administratorLoginPassword: postgresAdminPassword
    authConfig: { activeDirectoryAuth: 'Disabled', passwordAuth: 'Enabled' }
    storage: { storageSizeGB: 32, autoGrow: 'Disabled', tier: 'P4' }
    backup: { backupRetentionDays: 7, geoRedundantBackup: 'Disabled' }
    highAvailability: { mode: 'Disabled' }
    network: {
      delegatedSubnetResourceId: '${network.id}/subnets/database'
      privateDnsZoneArmResourceId: dns.id
      publicNetworkAccess: 'Disabled'
    }
  }
  dependsOn: [dnsLink]
}

resource plan 'Microsoft.Web/serverfarms@2024-11-01' = {
  name: '${prefix}-plan'
  location: location
  tags: tags
  kind: 'linux'
  sku: { name: 'B1', tier: 'Basic', capacity: 1 }
  properties: { reserved: true }
  // Avoid an idle billed plan if the managed database cannot allocate regional capacity.
  dependsOn: [postgres]
}
resource app 'Microsoft.Web/sites@2024-11-01' = {
  name: prefix
  location: location
  tags: tags
  kind: 'app,linux'
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    clientAffinityEnabled: false
    virtualNetworkSubnetId: '${network.id}/subnets/application'
    siteConfig: {
      linuxFxVersion: 'JAVA|21-java21'
      alwaysOn: true
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      scmMinTlsVersion: '1.2'
      http20Enabled: true
      healthCheckPath: '/readyz'
      ipSecurityRestrictionsDefaultAction: 'Deny'
      ipSecurityRestrictions: [
        { name: 'initial-operator-access', action: 'Allow', priority: 100, ipAddress: '${operatorIp}/32' }
      ]
      scmIpSecurityRestrictionsUseMain: false
      scmIpSecurityRestrictionsDefaultAction: 'Deny'
      scmIpSecurityRestrictions: [
        { name: 'deployment-operator', action: 'Allow', priority: 100, ipAddress: '${operatorIp}/32' }
      ]
    }
  }
}
resource scmBasicAuth 'Microsoft.Web/sites/basicPublishingCredentialsPolicies@2024-11-01' = {
  parent: app
  name: 'scm'
  properties: { allow: false }
}
resource ftpBasicAuth 'Microsoft.Web/sites/basicPublishingCredentialsPolicies@2024-11-01' = {
  parent: app
  name: 'ftp'
  properties: { allow: false }
}

output appName string = app.name
output publicOrigin string = 'https://${app.properties.defaultHostName}'
output postgresHost string = postgres.properties.fullyQualifiedDomainName
output postgresName string = postgres.name
output planName string = plan.name
