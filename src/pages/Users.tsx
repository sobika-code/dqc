import React, { useState, useEffect } from 'react';
import { 
  Users as UsersIcon, 
  UserCheck, 
  UserPlus, 
  UserX, 
  FileDown, 
  Filter, 
  Search, 
  MoreVertical, 
  Edit, 
  Key, 
  ChevronLeft, 
  ChevronRight, 
  Plus, 
  Trash2, 
  Shield, 
  CheckCircle2, 
  X,
  RefreshCw,
  AlertCircle
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { User, Role } from '@/src/types';
import { userService } from '../services/userService';
import { authService } from '@/src/lib/auth';

export default function Users() {
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'All' | 'Admins' | 'Standard'>('All');

  // Roles modal state
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [newRole, setNewRole] = useState<Partial<Role>>({ name: '', description: '', permissions: [] });

  // Users modal state
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState('Standard User');
  const [newUserStatus, setNewUserStatus] = useState<'Active' | 'Offline' | 'Suspended'>('Active');
  const [newUserPermissions, setNewUserPermissions] = useState<string[]>([]);

  // Credentials modal (shown after inviting a new user or resetting a password)
  const [credentialResult, setCredentialResult] = useState<{ name: string; email: string; password: string } | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  const loadData = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const [fetchedUsers, fetchedRoles] = await Promise.all([
        userService.getUsers(),
        userService.getRoles()
      ]);
      setUsers(fetchedUsers);
      setRoles(fetchedRoles);
    } catch (err: any) {
      console.error('Error fetching users and roles:', err);
      setErrorMsg('Failed to synchronize and stream real-time workspace access logs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Compute stats dynamically from the real-time user database
  const totalUsersCount = users.length;
  const superAdminsCount = users.filter(u => u.role.toLowerCase().includes('admin')).length;
  const activeCount = users.filter(u => u.status === 'Active').length;
  const suspendedCount = users.filter(u => u.status === 'Suspended').length;

  const stats = [
    { label: 'Total Workspace Members', value: String(totalUsersCount), change: 'Synchronized live', icon: UsersIcon, color: 'text-primary', bg: 'bg-primary/10' },
    { label: 'Authorized Admins', value: String(superAdminsCount), change: 'Active now', icon: UserCheck, color: 'text-secondary', bg: 'bg-secondary-container/20' },
    { label: 'Active Sessions', value: String(activeCount), change: 'Status: Live', icon: UserPlus, color: 'text-tertiary', bg: 'bg-tertiary-fixed/30' },
    { label: 'Suspended Accounts', value: String(suspendedCount), change: 'Requires compliance review', icon: UserX, color: 'text-red-500', bg: 'bg-red-50' },
  ];

  // Open modal config for role
  const handleOpenRoleModal = (role?: Role) => {
    if (role) {
      setEditingRole(role);
      setNewRole(role);
    } else {
      setEditingRole(null);
      setNewRole({ name: '', description: '', permissions: [] });
    }
    setIsRoleModalOpen(true);
  };

  // Save Role to Firestore & Refetch
  const handleSaveRole = async () => {
    if (!newRole.name?.trim()) return;
    try {
      setLoading(true);
      const finalId = editingRole ? editingRole.id : `r-${Date.now()}`;
      const roleToSave: Role = {
        id: finalId,
        name: newRole.name,
        description: newRole.description || '',
        permissions: newRole.permissions || []
      };
      await userService.saveRole(roleToSave);
      await loadData();
      setIsRoleModalOpen(false);
    } catch (err) {
      console.error(err);
      setErrorMsg('Could not update role access registry.');
    } finally {
      setLoading(false);
    }
  };

  // Delete Role & Refetch
  const handleDeleteRole = async (id: string) => {
    if (!confirm('Are you sure you want to permanently delete this role definition?')) return;
    try {
      setLoading(true);
      await userService.deleteRole(id);
      await loadData();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Open modal config for User Invite or Edit
  const handleOpenUserModal = (user?: User) => {
    if (user) {
      setEditingUser(user);
      setNewUserName(user.name);
      setNewUserEmail(user.email);
      setNewUserRole(user.role);
      setNewUserStatus(user.status);
      setNewUserPermissions(user.permissions || []);
    } else {
      setEditingUser(null);
      setNewUserName('');
      setNewUserEmail('');
      setNewUserRole('Standard User');
      setNewUserStatus('Active');
      // Set standard default permissions for standard user
      const defaultRoleObj = roles.find(r => r.name === 'Standard User');
      setNewUserPermissions(defaultRoleObj ? defaultRoleObj.permissions : ['View Projects', 'Edit Own Work']);
    }
    setIsUserModalOpen(true);
  };

  // Save user to the workspace directory & refetch. New invites also get login credentials.
  const handleSaveUser = async () => {
    if (!newUserName.trim() || !newUserEmail.trim()) {
      alert('Please fill out all required fields.');
      return;
    }
    try {
      setLoading(true);
      const isNewUser = !editingUser;
      const finalId = editingUser ? editingUser.id : `u-${Date.now()}`;
      const userToSave: User = {
        id: finalId,
        name: newUserName,
        email: newUserEmail,
        role: newUserRole,
        status: newUserStatus,
        permissions: newUserPermissions,
        avatar: editingUser ? editingUser.avatar : `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(newUserName)}`
      };
      await userService.saveUser(userToSave);
      await loadData();
      setIsUserModalOpen(false);

      if (isNewUser) {
        const tempPassword = authService.issueCredentials(finalId, newUserEmail);
        setCredentialResult({ name: newUserName, email: newUserEmail, password: tempPassword });
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Could not save user authorization profile settings.');
    } finally {
      setLoading(false);
    }
  };

  // Reset a user's password and issue a fresh temporary one
  const handleResetPassword = (user: User) => {
    if (!confirm(`Generate a new temporary password for ${user.name}? Their current password will stop working.`)) return;
    const tempPassword = authService.issueCredentials(user.id, user.email);
    setCredentialResult({ name: user.name, email: user.email, password: tempPassword });
  };

  // Delete a user permanently, including their login credentials
  const handleDeleteUser = async (id: string) => {
    if (!confirm('Are you sure you want to permanently remove this user from workspace directory?')) return;
    try {
      setLoading(true);
      await userService.deleteUser(id);
      authService.removeCredentials(id);
      await loadData();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const togglePermission = (perm: string) => {
    const currentPerms = newRole.permissions || [];
    if (currentPerms.includes(perm)) {
      setNewRole({ ...newRole, permissions: currentPerms.filter(p => p !== perm) });
    } else {
      setNewRole({ ...newRole, permissions: [...currentPerms, perm] });
    }
  };

  const toggleUserPermission = (perm: string) => {
    if (newUserPermissions.includes(perm)) {
      setNewUserPermissions(newUserPermissions.filter(p => p !== perm));
    } else {
      setNewUserPermissions([...newUserPermissions, perm]);
    }
  };

  // Dropdown change for role in Edit User Modal
  const handleUserRoleChange = (selectedRole: string) => {
    setNewUserRole(selectedRole);
    // Automatically match the role definition's default permissions
    const matchedRole = roles.find(r => r.name === selectedRole);
    if (matchedRole) {
      setNewUserPermissions(matchedRole.permissions);
    }
  };

  const availablePermissions = [
    'Billing', 
    'Security', 
    'User Management', 
    'Roles', 
    'System Settings', 
    'Analytics', 
    'Projects', 
    'Templates', 
    'User View', 
    'View Projects', 
    'Edit Own Work'
  ];

  // Real-time client-side filters and searches over compiled live users state
  const queriedUsers = users.filter((usr) => {
    const matchesSearch = 
      usr.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      usr.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      usr.role.toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;

    if (activeTab === 'Admins') {
      return usr.role.toLowerCase().includes('admin');
    }
    if (activeTab === 'Standard') {
      return !usr.role.toLowerCase().includes('admin');
    }
    return true;
  });

  // Export CSV Helper helper function
  const handleExportCSV = () => {
    const headers = 'ID,Name,Email,Role,Status,Permissions\n';
    const rows = users.map(u => `"${u.id}","${u.name}","${u.email}","${u.role}","${u.status}","${u.permissions.join('; ')}"`).join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', `workforce-registry-${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Pagination slicing
  const totalPages = Math.ceil(queriedUsers.length / itemsPerPage) || 1;
  const paginatedUsers = queriedUsers.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <div className="space-y-10 pb-20">
      {/* Header Area */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div>
          <h2 className="text-3xl font-bold text-on-surface">Workspace Directory</h2>
          <p className="text-lg text-on-surface-variant font-medium mt-1">
            Audit workforce credentials, modify active roles, and synchronize security permissions dynamically.
          </p>
        </div>
        <div className="flex gap-3">
          <button 
            onClick={handleExportCSV}
            className="flex items-center gap-2 px-6 py-2.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-sm font-bold text-on-surface hover:bg-surface-container-low transition-all uppercase tracking-widest cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            Export CSV
          </button>
          <button 
            onClick={() => handleOpenUserModal()}
            className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-primary text-white text-sm font-bold shadow-md hover:brightness-110 active:scale-95 transition-all uppercase tracking-widest cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Invite Workspace User
          </button>
        </div>
      </div>

      {/* Database Error Banner */}
      {errorMsg && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          <div className="font-semibold text-sm">{errorMsg}</div>
          <button 
            onClick={loadData}
            className="ml-auto text-xs underline font-bold hover:text-red-900 flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry Sync
          </button>
        </div>
      )}

      {/* Grid Counters */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {stats.map((stat, i) => (
          <div key={i} className="bento-card">
            <div className="flex items-center justify-between mb-4">
              <span className={cn("p-2 rounded-lg", stat.bg, stat.color)}>
                <stat.icon className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">{stat.change}</span>
            </div>
            <p className="text-on-surface-variant text-xs font-bold uppercase tracking-widest">{stat.label}</p>
            <h3 className="text-2xl font-bold text-on-surface mt-1">{loading ? '...' : stat.value}</h3>
          </div>
        ))}
      </div>

      {/* Main Table Card */}
      <div className="bento-card p-0 overflow-hidden">
        {/* Table Top Controls */}
        <div className="p-6 border-b border-outline-variant flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="flex gap-4">
            <button 
              onClick={() => { setActiveTab('All'); setCurrentPage(1); }}
              className={cn(
                "px-4 py-2 rounded-lg font-bold text-xs uppercase tracking-widest transition-all",
                activeTab === 'All' ? "bg-primary-fixed text-on-primary-fixed" : "text-on-surface-variant hover:bg-surface-container-low"
              )}
            >
              All Members
            </button>
            <button 
              onClick={() => { setActiveTab('Admins'); setCurrentPage(1); }}
              className={cn(
                "px-4 py-2 rounded-lg font-bold text-xs uppercase tracking-widest transition-all",
                activeTab === 'Admins' ? "bg-primary-fixed text-on-primary-fixed" : "text-on-surface-variant hover:bg-surface-container-low"
              )}
            >
              Admins
            </button>
            <button 
              onClick={() => { setActiveTab('Standard'); setCurrentPage(1); }}
              className={cn(
                "px-4 py-2 rounded-lg font-bold text-xs uppercase tracking-widest transition-all",
                activeTab === 'Standard' ? "bg-primary-fixed text-on-primary-fixed" : "text-on-surface-variant hover:bg-surface-container-low"
              )}
            >
              Standard Users
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2" />
            <input 
              type="text"
              placeholder="Search by name, email, role..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
              className="pl-9 pr-4 py-2 bg-surface-container-low border border-outline-variant rounded-xl text-xs font-bold text-on-surface outline-none focus:ring-2 focus:ring-primary/10 tracking-wider placeholder:text-outline/70 w-full md:w-64"
            />
          </div>
        </div>

        {/* Loading Spinner */}
        {loading ? (
          <div className="h-64 flex flex-col justify-center items-center gap-3">
            <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-bold text-outline uppercase tracking-widest">Calling database records...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[800px]">
              <thead>
                <tr className="bg-surface-container-low/50">
                  <th className="px-8 py-4 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest border-b border-outline-variant">Name</th>
                  <th className="px-8 py-4 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest border-b border-outline-variant">Role</th>
                  <th className="px-8 py-4 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest border-b border-outline-variant">System Permissions</th>
                  <th className="px-8 py-4 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest border-b border-outline-variant">Status</th>
                  <th className="px-8 py-4 text-right border-b border-outline-variant"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {paginatedUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-surface-container-low transition-colors duration-200">
                    {/* Visual Profiling */}
                    <td className="px-8 py-5">
                      <div className="flex items-center gap-3">
                        <img 
                          src={user.avatar} 
                          alt={user.name} 
                          className="w-10 h-10 rounded-full border border-outline-variant bg-surface" 
                          referrerPolicy="no-referrer"
                        />
                        <div>
                          <p className="text-sm font-bold text-on-surface">{user.name}</p>
                          <p className="text-[10px] font-semibold text-on-surface-variant tracking-wider">{user.email}</p>
                        </div>
                      </div>
                    </td>

                    {/* Role Tag */}
                    <td className="px-8 py-5">
                      <span className={cn(
                        "px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest border",
                        user.role === 'Super Admin' ? 'bg-primary/10 text-primary border-primary/20' : 
                        user.role === 'Admin' ? 'bg-secondary-container/20 text-secondary border-secondary/20' : 
                        'bg-surface-container text-on-surface-variant border-outline-variant/30'
                      )}>
                        {user.role}
                      </span>
                    </td>

                    {/* Permissions tags */}
                    <td className="px-8 py-5">
                      <div className="flex flex-wrap gap-2 max-w-sm">
                        {user.permissions?.map((p, j) => (
                          <span key={j} className="px-2 py-0.5 rounded bg-surface-container text-on-surface-variant text-[9px] font-bold uppercase tracking-widest border border-outline-variant/30">
                            {p}
                          </span>
                        )) ?? <span className="text-[9px] italic text-outline">-</span>}
                      </div>
                    </td>

                    {/* Status Badge */}
                    <td className="px-8 py-5">
                      <div className="flex items-center gap-2">
                        <span className={cn(
                          "w-2 h-2 rounded-full",
                          user.status === 'Active' ? 'bg-emerald-500' : 
                          user.status === 'Offline' ? 'bg-amber-500' : 'bg-red-500'
                        )} />
                        <span className="text-xs font-bold text-on-surface uppercase tracking-widest">{user.status}</span>
                      </div>
                    </td>

                    {/* Actions panel */}
                    <td className="px-8 py-5 text-right">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => handleOpenUserModal(user)}
                          className="p-2 text-on-surface-variant hover:text-primary hover:bg-primary/5 rounded-lg transition-all cursor-pointer"
                          title="Modify User Role & Permissions"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleResetPassword(user)}
                          className="p-2 text-on-surface-variant hover:text-primary hover:bg-primary/5 rounded-lg transition-all cursor-pointer"
                          title="Reset Password"
                        >
                          <Key className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteUser(user.id)}
                          className="p-2 text-on-surface-variant hover:text-red-600 hover:bg-red-50 rounded-lg transition-all cursor-pointer"
                          title="Revoke Access"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

                {paginatedUsers.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-8 py-12 text-center text-xs font-bold text-outline-variant uppercase tracking-widest">
                      No matching user records detected in database.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Real-time pagination */}
        <div className="px-8 py-4 bg-surface-container-low/30 border-t border-outline-variant flex items-center justify-between">
          <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">
            Showing {queriedUsers.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}-
            {Math.min(currentPage * itemsPerPage, queriedUsers.length)} of {queriedUsers.length} total members
          </p>
          <div className="flex gap-2">
            <button 
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              className="p-2 rounded-lg border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3.5 py-1.5 rounded-lg border border-primary bg-primary/5 text-primary text-xs font-bold">
              {currentPage}
            </span>
            <button 
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage(p => p + 1)}
              className="p-2 rounded-lg border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Roles Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-4">
        <div className="lg:col-span-3 bento-card p-0 overflow-hidden">
          <div className="p-6 border-b border-outline-variant flex justify-between items-center bg-surface-container-low">
            <div>
              <h3 className="text-xl font-bold text-on-surface font-sans">Corporate Authorization Roles</h3>
              <p className="text-xs text-on-surface-variant tracking-wide mt-0.5">Control template review processes, inspect sign-offs, and administrative rights.</p>
            </div>
            <button 
              onClick={() => handleOpenRoleModal()}
              className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-widest px-4 py-2 hover:bg-primary/5 rounded-lg transition-colors border border-primary/20 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Custom Role
            </button>
          </div>
          
          {loading ? (
            <div className="p-12 text-center text-xs font-bold text-outline uppercase tracking-widest">
              Syncing roles configurations...
            </div>
          ) : (
            <div className="divide-y divide-outline-variant">
              {roles.map((role) => (
                <div key={role.id} className="p-6 hover:bg-surface-container-low transition-colors group">
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-secondary-container/20 text-secondary flex items-center justify-center">
                        <Shield className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-on-surface group-hover:text-primary transition-colors">{role.name}</h4>
                        <p className="text-xs text-on-surface-variant line-clamp-1">{role.description}</p>
                      </div>
                    </div>
                    <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={() => handleOpenRoleModal(role)} 
                        className="p-2 text-on-surface-variant hover:text-primary transition-colors hover:bg-primary/5 rounded-lg cursor-pointer"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleDeleteRole(role.id)} 
                        className="p-2 text-on-surface-variant hover:text-red-500 transition-colors hover:bg-red-50 rounded-lg cursor-pointer"
                        title="Delete Role"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-4">
                    {role.permissions?.map((p, i) => (
                      <span key={i} className="px-2 py-0.5 rounded-full bg-surface-container-high text-[9px] font-bold text-on-surface-variant uppercase tracking-wider border border-outline-variant/10">
                        {p}
                      </span>
                    ))}
                    {(!role.permissions || role.permissions.length === 0) && (
                      <span className="text-[10px] italic text-outline">No special permissions assigned</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Role Creation/Edit Modal */}
      {isRoleModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-surface w-full max-w-2xl rounded-2xl shadow-overlay overflow-hidden animate-in fade-in zoom-in duration-300">
            <div className="p-6 border-b border-outline-variant flex justify-between items-center bg-surface-container-low">
              <h3 className="text-xl font-bold text-on-surface">{editingRole ? 'Edit Role Definiton' : 'Create Custom Workspace Role'}</h3>
              <button onClick={() => setIsRoleModalOpen(false)} className="p-2 text-on-surface-variant hover:text-primary transition-colors cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-8 space-y-6 max-h-[70vh] overflow-y-auto">
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Role Name</label>
                <input 
                  type="text" 
                  value={newRole.name || ''}
                  onChange={(e) => setNewRole({ ...newRole, name: e.target.value })}
                  placeholder="e.g. Quality Control Supervisor"
                  className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all text-on-surface"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Role Description</label>
                <textarea 
                  rows={2}
                  value={newRole.description || ''}
                  onChange={(e) => setNewRole({ ...newRole, description: e.target.value })}
                  placeholder="Summarize structural credentials or operational access capabilities..."
                  className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all resize-none text-on-surface"
                />
              </div>
              <div className="space-y-4">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Selected Permissions</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {availablePermissions.map((perm) => (
                    <button
                      key={perm}
                      onClick={() => togglePermission(perm)}
                      className={cn(
                        "flex items-center gap-3 p-3 rounded-xl border text-left transition-all group cursor-pointer",
                        newRole.permissions?.includes(perm) 
                          ? "bg-primary/5 border-primary text-primary font-bold" 
                          : "bg-surface border-outline-variant hover:border-primary/50 text-on-surface-variant"
                      )}
                    >
                      <div className={cn(
                        "w-5 h-5 rounded flex items-center justify-center transition-colors",
                        newRole.permissions?.includes(perm) ? "bg-primary text-white" : "bg-surface-container-high text-transparent border border-outline-variant"
                      )}>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-bold">{perm}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="p-6 bg-surface-container-low border-t border-outline-variant flex justify-end gap-4">
              <button onClick={() => setIsRoleModalOpen(false)} className="px-6 py-2.5 rounded-xl border border-outline text-xs font-bold uppercase tracking-widest hover:bg-surface-container-high transition-all cursor-pointer">Cancel</button>
              <button 
                onClick={handleSaveRole}
                className="px-8 py-2.5 rounded-xl bg-primary text-white text-xs font-bold uppercase tracking-widest shadow-lg hover:brightness-110 transition-all active:scale-95 cursor-pointer"
              >
                {editingRole ? 'Update Role' : 'Create Role'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* User Creation / Edit Modal */}
      {isUserModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-surface w-full max-w-2xl rounded-2xl shadow-overlay overflow-hidden animate-in fade-in zoom-in duration-300">
            <div className="p-6 border-b border-outline-variant flex justify-between items-center bg-surface-container-low">
              <h3 className="text-xl font-bold text-on-surface">{editingUser ? 'Modify Member Profile' : 'Invite New Team Member'}</h3>
              <button onClick={() => setIsUserModalOpen(false)} className="p-2 text-on-surface-variant hover:text-primary transition-colors cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-8 space-y-6 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Full Name</label>
                  <input 
                    type="text" 
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="e.g. Johnathan Doe"
                    className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all text-on-surface"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Enterprise Email Address</label>
                  <input 
                    type="email" 
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="e.g. j.doe@qualitycontrol.com"
                    className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all text-on-surface"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Assigned Role</label>
                  <select
                    value={newUserRole}
                    onChange={(e) => handleUserRoleChange(e.target.value)}
                    className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all text-on-surface appearance-none"
                  >
                    {roles.map(r => (
                      <option key={r.id} value={r.name}>{r.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Account Status</label>
                  <select
                    value={newUserStatus}
                    onChange={(e) => setNewUserStatus(e.target.value as any)}
                    className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all text-on-surface appearance-none"
                  >
                    <option value="Active">Active</option>
                    <option value="Offline">Offline</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>
              </div>

              <div className="space-y-4">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest flex items-center justify-between">
                  <span>Custom Hand-Off Permissions Override</span>
                  <span className="text-[9px] text-primary lowercase tracking-normal normal-case">Defaulting to role credentials schema</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {availablePermissions.map((perm) => (
                    <button
                      key={perm}
                      onClick={() => toggleUserPermission(perm)}
                      className={cn(
                        "flex items-center gap-3 p-3 rounded-xl border text-left transition-all group cursor-pointer",
                        newUserPermissions.includes(perm) 
                          ? "bg-primary/5 border-primary text-primary font-bold" 
                          : "bg-surface border-outline-variant hover:border-primary/50 text-on-surface-variant"
                      )}
                    >
                      <div className={cn(
                        "w-5 h-5 rounded flex items-center justify-center transition-colors",
                        newUserPermissions.includes(perm) ? "bg-primary text-white" : "bg-surface-container-high text-transparent border border-outline-variant"
                      )}>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-bold">{perm}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="p-6 bg-surface-container-low border-t border-outline-variant flex justify-end gap-4">
              <button onClick={() => setIsUserModalOpen(false)} className="px-6 py-2.5 rounded-xl border border-outline text-xs font-bold uppercase tracking-widest hover:bg-surface-container-high transition-all cursor-pointer">Cancel</button>
              <button 
                onClick={handleSaveUser}
                className="px-8 py-2.5 rounded-xl bg-primary text-white text-xs font-bold uppercase tracking-widest shadow-lg hover:brightness-110 transition-all active:scale-95 cursor-pointer"
              >
                {editingUser ? 'Save Changes' : 'Send Invite'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Temporary Credentials Reveal Modal */}
      {credentialResult && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-surface w-full max-w-md rounded-2xl shadow-overlay overflow-hidden animate-in fade-in zoom-in duration-300">
            <div className="p-6 border-b border-outline-variant flex items-center gap-3 bg-surface-container-low">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                <Key className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-on-surface">Temporary Password Issued</h3>
                <p className="text-xs text-on-surface-variant font-medium">Share this with {credentialResult.name} to let them sign in.</p>
              </div>
            </div>
            <div className="p-8 space-y-6">
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Email</label>
                <p className="px-4 py-3 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-mono font-bold text-on-surface">{credentialResult.email}</p>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Temporary Password</label>
                <p className="px-4 py-3 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-mono font-bold text-primary tracking-wider">{credentialResult.password}</p>
              </div>
              <div className="p-3 bg-amber-50 border border-amber-100 rounded-lg flex items-start gap-2 text-left">
                <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-700 font-medium leading-relaxed">This password won't be shown again. Copy it now, or issue a new one later from the Reset Password action.</p>
              </div>
            </div>
            <div className="p-6 bg-surface-container-low border-t border-outline-variant flex justify-end">
              <button
                onClick={() => setCredentialResult(null)}
                className="px-8 py-2.5 rounded-xl bg-primary text-white text-xs font-bold uppercase tracking-widest shadow-lg hover:brightness-110 transition-all active:scale-95 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
