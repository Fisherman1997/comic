import { Card, Col, Row, Statistic, Spin, Alert, Typography } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { http } from '../api/client';
import type { DashboardData } from '../api/types';
import { formatBytes, maxTrend } from '../utils/format';

function TrendChart({ points, color = '#85b7eb' }: { points?: Array<{ date: string; count: number }>; color?: string }) {
  const max = maxTrend(points);
  return (
    <div className="trend-bars">
      {(points ?? []).map(point => (
        <div className="trend-item" key={point.date} title={`${point.date}: ${point.count}`}>
          <span style={{ fontSize: 11, color: '#8a8f99' }}>{point.count || ''}</span>
          <div className="trend-bar" style={{ height: `${Math.max(2, (point.count / max) * 100)}%`, background: color }} />
          <span className="trend-label">{point.date.slice(5)}</span>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => http.get<DashboardData>('/admin/dashboard'),
  });

  if (isLoading) return <Spin />;

  const counts = data?.counts;
  return (
    <div>
      <Typography.Title level={4} style={{ marginTop: 0 }}>数据概览</Typography.Title>
      {!!counts?.pendingReviews && (
        <Alert
          type="warning"
          showIcon
          title={`有 ${counts.pendingReviews} 部漫画待审核`}
          action={<a onClick={() => navigate('/reviews')}>去处理</a>}
          className="mb-16"
        />
      )}
      <Row gutter={[16, 16]} className="mb-16">
        <Col xs={12} md={8} lg={4}><Card><Statistic title="漫画总数" value={counts?.comics ?? 0} /></Card></Col>
        <Col xs={12} md={8} lg={4}><Card><Statistic title="章节总数" value={counts?.chapters ?? 0} /></Card></Col>
        <Col xs={12} md={8} lg={4}><Card><Statistic title="注册用户" value={counts?.users ?? 0} /></Card></Col>
        <Col xs={12} md={8} lg={4}><Card><Statistic title="待审核" value={counts?.pendingReviews ?? 0} styles={{ content: { color: '#ba7517' } }} /></Card></Col>
        <Col xs={12} md={8} lg={4}><Card><Statistic title="标签数" value={counts?.tags ?? 0} /></Card></Col>
        <Col xs={12} md={8} lg={4}><Card><Statistic title="存储占用" value={formatBytes(data?.storageBytes ?? 0)} /></Card></Col>
      </Row>
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card title="近 7 天新增漫画"><TrendChart points={data?.comicTrend} /></Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="近 7 天新增用户"><TrendChart points={data?.userTrend} color="#9fe1cb" /></Card>
        </Col>
      </Row>
    </div>
  );
}
