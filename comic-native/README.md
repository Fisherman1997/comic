# Comic Viewer 移动端 (comic-native)

基于 **React Native 0.83 + React 19 + TypeScript** 的跨平台漫画阅读器。

## 功能

- 登录 / 注册(自动登录:已保存的 token 启动时校验后直接进入主页)
- 云端漫画:搜索、最新列表、分页、下载(带进度与并发下载)
- 本地漫画:图片/JSON 导入、导出分享、编辑、上传云端、删除
- 阅读器:横向翻页(FlatList 虚拟化)、章节切换、阅读进度持久化
- 我的:用户信息、云端数据导入导出、退出登录

## 快速开始

```bash
pnpm install
pnpm start      # Metro
pnpm android    # 或 pnpm ios
```

## 配置后端地址

编辑 [src/config/env.ts](src/config/env.ts):

```ts
export const API_BASE_URL = 'http://localhost:3000/api';
// Android 模拟器访问本机: http://10.0.2.2:3000/api
// 真机: 改为电脑局域网 IP, 如 http://192.168.1.100:3000/api
```

## 质量检查

```bash
pnpm type-check   # tsc --noEmit
pnpm lint         # ESLint
pnpm test         # Jest
```

## 目录结构

```
src/
  config/      # API 地址等环境配置
  screens/     # Login / Cloud / Local / ComicDetail / Reader / Profile
  services/    # api(axios 单例)、local(本地文件)、progress(阅读进度)
  utils/       # storage(AsyncStorage 封装)、file(导入导出)
  navigation/  # React Navigation 配置
  types/       # 实体类型与导航参数
```

## 数据存储

- 元数据与阅读进度:AsyncStorage(`@comic_viewer:` 前缀)
- 漫画图片:`{DocumentDirectory}/comics/{comicId}/{chapterId}/`
- 登录态:`USER_TOKEN` / `USER_DATA`,401 时自动清除
