import axios, { AxiosInstance } from 'axios';
import { storage } from '@/utils/storage';
import { API_BASE_URL } from '@/config/env';
import { StorageKeys, ApiResponse, User, Comic, SearchParams } from '@/types';

class ApiService {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.setupInterceptors();
  }

  private setupInterceptors(): void {
    // 请求拦截器
    this.client.interceptors.request.use(
      async (config) => {
        const token = await storage.getItem<string>(StorageKeys.USER_TOKEN);
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // 响应拦截器
    this.client.interceptors.response.use(
      (response) => response,
      async (error) => {
        if (error.response?.status === 401) {
          // Token 过期，清除用户数据
          await storage.removeItem(StorageKeys.USER_TOKEN);
          await storage.removeItem(StorageKeys.USER_DATA);
        }
        return Promise.reject(error);
      }
    );
  }

  // 设置认证 Token
  async setToken(token: string): Promise<void> {
    await storage.setItem(StorageKeys.USER_TOKEN, token);
  }

  // 用户登录
  async login(username: string, password: string): Promise<ApiResponse<User>> {
    const response = await this.client.post('/auth/login', { username, password });
    return response.data;
  }

  // 用户注册
  async register(username: string, email: string, password: string): Promise<ApiResponse<User>> {
    const response = await this.client.post('/auth/register', { username, email, password });
    return response.data;
  }

  // 获取用户信息
  async getUserProfile(): Promise<ApiResponse<User>> {
    const response = await this.client.get('/auth/profile');
    return response.data;
  }

  // 校验本地 token 是否有效（自动登录用，GET /auth/verify）
  async verifyToken(): Promise<ApiResponse> {
    const response = await this.client.get('/auth/verify');
    return response.data;
  }

  // 搜索漫画（云端）
  async searchComics(params: SearchParams): Promise<ApiResponse<Comic[]>> {
    const response = await this.client.get('/comics/search', {
      params: {
        keyword: params.keyword,
        page: params.page || 1,
        limit: params.limit || 20,
      }
    });
    return response.data;
  }

  // 获取漫画详情
  async getComicDetail(id: string): Promise<ApiResponse<Comic>> {
    const response = await this.client.get(`/comics/${id}`);
    return response.data;
  }

  // 获取章节内容
  async getChapter(comicId: string, chapterId: string): Promise<ApiResponse<any>> {
    const response = await this.client.get(`/comics/${comicId}/chapters/${chapterId}`);
    return response.data;
  }

  // 上传漫画（管理员功能）
  async uploadComic(comicData: Partial<Comic>): Promise<ApiResponse<Comic>> {
    const response = await this.client.post('/comics', comicData);
    return response.data;
  }

  // 上传本地漫画到云端（multipart，含图片文件，支持进度回调）
  async uploadComicWithFiles(
    comic: Comic,
    onProgress?: (percent: number) => void,
  ): Promise<ApiResponse<Comic>> {
    const token = await storage.getItem<string>(StorageKeys.USER_TOKEN);

    // 组装章节数据：文件统一命名为 ch{章节序号}_p{页码序号}.ext
    const formData = new FormData();
    formData.append('title', comic.title);
    if (comic.author) {
      formData.append('author', comic.author);
    }
    if (comic.description) {
      formData.append('description', comic.description);
    }

    const chaptersPayload: Array<{ title: string; files: string[] }> = [];

    comic.chapters.forEach((chapter, ci) => {
      const fileNames: string[] = [];
      chapter.pages.forEach((pageUri, pi) => {
        const extMatch = pageUri.match(/\.(\w+)(\?.*)?$/);
        const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
        const normalExt = ext === 'jpeg' ? 'jpg' : ext;
        const name = `ch${String(ci).padStart(2, '0')}_p${String(pi).padStart(3, '0')}.${normalExt}`;
        fileNames.push(name);

        // 本地路径规范化为 file:// URI
        let uri = pageUri;
        if (!uri.startsWith('file://') && !uri.startsWith('http')) {
          uri = `file://${uri}`;
        }
        formData.append('files', {
          uri,
          name,
          type: `image/${normalExt === 'jpg' ? 'jpeg' : normalExt}`,
        } as any);
      });
      chaptersPayload.push({ title: chapter.title || `第${ci + 1}话`, files: fileNames });
    });

    formData.append('chapters', JSON.stringify(chaptersPayload));

    // 使用 XMLHttpRequest 以支持上传进度
    return new Promise<ApiResponse<Comic>>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE_URL}/comics/upload`);
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };

      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(data);
          } else if (xhr.status === 401) {
            // Token 失效，清除用户数据
            storage.removeItem(StorageKeys.USER_TOKEN);
            storage.removeItem(StorageKeys.USER_DATA);
            reject(new Error('登录已过期，请重新登录'));
          } else {
            reject(new Error(data.error || data.message || `上传失败 (${xhr.status})`));
          }
        } catch {
          reject(new Error(`上传失败 (${xhr.status})`));
        }
      };

      xhr.onerror = () => reject(new Error('网络错误，上传失败'));
      xhr.ontimeout = () => reject(new Error('上传超时'));

      xhr.send(formData);
    });
  }

  // 删除漫画（管理员功能）
  async deleteComic(id: string): Promise<ApiResponse> {
    const response = await this.client.delete(`/comics/${id}`);
    return response.data;
  }

  // 导出用户数据
  async exportUserData(): Promise<ApiResponse<any>> {
    const response = await this.client.get('/user/export');
    return response.data;
  }

  // 导入用户数据
  async importUserData(data: any): Promise<ApiResponse> {
    const response = await this.client.post('/user/import', data);
    return response.data;
  }

  // 阅读量打点（公开端点，fire-and-forget，失败由调用方静默处理）
  async incrementView(comicId: string): Promise<ApiResponse> {
    const response = await this.client.post(`/comics/${comicId}/view`);
    return response.data;
  }
}

// 单例模式导出
export const api = new ApiService();