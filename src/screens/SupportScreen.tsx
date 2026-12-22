import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '../components/Screen';
import { SurfaceCard } from '../components/SurfaceCard';
import { colors } from '../theme/colors';
import { typography } from '../theme/typography';

const navigateTo = (path: string) => {
  if (typeof window === 'undefined') {
    return;
  }

  window.location.assign(path);
};

export const SupportScreen = () => (
  <Screen>
    <SurfaceCard>
      <Text style={styles.title}>Support</Text>
      <Text style={styles.body}>
        Need help with pairing, privacy, or data deletion? Digital Carbon Footprint Score support
        is available at <Text style={styles.emphasis}>tolgar@sasmaz.digital</Text>.
      </Text>
      <Text style={styles.body}>
        Never send pairing codes, QR codes, passwords, account credentials, or browsing history.
        Remove personal details from any error messages you share.
      </Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>What to include</Text>
        <Text style={styles.body}>- your device type and browser version</Text>
        <Text style={styles.body}>- whether you used QR pairing or manual code entry</Text>
        <Text style={styles.body}>- your app or extension version and a brief description of the issue</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Helpful links</Text>
        <Pressable onPress={() => navigateTo('/privacy')} style={styles.linkRow}>
          <Text style={styles.linkText}>Privacy policy</Text>
        </Pressable>
        <Pressable onPress={() => navigateTo('/terms')} style={styles.linkRow}>
          <Text style={styles.linkText}>Terms</Text>
        </Pressable>
        <Pressable onPress={() => navigateTo('/legal')} style={styles.linkRow}>
          <Text style={styles.linkText}>Legal notice</Text>
        </Pressable>
        <Pressable onPress={() => navigateTo('/delete-account')} style={styles.linkRow}>
          <Text style={styles.linkText}>Account and data deletion</Text>
        </Pressable>
      </View>
    </SurfaceCard>
  </Screen>
);

const styles = StyleSheet.create({
  title: {
    color: colors.forestInk,
    fontFamily: typography.bodyMedium,
    fontSize: 18,
  },
  body: {
    color: colors.forestInk,
    fontFamily: typography.body,
    fontSize: 14,
    lineHeight: 21,
  },
  emphasis: {
    fontFamily: typography.bodyMedium,
  },
  section: {
    gap: 8,
    marginTop: 8,
  },
  sectionTitle: {
    color: colors.deepTeal,
    fontFamily: typography.bodyMedium,
    fontSize: 14,
  },
  linkRow: {
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    paddingBottom: 10,
  },
  linkText: {
    color: colors.deepTeal,
    fontFamily: typography.bodyMedium,
    fontSize: 14,
  },
});
