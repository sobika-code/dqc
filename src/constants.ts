import { Activity, Project, User, Role, TemplateVersion } from './types';

export const CURRENT_USER: User = {
  id: 'u1',
  name: 'Alex Rivera',
  email: 'alex.rivera@enterprise-suite.com',
  role: 'System Admin',
  avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBeH3gigh1NKWpCf_Xjz8tJtY7EysuU27dsZRZh9AhRILN3G_v3YfkhN_UwdsyXjLCXGYMahCTjHg671mknwrH7MQ_5Gw5uMWxGeYi1oNj26LOw18y1K1LdKWtcSGdqHfO7OT7AMUrQ0AIbfezWKdfSK0VL4ETrjRuqL58UBnNhF0w3qfRw2U4bBNRyQ92VseMHh-kAO4RkNi227YPqngh56wBqjc2xz94BjdeHEAsVONAgTtGSNGEuOeNF4WYcmhVA1N9ACK_IgQZD',
  status: 'Active',
  permissions: ['Admin', 'Edit', 'Delete']
};

export const RECENT_ACTIVITIES: Activity[] = [
  {
    id: 'a1',
    userName: 'Alex Rivera',
    action: 'Created',
    targetId: 'p1',
    targetName: 'G Gaiter',
    type: 'Project',
    createdAt: '2023-01-01T10:00:00Z',
    userId: 'u1'
  },
  {
    id: 'a2',
    userName: 'Alex Rivera',
    action: 'Updated',
    targetId: 'p2',
    targetName: 'Bandicoot',
    type: 'Project',
    createdAt: '2023-01-02T11:30:00Z',
    userId: 'u1'
  }
];

export const PROJECTS: Project[] = [
  {
    id: 'p1',
    name: 'G Gaiter',
    division: 'Medical',
    version: 'V2.0',
    status: 'Pending',
    progress: 75,
    deadline: '2023-12-01',
    team: [
      { name: 'Member 1', avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCjyUIwFmBahCjHdDjlAIIcpP9Rt1-F4ucmIxC1Y0SMBinFtY8PMQ-SRIoZhy6M6sgyy91IolA5bGbhwwWWQ--XiNEebw17Y093cliOm3RjHy5l-5QKGaVnesVIsrdMr6jY7UhkgsNni0G6j5O2DbtAPjzVvr7Db-wjvJaN0oEI8MpzQ6lRUKeshdYpgBkrWK_WhgMNpEMtFrjx-Bn8VIkHNt4zcV1_IaD_a_HLK37-3DkZggjhALjyZ1Q6UW3nO5J3sPrAybeYSfEj' },
      { name: 'Member 2', avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCQHVUAODwEyNevGed7sA3zI8IOiUF9hb84JKJWMUtJRPU4v5KpDwhCAC1LS-s65q2lhGpAYxDJ5fd96FLXwkHK4c5rWzAQMiB_oBRQNL6HuBbclVDmaAMhhzBoTY5rr4MXr07uUU-Jg9xPAZnHfcZ0Klx2stlqDr_ufdnT6Coh4H-1KbrDvTFjz1go7MMiEjQ0QGBIP_HLtuBiwTEmvTXnaZUbmgdphTEc5AQKeo_zFi7UDOlVts7PSDbPJyoKfXEQQkbaVb-dDlkj' }
    ],
    assigneeIds: ['u1'],
    createdBy: 'u1',
    createdAt: '2023-01-01T00:00:00Z'
  },
  {
    id: 'p2',
    name: 'Bandicoot',
    division: 'Cleantech',
    version: 'V1.4',
    status: 'Rework',
    progress: 32,
    deadline: '2023-11-20',
    team: [
      { name: 'Member 3', avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuByLVtg1OZxGrsyahsljHyQSzOyGETRkkNmcWK4rxbd236JkB0xthfWsVb0FGsdW7Kl_oS2-i3Zxx0DZZwrfUk3zzsxgs1drfVsn3SJCUNpHedfTUkXEh3mC4JPm06_pr2aqFfXW5JJbpAAPumiXkXuRLNBAacMbhUaCs7WeRzS7K88NJQiPKSGhMRG1eyQFb9KJ2huDjf7DnbEA5clTCFm6RcOcnaWx4YDCutYTyUuooUH807-qFiCbVQhx96uYZZl_Gx-DyqjExln' }
    ],
    assigneeIds: ['u2'],
    createdBy: 'u1',
    createdAt: '2023-01-02T00:00:00Z'
  }
];

export const CHART_DATA = [
  { name: 'JAN', value: 72 },
  { name: 'FEB', value: 85 },
  { name: 'MAR', value: 64 },
  { name: 'APR', value: 92 },
  { name: 'MAY', value: 45 },
  { name: 'JUN', value: 78 }
];

export const USERS: User[] = [
  {
    id: 'u1',
    name: 'Alex Rivera',
    email: 'alex.rivera@enterprise-suite.com',
    role: 'System Admin',
    avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBeH3gigh1NKWpCf_Xjz8tJtY7EysuU27dsZRZh9AhRILN3G_v3YfkhN_UwdsyXjLCXGYMahCTjHg671mknwrH7MQ_5Gw5uMWxGeYi1oNj26LOw18y1K1LdKWtcSGdqHfO7OT7AMUrQ0AIbfezWKdfSK0VL4ETrjRuqL58UBnNhF0w3qfRw2U4bBNRyQ92VseMHh-kAO4RkNi227YPqngh56wBqjc2xz94BjdeHEAsVONAgTtGSNGEuOeNF4WYcmhVA1N9ACK_IgQZD',
    status: 'Active',
    permissions: ['Admin', 'Edit', 'Delete']
  },
  {
    id: 'u2',
    name: 'Sarah Mitchell',
    email: 's.mitchell@enterprise.com',
    role: 'Admin',
    avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAAKM6om4yiOemRKBkZ7k51_Oqz0HgBuA3UdXU2QjUuk7I9Usc4ARwTkc91cc5v7LpABNbA_kDmGhhBYstpOs-C-OVZDoDHl_eVDQqUkj1oZ6fDec-hlxlBI2yIArH3wSft4umimLXR4hx7Q5_V3FyQF5uHhmh2sD-SCd6HlGTb9uoaAytefTlylNgAnwvWkdi7UwWtkn-D3fxg3soyjyeLCrNTuIb_qlxHI3R6K982kXMx6Ci3nKYcHn7ZmRHiTfYyf9aarrYFkjOU',
    status: 'Active',
    permissions: ['Analytics', 'Projects']
  },
  {
    id: 'u3',
    name: 'Marcus Chen',
    email: 'marcus.c@enterprise.com',
    role: 'User',
    avatar: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAAuvV8lKB_dZ_ug9sX8_EXVl6yVXwtye_CS3T_CvV073Z1zM0zenpn-2tzOXM9Egq5Di8OSfOckfInE69HAFJvFq9PKcyX0-Ov7LI26snoKeJbQCkpDmI3ygA_d7_HLWghSGfVvOvvP6UzEkPfI_fF9F2rsO8Ap9a2eMZkli0G5YLjIiULFbOmAD7CZjXrQ-VocosITJB6o2Aw0sTwtjd5AORF8GsFUTXLzu8oKiK-6y1XmX5y_uUs_vP6q5wgELQAWRZWxPiXmR7R',
    status: 'Offline',
    permissions: ['View Only']
  }
];

export const ROLES: Role[] = [
  {
    id: 'r1',
    name: 'Super Admin',
    description: 'Full access to all system settings and user management.',
    permissions: ['Billing', 'Security', 'User Management', 'Roles', 'System Settings']
  },
  {
    id: 'r2',
    name: 'Admin',
    description: 'Management access for projects and analytics.',
    permissions: ['Analytics', 'Projects', 'Templates', 'User View']
  },
  {
    id: 'r3',
    name: 'Standard User',
    description: 'Read and write access to assigned projects.',
    permissions: ['View Projects', 'Edit Own Work']
  }
];

export const TEMPLATE_VERSIONS: TemplateVersion[] = [
  {
    id: 'v2',
    version: '2.0',
    date: 'Today at 09:42 AM',
    author: 'Alex Rivera',
    changes: 'Added production zone mappings and emergency stop protocols.'
  },
  {
    id: 'v1',
    version: '1.5',
    date: 'Yesterday at 04:20 PM',
    author: 'Alex Sterling',
    changes: 'Initial draft with safety checklist items.'
  }
];
