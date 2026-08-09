import type { AppIdentity, PublicRuntimeConfig } from '@/config/environment';

export const releaseGates = {
  appIdentityConfirmed: false,
  providerConfigurationAuthorized: false,
  proposedProductDecisionsApproved: false,
  backendStagingAuthorized: false,
  sanitizedVisualBaselinesApproved: false,
  deployedContractsApproved: false,
} as const;

export const releaseConfigurationReady = Object.values(releaseGates).every(Boolean);

export class ReleaseConfigurationError extends Error {
  public readonly code: string;

  public constructor(code: string, message: string) {
    super(message);
    this.name = 'ReleaseConfigurationError';
    this.code = code;
  }
}

export function assertProductionReleaseConfiguration(
  identity: AppIdentity,
  runtimeConfig: PublicRuntimeConfig,
  gates: Readonly<Record<keyof typeof releaseGates, boolean>> = releaseGates
): void {
  if (identity.variant !== 'production') return;
  if (identity.provisional) {
    throw new ReleaseConfigurationError(
      'release.production_identity_provisional',
      'A production configuration cannot use a provisional application identity.'
    );
  }
  if (!runtimeConfig.liveServicesConfigured) {
    throw new ReleaseConfigurationError(
      'release.public_configuration_missing',
      'Production requires the approved public Supabase and API configuration.'
    );
  }

  const unresolvedGates = Object.entries(gates)
    .filter(([, ready]) => !ready)
    .map(([name]) => name);
  if (unresolvedGates.length > 0) {
    throw new ReleaseConfigurationError(
      'release.gates_unresolved',
      `Production remains blocked by: ${unresolvedGates.join(', ')}.`
    );
  }
}
