import { localDb } from '../lib/localDb';
import { currentUser } from '../lib/session';
import { Activity } from '../types';

const COLLECTION_NAME = 'activities';

export const activityService = {
  async logActivity(activity: Omit<Activity, 'id' | 'createdAt' | 'userId' | 'userName' | 'avatar'>) {
    const activities = localDb.readCollection<Activity>(COLLECTION_NAME);

    const newActivity: Activity = {
      ...activity,
      id: localDb.generateId('act'),
      userId: currentUser.uid,
      userName: currentUser.displayName || 'System User',
      avatar: currentUser.photoURL || undefined,
      createdAt: new Date().toISOString(),
    };

    activities.push(newActivity);
    localDb.writeCollection(COLLECTION_NAME, activities);
  },

  async getRecentActivities(pageSize = 10, offset = 0) {
    const sorted = localDb.readCollection<Activity>(COLLECTION_NAME)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const activities = sorted.slice(offset, offset + pageSize);

    return {
      activities,
      nextOffset: offset + activities.length
    };
  }
};
