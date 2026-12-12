import { localDb } from '@/src/shared/lib/localDb';
import { currentUser } from '@/src/features/auth/services/session';
import { Template, WorkflowStatus } from '@/src/types';
import { activityService } from '@/src/features/activity/services/activityService';
import { notificationService } from '@/src/features/activity/services/notificationService';

const COLLECTION_NAME = 'templates';

/** An approved IQC revision. 'Published' covers IQC templates approved before revision control existed. */
const isApprovedIQC = (t: Template) => t.moduleType === 'IQC' && (t.status === 'Approved' || t.status === 'Published');
/** Revisions that can never be written to again — approved records are permanent. */
const isLockedIQC = (t: Template) => isApprovedIQC(t) || (t.moduleType === 'IQC' && t.status === 'Obsolete');
const byRevisionDesc = (a: Template, b: Template) =>
  (b.revisionNumber ?? 0) - (a.revisionNumber ?? 0) || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();

export const templateService = {
  async getTemplates() {
    const userId = currentUser.uid;
    const templates = localDb.readCollection<Template>(COLLECTION_NAME)
      // The IQC template is one common, shared document — every revision is visible to
      // everyone so reviewers/approvers can act on revisions they did not prepare.
      .filter(t => t.createdBy === userId || t.status === 'Published' || t.moduleType === 'IQC');

    return templates.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  },

  async getTemplate(id: string) {
    const templates = localDb.readCollection<Template>(COLLECTION_NAME);
    return templates.find(t => t.id === id) || null;
  },

  async createTemplate(template: Omit<Template, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) {
    const templates = localDb.readCollection<Template>(COLLECTION_NAME);

    const now = new Date().toISOString();
    const newTemplate: Template = {
      ...template,
      id: localDb.generateId('tmpl'),
      createdBy: currentUser.uid,
      createdAt: now,
      updatedAt: now,
      // A new revision created from a published template arrives with its
      // full lineage already in `versions` (inherited draft) — only a
      // genuinely brand-new template needs the "Initial creation" seed.
      versions: template.versions && template.versions.length > 0 ? template.versions : [{
        id: 'v1',
        version: '1.0',
        date: now,
        author: currentUser.displayName || 'Alex Rivera',
        changes: 'Initial creation'
      }]
    };

    templates.push(newTemplate);
    localDb.writeCollection(COLLECTION_NAME, templates);

    await activityService.logActivity({
      action: 'Created',
      targetId: newTemplate.id,
      targetName: template.name,
      type: 'Template'
    });

    return newTemplate.id;
  },

  async updateTemplate(id: string, updates: Partial<Template>) {
    const templates = localDb.readCollection<Template>(COLLECTION_NAME);
    const index = templates.findIndex(t => t.id === id);
    if (index === -1) throw new Error('Template not found');
    if (isLockedIQC(templates[index])) {
      throw new Error('This IQC template revision is approved/obsolete and cannot be edited — create a new revision instead.');
    }

    const now = new Date().toISOString();
    templates[index] = { ...templates[index], ...updates, updatedAt: now };
    localDb.writeCollection(COLLECTION_NAME, templates);

    await activityService.logActivity({
      action: 'Updated',
      targetId: id,
      targetName: updates.name || 'Template',
      type: 'Template'
    });
  },

  async updateStatus(id: string, status: WorkflowStatus, comment?: string) {
    const template = await this.getTemplate(id);
    if (!template) throw new Error('Template not found');

    const templates = localDb.readCollection<Template>(COLLECTION_NAME);
    const index = templates.findIndex(t => t.id === id);
    templates[index] = { ...templates[index], status, updatedAt: new Date().toISOString() };
    localDb.writeCollection(COLLECTION_NAME, templates);

    await activityService.logActivity({
      action: status,
      targetId: id,
      targetName: template.name,
      type: 'Template'
    });

    if (status === 'Submitted') {
      await notificationService.notify(
        template.createdBy,
        'Template Submitted',
        `${template.name} is ready for review.`,
        'Submitted',
        template.projectId
      );
    } else if (status === 'Approved' || status === 'Rejected' || status === 'Rework') {
      await notificationService.notify(
        template.createdBy,
        `Template ${status}`,
        `Your template ${template.name} has been ${status.toLowerCase()}.`,
        status as any,
        template.projectId
      );
    }
  },

  /** Every revision of the common IQC template, newest revision first. */
  async getIQCRevisions() {
    return localDb.readCollection<Template>(COLLECTION_NAME).filter(t => t.moduleType === 'IQC').sort(byRevisionDesc);
  },

  /** The Current Active IQC Template: the latest Approved revision (null if none approved yet). */
  async getActiveIQCTemplate() {
    return (await this.getIQCRevisions()).find(isApprovedIQC) || null;
  },

  /** After a revision is approved, every other approved IQC revision becomes Obsolete. */
  async obsoletePreviousIQCRevisions(activeId: string) {
    const previous = (await this.getIQCRevisions()).filter(t => t.id !== activeId && isApprovedIQC(t));
    for (const t of previous) await this.updateStatus(t.id, 'Obsolete');
  },

  async deleteTemplate(id: string, name: string) {
    const templates = localDb.readCollection<Template>(COLLECTION_NAME);
    localDb.writeCollection(COLLECTION_NAME, templates.filter(t => t.id !== id));

    await activityService.logActivity({
      action: 'Deleted',
      targetId: id,
      targetName: name,
      type: 'Template'
    });
  }
};
