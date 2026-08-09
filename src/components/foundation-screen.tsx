import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, radii, spacing } from '@/design-system/tokens';

const foundationItems = [
  'Expo Router and strict TypeScript',
  'Fail-closed environment configuration',
  'iOS and Android from one native codebase',
] as const;

export function FoundationScreen() {
  return (
    <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={styles.safeArea}>
      <View style={styles.container}>
        <View accessibilityRole="header" style={styles.eyebrowRow}>
          <View style={styles.statusDot} />
          <Text style={styles.eyebrow}>NATIVE REBUILD</Text>
        </View>

        <View style={styles.hero}>
          <Text accessibilityRole="header" style={styles.title}>
            Aware Consumer
          </Text>
          <Text style={styles.subtitle}>
            The mobile foundation is running. Product routes remain deliberately unavailable until
            their native behavior and contracts are implemented.
          </Text>
        </View>

        <View accessibilityLabel="Foundation capabilities" style={styles.card}>
          {foundationItems.map((item, index) => (
            <View key={item} style={[styles.item, index > 0 && styles.itemBorder]}>
              <Text accessibilityElementsHidden style={styles.itemNumber}>
                {String(index + 1).padStart(2, '0')}
              </Text>
              <Text style={styles.itemText}>{item}</Text>
            </View>
          ))}
        </View>

        <Text accessibilityRole="text" style={styles.notice}>
          Development foundation only. No fixture is presented as live civic data.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  container: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  eyebrowRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.brand,
    borderColor: colors.ink,
    borderWidth: 2,
  },
  eyebrow: {
    color: colors.inkMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.6,
  },
  hero: {
    gap: spacing.md,
  },
  title: {
    color: colors.ink,
    fontSize: 48,
    fontWeight: '800',
    letterSpacing: -2,
    lineHeight: 52,
  },
  subtitle: {
    color: colors.inkMuted,
    fontSize: 18,
    lineHeight: 27,
    maxWidth: 560,
  },
  card: {
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  item: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  itemBorder: {
    borderColor: colors.border,
    borderTopWidth: 1,
  },
  itemNumber: {
    color: colors.caution,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
  itemText: {
    color: colors.ink,
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
  },
  notice: {
    color: colors.inkMuted,
    fontSize: 13,
    lineHeight: 19,
  },
});
