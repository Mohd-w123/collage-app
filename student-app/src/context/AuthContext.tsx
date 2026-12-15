import React, { createContext, useContext, useEffect, useState } from 'react';
import { getStudentToken, registerUnauthorizedHandler, setStudentToken, studentApi } from '../lib/api';

export interface StudentSessionUser {
  id: string;
  registrationNo: string;
  studentName: string;
  email: string;
  studyYear: number;
  college: { id: string; code: string; name: string; city: string };
  course: { id: string; name: string; code: string; admissionType: string; durationYears: number };
  session: { id: string; name: string };
}

interface AuthContextValue {
  student: StudentSessionUser | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [student, setStudent] = useState<StudentSessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setStudent(null);
    });
    getStudentToken()
      .then(async (token) => {
        if (!token) return;
        const res = await studentApi.get<{ student: StudentSessionUser }>('/student/auth/me');
        setStudent(res.student);
      })
      .catch(async () => {
        await setStudentToken(null);
        setStudent(null);
      })
      .finally(() => setLoading(false));
  }, []);

  async function login(identifier: string, password: string) {
    const res = await studentApi.post<{ token: string; student: StudentSessionUser }>('/student/auth/login', {
      identifier,
      password,
    });
    await setStudentToken(res.token);
    setStudent(res.student);
  }

  async function logout() {
    await setStudentToken(null);
    setStudent(null);
  }

  return <AuthContext.Provider value={{ student, loading, login, logout }}>{children}</AuthContext.Provider>;
}

export function useStudentAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useStudentAuth must be used inside AuthProvider');
  return ctx;
}
