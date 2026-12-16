import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, getAdminToken, setAdminToken } from '../lib/api';

export interface AdminCollege {
  id: string;
  code: string;
  name: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'SUPER_ADMIN' | 'COLLEGE_STAFF';
  collegeId: string | null;
  collegeIds?: string[];
  college: AdminCollege | null;
  colleges?: AdminCollege[];
}

function getDefaultCollegeFilter(user: AdminUser): string {
  if (user.role === 'SUPER_ADMIN') return 'ALL';
  const ids = user.collegeIds?.length ? user.collegeIds : user.collegeId ? [user.collegeId] : [];
  return ids.length === 1 ? ids[0] : 'ALL';
}

interface AuthContextValue {
  admin: AdminUser | null;
  loading: boolean;
  selectedCollegeId: string;
  setSelectedCollegeId: (id: string) => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCollegeId, setSelectedCollegeId] = useState<string>('ALL');

  useEffect(() => {
    const token = getAdminToken();
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get<{ admin: AdminUser }>('/admin/auth/me')
      .then((res) => {
        setAdmin(res.admin);
        setSelectedCollegeId(getDefaultCollegeFilter(res.admin));
      })
      .catch(() => {
        setAdminToken(null);
      })
      .finally(() => setLoading(false));
  }, []);

  async function login(email: string, password: string) {
    const res = await api.post<{ token: string; admin: AdminUser }>('/admin/auth/login', { email, password });
    setAdminToken(res.token);
    setAdmin(res.admin);
    setSelectedCollegeId(getDefaultCollegeFilter(res.admin));
  }

  function logout() {
    setAdminToken(null);
    setAdmin(null);
    setSelectedCollegeId('ALL');
  }

  return (
    <AuthContext.Provider value={{ admin, loading, selectedCollegeId, setSelectedCollegeId, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
