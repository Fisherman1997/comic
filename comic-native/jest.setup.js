/* eslint-env jest */
/**
 * 全局测试环境设置。
 * react-native-safe-area-context 的官方 mock 只有 default 导出，
 * 必须经 jest.mock 工厂返回其 default 对象，具名导入（SafeAreaProvider 等）才能解析。
 */
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);
