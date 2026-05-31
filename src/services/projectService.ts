import { 
  collection, 
  doc, 
  addDoc, 
  getDocs, 
  getDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy,
  or,
  getDocFromServer,
  getDocsFromServer,
  serverTimestamp,
  Timestamp,
  DocumentData,
  QueryDocumentSnapshot
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { Project, ProjectStatus } from '../types';
import { activityService } from './activityService';
import { notificationService } from './notificationService';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const COLLECTION_NAME = 'projects';

const mapProject = (snapshot: QueryDocumentSnapshot<DocumentData>): Project => {
  const data = snapshot.data();
  return {
    ...data,
    id: snapshot.id,
  } as Project;
};

export const projectService = {
  async testConnection() {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return true;
    } catch (error: any) {
      if (error.code === 'permission-denied') return true;
      console.error('Firestore connection error:', error);
      return false;
    }
  },

  async getProjects(filters?: { status?: ProjectStatus; createdByMe?: boolean }) {
    try {
      if (!auth.currentUser) return [];
      
      const userId = auth.currentUser.uid;
      let q = query(collection(db, COLLECTION_NAME));
      
      if (filters?.createdByMe) {
        q = query(q, where('createdBy', '==', userId));
      } else {
        // Show assigned or created projects to satisfy RBAC rules
        q = query(q, or(
          where('createdBy', '==', userId),
          where('assigneeIds', 'array-contains', userId)
        ));
      }
      
      if (filters?.status) {
        q = query(q, where('status', '==', filters.status));
      }

      q = query(q, orderBy('createdAt', 'desc'));

      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(mapProject);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
      return [];
    }
  },

  async createProject(projectData: Partial<Project>) {
    try {
      if (!auth.currentUser) throw new Error('Unauthorized');
      
      const newProject = {
        ...projectData,
        createdBy: auth.currentUser.uid,
        createdAt: new Date().toISOString(),
        progress: 0,
        status: 'Pending',
        team: [],
        assigneeIds: projectData.assigneeIds || [auth.currentUser.uid],
      };

      const docRef = await addDoc(collection(db, COLLECTION_NAME), newProject);
      const projectWithId = { ...newProject, id: docRef.id } as Project;

      // Log Activity
      await activityService.logActivity({
        action: 'Created',
        targetId: docRef.id,
        targetName: projectWithId.name,
        type: 'Project'
      });

      // Notify assignees
      for (const assigneeId of projectWithId.assigneeIds) {
        if (assigneeId !== auth.currentUser.uid) {
          await notificationService.notify(
            assigneeId, 
            'New Project Assigned', 
            `You have been assigned to ${projectWithId.name}`, 
            'Created',
            projectWithId.id
          );
        }
      }

      return projectWithId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, COLLECTION_NAME);
    }
  },

  async updateProject(id: string, updates: Partial<Project>) {
    try {
      const docRef = doc(db, COLLECTION_NAME, id);
      const existingDoc = await getDoc(docRef);
      if (!existingDoc.exists()) throw new Error('Project not found');
      
      const oldData = existingDoc.data() as Project;
      await updateDoc(docRef, updates);

      // Log Activity
      await activityService.logActivity({
        action: 'Updated',
        targetId: id,
        targetName: updates.name || oldData.name,
        type: 'Project'
      });

      // Special notification for status changes
      if (updates.status && updates.status !== oldData.status) {
        const creatorId = oldData.createdBy;
        if (creatorId !== auth.currentUser?.uid) {
          await notificationService.notify(
            creatorId,
            'Project Status Changed',
            `Project ${oldData.name} is now ${updates.status}`,
            updates.status as any,
            id
          );
        }

        // Notify assignees too
        for (const assigneeId of oldData.assigneeIds) {
          if (assigneeId !== auth.currentUser?.uid) {
            await notificationService.notify(
              assigneeId,
              'Project Status Updated',
              `${oldData.name} has been moved to ${updates.status}`,
              updates.status as any,
              id
            );
          }
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${COLLECTION_NAME}/${id}`);
    }
  },

  async deleteProject(id: string) {
    try {
      const docRef = doc(db, COLLECTION_NAME, id);
      const existingDoc = await getDoc(docRef);
      const name = existingDoc.exists() ? existingDoc.data().name : 'Unknown';

      await deleteDoc(docRef);

      // Log Activity
      await activityService.logActivity({
        action: 'Deleted',
        targetId: id,
        targetName: name,
        type: 'Project'
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${COLLECTION_NAME}/${id}`);
    }
  }
};
