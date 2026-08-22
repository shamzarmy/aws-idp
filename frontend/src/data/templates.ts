import type { DeploymentTemplate } from '../types';

export const DEPLOYMENT_TEMPLATES: DeploymentTemplate[] = [
  {
    id: 'golang-server',
    name: 'Golang Server Development Environment',
    shortDescription: 'Full-stack Go server with dedicated EC2 VM and PostgreSQL database',
    description: 'Provisions a high-performance Go development runtime on AWS MiniStack with an isolated EC2 virtual machine and an attached PostgreSQL 15 database instance for persistent relational data storage.',
    category: 'Full-Stack Server',
    icon: 'Terminal',
    badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    resources: [
      {
        name: 'EC2 Compute Instance',
        type: 'EC2',
        details: '1x t2.micro / t3.medium with Go 1.22 runtime',
        icon: 'Server'
      },
      {
        name: 'PostgreSQL Database',
        type: 'PostgreSQL',
        details: '1x PostgreSQL 15 instance (port 5432, auth configured)',
        icon: 'Database'
      },
      {
        name: 'VPC & Security Group',
        type: 'VPC',
        details: 'Isolated network with ingress ports 22, 8080, 5432',
        icon: 'Shield'
      }
    ],
    specs: {
      compute: '1x EC2 (t2.micro / 1 vCPU / 1GB RAM)',
      runtime: 'Go 1.22, Gin/Fiber framework ready',
      database: 'PostgreSQL 15 (Persistent Storage)',
      estimatedCost: 'Free on MiniStack ($0.00/hr)',
      deployTime: '~15-30 seconds'
    },
    tags: ['Go 1.22', 'PostgreSQL', 'EC2', 'Full-Stack', 'REST API'],
    defaultConfig: {
      instanceType: 't2.micro',
      ami: 'ami-golang-122',
      region: 'us-east-1',
      hasDatabase: true
    }
  },
  {
    id: 'python-dev',
    name: 'Python Development Environment',
    shortDescription: 'Lightweight Python runtime on a dedicated EC2 instance',
    description: 'Provisions a clean, standalone Python 3.11 environment on AWS MiniStack EC2. Ideal for rapid prototyping, building FastAPI / Flask microservices, background scripts, and data utilities.',
    category: 'Standalone Runtime',
    icon: 'Code2',
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    resources: [
      {
        name: 'EC2 Compute Instance',
        type: 'EC2',
        details: '1x t2.micro instance with Python 3.11 & pip environment',
        icon: 'Server'
      },
      {
        name: 'VPC & Security Group',
        type: 'VPC',
        details: 'Isolated network with ingress ports 22, 8000, 5000',
        icon: 'Shield'
      }
    ],
    specs: {
      compute: '1x EC2 (t2.micro / 1 vCPU / 1GB RAM)',
      runtime: 'Python 3.11, FastAPI, Flask, Uvicorn ready',
      database: 'None (EC2 Compute Only)',
      estimatedCost: 'Free on MiniStack ($0.00/hr)',
      deployTime: '~10-20 seconds'
    },
    tags: ['Python 3.11', 'EC2', 'FastAPI', 'Microservice', 'Standalone'],
    defaultConfig: {
      instanceType: 't2.micro',
      ami: 'ami-python-311',
      region: 'us-east-1',
      hasDatabase: false
    }
  }
];
