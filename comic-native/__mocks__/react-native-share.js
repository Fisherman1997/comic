/**
 * jest 手动 mock：react-native-share 依赖原生模块，测试环境用桩。
 */
const mock = {
  open: jest.fn(async () => ({ action: 'dismissedAction' })),
  shareSingle: jest.fn(async () => ({ action: 'sharedAction' })),
};

module.exports = mock;
