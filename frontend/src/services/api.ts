import type { DeployedStack, DeploymentTemplate, User, DeployedResource } from '../types';

const STORAGE_KEYS = {
  USER: 'aws_idp_user',
  STACKS: 'aws_idp_deployed_stacks',
};

const INITIAL_DEMO_STACKS: DeployedStack[] = [
  {
    id: 'stack-demo-1',
    name: 'prod-golang-api-service',
    templateId: 'golang-server',
    templateName: 'Golang Server Development Environment',
    status: 'running',
    createdAt: new Date(Date.now() - 3600 * 1000 * 2).toISOString(), // 2 hours ago
    region: 'us-east-1',
    workspaceId: 'ec2-a94f10e2',
    instanceId: 'i-04fa38c829e1',
    instanceType: 't2.micro',
    publicIp: '54.214.180.92',
    privateIp: '10.0.4.118',
    sshCommand: 'ssh -i ~/.ssh/idp-key.pem ec2-user@54.214.180.92',
    dbConnectionString: 'postgres://admin:password@localhost:5432/mydb?sslmode=disable',
    resources: [
      {
        id: 'res-ec2-1',
        name: 'ec2-golang-server',
        type: 'EC2 Instance (t2.micro)',
        status: 'running',
        ipAddress: '54.214.180.92',
        privateIp: '10.0.4.118',
        port: 8080,
        endpoint: 'http://54.214.180.92:8080',
      },
      {
        id: 'res-pg-1',
        name: 'ministack-postgres-15',
        type: 'PostgreSQL Database',
        status: 'running',
        port: 5432,
        endpoint: 'localhost:5432 (mydb)',
      },
    ],
    logs: [
      'Terraform apply complete! Resources: 2 added, 0 changed, 0 destroyed.',
      'EC2 instance i-04fa38c829e1 created on MiniStack us-east-1',
      'PostgreSQL connection pool verified and attached.',
      'Environment is active and healthy.'
    ]
  }
];

export const AuthService = {
  getCurrentUser(): User | null {
    const data = localStorage.getItem(STORAGE_KEYS.USER);
    if (!data) return null;
    try {
      return JSON.parse(data);
    } catch {
      return null;
    }
  },

  login(username: string, password: string): { success: boolean; user?: User; error?: string } {
    if (username === 'admin' && password === 'admin') {
      const user: User = {
        username: 'admin',
        name: 'Administrator',
        role: 'DevOps / Cloud Architect',
        avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
      };
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
      return { success: true, user };
    }
    return { success: false, error: 'Invalid credentials. Use admin / admin' };
  },

  logout(): void {
    localStorage.removeItem(STORAGE_KEYS.USER);
  }
};

export const StackService = {
  getStacks(): DeployedStack[] {
    const saved = localStorage.getItem(STORAGE_KEYS.STACKS);
    if (!saved) {
      localStorage.setItem(STORAGE_KEYS.STACKS, JSON.stringify(INITIAL_DEMO_STACKS));
      return INITIAL_DEMO_STACKS;
    }
    try {
      return JSON.parse(saved);
    } catch {
      return INITIAL_DEMO_STACKS;
    }
  },

  saveStacks(stacks: DeployedStack[]): void {
    localStorage.setItem(STORAGE_KEYS.STACKS, JSON.stringify(stacks));
  },

  async deployStack(
    template: DeploymentTemplate,
    customName?: string,
    onProgress?: (step: string, percent: number) => void
  ): Promise<DeployedStack> {
    const stackName = customName?.trim() || `${template.id}-${Math.floor(1000 + Math.random() * 9000)}`;
    const randomHex = Math.random().toString(16).substring(2, 10);
    const generatedInstanceId = `i-${randomHex}`;
    const publicIp = `54.${Math.floor(100 + Math.random() * 150)}.${Math.floor(10 + Math.random() * 240)}.${Math.floor(2 + Math.random() * 250)}`;
    const privateIp = `10.0.${Math.floor(1 + Math.random() * 20)}.${Math.floor(2 + Math.random() * 250)}`;
    const workspaceId = `ec2-${randomHex.substring(0, 6)}`;

    // Progress updates
    onProgress?.('Initializing Terraform workspace & loading template configuration...', 15);
    await new Promise(r => setTimeout(r, 600));

    onProgress?.('Validating AWS MiniStack credentials & network policies...', 35);
    await new Promise(r => setTimeout(r, 700));

    // Try live backend API call if available
    let realBackendResult: any = null;
    try {
      const response = await fetch('/api/create-ec2-instance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: stackName,
          instance_type: template.defaultConfig.instanceType,
          ami: template.defaultConfig.ami,
          region: template.defaultConfig.region,
          tags: {
            Environment: 'IDP-Development',
            Template: template.name,
            Owner: 'admin'
          }
        })
      });

      if (response.ok) {
        const resJson = await response.json();
        if (resJson.data) {
          realBackendResult = resJson.data;
        }
      }
    } catch {
      // Backend not running or offline, proceed with full client-side emulation
    }

    onProgress?.('Executing terraform apply on MiniStack provider...', 65);
    await new Promise(r => setTimeout(r, 800));

    if (template.id === 'golang-server') {
      onProgress?.('Attaching PostgreSQL 15 database instance and initializing schema...', 85);
      await new Promise(r => setTimeout(r, 600));
    } else {
      onProgress?.('Configuring Python 3.11 runtime environment & firewall...', 85);
      await new Promise(r => setTimeout(r, 500));
    }

    onProgress?.('Deployment complete! Verifying health checks...', 100);
    await new Promise(r => setTimeout(r, 400));

    const finalInstanceId = realBackendResult?.instance_id || generatedInstanceId;
    const finalPublicIp = realBackendResult?.public_ip || publicIp;
    const finalPrivateIp = realBackendResult?.private_ip || privateIp;
    const finalWorkspaceId = realBackendResult?.workspace_id || workspaceId;

    const resources: DeployedResource[] = [
      {
        id: `res-ec2-${Date.now()}`,
        name: `ec2-${template.id}`,
        type: `EC2 Instance (${template.defaultConfig.instanceType})`,
        status: 'running',
        ipAddress: finalPublicIp,
        privateIp: finalPrivateIp,
        port: template.id === 'golang-server' ? 8080 : 8000,
        endpoint: `http://${finalPublicIp}:${template.id === 'golang-server' ? 8080 : 8000}`,
      },
    ];

    if (template.id === 'golang-server') {
      resources.push({
        id: `res-pg-${Date.now()}`,
        name: 'ministack-postgres-15',
        type: 'PostgreSQL Database',
        status: 'running',
        port: 5432,
        endpoint: 'localhost:5432 (mydb)',
      });
    }

    const newStack: DeployedStack = {
      id: `stack-${Date.now()}`,
      name: stackName,
      templateId: template.id,
      templateName: template.name,
      status: 'running',
      createdAt: new Date().toISOString(),
      region: template.defaultConfig.region,
      workspaceId: finalWorkspaceId,
      instanceId: finalInstanceId,
      instanceType: template.defaultConfig.instanceType,
      publicIp: finalPublicIp,
      privateIp: finalPrivateIp,
      sshCommand: `ssh -i ~/.ssh/idp-key.pem ec2-user@${finalPublicIp}`,
      dbConnectionString: template.id === 'golang-server' ? 'postgres://admin:password@localhost:5432/mydb?sslmode=disable' : undefined,
      resources,
      logs: [
        `[Terraform] Initializing workspace ${finalWorkspaceId}...`,
        `[Terraform] Applying configuration for ${stackName}...`,
        `[AWS MiniStack] EC2 instance ${finalInstanceId} created in ${template.defaultConfig.region}a`,
        template.id === 'golang-server' ? `[Postgres] Attached PostgreSQL database container on port 5432` : `[Python] Runtime initialized with Python 3.11`,
        `[IDP] Deployment successful. Stack is active and running.`
      ]
    };

    const current = this.getStacks();
    const updated = [newStack, ...current];
    this.saveStacks(updated);
    return newStack;
  },

  deleteStack(stackId: string): DeployedStack[] {
    const current = this.getStacks();
    const updated = current.filter(s => s.id !== stackId);
    this.saveStacks(updated);
    return updated;
  }
};
