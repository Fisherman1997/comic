// 用户类型
export interface User {
  id: string;
  username: string;
  email?: string;
  token?: string;
}

// 漫画章节类型
export interface Chapter {
  id: string;
  title: string;
  order: number;
  pages: string[]; // 图片URL或本地路径
  createdAt?: string;
}

// 漫画类型
export interface Comic {
  id: string;
  title: string;
  cover?: string;
  author?: string;
  description?: string;
  chapters: Chapter[];
  isLocal?: boolean; // 是否为本地漫画
  isCloud?: boolean; // 是否为云端漫画（阅读打点等场景使用）
  cloudId?: string; // 上传云端后的云端漫画 id（用于避免重复上传）
  createdAt?: string;
  updatedAt?: string;
}

// 阅读进度
export interface ReadingProgress {
  comicId: string;
  chapterId: string;
  chapterIndex: number;
  page: number;
  updatedAt: string;
}

// 搜索参数类型
export interface SearchParams {
  keyword: string;
  page?: number;
  limit?: number;
}

// 导入导出类型
export interface ImportExportData {
  comics: Comic[];
  version: string;
  exportDate: string;
}

// 登录表单类型
export interface LoginForm {
  username: string;
  password: string;
}

// 注册表单类型
export interface RegisterForm extends LoginForm {
  email: string;
  confirmPassword: string;
}

// API 响应类型
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

// 本地存储键名
export enum StorageKeys {
  USER_TOKEN = '@comic_viewer:user_token',
  USER_DATA = '@comic_viewer:user_data',
  LOCAL_COMICS = '@comic_viewer:local_comics',
  LAST_SYNC = '@comic_viewer:last_sync',
  READING_PROGRESS = '@comic_viewer:reading_progress',
}

// 导航参数类型
export type RootStackParamList = {
  Login: undefined;
  Main: undefined;
  ComicDetail: { comic: Comic; isCloud: boolean };
  Reader: { comic: Comic; chapter: Chapter; chapterIndex?: number };
  Cloud: undefined;
  Local: undefined;
  Profile: undefined;
};

export type BottomTabParamList = {
  Cloud: undefined;
  Local: undefined;
  Profile: undefined;
};