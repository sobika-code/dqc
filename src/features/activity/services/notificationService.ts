import { localDb } from '@/src/shared/lib/localDb';
import { currentUser } from '@/src/features/auth/services/session';
import { Notification, NotificationType } from '@/src/types';

const COLLECTION_NAME = 'notifications';
const CHANGE_EVENT = `localdb_${COLLECTION_NAME}_changed`;

export const notificationService = {
  async notify(userId: string, title: string, message: string, type: NotificationType, projectId?: string) {
    const notifications = localDb.readCollection<Notification>(COLLECTION_NAME);

    const newNotification: Notification = {
      id: localDb.generateId('notif'),
      userId,
      title,
      message,
      type,
      projectId,
      read: false,
      createdAt: new Date().toISOString(),
    };

    notifications.push(newNotification);
    localDb.writeCollection(COLLECTION_NAME, notifications);
  },

  subscribeToNotifications(callback: (notifications: Notification[]) => void) {
    const load = () => {
      const notifications = localDb.readCollection<Notification>(COLLECTION_NAME)
        .filter(n => n.userId === currentUser.uid)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      callback(notifications);
    };

    load();
    window.addEventListener(CHANGE_EVENT, load);
    return () => window.removeEventListener(CHANGE_EVENT, load);
  },

  async markAsRead(notificationId: string) {
    const notifications = localDb.readCollection<Notification>(COLLECTION_NAME);
    const updated = notifications.map(n => n.id === notificationId ? { ...n, read: true } : n);
    localDb.writeCollection(COLLECTION_NAME, updated);
  },

  async markAllAsRead() {
    const notifications = localDb.readCollection<Notification>(COLLECTION_NAME);
    const updated = notifications.map(n => n.userId === currentUser.uid ? { ...n, read: true } : n);
    localDb.writeCollection(COLLECTION_NAME, updated);
  },

  async clearNotification(notificationId: string) {
    const notifications = localDb.readCollection<Notification>(COLLECTION_NAME);
    localDb.writeCollection(COLLECTION_NAME, notifications.filter(n => n.id !== notificationId));
  }
};
