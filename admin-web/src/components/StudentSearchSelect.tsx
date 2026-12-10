import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { api } from '../lib/api';
import { InlineLoader } from './Loader';

export interface SearchableStudentOption {
  id: string;
  registrationNo: string;
  studentName: string;
  email: string;
  studentMobile: string;
  pendingFee: number;
  college: { id: string; code: string; name: string };
  course: { name: string };
}

interface StudentSearchSelectProps {
  value: string;
  onChange: (studentId: string, student?: SearchableStudentOption) => void;
  placeholder?: string;
  collegeId?: string;
  required?: boolean;
}

export function StudentSearchSelect({
  value,
  onChange,
  placeholder = 'Search by Reg No, Name, Mobile, or Email...',
  collegeId,
  required = false,
}: StudentSearchSelectProps) {
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState<SearchableStudentOption[]>([]);
  const [selected, setSelected] = useState<SearchableStudentOption | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams();
    if (collegeId && collegeId !== 'ALL') params.set('collegeId', collegeId);
    if (query.trim()) params.set('search', query.trim());

    setLoading(true);
    const timer = setTimeout(() => {
      api
        .get<{ students: SearchableStudentOption[] }>(`/admin/students?${params.toString()}`)
        .then((res) => {
          setOptions(res.students.slice(0, 25));
          if (value && !selected) {
            const match = res.students.find((s) => s.id === value);
            if (match) setSelected(match);
          }
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 150);

    return () => clearTimeout(timer);
  }, [query, collegeId]);

  useEffect(() => {
    if (!value) {
      setSelected(null);
    } else if (!selected || selected.id !== value) {
      const match = options.find((s) => s.id === value);
      if (match) setSelected(match);
    }
  }, [value, options]);

  function handleSelect(s: SearchableStudentOption) {
    setSelected(s);
    setQuery('');
    setOpen(false);
    onChange(s.id, s);
  }

  function handleClear() {
    setSelected(null);
    setQuery('');
    onChange('');
  }

  if (selected) {
    return (
      <div className="mt-1 flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-indigo-300 bg-indigo-50/60 text-xs">
        <div className="truncate">
          <span className="font-mono font-bold text-indigo-900">{selected.registrationNo}</span>
          <span className="text-slate-700"> — {selected.studentName}</span>
          <span className="text-slate-500"> ({selected.college.code})</span>
        </div>
        <button type="button" onClick={handleClear} className="text-slate-500 hover:text-rose-600 shrink-0" title="Clear selection">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative mt-1">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
        <input
          type="text"
          value={query}
          required={required && !value}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 180)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-indigo-600"
        />
      </div>

      {open && (
        <div className="absolute z-30 mt-1 w-full max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100 text-xs">
          {loading && (
            <div className="px-3 py-3 text-center">
              <InlineLoader label="Searching students..." />
            </div>
          )}
          {!loading && options.map((s) => (
            <button
              key={s.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                handleSelect(s);
              }}
              className="w-full text-left px-3 py-2 hover:bg-indigo-50 transition"
            >
              <div className="font-semibold text-slate-900">
                <span className="font-mono text-indigo-700">{s.registrationNo}</span> — {s.studentName}
              </div>
              <div className="text-[11px] text-slate-500">
                {s.college.code} · {s.course.name} · Pending: ₹{s.pendingFee.toLocaleString('en-IN')}
              </div>
            </button>
          ))}
          {!loading && options.length === 0 && (
            <div className="px-3 py-3 text-center text-slate-500">No matching students found</div>
          )}
        </div>
      )}
    </div>
  );
}
