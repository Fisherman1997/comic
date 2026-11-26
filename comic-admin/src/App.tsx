import { lazy, Suspense } from 'react';
import { ConfigProvider, Spin } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import AdminLayout from './layouts/AdminLayout';

const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Comics = lazy(() => import('./pages/Comics'));
const Users = lazy(() => import('./pages/Users'));
const Tags = lazy(() => import('./pages/Tags'));
const AuditLogs = lazy(() => import('./pages/AuditLogs'));
const Statistics = lazy(() => import('./pages/Statistics'));
const Settings = lazy(() => import('./pages/Settings'));

function RequireAuth() {
  const token = useAuth(state => state.token);
  return token ? <Outlet /> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <ConfigProvider
      locale={zhCN}
      theme={{ token: { colorPrimary: '#1677ff', borderRadius: 8 } }}
    >
      <BrowserRouter>
        <Suspense
          fallback={
            <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
              <Spin />
            </div>
          }
        >
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route element={<RequireAuth />}>
              <Route element={<AdminLayout />}>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="comics" element={<Comics />} />
                <Route path="reviews" element={<Comics reviewOnly />} />
                <Route path="users" element={<Users />} />
                <Route path="tags" element={<Tags />} />
                <Route path="audit-logs" element={<AuditLogs />} />
                <Route path="statistics" element={<Statistics />} />
                <Route path="settings" element={<Settings />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ConfigProvider>
  );
}
