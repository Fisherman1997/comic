export interface AdminUser {
  id: string;
  username: string;
  email: string;
  role: string;
  status: string;
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Paged<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export interface Chapter {
  id: string;
  title: string;
  order: number;
  pages: string[];
  comicId: string;
  createdAt: string;
  updatedAt: string;
}

export interface Comic {
  id: string;
  title: string;
  cover?: string | null;
  author?: string | null;
  description?: string | null;
  status: string;
  reviewStatus: string;
  tags: string[] | null;
  viewCount: number;
  isFeatured: boolean;
  rejectReason?: string | null;
  userId: string;
  user?: { id: string; username: string } | null;
  chapters?: Chapter[];
  chapterCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface TagItem {
  id: string;
  name: string;
  color?: string | null;
  description?: string | null;
  sort: number;
  usage: number;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  operatorId: string;
  operatorName: string;
  action: string;
  resourceId?: string | null;
  before?: string | null;
  after?: string | null;
  ip?: string | null;
  createdAt: string;
}

export interface TrendPoint {
  date: string;
  count: number;
}

export interface DashboardData {
  counts: {
    users: number;
    comics: number;
    chapters: number;
    pendingReviews: number;
    tags: number;
  };
  storageBytes: number;
  comicTrend: TrendPoint[];
  userTrend: TrendPoint[];
}

export interface StatisticsData {
  totalComics: number;
  totalUsers: number;
  totalViews: number;
  storageBytes: number;
  statusBreakdown: Record<string, number>;
  roleBreakdown: Record<string, number>;
  tagBreakdown: Record<string, number>;
  topComics: Array<{ id: string; title: string; viewCount: number; status: string }>;
  comicTrend: TrendPoint[];
}

export interface OrphanPreview {
  dryRun: boolean;
  orphanDirs: string[];
  expiredFiles: string[];
  freedBytes: number;
  removed: number;
}

export type Settings = Record<string, string>;
