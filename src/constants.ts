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
  },
  {
    id: 'demo-bineeth',
    name: 'Bineeth',
    email: 'bineeth@enterprise.com',
    role: 'QC Engineer',
    avatar: '',
    status: 'Active',
    permissions: ['Projects', 'Templates', 'View Projects', 'Edit Own Work']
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
  },
  {
    id: 'r5',
    name: 'QARA Engineer',
    description: 'Prepares the controlled IQC inspection template and submits it for review.',
    permissions: ['Projects', 'Templates', 'View Projects', 'Edit Own Work']
  }
];

/** The quality team and their roles. Template sign-offs use these: QARA Engineer prepares, Quality Head reviews and approves. */
export const QUALITY_TEAM: { name: string; role: string }[] = [
  { name: 'Nadeem', role: 'Quality Head' },
  { name: 'Sobika', role: 'QARA Engineer' },
  { name: 'Prabin', role: 'QC Engineer' },
  { name: 'Bineeth', role: 'QC Engineer' },
  { name: 'Vivek', role: 'QC Inspector' },
];

/** IQC inspection Site — where the inspection takes place. It never restricts the project list. */
export const IQC_SITES = ['CDAC', 'KSIDC', 'KINFRA'];

/** IQC Category — matches the existing Project.division, which decides the projects listed. */
export const IQC_CATEGORIES = ['Cleantech', 'Medical'];
