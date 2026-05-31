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
import { Checklist, WorkflowStatus, ChecklistItem } from '../types';
import { activityService } from './activityService';
import { notificationService } from './notificationService';
import { recordService } from './recordService';

const COLLECTION_NAME = 'checklists';

export const checklistService = {
  async getChecklists(projectId?: string) {
    try {
      if (!auth.currentUser) return [];
      const userId = auth.currentUser.uid;
      // Secure OR query to get checklists created by or assigned to the current user
      let q = query(
        collection(db, COLLECTION_NAME),
        or(
          where('createdBy', '==', userId),
          where('assignedToId', '==', userId)
        )
      );
      if (projectId) {
        q = query(q, where('projectId', '==', projectId));
      }
      const snapshot = await getDocs(q);
      const checklists = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Checklist[];
      // Client-side sort to avoid missing Firestore index errors
      return checklists.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
      return [];
    }
  },

  async getChecklist(id: string) {
    try {
      const docRef = doc(db, COLLECTION_NAME, id);
      const snapshot = await getDoc(docRef);
      if (snapshot.exists()) {
        return { id: snapshot.id, ...snapshot.data() } as Checklist;
      }
      return null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `${COLLECTION_NAME}/${id}`);
      return null;
    }
  },

  async createChecklist(checklist: Omit<Checklist, 'id' | 'createdBy' | 'createdAt' | 'updatedAt' | 'history'> & { assignedToId?: string }) {
    try {
      if (!auth.currentUser) throw new Error('Unauthorized');

      const now = new Date().toISOString();
      const newChecklist = {
        ...checklist,
        assignedToId: checklist.assignedToId || auth.currentUser.uid,
        createdBy: auth.currentUser.uid,
        createdAt: now,
        updatedAt: now,
        history: [{
          status: 'Draft',
          userId: auth.currentUser.uid,
          timestamp: now
        }]
      };

      const docRef = await addDoc(collection(db, COLLECTION_NAME), newChecklist);
      
      await activityService.logActivity({
        action: 'Created',
        targetId: docRef.id,
        targetName: checklist.name,
        type: 'Checklist'
      });

      return docRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, COLLECTION_NAME);
      throw error;
    }
  },

  async updateChecklist(id: string, updates: Partial<Checklist>) {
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
        targetName: updates.name || 'Checklist',
        type: 'Checklist'
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${COLLECTION_NAME}/${id}`);
      throw error;
    }
  },

  async updateStatus(id: string, status: WorkflowStatus, comment?: string) {
    try {
      if (!auth.currentUser) throw new Error('Unauthorized');

      const checklist = await this.getChecklist(id);
      if (!checklist) throw new Error('Checklist not found');

      const docRef = doc(db, COLLECTION_NAME, id);
      const now = new Date().toISOString();
      
      const newHistoryItem = {
        status,
        userId: auth.currentUser.uid,
        comment,
        timestamp: now
      };

      await updateDoc(docRef, { 
        status,
        updatedAt: now,
        history: [...(checklist.history || []), newHistoryItem]
      });

      await activityService.logActivity({
        action: status,
        targetId: id,
        targetName: checklist.name,
        type: 'Checklist'
      });

      // Special handling for approval -> Record creation
      if (status === 'Approved') {
        await recordService.createRecordFromChecklist(checklist);
      }

      // Notifications
      if (status === 'Submitted') {
        await notificationService.notify(
          checklist.createdBy, // Notify creator/admin
          'Checklist Submitted',
          `${checklist.name} has been submitted by ${auth.currentUser.displayName}.`,
          'Submitted',
          checklist.projectId
        );
      } else if (status === 'Approved' || status === 'Rejected' || status === 'Rework') {
        await notificationService.notify(
          checklist.createdBy, // Notify creator
          `Checklist ${status}`,
          `Your checklist ${checklist.name} has been ${status.toLowerCase()}.`,
          status as any,
          checklist.projectId
        );
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${COLLECTION_NAME}/${id}`);
      throw error;
    }
  },

  // Mocking upload for now - in real app would use Firebase Storage
  async uploadImage(file: File): Promise<string> {
    // This is a dummy implementation since we don't have storage configured in the tool yet
    // In a real app we'd use storageRef, uploadBytes, getDownloadURL
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
    });
  }
};
