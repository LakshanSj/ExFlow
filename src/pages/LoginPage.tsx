import { useState, useEffect, type FormEvent } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { fetchExhibitionAssignments } from '../services/exhibitionAssignmentService';

export function LoginPage() {
  const { signIn, user, profile, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: { pathname: string } })?.from?.pathname ?? '/';

  const isAdmin = window.location.pathname.includes('/admin');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (loading || !user || user.is_anonymous) return;

    let cancelled = false;

    const resolveDestination = async () => {
      if (profile?.role === 'admin') {
        if (!cancelled) navigate(isAdmin ? '/dashboard' : '/', { replace: true });
        return;
      }

      // Check exhibition memberships (Exhibition Admin / Exhibition Staff)
      const [exRes, orgRes, assignments] = await Promise.all([
        supabase
          .from('exhibition_members')
          .select('exhibition_id, role, status')
          .eq('user_id', user.id),
        supabase
          .from('organization_members')
          .select('organization_id, role, status')
          .eq('user_id', user.id),
        fetchExhibitionAssignments().catch(() => ({} as Record<string, string[]>)),
      ]);

      if (cancelled) return;

      const activeExMemberships = (exRes.data || []).filter(
        (m: { status?: string | null }) => !m.status || m.status === 'active'
      );
      const hasOrgAccess = (orgRes.data || []).some(
        (m: { role?: string; status?: string | null }) =>
          (!m.status || m.status === 'active') && m.role === 'admin'
      );
      const hasLegacyAssignment = (assignments[user.id]?.length ?? 0) > 0;

      if (activeExMemberships.length > 0 || hasOrgAccess || hasLegacyAssignment) {
        if (isAdmin) {
          navigate('/exhibition/dashboard', { replace: true });
        } else {
          navigate(from === '/login' ? '/' : (from || '/'), { replace: true });
        }
        return;
      }

      // Check if user is an Exhibitor (owns a store/booth)
      const { data: ownedStores } = await supabase
        .from('stores')
        .select('id')
        .eq('store_admin_id', user.id)
        .limit(1);

      if (cancelled) return;

      const isExhibitor = Boolean(ownedStores && ownedStores.length > 0) || profile?.role === 'store_admin';
      if (isExhibitor && (from === '/login' || from === '/')) {
        navigate('/exhibitor', { replace: true });
        return;
      }

      navigate(from === '/login' ? '/' : (from || '/'), { replace: true });
    };

    resolveDestination();

    return () => {
      cancelled = true;
    };
  }, [user, profile, loading, navigate, from, isAdmin]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoginLoading(true);
    try {
      let loginIdentifier = username.trim();
      if (!loginIdentifier.includes('@')) {
        if (loginIdentifier.toLowerCase() === 'admin') {
          loginIdentifier = 'admin@exnav.local';
        } else if (loginIdentifier === 'cipherx.mora') {
          loginIdentifier = 'cipherx.mora@gmail.com';
        } else {
          loginIdentifier = `${loginIdentifier}@exnav.local`;
        }
      }

      const role = await signIn(loginIdentifier, password);

      if (role === 'admin') {
        navigate(isAdmin ? '/dashboard' : '/', { replace: true });
        return;
      }

      const { data: authData } = await supabase.auth.getUser();
      const signedInUserId = authData.user?.id;

      if (signedInUserId) {
        const [exRes, assignments, storeRes] = await Promise.all([
          supabase
            .from('exhibition_members')
            .select('exhibition_id, status')
            .eq('user_id', signedInUserId),
          fetchExhibitionAssignments().catch(() => ({} as Record<string, string[]>)),
          supabase
            .from('stores')
            .select('id')
            .eq('store_admin_id', signedInUserId)
            .limit(1),
        ]);

        const hasExAccess =
          (exRes.data || []).some((m: { status?: string | null }) => !m.status || m.status === 'active') ||
          (assignments[signedInUserId]?.length ?? 0) > 0;

        if (hasExAccess) {
          navigate(isAdmin ? '/exhibition/dashboard' : (from === '/login' ? '/' : (from || '/')), { replace: true });
          return;
        }

        if ((storeRes.data && storeRes.data.length > 0) || role === 'store_admin') {
          navigate('/exhibitor', { replace: true });
          return;
        }
      }

      navigate(from === '/login' ? '/' : (from || '/'), { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign in failed. Please try again.');
    } finally {
      setLoginLoading(false);
    }
  };

  return (
    <div className="relative z-[1] min-h-screen bg-[#F4F3EE] text-[#111111] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[420px] bg-white border border-[#111111] rounded-[10px] p-6 sm:p-8 shadow-[0_2px_10px_rgba(17,17,17,0.06)]">
        {/* Top Back + Brand */}
        <div className="flex items-center justify-between mb-6">
          <a
            href="/"
            aria-label="Back to discovery"
            className="w-9 h-9 rounded-[8px] border border-[#D6D3CB] flex items-center justify-center text-[#111111] hover:border-[#111111] no-underline"
          >
            <ArrowLeft size={16} />
          </a>
          <span className="inline-flex items-center gap-1.5 text-[13px] font-bold tracking-tight text-[#111111]">
            ExFlow <span className="w-2 h-2 rounded-[2px] bg-[#E9411B]" />
          </span>
        </div>

        <div className="mb-6">
          <h1 className="text-[28px] font-extrabold tracking-tight leading-tight text-[#111111]">
            Sign in
          </h1>
          <p className="text-[14px] text-[#57534E] mt-1">
            Organizer &amp; Admin Portal
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-[8px] bg-[#FFF1F2] border border-[#FECDD3] text-[#9F1239] text-[13px] font-medium"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[12px] font-semibold uppercase tracking-wider text-[#57534E] mb-1.5" htmlFor="login-username">
              Username or Email
            </label>
            <div className="relative">
              <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#57534E]" />
              <input
                id="login-username"
                type="text"
                className="w-full min-h-[46px] pl-9 pr-3 rounded-[8px] bg-white border border-[#111111]/30 text-[15px] text-[#111111] placeholder:text-[#78716C] focus:border-[#111111] focus:outline-none"
                placeholder="name@example.com"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoComplete="username"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-semibold uppercase tracking-wider text-[#57534E] mb-1.5" htmlFor="login-password">
              Password
            </label>
            <div className="relative">
              <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#57534E]" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className="w-full min-h-[46px] pl-9 pr-10 rounded-[8px] bg-white border border-[#111111]/30 text-[15px] text-[#111111] placeholder:text-[#78716C] focus:border-[#111111] focus:outline-none"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#57534E] hover:text-[#111111] cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button
            id="login-submit"
            type="submit"
            disabled={loginLoading}
            className="w-full flex items-stretch justify-between rounded-[8px] overflow-hidden bg-[#111111] text-white hover:bg-[#262626] disabled:opacity-60 cursor-pointer transition-colors"
          >
            <span className="px-4 py-3 text-[14px] font-semibold">
              {loginLoading ? 'Signing in…' : 'Sign in'}
            </span>
            <span className="w-12 bg-[#E9411B] flex items-center justify-center shrink-0">
              <ArrowRight size={17} />
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
