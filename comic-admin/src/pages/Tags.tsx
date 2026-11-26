import { useState } from 'react';
import { Button, Form, Input, Modal, Space, Table, Typography, message, InputNumber } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../api/client';
import type { TagItem } from '../api/types';
import { formatDate } from '../utils/format';
import { useAuth } from '../auth';

export default function Tags() {
  const queryClient = useQueryClient();
  const canWrite = useAuth(state => state.canWrite());
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TagItem | null>(null);
  const [form] = Form.useForm();

  const { data = [], isLoading } = useQuery({
    queryKey: ['tags'],
    queryFn: () => http.get<TagItem[]>('/admin/tags'),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['tags'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const save = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      editing ? http.patch(`/admin/tags/${editing.id}`, values) : http.post('/admin/tags', values),
    onSuccess: () => { message.success('已保存'); setOpen(false); invalidate(); },
    onError: error => message.error(error.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => http.delete(`/admin/tags/${id}`),
    onSuccess: invalidate,
    onError: error => message.error(error.message),
  });

  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>分类标签</Typography.Title>
      <Button
        type="primary"
        icon={<PlusOutlined />}
        className="mb-16"
        disabled={!canWrite}
        onClick={() => {
          setEditing(null);
          form.setFieldsValue({ name: '', color: '', description: '', sort: 0 });
          setOpen(true);
        }}
      >
        新建标签
      </Button>
      <Table
        rowKey="id"
        loading={isLoading}
        dataSource={data}
        pagination={false}
        columns={[
          { title: '标签名', dataIndex: 'name' },
          { title: '颜色', dataIndex: 'color', render: (value: string) => value || '-' },
          { title: '说明', dataIndex: 'description', render: (value: string) => value || '-' },
          { title: '排序', dataIndex: 'sort', width: 90 },
          { title: '使用量', dataIndex: 'usage', width: 100 },
          { title: '创建时间', dataIndex: 'createdAt', width: 180, render: formatDate },
          {
            title: '操作',
            width: 160,
            render: (_: unknown, row: TagItem) => (
              <Space size={2}>
                <Button
                  size="small"
                  type="link"
                  disabled={!canWrite}
                  icon={<EditOutlined />}
                  onClick={() => {
                    setEditing(row);
                    form.setFieldsValue({ name: row.name, color: row.color, description: row.description, sort: row.sort });
                    setOpen(true);
                  }}
                >
                  编辑
                </Button>
                <Button
                  size="small"
                  type="link"
                  danger
                  icon={<DeleteOutlined />}
                  disabled={!canWrite}
                  onClick={() => Modal.confirm({ title: `删除标签「${row.name}」？`, content: '会从所有漫画的标签中移除该名称', onOk: () => remove.mutate(row.id) })}
                >
                  删除
                </Button>
              </Space>
            ),
          },
        ]}
      />
      <Modal open={open} title={editing ? '编辑标签' : '新建标签'} onCancel={() => setOpen(false)} onOk={() => form.submit()} okButtonProps={{ loading: save.isPending, disabled: !canWrite }}>
        <Form form={form} layout="vertical" onFinish={values => save.mutate(values)}>
          <Form.Item label="标签名" name="name" rules={[{ required: true, message: '请输入标签名' }]}><Input /></Form.Item>
          <Form.Item label="颜色" name="color"><Input placeholder="如 #1677ff" /></Form.Item>
          <Form.Item label="说明" name="description"><Input /></Form.Item>
          <Form.Item label="排序" name="sort"><InputNumber style={{ width: '100%' }} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
