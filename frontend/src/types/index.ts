export interface User {
  username: string;
  name: string;
  role: string;
  avatarUrl?: string;
}

export interface ResourceSpec {
  name: string;
  type: 'EC2' | 'PostgreSQL' | 'VPC' | 'S3';
  details: string;
  icon: string;
}

export interface DeploymentTemplate {
  id: 'golang-server' | 'python-dev';
  name: string;
  shortDescription: string;
  description: string;
  category: string;
  icon: string;
  badgeColor: string;
  resources: ResourceSpec[];
  specs: {
    compute: string;
    runtime: string;
    database?: string;
    estimatedCost: string;
    deployTime: string;
  };
  tags: string[];
  defaultConfig: {
    instanceType: string;
    ami: string;
    region: string;
    hasDatabase: boolean;
  };
}

export interface DeployedResource {
  id: string;
  name: string;
  type: string;
  status: 'pending' | 'running' | 'provisioning' | 'destroying' | 'stopped' | 'failed';
  ipAddress?: string;
  privateIp?: string;
  port?: number;
  endpoint?: string;
}

export interface DeployedStack {
  id: string;
  name: string;
  templateId: 'golang-server' | 'python-dev';
  templateName: string;
  status: 'running' | 'provisioning' | 'destroying' | 'stopped' | 'failed';
  createdAt: string;
  region: string;
  workspaceId: string;
  resources: DeployedResource[];
  sshCommand: string;
  dbConnectionString?: string;
  publicIp?: string;
  privateIp?: string;
  instanceId?: string;
  instanceType: string;
  logs?: string[];
}
