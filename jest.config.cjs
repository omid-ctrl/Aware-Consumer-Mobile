const common = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/tests/setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
};

module.exports = {
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/app/**',
    '!src/**/*.d.ts',
    '!src/design-system/tokens.ts',
  ],
  coverageDirectory: '<rootDir>/coverage',
  coverageReporters: ['json-summary', 'text', 'lcov'],
  projects: [
    {
      ...common,
      displayName: 'unit',
      testMatch: [
        '<rootDir>/tests/unit/**/*.test.{ts,tsx}',
        '<rootDir>/tests/security/**/*.test.{ts,tsx}',
      ],
    },
    {
      ...common,
      displayName: 'component',
      testMatch: ['<rootDir>/tests/component/**/*.test.{ts,tsx}'],
    },
    {
      ...common,
      displayName: 'router',
      testMatch: ['<rootDir>/tests/router/**/*.test.{ts,tsx}'],
    },
    {
      ...common,
      displayName: 'contract',
      testMatch: ['<rootDir>/tests/contracts-native/**/*.test.{ts,tsx}'],
    },
  ],
};
