import { Card, Col, Row, Statistic, Table, Typography, Spin } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { http } from '../api/client';
import type { StatisticsData } from '../api/types';
import { formatBytes, maxTrend } from '../utils/format';

function HorizontalBars({ data }: { data: Record<string, number> }) {
  const entries = Object.entries(data ?? {});
  const max = Math.max(1, ...entries.map(([, value]) => value));
  if (entries.length === 0) return <Typography.Text type="secondary">暂无数据</Typography.Text>;
  return (
    <div>
      {entries.map(([name, value]) => (
        <div className="hbar-row" key={name}>
          <span className="hbar-name" title={name}>{name}</span>
          <div className="hbar-track"><div className="hbar-fill" style={{ width: `${(value / max) * 100}%` }} /></div>
          <span className="hbar-value">{value}</span>
        </div>
      ))}
    </div>
  );
}

export default function Statistics() {
  const { data, isLoading } = useQuery({
    queryKey: ['statistics'],
    queryFn: () => http.get<StatisticsData>('/admin/statistics'),
  });

  if (isLoading) return <Spin />;

  const trend = data?.comicTrend ?? [];
  const max = maxTrend(trend);

  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>数据统计</Typography.Title>
      <Row gutter={[16, 16]} className="mb-16">
        <Col xs={12} md={6}><Card><Statistic title="漫画总数" value={data?.totalComics ?? 0} /></Card></Col>
        <Col xs={12} md={6}><Card><Statistic title="用户总数" value={data?.totalUsers ?? 0} /></Card></Col>
        <Col xs={12} md={6}><Card><Statistic title="累计浏览量" value={data?.totalViews ?? 0} /></Card></Col>
        <Col xs={12} md={6}><Card><Statistic title="存储占用" value={formatBytes(data?.storageBytes ?? 0)} /></Card></Col>
      </Row>
      <Row gutter={[16, 16]} className="mb-16">
        <Col xs={24} lg={8}><Card title="漫画状态分布"><HorizontalBars data={data?.statusBreakdown ?? {}} /></Card></Col>
        <Col xs={24} lg={8}><Card title="用户角色分布"><HorizontalBars data={data?.roleBreakdown ?? {}} /></Card></Col>
        <Col xs={24} lg={8}><Card title="标签使用量"><HorizontalBars data={data?.tagBreakdown ?? {}} /></Card></Col>
      </Row>
      <Card title="近 30 天新增漫画" className="mb-16">
        <div className="trend-bars" style={{ height: 120 }}>
          {trend.map(point => (
            <div className="trend-item" key={point.date} title={`${point.date}: ${point.count}`}>
              <div className="trend-bar" style={{ height: `${Math.max(2, (point.count / max) * 100)}%` }} />
            </div>
          ))}
        </div>
      </Card>
      <Card title="浏览量 Top 10">
        <Table
          rowKey="id"
          pagination={false}
          size="small"
          dataSource={data?.topComics ?? []}
          columns={[
            { title: '漫画', dataIndex: 'title' },
            { title: '浏览量', dataIndex: 'viewCount', width: 120 },
            { title: '状态', dataIndex: 'status', width: 120 },
          ]}
        />
      </Card>
    </div>
  );
}
