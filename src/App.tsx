import React from 'react';
import { X, CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PlatformProvider, usePlatform } from './context/PlatformContext';
import { Navbar } from './components/Navbar';
import { SuperAdminBar } from './components/SuperAdminBar';
import { Footer } from './components/Footer';
import { FloatingWhatsApp } from './components/FloatingWhatsApp';
import { AuthModal } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';
import { HomePage } from './pages/HomePage';
import { ServicesPage } from './pages/ServicesPage';
import { AcademyPage } from './pages/AcademyPage';
import { DivisionPage } from './pages/DivisionPage';
import { StudentPortal } from './pages/StudentPortal';
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';
import { CustomCmsPage } from './pages/CustomCmsPage';
import { CustomerPortal } from './pages/CustomerPortal';
import { StaffPortal } from './pages/StaffPortal';
import { ManagementPortal } from './pages/ManagementPortal';

const ToastBanner: React.FC = () => {
  const { toast, clearToast } = usePlatform();
  if (!toast) return null;

  const toneClass =
    toast.tone === 'success'
      ? 'bg-emerald-900 text-white border-emerald-700'
      : toast.tone === 'error'
      ? 'bg-red-900 text-white border-red-700'
      : 'bg-[#2E1065] text-white border-[#4C1D95]';

  const Icon =
    toast.tone === 'success'
      ? CheckCircle2
      : toast.tone === 'error'
      ? AlertCircle
      : Info;

  return (
    <div className="fixed top-20 right-4 z-50 max-w-sm w-full px-2 sm:px-0">
      <div className={`flex items-start gap-2.5 p-3.5 rounded-lg border shadow-lg text-xs font-medium ${toneClass}`}>
        <Icon className="w-4 h-4 shrink-0 mt-0.5" />
        <span className="flex-1 leading-relaxed">{toast.message}</span>
        <button onClick={clearToast} aria-label="Dismiss message" className="opacity-75 hover:opacity-100 cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

const AppShell: React.FC = () => {
  const { route } = usePlatform();
  const hideFloatingDesk =
    route === 'staff-portal' ||
    route === 'management-portal';

  const renderPage = () => {
    switch (route) {
      case 'services':
        return <ServicesPage />;
      case 'academy':
        return <AcademyPage />;
      case 'business-solutions':
      case 'software':
      case 'web-development':
      case 'cv-services':
      case 'interview-training':
      case 'business-analytics':
      case 'portfolio':
      case 'insights':
      case 'privacy':
      case 'terms':
        return <DivisionPage route={route} />;
      case 'about':
        return <AboutPage />;
      case 'contact':
        return <ContactPage />;
      case 'page':
        return <CustomCmsPage />;
      case 'customer-portal':
        return <CustomerPortal />;
      case 'student-portal':
        return <StudentPortal />;
      case 'staff-portal':
        return <StaffPortal />;
      case 'management-portal':
        return <ManagementPortal />;
      default:
        return <HomePage />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFC]">
      <Navbar />
      <SuperAdminBar />
      <main className="flex-1">{renderPage()}</main>
      <Footer />
      {!hideFloatingDesk && <FloatingWhatsApp />}
      <CartDrawer />
      <AuthModal />
      <ToastBanner />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <PlatformProvider>
        <AppShell />
      </PlatformProvider>
    </ErrorBoundary>
  );
}
