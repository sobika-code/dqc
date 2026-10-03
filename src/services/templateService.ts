import { localDb } from '../lib/localDb';
import { currentUser } from '../lib/session';
import { Template, WorkflowStatus } from '../types';
import { activityService } from './activityService';
import { notificationService } from './notificationService';

const COLLECTION_NAME = 'templates';

export const templateService = {
  async getTemplates() {
    const userId = currentUser.uid;
    const templates = localDb.readCollection<Template>(COLLECTION_NAME)
      .filter(t => t.createdBy === userId || t.status === 'Published');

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
