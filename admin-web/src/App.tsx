import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { PageLoader } from './components/Loader';
import { LoginPage } from './pages/LoginPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { DashboardPage } from './pages/DashboardPage';
import { StudentsPage } from './pages/StudentsPage';
import { EnquiriesPage } from './pages/EnquiriesPage';
import { CoursesPage } from './pages/CoursesPage';
import { ExcelImportPage } from './pages/ExcelImportPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { FeesPage } from './pages/FeesPage';
import { ReferralsPage } from './pages/ReferralsPage';
import { ReportsPage } from './pages/ReportsPage';

function ProtectedRoutes() {
  const { admin, loading } = useAuth();
  if (loading) {
    return <PageLoader fullScreen label="Loading admin panel..." />;
  }
  if (!admin) {
    return <LoginPage />;
  }
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/students" element={<StudentsPage />} />
        <Route path="/enquiries" element={<EnquiriesPage />} />
        <Route path="/courses" element={<CoursesPage />} />
        <Route path="/excel" element={<ExcelImportPage />} />
        <Route path="/documents" element={<DocumentsPage />} />
        <Route path="/fees" element={<FeesPage />} />
        <Route path="/referrals" element={<ReferralsPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/*" element={<ProtectedRoutes />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
