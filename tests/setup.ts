import { cleanup } from '@testing-library/react-native';

afterEach(async () => {
  await cleanup();
});
