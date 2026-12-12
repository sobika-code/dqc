import { localDb } from '@/src/shared/lib/localDb';
import { currentUser } from '@/src/features/auth/services/session';
import { Checklist, WorkflowStatus } from '@/src/types';
import { activityService } from '@/src/features/activity/services/activityService';
import { notificationService } from '@/src/features/activity/services/notificationService';
import { recordService } from '@/src/features/records/services/recordService';
import { generateInspectionCode, extractTemplateCode } from '@/src/shared/lib/versioning';

const COLLECTION_NAME = 'checklists';

export const checklistService = {
  async getChecklists(projectId?: string) {
    const userId = currentUser.uid;
    let checklists = localDb.readCollection<Checklist>(COLLECTION_NAME)
      .filter(c => c.createdBy === userId || (c as any).assignedToId === userId);

    if (projectId) {
      checklists = checklists.filter(c => c.projectId === projectId);
    }

    return checklists.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  },

  async getChecklist(id: string) {
    const checklists = localDb.readCollection<Checklist>(COLLECTION_NAME);
    return checklists.find(c => c.id === id) || null;
  },

  async createChecklist(checklist: Omit<Checklist, 'id' | 'createdBy' | 'createdAt' | 'updatedAt' | 'history'> & { assignedToId?: string }) {
    const checklists = localDb.readCollection<Checklist>(COLLECTION_NAME);

    const now = new Date().toISOString();
    const year = new Date(now).getFullYear();
    const code = extractTemplateCode(checklist.templateName || checklist.name);
    const sameYearCount = checklists.filter(c => c.inspectionCode?.startsWith(`${code}-${year}-`)).length;

    const newChecklist: Checklist & { assignedToId?: string } = {
      ...checklist,
      id: localDb.generateId('chk'),
      inspectionCode: generateInspectionCode(checklist.templateName || checklist.name, sameYearCount),
      assignedToId: checklist.assignedToId || currentUser.uid,
      createdBy: currentUser.uid,
      createdAt: now,
      updatedAt: now,
      history: [{
        status: 'Draft',
        userId: currentUser.uid,
        timestamp: now
      }]
    };

    checklists.push(newChecklist);
    localDb.writeCollection(COLLECTION_NAME, checklists);

    await activityService.logActivity({
      action: 'Created',
      targetId: newChecklist.id,
      targetName: checklist.name,
      type: 'Checklist'
    });

    return newChecklist.id;
  },

  async updateChecklist(id: string, updates: Partial<Checklist>) {
    const checklists = localDb.readCollection<Checklist>(COLLECTION_NAME);
    const index = checklists.findIndex(c => c.id === id);
    if (index === -1) throw new Error('Checklist not found');

    const now = new Date().toISOString();
    checklists[index] = { ...checklists[index], ...updates, updatedAt: now };
    localDb.writeCollection(COLLECTION_NAME, checklists);

    await activityService.logActivity({
      action: 'Updated',
      targetId: id,
      targetName: updates.name || 'Checklist',
      type: 'Checklist'
    });
  },

  async updateStatus(id: string, status: WorkflowStatus, comment?: string) {
    const checklist = await this.getChecklist(id);
    if (!checklist) throw new Error('Checklist not found');

    const checklists = localDb.readCollection<Checklist>(COLLECTION_NAME);
    const index = checklists.findIndex(c => c.id === id);
    const now = new Date().toISOString();

    const newHistoryItem = {
      status,
      userId: currentUser.uid,
      comment,
      timestamp: now
    };

    // Reviewer identity + decision time are captured automatically from the
    // logged-in user — never editable input — so the record can't be spoofed.
    const isReviewDecision = status === 'Approved' || status === 'Rejected';

    const updatedChecklist: Checklist = {
      ...checklists[index],
      status,
      updatedAt: now,
      history: [...(checklist.history || []), newHistoryItem],
      ...(isReviewDecision ? {
        reviewedBy: currentUser.uid,
        reviewedByName: currentUser.displayName || undefined,
        reviewedAt: now,
      } : {}),
    };

    checklists[index] = updatedChecklist;
    localDb.writeCollection(COLLECTION_NAME, checklists);

    await activityService.logActivity({
      action: status,
      targetId: id,
      targetName: checklist.name,
      type: 'Checklist'
    });

    if (status === 'Approved') {
      await recordService.createRecordFromChecklist(updatedChecklist);
    }

    if (status === 'Submitted') {
      await notificationService.notify(
        checklist.createdBy,
        'Checklist Submitted',
        `${checklist.name} has been submitted by ${currentUser.displayName}.`,
        'Submitted',
        checklist.projectId
      );
    } else if (status === 'Approved' || status === 'Rejected' || status === 'Rework') {
      await notificationService.notify(
        checklist.createdBy,
        `Checklist ${status}`,
        `Your checklist ${checklist.name} has been ${status.toLowerCase()}.`,
        status as any,
        checklist.projectId
      );
    }
  },

  async uploadImage(file: File): Promise<string> {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
    });
  }
};
