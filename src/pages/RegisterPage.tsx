import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail, Phone, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function RegisterPage() {
  const { signUp } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const validate = (): string | null => {
    if (!name.trim()) return 'Full name is required.';
    if (!email.trim()) return 'Email is required.';
    if (password.length < 6) return 'Password must be at least 6 characters.';
    if (password !== confirmPassword) return 'Passwords do not match.';
    return null;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    try {
      await signUp(email, password, name.trim(), phone.trim() || undefined);
      setSuccess(true);
      setTimeout(() => navigate('/'), 2500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="relative z-[1] min-h-screen bg-[#F4F3EE] text-[#111111] flex items-center justify-center p-4">
        <div className="w-full max-w-[420px] bg-white border border-[#111111] rounded-[10px] p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-[8px] bg-[#E9411B] text-white flex items-center justify-center mx-auto font-bold">
            ✓
          </div>
          <h2 className="text-[22px] font-extrabold text-[#111111]">Account created</h2>
          <p className="text-[14px] text-[#57534E]">
            Check your email to confirm your account, then you will be redirected automatically.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-[1] min-h-screen bg-[#F4F3EE] text-[#111111] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[420px] bg-white border border-[#111111] rounded-[10px] p-6 sm:p-8 shadow-[0_2px_10px_rgba(17,17,17,0.06)]">
        <div className="flex items-center justify-between mb-6">
          <Link
            to="/login"
            aria-label="Back to sign in"
            className="w-9 h-9 rounded-[8px] border border-[#D6D3CB] flex items-center justify-center text-[#111111] hover:border-[#111111] no-underline"
          >
            <ArrowLeft size={16} />
          </Link>
          <span className="inline-flex items-center gap-1.5 text-[13px] font-bold tracking-tight text-[#111111]">
            ExFlow <span className="w-2 h-2 rounded-[2px] bg-[#E9411B]" />
          </span>
        </div>

        <div className="mb-6">
          <h1 className="text-[28px] font-extrabold tracking-tight leading-tight text-[#111111]">
            Create account
          </h1>
          <p className="text-[14px] text-[#57534E] mt-1">
            Save exhibitions, plan multi-stop routes, and manage your profile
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-[12px] font-semibold uppercase tracking-wider text-[#57534E] mb-1" htmlFor="reg-name">
              Full Name
            </label>
            <div className="relative">
              <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#57534E]" />
              <input
                id="reg-name"
                type="text"
                className="w-full min-h-[44px] pl-9 pr-3 rounded-[8px] bg-white border border-[#111111]/30 text-[15px] text-[#111111] focus:border-[#111111] focus:outline-none"
                placeholder="Alex Morgan"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoComplete="name"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-semibold uppercase tracking-wider text-[#57534E] mb-1" htmlFor="reg-email">
              Email
            </label>
            <div className="relative">
              <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#57534E]" />
              <input
                id="reg-email"
                type="email"
                className="w-full min-h-[44px] pl-9 pr-3 rounded-[8px] bg-white border border-[#111111]/30 text-[15px] text-[#111111] focus:border-[#111111] focus:outline-none"
                placeholder="alex@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-semibold uppercase tracking-wider text-[#57534E] mb-1" htmlFor="reg-phone">
              Phone (optional)
            </label>
            <div className="relative">
              <Phone size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#57534E]" />
              <input
                id="reg-phone"
                type="tel"
                className="w-full min-h-[44px] pl-9 pr-3 rounded-[8px] bg-white border border-[#111111]/30 text-[15px] text-[#111111] focus:border-[#111111] focus:outline-none"
                placeholder="+1 555 000 0000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoComplete="tel"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-semibold uppercase tracking-wider text-[#57534E] mb-1" htmlFor="reg-password">
              Password
            </label>
            <div className="relative">
              <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#57534E]" />
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                className="w-full min-h-[44px] pl-9 pr-10 rounded-[8px] bg-white border border-[#111111]/30 text-[15px] text-[#111111] focus:border-[#111111] focus:outline-none"
                placeholder="At least 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="new-password"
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

          <div>
            <label className="block text-[12px] font-semibold uppercase tracking-wider text-[#57534E] mb-1" htmlFor="reg-confirm">
              Confirm Password
            </label>
            <div className="relative">
              <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#57534E]" />
              <input
                id="reg-confirm"
                type={showPassword ? 'text' : 'password'}
                className="w-full min-h-[44px] pl-9 pr-3 rounded-[8px] bg-white border border-[#111111]/30 text-[15px] text-[#111111] focus:border-[#111111] focus:outline-none"
                placeholder="Repeat password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                autoComplete="new-password"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-stretch justify-between rounded-[8px] overflow-hidden bg-[#111111] text-white hover:bg-[#262626] disabled:opacity-60 cursor-pointer transition-colors mt-2"
          >
            <span className="px-4 py-3 text-[14px] font-semibold">
              {loading ? 'Creating account…' : 'Create account'}
            </span>
            <span className="w-12 bg-[#E9411B] flex items-center justify-center shrink-0">
              <ArrowRight size={17} />
            </span>
          </button>
        </form>

        <p className="text-center mt-5 text-[13px] text-[#57534E]">
          Been here before?{' '}
          <Link to="/login" className="text-[#111111] font-semibold underline underline-offset-4 hover:text-[#E9411B]">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
