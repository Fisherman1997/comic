import { Button, Form, Input, Typography, message } from 'antd';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { http } from '../api/client';
import type { AdminUser } from '../api/types';
import { useAuth } from '../auth';

interface LoginResult {
  token: string;
  user: AdminUser;
}

export default function Login() {
  const navigate = useNavigate();
  const setSession = useAuth(state => state.setSession);

  const mutation = useMutation({
    mutationFn: (values: { username: string; password: string }) =>
      http.post<LoginResult>('/admin/auth/login', values),
    onSuccess: data => {
      setSession(data.token, data.user);
      message.success('登录成功');
      navigate('/dashboard', { replace: true });
    },
    onError: error => message.error(error.message),
  });

  return (
    <div className="login-wrap">
      <div className="login-card">
        <Typography.Title level={3} style={{ marginBottom: 4 }}>Comic Viewer</Typography.Title>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 28 }}>
          管理后台登录
        </Typography.Paragraph>
        <Form layout="vertical" onFinish={values => mutation.mutate(values)} requiredMark={false}>
          <Form.Item label="用户名" name="username" rules={[{ required: true, message: '请输入用户名' }]}>
            <Input size="large" autoComplete="username" placeholder="管理员账号" />
          </Form.Item>
          <Form.Item label="密码" name="password" rules={[{ required: true, message: '请输入密码' }]}>
            <Input.Password size="large" autoComplete="current-password" placeholder="密码" />
          </Form.Item>
          <Button type="primary" size="large" block htmlType="submit" loading={mutation.isPending}>
            登录
          </Button>
        </Form>
      </div>
    </div>
  );
}
