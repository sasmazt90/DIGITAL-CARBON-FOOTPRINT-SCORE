import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { BrandLogo } from '../components/BrandLogo';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { applyWebMetadata } from '../utils/webMetadata';

const APP_STORE_URL =
  'https://apps.apple.com/au/app/digital-carbon-footprint-score/id6762527333';
const CHROME_WEB_STORE_URL =
  'https://chrome.google.com/webstore/detail/eianlmbmilpekcapbcpcbapndabkkbol';

const sections = [
  {
    id: 'how-it-works',
    title: 'How it works',
    eyebrow: 'Desktop + mobile pairing',
    body:
      'Install the browser extension, open Sync Devices on desktop once, then scan the QR code or enter the code manually in the mobile app. The browser extension reads that same desktop code automatically from the page.',
    bullets: [
      'The Sync Devices page is for pairing and instructions, not for long-running tracking.',
      'The browser extension continues working after the Sync Devices tab is closed.',
      'QR pairing is the primary path when the phone is already nearby.',
      'Manual code entry stays available only inside the mobile app as a fallback.',
    ],
  },
  {
    id: 'extension',
    title: 'Browser extension',
    eyebrow: 'What keeps tracking alive',
    body:
      'Desktop telemetry should not depend on leaving a webpage open. The browser extension is responsible for tracking Web Browsing Time, Video Streaming, Page Loads, Data Transfer, and Category Score input while the browser stays open.',
    bullets: [
      'Open the Sync Devices page once so the extension can read the desktop code.',
      'Pair in the mobile app with the QR code or the same manual code there.',
      'Close the Sync Devices page after pairing if you want.',
      'The extension keeps syncing desktop metrics until the user explicitly unsyncs.',
    ],
  },
  {
    id: 'metrics',
    title: 'What we measure',
    eyebrow: 'Digital carbon footprint metrics',
    body:
      'The web experience is intended to focus on desktop-specific signals such as active browsing time, video playback, page loads, transfer volume, and category-level browsing patterns.',
    bullets: [
      'Browser pairing via QR code or manual code',
      'Desktop telemetry that is separate from mobile app metrics',
      'Per-metric tracking designed for browser-based usage patterns',
      'Desktop insights built from desktop-only activity',
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy and trust',
    eyebrow: 'Designed for clarity',
    body:
      'Users stay in control of how they sync. Pairing is explicit, the code is visible, and there is only one user action path: confirm the desktop code inside the mobile app.',
    bullets: [
      'Clear manual sync code for support and fallback scenarios',
      'Fast QR pairing for low-friction setup',
      'Direct links to support, privacy, terms, and legal pages in the footer',
    ],
  },
];

const faqs = [
  {
    question: 'Can I sync without scanning the QR code?',
    answer:
      'Yes. QR scanning should be the easiest option, but the mobile app also supports manual pairing as a fallback so the same desktop code can be entered directly.',
  },
  {
    question: 'Do I need to keep the Sync Devices page open?',
    answer:
      'No. That page is only for pairing and instructions. After pairing, the browser extension should keep collecting desktop telemetry while the browser remains open.',
  },
  {
    question: 'Where do I install the browser extension?',
    answer:
      'Install it from the live Chrome Web Store listing. After installation, open Sync Devices on desktop to get the pairing code or QR for the mobile app.',
  },
  {
    question: 'What does Sync Devices do?',
    answer:
      'It opens the web pairing screen where a unique code and QR are shown. That screen helps the mobile app and browser extension attach desktop-only telemetry to the same paired connection.',
  },
  {
    question: 'Does desktop reuse mobile metrics?',
    answer:
      'No. The intended model is desktop-only tracking on web and mobile-only tracking in the app, with pairing used only to connect the two experiences.',
  },
  {
    question: 'Is Google Play available?',
    answer:
      'Not yet. The landing page shows Google Play as coming soon while the App Store version remains available now.',
  },
];

const navigateTo = (path: string) => {
  if (typeof window === 'undefined') {
    return;
  }

  window.location.assign(path);
};

const scrollToSection = (sectionId: string) => {
  if (typeof document === 'undefined') {
    return;
  }

  document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const StoreBadge = ({
  icon,
  label,
  title,
  subtitle,
  href,
  disabled = false,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  title: string;
  subtitle: string;
  href?: string;
  disabled?: boolean;
}) => {
  const handlePress = () => {
    if (!href || disabled) {
      return;
    }

    void Linking.openURL(href);
  };

  return (
    <Pressable
      accessibilityRole={href && !disabled ? 'link' : 'button'}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.storeBadge,
        disabled ? styles.storeBadgeDisabled : null,
        pressed && !disabled ? styles.storeBadgePressed : null,
      ]}
    >
      <MaterialCommunityIcons
        color={disabled ? '#6A726D' : colors.softWhite}
        name={icon}
        size={26}
      />
      <View style={styles.storeBadgeCopy}>
        <Text style={[styles.storeBadgeLabel, disabled ? styles.storeBadgeLabelDisabled : null]}>
          {label}
        </Text>
        <Text style={[styles.storeBadgeTitle, disabled ? styles.storeBadgeTitleDisabled : null]}>
          {title}
        </Text>
        <Text style={[styles.storeBadgeSubtitle, disabled ? styles.storeBadgeSubtitleDisabled : null]}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
};

const AccordionCard = ({
  section,
  open,
  onToggle,
}: {
  section: (typeof sections)[number];
  open: boolean;
  onToggle: () => void;
}) => (
  <View nativeID={section.id} style={styles.accordionCard}>
    <Pressable onPress={onToggle} style={({ pressed }) => [styles.accordionHeader, pressed ? styles.cardPressed : null]}>
      <View style={styles.accordionHeading}>
        <Text style={styles.sectionEyebrow}>{section.eyebrow}</Text>
        <Text style={styles.sectionTitle}>{section.title}</Text>
      </View>
      <MaterialCommunityIcons
        color={colors.forestInk}
        name={open ? 'minus-circle-outline' : 'plus-circle-outline'}
        size={26}
      />
    </Pressable>
    {open ? (
      <View style={styles.accordionBody}>
        <Text style={styles.sectionBody}>{section.body}</Text>
        {section.bullets.map((bullet) => (
          <View key={bullet} style={styles.bulletRow}>
            <View style={styles.bulletDot} />
            <Text style={styles.bulletText}>{bullet}</Text>
          </View>
        ))}
      </View>
    ) : null}
  </View>
);

export const WebLandingScreen = () => {
  const { width } = useWindowDimensions();
  const isCompact = width < 900;
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [openSectionId, setOpenSectionId] = React.useState(sections[0].id);
  const [openFaqId, setOpenFaqId] = React.useState(faqs[0].question);

  React.useEffect(() => {
    if (Platform.OS !== 'web') {
      return;
    }

    applyWebMetadata({
      title: 'Digital Carbon Footprint Score | Track Your CO2 Score Across Mobile and Desktop',
      description:
        'Measure your digital carbon footprint, pair mobile with desktop, and use the browser extension to keep desktop telemetry flowing after the sync page is closed.',
      keywords:
        'digital carbon footprint score, CO2 score app, digital sustainability app, browser extension carbon metrics, desktop sync carbon metrics, QR sync code, screen time emissions',
      canonicalPath: '/',
      ogTitle: 'Digital Carbon Footprint Score',
      ogDescription:
        'A digital sustainability app with desktop sync, QR pairing, browser extension tracking, and actionable carbon footprint metrics.',
    });
  }, []);

  const menuItems = [
    { label: 'How It Works', action: () => scrollToSection('how-it-works') },
    { label: 'Extension', action: () => scrollToSection('extension') },
    { label: 'Metrics', action: () => scrollToSection('metrics') },
    { label: 'Privacy', action: () => scrollToSection('privacy') },
    { label: 'FAQ', action: () => scrollToSection('faq') },
    { label: 'Support', action: () => navigateTo('/support') },
    { label: 'Sync Devices', action: () => navigateTo('/web') },
  ];

  return (
    <LinearGradient colors={['#F7FBF6', '#EDF7F0', '#D8EBDD']} style={styles.page}>
      <ScrollView contentContainerStyle={styles.scrollContent} style={styles.scrollView}>
          <View style={[styles.stickyHeader, Platform.OS === 'web' ? ({ position: 'sticky', top: 0 } as never) : null]}>
          <View style={styles.headerShell}>
            <BrandLogo showWordmark size={40} />
            {isCompact ? (
              <Pressable onPress={() => setMenuOpen((current) => !current)} style={styles.menuToggle}>
                <MaterialCommunityIcons color={colors.forestInk} name={menuOpen ? 'close' : 'menu'} size={24} />
                <Text style={styles.menuToggleText}>Menu</Text>
              </Pressable>
            ) : null}
            {isCompact ? null : (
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
              <Text style={styles.kicker}>Digital sustainability app with desktop browser extension</Text>
              <Text style={styles.heroTitle}>Track your digital carbon footprint across mobile and desktop browser activity.</Text>
              <Text style={styles.heroBody}>
                Digital Carbon Footprint Score helps people monitor CO2 score signals, pair phone and desktop, and keep desktop-specific telemetry flowing through a browser extension instead of a permanently open web page.
              </Text>
              <View style={styles.heroActions}>
                <StoreBadge
                  href={CHROME_WEB_STORE_URL}
                  icon="google-chrome"
                  label="Install from"
                  subtitle="Desktop browser tracking"
                  title="Chrome Web Store"
                />
                <StoreBadge
                  href={APP_STORE_URL}
                  icon="apple"
                  label="Download on the"
                  subtitle="iPhone & iPad"
                  title="App Store"
                />
              </View>
              <View style={styles.ctaRow}>
                <Pressable onPress={() => void Linking.openURL(CHROME_WEB_STORE_URL)} style={styles.primaryCta}>
                  <Text style={styles.primaryCtaText}>Add To Chrome</Text>
                </Pressable>
                <Pressable onPress={() => navigateTo('/web')} style={styles.secondaryCta}>
                  <Text style={styles.secondaryCtaText}>Open Sync Devices</Text>
                </Pressable>
              </View>
              <View style={styles.ctaRow}>
                <Pressable onPress={() => navigateTo('/web')} style={styles.primaryCta}>
                  <Text style={styles.primaryCtaText}>Pair With Mobile</Text>
                </Pressable>
                <Pressable onPress={() => scrollToSection('extension')} style={styles.secondaryCta}>
                  <Text style={styles.secondaryCtaText}>How Tracking Works</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.heroPanel}>
              <Text style={styles.panelEyebrow}>Desktop extension flow</Text>
              <View style={styles.metricChipRow}>
                <View style={styles.metricChip}>
                  <Text style={styles.metricValue}>QR + Code</Text>
                  <Text style={styles.metricLabel}>Two pairing options</Text>
                </View>
                <View style={styles.metricChip}>
                  <Text style={styles.metricValue}>Extension On</Text>
                  <Text style={styles.metricLabel}>Background browser tracking</Text>
                </View>
              </View>
              <View style={styles.timelineCard}>
                <View style={styles.timelineStep}>
                  <Text style={styles.timelineIndex}>1</Text>
                  <Text style={styles.timelineText}>Install the extension from Chrome Web Store.</Text>
                </View>
                <View style={styles.timelineStep}>
                  <Text style={styles.timelineIndex}>2</Text>
        <Text style={styles.timelineText}>Open `Sync Devices` on desktop so the extension can read the code and show the QR.</Text>
                </View>
                <View style={styles.timelineStep}>
                  <Text style={styles.timelineIndex}>3</Text>
                  <Text style={styles.timelineText}>Scan the QR code or type the code in the mobile app, then close the page if you want.</Text>
                </View>
                <View style={styles.timelineStep}>
                  <Text style={styles.timelineIndex}>4</Text>
                  <Text style={styles.timelineText}>The extension keeps tracking while the browser stays open.</Text>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.sectionStack}>
            {sections.map((section) => (
              <AccordionCard
                key={section.id}
                onToggle={() =>
                  setOpenSectionId((current) => (current === section.id ? '' : section.id))
                }
                open={openSectionId === section.id}
                section={section}
              />
            ))}
          </View>

          <View nativeID="faq" style={styles.faqShell}>
            <Text style={styles.faqTitle}>Frequently asked questions</Text>
            {faqs.map((item) => {
              const open = openFaqId === item.question;
              return (
                <View key={item.question} style={styles.faqCard}>
                  <Pressable
                    onPress={() => setOpenFaqId((current) => (current === item.question ? '' : item.question))}
                    style={({ pressed }) => [styles.faqHeader, pressed ? styles.cardPressed : null]}
                  >
                    <Text style={styles.faqQuestion}>{item.question}</Text>
                    <MaterialCommunityIcons
                      color={colors.forestInk}
                      name={open ? 'chevron-up' : 'chevron-down'}
                      size={22}
                    />
                  </Pressable>
                  {open ? <Text style={styles.faqAnswer}>{item.answer}</Text> : null}
                </View>
              );
            })}
          </View>

          <View style={styles.footer}>
            <View style={styles.footerLinks}>
              <Pressable onPress={() => navigateTo('/privacy')} style={styles.footerLink}>
                <Text style={styles.footerLinkText}>Privacy</Text>
              </Pressable>
              <Pressable onPress={() => navigateTo('/support')} style={styles.footerLink}>
                <Text style={styles.footerLinkText}>Support</Text>
              </Pressable>
              <Pressable onPress={() => navigateTo('/terms')} style={styles.footerLink}>
                <Text style={styles.footerLinkText}>Terms</Text>
              </Pressable>
              <Pressable onPress={() => navigateTo('/legal')} style={styles.footerLink}>
                <Text style={styles.footerLinkText}>Legal Notice</Text>
              </Pressable>
            </View>
            <Text style={styles.footerCopy}>
              Digital Carbon Footprint Score connects mobile sustainability tracking with desktop browser telemetry through one desktop code, mobile confirmation, and extension-based tracking.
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
  scrollView: {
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
    gap: spacing.xl,
    maxWidth: 1180,
    paddingHorizontal: spacing.lg,
    paddingTop: 24,
    width: '100%',
  },
  heroCard: {
    backgroundColor: 'rgba(255,255,255,0.76)',
    borderColor: 'rgba(78,97,86,0.08)',
    borderRadius: 30,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.xl,
    justifyContent: 'space-between',
    overflow: 'hidden',
    padding: 28,
  },
  heroCardCompact: {
    flexDirection: 'column',
  },
  heroCopy: {
    flex: 1.2,
    gap: spacing.md,
  },
  kicker: {
    color: colors.deepTeal,
    fontFamily: typography.bodyMedium,
    fontSize: 14,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  heroTitle: {
    color: '#214339',
    fontFamily: typography.title,
    fontSize: 44,
    lineHeight: 52,
    maxWidth: 620,
  },
  heroBody: {
    color: '#51625A',
    fontFamily: typography.body,
    fontSize: 17,
    lineHeight: 28,
    maxWidth: 620,
  },
  heroActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  storeBadge: {
    alignItems: 'center',
    backgroundColor: '#0F1713',
    borderRadius: 20,
    flexDirection: 'row',
    gap: spacing.sm,
    minWidth: 220,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  storeBadgeDisabled: {
    backgroundColor: '#E7ECE8',
  },
  storeBadgePressed: {
    opacity: 0.88,
  },
  storeBadgeCopy: {
    gap: 1,
  },
  storeBadgeLabel: {
    color: 'rgba(255,255,255,0.75)',
    fontFamily: typography.body,
    fontSize: 11,
  },
  storeBadgeLabelDisabled: {
    color: '#6A726D',
  },
  storeBadgeTitle: {
    color: colors.softWhite,
    fontFamily: typography.title,
    fontSize: 18,
  },
  storeBadgeTitleDisabled: {
    color: '#214339',
  },
  storeBadgeSubtitle: {
    color: 'rgba(255,255,255,0.7)',
    fontFamily: typography.body,
    fontSize: 11,
  },
  storeBadgeSubtitleDisabled: {
    color: '#6A726D',
  },
  ctaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  primaryCta: {
    backgroundColor: '#1E5F4D',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  primaryCtaText: {
    color: colors.softWhite,
    fontFamily: typography.bodyMedium,
    fontSize: 15,
  },
  secondaryCta: {
    backgroundColor: 'rgba(255,255,255,0.84)',
    borderColor: 'rgba(78,97,86,0.12)',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  secondaryCtaText: {
    color: colors.forestInk,
    fontFamily: typography.bodyMedium,
    fontSize: 15,
  },
  heroPanel: {
    backgroundColor: '#224E41',
    borderRadius: 26,
    gap: spacing.md,
    maxWidth: 360,
    minHeight: 380,
    padding: 22,
  },
  panelEyebrow: {
    color: '#C8F2E1',
    fontFamily: typography.bodyMedium,
    fontSize: 13,
    textTransform: 'uppercase',
  },
  metricChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  metricChip: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 20,
    flexGrow: 1,
    gap: 4,
    minWidth: 130,
    padding: spacing.md,
  },
  metricValue: {
    color: colors.softWhite,
    fontFamily: typography.title,
    fontSize: 18,
  },
  metricLabel: {
    color: '#D8EBDD',
    fontFamily: typography.body,
    fontSize: 13,
    lineHeight: 18,
  },
  timelineCard: {
    backgroundColor: 'rgba(248,250,247,0.08)',
    borderRadius: 24,
    gap: spacing.md,
    marginTop: spacing.sm,
    padding: spacing.md,
  },
  timelineStep: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  timelineIndex: {
    color: '#C8F2E1',
    fontFamily: typography.title,
    fontSize: 20,
    width: 18,
  },
  timelineText: {
    color: colors.softWhite,
    flex: 1,
    fontFamily: typography.body,
    fontSize: 14,
    lineHeight: 22,
  },
  sectionStack: {
    gap: spacing.md,
  },
  accordionCard: {
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderColor: 'rgba(78,97,86,0.08)',
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  accordionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingVertical: 20,
  },
  accordionHeading: {
    flex: 1,
    gap: 4,
    paddingRight: spacing.md,
  },
  sectionEyebrow: {
    color: colors.deepTeal,
    fontFamily: typography.bodyMedium,
    fontSize: 13,
    textTransform: 'uppercase',
  },
  sectionTitle: {
    color: '#214339',
    fontFamily: typography.title,
    fontSize: 26,
  },
  accordionBody: {
    borderTopColor: 'rgba(78,97,86,0.08)',
    borderTopWidth: 1,
    gap: spacing.sm,
    padding: 22,
  },
  sectionBody: {
    color: '#51625A',
    fontFamily: typography.body,
    fontSize: 16,
    lineHeight: 26,
  },
  bulletRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  bulletDot: {
    backgroundColor: '#1E5F4D',
    borderRadius: 99,
    height: 8,
    marginTop: 8,
    width: 8,
  },
  bulletText: {
    color: colors.forestInk,
    flex: 1,
    fontFamily: typography.body,
    fontSize: 15,
    lineHeight: 24,
  },
  faqShell: {
    backgroundColor: '#224E41',
    borderRadius: 28,
    gap: spacing.sm,
    padding: 24,
  },
  faqTitle: {
    color: colors.softWhite,
    fontFamily: typography.title,
    fontSize: 28,
    marginBottom: spacing.xs,
  },
  faqCard: {
    backgroundColor: 'rgba(248,250,247,0.1)',
    borderRadius: 22,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  faqHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 54,
  },
  faqQuestion: {
    color: colors.softWhite,
    flex: 1,
    fontFamily: typography.bodyMedium,
    fontSize: 16,
    paddingRight: spacing.md,
  },
  faqAnswer: {
    color: '#DCECE2',
    fontFamily: typography.body,
    fontSize: 14,
    lineHeight: 23,
    paddingBottom: spacing.sm,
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
