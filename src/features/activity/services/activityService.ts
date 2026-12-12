import { localDb } from '@/src/shared/lib/localDb';
import { currentUser } from '@/src/features/auth/services/session';
import { Activity } from '@/src/types';

const COLLECTION_NAME = 'activities';

function projectTargetIds(projectId: string): Set<string> {
  const ids = new Set<string>([projectId]);

  localDb.readCollection<{ id: string; projectId?: string }>('checklists')
    .filter(c => c.projectId === projectId)
    .forEach(c => ids.add(c.id));

  localDb.readCollection<{ id: string; projectId?: string }>('templates')
    .filter(t => t.projectId === projectId)
    .forEach(t => ids.add(t.id));

  localDb.readCollection<{ id: string; projectId?: string }>('records')
    .filter(r => r.projectId === projectId)
    .forEach(r => ids.add(r.id));

  return ids;
}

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

  async getRecentActivities(pageSize = 10, offset = 0, projectId?: string) {
    let sorted = localDb.readCollection<Activity>(COLLECTION_NAME)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    if (projectId) {
      const ids = projectTargetIds(projectId);
      sorted = sorted.filter(a => ids.has(a.targetId));
    }

    const activities = sorted.slice(offset, offset + pageSize);

    return {
      activities,
      nextOffset: offset + activities.length
    };
  }
};
