import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { PublicLayout } from './components/PublicLayout';
import { PageLoader } from './components/Loader';
import { HomePage } from './pages/public/HomePage';
import { AboutPage } from './pages/public/AboutPage';
import { ContactPage } from './pages/public/ContactPage';
import { InstitutionPage } from './pages/public/InstitutionPage';
import { PayNowPage } from './pages/public/PayNowPage';
import {
  CancellationPolicyPage,
  PaymentPolicyPage,
  RefundPolicyPage,
} from './pages/public/PolicyPages';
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

function AdminLoginRoute() {
  const { admin, loading } = useAuth();
  if (loading) {
    return <PageLoader fullScreen label="Loading admin panel..." />;
  }
  if (admin) {
    return <Navigate to="/admin" replace />;
  }
  return <LoginPage />;
}

function AdminProtectedRoutes() {
  const { admin, loading } = useAuth();
  if (loading) {
    return <PageLoader fullScreen label="Loading admin panel..." />;
  }
  if (!admin) {
    return <Navigate to="/admin/login" replace />;
  }
  return (
    <Layout>
      <Routes>
        <Route index element={<DashboardPage />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="students" element={<StudentsPage />} />
        <Route path="enquiries" element={<EnquiriesPage />} />
        <Route path="courses" element={<CoursesPage />} />
        <Route path="excel" element={<ExcelImportPage />} />
        <Route path="documents" element={<DocumentsPage />} />
        <Route path="fees" element={<FeesPage />} />
        <Route path="referrals" element={<ReferralsPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </Layout>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Informative Website */}
          <Route path="/" element={<PublicLayout><HomePage /></PublicLayout>} />
          <Route path="/about" element={<PublicLayout><AboutPage /></PublicLayout>} />
          <Route path="/contact" element={<PublicLayout><ContactPage /></PublicLayout>} />
          <Route path="/institutions/:code" element={<PublicLayout><InstitutionPage /></PublicLayout>} />
          <Route path="/pay" element={<PublicLayout><PayNowPage /></PublicLayout>} />
          <Route path="/payment-policy" element={<PublicLayout><PaymentPolicyPage /></PublicLayout>} />
          <Route path="/refund-policy" element={<PublicLayout><RefundPolicyPage /></PublicLayout>} />
          <Route path="/cancellation-policy" element={<PublicLayout><CancellationPolicyPage /></PublicLayout>} />

          {/* Student Password Reset */}
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Admin Portal */}
          <Route path="/admin/login" element={<AdminLoginRoute />} />
          <Route path="/admin/*" element={<AdminProtectedRoutes />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
