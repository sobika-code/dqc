import { User, Role } from './types';

export const USERS: User[] = [
  {
    id: 'demo-prabin',
    name: 'Prabin',
    email: 'prabin@enterprise.com',
    role: 'QC Engineer',
    avatar: '',
    status: 'Active',
    permissions: ['Projects', 'Templates', 'View Projects', 'Edit Own Work']
  },
  {
    id: 'demo-vivek',
    name: 'Vivek',
    email: 'vivek@enterprise.com',
    role: 'QC Inspector',
    avatar: '',
    status: 'Active',
    permissions: ['View Projects', 'Edit Own Work']
  },
  {
    id: 'demo-nadeem',
    name: 'Nadeem',
    email: 'nadeem@enterprise.com',
    role: 'Quality Head',
    avatar: '',
    status: 'Active',
    permissions: ['Analytics', 'Projects', 'Templates', 'User View']
  }
];

export const ROLES: Role[] = [
  {
    id: 'r1',
    name: 'Super Admin',
    description: 'Full access to all system settings and user management.',
    permissions: ['Billing', 'Security', 'User Management', 'Roles', 'System Settings', 'Analytics', 'Projects', 'Templates', 'User View']
  },
  {
    id: 'r2',
    name: 'QC Engineer',
    description: 'Designs inspection templates and manages quality control workflows.',
    permissions: ['Projects', 'Templates', 'View Projects', 'Edit Own Work']
  },
  {
    id: 'r3',
    name: 'QC Inspector',
    description: 'Executes inspections and records checklist results in the field.',
    permissions: ['View Projects', 'Edit Own Work']
  },
  {
    id: 'r4',
    name: 'Quality Head',
    description: 'Reviews and approves inspection outcomes, oversees quality analytics.',
    permissions: ['Analytics', 'Projects', 'Templates', 'User View']
  }
];
