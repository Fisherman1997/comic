/**
 * jest 手动 mock：react-native-document-picker 依赖原生模块，测试环境用桩。
 */
const mock = {
  types: {
    images: 'public.image',
    plainText: 'public.plain-text',
    allFiles: 'public.item',
    json: 'public.json',
  },
  isCancel: () => false,
  pick: jest.fn(async () => []),
  pickSingle: jest.fn(async () => ({})),
  pickSingleWithTypes: jest.fn(async () => ({})),
  releaseSecureAccess: jest.fn(async () => undefined),
};

module.exports = mock;
