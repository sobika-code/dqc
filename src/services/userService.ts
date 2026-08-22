import { localDb } from '../lib/localDb';
import { currentUser } from '../lib/session';
import { User, Role } from '../types';
import { ROLES, USERS } from '../constants';

const USERS_COLLECTION = 'users';
const ROLES_COLLECTION = 'roles';
const DEMO_USERS_SEEDED_KEY = 'qc_automate_demo_users_seeded';

export const userService = {
  /**
   * Looks up the profile for the current session user. The profile itself
   * is created at Super Admin setup time or when an admin invites a user
   * (see authService), so this is just a lookup, not an upsert.
   */
  async syncCurrentUser(): Promise<User | null> {
    if (!currentUser.uid) return null;
    const users = localDb.readCollection<User>(USERS_COLLECTION);
    return users.find(u => u.id === currentUser.uid) || null;
  },

  /**
   * Retrieves all users in the workspace directory. Seeds a handful of named
   * demo team members (once) so the directory isn't just the lone Super Admin.
   */
  async getUsers(): Promise<User[]> {
    let users = localDb.readCollection<User>(USERS_COLLECTION);

    if (!localStorage.getItem(DEMO_USERS_SEEDED_KEY)) {
      localStorage.setItem(DEMO_USERS_SEEDED_KEY, '1');
      const toAdd = USERS.filter(d => !users.some(u => u.id === d.id));
      if (toAdd.length > 0) {
        users = [...users, ...toAdd];
        localDb.writeCollection(USERS_COLLECTION, users);
      }
    }

    return users;
  },

  /**
   * Saves or updates a user record.
   */
  async saveUser(user: User): Promise<void> {
    const users = localDb.readCollection<User>(USERS_COLLECTION);
    const index = users.findIndex(u => u.id === user.id);
    if (index >= 0) {
      users[index] = user;
    } else {
      users.push(user);
    }
    localDb.writeCollection(USERS_COLLECTION, users);
  },

  /**
   * Deletes a user record.
   */
  async deleteUser(userId: string): Promise<void> {
    const users = localDb.readCollection<User>(USERS_COLLECTION);
    localDb.writeCollection(USERS_COLLECTION, users.filter(u => u.id !== userId));
  },

  /**
   * Retrieves roles, seeding defaults on first run.
   */
  async getRoles(): Promise<Role[]> {
    let roles = localDb.readCollection<Role>(ROLES_COLLECTION);
    if (roles.length === 0) {
      roles = [...ROLES];
      localDb.writeCollection(ROLES_COLLECTION, roles);
    }
    return roles;
  },

  /**
   * Saves or updates a role record.
   */
  async saveRole(role: Role): Promise<void> {
    const roles = localDb.readCollection<Role>(ROLES_COLLECTION);
    const index = roles.findIndex(r => r.id === role.id);
    if (index >= 0) {
      roles[index] = role;
    } else {
      roles.push(role);
    }
    localDb.writeCollection(ROLES_COLLECTION, roles);
  },

  /**
   * Deletes a role.
   */
  async deleteRole(roleId: string): Promise<void> {
    const roles = localDb.readCollection<Role>(ROLES_COLLECTION);
    localDb.writeCollection(ROLES_COLLECTION, roles.filter(r => r.id !== roleId));
  }
};
