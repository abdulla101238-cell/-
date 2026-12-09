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
import Cycles from './pages/Cycles';
import Reports from './pages/Reports';
import Audit from './pages/Audit';
import Backup from './pages/Backup';
import Settings from './pages/Settings';
import Alerts from './pages/Alerts';

function Guard({ children }) {
  const { admin } = useApp();
  return admin ? children : <Navigate to="/login" replace />;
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
        <Route path="cycles" element={<Cycles />} />
        <Route path="reports" element={<Reports />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="audit" element={<Audit />} />
        <Route path="backup" element={<Backup />} />
        <Route path="settings" element={<Settings />} />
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
