import React, { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  MessageSquare,
  GraduationCap,
  FileSpreadsheet,
  FileCheck2,
  CreditCard,
  UserPlus,
  BarChart3,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { TopProgressBar } from './Loader';

interface CollegeOption {
  id: string;
  code: string;
  name: string;
}

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/students', label: 'Students & Admission', icon: Users },
  { to: '/enquiries', label: 'Enquiries', icon: MessageSquare },
  { to: '/courses', label: 'Courses, Fees & Docs', icon: GraduationCap },
  { to: '/excel', label: 'Bulk Excel Import', icon: FileSpreadsheet },
  { to: '/documents', label: 'Doc Verification', icon: FileCheck2 },
  { to: '/fees', label: 'Custom & Offline Fees', icon: CreditCard },
  { to: '/referrals', label: 'Referrals & ICICI Banks', icon: UserPlus },
  { to: '/reports', label: 'Receipts & Staff', icon: BarChart3 },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { admin, selectedCollegeId, setSelectedCollegeId, logout } = useAuth();
  const [colleges, setColleges] = useState<CollegeOption[]>([]);

  useEffect(() => {
    api
      .get<{ colleges: CollegeOption[] }>('/admin/masters/colleges')
      .then((res) => setColleges(res.colleges))
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col lg:flex-row">
      <TopProgressBar />
      {/* Sidebar */}
      <aside className="w-full lg:w-72 bg-white border-r border-slate-200 p-4 flex flex-col justify-between gap-4 shrink-0">
        <div className="space-y-4">
          <div className="p-3.5 rounded-2xl brand-grad text-white space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src="/logo.png"
                  alt="New Indian Group of Institutions"
                  className="w-9 h-9 rounded-full bg-white p-0.5 object-contain shrink-0"
                />
                <div className="font-bold text-sm truncate">New Indian Campus</div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-semibold shrink-0">
                {admin?.role === 'SUPER_ADMIN' ? 'SUPER ADMIN' : 'STAFF'}
              </span>
            </div>
            <select
              value={selectedCollegeId}
              disabled={admin?.role === 'COLLEGE_STAFF'}
              onChange={(e) => setSelectedCollegeId(e.target.value)}
              className="w-full text-xs bg-white/15 border border-white/25 rounded-lg px-2.5 py-2 text-white font-medium disabled:opacity-80"
            >
              {admin?.role === 'SUPER_ADMIN' && (
                <option value="ALL" className="text-slate-900">
                  All 6 Colleges (Super Admin)
                </option>
              )}
              {colleges.map((c) => (
                <option key={c.id} value={c.id} className="text-slate-900">
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition ${
                      isActive
                        ? 'brand-grad text-white font-semibold shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">{admin?.name}</div>
            <div className="text-[11px] text-slate-500 truncate">{admin?.email}</div>
          </div>
          <button
            onClick={logout}
            title="Sign Out"
            className="p-2 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-6 overflow-x-hidden">
        <div className="max-w-7xl mx-auto">{children}</div>
      </main>
    </div>
  );
}
