import type { DeployedStack, DeploymentTemplate, User } from '../types';

const STORAGE_KEYS = {
  USER: 'aws_idp_user',
  TOKEN: 'aws_idp_token',
};

const apiRequest = async (path: string, options: RequestInit = {}) => {
  const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`/api${path}`, { ...options, headers });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Request failed with status ${response.status}`);
  }
  return response;
};

export const AuthService = {
  getCurrentUser(): User | null {
    const data = localStorage.getItem(STORAGE_KEYS.USER);
    if (!data || !localStorage.getItem(STORAGE_KEYS.TOKEN)) return null;
    try {
      return JSON.parse(data) as User;
    } catch {
      this.logout();
      return null;
    }
  },

  async login(username: string, password: string): Promise<User> {
    const response = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    const result = await response.json() as { token: string; user: User };
    localStorage.setItem(STORAGE_KEYS.TOKEN, result.token);
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(result.user));
    return result.user;
  },

  async logout(): Promise<void> {
    try {
      if (localStorage.getItem(STORAGE_KEYS.TOKEN)) {
        await apiRequest('/auth/logout', { method: 'POST' });
      }
    } finally {
      localStorage.removeItem(STORAGE_KEYS.USER);
      localStorage.removeItem(STORAGE_KEYS.TOKEN);
    }
  },
};

export const StackService = {
  async getStacks(): Promise<DeployedStack[]> {
    const response = await apiRequest('/stacks');
    return await response.json() as DeployedStack[];
  },

  async deployStack(
    template: DeploymentTemplate,
    customName?: string,
    onProgress?: (step: string, percent: number) => void,
  ): Promise<DeployedStack> {
    const stackName = customName?.trim() || `${template.id}-${Math.floor(1000 + Math.random() * 9000)}`;
    onProgress?.('Initializing Terraform workspace & loading template configuration...', 15);
    onProgress?.('Validating AWS MiniStack credentials & network policies...', 35);

    const response = await apiRequest('/create-ec2-instance', {
      method: 'POST',
      body: JSON.stringify({
        name: stackName,
        instance_type: template.defaultConfig.instanceType,
        ami: template.defaultConfig.ami,
        region: template.defaultConfig.region,
        template_id: template.id,
        template_name: template.name,
        tags: {
          Environment: 'IDP-Development',
          Template: template.name,
        },
      }),
    });
    const result = await response.json() as { data: DeployedStack };

    onProgress?.('Deployment queued for background provisioning...', 50);
    return result.data;
  },

  async waitForStack(
    stackId: string,
    onProgress?: (step: string, percent: number) => void,
  ): Promise<DeployedStack> {
    for (;;) {
      const stacks = await this.getStacks();
      const stack = stacks.find((candidate) => candidate.id === stackId);
      if (!stack) throw new Error('Deployment could not be found');
      if (stack.status === 'running') {
        onProgress?.('Deployment complete! Verifying health checks...', 100);
        return stack;
      }
      if (stack.status === 'failed') {
        throw new Error('Deployment provisioning failed');
      }
      onProgress?.('Provisioning resources with Terraform...', 65);
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  },

  async deleteStack(stackId: string): Promise<void> {
    await apiRequest(`/stacks/${encodeURIComponent(stackId)}`, { method: 'DELETE' });
  },
};
