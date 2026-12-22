import { useCallback, useEffect, useState } from 'react';
import { Shield, Plus, Trash2, CheckCircle2, Edit2, UserPlus, Eye, EyeOff } from 'lucide-react';
import {
  supabase,
  createEphemeralAuthClient,
  type ExhibitionMember,
  type ExhibitionPermission,
  type ExhibitionRole,
  type PermissionTemplateId,
  type Profile,
} from '../../lib/supabase';
import { useExhibition } from '../../contexts/ExhibitionContext';
import {
  ALL_EXHIBITION_PERMISSIONS,
  PERMISSION_GROUP_META,
  PERMISSION_TEMPLATES,
  detectPermissionTemplate,
  extractPermissionList,
  normalizeExhibitionRole,
} from '../../utils/exhibitionPermissions';

interface MemberWithProfile extends ExhibitionMember {
  profile?: Pick<Profile, 'id' | 'name' | 'email'> | null;
}

export function ExhibitionTeamPanel() {
  const { selectedExhibition, canManageSelected } = useExhibition();
  const [members, setMembers] = useState<MemberWithProfile[]>([]);
  const [allProfiles, setAllProfiles] = useState<Pick<Profile, 'id' | 'name' | 'email'>[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [role, setRole] = useState<ExhibitionRole>('staff');
  const [templateId, setTemplateId] = useState<PermissionTemplateId>('content_manager');
  const [permissions, setPermissions] = useState<ExhibitionPermission[]>(
    PERMISSION_TEMPLATES.find((t) => t.id === 'content_manager')?.permissions || [
      'overview',
      'exhibitors',
      'schedule',
      'announcements',
    ]
  );
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [panelMode, setPanelMode] = useState<'create_staff' | 'assign_existing'>('create_staff');
  const [newStaffUsername, setNewStaffUsername] = useState('');
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [showNewStaffPassword, setShowNewStaffPassword] = useState(false);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffPhone, setNewStaffPhone] = useState('');
  const [creatingStaff, setCreatingStaff] = useState(false);

  const loadTeam = useCallback(async () => {
    if (!selectedExhibition) {
      setMembers([]);
      return;
    }
    setLoading(true);
    try {
      const [memRes, profRes] = await Promise.all([
        supabase
          .from('exhibition_members')
          .select('*')
          .eq('exhibition_id', selectedExhibition.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('profiles')
          .select('id, name, email')
          .eq('is_anonymous', false)
          .order('name'),
      ]);

      const profilesList = (profRes.data || []) as Pick<Profile, 'id' | 'name' | 'email'>[];
      setAllProfiles(profilesList);
      const profMap = new Map(profilesList.map((p) => [p.id, p]));

      if (!memRes.error && memRes.data) {
        setMembers(
          (memRes.data as ExhibitionMember[]).map((m) => ({
            ...m,
            role: normalizeExhibitionRole(m.role),
            profile: profMap.get(m.user_id) || null,
          }))
        );
      }
    } finally {
      setLoading(false);
    }
  }, [selectedExhibition]);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  if (!selectedExhibition) return null;

  const handleCreateStaffAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageSelected) return;
    setErrorMsg(null);

    const cleanUsername = newStaffUsername.trim();
    const cleanPassword = newStaffPassword.trim();
    const cleanName = newStaffName.trim();
    const cleanPhone = newStaffPhone.trim();

    if (!cleanUsername) {
      setErrorMsg('Username or email is required.');
      return;
    }
    if (cleanPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (!cleanName) {
      setErrorMsg('Full Name is required.');
      return;
    }
    if (permissions.length === 0) {
      setErrorMsg('Please select at least one permission for this staff member.');
      return;
    }

    setCreatingStaff(true);
    try {
      const { error: rpcError } = await supabase.rpc('create_exhibition_staff_user', {
        exhibition_id_arg: selectedExhibition.id,
        username_or_email: cleanUsername,
        password_text: cleanPassword,
        display_name_text: cleanName,
        phone_text: cleanPhone,
        permissions_arg: permissions,
      });

      if (rpcError) {
        const msg = (rpcError.message || '').toLowerCase();
        const isMissingRpc =
          rpcError.code === '42883' ||
          rpcError.code === 'PGRST202' ||
          msg.includes('could not find the function') ||
          msg.includes('does not exist');

        if (!isMissingRpc) {
          throw rpcError;
        }

        // Fallback when RPC migration is not yet applied: create auth user via
        // non-persisting client so the Exhibition Admin's session stays intact.
        const formattedEmail = cleanUsername.includes('@')
          ? cleanUsername.toLowerCase()
          : `${cleanUsername.toLowerCase()}@exnav.local`;
        const ephemeral = createEphemeralAuthClient();
        const { data: signUpData, error: signUpErr } = await ephemeral.auth.signUp({
          email: formattedEmail,
          password: cleanPassword,
          options: {
            data: { name: cleanName, is_anonymous: false },
          },
        });
        if (signUpErr) throw signUpErr;
        const createdUserId = signUpData.user?.id;
        if (!createdUserId) {
          throw new Error('Account creation did not return a user ID.');
        }

        const { error: memErr } = await supabase.from('exhibition_members').upsert(
          {
            exhibition_id: selectedExhibition.id,
            user_id: createdUserId,
            role: 'staff',
            permissions,
            status: 'active',
          },
          { onConflict: 'exhibition_id,user_id' }
        );
        if (memErr) throw memErr;
      }

      setNewStaffUsername('');
      setNewStaffPassword('');
      setNewStaffName('');
      setNewStaffPhone('');
      setShowNewStaffPassword(false);
      setToast('New staff account created and assigned to this exhibition.');
      setTimeout(() => setToast(null), 3500);
      loadTeam();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : (err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string')
            ? (err as { message: string }).message
            : 'Failed to create staff account.';
      setErrorMsg(msg);
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleAssignMember = async () => {
    if (!selectedUserId || !canManageSelected) return;
    setErrorMsg(null);
    const finalPerms = role === 'exhibition_admin' ? ALL_EXHIBITION_PERMISSIONS : permissions;

    const { error } = await supabase.from('exhibition_members').upsert(
      {
        exhibition_id: selectedExhibition.id,
        user_id: selectedUserId,
        role,
        permissions: finalPerms,
        status: 'active',
      },
      { onConflict: 'exhibition_id,user_id' }
    );

    if (error) {
      setErrorMsg(error.message || 'Failed to save exhibition team assignment.');
      return;
    }

    setSelectedUserId('');
    setToast('Exhibition team assignment saved.');
    setTimeout(() => setToast(null), 3000);
    loadTeam();
  };

  const handleEditMember = (m: MemberWithProfile) => {
    const normalizedRole = normalizeExhibitionRole(m.role);
    const perms = extractPermissionList(m.permissions);
    setPanelMode('assign_existing');
    setSelectedUserId(m.user_id);
    setRole(normalizedRole);
    setPermissions(perms.length > 0 ? perms : ['overview']);
    setTemplateId(detectPermissionTemplate(perms));
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!canManageSelected) return;
    await supabase.from('exhibition_members').delete().eq('id', memberId);
    loadTeam();
  };

  const handleTemplateChange = (nextTpl: PermissionTemplateId) => {
    if (nextTpl === 'custom') {
      setTemplateId('custom');
      return;
    }
    if (
      templateId === 'custom' &&
      !window.confirm('Overwrite your customized permissions with this template?')
    ) {
      return;
    }
    const tpl = PERMISSION_TEMPLATES.find((t) => t.id === nextTpl);
    if (tpl) {
      setTemplateId(tpl.id);
      setPermissions([...tpl.permissions]);
    }
  };

  const togglePerm = (perm: ExhibitionPermission) => {
    const next = permissions.includes(perm)
      ? permissions.filter((p) => p !== perm)
      : [...permissions, perm];
    setPermissions(next);
    setTemplateId(detectPermissionTemplate(next));
  };

  return (
    <section className="admin-card" style={{ padding: '1.25rem', marginBottom: '1.5rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Shield size={18} color="#E9411B" />
          <div>
            <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>
              Exhibition Team &amp; Permissions — {selectedExhibition.title}
            </h2>
            <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--admin-text-muted)' }}>
              Assign Exhibition Admins (full access to this exhibition) or Exhibition Staff with permission templates.
            </p>
          </div>
        </div>
      </div>

      {toast && (
        <div style={{ padding: '0.55rem 0.85rem', marginBottom: '0.85rem', borderRadius: '6px', background: '#F0FDF9', border: '1px solid #0F9D92', color: '#065F46', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <CheckCircle2 size={14} />
          <span>{toast}</span>
        </div>
      )}

      {errorMsg && (
        <div className="alert alert-error" style={{ marginBottom: '0.85rem' }}>
          <span>{errorMsg}</span>
        </div>
      )}

      {canManageSelected && (
        <div style={{ padding: '0.9rem', borderRadius: '8px', background: '#FAF9F6', border: '1px solid #D6D3CB', marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', borderBottom: '1px solid #E5E7EB', paddingBottom: '0.6rem' }}>
            <button
              type="button"
              className={`btn btn-xs ${panelMode === 'create_staff' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => {
                setPanelMode('create_staff');
                setRole('staff');
                setErrorMsg(null);
              }}
            >
              <UserPlus size={13} />
              Create New Staff Account
            </button>
            <button
              type="button"
              className={`btn btn-xs ${panelMode === 'assign_existing' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => {
                setPanelMode('assign_existing');
                setErrorMsg(null);
              }}
            >
              <Plus size={13} />
              Assign Existing User
            </button>
          </div>

          {panelMode === 'create_staff' ? (
            <form onSubmit={handleCreateStaffAccount} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.6rem' }}>
                <div>
                  <label className="admin-label" style={{ fontSize: '0.72rem' }}>Username or Email *</label>
                  <input
                    type="text"
                    className="admin-input"
                    placeholder="e.g. staff1 or staff@example.com"
                    value={newStaffUsername}
                    onChange={(e) => setNewStaffUsername(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="admin-label" style={{ fontSize: '0.72rem' }}>Password *</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showNewStaffPassword ? 'text' : 'password'}
                      className="admin-input"
                      placeholder="Min. 6 characters"
                      value={newStaffPassword}
                      onChange={(e) => setNewStaffPassword(e.target.value)}
                      required
                      minLength={6}
                      style={{ paddingRight: '2.2rem' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewStaffPassword((prev) => !prev)}
                      aria-label={showNewStaffPassword ? 'Hide password' : 'Show password'}
                      style={{
                        position: 'absolute',
                        right: '0.5rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'none',
                        border: 'none',
                        color: 'var(--admin-text-muted)',
                        cursor: 'pointer',
                        padding: '0.2rem',
                        display: 'inline-flex',
                      }}
                    >
                      {showNewStaffPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="admin-label" style={{ fontSize: '0.72rem' }}>Full Name *</label>
                  <input
                    type="text"
                    className="admin-input"
                    placeholder="e.g. John Doe"
                    value={newStaffName}
                    onChange={(e) => setNewStaffName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="admin-label" style={{ fontSize: '0.72rem' }}>Phone Number</label>
                  <input
                    type="tel"
                    className="admin-input"
                    placeholder="e.g. +94712345678"
                    value={newStaffPhone}
                    onChange={(e) => setNewStaffPhone(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#57534E' }}>
                    Permission Template:
                  </span>
                  <select
                    className="admin-input"
                    style={{ maxWidth: '340px', padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
                    value={templateId}
                    onChange={(e) => handleTemplateChange(e.target.value as PermissionTemplateId)}
                    aria-label="Select staff permission template"
                  >
                    {PERMISSION_TEMPLATES.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name} — {tpl.description}
                      </option>
                    ))}
                    <option value="custom">Custom — Individually configured permissions</option>
                  </select>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#57534E', marginRight: '0.25rem' }}>
                    Staff Permissions:
                  </span>
                  {ALL_EXHIBITION_PERMISSIONS.map((perm) => {
                    const active = permissions.includes(perm);
                    return (
                      <button
                        key={perm}
                        type="button"
                        onClick={() => togglePerm(perm)}
                        className={active ? 'btn btn-primary btn-xs' : 'btn btn-ghost btn-xs'}
                        title={PERMISSION_GROUP_META[perm].description}
                      >
                        {PERMISSION_GROUP_META[perm].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary btn-sm" disabled={creatingStaff}>
                  <UserPlus size={14} />
                  {creatingStaff ? 'Creating Staff...' : 'Create & Assign Staff'}
                </button>
              </div>
            </form>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 1.4fr) minmax(160px, 0.9fr) auto', gap: '0.6rem', alignItems: 'center' }}>
                <select
                  className="admin-input"
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  aria-label="Select user for exhibition team"
                >
                  <option value="">-- Select registered user --</option>
                  {allProfiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name || 'Unnamed'} ({p.email || p.id.slice(0, 8)})
                    </option>
                  ))}
                </select>

                <select
                  className="admin-input"
                  value={role}
                  onChange={(e) => setRole(e.target.value as ExhibitionRole)}
                  aria-label="Select exhibition role"
                >
                  <option value="staff">Exhibition Staff</option>
                  <option value="exhibition_admin">Exhibition Admin</option>
                </select>

                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleAssignMember}
                  disabled={!selectedUserId}
                >
                  <Plus size={14} />
                  Save Member
                </button>
              </div>

              {role === 'staff' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#57534E' }}>
                      Permission Template:
                    </span>
                    <select
                      className="admin-input"
                      style={{ maxWidth: '340px', padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
                      value={templateId}
                      onChange={(e) => handleTemplateChange(e.target.value as PermissionTemplateId)}
                      aria-label="Select staff permission template"
                    >
                      {PERMISSION_TEMPLATES.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.name} — {tpl.description}
                        </option>
                      ))}
                      <option value="custom">Custom — Individually configured permissions</option>
                    </select>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#57534E', marginRight: '0.25rem' }}>
                      Staff Permissions:
                    </span>
                    {ALL_EXHIBITION_PERMISSIONS.map((perm) => {
                      const active = permissions.includes(perm);
                      return (
                        <button
                          key={perm}
                          type="button"
                          onClick={() => togglePerm(perm)}
                          className={active ? 'btn btn-primary btn-xs' : 'btn btn-ghost btn-xs'}
                          title={PERMISSION_GROUP_META[perm].description}
                        >
                          {PERMISSION_GROUP_META[perm].label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {loading ? (
        <div style={{ fontSize: '0.84rem', color: 'var(--admin-text-muted)' }}>Loading exhibition team...</div>
      ) : members.length === 0 ? (
        <div style={{ fontSize: '0.84rem', color: 'var(--admin-text-muted)' }}>
          No exhibition-specific team members assigned yet. Global Administrators have full access automatically.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {members.map((m) => {
            const normalizedRole = normalizeExhibitionRole(m.role);
            const perms = extractPermissionList(m.permissions);
            const tplId = normalizedRole === 'staff' ? detectPermissionTemplate(perms) : null;
            const tplLabel = tplId
              ? PERMISSION_TEMPLATES.find((t) => t.id === tplId)?.name || 'Custom'
              : null;
            return (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.6rem',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '6px',
                  border: '1px solid #D6D3CB',
                  background: '#FFFFFF',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                    {m.profile?.name || m.user_id}{' '}
                    <span style={{ fontWeight: 500, color: 'var(--admin-text-muted)', fontSize: '0.78rem' }}>
                      ({m.profile?.email || 'No email'})
                    </span>
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#57534E', marginTop: '0.15rem' }}>
                    Role:{' '}
                    <strong>
                      {normalizedRole === 'exhibition_admin' ? 'Exhibition Admin' : 'Exhibition Staff'}
                    </strong>
                    {tplLabel ? ` · Template: ${tplLabel}` : ''} · Status:{' '}
                    <strong>{m.status || 'active'}</strong> · Permissions:{' '}
                    {normalizedRole === 'exhibition_admin'
                      ? 'All exhibition permissions'
                      : perms.map((p) => PERMISSION_GROUP_META[p]?.label || p).join(', ') || 'None'}
                  </div>
                </div>
                {canManageSelected && (
                  <div style={{ display: 'flex', gap: '0.35rem' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => handleEditMember(m)}
                      aria-label="Edit team member"
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      style={{ color: '#DC2626' }}
                      onClick={() => handleRemoveMember(m.id)}
                      aria-label="Remove team member"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
