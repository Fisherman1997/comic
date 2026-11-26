/**
 * jest 手动 mock：react-native-fs 在导入时就会 new NativeEventEmitter(原生模块)，
 * 测试环境没有原生实现，统一用内存/路径桩替代。
 */
const mock = {
  DocumentDirectoryPath: '/mock/documents',
  CachesDirectoryPath: '/mock/caches',
  TemporaryDirectoryPath: '/mock/tmp',
  MainBundlePath: '/mock/bundle',
  exists: jest.fn(async () => false),
  mkdir: jest.fn(async () => undefined),
  unlink: jest.fn(async () => undefined),
  copyFile: jest.fn(async () => undefined),
  moveFile: jest.fn(async () => undefined),
  readFile: jest.fn(async () => ''),
  writeFile: jest.fn(async () => undefined),
  appendFile: jest.fn(async () => undefined),
  readDir: jest.fn(async () => []),
  readDirFiles: jest.fn(async () => []),
  stat: jest.fn(async () => ({ size: 0, isFile: () => true, isDirectory: () => false })),
  downloadFile: jest.fn(() => ({
    jobId: 1,
    promise: Promise.resolve({ statusCode: 200, jobId: 1 }),
  })),
  stopDownload: jest.fn(),
  touch: jest.fn(async () => undefined),
};

module.exports = mock;
