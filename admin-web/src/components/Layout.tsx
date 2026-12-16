import React, { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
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
  ExternalLink,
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
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/students', label: 'Students & Admission', icon: Users },
  { to: '/admin/enquiries', label: 'Enquiries', icon: MessageSquare },
  { to: '/admin/courses', label: 'Courses, Fees & Docs', icon: GraduationCap },
  { to: '/admin/excel', label: 'Bulk Excel Import', icon: FileSpreadsheet },
  { to: '/admin/documents', label: 'Doc Verification', icon: FileCheck2 },
  { to: '/admin/fees', label: 'Custom & Offline Fees', icon: CreditCard },
  { to: '/admin/referrals', label: 'Referrals & ICICI Banks', icon: UserPlus },
  { to: '/admin/reports', label: 'Receipts & Staff', icon: BarChart3 },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { admin, selectedCollegeId, setSelectedCollegeId, logout } = useAuth();
  const [colleges, setColleges] = useState<CollegeOption[]>([]);
  const assignedIds = admin?.collegeIds?.length ? admin.collegeIds : admin?.collegeId ? [admin.collegeId] : [];
  const isSingleCollegeStaff = admin?.role === 'COLLEGE_STAFF' && assignedIds.length <= 1;

  useEffect(() => {
    api
      .get<{ colleges: CollegeOption[] }>('/admin/masters/colleges')
      .then((res) => setColleges(res.colleges))
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-slate-100 flex flex-col lg:flex-row">
      <TopProgressBar />
      {/* Sidebar */}
      <aside className="w-full lg:w-72 lg:h-screen lg:overflow-y-auto bg-white border-r border-slate-200 p-4 flex flex-col justify-between gap-4 shrink-0">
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
              disabled={isSingleCollegeStaff}
              onChange={(e) => setSelectedCollegeId(e.target.value)}
              className="w-full text-xs bg-white/15 border border-white/25 rounded-lg px-2.5 py-2 text-white font-medium disabled:opacity-80"
            >
              {admin?.role === 'SUPER_ADMIN' && (
                <option value="ALL" className="text-slate-900">
                  All 6 Colleges (Super Admin)
                </option>
              )}
              {admin?.role === 'COLLEGE_STAFF' && assignedIds.length > 1 && (
                <option value="ALL" className="text-slate-900">
                  All Assigned Colleges ({assignedIds.length})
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
                  end={item.to === '/admin'}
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

        <div className="pt-3 border-t border-slate-200 space-y-2.5">
          <Link
            to="/"
            className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 transition"
          >
            <span>Public College Website</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <div className="flex items-center justify-between gap-2">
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
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 lg:h-screen lg:overflow-y-auto overflow-x-hidden p-4 md:p-6">
        <div className="max-w-7xl mx-auto">{children}</div>
      </main>
    </div>
  );
}
