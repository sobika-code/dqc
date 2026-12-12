import { localDb } from '@/src/shared/lib/localDb';
import { currentUser } from '@/src/features/auth/services/session';
import { IQCInspection, IQCComponentInspection, WorkflowStatus } from '@/src/types';
import { activityService } from '@/src/features/activity/services/activityService';
import { notificationService } from '@/src/features/activity/services/notificationService';
import { generateIQCCode } from '@/src/shared/lib/versioning';

const COLLECTION_NAME = 'iqc_inspections';

export const iqcService = {
  async getIQCInspections() {
    const userId = currentUser.uid;
    const inspections = localDb.readCollection<IQCInspection>(COLLECTION_NAME)
      .filter(i => i.createdBy === userId);
    return inspections.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  },

  async getIQCInspection(id: string) {
    const inspections = localDb.readCollection<IQCInspection>(COLLECTION_NAME);
    return inspections.find(i => i.id === id) || null;
  },

  async createIQCInspection(input: {
    projectId: string;
    projectName: string;
    bomId: string;
    bomRevision: string;
    supplierName?: string;
    grnNo?: string;
    inspectionDate?: string;
    templateId?: string;
    templateName?: string;
    templateRevision?: string;
    inspector?: string;
    site?: string;
    category?: string;
    iqcCreationMode?: 'withBom' | 'withoutBom';
    images?: string[];
    components: Omit<IQCComponentInspection, 'id' | 'slNo' | 'status' | 'disposition' | 'updatedAt'>[];
  }) {
    const inspections = localDb.readCollection<IQCInspection>(COLLECTION_NAME);
    const thisYear = new Date().getFullYear();
    const codesThisYear = inspections.filter(i => i.inspectionCode?.includes(`-${thisYear}-`)).length;

    // SL. No. is one continuous running ledger across every IQC inspection
    // ever recorded (company-wide), matching the original IQC Log — never
    // reset per-inspection, never reused.
    let nextSlNo = inspections.reduce((max, i) => Math.max(max, ...i.components.map(c => c.slNo || 0), 0), 0) + 1;

    const now = new Date().toISOString();
    const newInspection: IQCInspection = {
      id: localDb.generateId('iqc'),
      inspectionCode: generateIQCCode(codesThisYear),
      projectId: input.projectId,
      projectName: input.projectName,
      bomId: input.bomId,
      bomRevision: input.bomRevision,
      name: `IQC — ${input.projectName}`,
      supplierName: input.supplierName,
      grnNo: input.grnNo,
      inspectionDate: input.inspectionDate,
      inspector: input.inspector || currentUser.displayName || 'Inspector',
      iqcCreationMode: input.iqcCreationMode,
      images: input.images,
      site: input.site,
      category: input.category,
      templateId: input.templateId,
      templateName: input.templateName,
      templateRevision: input.templateRevision,
      components: input.components.map(c => ({
        ...c,
        id: localDb.generateId('iqcc'),
        slNo: nextSlNo++,
        disposition: 'Pending',
        status: 'Pending',
        updatedAt: now,
      })),
      status: 'Draft',
      createdBy: currentUser.uid,
      createdAt: now,
      updatedAt: now,
    };

    inspections.push(newInspection);
    localDb.writeCollection(COLLECTION_NAME, inspections);

    await activityService.logActivity({
      action: 'Created',
      targetId: newInspection.id,
      targetName: newInspection.name,
      type: 'IQC'
    });

    return newInspection;
  },

  async updateIQCInspection(id: string, updates: Partial<IQCInspection>) {
    const inspections = localDb.readCollection<IQCInspection>(COLLECTION_NAME);
    const index = inspections.findIndex(i => i.id === id);
    if (index === -1) throw new Error('IQC inspection not found');
    // Hard enforcement, not just a UI convention: once Approved, this record is
    // permanent. The UI already prevents reaching this call for an Approved
    // inspection (everything opens read-only, every action gated to Draft/Rework),
    // but this is the one place that guarantees it can never slip through.
    if (inspections[index].status === 'Approved' || inspections[index].status === 'Completed') {
      throw new Error('This IQC inspection is Approved and is a permanent record — it cannot be edited.');
    }
    inspections[index] = { ...inspections[index], ...updates, updatedAt: new Date().toISOString() };
    localDb.writeCollection(COLLECTION_NAME, inspections);
    return inspections[index];
  },

  async updateComponentInspection(inspectionId: string, componentInspectionId: string, updates: Partial<IQCComponentInspection>) {
    const inspection = await this.getIQCInspection(inspectionId);
    if (!inspection) throw new Error('IQC inspection not found');

    const components = inspection.components.map(c =>
      c.id === componentInspectionId ? { ...c, ...updates, updatedAt: new Date().toISOString() } : c
    );
    return this.updateIQCInspection(inspectionId, { components });
  },

  async updateStatus(id: string, status: WorkflowStatus) {
    const inspection = await this.getIQCInspection(id);
    if (!inspection) throw new Error('IQC inspection not found');

    const isReviewDecision = status === 'Approved' || status === 'Rejected' || status === 'Rework';
    const updates: Partial<IQCInspection> = {
      status,
      ...(status === 'Submitted' ? {
        submittedBy: currentUser.uid,
        submittedByName: currentUser.displayName || undefined,
        submittedAt: new Date().toISOString(),
      } : {}),
      ...(isReviewDecision ? {
        reviewedBy: currentUser.uid,
        reviewedByName: currentUser.displayName || undefined,
        reviewedAt: new Date().toISOString(),
      } : {}),
    };

    const updated = await this.updateIQCInspection(id, updates);

    await activityService.logActivity({
      action: status,
      targetId: id,
      targetName: inspection.name,
      type: 'IQC'
    });

    if (status === 'Submitted') {
      await notificationService.notify(
        inspection.createdBy,
        'IQC Inspection Submitted',
        `${inspection.inspectionCode} is ready for review.`,
        'Submitted',
        inspection.projectId
      );
    } else if (status === 'Approved' || status === 'Rejected' || status === 'Rework') {
      await notificationService.notify(
        inspection.createdBy,
        status === 'Rework' ? 'IQC Inspection Returned' : `IQC Inspection ${status}`,
        status === 'Rework'
          ? `${inspection.inspectionCode} was returned for correction.`
          : `${inspection.inspectionCode} has been ${status.toLowerCase()}.`,
        status,
        inspection.projectId
      );
    }

    return updated;
  },

  async uploadImage(file: File): Promise<string> {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
    });
  },

  async deleteIQCInspection(id: string) {
    const inspections = localDb.readCollection<IQCInspection>(COLLECTION_NAME);
    const index = inspections.findIndex(i => i.id === id);
    if (index === -1) throw new Error('IQC inspection not found');
    const record = inspections[index];
    inspections.splice(index, 1);
    localDb.writeCollection(COLLECTION_NAME, inspections);
    await activityService.logActivity({
      action: 'Deleted',
      targetId: id,
      targetName: record.name,
      type: 'IQC',
    });
  },
};
