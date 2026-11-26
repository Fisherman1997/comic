import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Select,
  Tabs,
  Typography,
  Upload,
  message,
} from 'antd';
import { DownloadOutlined, UploadOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_BASE, apiOrigin, http } from '../api/client';
import type { OrphanPreview, Settings as SettingsData } from '../api/types';
import { formatBytes } from '../utils/format';
import { useAuth } from '../auth';

function BasicSettings() {
  const queryClient = useQueryClient();
  const isSuper = useAuth(state => state.isSuper());
  const [form] = Form.useForm();
  const { data, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: () => http.get<SettingsData>('/admin/settings'),
  });

  useEffect(() => {
    if (data) form.setFieldsValue(data);
  }, [data, form]);

  const save = useMutation({
    mutationFn: (values: SettingsData) => http.put<SettingsData>('/admin/settings', values),
    onSuccess: () => { message.success('设置已保存'); queryClient.invalidateQueries({ queryKey: ['settings'] }); },
    onError: error => message.error(error.message),
  });

  const normalize = (values: Record<string, unknown>): SettingsData => {
    const result: SettingsData = {};
    for (const [key, value] of Object.entries(values)) {
      result[key] = typeof value === 'boolean' ? String(value) : String(value ?? '');
    }
    return result;
  };

  return (
    <Card loading={isLoading} size="small">
      {!isSuper && <Alert type="info" showIcon title="只有超级管理员可以修改系统设置" className="mb-16" />}
      <Form form={form} layout="vertical" disabled={!isSuper} onFinish={values => save.mutate(normalize(values))} style={{ maxWidth: 560 }}>
        <Form.Item label="站点名称" name="siteName"><Input /></Form.Item>
        <Form.Item label="开放注册" name="registrationEnabled">
          <Select options={[{ value: 'true', label: '开启' }, { value: 'false', label: '关闭' }]} />
        </Form.Item>
        <Form.Item label="上传内容需要审核" name="uploadReviewEnabled" extra="开启后用户上传的漫画进入待审队列，App 端不可见">
          <Select options={[{ value: 'true', label: '开启' }, { value: 'false', label: '关闭' }]} />
        </Form.Item>
        <Form.Item label="单图大小上限 (MB)" name="maxUploadSizeMb"><InputNumber min={1} max={100} style={{ width: '100%' }} /></Form.Item>
        <Form.Item label="单次上传最大张数" name="maxFilesPerUpload"><InputNumber min={1} max={2000} style={{ width: '100%' }} /></Form.Item>
        <Form.Item label="公告" name="announcement"><Input.TextArea rows={3} /></Form.Item>
        <Button type="primary" htmlType="submit" disabled={!isSuper} loading={save.isPending}>保存设置</Button>
      </Form>
    </Card>
  );
}

function DataTransfer() {
  const canWrite = useAuth(state => state.canWrite());
  const queryClient = useQueryClient();

  const importMutation = useMutation({
    mutationFn: (payload: unknown) => http.post<{ created: number; failed: number; errors: string[] }>('/admin/import', payload),
    onSuccess: result => {
      message.success(`导入完成：成功 ${result.created} 条，失败 ${result.failed} 条`);
      queryClient.invalidateQueries({ queryKey: ['comics'] });
    },
    onError: error => message.error(error.message),
  });

  const exportData = async () => {
    try {
      // 先取一次性下载令牌，再由浏览器直接请求导出接口下载，避免前端拼大 Blob 占内存
      const { token } = await http.get<{ token: string }>('/admin/export/download-token');
      const basePath = API_BASE.startsWith('http') ? new URL(API_BASE).pathname : API_BASE;
      window.open(`${apiOrigin()}${basePath.replace(/\/+$/, '')}/admin/export?dt=${token}`);
      message.success('已开始下载');
    } catch (error) {
      message.error((error as Error).message);
    }
  };

  return (
    <Card size="small">
      <Typography.Title level={5}>导出</Typography.Title>
      <Typography.Paragraph type="secondary">导出全部漫画及章节为 JSON，可用于备份或迁移。</Typography.Paragraph>
      <Button icon={<DownloadOutlined />} onClick={exportData} className="mb-24">导出全部数据</Button>
      <Typography.Title level={5}>导入</Typography.Title>
      <Typography.Paragraph type="secondary">
        选择符合导出格式的 JSON 文件（{'{ comics: [...] }'}），导入的漫画默认处于草稿状态。
      </Typography.Paragraph>
      <Upload
        accept=".json,application/json"
        showUploadList={false}
        disabled={!canWrite || importMutation.isPending}
        beforeUpload={file => {
          file
            .text()
            .then(text => importMutation.mutate(JSON.parse(text)))
            .catch(error => message.error(`文件解析失败: ${(error as Error).message}`));
          return false;
        }}
      >
        <Button icon={<UploadOutlined />} disabled={!canWrite} loading={importMutation.isPending}>选择 JSON 文件</Button>
      </Upload>
    </Card>
  );
}

function Maintenance() {
  const isSuper = useAuth(state => state.isSuper());
  const [preview, setPreview] = useState<OrphanPreview | null>(null);
  const { data } = useQuery({
    queryKey: ['orphans'],
    queryFn: () => http.get<OrphanPreview>('/admin/maintenance/orphans'),
  });

  const cleanup = useMutation({
    mutationFn: () => http.post<OrphanPreview>('/admin/maintenance/cleanup?confirm=true'),
    onSuccess: result => {
      message.success(`已清理 ${result.removed} 项，释放 ${formatBytes(result.freedBytes)}`);
      setPreview(result);
    },
    onError: error => message.error(error.message),
  });

  const current = preview ?? data;
  const total = (current?.orphanDirs.length ?? 0) + (current?.expiredFiles.length ?? 0);

  return (
    <Card size="small">
      <Typography.Title level={5}>孤儿文件清理</Typography.Title>
      <Typography.Paragraph type="secondary">
        扫描 uploads/comics 下已无对应数据库记录的目录，以及 uploads/tmp 中超过 1 小时的临时文件。默认只预览，确认后才会删除。
      </Typography.Paragraph>
      <Descriptions
        bordered
        size="small"
        column={2}
        className="mb-16"
        items={[
          { key: 'dirs', label: '孤儿目录', children: current?.orphanDirs.length ?? 0 },
          { key: 'files', label: '过期临时文件', children: current?.expiredFiles.length ?? 0 },
        ]}
      />
      {(current?.orphanDirs.length ?? 0) > 0 && (
        <Typography.Paragraph type="secondary" ellipsis>
          目录：{current?.orphanDirs.slice(0, 10).join(', ')}{(current?.orphanDirs.length ?? 0) > 10 ? ' …' : ''}
        </Typography.Paragraph>
      )}
      <Button
        danger
        disabled={!isSuper || total === 0 || cleanup.isPending}
        onClick={() => cleanup.mutate()}
      >
        确认清理{total ? ` (${total})` : ''}
      </Button>
      {!isSuper && <Alert type="info" showIcon title="需要超级管理员权限" style={{ marginTop: 16 }} />}
    </Card>
  );
}

function AccountSecurity() {
  const [form] = Form.useForm();
  const change = useMutation({
    mutationFn: (values: { oldPassword: string; newPassword: string }) =>
      http.post('/admin/auth/change-password', values),
    onSuccess: () => { message.success('密码已修改'); form.resetFields(); },
    onError: error => message.error(error.message),
  });

  return (
    <Card size="small">
      <Typography.Title level={5}>修改密码</Typography.Title>
      <Form form={form} layout="vertical" onFinish={values => change.mutate(values)} style={{ maxWidth: 400 }}>
        <Form.Item label="原密码" name="oldPassword" rules={[{ required: true, message: '请输入原密码' }]}><Input.Password /></Form.Item>
        <Form.Item label="新密码" name="newPassword" rules={[{ required: true, min: 8, message: '至少 8 位' }]}><Input.Password /></Form.Item>
        <Button type="primary" htmlType="submit" loading={change.isPending}>确认修改</Button>
      </Form>
    </Card>
  );
}

export default function Settings() {
  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>系统设置</Typography.Title>
      <Tabs
        items={[
          { key: 'basic', label: '基本设置', children: <BasicSettings /> },
          { key: 'data', label: '导入导出', children: <DataTransfer /> },
          { key: 'maintenance', label: '存储维护', children: <Maintenance /> },
          { key: 'account', label: '账号安全', children: <AccountSecurity /> },
        ]}
      />
    </div>
  );
}
