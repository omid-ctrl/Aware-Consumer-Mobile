import { renderRouter } from 'expo-router/testing-library';

import PublicIndexRoute from '@/app/(public)/index';

test('X-006-R-001_root_route_remains_public_without_a_session', async () => {
  const view = await renderRouter({ index: PublicIndexRoute }, { initialUrl: '/' });

  expect(view.getByRole('header', { name: 'Aware Consumer' })).toBeOnTheScreen();
});
