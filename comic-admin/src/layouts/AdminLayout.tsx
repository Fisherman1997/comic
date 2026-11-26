import { useEffect, type ReactNode } from 'react';
import { Layout, Menu, Button, Tag, Space, Typography } from 'antd';
import {
  AppstoreOutlined,
  AuditOutlined,
  BarChartOutlined,
  BookOutlined,
  DashboardOutlined,
  LogoutOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  TagsOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { useLocation, useNavigate, Outlet } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../api/client';
import type { AdminUser } from '../api/types';
import { useAuth } from '../auth';

const { Header, Sider, Content } = Layout;

const ROLE_LABELS: Record<string, string> = {
  super_admin: '超级管理员',
  admin: '管理员',
  operator: '运营',
  viewer: '只读',
};

const MENU_ITEMS: Array<{ key: string; icon: ReactNode; label: string }> = [
  { key: '/dashboard', icon: <DashboardOutlined />, label: '数据概览' },
  { key: '/comics', icon: <BookOutlined />, label: '漫画管理' },
  { key: '/reviews', icon: <SafetyCertificateOutlined />, label: '内容审核' },
  { key: '/users', icon: <TeamOutlined />, label: '用户管理' },
  { key: '/tags', icon: <TagsOutlined />, label: '分类标签' },
  { key: '/audit-logs', icon: <AuditOutlined />, label: '操作审计' },
  { key: '/statistics', icon: <BarChartOutlined />, label: '数据统计' },
  { key: '/settings', icon: <SettingOutlined />, label: '系统设置' },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { user, logout } = useAuth();
  const setUser = useAuth(state => state.setUser);

  // 挂载时校验会话：角色/状态可能已被超管改动，用服务端返回刷新本地用户；401 由拦截器统一处理
  const { data: profile } = useQuery({
    queryKey: ['admin-profile'],
    queryFn: () => http.get<AdminUser>('/admin/auth/profile'),
  });

  useEffect(() => {
    if (profile) setUser(profile);
  }, [profile, setUser]);

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider width={220} theme="light" style={{ borderRight: '1px solid #f0f0f0' }}>
        <div style={{ height: 60, display: 'flex', alignItems: 'center', gap: 8, padding: '0 20px', fontWeight: 500 }}>
          <AppstoreOutlined style={{ color: '#1677ff', fontSize: 20 }} />
          <span>Comic 管理后台</span>
        </div>
        <Menu
          mode="inline"
          selectedKeys={[location.pathname]}
          items={MENU_ITEMS}
          onClick={({ key }) => navigate(key)}
          style={{ borderRight: 0 }}
        />
      </Sider>
      <Layout>
        <Header style={{ background: '#fff', borderBottom: '1px solid #f0f0f0', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', padding: '0 24px' }}>
          <Space size={12}>
            <Typography.Text>{user?.username}</Typography.Text>
            <Tag color="blue">{ROLE_LABELS[user?.role ?? ''] ?? user?.role}</Tag>
            <Button
              type="text"
              icon={<LogoutOutlined />}
              onClick={() => {
                logout();
                // 换账号登录时避免短暂展示上一个账号的 dashboard/users/settings 缓存
                queryClient.clear();
                navigate('/login', { replace: true });
              }}
            >
              退出
            </Button>
          </Space>
        </Header>
        <Content style={{ margin: 20 }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
