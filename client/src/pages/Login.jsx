import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, Eye, EyeOff, Loader2, ArrowLeft } from 'lucide-react';
import { authService } from '../services/api';
import Header from '../components/MainHeader';
import Footer from '../components/Footer';
import { NeoPressWordmark } from '../components/NeoPressMark';

const Login = ({ onLoginSuccess, onSuccess }) => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { token, user } = await authService.login({
        email: email.trim(),
        password
      });

      if (!token) {
        throw new Error('Authentication failed. Please try again.');
      }

      const callback = onLoginSuccess || onSuccess;
      if (callback) {
        callback(user);
      } else {
        navigate('/admin', { replace: true });
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          'Invalid email or password'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9] transition-colors">
      <Header />

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-12 sm:py-16">
        <div className="w-full max-w-[420px]">
          <div className="text-center mb-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-muted dark:text-[#9E988E] mb-3">
              Newsroom Desk
            </p>
            <h1 className="font-display text-3xl sm:text-[2.1rem] font-semibold tracking-[-0.02em] leading-tight text-ink dark:text-[#F2EFE9] mb-2">
              Sign in to <NeoPressWordmark size="header" className="text-[1.9rem] sm:text-[2.05rem]" />
            </h1>
            <p className="text-sm text-ink-soft dark:text-[#B8B2A8]">
              Manage live stories, RSS sources, translations, and editors.
            </p>
          </div>

          <div className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule rounded-sm p-6 sm:p-8">
            {error && (
              <div
                role="alert"
                className="mb-6 px-4 py-3 text-sm border-l-2 border-red-600 dark:border-red-400 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-200"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5" noValidate={false}>
              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-soft dark:text-[#C8C2B8] mb-2"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail
                    size={16}
                    strokeWidth={1.75}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted dark:text-[#8E887E]"
                  />
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@neopress.com"
                    required
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9] placeholder:text-ink-muted/70 dark:placeholder:text-[#7A746A] focus:outline-none focus:ring-2 focus:ring-lapis dark:focus:ring-lapis-dark focus:border-lapis dark:focus:border-lapis-dark transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-soft dark:text-[#C8C2B8] mb-2"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock
                    size={16}
                    strokeWidth={1.75}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted dark:text-[#8E887E]"
                  />
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                    className="w-full pl-10 pr-10 py-2.5 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9] placeholder:text-ink-muted/70 dark:placeholder:text-[#7A746A] focus:outline-none focus:ring-2 focus:ring-lapis dark:focus:ring-lapis-dark focus:border-lapis dark:focus:border-lapis-dark transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted dark:text-[#8E887E] hover:text-ink dark:hover:text-[#F2EFE9] focus:outline-none"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-sm bg-lapis hover:bg-lapis-hover dark:bg-lapis-dark dark:hover:bg-[#A3C2FF] text-white dark:text-ink-obsidian text-sm font-semibold tracking-[0.01em] disabled:opacity-55 disabled:cursor-not-allowed transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-lapis dark:focus-visible:ring-lapis-dark dark:focus-visible:ring-offset-ink-charcoal"
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Signing in...
                  </>
                ) : (
                  'Sign in'
                )}
              </button>
            </form>
          </div>

          <div className="mt-6 text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted dark:text-[#9E988E] hover:text-lapis dark:hover:text-lapis-dark transition-colors"
            >
              <ArrowLeft size={13} />
              Return to NeoPress Front Page
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default Login;
