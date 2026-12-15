import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, Mail, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';

export function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('admin@newindiancolleges.edu.in');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [infoMessage, setInfoMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setSubmitting(true);
    try {
      if (forgotMode) {
        const res = await api.post<{ message: string }>('/admin/auth/forgot-password', { email: email.trim() });
        setInfoMessage(res.message);
      } else {
        await login(email, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : forgotMode ? 'Failed to send reset link' : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="brand-grad p-6 text-white text-center space-y-2">
          <img
            src="/logo.png"
            alt="New Indian Group of Institutions"
            className="w-16 h-16 mx-auto rounded-full bg-white p-1 object-contain shadow-sm"
          />
          <h1 className="text-xl font-bold">New Indian Group of Colleges</h1>
          <p className="text-xs text-indigo-100">Admin Control Panel · 6 Institutes Management</p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          {infoMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              {infoMessage}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Admin / Staff Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-indigo-600"
                placeholder="admin@newindiancolleges.edu.in"
              />
            </div>
          </div>

          {!forgotMode && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-10 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-indigo-600"
                  placeholder="Enter password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl brand-grad text-white text-sm font-semibold shadow-sm hover:opacity-95 disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {submitting
              ? forgotMode
                ? 'Sending reset link...'
                : 'Signing in...'
              : forgotMode
                ? 'Send Set New Password Link'
                : 'Sign In to Admin Panel'}
          </button>

          <div className="text-center">
            <button
              type="button"
              onClick={() => {
                setForgotMode((prev) => !prev);
                setError('');
                setInfoMessage('');
              }}
              className="text-xs font-semibold text-indigo-700 hover:underline"
            >
              {forgotMode ? '← Back to Password Sign In' : 'Forgot / Set New Password via Email Link'}
            </button>
          </div>

          <p className="text-xs text-slate-500 text-center">
            Super Admin &amp; College Staff access only. Students use the Mobile App.
          </p>
          <div className="text-center">
            <Link to="/" className="text-xs font-semibold text-indigo-700 hover:underline">
              ← Back to Public College Website
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
