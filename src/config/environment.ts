export const appVariants = ['development', 'preview', 'production'] as const;

export type AppVariant = (typeof appVariants)[number];

export type EnvironmentSource = Readonly<Record<string, string | undefined>>;

export interface AppIdentity {
  readonly variant: AppVariant;
  readonly provisional: boolean;
  readonly name: string;
  readonly slug: string;
  readonly scheme: string;
  readonly iosBundleIdentifier: string;
  readonly androidApplicationId: string;
  readonly easOwner?: string;
  readonly easProjectId?: string;
}

export interface PublicRuntimeConfig {
  readonly supabaseUrl: string | undefined;
  readonly supabaseAnonKey: string | undefined;
  readonly apiBaseUrl: string | undefined;
  readonly posthogApiKey: string | undefined;
  readonly posthogHost: string | undefined;
  readonly liveServicesConfigured: boolean;
}

const allowedPublicEnvironmentNames = new Set([
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_ANON_KEY',
  'EXPO_PUBLIC_API_BASE_URL',
  'EXPO_PUBLIC_POSTHOG_API_KEY',
  'EXPO_PUBLIC_POSTHOG_HOST',
]);

const privateNamePattern =
  /(service.?role|worker|admin|secret|password|private.?key|client.?secret|session|cookie|bearer|provider.?token)/i;

export class EnvironmentConfigurationError extends Error {
  public readonly code: string;

  public constructor(code: string, message: string) {
    super(message);
    this.name = 'EnvironmentConfigurationError';
    this.code = code;
  }
}

function nonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function requireValue(source: EnvironmentSource, name: string): string {
  const value = nonEmpty(source[name]);
  if (!value) {
    throw new EnvironmentConfigurationError(
      'environment.required_value_missing',
      `${name} is required for a production configuration.`
    );
  }
  return value;
}

function requireProductionValue(source: EnvironmentSource, name: string): string {
  const value = requireValue(source, name);
  const normalized = value.trim().toLowerCase();
  const placeholderToken =
    /(?:^|[\s._-])(?:dev(?:elopment)?|preview|example|placeholder|change-?me|todo|tbd|unset|dummy|sample|test)(?:$|[\s._-])/i;
  const zeroUuid = /^0{8}-0{4}-0{4}-0{4}-0{12}$/;
  if (placeholderToken.test(normalized) || zeroUuid.test(normalized)) {
    throw new EnvironmentConfigurationError(
      'environment.production_placeholder_forbidden',
      `${name} must be an operator-owned production value, not a placeholder.`
    );
  }
  return value;
}

function parseVariant(value: string | undefined): AppVariant {
  const candidate = nonEmpty(value) ?? 'development';
  if (!appVariants.includes(candidate as AppVariant)) {
    throw new EnvironmentConfigurationError(
      'environment.variant_invalid',
      `AWARE_APP_VARIANT must be one of ${appVariants.join(', ')}.`
    );
  }
  return candidate as AppVariant;
}

function assertSlug(value: string, field: string): string {
  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(value)) {
    throw new EnvironmentConfigurationError(
      'environment.identifier_invalid',
      `${field} must use a normalized lowercase slug.`
    );
  }
  return value;
}

function assertScheme(value: string): string {
  if (!/^[a-z][a-z0-9+.-]*$/.test(value)) {
    throw new EnvironmentConfigurationError(
      'environment.identifier_invalid',
      'AWARE_APP_SCHEME must be a normalized URI scheme.'
    );
  }
  return value;
}

function assertApplicationId(value: string, field: string): string {
  if (!/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*){2,}$/.test(value)) {
    throw new EnvironmentConfigurationError(
      'environment.identifier_invalid',
      `${field} must be a reverse-domain application identifier.`
    );
  }
  return value;
}

function assertEasOwner(value: string): string {
  if (!/^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/.test(value)) {
    throw new EnvironmentConfigurationError(
      'environment.identifier_invalid',
      'AWARE_EAS_OWNER must be a normalized Expo account name.'
    );
  }
  return value;
}

function assertEasProjectId(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new EnvironmentConfigurationError(
      'environment.identifier_invalid',
      'AWARE_EAS_PROJECT_ID must be a UUID.'
    );
  }
  return value;
}

function optionalHttpsUrl(value: string | undefined, field: string): string | undefined {
  const normalized = nonEmpty(value);
  if (!normalized) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new EnvironmentConfigurationError(
      'environment.url_invalid',
      `${field} must be a valid HTTPS URL.`
    );
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new EnvironmentConfigurationError(
      'environment.url_invalid',
      `${field} must be HTTPS and must not contain credentials.`
    );
  }
  return parsed.toString().replace(/\/$/, '');
}

export function resolveAppIdentity(source: EnvironmentSource): AppIdentity {
  const variant = parseVariant(source.AWARE_APP_VARIANT);
  if (variant === 'production') {
    return {
      variant,
      provisional: false,
      name: requireProductionValue(source, 'AWARE_APP_NAME'),
      slug: assertSlug(requireProductionValue(source, 'AWARE_APP_SLUG'), 'AWARE_APP_SLUG'),
      scheme: assertScheme(requireProductionValue(source, 'AWARE_APP_SCHEME')),
      iosBundleIdentifier: assertApplicationId(
        requireProductionValue(source, 'AWARE_IOS_BUNDLE_IDENTIFIER'),
        'AWARE_IOS_BUNDLE_IDENTIFIER'
      ),
      androidApplicationId: assertApplicationId(
        requireProductionValue(source, 'AWARE_ANDROID_APPLICATION_ID'),
        'AWARE_ANDROID_APPLICATION_ID'
      ),
      easOwner: assertEasOwner(requireProductionValue(source, 'AWARE_EAS_OWNER')),
      easProjectId: assertEasProjectId(requireProductionValue(source, 'AWARE_EAS_PROJECT_ID')),
    };
  }

  const preview = variant === 'preview';
  return {
    variant,
    provisional: true,
    name: preview ? 'Aware Consumer Preview' : 'Aware Consumer Dev',
    slug: preview ? 'aware-consumer-mobile-preview' : 'aware-consumer-mobile-dev',
    scheme: preview ? 'awareconsumerpreview' : 'awareconsumerdev',
    iosBundleIdentifier: preview
      ? 'com.awareconsumer.mobile.preview'
      : 'com.awareconsumer.mobile.dev',
    androidApplicationId: preview
      ? 'com.awareconsumer.mobile.preview'
      : 'com.awareconsumer.mobile.dev',
  };
}

export function resolvePublicRuntimeConfig(source: EnvironmentSource): PublicRuntimeConfig {
  for (const [name, rawValue] of Object.entries(source)) {
    if (!name.startsWith('EXPO_PUBLIC_') || !nonEmpty(rawValue)) continue;
    if (!allowedPublicEnvironmentNames.has(name) || privateNamePattern.test(name)) {
      throw new EnvironmentConfigurationError(
        'environment.public_name_forbidden',
        `${name} is not an approved public client configuration field.`
      );
    }
  }

  const supabaseUrl = optionalHttpsUrl(source.EXPO_PUBLIC_SUPABASE_URL, 'EXPO_PUBLIC_SUPABASE_URL');
  const apiBaseUrl = optionalHttpsUrl(source.EXPO_PUBLIC_API_BASE_URL, 'EXPO_PUBLIC_API_BASE_URL');
  const posthogHost = optionalHttpsUrl(source.EXPO_PUBLIC_POSTHOG_HOST, 'EXPO_PUBLIC_POSTHOG_HOST');
  const supabaseAnonKey = nonEmpty(source.EXPO_PUBLIC_SUPABASE_ANON_KEY);
  const posthogApiKey = nonEmpty(source.EXPO_PUBLIC_POSTHOG_API_KEY);

  return {
    supabaseUrl,
    supabaseAnonKey,
    apiBaseUrl,
    posthogApiKey,
    posthogHost,
    liveServicesConfigured: Boolean(supabaseUrl && supabaseAnonKey && apiBaseUrl),
  };
}
