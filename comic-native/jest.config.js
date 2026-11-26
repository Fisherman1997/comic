// ESM 的 RN/导航库必须交给 babel-jest；兼容 yarn 扁平布局与 pnpm .pnpm 虚拟存储
const allow = [
  '(jest-)?react-native',
  '@react-native(-community)?',
  '@react-navigation',
  'react-native-screens',
  'react-native-safe-area-context',
  'react-native-vector-icons',
  'react-native-fs',
  'react-native-document-picker',
  'react-native-share',
  '@react-native-async-storage',
].join('|');

module.exports = {
  preset: 'react-native',
  transformIgnorePatterns: [
    // 扁平 node_modules：白名单以外忽略
    `node_modules/(?!\\.pnpm/)(?!(${allow}))`,
    // pnpm: .../node_modules/.pnpm/<pkg>@ver/node_modules/<pkg>/...
    // 在 .pnpm 段之后、再次进入 node_modules 之前按包名判断
    `\\.pnpm/[^/]+/node_modules/(?!(${allow}))`,
    // 某些解析路径直接落在 .pnpm/<pkg>@... 上（无第二层 node_modules 前缀时）
    `\\.pnpm/(?!(${allow})[@+])`,
  ],
  moduleNameMapper: {
    // AsyncStorage 在 jest 环境没有原生模块，使用官方 mock
    '^@react-native-async-storage/async-storage$':
      '@react-native-async-storage/async-storage/jest/async-storage-mock',
    // 与 babel.config.js 的 module-resolver 别名保持一致
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
};
