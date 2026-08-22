import React, { useState, useEffect } from 'react';
import {
  Users as UsersIcon,
  UserCheck,
  UserPlus,
  UserX,
  FileDown,
  Search,
  Edit,
  Key,
  ChevronLeft,
  ChevronRight,
  Trash2,
  CheckCircle2,
  X,
  RefreshCw,
  AlertCircle
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { User, Role } from '@/src/types';
import { userService } from '../services/userService';
import { authService } from '@/src/lib/auth';
import { SkeletonRow } from '@/src/components/ui/Skeleton';
import Avatar from '@/src/components/ui/Avatar';
import { toast } from '@/src/lib/toast';

export default function Users() {
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'All' | 'Admins' | 'Standard'>('All');

  // Users modal state
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState('QC Inspector');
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
  const suspendedCount = users.filter(u => u.status === 'Suspended').length;

  const stats = [
    { label: 'Total Workspace Members', value: String(totalUsersCount), change: 'Synchronized live', icon: UsersIcon, color: 'text-primary', bg: 'bg-primary/10' },
    { label: 'Authorized Admins', value: String(superAdminsCount), change: 'Active now', icon: UserCheck, color: 'text-secondary', bg: 'bg-secondary-container/20' },
    { label: 'Suspended Accounts', value: String(suspendedCount), change: 'Requires compliance review', icon: UserX, color: 'text-red-500', bg: 'bg-red-50' },
  ];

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
      const defaultRole = roles[0]?.name || 'QC Inspector';
      setNewUserRole(defaultRole);
      setNewUserStatus('Active');
      const defaultRoleObj = roles.find(r => r.name === defaultRole);
      setNewUserPermissions(defaultRoleObj ? defaultRoleObj.permissions : ['View']);
    }
    setIsUserModalOpen(true);
  };

  // Save user to the workspace directory & refetch. New invites also get login credentials.
  const handleSaveUser = async () => {
    if (!newUserName.trim() || !newUserEmail.trim()) {
      toast.error('Missing required fields', 'Please provide a name and email.');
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
        avatar: editingUser ? editingUser.avatar : ''
      };
      await userService.saveUser(userToSave);
      await loadData();
      setIsUserModalOpen(false);

      if (isNewUser) {
        const tempPassword = authService.issueCredentials(finalId, newUserEmail);
        setCredentialResult({ name: newUserName, email: newUserEmail, password: tempPassword });
      } else {
        toast.success('User updated', `${newUserName}'s profile was saved.`);
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Could not save user authorization profile settings.');
      toast.error('Could not save user', 'Please try again.');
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
    const target = users.find(u => u.id === id);
    if (!confirm('Are you sure you want to permanently remove this user from workspace directory?')) return;
    try {
      setLoading(true);
      await userService.deleteUser(id);
      authService.removeCredentials(id);
      toast.success('User removed', target ? `${target.name} was removed from the workspace.` : undefined);
      await loadData();
    } catch (err) {
      console.error(err);
      toast.error('Could not remove user');
    } finally {
      setLoading(false);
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
    'View',
    'Create',
    'Edit',
    'Delete',
    'Submit',
    'Approve',
    'Reject',
    'Export',
    'Upload',
    'Comment'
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
    <div className="space-y-6 pb-12">
      {/* Header Area */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div>
          <h2 className="text-3xl font-bold text-on-surface">Workspace Directory</h2>
          <p className="text-sm text-on-surface-variant font-medium mt-1">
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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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

        {/* Loading Skeleton */}
        {loading ? (
          <div className="divide-y divide-outline-variant">
            {Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[800px]">
              <thead>
                <tr className="bg-surface-container-low/50">
                  <th className="px-6 py-3.5 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest border-b border-outline-variant">Name</th>
                  <th className="px-6 py-3.5 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest border-b border-outline-variant">Role</th>
                  <th className="px-6 py-3.5 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest border-b border-outline-variant">System Permissions</th>
                  <th className="px-6 py-3.5 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest border-b border-outline-variant">Status</th>
                  <th className="px-6 py-3.5 text-right border-b border-outline-variant"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {paginatedUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-surface-container-low transition-colors duration-200">
                    {/* Visual Profiling */}
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-3">
                        <Avatar name={user.name} />
                        <div>
                          <p className="text-sm font-bold text-on-surface">{user.name}</p>
                          <p className="text-[10px] font-semibold text-on-surface-variant tracking-wider">{user.email}</p>
                        </div>
                      </div>
                    </td>

                    {/* Role Tag */}
                    <td className="px-6 py-3.5">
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
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-1.5 max-w-xs" title={user.permissions?.join(', ')}>
                        {user.permissions && user.permissions.length > 0 ? (
                          <>
                            {user.permissions.slice(0, 2).map((p, j) => (
                              <span key={j} className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant text-[9px] font-bold uppercase tracking-widest border border-outline-variant/30 shrink-0">
                                {p}
                              </span>
                            ))}
                            {user.permissions.length > 2 && (
                              <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[9px] font-bold uppercase tracking-widest shrink-0">
                                +{user.permissions.length - 2}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-[9px] italic text-outline">-</span>
                        )}
                      </div>
                    </td>

                    {/* Status Badge */}
                    <td className="px-6 py-3.5">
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
                    <td className="px-6 py-3.5 text-right">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => handleOpenUserModal(user)}
                          className="icon-glow p-2 text-on-surface-variant hover:text-primary hover:bg-primary/5 rounded-lg transition-all cursor-pointer"
                          title="Modify User Role & Permissions"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleResetPassword(user)}
                          className="icon-glow p-2 text-on-surface-variant hover:text-primary hover:bg-primary/5 rounded-lg transition-all cursor-pointer"
                          title="Reset Password"
                        >
                          <Key className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteUser(user.id)}
                          className="icon-glow p-2 text-on-surface-variant hover:text-red-600 hover:bg-red-50 rounded-lg transition-all cursor-pointer"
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
        <div className="px-6 py-3.5 bg-surface-container-low/30 border-t border-outline-variant flex items-center justify-between">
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
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Email Address</label>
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
