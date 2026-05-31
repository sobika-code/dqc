import { 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  or,
  orderBy 
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { Template, ChecklistItem, WorkflowStatus } from '../types';
import { activityService } from './activityService';
import { notificationService } from './notificationService';

const COLLECTION_NAME = 'templates';

export const templateService = {
  async getTemplates() {
    try {
      if (!auth.currentUser) return [];
      const userId = auth.currentUser.uid;
      // Secure OR query to get user's own templates or published templates
      const q = query(
        collection(db, COLLECTION_NAME),
        or(
          where('createdBy', '==', userId),
          where('status', '==', 'Published')
        )
      );
      const snapshot = await getDocs(q);
      const templates = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Template[];
      // Client-side sort to avoid missing Firestore index errors
      return templates.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
      return [];
    }
  },

  async getTemplate(id: string) {
    try {
      const docRef = doc(db, COLLECTION_NAME, id);
      const snapshot = await getDoc(docRef);
      if (snapshot.exists()) {
        return { id: snapshot.id, ...snapshot.data() } as Template;
      }
      return null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `${COLLECTION_NAME}/${id}`);
      return null;
    }
  },

  async createTemplate(template: Omit<Template, 'id' | 'createdBy' | 'createdAt' | 'updatedAt' | 'versions'>) {
    try {
      if (!auth.currentUser) throw new Error('Unauthorized');

      const now = new Date().toISOString();
      const newTemplate = {
        ...template,
        createdBy: auth.currentUser.uid,
        createdAt: now,
        updatedAt: now,
        versions: [{
          id: 'v1',
          version: '1.0',
          date: now,
          author: auth.currentUser.displayName || 'Alex Rivera',
          changes: 'Initial creation'
        }]
      };

      const docRef = await addDoc(collection(db, COLLECTION_NAME), newTemplate);
      
      await activityService.logActivity({
        action: 'Created',
        targetId: docRef.id,
        targetName: template.name,
        type: 'Template'
      });

      return docRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, COLLECTION_NAME);
      throw error;
    }
  },

  async updateTemplate(id: string, updates: Partial<Template>) {
    try {
      if (!auth.currentUser) throw new Error('Unauthorized');

      const docRef = doc(db, COLLECTION_NAME, id);
      const now = new Date().toISOString();
      
      await updateDoc(docRef, {
        ...updates,
        updatedAt: now
      });

      await activityService.logActivity({
        action: 'Updated',
        targetId: id,
        targetName: updates.name || 'Template',
        type: 'Template'
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${COLLECTION_NAME}/${id}`);
      throw error;
    }
  },

  async updateStatus(id: string, status: WorkflowStatus, comment?: string) {
    try {
      if (!auth.currentUser) throw new Error('Unauthorized');

      const template = await this.getTemplate(id);
      if (!template) throw new Error('Template not found');

      const docRef = doc(db, COLLECTION_NAME, id);
      await updateDoc(docRef, { 
        status,
        updatedAt: new Date().toISOString()
      });

      await activityService.logActivity({
        action: status,
        targetId: id,
        targetName: template.name,
        type: 'Template'
      });

      // Notify relevant users (e.g. admins or creator)
      if (status === 'Submitted') {
        // Find admins and notify (simplified)
        await notificationService.notify(
          template.createdBy, // For now notify self - in real app would be reviewer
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
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${COLLECTION_NAME}/${id}`);
      throw error;
    }
  },

  async deleteTemplate(id: string, name: string) {
    try {
      await deleteDoc(doc(db, COLLECTION_NAME, id));
      await activityService.logActivity({
        action: 'Deleted',
        targetId: id,
        targetName: name,
        type: 'Template'
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${COLLECTION_NAME}/${id}`);
      throw error;
    }
  }
};
