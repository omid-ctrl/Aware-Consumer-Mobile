import { render } from '@testing-library/react-native';

import { FoundationScreen } from '@/components/foundation-screen';

describe('FoundationScreen', () => {
  test('X-002-C-001_foundation_screen_is_truthful_about_unavailable_routes', async () => {
    const view = await render(<FoundationScreen />);

    expect(view.getByRole('header', { name: 'Aware Consumer' })).toBeOnTheScreen();
    expect(view.getByText(/No fixture is presented as live civic data/i)).toBeOnTheScreen();
  });

  test('X-002-C-002_foundation_capability_group_is_accessibly_named', async () => {
    const view = await render(<FoundationScreen />);

    expect(view.getByLabelText('Foundation capabilities')).toBeOnTheScreen();
  });
});
