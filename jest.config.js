// 로직 테스트 (npm test). React Native 없이 도는 순수 TS만 검사해요.
/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  transform: { '^.+\\.tsx?$': ['ts-jest', { isolatedModules: true, tsconfig: { rootDir: '.', module: 'commonjs', target: 'es2020', esModuleInterop: true, jsx: 'react-jsx' } }] },
  moduleNameMapper: { '^@react-native-async-storage/async-storage$': '<rootDir>/tests/__mocks__/asyncStorage.ts' },
};
