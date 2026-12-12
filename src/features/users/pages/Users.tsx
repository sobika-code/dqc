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
  AlertCircle,
  Shield,
  ShieldCheck,
  ShieldAlert,
  Award,
  Cpu,
  Mail,
  User as UserIcon,
  Copy,
  Check,
  Eye,
  Lock,
  Calendar,
  Layers,
  ArrowRight
} from 'lucide-react';
import { cn } from '@/src/shared/lib/utils';
import BackButton from '@/src/shared/components/ui/BackButton';
import { User, Role } from '@/src/types';
import { userService } from '@/src/features/users/services/userService';
import { authService } from '@/src/features/auth/services/auth';
import Avatar from '@/src/shared/components/ui/Avatar';
import { toast } from '@/src/shared/lib/toast';

export default function Users({ onBack }: { onBack?: () => void }) {
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'All' | 'Admins'>('All');

  // User Detail View state
  const [viewingUser, setViewingUser] = useState<User | null>(null);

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
  const [copiedPassword, setCopiedPassword] = useState(false);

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
      
      // Update viewing user if open
      if (viewingUser) {
        const updated = fetchedUsers.find(u => u.id === viewingUser.id);
        if (updated) setViewingUser(updated);
      }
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
  const standardUsersCount = users.filter(u => !u.role.toLowerCase().includes('admin')).length;
  const suspendedCount = users.filter(u => u.status === 'Suspended').length;

  const stats = [
    {
      label: 'Total Members',
      value: String(totalUsersCount),
      subtext: 'Directory members',
      icon: UsersIcon,
      color: 'text-primary',
      bg: 'bg-primary/10',
      border: 'border-primary/20',
      live: true
    },
    {
      label: 'Authorized Admins',
      value: String(superAdminsCount),
      subtext: 'Super & System Admins',
      icon: UserCheck,
      color: 'text-secondary',
      bg: 'bg-secondary-container/20',
      border: 'border-secondary/20',
      live: false
    },
    {
      label: 'Suspended Accounts',
      value: String(suspendedCount),
      subtext: suspendedCount > 0 ? 'Requires compliance review' : 'All accounts active & verified',
      icon: UserX,
      color: suspendedCount > 0 ? 'text-rose-600' : 'text-on-surface-variant',
      bg: suspendedCount > 0 ? 'bg-rose-500/10' : 'bg-surface-container',
      border: suspendedCount > 0 ? 'border-rose-500/20' : 'border-outline-variant/40',
      live: false
    },
  ];

  // Helper for dynamic role badge styling and icon
  const getRoleBadgeConfig = (roleName: string) => {
    const normalized = (roleName || '').toLowerCase();
    if (normalized.includes('super admin')) {
      return {
        icon: ShieldAlert,
        badgeStyle: 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/25'
      };
    }
    if (normalized.includes('admin')) {
      return {
        icon: ShieldCheck,
        badgeStyle: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-500/25'
      };
    }
    if (normalized.includes('head') || normalized.includes('manager') || normalized.includes('lead')) {
      return {
        icon: Award,
        badgeStyle: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25'
      };
    }
    if (normalized.includes('engineer')) {
      return {
        icon: Cpu,
        badgeStyle: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/25'
      };
    }
    if (normalized.includes('inspector')) {
      return {
        icon: Shield,
        badgeStyle: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
      };
    }
    return {
      icon: UserIcon,
      badgeStyle: 'bg-surface-container text-on-surface-variant border-outline-variant/60'
    };
  };

  // Helper for status badge styling
  const getStatusBadgeConfig = (status: User['status']) => {
    switch (status) {
      case 'Active':
        return {
          label: 'Active',
          dotClass: 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]',
          badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
        };
      case 'Offline':
        return {
          label: 'Offline',
          dotClass: 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]',
          badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'
        };
      case 'Suspended':
        return {
          label: 'Suspended',
          dotClass: 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.6)]',
          badgeClass: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20'
        };
      default:
        return {
          label: status || 'Unknown',
          dotClass: 'bg-slate-400',
          badgeClass: 'bg-surface-container text-on-surface-variant border-outline-variant/40'
        };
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
        if (viewingUser?.id === finalId) {
          setViewingUser(userToSave);
        }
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

  // Copy password to clipboard
  const handleCopyPassword = (pwd: string) => {
    navigator.clipboard.writeText(pwd);
    setCopiedPassword(true);
    toast.success('Password copied', 'Temporary password copied to clipboard.');
    setTimeout(() => setCopiedPassword(false), 2000);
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
      if (viewingUser?.id === id) {
        setViewingUser(null);
      }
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
    return true;
  });

  // Export CSV Helper helper function
  const handleExportCSV = () => {
    const headers = 'Sl No,ID,Name,Email,Role,Status,Permissions\n';
    const rows = users.map((u, i) => `"${i + 1}","${u.id}","${u.name}","${u.email}","${u.role}","${u.status}","${u.permissions.join('; ')}"`).join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', `workforce-registry-${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success('Export completed', 'Workforce directory exported to CSV.');
  };

  // Pagination slicing
  const totalPages = Math.ceil(queriedUsers.length / itemsPerPage) || 1;
  const paginatedUsers = queriedUsers.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <div className="space-y-7 pb-12 animate-in fade-in slide-in-from-left-4 duration-200 ease-out">
      {onBack && <BackButton onClick={onBack} />}
      {/* Header Area */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-4">
          <span className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0"><UsersIcon className="w-7 h-7" /></span>
          <h1 className="text-3xl font-black text-on-surface tracking-tighter">Workspace Directory</h1>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button 
            onClick={handleExportCSV}
            className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-sm font-bold text-on-surface hover:bg-surface-container-low transition-all cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            <FileDown className="w-4 h-4 text-on-surface-variant" />
            Export CSV
          </button>
          <button 
            onClick={() => handleOpenUserModal()}
            className="btn-press flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-primary text-white text-sm font-bold shadow-lg hover:brightness-110 transition-all cursor-pointer whitespace-nowrap min-h-[44px]"
          >
            <UserPlus className="w-4 h-4" />
            Invite Member
          </button>
        </div>
      </div>

      {/* Database Error Banner */}
      {errorMsg && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-700 dark:text-red-400 rounded-xl flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            <div className="font-semibold text-xs sm:text-sm">{errorMsg}</div>
          </div>
          <button 
            onClick={loadData}
            className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Retry Sync
          </button>
        </div>
      )}

      {/* Main Table Card */}
      <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl shadow-soft overflow-hidden">
        {/* Table Controls & Filter Bar */}
        <div className="p-4 sm:p-5 border-b border-outline-variant/60 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 bg-surface-container-low/40">
          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-surface-container-low rounded-xl border border-outline-variant/40 overflow-x-auto">
            <button 
              onClick={() => { setActiveTab('All'); setCurrentPage(1); }}
              className={cn(
                "flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-bold text-xs uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer",
                activeTab === 'All' 
                  ? "bg-primary text-white shadow-sm" 
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high/60"
              )}
            >
              <span>All Members</span>
              <span className={cn(
                "px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold",
                activeTab === 'All' ? "bg-white/20 text-white" : "bg-surface-container-highest text-on-surface-variant"
              )}>
                {totalUsersCount}
              </span>
            </button>
            <button 
              onClick={() => { setActiveTab('Admins'); setCurrentPage(1); }}
              className={cn(
                "flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-bold text-xs uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer",
                activeTab === 'Admins' 
                  ? "bg-primary text-white shadow-sm" 
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high/60"
              )}
            >
              <span>Admins</span>
              <span className={cn(
                "px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold",
                activeTab === 'Admins' ? "bg-white/20 text-white" : "bg-surface-container-highest text-on-surface-variant"
              )}>
                {superAdminsCount}
              </span>
            </button>
          </div>

          {/* Search Box & Quick Refresh */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-on-surface-variant/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input 
                type="text"
                placeholder="Search name, email, role..."
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                className="pl-9 pr-8 py-2 bg-surface-container-lowest border border-outline-variant/80 rounded-xl text-xs font-semibold text-on-surface outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all w-full placeholder:text-on-surface-variant/50 shadow-2xs"
              />
              {searchQuery && (
                <button
                  onClick={() => { setSearchQuery(''); setCurrentPage(1); }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface p-0.5 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              onClick={loadData}
              className="p-2 rounded-xl border border-outline-variant/80 bg-surface-container-lowest hover:bg-surface-container text-on-surface-variant transition-all cursor-pointer shadow-2xs"
              title="Refresh directory data"
            >
              <RefreshCw className={cn("w-4 h-4", loading && "animate-spin text-primary")} />
            </button>
          </div>
        </div>

        {/* Workspace Table: Clean 5-Column Alignment (Sl No, Member Details, Assigned Role, Status, Actions) */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="bg-surface-container-low/70 border-b border-outline-variant/80 text-[11px] font-bold text-on-surface-variant uppercase tracking-wider select-none">
                <th className="py-3.5 pl-6 pr-3 w-16 text-center whitespace-nowrap">Sl. No.</th>
                <th className="py-3.5 px-6 min-w-[280px]">Member Details</th>
                <th className="py-3.5 px-6 min-w-[200px]">Assigned Role</th>
                <th className="py-3.5 px-6 min-w-[150px]">Account Status</th>
                <th className="py-3.5 pl-4 pr-6 w-36 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/50">
              {loading ? (
                /* Dynamic Table Skeletons */
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-4 pl-6 pr-3 text-center">
                      <div className="w-7 h-7 mx-auto rounded-md bg-surface-container-high" />
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-surface-container-high shrink-0" />
                        <div className="space-y-1.5 flex-1">
                          <div className="h-3.5 w-32 rounded bg-surface-container-high" />
                          <div className="h-2.5 w-48 rounded bg-surface-container-high" />
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      <div className="h-7 w-32 rounded-lg bg-surface-container-high" />
                    </td>
                    <td className="py-4 px-6">
                      <div className="h-6 w-24 rounded-full bg-surface-container-high" />
                    </td>
                    <td className="py-4 pl-4 pr-6 text-right">
                      <div className="flex justify-end gap-1.5">
                        <div className="w-8 h-8 rounded-lg bg-surface-container-high" />
                        <div className="w-8 h-8 rounded-lg bg-surface-container-high" />
                        <div className="w-8 h-8 rounded-lg bg-surface-container-high" />
                      </div>
                    </td>
                  </tr>
                ))
              ) : paginatedUsers.length > 0 ? (
                paginatedUsers.map((user, index) => {
                  const serialNo = (currentPage - 1) * itemsPerPage + index + 1;
                  const roleConfig = getRoleBadgeConfig(user.role);
                  const RoleIcon = roleConfig.icon;
                  const statusConfig = getStatusBadgeConfig(user.status);

                  return (
                    <tr 
                      key={user.id} 
                      onClick={() => setViewingUser(user)}
                      className="group hover:bg-surface-container-low/50 transition-colors duration-150 cursor-pointer"
                    >
                      {/* 1. Serial Number Column */}
                      <td className="py-4 pl-6 pr-3 text-center align-middle">
                        <span className="inline-flex items-center justify-center font-mono text-xs font-bold text-on-surface-variant/80 bg-surface-container/70 border border-outline-variant/60 rounded-md w-7 h-7 shadow-2xs select-none">
                          {String(serialNo).padStart(2, '0')}
                        </span>
                      </td>

                      {/* 2. Member Details (Name + Email + Avatar) */}
                      <td className="py-4 px-6 align-middle">
                        <div className="flex items-center gap-3.5">
                          <div className="relative shrink-0">
                            <Avatar name={user.name} size="md" />
                            <span 
                              className={cn(
                                "absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-surface-container-lowest",
                                user.status === 'Active' ? 'bg-emerald-500' :
                                user.status === 'Offline' ? 'bg-amber-500' : 'bg-rose-500'
                              )} 
                              title={`Status: ${user.status}`}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-on-surface truncate group-hover:text-primary transition-colors">
                              {user.name}
                            </p>
                            <p className="text-xs text-on-surface-variant font-medium truncate flex items-center gap-1.5 mt-0.5">
                              <Mail className="w-3 h-3 text-outline shrink-0" />
                              {user.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* 3. Assigned Role */}
                      <td className="py-4 px-6 align-middle">
                        <span className={cn(
                          "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all shadow-2xs whitespace-nowrap",
                          roleConfig.badgeStyle
                        )}>
                          <RoleIcon className="w-3.5 h-3.5 shrink-0" />
                          <span>{user.role}</span>
                        </span>
                      </td>

                      {/* 4. Account Status */}
                      <td className="py-4 px-6 align-middle">
                        <span className={cn(
                          "inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap",
                          statusConfig.badgeClass
                        )}>
                          <span className={cn("w-2 h-2 rounded-full shrink-0", statusConfig.dotClass)} />
                          <span>{statusConfig.label}</span>
                        </span>
                      </td>

                      {/* 5. Actions Panel */}
                      <td 
                        className="py-4 pl-4 pr-6 align-middle text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setViewingUser(user)}
                            className="p-2 text-on-surface-variant hover:text-primary hover:bg-primary/10 rounded-lg border border-transparent hover:border-primary/20 transition-all cursor-pointer"
                            title="View Member Details & Permissions"
                            aria-label="View Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleOpenUserModal(user)}
                            className="p-2 text-on-surface-variant hover:text-primary hover:bg-primary/10 rounded-lg border border-transparent hover:border-primary/20 transition-all cursor-pointer"
                            title="Edit Member Profile"
                            aria-label="Edit Member"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleResetPassword(user)}
                            className="p-2 text-on-surface-variant hover:text-amber-600 hover:bg-amber-500/10 rounded-lg border border-transparent hover:border-amber-500/20 transition-all cursor-pointer"
                            title="Issue Temporary Credentials"
                            aria-label="Reset Password"
                          >
                            <Key className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteUser(user.id)}
                            className="p-2 text-on-surface-variant hover:text-rose-600 hover:bg-rose-500/10 rounded-lg border border-transparent hover:border-rose-500/20 transition-all cursor-pointer"
                            title="Revoke Member Access"
                            aria-label="Revoke Access"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                /* Empty state when search or tab yields 0 records */
                <tr>
                  <td colSpan={5} className="py-16 px-6 text-center">
                    <div className="max-w-sm mx-auto flex flex-col items-center justify-center space-y-3">
                      <div className="w-14 h-14 rounded-2xl bg-surface-container-low border border-outline-variant flex items-center justify-center text-on-surface-variant/60 shadow-xs">
                        <Search className="w-6 h-6" />
                      </div>
                      <h4 className="text-base font-bold text-on-surface">No matching members found</h4>
                      <p className="text-xs text-on-surface-variant font-medium leading-relaxed">
                        {searchQuery 
                          ? `No records matching "${searchQuery}" under ${activeTab === 'All' ? 'the entire directory' : activeTab}.`
                          : `There are currently no records under the ${activeTab} category.`}
                      </p>
                      {(searchQuery || activeTab !== 'All') && (
                        <button
                          onClick={() => { setSearchQuery(''); setActiveTab('All'); setCurrentPage(1); }}
                          className="mt-2 px-4 py-2 rounded-xl text-xs font-bold text-primary bg-primary/10 border border-primary/20 hover:bg-primary/15 transition-all cursor-pointer"
                        >
                          Reset Filters & Search
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Real-time pagination controls */}
        <div className="px-6 py-4 bg-surface-container-low/40 border-t border-outline-variant/60 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs font-bold text-on-surface-variant">
            Showing{' '}
            <span className="text-on-surface font-extrabold">
              {queriedUsers.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}
            </span>
            -
            <span className="text-on-surface font-extrabold">
              {Math.min(currentPage * itemsPerPage, queriedUsers.length)}
            </span>{' '}
            of{' '}
            <span className="text-on-surface font-extrabold">
              {queriedUsers.length}
            </span>{' '}
            total members
          </p>
          <div className="flex items-center gap-2">
            <button 
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              className="p-2 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer shadow-2xs"
              title="Previous Page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            
            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }).map((_, pIdx) => {
                const pageNum = pIdx + 1;
                if (
                  totalPages > 6 &&
                  pageNum !== 1 &&
                  pageNum !== totalPages &&
                  Math.abs(pageNum - currentPage) > 1
                ) {
                  if (pageNum === 2 || pageNum === totalPages - 1) {
                    return <span key={pageNum} className="px-1 text-xs text-outline">...</span>;
                  }
                  return null;
                }

                return (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={cn(
                      "w-8 h-8 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center",
                      currentPage === pageNum
                        ? "bg-primary text-white shadow-sm font-extrabold"
                        : "border border-outline-variant/60 bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
                    )}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>

            <button 
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage(p => p + 1)}
              className="p-2 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer shadow-2xs"
              title="Next Page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* MEMBER DETAIL DRAWER / MODAL */}
      {viewingUser && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-surface-container-lowest border border-outline-variant/80 w-full max-w-2xl rounded-2xl shadow-overlay overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="p-6 border-b border-outline-variant/80 flex justify-between items-start bg-surface-container-low/50">
              <div className="flex items-center gap-4">
                <div className="relative">
                  <Avatar name={viewingUser.name} size="lg" />
                  <span 
                    className={cn(
                      "absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-surface-container-lowest",
                      viewingUser.status === 'Active' ? 'bg-emerald-500' :
                      viewingUser.status === 'Offline' ? 'bg-amber-500' : 'bg-rose-500'
                    )} 
                  />
                </div>
                <div>
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-xl font-bold text-on-surface">{viewingUser.name}</h3>
                    {(() => {
                      const roleConfig = getRoleBadgeConfig(viewingUser.role);
                      const RoleIcon = roleConfig.icon;
                      return (
                        <span className={cn(
                          "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border whitespace-nowrap",
                          roleConfig.badgeStyle
                        )}>
                          <RoleIcon className="w-3.5 h-3.5" />
                          <span>{viewingUser.role}</span>
                        </span>
                      );
                    })()}
                  </div>
                  <p className="text-xs text-on-surface-variant font-medium flex items-center gap-1.5 mt-1">
                    <Mail className="w-3.5 h-3.5 text-outline" />
                    {viewingUser.email}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setViewingUser(null)} 
                className="p-2 text-on-surface-variant hover:text-on-surface hover:bg-surface-container rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 sm:p-8 space-y-6 overflow-y-auto flex-1 ">
              {/* Account Quick Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-surface-container-low/60 border border-outline-variant/60 flex flex-col items-center justify-center text-center">
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">GRI No</p>
                  <p className="text-xs font-mono font-bold text-on-surface mt-1 truncate">443</p>
                </div>
                <div className="p-4 rounded-xl bg-surface-container-low/60 border border-outline-variant/60 flex flex-col items-center justify-center text-center">
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Account Status</p>
                  <div className="mt-1 flex items-center justify-center gap-2">
                    {(() => {
                      const statusConfig = getStatusBadgeConfig(viewingUser.status);
                      return (
                        <span className={cn(
                          "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border",
                          statusConfig.badgeClass
                        )}>
                          <span className={cn("w-1.5 h-1.5 rounded-full", statusConfig.dotClass)} />
                          {statusConfig.label}
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Role Description */}
              {(() => {
                const matchedRole = roles.find(r => r.name === viewingUser.role);
                if (matchedRole?.description) {
                  return (
                    <div className="p-4 rounded-xl bg-surface-container-low/40 border border-outline-variant/60 space-y-1">
                      <p className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-primary" /> Role Scope
                      </p>
                      <p className="text-xs text-on-surface font-medium leading-relaxed">
                        {matchedRole.description}
                      </p>
                    </div>
                  );
                }
                return null;
              })()}

              {/* Granted System Permissions */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-primary" />
                    Assigned Permissions Matrix ({viewingUser.permissions?.length || 0}/{availablePermissions.length})
                  </h4>
                  <span className="text-[11px] text-on-surface-variant font-medium">
                    Authorized capabilities
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {availablePermissions.map((perm) => {
                    const isGranted = (viewingUser.permissions || []).includes(perm);
                    return (
                      <div
                        key={perm}
                        className={cn(
                          "flex items-center gap-2.5 p-3 rounded-xl border transition-all text-xs font-semibold",
                          isGranted 
                            ? "bg-primary/10 border-primary/30 text-primary font-bold shadow-2xs" 
                            : "bg-surface-container-low/40 border-outline-variant/40 text-on-surface-variant/50 opacity-60"
                        )}
                      >
                        <div className={cn(
                          "w-4 h-4 rounded flex items-center justify-center shrink-0",
                          isGranted ? "bg-primary text-white" : "bg-surface-container-high text-outline"
                        )}>
                          {isGranted ? <Check className="w-3 h-3 stroke-[3]" /> : <X className="w-3 h-3" />}
                        </div>
                        <span>{perm}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Security & Credentials info */}
              
            </div>

            {/* Footer Actions */}
            <div className="p-5 bg-surface-container-low/50 border-t border-outline-variant/80 flex flex-wrap items-center justify-between gap-3">
              <button
                onClick={() => handleDeleteUser(viewingUser.id)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-500/10 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" /> Revoke Access
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleResetPassword(viewingUser)}
                  className="px-4 py-2 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs font-bold text-on-surface hover:bg-surface-container transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <Key className="w-4 h-4 text-amber-600" /> Reset Password
                </button>
                <button
                  onClick={() => {
                    const u = viewingUser;
                    setViewingUser(null);
                    handleOpenUserModal(u);
                  }}
                  className="px-5 py-2 rounded-xl bg-primary text-white text-xs font-bold shadow-md hover:brightness-110 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit className="w-4 h-4" /> Edit Profile
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* User Creation / Edit Modal */}
      {isUserModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-surface-container-lowest border border-outline-variant/80 w-full max-w-2xl rounded-2xl shadow-overlay overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-outline-variant/80 flex justify-between items-center bg-surface-container-low/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                  {editingUser ? <Edit className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-on-surface">
                    {editingUser ? 'Modify Member Profile' : 'Invite New Team Member'}
                  </h3>
                  <p className="text-xs text-on-surface-variant font-medium">
                    {editingUser 
                      ? 'Update role assignments, status, and permissions.' 
                      : 'Create an authorized login and assign operational access.'}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setIsUserModalOpen(false)} 
                className="p-2 text-on-surface-variant hover:text-on-surface hover:bg-surface-container rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-6 sm:p-8 space-y-6 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Full Name</label>
                  <input 
                    type="text" 
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="e.g. Johnathan Doe"
                    className="w-full px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-on-surface"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Email Address</label>
                  <input 
                    type="email" 
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="e.g. j.doe@qualitycontrol.com"
                    className="w-full px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-on-surface"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Assigned Role</label>
                  <select
                    value={newUserRole}
                    onChange={(e) => handleUserRoleChange(e.target.value)}
                    className="w-full px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-on-surface cursor-pointer"
                  >
                    {roles.map(r => (
                      <option key={r.id} value={r.name}>{r.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Account Status</label>
                  <select
                    value={newUserStatus}
                    onChange={(e) => setNewUserStatus(e.target.value as any)}
                    className="w-full px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-on-surface cursor-pointer"
                  >
                    <option value="Active">Active</option>
                    <option value="Offline">Offline</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>
              </div>

              {/* Permissions Checklist */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">
                    Custom Permissions Override
                  </label>
                  <span className="text-[11px] text-primary font-semibold">
                    {newUserPermissions.length} granted
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {availablePermissions.map((perm) => {
                    const isSelected = newUserPermissions.includes(perm);
                    return (
                      <button
                        key={perm}
                        type="button"
                        onClick={() => toggleUserPermission(perm)}
                        className={cn(
                          "flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer select-none",
                          isSelected 
                            ? "bg-primary/10 border-primary/40 text-primary font-bold shadow-2xs" 
                            : "bg-surface-container-low border-outline-variant/70 text-on-surface-variant hover:border-outline"
                        )}
                      >
                        <div className={cn(
                          "w-4 h-4 rounded flex items-center justify-center transition-colors shrink-0",
                          isSelected ? "bg-primary text-white" : "bg-surface border border-outline-variant"
                        )}>
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        <span className="text-xs font-semibold">{perm}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="p-5 bg-surface-container-low/50 border-t border-outline-variant/80 flex items-center justify-end gap-3">
              <button 
                type="button"
                onClick={() => setIsUserModalOpen(false)} 
                className="px-5 py-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs font-bold uppercase tracking-wider text-on-surface hover:bg-surface-container transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button 
                type="button"
                onClick={handleSaveUser}
                className="px-7 py-2.5 rounded-xl bg-primary text-white text-xs font-bold uppercase tracking-wider shadow-md hover:brightness-110 transition-all active:scale-95 cursor-pointer"
              >
                {editingUser ? 'Save Changes' : 'Send Invite'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Temporary Credentials Reveal Modal */}
      {credentialResult && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-surface-container-lowest border border-outline-variant/80 w-full max-w-md rounded-2xl shadow-overlay overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-outline-variant/80 flex items-center gap-3.5 bg-surface-container-low/50">
              <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                <Key className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-on-surface">Temporary Credentials Issued</h3>
                <p className="text-xs text-on-surface-variant font-medium">
                  Share these login credentials with {credentialResult.name}.
                </p>
              </div>
            </div>
            
            <div className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Email Address</label>
                <div className="px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-mono font-bold text-on-surface flex items-center justify-between">
                  <span>{credentialResult.email}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">Temporary Password</label>
                <div className="px-4 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-sm font-mono font-bold text-primary flex items-center justify-between">
                  <span className="tracking-wider">{credentialResult.password}</span>
                  <button
                    onClick={() => handleCopyPassword(credentialResult.password)}
                    className="p-1.5 rounded-lg hover:bg-surface-container text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                    title="Copy Password"
                  >
                    {copiedPassword ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-start gap-2.5 text-left">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-800 dark:text-amber-300 font-medium leading-relaxed">
                  This temporary password is encrypted and won&apos;t be shown again. Please record it now or issue a new one later if needed.
                </p>
              </div>
            </div>

            <div className="p-5 bg-surface-container-low/50 border-t border-outline-variant/80 flex justify-end">
              <button
                onClick={() => setCredentialResult(null)}
                className="px-8 py-2.5 rounded-xl bg-primary text-white text-xs font-bold uppercase tracking-wider shadow-md hover:brightness-110 transition-all active:scale-95 cursor-pointer"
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
