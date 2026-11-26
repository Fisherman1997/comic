import { useEffect, useState } from 'react';
import { Button, Card, Drawer, Input, Space, Table, Tag, Typography } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { http } from '../api/client';
import type { AuditLog, Paged } from '../api/types';
import { formatDate } from '../utils/format';
import { useDebouncedValue } from '../utils/useDebouncedValue';

export default function AuditLogs() {
  const [params, setParams] = useState<{ page: number; limit: number; keyword?: string; action?: string; from?: string; to?: string }>({ page: 1, limit: 20 });
  const [keyword, setKeyword] = useState('');
  const [actionInput, setActionInput] = useState('');
  const [fromInput, setFromInput] = useState('');
  const [toInput, setToInput] = useState('');
  const [detail, setDetail] = useState<AuditLog | null>(null);

  // 输入防抖：停止输入 300ms 后才更新查询条件，避免每次击键触发请求
  const action = useDebouncedValue(actionInput);
  const from = useDebouncedValue(fromInput);
  const to = useDebouncedValue(toInput);

  useEffect(() => {
    setParams(previous => {
      const next = {
        action: action || undefined,
        from: from || undefined,
        to: to ? `${to} 23:59:59` : undefined,
      };
      // 无实际变化（含首次挂载）不生成新 params，避免多余请求
      if (
        (previous.action ?? '') === (next.action ?? '') &&
        (previous.from ?? '') === (next.from ?? '') &&
        (previous.to ?? '') === (next.to ?? '')
      ) {
        return previous;
      }
      return { ...previous, page: 1, ...next };
    });
  }, [action, from, to]);

  const { data, isLoading } = useQuery({
    queryKey: ['audit-logs', params],
    queryFn: () => http.get<Paged<AuditLog>>('/admin/audit-logs', params as unknown as Record<string, unknown>),
  });

  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>操作审计</Typography.Title>
      <Card size="small" className="mb-16">
        <Space wrap>
          <Input.Search
            allowClear
            value={keyword}
            placeholder="搜索操作人 / 动作 / 资源 ID"
            onChange={event => setKeyword(event.target.value)}
            onSearch={value => setParams(previous => ({ ...previous, page: 1, keyword: value || undefined }))}
            style={{ width: 260 }}
          />
          <Input
            allowClear
            value={actionInput}
            placeholder="动作前缀，如 PATCH"
            style={{ width: 170 }}
            onChange={event => setActionInput(event.target.value)}
          />
          <Input type="date" style={{ width: 160 }} value={fromInput} onChange={event => setFromInput(event.target.value)} />
          <Input type="date" style={{ width: 160 }} value={toInput} onChange={event => setToInput(event.target.value)} />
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
          { title: '时间', dataIndex: 'createdAt', width: 180, render: formatDate },
          { title: '操作人', dataIndex: 'operatorName', width: 130 },
          {
            title: '动作',
            dataIndex: 'action',
            width: 260,
            render: (value: string) => <Tag color={value.startsWith('DELETE') ? 'red' : value.startsWith('POST') ? 'green' : 'blue'}>{value}</Tag>,
          },
          { title: '资源 ID', dataIndex: 'resourceId', width: 200, render: (value: string) => value || '-' },
          { title: 'IP', dataIndex: 'ip', width: 140, render: (value: string) => value || '-' },
          {
            title: '详情',
            width: 90,
            render: (_: unknown, row: AuditLog) => <Button size="small" type="link" onClick={() => setDetail(row)}>查看</Button>,
          },
        ]}
        scroll={{ x: 1000 }}
      />
      <Drawer open={!!detail} title="审计详情" size={520} onClose={() => setDetail(null)}>
        <Typography.Paragraph><strong>操作人：</strong>{detail?.operatorName}</Typography.Paragraph>
        <Typography.Paragraph><strong>时间：</strong>{formatDate(detail?.createdAt)}</Typography.Paragraph>
        <Typography.Paragraph><strong>动作：</strong>{detail?.action}</Typography.Paragraph>
        <Typography.Paragraph><strong>IP：</strong>{detail?.ip || '-'}</Typography.Paragraph>
        <Typography.Paragraph><strong>请求内容：</strong></Typography.Paragraph>
        <pre style={{ background: '#f5f6f8', padding: 12, borderRadius: 8, overflow: 'auto', fontSize: 12 }}>
          {(() => {
            try { return JSON.stringify(JSON.parse(detail?.after ?? 'null'), null, 2); }
            catch { return detail?.after || '-'; }
          })()}
        </pre>
      </Drawer>
    </div>
  );
}
