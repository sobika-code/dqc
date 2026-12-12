import { localDb } from '@/src/shared/lib/localDb';
import { currentUser } from '@/src/features/auth/services/session';
import { BOM, BOMComponent } from '@/src/types';
import { activityService } from '@/src/features/activity/services/activityService';
import { formatRevision } from '@/src/shared/lib/versioning';

const COLLECTION_NAME = 'boms';

export const bomService = {
  async getBOMs(projectId?: string) {
    let boms = localDb.readCollection<BOM>(COLLECTION_NAME);
    if (projectId) boms = boms.filter(b => b.projectId === projectId);
    return boms.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  },

  async getBOM(id: string) {
    const boms = localDb.readCollection<BOM>(COLLECTION_NAME);
    return boms.find(b => b.id === id) || null;
  },

  /** The latest editable (Draft) BOM for a project, if one exists. */
  async getDraftBOM(projectId: string) {
    const boms = await this.getBOMs(projectId);
    return boms.find(b => b.status === 'Draft') || null;
  },

  /** Every Published BOM revision for a project, newest first — lets an IQC inspection be created against any of them, not just the latest. */
  async getPublishedBOMs(projectId: string) {
    const boms = await this.getBOMs(projectId);
    return boms.filter(b => b.status === 'Published').sort((a, b) => b.revisionNumber - a.revisionNumber);
  },

  /** Most recent Published BOM for a project — the sensible default when creating a new IQC inspection. */
  async getLatestPublishedBOM(projectId: string) {
    const published = await this.getPublishedBOMs(projectId);
    return published[0] || null;
  },

  async createBOM(projectId: string, projectName: string) {
    const boms = localDb.readCollection<BOM>(COLLECTION_NAME);
    const now = new Date().toISOString();
    const newBOM: BOM = {
      id: localDb.generateId('bom'),
      projectId,
      projectName,
      revision: formatRevision(0),
      revisionNumber: 0,
      components: [],
      status: 'Draft',
      createdBy: currentUser.uid,
      createdAt: now,
      updatedAt: now,
    };
    boms.push(newBOM);
    localDb.writeCollection(COLLECTION_NAME, boms);

    await activityService.logActivity({
      action: 'Created',
      targetId: newBOM.id,
      targetName: `${projectName} BOM`,
      type: 'BOM'
    });

    return newBOM;
  },

  async updateBOM(id: string, updates: Partial<BOM>) {
    const boms = localDb.readCollection<BOM>(COLLECTION_NAME);
    const index = boms.findIndex(b => b.id === id);
    if (index === -1) throw new Error('BOM not found');
    boms[index] = { ...boms[index], ...updates, updatedAt: new Date().toISOString() };
    localDb.writeCollection(COLLECTION_NAME, boms);
    return boms[index];
  },

  async addComponent(bomId: string, component: Omit<BOMComponent, 'id' | 'order'>) {
    const bom = await this.getBOM(bomId);
    if (!bom) throw new Error('BOM not found');
    if (bom.status !== 'Draft') throw new Error('Published BOMs are locked — create a new revision to add components.');

    const newComponent: BOMComponent = {
      ...component,
      id: localDb.generateId('comp'),
      order: bom.components.length,
    };
    return this.updateBOM(bomId, { components: [...bom.components, newComponent] });
  },

  async updateComponent(bomId: string, componentId: string, updates: Partial<BOMComponent>) {
    const bom = await this.getBOM(bomId);
    if (!bom) throw new Error('BOM not found');
    if (bom.status !== 'Draft') throw new Error('Published BOMs are locked — create a new revision to edit components.');

    const components = bom.components.map(c => c.id === componentId ? { ...c, ...updates } : c);
    return this.updateBOM(bomId, { components });
  },

  async deleteComponent(bomId: string, componentId: string) {
    const bom = await this.getBOM(bomId);
    if (!bom) throw new Error('BOM not found');
    if (bom.status !== 'Draft') throw new Error('Published BOMs are locked — create a new revision to remove components.');

    return this.updateBOM(bomId, { components: bom.components.filter(c => c.id !== componentId) });
  },

  /**
   * Locks the BOM (Published BOMs can't be edited — matches Template
   * revision-control). Existing IQC inspections keep referencing whatever
   * revision string they were created under; this never rewrites them.
   */
  async publishBOM(bomId: string) {
    const bom = await this.getBOM(bomId);
    if (!bom) throw new Error('BOM not found');

    const updated = await this.updateBOM(bomId, { status: 'Published' });

    await activityService.logActivity({
      action: 'Published',
      targetId: bomId,
      targetName: `${bom.projectName} BOM ${bom.revision}`,
      type: 'BOM'
    });

    return updated;
  },

  /** Clones the latest Published BOM's components into a new editable Draft revision. */
  async createNewRevision(projectId: string, projectName: string) {
    const existing = await this.getBOMs(projectId);
    if (existing.some(b => b.status === 'Draft')) {
      throw new Error('A draft revision already exists for this project.');
    }
    const latest = existing.sort((a, b) => b.revisionNumber - a.revisionNumber)[0];
    const nextNumber = latest ? latest.revisionNumber + 1 : 0;

    const boms = localDb.readCollection<BOM>(COLLECTION_NAME);
    const now = new Date().toISOString();
    const newBOM: BOM = {
      id: localDb.generateId('bom'),
      projectId,
      projectName,
      revision: formatRevision(nextNumber),
      revisionNumber: nextNumber,
      components: (latest?.components || []).map(c => ({ ...c, id: localDb.generateId('comp') })),
      status: 'Draft',
      createdBy: currentUser.uid,
      createdAt: now,
      updatedAt: now,
    };
    boms.push(newBOM);
    localDb.writeCollection(COLLECTION_NAME, boms);

    await activityService.logActivity({
      action: 'Created',
      targetId: newBOM.id,
      targetName: `${projectName} BOM ${newBOM.revision}`,
      type: 'BOM'
    });

    return newBOM;
  },

  async deleteBOM(id: string) {
    const boms = localDb.readCollection<BOM>(COLLECTION_NAME);
    localDb.writeCollection(COLLECTION_NAME, boms.filter(b => b.id !== id));
  }
};
