import 'tsx/cjs';

import type { ConfigContext, ExpoConfig } from 'expo/config';

import { resolveAppIdentity, resolvePublicRuntimeConfig } from './src/config/environment';
import { assertProductionReleaseConfiguration } from './src/config/release-gates';

const scaffoldProvenance = {
  generator: 'create-expo-app@4.0.0',
  generatorIntegrity:
    'sha512-bZX0CuE6ZdJWKZUtJRnZYt6t1tbU6o/tHjffhZTJnpR2no+GncxQ2Okvc4+AyCBMx4Za2G85szrbAicgo4Qz9w==',
  template: 'expo-template-default@57.0.13',
  templateIntegrity:
    'sha512-tt6pPNR0tEfhhlTZJoUlQvWMEKpjACLWhf6TUOQPwZl6G2cf1OqI7vNseCkzzqnJyGj90tyH7v0n6g9rI3qsBg==',
} as const;

export default ({ config }: ConfigContext): ExpoConfig => {
  const identity = resolveAppIdentity(process.env);
  const runtimeConfig = resolvePublicRuntimeConfig(process.env);
  assertProductionReleaseConfiguration(identity, runtimeConfig);
  const eas = identity.easProjectId ? { projectId: identity.easProjectId } : undefined;

  return {
    ...config,
    name: identity.name,
    slug: identity.slug,
    scheme: identity.scheme,
    ...(identity.easOwner ? { owner: identity.easOwner } : {}),
    version: '0.1.0',
    orientation: 'default',
    icon: './assets/images/icon.png',
    userInterfaceStyle: 'automatic',
    runtimeVersion: { policy: 'appVersion' },
    ios: {
      supportsTablet: true,
      bundleIdentifier: identity.iosBundleIdentifier,
      icon: './assets/expo.icon',
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    android: {
      package: identity.androidApplicationId,
      allowBackup: false,
      predictiveBackGestureEnabled: true,
      adaptiveIcon: {
        backgroundColor: '#F7F1E7',
        foregroundImage: './assets/images/android-icon-foreground.png',
        backgroundImage: './assets/images/android-icon-background.png',
        monochromeImage: './assets/images/android-icon-monochrome.png',
      },
    },
    web: {
      output: 'static',
      favicon: './assets/images/favicon.png',
    },
    plugins: [
      'expo-router',
      [
        'expo-secure-store',
        {
          configureAndroidBackup: false,
          faceIDPermission: 'Allow Aware Consumer to protect your signed-in session.',
        },
      ],
      [
        'expo-splash-screen',
        {
          backgroundColor: '#111820',
          image: './assets/images/splash-icon.png',
          imageWidth: 96,
        },
      ],
      [
        'expo-build-properties',
        {
          ios: {
            deploymentTarget: '16.4',
          },
          android: {
            minSdkVersion: 24,
            compileSdkVersion: 36,
            targetSdkVersion: 36,
            ndkVersion: '27.1.12297006',
          },
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
    },
    extra: {
      eas,
      configuration: {
        variant: identity.variant,
        provisionalIdentity: identity.provisional,
        liveServicesConfigured: runtimeConfig.liveServicesConfigured,
      },
      scaffoldProvenance,
    },
  };
};
