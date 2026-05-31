import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  query 
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { User, Role } from '../types';
import { USERS, ROLES } from '../constants';

const USERS_COLLECTION = 'users';
const ROLES_COLLECTION = 'roles';

export const userService = {
  /**
   * Synchronizes the currently authenticated user with Firestore 'users' collection.
   * Safe to call on login or App startup.
   */
  async syncCurrentUser(): Promise<User | null> {
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) return null;

      const userDocRef = doc(db, USERS_COLLECTION, currentUser.uid);
      const docSnap = await getDoc(userDocRef);

      const now = new Date().toISOString();
      let userRole = 'Standard User';
      let userPermissions = [
        'View Projects',
        'Edit Own Work'
      ];

      // Auto-promote first setup user or specific workspace user to Admin
      const email = currentUser.email || '';
      if (email === 'manojkumartpt15@gmail.com' || email.includes('admin') || !docSnap.exists()) {
        const usersSnapshot = await getDocs(collection(db, USERS_COLLECTION));
        if (usersSnapshot.empty || email === 'manojkumartpt15@gmail.com') {
          userRole = 'Super Admin';
          userPermissions = ['Billing', 'Security', 'User Management', 'Roles', 'System Settings', 'Analytics', 'Projects', 'Templates', 'User View'];
        }
      }

      const userData: User = {
        id: currentUser.uid,
        name: currentUser.displayName || 'Enterprise Member',
        email: email,
        avatar: currentUser.photoURL || 'https://lh3.googleusercontent.com/aida-public/AB6AXuBeH3gigh1NKWpCf_Xjz8tJtY7EysuU27dsZRZh9AhRILN3G_v3YfkhN_UwdsyXjLCXGYMahCTjHg671mknwrH7MQ_5Gw5uMWxGeYi1oNj26LOw18y1K1LdKWtcSGdqHfO7OT7AMUrQ0AIbfezWKdfSK0VL4ETrjRuqL58UBnNhF0w3qfRw2U4bBNRyQ92VseMHh-kAO4RkNi227YPqngh56wBqjc2xz94BjdeHEAsVONAgTtGSNGEuOeNF4WYcmhVA1N9ACK_IgQZD',
        role: userRole,
        status: 'Active',
        permissions: userPermissions,
      };

      if (docSnap.exists()) {
        const existingData = docSnap.data() as User;
        // Keep the role, permissions, and status of existing doc, just refresh visual profiling
        const updatedUser: User = {
          ...userData,
          role: existingData.role || userData.role,
          permissions: existingData.permissions || userData.permissions,
          status: existingData.status || userData.status,
        };
        await setDoc(userDocRef, updatedUser, { merge: true });
        return updatedUser;
      } else {
        await setDoc(userDocRef, userData);
        return userData;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${USERS_COLLECTION}/current`);
      return null;
    }
  },

  /**
   * Retrieves all users from the Firestore 'users' collection.
   * Runs seed logic if empty.
   */
  async getUsers(): Promise<User[]> {
    try {
      const q = collection(db, USERS_COLLECTION);
      const snapshot = await getDocs(q);
      
      if (snapshot.empty) {
        // Seed initial users from constants
        console.log('Seeding initial users collection...');
        const seedUsers = [...USERS];
        for (const u of seedUsers) {
          await setDoc(doc(db, USERS_COLLECTION, u.id), u);
        }
        
        // Add current logged-in user if available
        if (auth.currentUser) {
          const mainUser = await this.syncCurrentUser();
          if (mainUser) {
            seedUsers.push(mainUser);
          }
        }
        return seedUsers;
      }

      let fetchedUsers = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as User[];

      // Always sync/append the current user dynamically if they loaded successfully but are somehow missing
      if (auth.currentUser && !fetchedUsers.some(u => u.id === auth.currentUser?.uid)) {
        const mainUser = await this.syncCurrentUser();
        if (mainUser) {
          fetchedUsers.push(mainUser);
        }
      }

      return fetchedUsers;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, USERS_COLLECTION);
      return [];
    }
  },

  /**
   * Saves or updates a user document inside firestore.
   */
  async saveUser(user: User): Promise<void> {
    try {
      await setDoc(doc(db, USERS_COLLECTION, user.id), user);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${USERS_COLLECTION}/${user.id}`);
    }
  },

  /**
   * Deletes a user document or sets status to Suspended.
   */
  async deleteUser(userId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, USERS_COLLECTION, userId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${USERS_COLLECTION}/${userId}`);
    }
  },

  /**
   * Retrieves roles from DB or seeds defaults.
   */
  async getRoles(): Promise<Role[]> {
    try {
      const snapshot = await getDocs(collection(db, ROLES_COLLECTION));
      if (snapshot.empty) {
        console.log('Seeding initial roles...');
        for (const r of ROLES) {
          await setDoc(doc(db, ROLES_COLLECTION, r.id), r);
        }
        return ROLES;
      }
      return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Role[];
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, ROLES_COLLECTION);
      return [];
    }
  },

  /**
   * Saves or updates a role document in firestore.
   */
  async saveRole(role: Role): Promise<void> {
    try {
      await setDoc(doc(db, ROLES_COLLECTION, role.id), role);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${ROLES_COLLECTION}/${role.id}`);
    }
  },

  /**
   * Deletes a role.
   */
  async deleteRole(roleId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, ROLES_COLLECTION, roleId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${ROLES_COLLECTION}/${roleId}`);
    }
  }
};
