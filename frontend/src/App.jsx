import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import DashboardPage from './pages/DashboardPage';
import HostsPage from './pages/HostsPage';
import CredentialsPage from './pages/CredentialsPage';
import PresetsPage from './pages/PresetsPage';
import ActionsPage from './pages/ActionsPage';
import HistoryPage from './pages/HistoryPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="hosts" element={<HostsPage />} />
        <Route path="credentials" element={<CredentialsPage />} />
        <Route path="presets" element={<PresetsPage />} />
        <Route path="actions" element={<ActionsPage />} />
        <Route path="terminal" element={null /* rendered persistently by Layout so the session survives navigation */} />
        <Route path="history" element={<HistoryPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
