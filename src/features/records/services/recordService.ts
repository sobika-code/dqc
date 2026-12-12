import { localDb } from '@/src/shared/lib/localDb';
import { currentUser } from '@/src/features/auth/services/session';
import { ChecklistRecord, Checklist } from '@/src/types';
import { activityService } from '@/src/features/activity/services/activityService';

const COLLECTION_NAME = 'records';

export const recordService = {
  async getRecords(projectId?: string) {
    const userId = currentUser.uid;
    let records = localDb.readCollection<ChecklistRecord>(COLLECTION_NAME)
      .filter(r => r.approvedBy === userId || (r as any).completedById === userId);

    if (projectId) {
      records = records.filter(r => r.projectId === projectId);
    }

    return records.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async createRecordFromChecklist(checklist: Checklist) {
    const records = localDb.readCollection<ChecklistRecord>(COLLECTION_NAME);

    const now = new Date().toISOString();
    const newRecord: ChecklistRecord & { completedById: string } = {
      id: localDb.generateId('rec'),
      checklistId: checklist.id,
      templateId: checklist.templateId,
      projectId: checklist.projectId,
      projectName: checklist.projectName,
      templateName: checklist.templateName || checklist.name,
      completedBy: checklist.assignedTo,
      completedById: (checklist as any).assignedToId || checklist.createdBy,
      approvedBy: currentUser.uid,
      items: checklist.items,
      createdAt: now,
      inspectionCode: checklist.inspectionCode,
      docNo: checklist.docNo,
      revision: checklist.revision,
      productName: checklist.productName,
      productId: checklist.productId,
      inspectionDate: checklist.inspectionDate,
      approvedByName: checklist.reviewedByName,
      approvedAt: checklist.reviewedAt,
    };

    records.push(newRecord);
    localDb.writeCollection(COLLECTION_NAME, records);

    await activityService.logActivity({
      action: 'Created',
      targetId: newRecord.id,
      targetName: checklist.name,
      type: 'Record'
    });

    return newRecord.id;
  }
};
