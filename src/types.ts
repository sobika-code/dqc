export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  avatar: string;
  status: 'Active' | 'Offline' | 'Suspended';
  permissions: string[];
}

export interface Role {
  id: string;
  name: string;
  description: string;
  permissions: string[];
}

export type NotificationType = 'Approved' | 'Rejected' | 'Overdue' | 'Rework' | 'Created' | 'Updated' | 'Deleted' | 'Submitted';

export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  projectId?: string;
  targetId?: string;
  read: boolean;
  createdAt: string;
}

export interface Activity {
  id: string;
  userId: string;
  userName: string;
  avatar?: string;
  action: string;
  targetId: string;
  targetName: string;
  type: 'Project' | 'Template' | 'Checklist' | 'Record' | 'Review';
  createdAt: string;
}

export type ProjectStatus = 'Pending' | 'Completed' | 'Rework' | 'Overdue';

export interface Project {
  id: string;
  name: string; // Sub Folder Name
  division: string; // Folder Name
  version: string;
  status: ProjectStatus;
  progress: number;
  deadline: string;
  team: { name: string; avatar: string }[];
  assigneeIds: string[];
  createdBy: string;
  createdAt: string;
}

export type WorkflowStatus = 'Draft' | 'Submitted' | 'Review' | 'Approved' | 'Rejected' | 'Rework' | 'Published';

export interface TemplateVersion {
  id: string;
  version: string;
  date: string;
  author: string;
  changes: string;
}

export interface Template {
  id: string;
  name: string;
  category: string;
  description: string;
  projectId?: string; // Optional linking to project
  items: ChecklistItem[];
  status: WorkflowStatus;
  versions: TemplateVersion[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type FieldType = 'Text' | 'Checkbox' | 'Dropdown' | 'Media' | 'Custom';

export interface ChecklistItem {
  id: string;
  label: string;
  type: FieldType;
  required: boolean;
  value?: any;
  options?: string[]; // For dropdowns
  referenceImage?: string;
  image?: string; // User uploaded image
  comment?: string;
}

export interface Checklist {
  id: string;
  templateId: string;
  projectId: string;
  projectName: string;
  name: string;
  description: string;
  items: ChecklistItem[];
  status: WorkflowStatus;
  assignedTo: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  history?: {
    status: WorkflowStatus;
    userId: string;
    comment?: string;
    timestamp: string;
  }[];
}

export interface ChecklistRecord {
  id: string;
  checklistId: string;
  templateId: string;
  projectId: string;
  projectName: string;
  templateName: string;
  completedBy: string;
  approvedBy: string;
  items: ChecklistItem[];
  createdAt: string;
}

export type PageType = 'Dashboard' | 'Templates' | 'Projects' | 'Users' | 'Settings' | 'Activity' | 'Checklists' | 'Records';
