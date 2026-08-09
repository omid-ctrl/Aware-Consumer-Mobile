import {
  EnvironmentConfigurationError,
  resolveAppIdentity,
  resolvePublicRuntimeConfig,
} from '@/config/environment';

describe('environment configuration', () => {
  test('X-025-U-014_development_identity_is_explicitly_provisional', () => {
    expect(resolveAppIdentity({ AWARE_APP_VARIANT: 'development' })).toEqual(
      expect.objectContaining({
        variant: 'development',
        provisional: true,
        scheme: 'awareconsumerdev',
      })
    );
  });

  test('X-025-U-015_production_identity_requires_operator_configuration', () => {
    expect(() => resolveAppIdentity({ AWARE_APP_VARIANT: 'production' })).toThrow(
      expect.objectContaining<Partial<EnvironmentConfigurationError>>({
        code: 'environment.required_value_missing',
      })
    );
  });

  test('X-025-U-016_preview_identity_is_separate_and_provisional', () => {
    expect(resolveAppIdentity({ AWARE_APP_VARIANT: 'preview' })).toEqual({
      variant: 'preview',
      provisional: true,
      name: 'Aware Consumer Preview',
      slug: 'aware-consumer-mobile-preview',
      scheme: 'awareconsumerpreview',
      iosBundleIdentifier: 'com.awareconsumer.mobile.preview',
      androidApplicationId: 'com.awareconsumer.mobile.preview',
    });
  });

  test('X-025-U-026_blank_variant_uses_the_safe_development_default', () => {
    expect(resolveAppIdentity({ AWARE_APP_VARIANT: '   ' })).toEqual(
      expect.objectContaining({
        variant: 'development',
        provisional: true,
      })
    );
  });

  test('X-025-U-017_production_identity_accepts_only_the_complete_operator_set', () => {
    expect(
      resolveAppIdentity({
        AWARE_APP_VARIANT: 'production',
        AWARE_APP_NAME: 'Aware Consumer',
        AWARE_APP_SLUG: 'aware-consumer',
        AWARE_APP_SCHEME: 'awareconsumer',
        AWARE_IOS_BUNDLE_IDENTIFIER: 'com.awareconsumer.mobile',
        AWARE_ANDROID_APPLICATION_ID: 'com.awareconsumer.mobile',
        AWARE_EAS_OWNER: 'aware-consumer',
        AWARE_EAS_PROJECT_ID: '11111111-1111-4111-8111-111111111111',
      })
    ).toEqual({
      variant: 'production',
      provisional: false,
      name: 'Aware Consumer',
      slug: 'aware-consumer',
      scheme: 'awareconsumer',
      iosBundleIdentifier: 'com.awareconsumer.mobile',
      androidApplicationId: 'com.awareconsumer.mobile',
      easOwner: 'aware-consumer',
      easProjectId: '11111111-1111-4111-8111-111111111111',
    });
  });

  test('X-025-U-018_unknown_app_variant_is_rejected', () => {
    expect(() => resolveAppIdentity({ AWARE_APP_VARIANT: 'release' })).toThrow(
      expect.objectContaining<Partial<EnvironmentConfigurationError>>({
        code: 'environment.variant_invalid',
      })
    );
  });

  test('X-025-U-019_blank_production_values_are_missing_not_accepted', () => {
    expect(() =>
      resolveAppIdentity({ AWARE_APP_VARIANT: 'production', AWARE_APP_NAME: '   ' })
    ).toThrow(
      expect.objectContaining<Partial<EnvironmentConfigurationError>>({
        code: 'environment.required_value_missing',
      })
    );
  });

  test.each([
    ['X-025-U-020_invalid_production_slug_is_rejected', 'AWARE_APP_SLUG', 'Aware Consumer'],
    ['X-025-U-021_invalid_production_scheme_is_rejected', 'AWARE_APP_SCHEME', '1-aware'],
    [
      'X-025-U-022_invalid_ios_application_identifier_is_rejected',
      'AWARE_IOS_BUNDLE_IDENTIFIER',
      'aware-consumer',
    ],
    [
      'X-025-U-023_invalid_android_application_identifier_is_rejected',
      'AWARE_ANDROID_APPLICATION_ID',
      'com.Aware.Consumer',
    ],
    ['X-025-U-024_invalid_eas_owner_is_rejected', 'AWARE_EAS_OWNER', 'Aware Consumer'],
    ['X-025-U-025_invalid_eas_project_id_is_rejected', 'AWARE_EAS_PROJECT_ID', 'project-id'],
  ] as const)('%s', (_testId, field, invalidValue) => {
    const source = {
      AWARE_APP_VARIANT: 'production',
      AWARE_APP_NAME: 'Aware Consumer',
      AWARE_APP_SLUG: 'aware-consumer',
      AWARE_APP_SCHEME: 'awareconsumer',
      AWARE_IOS_BUNDLE_IDENTIFIER: 'com.awareconsumer.mobile',
      AWARE_ANDROID_APPLICATION_ID: 'com.awareconsumer.mobile',
      AWARE_EAS_OWNER: 'aware-consumer',
      AWARE_EAS_PROJECT_ID: '11111111-1111-4111-8111-111111111111',
      [field]: invalidValue,
    };

    expect(() => resolveAppIdentity(source)).toThrow(
      expect.objectContaining<Partial<EnvironmentConfigurationError>>({
        code: 'environment.identifier_invalid',
      })
    );
  });

  test('X-025-U-027_production_identity_rejects_development_placeholders', () => {
    expect(() =>
      resolveAppIdentity({
        AWARE_APP_VARIANT: 'production',
        AWARE_APP_NAME: 'Aware Consumer Dev',
        AWARE_APP_SLUG: 'aware-consumer-mobile-dev',
        AWARE_APP_SCHEME: 'awareconsumerdev',
        AWARE_IOS_BUNDLE_IDENTIFIER: 'com.awareconsumer.mobile.dev',
        AWARE_ANDROID_APPLICATION_ID: 'com.awareconsumer.mobile.dev',
        AWARE_EAS_OWNER: 'example',
        AWARE_EAS_PROJECT_ID: '00000000-0000-0000-0000-000000000000',
      })
    ).toThrow(
      expect.objectContaining<Partial<EnvironmentConfigurationError>>({
        code: 'environment.production_placeholder_forbidden',
      })
    );
  });

  test('X-021-S-001_public_configuration_rejects_private_names', () => {
    expect(() =>
      resolvePublicRuntimeConfig({
        EXPO_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: 'forbidden',
      })
    ).toThrow(
      expect.objectContaining<Partial<EnvironmentConfigurationError>>({
        code: 'environment.public_name_forbidden',
      })
    );
  });

  test('X-014-K-021_public_runtime_urls_are_https_only', () => {
    expect(() =>
      resolvePublicRuntimeConfig({
        EXPO_PUBLIC_API_BASE_URL: 'http://api.example.test',
      })
    ).toThrow(
      expect.objectContaining<Partial<EnvironmentConfigurationError>>({
        code: 'environment.url_invalid',
      })
    );
  });

  test('X-021-S-002_unapproved_public_configuration_name_is_rejected', () => {
    expect(() =>
      resolvePublicRuntimeConfig({
        EXPO_PUBLIC_UNREVIEWED_ENDPOINT: 'https://api.example.test',
      })
    ).toThrow(
      expect.objectContaining<Partial<EnvironmentConfigurationError>>({
        code: 'environment.public_name_forbidden',
      })
    );
  });

  test('X-021-S-003_public_url_credentials_are_rejected', () => {
    expect(() =>
      resolvePublicRuntimeConfig({
        EXPO_PUBLIC_API_BASE_URL: 'https://user:password@api.example.test',
      })
    ).toThrow(
      expect.objectContaining<Partial<EnvironmentConfigurationError>>({
        code: 'environment.url_invalid',
      })
    );
  });

  test('X-014-K-023_malformed_public_runtime_url_is_rejected', () => {
    expect(() => resolvePublicRuntimeConfig({ EXPO_PUBLIC_API_BASE_URL: 'not a url' })).toThrow(
      expect.objectContaining<Partial<EnvironmentConfigurationError>>({
        code: 'environment.url_invalid',
      })
    );
  });

  test('X-014-K-024_complete_public_runtime_configuration_is_normalized', () => {
    expect(
      resolvePublicRuntimeConfig({
        EXPO_PUBLIC_SUPABASE_URL: ' https://project.supabase.co/ ',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: ' public-anon-key ',
        EXPO_PUBLIC_API_BASE_URL: 'https://api.example.test/',
        EXPO_PUBLIC_POSTHOG_API_KEY: ' public-posthog-key ',
        EXPO_PUBLIC_POSTHOG_HOST: 'https://us.i.posthog.com/',
      })
    ).toEqual({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'public-anon-key',
      apiBaseUrl: 'https://api.example.test',
      posthogApiKey: 'public-posthog-key',
      posthogHost: 'https://us.i.posthog.com',
      liveServicesConfigured: true,
    });
  });

  test('X-014-K-025_partial_or_blank_public_configuration_remains_offline', () => {
    expect(
      resolvePublicRuntimeConfig({
        EXPO_PUBLIC_SUPABASE_URL: 'https://project.supabase.co',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: ' ',
        EXPO_PUBLIC_API_BASE_URL: '',
      })
    ).toEqual({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: undefined,
      apiBaseUrl: undefined,
      posthogApiKey: undefined,
      posthogHost: undefined,
      liveServicesConfigured: false,
    });
  });
});
