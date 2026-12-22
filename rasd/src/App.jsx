import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './lib/app';
import { Spinner, Toasts } from './components/ui';
import AdminLayout from './components/AdminLayout';
import Kiosk from './pages/Kiosk';
import Login from './pages/Login';
import Setup from './pages/Setup';
import Dashboard from './pages/Dashboard';
import Teachers from './pages/Teachers';
import Attendance from './pages/Attendance';
import PresentNow from './pages/PresentNow';
import Absence from './pages/Absence';
import Late from './pages/Late';
import Reports from './pages/Reports';
import Backup from './pages/Backup';
import Settings from './pages/Settings';

function Guard({ children }) {
  const { admin } = useApp();
  return admin ? children : <Navigate to="/login" replace />;
}

/** Pages for full-access accounts only (a limited account is sent to the dashboard). */
function FullOnly({ children }) {
  const { admin } = useApp();
  return admin && admin.role === 'limited' ? <Navigate to="/admin" replace /> : children;
}

function Root() {
  const { pub, admin, ready } = useApp();
  if (!pub || !ready) return <Spinner />;
  if (!pub.hasAdmins) {
    return <Routes><Route path="*" element={<Setup />} /></Routes>;
  }
  return (
    <Routes>
      <Route path="/" element={<Kiosk />} />
      <Route path="/login" element={admin ? <Navigate to="/admin" replace /> : <Login />} />
      <Route path="/admin" element={<Guard><AdminLayout /></Guard>}>
        <Route index element={<Dashboard />} />
        <Route path="teachers" element={<Teachers />} />
        <Route path="attendance" element={<Attendance />} />
        <Route path="present" element={<PresentNow />} />
        <Route path="absence" element={<Absence />} />
        <Route path="late" element={<Late />} />
        <Route path="reports" element={<Reports />} />
        <Route path="backup" element={<FullOnly><Backup /></FullOnly>} />
        <Route path="settings" element={<FullOnly><Settings /></FullOnly>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AppProvider>
      <HashRouter>
        <Root />
        <Toasts />
      </HashRouter>
    </AppProvider>
  );
}
