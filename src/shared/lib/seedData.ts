/**
 * First-run seed data — populates localStorage with demo content so the app
 * is immediately usable after `npm run dev` on a fresh browser, matching the
 * state users see on Codex (blue theme, IQC template, projects, BOM, etc.).
 *
 * Runs ONCE: sets a flag in localStorage so returning visitors keep their
 * own data untouched. To re-seed, clear localStorage or delete the flag key.
 */

import { User, Role, Project, Template, BOM, BOMComponent, ChecklistItem, IQCInspectionTemplateField } from '@/src/types';
import { USERS, ROLES, QUALITY_TEAM } from '@/src/constants';
import { formatRevision } from '@/src/shared/lib/versioning';
import { createIQCInspectionFields } from '@/src/features/iqc/components/IQCTwoPathForm';

const PREFIX = 'qc_automate_';
const SEED_FLAG = 'qc_automate_seed_v1';

function read<T>(name: string): T[] {
  try {
    const raw = localStorage.getItem(PREFIX + name);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch { return []; }
}

function write<T>(name: string, items: T[]): void {
  localStorage.setItem(PREFIX + name, JSON.stringify(items));
}

// ---------------------------------------------------------------------------
// Demo Users & Roles
// ---------------------------------------------------------------------------

const SEED_ADMIN_ID = 'seed-admin';

function seedUsersAndRoles() {
  const users: User[] = [
    {
      id: SEED_ADMIN_ID,
      name: 'Sobika',
      email: 'sobikarajendran.gen@enterprise.com',
      avatar: '',
      role: 'QARA Engineer',
      status: 'Active',
      permissions: ['Billing', 'Security', 'User Management', 'Roles', 'System Settings', 'Analytics', 'Projects', 'Templates', 'User View'],
    },
    ...USERS,
  ];

  // Add any QUALITY_TEAM members not already in the list
  for (const member of QUALITY_TEAM) {
    if (!users.some(u => u.name.toLowerCase() === member.name.toLowerCase())) {
      const permissions = ROLES.find(r => r.name === member.role)?.permissions || [];
      users.push({
        id: `team-${member.name.toLowerCase()}`,
        name: member.name,
        email: `${member.name.toLowerCase()}@enterprise.com`,
        avatar: '',
        role: member.role,
        status: 'Active',
        permissions,
      });
    }
  }

  write('users', users);
  write('roles', [...ROLES]);

  // Set up credentials so "Sobika" can log in with any password
  write('credentials', [
    { userId: SEED_ADMIN_ID, email: 'sobikarajendran.gen@enterprise.com', password: 'admin' },
  ]);
}

// ---------------------------------------------------------------------------
// Demo Projects
// ---------------------------------------------------------------------------

const SEED_PROJECTS: Project[] = [
  {
    id: 'proj-cleantech-01',
    name: 'CleanAir Purifier V2',
    division: 'Cleantech',
    version: 'V2.0',
    status: 'Pending',
    progress: 35,
    deadline: '2027-03-15',
    team: [],
    assigneeIds: [SEED_ADMIN_ID, 'demo-prabin'],
    createdBy: SEED_ADMIN_ID,
    createdAt: '2026-09-15T10:00:00.000Z',
  },
  {
    id: 'proj-medical-01',
    name: 'VitalSign Monitor Pro',
    division: 'Medical',
    version: 'V1.0',
    status: 'Pending',
    progress: 20,
    deadline: '2027-06-30',
    team: [],
    assigneeIds: [SEED_ADMIN_ID, 'demo-bineeth'],
    createdBy: SEED_ADMIN_ID,
    createdAt: '2026-10-01T09:00:00.000Z',
  },
];

function seedProjects() {
  write('projects', SEED_PROJECTS);
}

// ---------------------------------------------------------------------------
// Demo BOM
// ---------------------------------------------------------------------------

const SEED_BOM_COMPONENTS: BOMComponent[] = [
  { id: 'comp-ups', name: 'UPS', itemCode: 'EL-001', partNumber: 'APC-BX1100', category: 'Electrical', uom: 'NOS', specification: '1KVA Online UPS', order: 0, requiresSerialNumber: true },
  { id: 'comp-ms-section', name: 'MS Section', itemCode: 'MC-002', partNumber: 'MS-4040-IS2062', category: 'Mechanical', uom: 'MTR', specification: '40x40x4 MM MS IS 2062 Grade A', order: 1 },
  { id: 'comp-bearing', name: 'Bearing', itemCode: 'MC-003', partNumber: 'SKF-6205-2Z', category: 'Mechanical', uom: 'NOS', specification: 'SKF 6205-2Z Deep Groove Ball Bearing', order: 2 },
  { id: 'comp-cable', name: 'Power Cable', itemCode: 'EL-004', partNumber: 'POLYCAB-2.5', category: 'Electrical', uom: 'MTR', specification: '2.5 sq mm Copper FRLS', order: 3 },
  { id: 'comp-pcb', name: 'Control PCB', itemCode: 'EN-005', partNumber: 'PCB-CTRL-V2', category: 'Electronic', uom: 'NOS', specification: 'Main Controller PCB Rev C', order: 4, requiresSerialNumber: true },
];

const SEED_BOMS: BOM[] = [
  {
    id: 'bom-cleantech-rev00',
    projectId: 'proj-cleantech-01',
    projectName: 'CleanAir Purifier V2',
    revision: formatRevision(0),
    revisionNumber: 0,
    components: SEED_BOM_COMPONENTS,
    status: 'Published',
    createdBy: SEED_ADMIN_ID,
    createdAt: '2026-09-20T10:00:00.000Z',
    updatedAt: '2026-09-20T10:00:00.000Z',
  },
];

function seedBOMs() {
  write('boms', SEED_BOMS);
}

// ---------------------------------------------------------------------------
// Demo IQC Inspection Template (Approved, Rev 01) — matches the screenshot
// ---------------------------------------------------------------------------

const SEED_IQC_ITEMS: ChecklistItem[] = [
  // Section 1: Visual Inspection
  { id: 'sec-visual', label: 'Visual Inspection', type: 'Custom', required: false, kind: 'Section', order: 0 },
  { id: 'main-visual-1', label: 'Physical Condition', type: 'Custom', required: false, kind: 'MainItem', sectionId: 'sec-visual', order: 0 },
  { id: 'sub-v1', label: 'Check for physical damage (dents, scratches, cracks)', type: 'PassFailNA', required: true, kind: 'SubCheckpoint', sectionId: 'sec-visual', parentId: 'main-visual-1', allowRemarks: true, requireRemarksOnFail: true, imageEvidencePolicy: 'MandatoryOnFail', checkType: 'Visual Inspection', order: 0 },
  { id: 'sub-v2', label: 'Verify correct labeling and markings', type: 'PassFailNA', required: true, kind: 'SubCheckpoint', sectionId: 'sec-visual', parentId: 'main-visual-1', allowRemarks: true, requireRemarksOnFail: false, imageEvidencePolicy: 'Optional', checkType: 'Visual Inspection', order: 1 },
  { id: 'sub-v3', label: 'Check packaging condition', type: 'PassFailNA', required: false, kind: 'SubCheckpoint', sectionId: 'sec-visual', parentId: 'main-visual-1', allowRemarks: true, imageEvidencePolicy: 'None', checkType: 'Visual Inspection', order: 2 },

  // Section 2: Dimensional Inspection
  { id: 'sec-dimension', label: 'Dimensional Inspection', type: 'Custom', required: false, kind: 'Section', order: 1 },
  { id: 'main-dim-1', label: 'Critical Dimensions', type: 'Custom', required: false, kind: 'MainItem', sectionId: 'sec-dimension', order: 0 },
  { id: 'sub-d1', label: 'Length as per drawing', type: 'Measurement', required: true, kind: 'SubCheckpoint', sectionId: 'sec-dimension', parentId: 'main-dim-1', unit: 'mm', nominalValue: 40, tolerance: 0.5, allowRemarks: true, imageEvidencePolicy: 'None', checkType: 'Dimensional Inspection', order: 0 },
  { id: 'sub-d2', label: 'Width as per drawing', type: 'Measurement', required: true, kind: 'SubCheckpoint', sectionId: 'sec-dimension', parentId: 'main-dim-1', unit: 'mm', nominalValue: 40, tolerance: 0.5, allowRemarks: true, imageEvidencePolicy: 'None', checkType: 'Dimensional Inspection', order: 1 },
  { id: 'sub-d3', label: 'Thickness as per specification', type: 'Measurement', required: true, kind: 'SubCheckpoint', sectionId: 'sec-dimension', parentId: 'main-dim-1', unit: 'mm', nominalValue: 4, tolerance: 0.2, allowRemarks: true, imageEvidencePolicy: 'None', checkType: 'Dimensional Inspection', order: 2 },

  // Section 3: Functional Inspection
  { id: 'sec-functional', label: 'Functional Inspection', type: 'Custom', required: false, kind: 'Section', order: 2 },
  { id: 'main-func-1', label: 'Power ON Test', type: 'Custom', required: false, kind: 'MainItem', sectionId: 'sec-functional', order: 0 },
  { id: 'sub-f1', label: 'Unit powers on without error', type: 'PassFailNA', required: true, kind: 'SubCheckpoint', sectionId: 'sec-functional', parentId: 'main-func-1', allowRemarks: true, requireRemarksOnFail: true, imageEvidencePolicy: 'MandatoryOnFail', checkType: 'Functional Inspection', order: 0 },
  { id: 'sub-f2', label: 'All indicator LEDs functional', type: 'PassFailNA', required: true, kind: 'SubCheckpoint', sectionId: 'sec-functional', parentId: 'main-func-1', allowRemarks: true, imageEvidencePolicy: 'Optional', checkType: 'Power ON Test', order: 1 },
  { id: 'sub-f3', label: 'Output voltage within range', type: 'Measurement', required: true, kind: 'SubCheckpoint', sectionId: 'sec-functional', parentId: 'main-func-1', unit: 'V', nominalValue: 230, tolerance: 10, allowRemarks: true, imageEvidencePolicy: 'None', checkType: 'Functional Inspection', order: 2 },
];

function seedTemplates() {
  const users = read<User>('users');
  const projects = read<Project>('projects');
  const iqcFields = createIQCInspectionFields(users, projects);

  const now = new Date().toISOString();
  const approvedDate = '2026-10-04T14:30:00.000Z';

  const iqcTemplate: Template = {
    id: 'tmpl-iqc-rev01',
    name: 'Incoming Quality Control (IQC)',
    category: 'Quality Control',
    description: 'Standard IQC inspection template for incoming material and component verification.',
    items: SEED_IQC_ITEMS,
    status: 'Approved',
    docNo: 'F/QC/MD/003',
    revision: formatRevision(1),
    revisionNumber: 1,
    moduleType: 'IQC',
    iqcInspectionFields: iqcFields,
    preparedByName: 'Sobika',
    submittedAt: '2026-10-02T10:00:00.000Z',
    reviewedByName: 'Nadeem',
    reviewedAt: '2026-10-03T14:00:00.000Z',
    approvedByName: 'Nadeem',
    approvedAt: approvedDate,
    changeRemarks: 'Initial release',
    versions: [
      {
        id: 'v-seed-1',
        version: formatRevision(1),
        date: approvedDate,
        author: 'QARA Engineer',
        changes: 'Initial release',
      },
    ],
    createdBy: SEED_ADMIN_ID,
    createdAt: '2026-10-01T09:00:00.000Z',
    updatedAt: approvedDate,
  };

  write('templates', [iqcTemplate]);
}

// ---------------------------------------------------------------------------
// Theme — set default to "Teal Steel Blue" (palette id 2) with dark mode
// ---------------------------------------------------------------------------

function seedTheme() {
  // Only set if not already set (don't override user preferences)
  if (!localStorage.getItem('theme_palette')) {
    localStorage.setItem('theme_palette', '2');
  }
  if (!localStorage.getItem('theme_mode')) {
    localStorage.setItem('theme_mode', 'dark');
  }
}

// ---------------------------------------------------------------------------
// Master seed function — called from main.tsx on app boot
// ---------------------------------------------------------------------------

export function seedIfEmpty(): void {
  // Already seeded — do nothing
  if (localStorage.getItem(SEED_FLAG)) return;

  // If the user already has ANY data (e.g. they created a Super Admin before
  // this code was added), skip seeding to avoid duplicating or overwriting.
  const hasExistingData =
    read('credentials').length > 0 ||
    read('templates').length > 0 ||
    read('projects').length > 0;

  if (hasExistingData) {
    localStorage.setItem(SEED_FLAG, '1');
    return;
  }

  // Seed in dependency order
  seedUsersAndRoles();
  seedProjects();
  seedBOMs();
  seedTemplates();
  seedTheme();

  // Mark flags so user-service's own one-time seeders don't duplicate
  localStorage.setItem('qc_automate_demo_users_seeded', '1');
  localStorage.setItem('qc_automate_team_roles_v1', '1');

  localStorage.setItem(SEED_FLAG, '1');
}

