import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, IndianRupee, Clock, Gift, FileCheck2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { InlineLoader, PageLoader } from '../components/Loader';

interface DashboardData {
  totals: {
    totalStudents: number;
    activeStudents: number;
    totalCollected: number;
    totalPending: number;
    totalWaivers: number;
    nonReceiptedInternalTotal: number;
    pendingDocs: number;
    approvedDocs: number;
    rejectedDocs: number;
  };
  collegeStats: Array<{
    collegeId: string;
    code: string;
    name: string;
    iciciBankAccountLabel: string | null;
    studentCount: number;
    totalCollected: number;
    totalPending: number;
    totalWaivers: number;
    pendingDocs: number;
  }>;
}

export function DashboardPage() {
  const { selectedCollegeId } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    const q = selectedCollegeId && selectedCollegeId !== 'ALL' ? `?collegeId=${selectedCollegeId}` : '';
    api
      .get<DashboardData>(`/admin/reports/dashboard${q}`)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [selectedCollegeId]);

  if (error) return <div className="p-4 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}</div>;
  if (!data) return <PageLoader label="Loading dashboard overview..." />;

  const { totals, collegeStats } = data;
  const totalDocs = totals.approvedDocs + totals.pendingDocs + totals.rejectedDocs;
  const approvedPct = totalDocs ? Math.round((totals.approvedDocs / totalDocs) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-slate-900">Dashboard Overview</h1>
            {loading && <InlineLoader label="Refreshing..." />}
          </div>
          <p className="text-xs text-slate-500">Live fee collection, pending balances, documents &amp; referral waivers</p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/students" className="px-3.5 py-2 rounded-xl brand-grad text-white text-xs font-semibold shadow-sm">
            + Admit / View Students
          </Link>
          <Link to="/admin/excel" className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700">
            Bulk Excel Import
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-1.5">
          <div className="flex justify-between items-center text-xs text-slate-500">
            <span>Total Students</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{totals.totalStudents}</div>
          <div className="text-xs text-emerald-600 font-medium">{totals.activeStudents} Active Logins</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-1.5">
          <div className="flex justify-between items-center text-xs text-slate-500">
            <span>Total Fees Collected</span>
            <IndianRupee className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">₹{totals.totalCollected.toLocaleString('en-IN')}</div>
          <div className="text-xs text-slate-500">Opening + Counter + ICICI UPI</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-1.5">
          <div className="flex justify-between items-center text-xs text-slate-500">
            <span>Pending Balance</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-600">₹{totals.totalPending.toLocaleString('en-IN')}</div>
          <div className="text-xs text-slate-500">Excludes ₹{totals.nonReceiptedInternalTotal.toLocaleString('en-IN')} internal</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-1.5">
          <div className="flex justify-between items-center text-xs text-slate-500">
            <span>Referral Waivers Approved</span>
            <Gift className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-indigo-700">₹{totals.totalWaivers.toLocaleString('en-IN')}</div>
          <div className="text-xs text-slate-500">Credited to referring students</div>
        </div>
      </div>

      {/* 6-College Breakdown & Doc Health */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Institute-Wise Fee Collection &amp; ICICI Bank Routing</h2>
          <div className="space-y-3 text-xs">
            {collegeStats.map((c) => {
              const total = c.totalCollected + c.totalPending;
              const pct = total > 0 ? Math.round((c.totalCollected / total) * 100) : 0;
              return (
                <div key={c.collegeId} className="space-y-1">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-semibold text-slate-800">
                      {c.name} ({c.studentCount} students) · <span className="text-emerald-700">{c.iciciBankAccountLabel}</span>
                    </span>
                    <span className="text-slate-600 font-medium">
                      ₹{c.totalCollected.toLocaleString('en-IN')} collected / ₹{c.totalPending.toLocaleString('en-IN')} pending
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-amber-100 overflow-hidden">
                    <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Document Verification</h2>
              <p className="text-xs text-slate-500">Uploaded documents status</p>
            </div>
            <FileCheck2 className="w-5 h-5 text-indigo-600" />
          </div>
          <div className="text-center py-2">
            <div className="text-3xl font-bold text-indigo-700">{approvedPct}%</div>
            <div className="text-xs text-slate-500">Approved ({totals.approvedDocs} / {totalDocs})</div>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between"><span className="text-emerald-600 font-semibold">Approved</span><span>{totals.approvedDocs}</span></div>
            <div className="flex justify-between"><span className="text-amber-600 font-semibold">Pending Review</span><span>{totals.pendingDocs}</span></div>
            <div className="flex justify-between"><span className="text-rose-600 font-semibold">Rejected</span><span>{totals.rejectedDocs}</span></div>
          </div>
          <Link to="/admin/documents" className="w-full text-center py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800">
            Open Verification Queue →
          </Link>
        </div>
      </div>
    </div>
  );
}
