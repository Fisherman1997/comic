import { useState } from 'react';
import { Button, Card, Drawer, Form, Input, Modal, Select, Space, Table, Tag, Typography, message } from 'antd';
import { DeleteOutlined, EditOutlined, KeyOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../api/client';
import type { AdminUser, Paged } from '../api/types';
import { formatDate } from '../utils/format';
import { useAuth } from '../auth';

const ROLE_OPTIONS = [
  { value: 'user', label: '普通用户' },
  { value: 'viewer', label: '只读管理员' },
  { value: 'operator', label: '运营' },
  { value: 'admin', label: '管理员' },
  { value: 'super_admin', label: '超级管理员' },
];

export default function Users() {
  const queryClient = useQueryClient();
  const canWrite = useAuth(state => state.canWrite());
  const isSuper = useAuth(state => state.isSuper());
  const [params, setParams] = useState<{ page: number; limit: number; keyword?: string; status?: string; role?: string }>({ page: 1, limit: 20 });
  const [keyword, setKeyword] = useState('');
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [form] = Form.useForm();
  const [resetForm] = Form.useForm();

  const { data, isLoading } = useQuery({
    queryKey: ['users', params],
    queryFn: () => http.get<Paged<AdminUser>>('/admin/users', params as unknown as Record<string, unknown>),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['users'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const update = useMutation({
    mutationFn: (values: Record<string, unknown>) => http.patch(`/admin/users/${editing?.id}`, values),
    onSuccess: () => { message.success('已保存'); setEditing(null); invalidate(); },
    onError: error => message.error(error.message),
  });

  const resetPassword = useMutation({
    mutationFn: (password: string) => http.post(`/admin/users/${resetTarget?.id}/reset-password`, { password }),
    onSuccess: () => { message.success('密码已重置'); setResetTarget(null); resetForm.resetFields(); },
    onError: error => message.error(error.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => http.delete(`/admin/users/${id}`),
    onSuccess: invalidate,
    onError: error => message.error(error.message),
  });

  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>用户管理</Typography.Title>
      <Card size="small" className="mb-16">
        <Space wrap>
          <Input.Search
            allowClear
            value={keyword}
            placeholder="搜索用户名 / 邮箱"
            onChange={event => setKeyword(event.target.value)}
            onSearch={value => setParams(previous => ({ ...previous, page: 1, keyword: value || undefined }))}
            style={{ width: 240 }}
          />
          <Select
            allowClear
            placeholder="角色"
            style={{ width: 140 }}
            options={ROLE_OPTIONS}
            onChange={value => setParams(previous => ({ ...previous, page: 1, role: value }))}
          />
          <Select
            allowClear
            placeholder="状态"
            style={{ width: 120 }}
            options={[{ value: 'active', label: '正常' }, { value: 'disabled', label: '已禁用' }]}
            onChange={value => setParams(previous => ({ ...previous, page: 1, status: value }))}
          />
        </Space>
      </Card>
      <Table
        rowKey="id"
        loading={isLoading}
        dataSource={data?.data ?? []}
        pagination={{
          current: params.page,
          pageSize: params.limit,
          total: data?.total ?? 0,
          onChange: (page, limit) => setParams(previous => ({ ...previous, page, limit })),
        }}
        columns={[
          { title: '用户名', dataIndex: 'username' },
          { title: '邮箱', dataIndex: 'email' },
          {
            title: '角色',
            dataIndex: 'role',
            width: 130,
            render: (value: string) => <Tag color={value === 'super_admin' ? 'gold' : value === 'user' ? 'default' : 'blue'}>{ROLE_OPTIONS.find(item => item.value === value)?.label ?? value}</Tag>,
          },
          {
            title: '状态',
            dataIndex: 'status',
            width: 100,
            render: (value: string) => <Tag color={value === 'active' ? 'green' : 'red'}>{value === 'active' ? '正常' : '已禁用'}</Tag>,
          },
          { title: '最后登录', dataIndex: 'lastLoginAt', width: 170, render: formatDate },
          { title: '注册时间', dataIndex: 'createdAt', width: 170, render: formatDate },
          {
            title: '操作',
            width: 230,
            fixed: 'right',
            render: (_: unknown, row: AdminUser) => (
              <Space size={2}>
                <Button
                  size="small"
                  type="link"
                  icon={<EditOutlined />}
                  disabled={!canWrite}
                  onClick={() => {
                    setEditing(row);
                    form.setFieldsValue({ username: row.username, email: row.email, role: row.role, status: row.status });
                  }}
                >
                  编辑
                </Button>
                <Button
                  size="small"
                  type="link"
                  icon={<KeyOutlined />}
                  disabled={!canWrite}
                  onClick={() => { setResetTarget(row); resetForm.resetFields(); }}
                >
                  重置密码
                </Button>
                <Button
                  size="small"
                  type="link"
                  danger
                  icon={<DeleteOutlined />}
                  disabled={!isSuper}
                  onClick={() => Modal.confirm({ title: `删除用户「${row.username}」？`, content: '其名下漫画与图片文件也会一并删除', onOk: () => remove.mutate(row.id) })}
                >
                  删除
                </Button>
              </Space>
            ),
          },
        ]}
        scroll={{ x: 1100 }}
      />
      <Drawer open={!!editing} title="编辑用户" size={420} onClose={() => setEditing(null)} extra={<Button type="primary" disabled={!canWrite} loading={update.isPending} onClick={() => form.submit()}>保存</Button>}>
        <Form form={form} layout="vertical" onFinish={values => update.mutate(values)}>
          <Form.Item label="用户名" name="username"><Input /></Form.Item>
          <Form.Item label="邮箱" name="email"><Input /></Form.Item>
          <Form.Item label="角色" name="role"><Select options={ROLE_OPTIONS} /></Form.Item>
          <Form.Item label="状态" name="status"><Select options={[{ value: 'active', label: '正常' }, { value: 'disabled', label: '已禁用' }]} /></Form.Item>
        </Form>
      </Drawer>
      <Modal open={!!resetTarget} title={`重置「${resetTarget?.username}」的密码`} onCancel={() => setResetTarget(null)} onOk={() => resetForm.submit()} okButtonProps={{ loading: resetPassword.isPending }}>
        <Form form={resetForm} layout="vertical" onFinish={values => resetPassword.mutate(values.password)}>
          <Form.Item label="新密码" name="password" rules={[{ required: true, min: 8, message: '至少 8 位' }]}>
            <Input.Password />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
