import React from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import QRCode from 'qrcode';

import { BrandLogo } from '../components/BrandLogo';
import { useAppContext } from '../context/AppContext';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import {
  buildPairingDeepLink,
  buildPairingWebUrl,
  getCurrentWebOrigin,
} from '../utils/pairing';
import { applyWebMetadata } from '../utils/webMetadata';
import {
  DesktopWebTelemetryState,
  loadDesktopWebTelemetryState,
  resetDesktopWebTelemetryState,
  startDesktopWebTelemetryCollection,
} from '../services/desktopWebTelemetryService';
import {
  DesktopPairingStatus,
  fetchDesktopPairingForDesktop,
  pushDesktopTelemetrySnapshot,
} from '../services/desktopTelemetrySyncService';
const CHROME_WEB_STORE_URL =
  'https://chrome.google.com/webstore/detail/eianlmbmilpekcapbcpcbapndabkkbol';

const getSearchCode = () => {
  if (typeof window === 'undefined') {
    return null;
  }

  const params = new URLSearchParams(window.location.search);
  return params.get('code');
};

const navigateTo = (path: string) => {
  if (typeof window === 'undefined') {
    return;
  }

  window.location.assign(path);
};

const statusCopy = (status: 'idle' | 'syncing' | 'ready' | 'error') => {
  switch (status) {
    case 'syncing':
      return 'Desktop pairing is active and the latest browser telemetry is being saved.';
    case 'ready':
      return 'Desktop profile is paired and ready to send desktop-only metrics to the app.';
    case 'error':
      return 'Desktop pairing exists, but the last telemetry upload failed.';
    case 'idle':
    default:
      return 'Waiting for the mobile app to confirm this desktop code.';
  }
};

const formatMinutes = (seconds: number) => `${Math.round(seconds / 60)} min`;

const formatMegabytes = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

export const DesktopSyncWebScreen = () => {
  const { width } = useWindowDimensions();
  const isCompact = width < 980;
  const codeFromUrl = getSearchCode();
  const [menuOpen, setMenuOpen] = React.useState(false);
  const { desktopSyncStatus, ensureSocialProfile, socialProfile } = useAppContext();
  const [qrDataUrl, setQrDataUrl] = React.useState<string | null>(null);
  const [resolvedPairingCode, setResolvedPairingCode] = React.useState<string | null>(
    codeFromUrl ?? null,
  );
  const [isPreparingDesktopCode, setIsPreparingDesktopCode] = React.useState(!codeFromUrl);
  const [desktopCodeError, setDesktopCodeError] = React.useState<string | null>(null);
  const [telemetry, setTelemetry] = React.useState<DesktopWebTelemetryState>(() =>
    loadDesktopWebTelemetryState(),
  );
  const [desktopConnection, setDesktopConnection] = React.useState<DesktopPairingStatus | null>(null);
  const pairingCode = resolvedPairingCode ?? socialProfile.friendCode;
  const pairingLink = buildPairingWebUrl(pairingCode, getCurrentWebOrigin());
  const appLink = buildPairingDeepLink(pairingCode);

  React.useEffect(() => {
    if (codeFromUrl || Platform.OS !== 'web') {
      return;
    }

    let active = true;
    setIsPreparingDesktopCode(true);
    setDesktopCodeError(null);

    void ensureSocialProfile()
      .then((profile) => {
        if (!active) {
          return;
        }

        setResolvedPairingCode(profile.friendCode);
        setIsPreparingDesktopCode(false);
      })
      .catch(() => {
        if (!active) {
          return;
        }

        setDesktopCodeError(
          'The desktop code is still being prepared. Refresh once and wait for the code to appear before scanning.',
        );
        setIsPreparingDesktopCode(false);
      });

    return () => {
      active = false;
    };
  }, [codeFromUrl, ensureSocialProfile]);

  React.useEffect(() => {
    if (Platform.OS !== 'web') {
      return;
    }

    applyWebMetadata({
      title: 'Sync Devices | Digital Carbon Footprint Score',
      description:
        'Pair your phone with desktop using a QR code or manual sync code and continue tracking digital carbon footprint metrics on the web.',
      keywords:
        'sync devices, QR pairing, manual sync code, digital carbon footprint sync, desktop mobile pairing, CO2 score sync',
      canonicalPath: '/web',
      ogTitle: 'Sync Devices with Digital Carbon Footprint Score',
      ogDescription:
        'Use the desktop sync page to pair your phone with a QR code or manual code entry.',
    });
  }, [codeFromUrl]);

  React.useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      return;
    }

    if (!pairingCode || isPreparingDesktopCode) {
      delete document.documentElement.dataset.dcfsDesktopSyncCode;
      document.documentElement.dataset.dcfsDesktopSyncPage = 'true';
      return;
    }

    document.documentElement.dataset.dcfsDesktopSyncCode = pairingCode;
    document.documentElement.dataset.dcfsDesktopSyncPage = 'true';

    return () => {
      delete document.documentElement.dataset.dcfsDesktopSyncCode;
      delete document.documentElement.dataset.dcfsDesktopSyncPage;
    };
  }, [isPreparingDesktopCode, pairingCode]);

  React.useEffect(() => {
    let active = true;

    if (!pairingCode || isPreparingDesktopCode) {
      setQrDataUrl(null);
      return () => {
        active = false;
      };
    }

    void QRCode.toDataURL(pairingLink, {
      margin: 1,
      width: 420,
      color: {
        dark: '#4E6156',
        light: '#F8FAF7',
      },
    }).then((url: string) => {
      if (active) {
        setQrDataUrl(url);
      }
    });

    return () => {
      active = false;
    };
  }, [isPreparingDesktopCode, pairingLink, pairingCode]);

  React.useEffect(() => {
    if (Platform.OS !== 'web' || !socialProfile.id || codeFromUrl) {
      return;
    }

    let active = true;

    const refreshConnection = async () => {
      try {
        const pairing = await fetchDesktopPairingForDesktop(socialProfile.id!);
        if (active) {
          setDesktopConnection(pairing);
        }
      } catch {
        if (active) {
          setDesktopConnection(null);
        }
      }
    };

    void refreshConnection();
    const intervalId = window.setInterval(() => {
      void refreshConnection();
    }, 20_000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [codeFromUrl, socialProfile.id]);

  React.useEffect(() => {
    if (Platform.OS !== 'web' || !desktopConnection || codeFromUrl) {
      return;
    }

    return startDesktopWebTelemetryCollection(setTelemetry);
  }, [codeFromUrl, desktopConnection]);

  React.useEffect(() => {
    if (Platform.OS !== 'web' || !desktopConnection || codeFromUrl) {
      return;
    }

    const syncTelemetry = async () => {
      await pushDesktopTelemetrySnapshot({
        desktopProfileId: desktopConnection.desktopProfileId,
        telemetry: loadDesktopWebTelemetryState(),
      });
    };

    void syncTelemetry();
    const intervalId = window.setInterval(() => {
      void syncTelemetry();
    }, 60_000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [codeFromUrl, desktopConnection, telemetry.lastUpdatedAt]);

  const copyValue = async (value: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }

    await navigator.clipboard.writeText(value);
  };

  const menuItems = [
    { label: 'Home', action: () => navigateTo('/') },
    { label: 'Sync Devices', action: () => navigateTo('/web') },
    { label: 'Support', action: () => navigateTo('/support') },
    { label: 'Privacy', action: () => navigateTo('/privacy') },
    { label: 'Terms', action: () => navigateTo('/terms') },
    { label: 'Legal Notice', action: () => navigateTo('/legal') },
  ];

  const pairStateText = codeFromUrl
    ? 'Shared pairing link opened. Continue in the mobile app with this same code.'
    : isPreparingDesktopCode
      ? 'Preparing a desktop code that the mobile app and browser extension can both use.'
      : desktopCodeError
        ? desktopCodeError
        : desktopConnection
          ? 'This browser is already paired. Desktop-only telemetry is being linked automatically.'
          : 'Open the mobile app, then scan this QR code or enter this same code there. The browser extension reads it from this page automatically.';

  return (
    <LinearGradient colors={['#F6FBF6', '#EEF7F1', '#DCEBDD']} style={styles.page}>
      <ScrollView contentContainerStyle={styles.scrollContent} style={styles.page}>
        <View
          style={[
            styles.stickyHeader,
            Platform.OS === 'web' ? ({ position: 'sticky', top: 0 } as never) : null,
          ]}
        >
          <View style={styles.headerShell}>
            <BrandLogo showWordmark size={38} />
            {isCompact ? (
              <Pressable
                onPress={() => setMenuOpen((current) => !current)}
                style={styles.menuToggle}
              >
                <MaterialCommunityIcons
                  color={colors.forestInk}
                  name={menuOpen ? 'close' : 'menu'}
                  size={24}
                />
                <Text style={styles.menuToggleText}>Menu</Text>
              </Pressable>
            ) : (
              <View style={styles.headerNavInline}>
                {menuItems.map((item) => (
                  <Pressable key={item.label} onPress={item.action} style={styles.headerLink}>
                    <Text style={styles.headerLinkText}>{item.label}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
          {isCompact && menuOpen ? (
            <View style={styles.headerMenuExpanded}>
              {menuItems.map((item) => (
                <Pressable
                  key={item.label}
                  onPress={() => {
                    setMenuOpen(false);
                    item.action();
                  }}
                  style={({ pressed }) => [styles.headerMenuItem, pressed ? styles.cardPressed : null]}
                >
                  <Text style={styles.headerMenuText}>{item.label}</Text>
                  <MaterialCommunityIcons color={colors.deepTeal} name="chevron-right" size={20} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.container}>
          <View style={[styles.heroCard, isCompact ? styles.heroCardCompact : null]}>
            <View style={styles.heroCopy}>
              <Text style={styles.eyebrow}>Sync devices</Text>
              <Text style={styles.title}>
                Connect this desktop with the Digital Carbon Footprint Score mobile app.
              </Text>
              <Text style={styles.subtitle}>
                Scan the QR code with the mobile app for the fastest pairing flow, or enter the
                same code manually in the mobile app as a fallback.
              </Text>
              <View style={styles.statusPill}>
                <MaterialCommunityIcons color={colors.deepTeal} name="connection" size={18} />
                <Text style={styles.statusPillText}>{pairStateText}</Text>
              </View>
              <Text style={styles.helperText}>
                Install the browser extension first. Open this page once so the extension can read
                the desktop code automatically. After pairing succeeds in the mobile app, this page
                can be closed.
              </Text>
              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => void Linking.openURL(CHROME_WEB_STORE_URL)}
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>Open Chrome Web Store</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.codePanel}>
              <Text style={styles.panelLabel}>
                {codeFromUrl ? 'Shared sync code' : 'Desktop sync code'}
              </Text>
              <Text selectable style={styles.code}>
                {isPreparingDesktopCode ? 'Preparing…' : pairingCode}
              </Text>
              <Text style={styles.noteOnDark}>
                Only the mobile app needs this code. The browser extension reads it from this page
                automatically, so there is no second code entry step inside the extension.
              </Text>
              <View style={styles.qrShell}>
                {qrDataUrl ? (
                  <Image source={{ uri: qrDataUrl }} style={styles.qr} />
                ) : (
                  <Text style={styles.qrPlaceholder}>
                    {isPreparingDesktopCode
                      ? 'Creating the QR code now…'
                      : 'The QR code will appear once the desktop code is ready.'}
                  </Text>
                )}
              </View>
              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => void copyValue(pairingCode)}
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>Copy code</Text>
                </Pressable>
                {codeFromUrl ? (
                  <Pressable onPress={() => void Linking.openURL(appLink)} style={styles.secondaryButton}>
                    <Text style={styles.secondaryButtonText}>Open app</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>

          <View style={[styles.infoGrid, isCompact ? styles.infoGridCompact : null]}>
            <View style={styles.infoCard}>
              <Text style={styles.infoTitle}>How pairing works now</Text>
              <Text style={styles.infoBody}>
                1. Install the browser extension. 2. Open this page once so the extension can read
                the desktop code automatically. 3. In the mobile app, scan the QR code or type the
                same code manually there. 4. After pairing succeeds, close this page if you want.
                The extension continues syncing desktop metrics until the user disconnects it.
              </Text>
            </View>
            <View style={styles.infoCard}>
              <Text style={styles.infoTitle}>What stays active</Text>
              <Text style={styles.infoBody}>
                The sync page is only for pairing. The extension keeps Web Browsing Time, Video
                Streaming, Page Loads, Data Transfer, and Category Score input flowing in the
                background after pairing is complete.
              </Text>
            </View>
            <View style={styles.infoCard}>
              <Text style={styles.infoTitle}>Install note</Text>
              <Text style={styles.infoBody}>
                Install the extension from the Chrome Web Store first, then return here. The mobile
                app is the only place where the code should be scanned or entered manually.
              </Text>
            </View>
          </View>

          {desktopConnection ? (
            <View style={styles.insightsCard}>
              <View style={styles.insightsHeader}>
                <View style={styles.groupCopy}>
                  <Text style={styles.infoTitle}>Desktop insights</Text>
                  <Text style={styles.infoBody}>
                    These values are desktop-only browser metrics stored separately from mobile
                    app metrics.
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    resetDesktopWebTelemetryState();
                    setTelemetry(loadDesktopWebTelemetryState());
                  }}
                  style={styles.secondaryButtonLight}
                >
                  <Text style={styles.secondaryButtonLightText}>Reset local metrics</Text>
                </Pressable>
              </View>

              <View style={styles.metricGrid}>
                <View style={styles.metricCard}>
                  <Text style={styles.metricCardLabel}>Web browsing time</Text>
                  <Text style={styles.metricCardValue}>{formatMinutes(telemetry.webBrowsingSeconds)}</Text>
                </View>
                <View style={styles.metricCard}>
                  <Text style={styles.metricCardLabel}>Video streaming</Text>
                  <Text style={styles.metricCardValue}>{formatMinutes(telemetry.weightedVideoSeconds)}</Text>
                </View>
                <View style={styles.metricCard}>
                  <Text style={styles.metricCardLabel}>Page loads</Text>
                  <Text style={styles.metricCardValue}>{telemetry.pageLoadCount}</Text>
                </View>
                <View style={styles.metricCard}>
                  <Text style={styles.metricCardLabel}>Data transfer</Text>
                  <Text style={styles.metricCardValue}>{formatMegabytes(telemetry.dataTransferBytes)}</Text>
                </View>
              </View>

              <View style={styles.categorySection}>
                <Text style={styles.categoryTitle}>Category score input</Text>
                {Object.keys(telemetry.websiteCategoryTime).length > 0 ? (
                  Object.entries(telemetry.websiteCategoryTime)
                    .sort((left, right) => right[1] - left[1])
                    .map(([category, seconds]) => (
                      <View key={category} style={styles.categoryRow}>
                        <Text style={styles.categoryName}>{category}</Text>
                        <Text style={styles.categoryValue}>{formatMinutes(seconds)}</Text>
                      </View>
                    ))
                ) : (
                  <Text style={styles.categoryEmpty}>No desktop category activity recorded yet.</Text>
                )}
              </View>
            </View>
          ) : null}

          <View style={styles.footer}>
            <View style={styles.footerLinks}>
              <Pressable onPress={() => navigateTo('/support')} style={styles.footerLink}>
                <Text style={styles.footerLinkText}>Support</Text>
              </Pressable>
              <Pressable onPress={() => navigateTo('/privacy')} style={styles.footerLink}>
                <Text style={styles.footerLinkText}>Privacy</Text>
              </Pressable>
              <Pressable onPress={() => navigateTo('/terms')} style={styles.footerLink}>
                <Text style={styles.footerLinkText}>Terms</Text>
              </Pressable>
              <Pressable onPress={() => navigateTo('/legal')} style={styles.footerLink}>
                <Text style={styles.footerLinkText}>Legal Notice</Text>
              </Pressable>
              <Pressable onPress={() => navigateTo('/delete-account')} style={styles.footerLink}>
                <Text style={styles.footerLinkText}>Data Deletion</Text>
              </Pressable>
            </View>
            <Text style={styles.footerCopy}>
              Digital Carbon Footprint Score keeps desktop pairing and legal routes accessible from
              this web experience.
            </Text>
          </View>
        </View>
      </ScrollView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  stickyHeader: {
    backgroundColor: 'rgba(247,251,246,0.94)',
    borderBottomColor: 'rgba(94,149,142,0.12)',
    borderBottomWidth: 1,
    zIndex: 20,
  },
  headerShell: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'space-between',
    marginHorizontal: 'auto',
    maxWidth: 1180,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    width: '100%',
  },
  headerNavInline: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  headerLink: {
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  headerLinkText: {
    color: colors.forestInk,
    fontFamily: typography.bodyMedium,
    fontSize: 14,
  },
  menuToggle: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderColor: 'rgba(78,97,86,0.08)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  menuToggleText: {
    color: colors.forestInk,
    fontFamily: typography.bodyMedium,
    fontSize: 14,
  },
  headerMenuExpanded: {
    gap: spacing.xs,
    marginHorizontal: 'auto',
    maxWidth: 1180,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.lg,
    width: '100%',
  },
  headerMenuItem: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderColor: 'rgba(78,97,86,0.08)',
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  headerMenuText: {
    color: colors.forestInk,
    fontFamily: typography.bodyMedium,
    fontSize: 15,
  },
  container: {
    alignSelf: 'center',
    gap: spacing.lg,
    maxWidth: 1180,
    paddingHorizontal: spacing.lg,
    paddingTop: 24,
    width: '100%',
  },
  heroCard: {
    backgroundColor: 'rgba(255,255,255,0.8)',
    borderColor: 'rgba(78,97,86,0.08)',
    borderRadius: 30,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.lg,
    overflow: 'hidden',
    padding: 28,
  },
  heroCardCompact: {
    flexDirection: 'column',
  },
  heroCopy: {
    flex: 1.05,
    gap: spacing.sm,
    minWidth: 300,
  },
  groupCopy: {
    flex: 1,
    gap: spacing.xs,
    minWidth: 220,
  },
  eyebrow: {
    color: colors.deepTeal,
    fontFamily: typography.bodyMedium,
    fontSize: 13,
    textTransform: 'uppercase',
  },
  title: {
    color: '#214339',
    fontFamily: typography.title,
    fontSize: 38,
    lineHeight: 46,
  },
  subtitle: {
    color: '#56655D',
    fontFamily: typography.body,
    fontSize: 16,
    lineHeight: 26,
    maxWidth: 620,
  },
  helperText: {
    color: '#617068',
    fontFamily: typography.body,
    fontSize: 14,
    lineHeight: 22,
    marginTop: spacing.xs,
  },
  statusPill: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(94,149,142,0.12)',
    borderRadius: 999,
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  statusPillText: {
    color: colors.forestInk,
    fontFamily: typography.bodyMedium,
    fontSize: 13,
  },
  codePanel: {
    backgroundColor: '#224E41',
    borderRadius: 26,
    gap: spacing.sm,
    maxWidth: 380,
    minWidth: 300,
    padding: 22,
  },
  panelLabel: {
    color: '#C8F2E1',
    fontFamily: typography.bodyMedium,
    fontSize: 13,
    textTransform: 'uppercase',
  },
  code: {
    color: colors.softWhite,
    fontFamily: typography.title,
    fontSize: 38,
    letterSpacing: 1.8,
  },
  noteOnDark: {
    color: '#DCECE2',
    fontFamily: typography.body,
    fontSize: 14,
    lineHeight: 22,
  },
  qrShell: {
    alignItems: 'center',
    backgroundColor: 'rgba(248,250,247,0.08)',
    borderRadius: 22,
    marginTop: spacing.xs,
    padding: spacing.md,
  },
  qr: {
    borderRadius: 20,
    height: 240,
    width: 240,
  },
  qrPlaceholder: {
    color: '#DCECE2',
    fontFamily: typography.body,
    fontSize: 14,
    lineHeight: 22,
    minHeight: 120,
    textAlign: 'center',
    textAlignVertical: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  primaryButton: {
    backgroundColor: '#D2F0E6',
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  primaryButtonText: {
    color: '#18473B',
    fontFamily: typography.bodyMedium,
    fontSize: 13,
  },
  secondaryButton: {
    borderColor: 'rgba(255,255,255,0.18)',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  secondaryButtonText: {
    color: colors.softWhite,
    fontFamily: typography.bodyMedium,
    fontSize: 13,
  },
  infoGrid: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  infoGridCompact: {
    flexDirection: 'column',
  },
  infoCard: {
    backgroundColor: 'rgba(255,255,255,0.84)',
    borderColor: 'rgba(78,97,86,0.08)',
    borderRadius: 24,
    borderWidth: 1,
    flex: 1,
    gap: spacing.sm,
    padding: 22,
  },
  insightsCard: {
    backgroundColor: 'rgba(255,255,255,0.84)',
    borderColor: 'rgba(78,97,86,0.08)',
    borderRadius: 24,
    borderWidth: 1,
    gap: spacing.md,
    padding: 22,
  },
  insightsHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    justifyContent: 'space-between',
  },
  infoTitle: {
    color: '#214339',
    fontFamily: typography.title,
    fontSize: 24,
  },
  infoBody: {
    color: '#51625A',
    fontFamily: typography.body,
    fontSize: 15,
    lineHeight: 24,
  },
  secondaryButtonLight: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderColor: 'rgba(78,97,86,0.12)',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  secondaryButtonLightText: {
    color: colors.forestInk,
    fontFamily: typography.bodyMedium,
    fontSize: 13,
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  metricCard: {
    backgroundColor: 'rgba(248,250,247,0.9)',
    borderColor: 'rgba(78,97,86,0.08)',
    borderRadius: 18,
    borderWidth: 1,
    flexGrow: 1,
    gap: 4,
    minWidth: 220,
    padding: spacing.md,
  },
  metricCardLabel: {
    color: '#607168',
    fontFamily: typography.body,
    fontSize: 13,
  },
  metricCardValue: {
    color: '#214339',
    fontFamily: typography.title,
    fontSize: 26,
  },
  categorySection: {
    gap: spacing.sm,
  },
  categoryTitle: {
    color: '#214339',
    fontFamily: typography.bodyMedium,
    fontSize: 16,
  },
  categoryRow: {
    alignItems: 'center',
    borderBottomColor: 'rgba(78,97,86,0.08)',
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: spacing.xs,
  },
  categoryName: {
    color: colors.forestInk,
    fontFamily: typography.body,
    fontSize: 14,
    textTransform: 'capitalize',
  },
  categoryValue: {
    color: colors.deepTeal,
    fontFamily: typography.bodyMedium,
    fontSize: 14,
  },
  categoryEmpty: {
    color: '#607168',
    fontFamily: typography.body,
    fontSize: 14,
  },
  footer: {
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  footerLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  footerLink: {
    backgroundColor: 'rgba(255,255,255,0.74)',
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  footerLinkText: {
    color: colors.forestInk,
    fontFamily: typography.bodyMedium,
    fontSize: 14,
  },
  footerCopy: {
    color: '#607168',
    fontFamily: typography.body,
    fontSize: 14,
    lineHeight: 22,
    maxWidth: 840,
  },
  cardPressed: {
    opacity: 0.86,
  },
});
