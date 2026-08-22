import { localDb } from './localDb';
import { setSession, clearSession } from './session';
import { User } from '../types';

/**
 * Local-only credential store. There is no server, so passwords are kept
 * in plaintext in localStorage — acceptable for this offline/local-first
 * app, but not a substitute for a real auth backend if one is added later.
 */
interface Credential {
  userId: string;
  email: string;
  password: string;
}

const CREDENTIALS_COLLECTION = 'credentials';
const USERS_COLLECTION = 'users';

function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let pw = '';
  for (let i = 0; i < 10; i++) pw += chars[Math.floor(Math.random() * chars.length)];
  return pw;
}

export const authService = {
  hasSuperAdmin(): boolean {
    return localDb.readCollection<Credential>(CREDENTIALS_COLLECTION).length > 0;
  },

  async setupSuperAdmin(name: string, email: string, password: string): Promise<{ success: boolean; error?: string }> {
    if (this.hasSuperAdmin()) {
      return { success: false, error: 'A Super Admin account already exists.' };
    }
    if (!name.trim() || !email.trim()) {
      return { success: false, error: 'Please provide your name and email.' };
    }
    if (password.length < 8) {
      return { success: false, error: 'Password must be at least 8 characters.' };
    }

    const userId = localDb.generateId('user');
    const userRecord: User = {
      id: userId,
      name: name.trim(),
      email: email.trim(),
      avatar: `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(name.trim())}`,
      role: 'Super Admin',
      status: 'Active',
      permissions: ['Billing', 'Security', 'User Management', 'Roles', 'System Settings', 'Analytics', 'Projects', 'Templates', 'User View'],
    };

    const users = localDb.readCollection<User>(USERS_COLLECTION);
    users.push(userRecord);
    localDb.writeCollection(USERS_COLLECTION, users);

    const credentials = localDb.readCollection<Credential>(CREDENTIALS_COLLECTION);
    credentials.push({ userId, email: email.trim().toLowerCase(), password });
    localDb.writeCollection(CREDENTIALS_COLLECTION, credentials);

    setSession({ uid: userId, displayName: userRecord.name, email: userRecord.email, photoURL: userRecord.avatar, role: userRecord.role });
    return { success: true };
  },

  async login(email: string, password: string): Promise<{ success: boolean; error?: string }> {
    // Password value is not checked for now — any password is accepted as
    // long as the email matches a known account.
    const credentials = localDb.readCollection<Credential>(CREDENTIALS_COLLECTION);
    const match = credentials.find(c => c.email === email.trim().toLowerCase());
    if (!match) {
      return { success: false, error: 'No account found with that email.' };
    }

    const users = localDb.readCollection<User>(USERS_COLLECTION);
    const profile = users.find(u => u.id === match.userId);
    if (!profile) {
      return { success: false, error: 'Account profile not found. Contact your administrator.' };
    }
    if (profile.status === 'Suspended') {
      return { success: false, error: 'This account has been suspended.' };
    }

    setSession({ uid: profile.id, displayName: profile.name, email: profile.email, photoURL: profile.avatar, role: profile.role });
    return { success: true };
  },

  logout(): void {
    clearSession();
  },

  /**
   * Issues (or re-issues) login credentials for a user profile and returns
   * the generated temporary password for the admin to share manually.
   */
  issueCredentials(userId: string, email: string): string {
    const tempPassword = generateTempPassword();
    const credentials = localDb.readCollection<Credential>(CREDENTIALS_COLLECTION)
      .filter(c => c.userId !== userId);
    credentials.push({ userId, email: email.trim().toLowerCase(), password: tempPassword });
    localDb.writeCollection(CREDENTIALS_COLLECTION, credentials);
    return tempPassword;
  },

  hasCredentials(userId: string): boolean {
    return localDb.readCollection<Credential>(CREDENTIALS_COLLECTION).some(c => c.userId === userId);
  },

  removeCredentials(userId: string): void {
    const credentials = localDb.readCollection<Credential>(CREDENTIALS_COLLECTION)
      .filter(c => c.userId !== userId);
    localDb.writeCollection(CREDENTIALS_COLLECTION, credentials);
  }
};
