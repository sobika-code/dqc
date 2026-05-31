import { 
  collection, 
  addDoc, 
  query, 
  orderBy, 
  limit, 
  getDocs,
  startAfter,
  QueryDocumentSnapshot,
  DocumentData
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { Activity } from '../types';

const COLLECTION_NAME = 'activities';

export const activityService = {
  async logActivity(activity: Omit<Activity, 'id' | 'createdAt' | 'userId' | 'userName' | 'avatar'>) {
    try {
      if (!auth.currentUser) return;

      const newActivity = {
        ...activity,
        userId: auth.currentUser.uid,
        userName: auth.currentUser.displayName || 'System User',
        avatar: auth.currentUser.photoURL || undefined,
        createdAt: new Date().toISOString(),
      };

      await addDoc(collection(db, COLLECTION_NAME), newActivity);
    } catch (error) {
      console.error('Error logging activity:', error);
    }
  },

  async getRecentActivities(pageSize = 10, lastDoc?: QueryDocumentSnapshot<DocumentData>) {
    try {
      let q = query(
        collection(db, COLLECTION_NAME), 
        orderBy('createdAt', 'desc'), 
        limit(pageSize)
      );

      if (lastDoc) {
        q = query(q, startAfter(lastDoc));
      }

      const snapshot = await getDocs(q);
      const activities = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Activity[];

      return {
        activities,
        lastDoc: snapshot.docs[snapshot.docs.length - 1]
      };
    } catch (error) {
      console.error('Error fetching activities:', error);
      return { activities: [], lastDoc: undefined };
    }
  }
};
