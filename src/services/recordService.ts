import { 
  collection, 
  addDoc, 
  getDocs, 
  query, 
  where, 
  or,
  orderBy 
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { ChecklistRecord, Checklist } from '../types';
import { activityService } from './activityService';

const COLLECTION_NAME = 'records';

export const recordService = {
  async getRecords(projectId?: string) {
    try {
      if (!auth.currentUser) return [];
      const userId = auth.currentUser.uid;
      // Secure OR query to get records approved by or completed by the current user
      let q = query(
        collection(db, COLLECTION_NAME),
        or(
          where('approvedBy', '==', userId),
          where('completedById', '==', userId)
        )
      );
      if (projectId) {
        q = query(q, where('projectId', '==', projectId));
      }
      const snapshot = await getDocs(q);
      const records = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as ChecklistRecord[];
      // Client-side sort to avoid missing Firestore index errors
      return records.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
      return [];
    }
  },

  async createRecordFromChecklist(checklist: Checklist) {
    try {
      if (!auth.currentUser) throw new Error('Unauthorized');

      const now = new Date().toISOString();
      const newRecord: Omit<ChecklistRecord, 'id'> & { completedById: string } = {
        checklistId: checklist.id,
        templateId: checklist.templateId,
        projectId: checklist.projectId,
        projectName: checklist.projectName,
        templateName: checklist.name,
        completedBy: checklist.assignedTo,
        completedById: (checklist as any).assignedToId || checklist.createdBy,
        approvedBy: auth.currentUser.uid,
        items: checklist.items,
        createdAt: now
      };

      const docRef = await addDoc(collection(db, COLLECTION_NAME), newRecord);
      
      await activityService.logActivity({
        action: 'Created',
        targetId: docRef.id,
        targetName: checklist.name,
        type: 'Record'
      });

      return docRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, COLLECTION_NAME);
      throw error;
    }
  }
};
