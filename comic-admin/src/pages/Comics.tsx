import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Card,
  Drawer,
  Form,
  Image,
  Input,
  Modal,
  Segmented,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  Upload,
  message,
  Spin,
} from 'antd';
import type { UploadFile } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  DeleteOutlined,
  EditOutlined,
  InboxOutlined,
  PlusOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http, mediaUrl } from '../api/client';
import type { Chapter, Comic, Paged, TagItem } from '../api/types';
import { formatDate } from '../utils/format';
import { useAuth } from '../auth';

const STATUS_OPTIONS = [
  { value: 'draft', label: '草稿', color: 'default' },
  { value: 'published', label: '已上架', color: 'green' },
  { value: 'offline', label: '已下架', color: 'red' },
];
const REVIEW_OPTIONS = [
  { value: 'pending', label: '待审核', color: 'orange' },
  { value: 'approved', label: '已通过', color: 'green' },
  { value: 'rejected', label: '已拒绝', color: 'red' },
];

interface ListParams {
  page: number;
  limit: number;
  keyword?: string;
  status?: string;
  reviewStatus?: string;
  featured?: string;
}

type ChapterCreateMode = 'url' | 'upload';

function ChapterManager({ comicId, canWrite }: { comicId: string; canWrite: boolean }) {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Chapter | null>(null);
  const [createMode, setCreateMode] = useState<ChapterCreateMode>('url');
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [form] = Form.useForm();

  const { data: chapters = [], isLoading } = useQuery({
    queryKey: ['chapters', comicId],
    queryFn: () => http.get<Chapter[]>(`/admin/comics/${comicId}/chapters`),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['chapters', comicId] });
    queryClient.invalidateQueries({ queryKey: ['comics'] });
  };

  const save = useMutation({
    // order 来自 number 输入框，antd 实际给的是字符串，原样交给后端解析
    mutationFn: (values: { title: string; pages?: string; order?: string | number }) => {
      const payload = {
        title: values.title,
        pages: values.pages ? values.pages.split('\n').map(line => line.trim()).filter(Boolean) : [],
        order: values.order,
      };
      return editing
        ? http.patch(`/admin/comics/chapters/${editing.id}`, payload)
        : http.post(`/admin/comics/${comicId}/chapters`, payload);
    },
    onSuccess: () => {
      message.success('章节已保存');
      setModalOpen(false);
      setEditing(null);
      form.resetFields();
      invalidate();
    },
    onError: error => message.error(error.message),
  });

  // 图片上传创建章节：FormData 交给 axios 自动设置 multipart Content-Type；大文件单独放宽超时
  const upload = useMutation({
    mutationFn: (formData: FormData) =>
      http.post<Chapter>(`/admin/comics/${comicId}/chapters/upload`, formData, { timeout: 300000 }),
    onSuccess: () => {
      message.success('章节已创建');
      setModalOpen(false);
      setEditing(null);
      form.resetFields();
      setFileList([]);
      invalidate();
    },
    onError: error => message.error(error.message),
  });

  const submitChapter = (values: { title: string; pages?: string; order?: string | number }) => {
    if (!editing && createMode === 'upload') {
      const files = fileList.map(item => item.originFileObj as File).filter(Boolean);
      if (files.length === 0) {
        message.warning('请选择要上传的章节图片');
        return;
      }
      const formData = new FormData();
      files.forEach(file => formData.append('files', file));
      formData.append('title', values.title);
      const order = String(values.order ?? '').trim();
      // order 留空由后端默认排在末尾
      if (order) formData.append('order', order);
      upload.mutate(formData);
      return;
    }
    save.mutate(values);
  };

  const remove = useMutation({
    mutationFn: (id: string) => http.delete(`/admin/comics/chapters/${id}`),
    onSuccess: invalidate,
    onError: error => message.error(error.message),
  });

  const reorder = useMutation({
    mutationFn: (ids: string[]) => http.post(`/admin/comics/${comicId}/chapters/reorder`, { ids }),
    onSuccess: invalidate,
    onError: error => message.error(error.message),
  });

  const move = (index: number, delta: number) => {
    const ids = chapters.map(chapter => chapter.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorder.mutate(ids);
  };

  if (isLoading) return <Spin />;

  return (
    <div>
      <Button
        type="dashed"
        icon={<PlusOutlined />}
        disabled={!canWrite}
        className="mb-16"
        onClick={() => {
          setEditing(null);
          setCreateMode('url');
          setFileList([]);
          form.resetFields();
          setModalOpen(true);
        }}
      >
        新增章节
      </Button>
      <Table
        rowKey="id"
        size="small"
        pagination={false}
        dataSource={chapters}
        columns={[
          { title: '顺序', dataIndex: 'order', width: 70 },
          { title: '章节名', dataIndex: 'title' },
          { title: '页数', width: 80, render: (_: unknown, row: Chapter) => row.pages?.length ?? 0 },
          {
            title: '操作',
            width: 210,
            render: (_: unknown, row: Chapter, index: number) => (
              <Space size={4}>
                <Button size="small" type="link" disabled={!canWrite} onClick={() => move(index, -1)}>上移</Button>
                <Button size="small" type="link" disabled={!canWrite} onClick={() => move(index, 1)}>下移</Button>
                <Button
                  size="small"
                  type="link"
                  disabled={!canWrite}
                  onClick={() => {
                    setEditing(row);
                    form.setFieldsValue({ title: row.title, pages: (row.pages ?? []).join('\n'), order: row.order });
                    setModalOpen(true);
                  }}
                >
                  编辑
                </Button>
                <Button
                  size="small"
                  type="link"
                  danger
                  disabled={!canWrite}
                  onClick={() => Modal.confirm({ title: '删除该章节？', onOk: () => remove.mutate(row.id) })}
                >
                  删除
                </Button>
              </Space>
            ),
          },
        ]}
      />
      <Modal
        open={modalOpen}
        title={editing ? '编辑章节' : '新增章节'}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        okButtonProps={{ loading: save.isPending || upload.isPending }}
      >
        <Form form={form} layout="vertical" onFinish={submitChapter}>
          <Form.Item label="章节标题" name="title" rules={[{ required: true, message: '请输入章节标题' }]}>
            <Input />
          </Form.Item>
          <Form.Item label="顺序" name="order">
            <Input type="number" placeholder="留空自动排在末尾" />
          </Form.Item>
          {!editing && (
            <Form.Item label="创建方式">
              <Segmented
                block
                value={createMode}
                options={[
                  { value: 'url', label: '图片地址' },
                  { value: 'upload', label: '上传图片' },
                ]}
                onChange={value => setCreateMode(value as ChapterCreateMode)}
              />
            </Form.Item>
          )}
          {editing || createMode === 'url' ? (
            <Form.Item label="图片地址" name="pages" extra="每行一个图片地址；留空表示空章节">
              <Input.TextArea rows={4} />
            </Form.Item>
          ) : (
            <Form.Item label="章节图片" required extra="支持多选与拖拽，提交章节时一并上传">
              <Upload.Dragger
                multiple
                accept="image/*"
                fileList={fileList}
                beforeUpload={() => false}
                onChange={({ fileList: next }) => setFileList(next)}
              >
                <p className="ant-upload-drag-icon">
                  <InboxOutlined />
                </p>
                <p className="ant-upload-text">点击或拖拽图片到此处</p>
                <p className="ant-upload-hint">按选择顺序作为页面顺序，可在列表中移除单个文件</p>
              </Upload.Dragger>
            </Form.Item>
          )}
        </Form>
      </Modal>
    </div>
  );
}

export default function Comics({ reviewOnly = false }: { reviewOnly?: boolean }) {
  const queryClient = useQueryClient();
  const canWrite = useAuth(state => state.canWrite());
  const [params, setParams] = useState<ListParams>({
    page: 1,
    limit: 20,
    reviewStatus: reviewOnly ? 'pending' : undefined,
  });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Comic | null>(null);
  const [form] = Form.useForm();
  const [keywordInput, setKeywordInput] = useState('');

  // 翻页 / 搜索 / 筛选 / 重置后清空选中，避免误删当前页不可见的跨页数据
  useEffect(() => {
    setSelectedIds([]);
  }, [params]);

  const { data, isLoading } = useQuery({
    queryKey: ['comics', params],
    queryFn: () => http.get<Paged<Comic>>('/admin/comics', params as unknown as Record<string, unknown>),
  });
  const { data: tags = [] } = useQuery({
    queryKey: ['tags'],
    queryFn: () => http.get<TagItem[]>('/admin/tags'),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['comics'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const save = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      editing
        ? http.patch(`/admin/comics/${editing.id}`, values)
        : http.post('/admin/comics', values),
    onSuccess: () => {
      message.success('已保存');
      setDrawerOpen(false);
      setEditing(null);
      invalidate();
    },
    onError: error => message.error(error.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => http.delete(`/admin/comics/${id}`),
    onSuccess: invalidate,
    onError: error => message.error(error.message),
  });

  const batchRemove = useMutation({
    mutationFn: (ids: string[]) =>
      http.post<{ deleted: number; failed: string[] }>('/admin/comics/batch-delete', { ids }),
    onSuccess: result => {
      const failed = result.failed ?? [];
      if (failed.length > 0) {
        const preview = failed.slice(0, 3).join('、');
        message.warning(`已删除 ${result.deleted} 部，${failed.length} 部失败：${preview}${failed.length > 3 ? '…' : ''}`);
      } else {
        message.success(`已删除 ${result.deleted} 部漫画`);
      }
      // 失败项保留勾选，方便直接重试
      setSelectedIds(failed);
      invalidate();
    },
    onError: error => message.error(error.message),
  });

  const review = useMutation({
    mutationFn: ({ id, approved, reason }: { id: string; approved: boolean; reason?: string }) =>
      http.post(`/admin/comics/${id}/review`, { approved, reason }),
    onSuccess: invalidate,
    onError: error => message.error(error.message),
  });

  const openEditor = useCallback(
    (comic?: Comic) => {
      setEditing(comic ?? null);
      // Drawer 常驻不销毁，新建时必须显式清空所有字段，否则会残留上一次编辑的标题/作者/简介
      form.setFieldsValue(
        comic
          ? {
              title: comic.title,
              author: comic.author,
              description: comic.description,
              tags: comic.tags ?? [],
              status: comic.status,
              reviewStatus: comic.reviewStatus,
              isFeatured: comic.isFeatured,
            }
          : {
              title: '',
              author: '',
              description: '',
              tags: [],
              status: 'draft',
              reviewStatus: 'approved',
              isFeatured: false,
            },
      );
      setDrawerOpen(true);
    },
    [form],
  );

  const columns = useMemo<ColumnsType<Comic>>(
    () => [
      {
        title: '封面',
        dataIndex: 'cover',
        width: 70,
        render: (value: string) =>
          value ? <Image src={mediaUrl(value)} width={44} height={58} style={{ objectFit: 'cover' }} /> : '-',
      },
      { title: '标题', dataIndex: 'title', ellipsis: true },
      { title: '作者', dataIndex: 'author', width: 120, render: (value: string) => value || '-' },
      {
        title: '状态',
        dataIndex: 'status',
        width: 100,
        render: (value: string) => {
          const option = STATUS_OPTIONS.find(item => item.value === value);
          return <Tag color={option?.color}>{option?.label ?? value}</Tag>;
        },
      },
      {
        title: '审核',
        dataIndex: 'reviewStatus',
        width: 100,
        render: (value: string) => {
          const option = REVIEW_OPTIONS.find(item => item.value === value);
          return <Tag color={option?.color}>{option?.label ?? value}</Tag>;
        },
      },
      { title: '章节', dataIndex: 'chapterCount', width: 80, render: (value?: number) => value ?? 0 },
      { title: '浏览', dataIndex: 'viewCount', width: 80 },
      { title: '创建时间', dataIndex: 'createdAt', width: 160, render: formatDate },
      {
        title: '操作',
        width: 260,
        fixed: 'right',
        render: (_: unknown, row: Comic) => (
          <Space size={2} wrap>
            <Button size="small" type="link" icon={<EditOutlined />} onClick={() => openEditor(row)}>编辑</Button>
            {row.reviewStatus === 'pending' && (
              <>
                <Button size="small" type="link" disabled={!canWrite} onClick={() => review.mutate({ id: row.id, approved: true })}>通过</Button>
                <Button
                  size="small"
                  type="link"
                  disabled={!canWrite}
                  onClick={() => {
                    let reason = '';
                    Modal.confirm({
                      title: '拒绝原因',
                      content: <Input.TextArea rows={3} placeholder="填写拒绝原因" onChange={event => { reason = event.target.value; }} />,
                      onOk: () => review.mutate({ id: row.id, approved: false, reason }),
                    });
                  }}
                >
                  拒绝
                </Button>
              </>
            )}
            <Button
              size="small"
              type="link"
              danger
              icon={<DeleteOutlined />}
              disabled={!canWrite}
              onClick={() => Modal.confirm({ title: `删除「${row.title}」？`, content: '会同时删除章节与本地图片文件', onOk: () => remove.mutate(row.id) })}
            >
              删除
            </Button>
          </Space>
        ),
      },
    ],
    // review / remove（mutation 结果）每次渲染都是新引用，columns 本就随渲染重建，补齐依赖无额外开销
    [canWrite, openEditor, review, remove],
  );

  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>
        {reviewOnly ? '内容审核' : '漫画管理'}
      </Typography.Title>
      <Card className="mb-16" size="small">
        <Space wrap>
          <Input.Search
            allowClear
            value={keywordInput}
            placeholder="搜索标题 / 作者"
            onChange={event => setKeywordInput(event.target.value)}
            onSearch={value => setParams(previous => ({ ...previous, page: 1, keyword: value || undefined }))}
            style={{ width: 240 }}
          />
          {!reviewOnly && (
            <Select
              allowClear
              placeholder="上架状态"
              style={{ width: 130 }}
              options={STATUS_OPTIONS}
              value={params.status}
              onChange={value => setParams(previous => ({ ...previous, page: 1, status: value }))}
            />
          )}
          <Select
            allowClear={!reviewOnly}
            placeholder="审核状态"
            style={{ width: 130 }}
            options={REVIEW_OPTIONS}
            value={params.reviewStatus}
            onChange={value => setParams(previous => ({ ...previous, page: 1, reviewStatus: value }))}
          />
          <Button onClick={() => { setParams({ page: 1, limit: 20, reviewStatus: reviewOnly ? 'pending' : undefined }); setKeywordInput(''); }}>
            重置
          </Button>
        </Space>
      </Card>
      <Space className="mb-16">
        <Button type="primary" icon={<PlusOutlined />} disabled={!canWrite} onClick={() => openEditor()}>新建漫画</Button>
        <Button
          danger
          disabled={!canWrite || selectedIds.length === 0}
          onClick={() => Modal.confirm({
            title: `批量删除 ${selectedIds.length} 部漫画？`,
            onOk: () => batchRemove.mutate(selectedIds),
          })}
        >
          批量删除{selectedIds.length ? ` (${selectedIds.length})` : ''}
        </Button>
      </Space>
      <Table
        rowKey="id"
        loading={isLoading}
        columns={columns}
        dataSource={data?.data ?? []}
        scroll={{ x: 1200 }}
        rowSelection={{ selectedRowKeys: selectedIds, onChange: keys => setSelectedIds(keys.map(String)) }}
        pagination={{
          current: params.page,
          pageSize: params.limit,
          total: data?.total ?? 0,
          showSizeChanger: true,
          onChange: (page, limit) => setParams(previous => ({ ...previous, page, limit })),
        }}
      />
      <Drawer
        open={drawerOpen}
        size={640}
        title={editing ? `编辑：${editing.title}` : '新建漫画'}
        onClose={() => setDrawerOpen(false)}
        extra={
          <Button type="primary" disabled={!canWrite} loading={save.isPending} onClick={() => form.submit()}>
            保存
          </Button>
        }
      >
        <Tabs
          items={[
            {
              key: 'basic',
              label: '基本信息',
              children: (
                <Form form={form} layout="vertical" onFinish={values => save.mutate(values)}>
                  <Form.Item label="标题" name="title" rules={[{ required: true, message: '请输入标题' }]}>
                    <Input />
                  </Form.Item>
                  <Form.Item label="作者" name="author"><Input /></Form.Item>
                  <Form.Item label="简介" name="description"><Input.TextArea rows={3} /></Form.Item>
                  <Form.Item label="标签" name="tags">
                    <Select mode="multiple" options={tags.map(tag => ({ value: tag.name, label: tag.name }))} placeholder="选择标签" />
                  </Form.Item>
                  <Form.Item label="上架状态" name="status">
                    <Select options={STATUS_OPTIONS} />
                  </Form.Item>
                  <Form.Item label="审核状态" name="reviewStatus">
                    <Select options={REVIEW_OPTIONS} />
                  </Form.Item>
                  <Form.Item label="推荐" name="isFeatured">
                    <Select options={[{ value: true, label: '是' }, { value: false, label: '否' }]} />
                  </Form.Item>
                  {editing && (
                    <Form.Item label="封面">
                      <Space orientation="vertical">
                        {editing.cover && <Image src={mediaUrl(editing.cover)} width={90} />}
                        <Upload
                          showUploadList={false}
                          accept="image/*"
                          disabled={!canWrite}
                          customRequest={async ({ file }) => {
                            const formData = new FormData();
                            formData.append('file', file as Blob);
                            try {
                              await http.post(`/admin/comics/${editing.id}/cover`, formData);
                              message.success('封面已更新');
                              invalidate();
                            } catch (error) {
                              message.error((error as Error).message);
                            }
                          }}
                        >
                          <Button icon={<UploadOutlined />}>上传封面</Button>
                        </Upload>
                      </Space>
                    </Form.Item>
                  )}
                </Form>
              ),
            },
            {
              key: 'chapters',
              label: '章节管理',
              disabled: !editing,
              children: editing ? <ChapterManager comicId={editing.id} canWrite={canWrite} /> : <Typography.Text type="secondary">请先保存漫画</Typography.Text>,
            },
          ]}
        />
      </Drawer>
    </div>
  );
}
