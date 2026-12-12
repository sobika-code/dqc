import { localDb } from '@/src/shared/lib/localDb';
import { currentUser } from '@/src/features/auth/services/session';
import { User, Role, Template } from '@/src/types';
import { ROLES, USERS, QUALITY_TEAM } from '@/src/constants';

const USERS_COLLECTION = 'users';
const ROLES_COLLECTION = 'roles';
const DEMO_USERS_SEEDED_KEY = 'qc_automate_demo_users_seeded';
const TEAM_ROLES_KEY = 'qc_automate_team_roles_v1';

/**
 * Once per browser: makes sure the QARA Engineer role exists and every quality-team member
 * is in the directory with their assigned role (matched by name; missing members are added).
 * Later edits on the Users & Roles page are never overridden.
 */
function alignQualityTeam() {
  if (localStorage.getItem(TEAM_ROLES_KEY)) return;
  localStorage.setItem(TEAM_ROLES_KEY, '1');

  const roles = localDb.readCollection<Role>(ROLES_COLLECTION);
  if (roles.length > 0) {
    const missing = ROLES.filter(r => !roles.some(x => x.name.toLowerCase() === r.name.toLowerCase()));
    if (missing.length) localDb.writeCollection(ROLES_COLLECTION, [...roles, ...missing]);
  }

  const users = localDb.readCollection<User>(USERS_COLLECTION);
  for (const member of QUALITY_TEAM) {
    const permissions = ROLES.find(r => r.name === member.role)?.permissions || [];
    const existing = users.find(u => u.name.trim().toLowerCase() === member.name.toLowerCase());
    if (existing) {
      existing.role = member.role;
      existing.permissions = permissions;
    } else {
      users.push(USERS.find(u => u.name === member.name) || {
        id: `team-${member.name.toLowerCase()}`, name: member.name, email: `${member.name.toLowerCase()}@enterprise.com`,
        avatar: '', role: member.role, status: 'Active', permissions,
      });
    }
  }
  localDb.writeCollection(USERS_COLLECTION, users);

  // Sign-offs already recorded on IQC template revisions were stamped with the single signed-in
  // account; record them against the role holders (QARA Engineer prepares, Quality Head reviews/approves).
  const holder = (role: string) => QUALITY_TEAM.find(m => m.role === role)?.name;
  const templates = localDb.readCollection<Template>('templates');
  let changed = false;
  for (const t of templates) {
    if (t.moduleType !== 'IQC') continue;
    if (t.preparedByName) { t.preparedByName = holder('QARA Engineer'); changed = true; }
    if (t.reviewedByName) { t.reviewedByName = holder('Quality Head'); changed = true; }
    if (t.approvedByName) { t.approvedByName = holder('Quality Head'); changed = true; }
  }
  if (changed) localDb.writeCollection('templates', templates);
}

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
    alignQualityTeam();

    return localDb.readCollection<User>(USERS_COLLECTION);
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
