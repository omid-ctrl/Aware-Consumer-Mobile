import { resolveAppIdentity, resolvePublicRuntimeConfig } from '@/config/environment';
import {
  assertProductionReleaseConfiguration,
  ReleaseConfigurationError,
  releaseConfigurationReady,
  releaseGates,
} from '@/config/release-gates';

const productionIdentity = resolveAppIdentity({
  AWARE_APP_VARIANT: 'production',
  AWARE_APP_NAME: 'Aware Consumer',
  AWARE_APP_SLUG: 'aware-consumer',
  AWARE_APP_SCHEME: 'awareconsumer',
  AWARE_IOS_BUNDLE_IDENTIFIER: 'com.awareconsumer.mobile',
  AWARE_ANDROID_APPLICATION_ID: 'com.awareconsumer.mobile',
  AWARE_EAS_OWNER: 'aware-consumer',
  AWARE_EAS_PROJECT_ID: '11111111-1111-4111-8111-111111111111',
});

const completeRuntimeConfig = resolvePublicRuntimeConfig({
  EXPO_PUBLIC_SUPABASE_URL: 'https://project.supabase.co',
  EXPO_PUBLIC_SUPABASE_ANON_KEY: 'public-anon-key',
  EXPO_PUBLIC_API_BASE_URL: 'https://api.example.test',
});

const readyGates = {
  appIdentityConfirmed: true,
  providerConfigurationAuthorized: true,
  proposedProductDecisionsApproved: true,
  backendStagingAuthorized: true,
  sanitizedVisualBaselinesApproved: true,
  deployedContractsApproved: true,
} as const;

test('X-014-K-022_unresolved_external_contracts_fail_closed', () => {
  expect(releaseConfigurationReady).toBe(false);
  expect(Object.values(releaseGates)).not.toContain(true);
});

test('X-025-U-028_production_configuration_rejects_unresolved_release_gates', () => {
  expect(() =>
    assertProductionReleaseConfiguration(productionIdentity, completeRuntimeConfig)
  ).toThrow(
    expect.objectContaining<Partial<ReleaseConfigurationError>>({
      code: 'release.gates_unresolved',
    })
  );
});

test('X-025-U-031_production_configuration_rejects_a_provisional_identity_claim', () => {
  expect(() =>
    assertProductionReleaseConfiguration(
      { ...productionIdentity, provisional: true },
      completeRuntimeConfig,
      readyGates
    )
  ).toThrow(
    expect.objectContaining<Partial<ReleaseConfigurationError>>({
      code: 'release.production_identity_provisional',
    })
  );
});

test('X-021-S-004_production_configuration_requires_complete_public_services', () => {
  expect(() =>
    assertProductionReleaseConfiguration(
      productionIdentity,
      resolvePublicRuntimeConfig({}),
      readyGates
    )
  ).toThrow(
    expect.objectContaining<Partial<ReleaseConfigurationError>>({
      code: 'release.public_configuration_missing',
    })
  );
});

test('X-025-U-029_complete_reviewed_production_inputs_satisfy_the_pure_guard', () => {
  expect(() =>
    assertProductionReleaseConfiguration(productionIdentity, completeRuntimeConfig, readyGates)
  ).not.toThrow();
});

test('X-025-U-030_nonproduction_configuration_does_not_claim_release_readiness', () => {
  expect(() =>
    assertProductionReleaseConfiguration(
      resolveAppIdentity({ AWARE_APP_VARIANT: 'development' }),
      resolvePublicRuntimeConfig({})
    )
  ).not.toThrow();
  expect(releaseConfigurationReady).toBe(false);
});
