import { useEffect, useState } from 'react';
import {
  Search,
  Edit2,
  Trash2,
  Check,
  UserCheck,
  Plus,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronRight,
  Layers,
  Shield,
} from 'lucide-react';
import {
  supabase,
  type ExhibitionMember,
  type ExhibitionPermission,
  type PermissionTemplateId,
  type Profile,
} from '../../lib/supabase';
import { AdminTable } from '../../components/admin/AdminTable';
import { AdminModal } from '../../components/admin/AdminModal';
import { ExhibitionMultiSelectDropdown } from '../../components/admin/ExhibitionMultiSelectDropdown';
import { useAuth } from '../../contexts/AuthContext';
import { useExhibition } from '../../contexts/ExhibitionContext';
import {
  ALL_EXHIBITION_PERMISSIONS,
  PERMISSION_GROUP_META,
  PERMISSION_TEMPLATES,
  detectPermissionTemplate,
  extractPermissionList,
} from '../../utils/exhibitionPermissions';
import {
  fetchExhibitionAssignments,
  fetchStaffRoleMap,
  normalizeAdminAccountRole,
  saveStaffRoleAssignment,
  toDatabaseProfileRole,
  type AdminAccountRole,
  type ExhibitionAssignmentsMap,
  type StaffRoleMap,
} from '../../services/exhibitionAssignmentService';

const ADMIN_ROLE_LABELS: Record<AdminAccountRole, string> = {
  admin: 'Administrator',
  exhibition_admin: 'Exhibition Admin',
  staff: 'Exhibition Staff',
};

function isExhibitionScopedRole(role: AdminAccountRole): boolean {
  return role === 'exhibition_admin' || role === 'staff';
}

export function AdminUsersPage() {
  const { user } = useAuth();
  const { exhibitions, schemaReady } = useExhibition();
  const [users, setUsers] = useState<Profile[]>([]);
  const [assignments, setAssignments] = useState<ExhibitionAssignmentsMap>({});
  const [staffRoleMap, setStaffRoleMap] = useState<StaffRoleMap>({});
  const [exhibitionMembers, setExhibitionMembers] = useState<ExhibitionMember[]>([]);
  const [viewMode, setViewMode] = useState<'grouped' | 'table'>('grouped');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Modal states
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [currentUserRow, setCurrentUserRow] = useState<Partial<Profile> | null>(null);
  const [editEmailOrUsername, setEditEmailOrUsername] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  
  // Add User Form States
  const [addUsername, setAddUsername] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [addName, setAddName] = useState('');
  const [addPhone, setAddPhone] = useState('');
  const [addRole, setAddRole] = useState<AdminAccountRole>('exhibition_admin');
  const [addExhibitionIds, setAddExhibitionIds] = useState<string[]>([]);
  const [addTemplate, setAddTemplate] = useState<PermissionTemplateId>('content_manager');
  const [addPermissions, setAddPermissions] = useState<ExhibitionPermission[]>(
    PERMISSION_TEMPLATES.find((t) => t.id === 'content_manager')?.permissions || ['overview', 'exhibitors', 'schedule', 'announcements']
  );
  const [editStaffRole, setEditStaffRole] = useState<AdminAccountRole>('exhibition_admin');
  const [editExhibitionIds, setEditExhibitionIds] = useState<string[]>([]);
  const [editTemplate, setEditTemplate] = useState<PermissionTemplateId>('content_manager');
  const [editPermissions, setEditPermissions] = useState<ExhibitionPermission[]>([
    'overview',
    'exhibitors',
    'schedule',
    'announcements',
  ]);

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchUsers();
  }, []);

  async function fetchUsers() {
    try {
      const [profilesRes, assignmentsMap, rolesMap, membersRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('*')
          .eq('is_anonymous', false)
          .order('created_at', { ascending: false }),
        fetchExhibitionAssignments(),
        fetchStaffRoleMap(),
        supabase.from('exhibition_members').select('*'),
      ]);

      if (profilesRes.error) throw profilesRes.error;
      const allProfiles = (profilesRes.data || []) as Profile[];
      const membersList = (!membersRes.error && membersRes.data ? membersRes.data : []) as ExhibitionMember[];

      // Merge exhibition_members (including staff created by Exhibition Admins) into
      // assignmentsMap and rolesMap so Super Admin sees and manages every member.
      const mergedAssignments: ExhibitionAssignmentsMap = { ...assignmentsMap };
      const mergedRoles: StaffRoleMap = { ...rolesMap };

      for (const m of membersList) {
        const currentIds = new Set(mergedAssignments[m.user_id] || []);
        currentIds.add(m.exhibition_id);
        mergedAssignments[m.user_id] = Array.from(currentIds);

        const existing = mergedRoles[m.user_id];
        const perms = extractPermissionList(m.permissions);
        const normalizedMemberRole: AdminAccountRole =
          m.role === 'exhibition_admin' ? 'exhibition_admin' : 'staff';

        if (!existing) {
          mergedRoles[m.user_id] = {
            staffRole: normalizedMemberRole,
            exhibitionId: m.exhibition_id,
            exhibitionIds: [m.exhibition_id],
            permissions: perms,
            perExhibition: {
              [m.exhibition_id]: {
                exhibitionId: m.exhibition_id,
                role: normalizedMemberRole === 'exhibition_admin' ? 'exhibition_admin' : 'staff',
                permissions: perms,
              },
            },
          };
        } else {
          const exIds = new Set(existing.exhibitionIds || []);
          exIds.add(m.exhibition_id);
          mergedRoles[m.user_id] = {
            ...existing,
            exhibitionIds: Array.from(exIds),
            perExhibition: {
              ...(existing.perExhibition || {}),
              [m.exhibition_id]: {
                exhibitionId: m.exhibition_id,
                role: normalizedMemberRole === 'exhibition_admin' ? 'exhibition_admin' : 'staff',
                permissions: perms,
              },
            },
          };
        }
      }

      const adminUsers = allProfiles.filter(
        (p) =>
          p.role === 'admin' ||
          p.role === 'store_admin' ||
          Boolean(mergedRoles[p.id]) ||
          (mergedAssignments[p.id]?.length ?? 0) > 0
      );
      setUsers(adminUsers);
      setAssignments(mergedAssignments);
      setStaffRoleMap(mergedRoles);
      setExhibitionMembers(membersList);
    } catch (err) {
      console.error('Error fetching users:', err);
    } finally {
      setLoading(false);
    }
  }

  const handleOpenEdit = (profile: Profile) => {
    setCurrentUserRow(profile);
    const email = profile.email || '';
    if (email.endsWith('@exnav.local')) {
      setEditEmailOrUsername(email.split('@')[0]);
    } else {
      setEditEmailOrUsername(email);
    }
    setEditPassword('');
    setShowEditPassword(false);
    const existingStaff = staffRoleMap[profile.id];
    const resolvedRole: AdminAccountRole = existingStaff
      ? normalizeAdminAccountRole(existingStaff.staffRole)
      : profile.role === 'admin'
        ? 'admin'
        : 'exhibition_admin';
    setEditStaffRole(resolvedRole);
    const existingExIds =
      existingStaff?.exhibitionIds && existingStaff.exhibitionIds.length > 0
        ? existingStaff.exhibitionIds
        : assignments[profile.id] && assignments[profile.id].length > 0
          ? assignments[profile.id]
          : exhibitions[0]?.id
            ? [exhibitions[0].id]
            : [];
    setEditExhibitionIds(existingExIds);
    const initialPerms = extractPermissionList(existingStaff?.permissions);
    const resolvedPerms: ExhibitionPermission[] =
      initialPerms.length > 0
        ? initialPerms
        : ['overview', 'exhibitors', 'schedule', 'announcements'];
    setEditPermissions(resolvedPerms);
    setEditTemplate(detectPermissionTemplate(resolvedPerms));
    setFormError('');
    setIsEditModalOpen(true);
  };

  const handleOpenDelete = (profile: Profile) => {
    setCurrentUserRow(profile);
    setFormError('');
    setIsDeleteModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserRow || !currentUserRow.id) return;

    try {
      setSubmitting(true);
      setFormError('');

      // Format target email
      const cleanInput = editEmailOrUsername.trim();
      if (!cleanInput) {
        throw new Error('Username or email is required.');
      }
      
      const formattedEmail = cleanInput.includes('@') 
        ? cleanInput 
        : `${cleanInput}@exnav.local`;

      // If email/username changed, call the secure RPC to update auth.users & profiles.email
      if (formattedEmail !== currentUserRow.email) {
        const { error: rpcError } = await supabase.rpc('update_user_email', {
          user_id: currentUserRow.id,
          new_email: formattedEmail,
        });
        if (rpcError) throw rpcError;
      }

      // If password field is filled, call the secure RPC to update password
      const cleanPassword = editPassword.trim();
      if (cleanPassword) {
        if (cleanPassword.length < 6) {
          throw new Error('New password must be at least 6 characters.');
        }
        const { error: rpcPwdError } = await supabase.rpc('update_user_password', {
          user_id: currentUserRow.id,
          new_password: cleanPassword,
        });
        if (rpcPwdError) throw rpcPwdError;
      }

      if (isExhibitionScopedRole(editStaffRole) && editExhibitionIds.length === 0) {
        throw new Error(`Please assign at least one exhibition for this ${ADMIN_ROLE_LABELS[editStaffRole]}.`);
      }

      const dbRole = toDatabaseProfileRole(editStaffRole);
      const payload = {
        name: currentUserRow.name || null,
        phone: currentUserRow.phone || null,
        role: dbRole,
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from('profiles')
        .update(payload)
        .eq('id', currentUserRow.id);

      if (error) throw error;

      await saveStaffRoleAssignment({
        userId: currentUserRow.id,
        staffRole: editStaffRole,
        exhibitionIds: isExhibitionScopedRole(editStaffRole) ? editExhibitionIds : [],
        permissions: editPermissions,
        templateId: editStaffRole === 'staff' ? editTemplate : undefined,
        schemaReady,
      });

      setIsEditModalOpen(false);
      fetchUsers();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!currentUserRow || !currentUserRow.id) return;

    try {
      setSubmitting(true);
      setFormError('');

      // Call the secure RPC function to delete the user from auth.users (cascades to profiles)
      const { error } = await supabase.rpc('delete_user', { user_id: currentUserRow.id });

      if (error) throw error;

      setIsDeleteModalOpen(false);
      fetchUsers();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to delete user account');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenAdd = (presetExhibitionId?: string) => {
    setAddUsername('');
    setAddPassword('');
    setShowAddPassword(false);
    setAddName('');
    setAddPhone('');
    setAddRole(presetExhibitionId ? 'staff' : 'exhibition_admin');
    setAddExhibitionIds(
      presetExhibitionId
        ? [presetExhibitionId]
        : exhibitions[0]?.id
          ? [exhibitions[0].id]
          : []
    );
    setAddTemplate('content_manager');
    setAddPermissions(
      PERMISSION_TEMPLATES.find((t) => t.id === 'content_manager')?.permissions || ['overview', 'exhibitors', 'schedule', 'announcements']
    );
    setFormError('');
    setIsAddModalOpen(true);
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setFormError('');

      const cleanUsername = addUsername.trim();
      const cleanPassword = addPassword.trim();
      const cleanName = addName.trim();
      const cleanPhone = addPhone.trim();

      if (!cleanUsername) throw new Error('Username or email is required.');
      if (cleanPassword.length < 6) throw new Error('Password must be at least 6 characters.');
      if (!cleanName) throw new Error('Full Name is required.');
      if (isExhibitionScopedRole(addRole) && addExhibitionIds.length === 0) {
        throw new Error(`Please assign this ${ADMIN_ROLE_LABELS[addRole]} to at least one exhibition.`);
      }

      const dbRole = toDatabaseProfileRole(addRole);

      const { error } = await supabase.rpc('create_new_user', {
        username_or_email: cleanUsername,
        password_text: cleanPassword,
        display_name_text: cleanName,
        phone_text: cleanPhone,
        role_text: dbRole,
      });

      if (error) throw error;

      const formattedEmail = cleanUsername.includes('@')
        ? cleanUsername.toLowerCase()
        : `${cleanUsername.toLowerCase()}@exnav.local`;
      const { data: createdProf } = await supabase
        .from('profiles')
        .select('id')
        .eq('email', formattedEmail)
        .maybeSingle();
      if (createdProf?.id) {
        await saveStaffRoleAssignment({
          userId: createdProf.id,
          staffRole: addRole,
          exhibitionIds: isExhibitionScopedRole(addRole) ? addExhibitionIds : [],
          permissions: addPermissions,
          templateId: addRole === 'staff' ? addTemplate : undefined,
          schemaReady,
        });
      }

      setIsAddModalOpen(false);
      fetchUsers();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to create user account.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.toLowerCase();
    const nameMatch = u.name && u.name.toLowerCase().includes(q);
    const emailMatch = u.email && u.email.toLowerCase().includes(q);
    const phoneMatch = u.phone && u.phone.includes(q);
    return nameMatch || emailMatch || phoneMatch;
  });

  const columns = [
    {
      key: 'name',
      label: 'Display Name',
      render: (row: Profile) => (
        <div>
          <div style={{ fontWeight: 600 }}>{row.name || 'No Name'}</div>
          {row.phone && <div style={{ fontSize: '0.75rem', color: 'var(--color-muted)' }}>{row.phone}</div>}
        </div>
      ),
    },
    {
      key: 'username',
      label: 'Username / Email',
      render: (row: Profile) => {
        const email = row.email || '';
        if (email.endsWith('@exnav.local')) {
          const username = email.split('@')[0];
          return (
            <div>
              <div style={{ fontWeight: 500, color: 'var(--color-primary-h)' }}>{username}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--color-muted)' }}>Local Account</div>
            </div>
          );
        }
        return <div style={{ fontFamily: 'monospace', fontSize: '0.85rem' }}>{email || 'N/A'}</div>;
      },
    },
    {
      key: 'role',
      label: 'Account Role',
      render: (row: Profile) => {
        const staffEntry = staffRoleMap[row.id];
        const resolvedRole: AdminAccountRole = staffEntry
          ? normalizeAdminAccountRole(staffEntry.staffRole)
          : row.role === 'admin'
            ? 'admin'
            : 'exhibition_admin';
        const assignedIds =
          staffEntry?.exhibitionIds && staffEntry.exhibitionIds.length > 0
            ? staffEntry.exhibitionIds
            : assignments[row.id] || [];
        const assignedTitles = assignedIds
          .map((id) => exhibitions.find((e) => e.id === id)?.title)
          .filter(Boolean) as string[];
        const templateId =
          resolvedRole === 'staff' && staffEntry?.permissions
            ? detectPermissionTemplate(staffEntry.permissions)
            : null;
        const templateLabel = templateId
          ? PERMISSION_TEMPLATES.find((t) => t.id === templateId)?.name || 'Custom'
          : null;
        return (
          <div>
            <span className={`badge badge-${resolvedRole === 'admin' ? 'admin' : 'store_admin'}`}>
              {ADMIN_ROLE_LABELS[resolvedRole]}
            </span>
            {isExhibitionScopedRole(resolvedRole) && assignedTitles.length > 0 && (
              <div style={{ fontSize: '0.72rem', color: 'var(--color-muted)', marginTop: '0.2rem' }}>
                Exhibitions: <strong>{assignedTitles.join(', ')}</strong>
              </div>
            )}
            {resolvedRole === 'staff' && templateLabel && (
              <div style={{ fontSize: '0.7rem', color: 'var(--color-muted)', marginTop: '0.1rem' }}>
                Profile: {templateLabel} ({staffEntry?.permissions?.length ?? 0} perms)
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'created_at',
      label: 'Registered On',
      render: (row: Profile) => (
        <span style={{ fontSize: '0.8rem', color: 'var(--color-muted)' }}>
          {new Date(row.created_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row: Profile) => {
        const isSelf = user?.id === row.id;
        return (
          <div style={{ display: 'flex', gap: '0.35rem' }}>
            <button
              className="btn btn-ghost btn-sm btn-icon"
              onClick={() => handleOpenEdit(row)}
              title="Edit Profile"
            >
              <Edit2 size={12} />
            </button>
            <button
              className="btn btn-danger btn-sm btn-icon"
              onClick={() => handleOpenDelete(row)}
              title={isSelf ? 'Cannot delete your own account' : 'Delete User'}
              disabled={isSelf}
              style={isSelf ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
            >
              <Trash2 size={12} />
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <main className="admin-page">
      <header className="admin-page-header">
        <div>
          <h1>Administrators &amp; Exhibition Admins</h1>
          <p>Create global Administrators and assign Exhibition Admins to manage specific exhibitions</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            className="badge badge-info"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.5rem 0.75rem',
              fontSize: '0.85rem',
            }}
          >
            <UserCheck size={14} />
            Staff Accounts: {users.length}
          </div>
          <button
            className="btn btn-primary"
            onClick={() => handleOpenAdd()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Plus size={16} />
            Add User
          </button>
        </div>
      </header>

      {/* Table Toolbar */}
      <section className="data-table-wrap">
        <div
          className="data-table-toolbar"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}
        >
          <div className="search-wrap" style={{ width: '100%', maxWidth: '340px' }}>
            <Search size={16} className="search-icon" />
            <input
              type="text"
              id="admin-users-search"
              placeholder="Search by name, email or username..."
              className="search-input"
              style={{ width: '100%' }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
            <button
              type="button"
              className={`btn btn-sm ${viewMode === 'grouped' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setViewMode('grouped')}
            >
              <Layers size={14} />
              Exhibition Groups
            </button>
            <button
              type="button"
              className={`btn btn-sm ${viewMode === 'table' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setViewMode('table')}
            >
              All Users ({filteredUsers.length})
            </button>
          </div>
        </div>

        {viewMode === 'table' ? (
          <AdminTable
            columns={columns}
            rows={filteredUsers}
            loading={loading}
            emptyMessage="No admin or exhibition team accounts found."
          />
        ) : loading ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--admin-text-muted)', fontSize: '0.88rem' }}>
            Loading user groups...
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', padding: '1rem' }}>
            {(() => {
              const globalAdmins = filteredUsers.filter((u) => {
                const staffEntry = staffRoleMap[u.id];
                const resolved = staffEntry
                  ? normalizeAdminAccountRole(staffEntry.staffRole)
                  : u.role === 'admin'
                    ? 'admin'
                    : 'exhibition_admin';
                return resolved === 'admin';
              });

              const getUserExhibitionIds = (u: Profile): string[] => {
                const staffEntry = staffRoleMap[u.id];
                const ids = new Set<string>([
                  ...(staffEntry?.exhibitionIds || []),
                  ...(assignments[u.id] || []),
                  ...exhibitionMembers.filter((m) => m.user_id === u.id).map((m) => m.exhibition_id),
                ]);
                return Array.from(ids);
              };

              const toggleGroupCollapse = (key: string) => {
                setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
              };

              return (
                <>
                  {/* Global Administrators Group */}
                  <div
                    style={{
                      border: '1px solid #D6D3CB',
                      borderRadius: '10px',
                      background: '#FFFFFF',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      onClick={() => toggleGroupCollapse('__global_admins')}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.85rem 1rem',
                        background: '#FAF9F6',
                        borderBottom: collapsedGroups['__global_admins'] ? 'none' : '1px solid #E5E7EB',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                        {collapsedGroups['__global_admins'] ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                        <Shield size={16} color="#E9411B" />
                        <span style={{ fontWeight: 800, fontSize: '0.92rem' }}>Global Administrators</span>
                        <span className="badge badge-admin">{globalAdmins.length}</span>
                      </div>
                    </div>
                    {!collapsedGroups['__global_admins'] && (
                      <AdminTable
                        columns={columns}
                        rows={globalAdmins}
                        loading={false}
                        emptyMessage="No global administrators match your search."
                      />
                    )}
                  </div>

                  {/* Per-Exhibition User Groups */}
                  {exhibitions.map((ex) => {
                    const groupUsers = filteredUsers.filter((u) => {
                      const exIds = getUserExhibitionIds(u);
                      return exIds.includes(ex.id);
                    });
                    if (searchQuery.trim() && groupUsers.length === 0) return null;
                    const isCollapsed = Boolean(collapsedGroups[ex.id]) && !searchQuery.trim();
                    const adminCount = groupUsers.filter((u) => {
                      const memberRow = exhibitionMembers.find(
                        (m) => m.user_id === u.id && m.exhibition_id === ex.id
                      );
                      const role = memberRow
                        ? memberRow.role
                        : normalizeAdminAccountRole(staffRoleMap[u.id]?.staffRole);
                      return role === 'exhibition_admin';
                    }).length;
                    const staffCount = groupUsers.length - adminCount;

                    return (
                      <div
                        key={ex.id}
                        style={{
                          border: '1px solid #D6D3CB',
                          borderRadius: '10px',
                          background: '#FFFFFF',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          onClick={() => toggleGroupCollapse(ex.id)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '0.6rem',
                            padding: '0.85rem 1rem',
                            background: '#FAF9F6',
                            borderBottom: isCollapsed ? 'none' : '1px solid #E5E7EB',
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                            {isCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                            <span style={{ fontWeight: 800, fontSize: '0.94rem', color: '#111111' }}>
                              {ex.title}
                            </span>
                            <span className="badge badge-info">
                              {groupUsers.length} {groupUsers.length === 1 ? 'member' : 'members'}
                            </span>
                            <span style={{ fontSize: '0.75rem', color: '#57534E' }}>
                              {adminCount} Admin · {staffCount} Staff
                            </span>
                          </div>
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenAdd(ex.id);
                            }}
                            style={{ border: '1px solid #D6D3CB', background: '#fff' }}
                          >
                            <Plus size={12} />
                            Add Member
                          </button>
                        </div>
                        {!isCollapsed && (
                          <AdminTable
                            columns={columns}
                            rows={groupUsers}
                            loading={false}
                            emptyMessage={`No Exhibition Admin or Staff accounts assigned to ${ex.title} yet.`}
                          />
                        )}
                      </div>
                    );
                  })}
                </>
              );
            })()}
          </div>
        )}
      </section>

      {/* Edit Form Modal */}
      {isEditModalOpen && currentUserRow && (
        <AdminModal
          title="Edit System User"
          onClose={() => setIsEditModalOpen(false)}
        >
          <form onSubmit={handleFormSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {formError && (
              <div className="alert alert-error">
                <span>{formError}</span>
              </div>
            )}

            <div className="form-group">
              <label className="form-label" htmlFor="user-username">Username or Email *</label>
              <input
                id="user-username"
                type="text"
                className="form-input"
                required
                value={editEmailOrUsername}
                onChange={(e) => setEditEmailOrUsername(e.target.value)}
                placeholder="e.g. admin or admin@example.com"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="user-name">Full Name</label>
              <input
                id="user-name"
                type="text"
                className="form-input"
                value={currentUserRow.name || ''}
                onChange={(e) => setCurrentUserRow({ ...currentUserRow, name: e.target.value })}
                placeholder="e.g. John Doe"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="user-phone">Phone Number</label>
              <input
                id="user-phone"
                type="text"
                className="form-input"
                value={currentUserRow.phone || ''}
                onChange={(e) => setCurrentUserRow({ ...currentUserRow, phone: e.target.value })}
                placeholder="e.g. +1234567890"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="edit-password">New Password (leave blank to keep current)</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="edit-password"
                  type={showEditPassword ? 'text' : 'password'}
                  className="form-input"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  autoComplete="new-password"
                  style={{ paddingRight: '2.75rem' }}
                />
                <button
                  type="button"
                  onClick={() => setShowEditPassword((v) => !v)}
                  style={{
                    position: 'absolute',
                    right: '0.9rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: 'var(--color-muted)',
                    cursor: 'pointer',
                    padding: 0,
                    lineHeight: 1,
                  }}
                  aria-label={showEditPassword ? 'Hide password' : 'Show password'}
                >
                  {showEditPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="user-role">Account Role *</label>
              <select
                id="user-role"
                className="form-input"
                required
                value={editStaffRole}
                onChange={(e) => {
                  const nextRole = e.target.value as AdminAccountRole;
                  setEditStaffRole(nextRole);
                  if (isExhibitionScopedRole(nextRole) && editExhibitionIds.length === 0 && exhibitions.length > 0) {
                    setEditExhibitionIds([exhibitions[0].id]);
                  }
                }}
              >
                <option value="admin">Administrator</option>
                <option value="exhibition_admin">Exhibition Admin</option>
              </select>
            </div>

            {isExhibitionScopedRole(editStaffRole) && (
              <div className="form-group">
                <span className="form-label">Assigned Exhibitions *</span>
                <ExhibitionMultiSelectDropdown
                  exhibitions={exhibitions}
                  selectedIds={editExhibitionIds}
                  onChange={setEditExhibitionIds}
                />
                <p style={{ fontSize: '0.74rem', color: 'var(--color-muted)', margin: '0.3rem 0 0' }}>
                  {ADMIN_ROLE_LABELS[editStaffRole]} accounts can access only their assigned exhibitions.
                </p>
              </div>
            )}

            {editStaffRole === 'staff' && (
              <>
                <div className="form-group">
                  <label className="form-label" htmlFor="edit-staff-template">Permission Template</label>
                  <select
                    id="edit-staff-template"
                    className="form-input"
                    value={editTemplate}
                    onChange={(e) => {
                      const nextTpl = e.target.value as PermissionTemplateId;
                      if (nextTpl === 'custom') {
                        setEditTemplate('custom');
                        return;
                      }
                      if (
                        editTemplate === 'custom' &&
                        !window.confirm('Overwrite your customized permissions with this template?')
                      ) {
                        return;
                      }
                      const tpl = PERMISSION_TEMPLATES.find((t) => t.id === nextTpl);
                      if (tpl) {
                        setEditTemplate(tpl.id);
                        setEditPermissions([...tpl.permissions]);
                      }
                    }}
                  >
                    {PERMISSION_TEMPLATES.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name} — {tpl.description}
                      </option>
                    ))}
                    <option value="custom">Custom — Individually configured permissions</option>
                  </select>
                </div>

                <div className="form-group">
                  <span className="form-label">Staff Feature Permissions</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.35rem' }}>
                    {ALL_EXHIBITION_PERMISSIONS.map((perm) => {
                      const active = editPermissions.includes(perm);
                      return (
                        <button
                          key={perm}
                          type="button"
                          onClick={() => {
                            const nextPerms = active
                              ? editPermissions.filter((p) => p !== perm)
                              : [...editPermissions, perm];
                            setEditPermissions(nextPerms);
                            setEditTemplate(detectPermissionTemplate(nextPerms));
                          }}
                          className={active ? 'btn btn-primary btn-xs' : 'btn btn-ghost btn-xs'}
                          title={PERMISSION_GROUP_META[perm].description}
                        >
                          {PERMISSION_GROUP_META[perm].label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setIsEditModalOpen(false)}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting}
              >
                {submitting ? <span className="spinner" /> : <Check size={16} />}
                Save Changes
              </button>
            </div>
          </form>
        </AdminModal>
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && currentUserRow && (
        <AdminModal
          title="Confirm Delete User"
          onClose={() => setIsDeleteModalOpen(false)}
          maxWidth={400}
        >
          <div style={{ textAlign: 'center' }}>
            <div className="confirm-icon" style={{
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              background: 'var(--color-danger)15',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1rem'
            }}>
              <Trash2 size={24} color="var(--color-danger)" />
            </div>
            <h3 style={{ marginBottom: '0.5rem', fontWeight: 700 }}>Delete User?</h3>
            <p style={{ color: 'var(--color-muted)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
              Are you sure you want to permanently delete the registered user account for <strong>{currentUserRow.name || currentUserRow.email || 'this user'}</strong>? This will clear all their access.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
              <button
                className="btn btn-ghost"
                onClick={() => setIsDeleteModalOpen(false)}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                className="btn btn-danger"
                onClick={handleDeleteConfirm}
                disabled={submitting}
              >
                {submitting ? <span className="spinner" /> : <Trash2 size={16} />}
                Delete
              </button>
            </div>
          </div>
        </AdminModal>
      )}

      {/* Add User Modal */}
      {isAddModalOpen && (
        <AdminModal
          title="Add New System User"
          onClose={() => setIsAddModalOpen(false)}
        >
          <form onSubmit={handleAddSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {formError && (
              <div className="alert alert-error">
                <span>{formError}</span>
              </div>
            )}

            <div className="form-group">
              <label className="form-label" htmlFor="add-username">Username or Email *</label>
              <input
                id="add-username"
                type="text"
                className="form-input"
                required
                value={addUsername}
                onChange={(e) => setAddUsername(e.target.value)}
                placeholder="e.g. admin or admin@example.com"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="add-password">Password *</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="add-password"
                  type={showAddPassword ? 'text' : 'password'}
                  className="form-input"
                  required
                  value={addPassword}
                  onChange={(e) => setAddPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  autoComplete="new-password"
                  style={{ paddingRight: '2.75rem' }}
                />
                <button
                  type="button"
                  onClick={() => setShowAddPassword((v) => !v)}
                  style={{
                    position: 'absolute',
                    right: '0.9rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: 'var(--color-muted)',
                    cursor: 'pointer',
                    padding: 0,
                    lineHeight: 1,
                  }}
                  aria-label={showAddPassword ? 'Hide password' : 'Show password'}
                >
                  {showAddPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="add-name">Full Name *</label>
              <input
                id="add-name"
                type="text"
                className="form-input"
                required
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
                placeholder="e.g. John Doe"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="add-phone">Phone Number</label>
              <input
                id="add-phone"
                type="text"
                className="form-input"
                value={addPhone}
                onChange={(e) => setAddPhone(e.target.value)}
                placeholder="e.g. +1234567890"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="add-role">Account Role *</label>
              <select
                id="add-role"
                className="form-input"
                required
                value={addRole}
                onChange={(e) => {
                  const nextRole = e.target.value as AdminAccountRole;
                  setAddRole(nextRole);
                  if (isExhibitionScopedRole(nextRole) && addExhibitionIds.length === 0 && exhibitions.length > 0) {
                    setAddExhibitionIds([exhibitions[0].id]);
                  }
                }}
              >
                <option value="admin">Administrator</option>
                <option value="exhibition_admin">Exhibition Admin</option>
              </select>
            </div>

            {isExhibitionScopedRole(addRole) && (
              <div className="form-group">
                <span className="form-label">Assign Exhibitions *</span>
                <ExhibitionMultiSelectDropdown
                  exhibitions={exhibitions}
                  selectedIds={addExhibitionIds}
                  onChange={setAddExhibitionIds}
                />
                <p style={{ fontSize: '0.74rem', color: 'var(--color-muted)', margin: '0.3rem 0 0' }}>
                  This {ADMIN_ROLE_LABELS[addRole]} will only be able to view and edit the selected exhibitions.
                </p>
              </div>
            )}

            {addRole === 'staff' && (
              <>
                <div className="form-group">
                  <label className="form-label" htmlFor="add-staff-template">Permission Template</label>
                  <select
                    id="add-staff-template"
                    className="form-input"
                    value={addTemplate}
                    onChange={(e) => {
                      const nextTpl = e.target.value as PermissionTemplateId;
                      if (nextTpl === 'custom') {
                        setAddTemplate('custom');
                        return;
                      }
                      if (
                        addTemplate === 'custom' &&
                        !window.confirm('Overwrite your customized permissions with this template?')
                      ) {
                        return;
                      }
                      const tpl = PERMISSION_TEMPLATES.find((t) => t.id === nextTpl);
                      if (tpl) {
                        setAddTemplate(tpl.id);
                        setAddPermissions([...tpl.permissions]);
                      }
                    }}
                  >
                    {PERMISSION_TEMPLATES.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name} — {tpl.description}
                      </option>
                    ))}
                    <option value="custom">Custom — Individually configured permissions</option>
                  </select>
                </div>

                <div className="form-group">
                  <span className="form-label">Staff Feature Permissions</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.35rem' }}>
                    {ALL_EXHIBITION_PERMISSIONS.map((perm) => {
                      const active = addPermissions.includes(perm);
                      return (
                        <button
                          key={perm}
                          type="button"
                          onClick={() => {
                            const nextPerms = active
                              ? addPermissions.filter((p) => p !== perm)
                              : [...addPermissions, perm];
                            setAddPermissions(nextPerms);
                            setAddTemplate(detectPermissionTemplate(nextPerms));
                          }}
                          className={active ? 'btn btn-primary btn-xs' : 'btn btn-ghost btn-xs'}
                          title={PERMISSION_GROUP_META[perm].description}
                        >
                          {PERMISSION_GROUP_META[perm].label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setIsAddModalOpen(false)}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting}
              >
                {submitting ? <span className="spinner" /> : <Check size={16} />}
                Create Account
              </button>
            </div>
          </form>
        </AdminModal>
      )}
    </main>
  );
}
