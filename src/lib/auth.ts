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
      avatar: '',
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
    // Password value is not checked — any password is accepted. Any email is
    // also accepted: unrecognized emails are auto-provisioned as a new user
    // on the spot rather than rejected, so sign-in never gets blocked.
    const normalizedEmail = email.trim().toLowerCase();
    const credentials = localDb.readCollection<Credential>(CREDENTIALS_COLLECTION);
    let match = credentials.find(c => c.email === normalizedEmail);

    const users = localDb.readCollection<User>(USERS_COLLECTION);
    let profile = match ? users.find(u => u.id === match!.userId) : undefined;

    if (!match || !profile) {
      const userId = localDb.generateId('user');
      const displayName = normalizedEmail.split('@')[0]
        .replace(/[._]+/g, ' ')
        .replace(/\b\w/g, c => c.toUpperCase());

      profile = {
        id: userId,
        name: displayName || 'New User',
        email: normalizedEmail,
        avatar: '',
        role: 'QC Inspector',
        status: 'Active',
        permissions: ['View Projects', 'Edit Own Work'],
      };
      users.push(profile);
      localDb.writeCollection(USERS_COLLECTION, users);

      match = { userId, email: normalizedEmail, password };
      const nextCredentials = credentials.filter(c => c.userId !== userId);
      nextCredentials.push(match);
      localDb.writeCollection(CREDENTIALS_COLLECTION, nextCredentials);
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
