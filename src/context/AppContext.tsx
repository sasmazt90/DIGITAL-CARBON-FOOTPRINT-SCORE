import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { challenges } from '../data/challenges';
import {
  createBadges,
  getLeaderboardByCohort,
  jointChallenges,
} from '../data/friends';
import { evaluateCarbonScore } from '../engine/evaluateCarbonScore';
import {
  BadgeDefinition,
  CarbonScoreBreakdown,
  ChallengeDefinition,
  ChallengeInvite,
  CollectorCapability,
  DailyMetrics,
  FriendScore,
  HistorySnapshot,
  JointChallenge,
  LiveSignalState,
  NotificationItem,
  PermissionDiagnostic,
  PermissionState,
  SocialEvent,
} from '../engine/types';
import {
  buildBatteryJournalSummary,
  startBatteryJournalListeners,
} from '../services/batteryJournalService';
import { collectAppUsageSignals } from '../services/appUsageCollector';
import { collectDeviceSignalPatch } from '../services/deviceSignalCollector';
import { buildCollectorCapabilities } from '../services/collectorCapabilities';
import {
  deriveCompositeMetricsFromUsage,
  derivePlatformSafeUsageMetrics,
  deriveProxyMetricsFromObservedSignals,
} from '../services/derivedMetrics';
import {
  buildHistoryBreakdowns,
  createSeedHistory,
  createTodayMetricSeed,
  loadHistorySnapshots,
  saveHistorySnapshots,
  upsertTodaySnapshot,
} from '../services/historyService';
import { deriveMetricBaselines } from '../services/metricBaselines';
import {
  DeviceProfile,
  defaultDeviceProfile,
  loadDeviceProfile,
  saveDeviceProfile,
} from '../services/deviceProfileService';
import {
  pullDesktopSyncState,
  pushDesktopSyncState,
} from '../services/desktopSyncService';
import {
  DesktopTelemetrySnapshot,
  clearDesktopPairing,
  fetchPairedDesktopTelemetryForMobile,
  upsertDesktopPairing,
} from '../services/desktopTelemetrySyncService';
import {
  buildMobilityJournalSummary,
  startMobilityJournalListeners,
} from '../services/mobilityJournalService';
import { buildNotificationFeed, syncLocalNotifications } from '../services/notificationService';
import { loadPermissionDiagnostics } from '../services/permissionDiagnostics';
import { startScreenTimeJournalListeners } from '../services/screenTimeJournalService';
import {
  acceptChallengeInvite,
  addFriendByCode,
  cancelChallengeInvite,
  ensureRemoteProfile,
  fetchSocialState,
  inviteFriendToChallenge,
  lookupProfileByCode,
  syncJoinedChallenges,
  syncWeeklySnapshot,
} from '../services/socialSyncService';
import {
  createLocalSocialProfileSeed,
  loadLocalSocialProfile,
  LocalSocialProfile,
  saveLocalSocialProfile,
} from '../services/socialProfileService';
import {
  applyTrackedMetrics,
  createDefaultTrackingState,
  MetricTrackingState,
} from '../utils/metrics';

interface AppContextValue {
  ready: boolean;
  hasCompletedOnboarding: boolean;
  permissions: PermissionState;
  breakdownHistory: { metrics: DailyMetrics; breakdown: CarbonScoreBreakdown }[];
  todayBreakdown: CarbonScoreBreakdown;
  todayMetrics: DailyMetrics;
  liveSignalState: LiveSignalState;
  permissionDiagnostics: PermissionDiagnostic[];
  collectorCapabilities: CollectorCapability[];
  deviceProfile: DeviceProfile;
  socialProfile: LocalSocialProfile;
  pairedDesktopProfile: { profileId: string; friendCode: string } | null;
  desktopTelemetrySnapshot: DesktopTelemetrySnapshot | null;
  socialSyncStatus: 'idle' | 'syncing' | 'ready' | 'error';
  desktopSyncStatus: 'idle' | 'syncing' | 'ready' | 'error';
  trackedMetrics: MetricTrackingState;
  notificationFeed: NotificationItem[];
  notificationsEnabled: boolean;
  notificationPreferenceEnabled: boolean;
  weeklyAverageScore: number;
  carbonPoints: number;
  streakDays: number;
  joinedChallenges: string[];
  availableChallenges: ChallengeDefinition[];
  badges: BadgeDefinition[];
  friends: FriendScore[];
  leaderboards: {
    friends: FriendScore[];
    city: FriendScore[];
    regional: FriendScore[];
    country: FriendScore[];
    global: FriendScore[];
  };
  jointChallenges: JointChallenge[];
  challengeInvites: ChallengeInvite[];
  completeOnboarding: (permissions: PermissionState) => Promise<void>;
  toggleChallenge: (challengeId: string) => void;
  syncLiveSignals: () => Promise<void>;
  refreshPermissionDiagnostics: (requestIfNeeded?: boolean) => Promise<void>;
  updateTodayMetricPatch: (patch: Partial<DailyMetrics>) => void;
  updateDeviceProfile: (
    patch: Partial<DailyMetrics>,
    customizedKeys: Array<keyof DailyMetrics>,
  ) => Promise<void>;
  syncSocialGraph: () => Promise<void>;
  ensureSocialProfile: () => Promise<LocalSocialProfile>;
  syncDesktopState: () => Promise<void>;
  unpairDesktop: () => Promise<void>;
  updateSocialProfile: (patch: Partial<LocalSocialProfile>) => Promise<void>;
  setMetricTracked: (metricKey: keyof MetricTrackingState, tracked: boolean) => void;
  setGroupTracked: (
    metricKeys: Array<keyof MetricTrackingState>,
    tracked: boolean,
  ) => void;
  addFriend: (friendCode: string) => Promise<void>;
  inviteToChallenge: (
    challengeId: string | undefined,
    friendId: string,
    options?: {
      customTitle?: string;
      customTargetLabel?: string;
      customGroup?: ChallengeDefinition['group'];
      duration?: 'weekly' | 'monthly';
      challengeKey?: string;
    },
  ) => Promise<string | void>;
  acceptInvite: (inviteId: string) => Promise<void>;
  cancelInvite: (inviteId: string) => Promise<void>;
  pairDesktopByCode: (friendCode: string) => Promise<void>;
  setNotificationPreferenceEnabled: (enabled: boolean) => void;
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;
  resetLocalData: () => Promise<void>;
}

const STORAGE_KEY = 'digital-carbon-footprint-score/app-state';
const APP_USAGE_NOTE_PREFIXES = [
  'Native app usage bridge',
  'App session journal',
  'App usage is still on calm seeded estimates',
];

const defaultPermissions: PermissionState = {
  screenTime: true,
  motion: true,
  location: true,
  notifications: true,
};

const AppContext = createContext<AppContextValue | null>(null);

const mergeNotes = (preferred: string[], existing: string[]) => {
  const next: string[] = [];
  const seen = new Set<string>();

  for (const note of [...preferred, ...existing]) {
    if (!note || seen.has(note)) {
      continue;
    }

    seen.add(note);
    next.push(note);
  }

  return next;
};

export const AppProvider = ({ children }: { children: React.ReactNode }) => {
  const desktopSyncInFlightRef = useRef(false);
  const lastDesktopSyncSignatureRef = useRef<string | null>(null);
  const lastNotificationSyncSignatureRef = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(false);
  const [permissions, setPermissions] = useState<PermissionState>(defaultPermissions);
  const [joinedChallenges, setJoinedChallenges] = useState<string[]>([
    'brightness-hero-week',
    'eco-charger',
  ]);
  const [liveSignalState, setLiveSignalState] = useState<LiveSignalState>({
    syncedAt: null,
    status: 'idle',
    notes: ['Live signals have not been synced yet.'],
  });
  const [historySnapshots, setHistorySnapshots] = useState<HistorySnapshot[]>([]);
  const [currentTodayMetrics, setCurrentTodayMetrics] = useState<DailyMetrics>(createTodayMetricSeed());
  const [permissionDiagnostics, setPermissionDiagnostics] = useState<PermissionDiagnostic[]>([]);
  const [deviceProfile, setDeviceProfile] = useState<DeviceProfile>(defaultDeviceProfile);
  const [socialProfile, setSocialProfile] = useState<LocalSocialProfile>(
    createLocalSocialProfileSeed(),
  );
  const [socialSyncStatus, setSocialSyncStatus] = useState<
    'idle' | 'syncing' | 'ready' | 'error'
  >('idle');
  const [pairedDesktopProfile, setPairedDesktopProfile] = useState<{
    profileId: string;
    friendCode: string;
  } | null>(null);
  const [desktopTelemetrySnapshot, setDesktopTelemetrySnapshot] = useState<DesktopTelemetrySnapshot | null>(null);
  const [desktopSyncStatus, setDesktopSyncStatus] = useState<
    'idle' | 'syncing' | 'ready' | 'error'
  >('idle');
  const [trackedMetrics, setTrackedMetrics] = useState<MetricTrackingState>(
    createDefaultTrackingState(),
  );
  const [notificationFeed, setNotificationFeed] = useState<NotificationItem[]>([]);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [notificationPreferenceEnabled, setNotificationPreferenceEnabledState] =
    useState(true);
  const [remoteFriends, setRemoteFriends] = useState<FriendScore[] | null>(null);
  const [remoteLeaderboards, setRemoteLeaderboards] = useState<{
    friends: FriendScore[];
    city: FriendScore[];
    regional: FriendScore[];
    country: FriendScore[];
    global: FriendScore[];
  } | null>(null);
  const [remoteJointChallenges, setRemoteJointChallenges] = useState<JointChallenge[] | null>(null);
  const [remoteSocialEvents, setRemoteSocialEvents] = useState<SocialEvent[] | null>(null);
  const [remoteChallengeInvites, setRemoteChallengeInvites] = useState<ChallengeInvite[] | null>(
    null,
  );

  const mergeLiveSignalState = (
    patch: Partial<LiveSignalState> & {
      notes?: string[];
    },
  ) => {
    setLiveSignalState((current) => ({
      ...current,
      ...patch,
      notes: patch.notes ? mergeNotes(patch.notes, current.notes) : current.notes,
    }));
  };

  useEffect(() => {
    const loadState = async () => {
      try {
        const [value, loadedHistorySnapshots] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY),
          loadHistorySnapshots(),
        ]);
        const loadedProfile = await loadDeviceProfile();
        const loadedSocialProfile = await loadLocalSocialProfile();
        if (value) {
          const parsed = JSON.parse(value) as {
            hasCompletedOnboarding: boolean;
            permissions: PermissionState;
            joinedChallenges: string[];
            trackedMetrics?: Partial<MetricTrackingState>;
            notificationFeed?: NotificationItem[];
            notificationPreferenceEnabled?: boolean;
            pairedDesktopProfile?: { profileId: string; friendCode: string } | null;
          };
          setHasCompletedOnboarding(parsed.hasCompletedOnboarding);
          setPermissions(parsed.permissions);
          setJoinedChallenges(parsed.joinedChallenges);
          setTrackedMetrics({
            ...createDefaultTrackingState(),
            ...(parsed.trackedMetrics ?? {}),
          });
          setNotificationFeed(parsed.notificationFeed ?? []);
          setNotificationPreferenceEnabledState(
            parsed.notificationPreferenceEnabled ?? true,
          );
          setPairedDesktopProfile(parsed.pairedDesktopProfile ?? null);
        }

        const todaySeed = createTodayMetricSeed();
        const existingTodaySnapshot = loadedHistorySnapshots.find(
          (item) => item.metrics.date === todaySeed.date,
        );
        const nextTodayMetrics = existingTodaySnapshot?.metrics ?? todaySeed;
        const nextHistorySnapshots = upsertTodaySnapshot(
          loadedHistorySnapshots.length > 0 ? loadedHistorySnapshots : createSeedHistory(),
          nextTodayMetrics,
        );

        setCurrentTodayMetrics(nextTodayMetrics);
        setHistorySnapshots(nextHistorySnapshots);
        setDeviceProfile(loadedProfile);
        setSocialProfile(loadedSocialProfile);
        await saveHistorySnapshots(nextHistorySnapshots);
        const diagnostics = await loadPermissionDiagnostics(
          value
            ? (JSON.parse(value) as { permissions: PermissionState }).permissions
            : defaultPermissions,
        );
        setPermissionDiagnostics(diagnostics);
      } finally {
        setReady(true);
      }
    };

    void loadState();
  }, []);

  useEffect(() => {
    if (ready && hasCompletedOnboarding && liveSignalState.status === 'idle') {
      void syncLiveSignals();
    }
  }, [hasCompletedOnboarding, liveSignalState.status, ready]);

  useEffect(() => {
    if (!ready || !hasCompletedOnboarding) {
      return;
    }

    void syncSocialGraph();
  }, [ready, hasCompletedOnboarding]);

  useEffect(() => {
    if (ready) {
      void refreshPermissionDiagnostics();
    }
  }, [permissions, ready]);

  useEffect(() => {
    if (!ready || !hasCompletedOnboarding) {
      return;
    }

    let active = true;

    const applyBatteryJournalSummary = async () => {
      const summary = await buildBatteryJournalSummary();

      if (!active || summary.sampleCount === 0) {
        return;
      }

      if (summary.derivedFromJournal && Object.keys(summary.metricPatch).length > 0) {
        applyTodayMetrics((current) => ({ ...current, ...summary.metricPatch }));
      }

      setLiveSignalState((current) => {
        const nextNotes = summary.note
          ? [
              summary.note,
              ...current.notes.filter((note) => !note.startsWith('Battery journal')),
            ]
          : current.notes;

        return {
          ...current,
          batteryJournalSamples: summary.sampleCount,
          batteryJournalDerived: summary.derivedFromJournal,
          batteryJournalLastSampleAt:
            summary.lastSampleAt ?? current.batteryJournalLastSampleAt,
          notes: nextNotes,
        };
      });
    };

    void applyBatteryJournalSummary();
    const stopBatteryJournal = startBatteryJournalListeners(() => {
      void applyBatteryJournalSummary();
    });

    return () => {
      active = false;
      stopBatteryJournal();
    };
  }, [hasCompletedOnboarding, ready]);

  useEffect(() => {
    if (!ready || !hasCompletedOnboarding || !permissions.location) {
      return;
    }

    let active = true;
    let stopWatcher: () => void = () => undefined;

    const applyMobilityJournalSummary = async () => {
      const summary = await buildMobilityJournalSummary();

      if (!active) {
        return;
      }

      if (summary.derivedFromJournal && Object.keys(summary.metricPatch).length > 0) {
        applyTodayMetrics((current) => ({ ...current, ...summary.metricPatch }));
      }

      setLiveSignalState((current) => {
        const nextNotes = summary.note
          ? [
              summary.note,
              ...current.notes.filter((note) => !note.startsWith('Mobility journal')),
            ]
          : current.notes;

        return {
          ...current,
          mobilityJournalSamples: summary.sampleCount,
          mobilityJournalDerived: summary.derivedFromJournal,
          mobilityJournalLastSampleAt:
            summary.lastSampleAt ?? current.mobilityJournalLastSampleAt,
          mobilityWatcherActive: true,
          notes: nextNotes,
        };
      });
    };

    void applyMobilityJournalSummary();
    void startMobilityJournalListeners((summary) => {
      if (!active) {
        return;
      }

      if (summary.derivedFromJournal && Object.keys(summary.metricPatch).length > 0) {
        applyTodayMetrics((current) => ({ ...current, ...summary.metricPatch }));
      }

      setLiveSignalState((current) => ({
        ...current,
        mobilityJournalSamples: summary.sampleCount,
        mobilityJournalDerived: summary.derivedFromJournal,
        mobilityJournalLastSampleAt:
          summary.lastSampleAt ?? current.mobilityJournalLastSampleAt,
        mobilityWatcherActive: true,
        notes: summary.note
          ? [
              summary.note,
              ...current.notes.filter((note) => !note.startsWith('Mobility journal')),
            ]
          : current.notes,
      }));
    }).then((stop) => {
      if (active) {
        stopWatcher = stop;
      } else {
        stop();
      }
    });

    return () => {
      active = false;
      stopWatcher();
      setLiveSignalState((current) => ({
        ...current,
        mobilityWatcherActive: false,
      }));
    };
  }, [hasCompletedOnboarding, permissions.location, ready]);

  useEffect(() => {
    if (!ready || !hasCompletedOnboarding) {
      return;
    }

    let active = true;

    const applyAppUsageSignals = async () => {
      if (!active) {
        return;
      }

      await syncAppUsageSignals();
    };

    void applyAppUsageSignals();
    const stopScreenTimeJournal = startScreenTimeJournalListeners(() => {
      if (active) {
        void applyAppUsageSignals();
      }
    });

    return () => {
      active = false;
      stopScreenTimeJournal();
    };
  }, [hasCompletedOnboarding, ready]);

  const persist = async (nextValue: {
    hasCompletedOnboarding: boolean;
    permissions: PermissionState;
    joinedChallenges: string[];
    trackedMetrics: MetricTrackingState;
    notificationFeed: NotificationItem[];
    notificationPreferenceEnabled: boolean;
    pairedDesktopProfile: { profileId: string; friendCode: string } | null;
  }) => {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(nextValue));
  };

  useEffect(() => {
    if (!ready) {
      return;
    }

    void persist({
      hasCompletedOnboarding,
      permissions,
      joinedChallenges,
      trackedMetrics,
      notificationFeed,
      notificationPreferenceEnabled,
      pairedDesktopProfile,
    });
  }, [
    hasCompletedOnboarding,
    joinedChallenges,
    notificationFeed,
    notificationPreferenceEnabled,
    pairedDesktopProfile,
    permissions,
    ready,
    trackedMetrics,
  ]);

  const applyTodayMetrics = (updater: DailyMetrics | ((current: DailyMetrics) => DailyMetrics)) => {
    setCurrentTodayMetrics((current) => {
      const nextMetrics = typeof updater === 'function' ? updater(current) : updater;

      setHistorySnapshots((currentSnapshots) => {
        const baseSnapshots =
          currentSnapshots.length > 0 ? currentSnapshots : createSeedHistory();
        const nextSnapshots = upsertTodaySnapshot(baseSnapshots, nextMetrics);
        void saveHistorySnapshots(nextSnapshots);
        return nextSnapshots;
      });

      return nextMetrics;
    });
  };

  const mergeAppUsageMetrics = (
    current: DailyMetrics,
    metricPatch: Partial<DailyMetrics>,
    source: LiveSignalState['appUsageSource'],
  ) => {
    const next = { ...current };

    if (metricPatch.screenTime !== undefined) {
      next.screenTime =
        source === 'app-session-journal'
          ? Math.max(current.screenTime, metricPatch.screenTime)
          : metricPatch.screenTime;
    }

    const directKeys: Array<
      | 'socialMediaTime'
      | 'videoStreamingTime'
      | 'musicListeningTime'
      | 'navigationTime'
      | 'cameraUsage'
      | 'arAppUsage'
      | 'heavyAppOpens'
      | 'unusedAppsCount'
      | 'mobileDataUsage'
      | 'notificationsPerDay'
    > = [
      'socialMediaTime',
      'videoStreamingTime',
      'musicListeningTime',
      'navigationTime',
      'cameraUsage',
      'arAppUsage',
      'heavyAppOpens',
      'unusedAppsCount',
      'mobileDataUsage',
      'notificationsPerDay',
    ];

    for (const key of directKeys) {
      const value = metricPatch[key];

      if (value !== undefined) {
        next[key] = value;
      }
    }

    return next;
  };

  const syncAppUsageSignals = async () => {
    const usageSignals = await collectAppUsageSignals();

    if (Object.keys(usageSignals.metricPatch).length > 0) {
      applyTodayMetrics((current) => {
        const mergedMetrics = mergeAppUsageMetrics(
          current,
          usageSignals.metricPatch,
          usageSignals.source,
        );
        const derivedPatch = deriveCompositeMetricsFromUsage({
          currentMetrics: mergedMetrics,
          incomingPatch: usageSignals.metricPatch,
          liveSignalState: {
            ...liveSignalState,
            ...usageSignals.statePatch,
          },
        });
        const platformSafePatch = derivePlatformSafeUsageMetrics({
          currentMetrics: {
            ...mergedMetrics,
            ...derivedPatch,
          },
          liveSignalState: {
            ...liveSignalState,
            ...usageSignals.statePatch,
          },
        });
        const nextMetrics = {
          ...mergedMetrics,
          ...platformSafePatch,
          ...derivedPatch,
        };
        const proxyPatch = deriveProxyMetricsFromObservedSignals({
          currentMetrics: nextMetrics,
          liveSignalState: {
            ...liveSignalState,
            ...usageSignals.statePatch,
          },
        });

        return {
          ...nextMetrics,
          ...proxyPatch,
        };
      });
    }

    setLiveSignalState((current) => {
      const retainedNotes = current.notes.filter(
        (note) =>
          !APP_USAGE_NOTE_PREFIXES.some((prefix) => note.startsWith(prefix)),
      );

      return {
        ...current,
        ...usageSignals.statePatch,
        notes: mergeNotes(usageSignals.notes, retainedNotes),
      };
    });
  };

  const completeOnboarding = async (nextPermissions: PermissionState) => {
    setHasCompletedOnboarding(true);
    setPermissions(nextPermissions);

    await persist({
      hasCompletedOnboarding: true,
      permissions: nextPermissions,
      joinedChallenges,
      trackedMetrics,
      notificationFeed,
      notificationPreferenceEnabled,
      pairedDesktopProfile,
    });

    await refreshPermissionDiagnostics(true, nextPermissions);
    const { metricPatch, signalState } = await collectDeviceSignalPatch(nextPermissions);
    applyTodayMetrics((current) => ({ ...current, ...metricPatch }));
    mergeLiveSignalState(signalState);
    await syncAppUsageSignals();
    if (nextPermissions.notifications && notificationPreferenceEnabled) {
      setNotificationsEnabled(true);
    }
  };

  const toggleChallenge = (challengeId: string) => {
    const nextJoinedChallenges = joinedChallenges.includes(challengeId)
      ? joinedChallenges.filter((id) => id !== challengeId)
      : [...joinedChallenges, challengeId];

    setJoinedChallenges(nextJoinedChallenges);

    void persist({
      hasCompletedOnboarding,
      permissions,
      joinedChallenges: nextJoinedChallenges,
      trackedMetrics,
      notificationFeed,
      notificationPreferenceEnabled,
      pairedDesktopProfile,
    });
  };

  async function syncLiveSignals() {
    mergeLiveSignalState({
      status: 'syncing',
      notes: ['Syncing device signals...'],
    });
    try {
      const { metricPatch, signalState } = await collectDeviceSignalPatch(permissions);
      applyTodayMetrics((current) => ({ ...current, ...metricPatch }));
      mergeLiveSignalState(signalState);
      await syncAppUsageSignals();
    } catch {
      mergeLiveSignalState({
        syncedAt: new Date().toISOString(),
        status: 'error',
        notes: ['Live signal sync failed on this device.'],
      });
    }
  }

  async function refreshPermissionDiagnostics(
    requestIfNeeded = false,
    overridePermissions?: PermissionState,
  ) {
    const diagnostics = await loadPermissionDiagnostics(
      overridePermissions ?? permissions,
      requestIfNeeded,
    );
    setPermissionDiagnostics(diagnostics);
  }

  const updateTodayMetricPatch = (patch: Partial<DailyMetrics>) => {
    applyTodayMetrics((current) => ({ ...current, ...patch }));
  };

  const updateDeviceProfile = async (
    patch: Partial<DailyMetrics>,
    customizedKeys: Array<keyof DailyMetrics>,
  ) => {
    const nextProfile: DeviceProfile = {
      patch,
      customizedKeys,
    };
    setDeviceProfile(nextProfile);
    await saveDeviceProfile(nextProfile);
  };

  const updateSocialProfile = async (patch: Partial<LocalSocialProfile>) => {
    const nextProfile = {
      ...socialProfile,
      ...patch,
    };
    setSocialProfile(nextProfile);
    await saveLocalSocialProfile(nextProfile);
  };

  const buildDesktopSyncSignature = (payload: {
    profileId?: string;
    deviceProfile: DeviceProfile;
    historySnapshots: HistorySnapshot[];
    hasCompletedOnboarding: boolean;
    permissions: PermissionState;
    joinedChallenges: string[];
    trackedMetrics: MetricTrackingState;
  }) =>
    JSON.stringify({
      profileId: payload.profileId ?? null,
      deviceProfilePatch: payload.deviceProfile.patch,
      customizedKeys: payload.deviceProfile.customizedKeys,
      historyDates: payload.historySnapshots
        .slice(-30)
        .map((snapshot) => `${snapshot.metrics.date}:${snapshot.savedAt}`),
      hasCompletedOnboarding: payload.hasCompletedOnboarding,
      permissions: payload.permissions,
      joinedChallenges: payload.joinedChallenges,
      trackedMetrics: payload.trackedMetrics,
    });

  const syncSocialGraph = async () => {
    setSocialSyncStatus('syncing');

    try {
      const ensuredProfile = await ensureRemoteProfile(socialProfile);
      setSocialProfile(ensuredProfile);

      const sharedBadge =
        badges[0]?.title && badges[0]?.subtitle
          ? `${badges[0].title} ${badges[0].subtitle}`
          : 'Calm Leaf Bronze';

      await syncWeeklySnapshot({
        profile: ensuredProfile,
        breakdown: todayBreakdown,
        weeklyAverageScore,
        streakDays,
        sharedBadge,
      });

      await syncJoinedChallenges({
        profileId: ensuredProfile.id!,
        joinedChallengeIds: joinedChallenges,
        todayMetrics,
      });

      const socialState = await fetchSocialState(ensuredProfile);
      setRemoteFriends(socialState.friends);
      setRemoteLeaderboards(socialState.leaderboards);
      setRemoteJointChallenges(socialState.jointChallenges);
      setRemoteSocialEvents(socialState.socialEvents);
      setRemoteChallengeInvites(socialState.challengeInvites);
      setSocialSyncStatus('ready');
    } catch {
      setSocialSyncStatus('error');
    }
  };

  const ensureSocialProfile = async () => {
    const ensuredProfile = socialProfile.id
      ? socialProfile
      : await ensureRemoteProfile(socialProfile);

    if (socialProfile.id !== ensuredProfile.id) {
      setSocialProfile(ensuredProfile);
      await saveLocalSocialProfile(ensuredProfile);
    }

    return ensuredProfile;
  };

  const syncDesktopState = async () => {
    if (desktopSyncInFlightRef.current) {
      return;
    }

    desktopSyncInFlightRef.current = true;
    setDesktopSyncStatus('syncing');

    try {
      const ensuredProfile = socialProfile.id
        ? socialProfile
        : await ensureRemoteProfile(socialProfile);
      const nextSocialProfile =
        socialProfile.id === ensuredProfile.id ? socialProfile : ensuredProfile;

      if (socialProfile.id !== ensuredProfile.id) {
        setSocialProfile(ensuredProfile);
        await saveLocalSocialProfile(ensuredProfile);
      }

      const remoteState = await pullDesktopSyncState(ensuredProfile);
      const nextDeviceProfile = remoteState.deviceProfile ?? deviceProfile;
      const nextPermissions = remoteState.permissions ?? permissions;
      const nextHasCompletedOnboarding =
        remoteState.hasCompletedOnboarding ?? hasCompletedOnboarding;
      const nextJoinedChallenges = remoteState.joinedChallenges ?? joinedChallenges;
      const nextTrackedMetrics = remoteState.trackedMetrics
        ? {
            ...createDefaultTrackingState(),
            ...remoteState.trackedMetrics,
          }
        : trackedMetrics;
      let nextHistorySnapshots = historySnapshots;

      if (remoteState.deviceProfile) {
        setDeviceProfile(nextDeviceProfile);
        await saveDeviceProfile(nextDeviceProfile);
      }

      if (remoteState.permissions) {
        setPermissions(nextPermissions);
      }

      if (remoteState.hasCompletedOnboarding !== undefined) {
        setHasCompletedOnboarding(nextHasCompletedOnboarding);
      }

      if (remoteState.joinedChallenges) {
        setJoinedChallenges(nextJoinedChallenges);
      }

      if (remoteState.trackedMetrics) {
        setTrackedMetrics(nextTrackedMetrics);
      }

      if (remoteState.historySnapshots && remoteState.historySnapshots.length > 0) {
        const merged = [...historySnapshots];

        for (const snapshot of remoteState.historySnapshots) {
          const existingIndex = merged.findIndex(
            (item) => item.metrics.date === snapshot.metrics.date,
          );

          if (existingIndex >= 0) {
            merged[existingIndex] = snapshot;
          } else {
            merged.push(snapshot);
          }
        }

        nextHistorySnapshots = upsertTodaySnapshot(
          merged.sort((left, right) => left.metrics.date.localeCompare(right.metrics.date)),
          currentTodayMetrics,
        );
        setHistorySnapshots(nextHistorySnapshots);
        const latestSnapshot = [...nextHistorySnapshots].sort((left, right) =>
          right.metrics.date.localeCompare(left.metrics.date),
        )[0];
        if (latestSnapshot) {
          setCurrentTodayMetrics(latestSnapshot.metrics);
        }
        await saveHistorySnapshots(nextHistorySnapshots);
      }

      const nextSignature = buildDesktopSyncSignature({
        profileId: nextSocialProfile.id,
        deviceProfile: nextDeviceProfile,
        historySnapshots: nextHistorySnapshots,
        hasCompletedOnboarding: nextHasCompletedOnboarding,
        permissions: nextPermissions,
        joinedChallenges: nextJoinedChallenges,
        trackedMetrics: nextTrackedMetrics,
      });

      if (nextSignature !== lastDesktopSyncSignatureRef.current) {
        await pushDesktopSyncState({
          profile: nextSocialProfile,
          deviceProfile: nextDeviceProfile,
          historySnapshots: nextHistorySnapshots,
          hasCompletedOnboarding: nextHasCompletedOnboarding,
          permissions: nextPermissions,
          joinedChallenges: nextJoinedChallenges,
          trackedMetrics: nextTrackedMetrics,
        });
        lastDesktopSyncSignatureRef.current = nextSignature;
      }

      setDesktopSyncStatus('ready');
    } catch {
      setDesktopSyncStatus('error');
    } finally {
      desktopSyncInFlightRef.current = false;
    }
  };

  const addFriend = async (friendCode: string) => {
    if (!socialProfile.id) {
      await syncSocialGraph();
    }

    if (!socialProfile.id) {
      throw new Error('Profile is not ready yet.');
    }

    await addFriendByCode({
      profileId: socialProfile.id,
      friendCode,
    });

    await syncSocialGraph();
  };

  const pairDesktopByCode = async (friendCode: string) => {
    const normalizedCode = friendCode.trim().toUpperCase();

    if (!normalizedCode) {
      throw new Error('Desktop sync code is required.');
    }

    setDesktopSyncStatus('syncing');

    const remoteProfile = await lookupProfileByCode(normalizedCode);

    if (!remoteProfile?.id) {
      setDesktopSyncStatus('error');
      throw new Error(
        'That desktop code is not ready yet. Re-open co2-score.sasmaz.digital/web on the desktop, wait for the code to fully load, and try again.',
      );
    }
    const mobileProfile = await ensureSocialProfile();
    if (!mobileProfile.id) {
      setDesktopSyncStatus('error');
      throw new Error('Mobile profile is not ready yet.');
    }

    try {
      await upsertDesktopPairing({
        desktopProfileId: remoteProfile.id,
        mobileProfileId: mobileProfile.id,
      });
      setPairedDesktopProfile({
        profileId: remoteProfile.id,
        friendCode: remoteProfile.friendCode,
      });
      try {
        const snapshot = await fetchPairedDesktopTelemetryForMobile(mobileProfile.id);
        setDesktopTelemetrySnapshot(snapshot);
      } catch {
        setDesktopTelemetrySnapshot(null);
      }
      setDesktopSyncStatus('ready');
    } catch {
      setDesktopSyncStatus('error');
      throw new Error('The desktop profile was found, but the pairing request could not be saved.');
    }
  };

  const unpairDesktop = async () => {
    if (!pairedDesktopProfile?.profileId || !socialProfile.id) {
      setPairedDesktopProfile(null);
      setDesktopTelemetrySnapshot(null);
      setDesktopSyncStatus('idle');
      return;
    }

    setDesktopSyncStatus('syncing');

    try {
      await clearDesktopPairing({
        desktopProfileId: pairedDesktopProfile.profileId,
        mobileProfileId: socialProfile.id,
      });
      setPairedDesktopProfile(null);
      setDesktopTelemetrySnapshot(null);
      setDesktopSyncStatus('idle');
    } catch {
      setDesktopSyncStatus('error');
      throw new Error('Desktop pairing could not be removed.');
    }
  };

  const inviteToChallenge = async (
    challengeId: string | undefined,
    friendId: string,
    options?: {
      customTitle?: string;
      customTargetLabel?: string;
      customGroup?: ChallengeDefinition['group'];
      duration?: 'weekly' | 'monthly';
      challengeKey?: string;
    },
  ) => {
    const ensuredProfile = socialProfile.id
      ? socialProfile
      : await ensureRemoteProfile(socialProfile);
    const actorProfileId = ensuredProfile.id;

    if (!actorProfileId) {
      throw new Error('Profile is not ready yet.');
    }

    const resolvedKey = await inviteFriendToChallenge({
      actorProfileId,
      challengeId,
      friendId,
      customTitle: options?.customTitle,
      customTargetLabel: options?.customTargetLabel,
      customGroup: options?.customGroup,
      duration: options?.duration,
      challengeKey: options?.challengeKey,
    });

    await syncSocialGraph();
    return resolvedKey;
  };

  const acceptInvite = async (inviteId: string) => {
    await acceptChallengeInvite(inviteId);
    await syncSocialGraph();
  };

  const cancelInvite = async (inviteId: string) => {
    await cancelChallengeInvite(inviteId);
    await syncSocialGraph();
  };

  const markNotificationRead = (notificationId: string) => {
    setNotificationFeed((current) =>
      current.map((item) =>
        item.id === notificationId ? { ...item, read: true } : item,
      ),
    );
  };

  const setMetricTracked = (metricKey: keyof MetricTrackingState, tracked: boolean) => {
    setTrackedMetrics((current) => ({
      ...current,
      [metricKey]: tracked,
    }));
  };

  const setGroupTracked = (
    metricKeys: Array<keyof MetricTrackingState>,
    tracked: boolean,
  ) => {
    setTrackedMetrics((current) => {
      const next = { ...current };

      for (const key of metricKeys) {
        next[key] = tracked;
      }

      return next;
    });
  };

  const markAllNotificationsRead = () => {
    setNotificationFeed((current) =>
      current.map((item) => ({ ...item, read: true })),
    );
  };

  const resetLocalData = async () => {
    await AsyncStorage.multiRemove([
      STORAGE_KEY,
      'digital-carbon-footprint-score/history',
      'digital-carbon-footprint-score/device-profile',
      'digital-carbon-footprint-score/social-profile',
    ]);

    setHasCompletedOnboarding(false);
    setPermissions(defaultPermissions);
    setJoinedChallenges(['brightness-hero-week', 'eco-charger']);
    setLiveSignalState({
      syncedAt: null,
      status: 'idle',
      notes: ['Live signals have not been synced yet.'],
    });
    setHistorySnapshots([]);
    setCurrentTodayMetrics(createTodayMetricSeed());
    setPermissionDiagnostics([]);
    setDeviceProfile(defaultDeviceProfile);
    setSocialProfile(createLocalSocialProfileSeed());
    setPairedDesktopProfile(null);
    setDesktopTelemetrySnapshot(null);
    setSocialSyncStatus('idle');
    setDesktopSyncStatus('idle');
    setTrackedMetrics(createDefaultTrackingState());
    setNotificationFeed([]);
    setNotificationsEnabled(false);
    setNotificationPreferenceEnabledState(true);
    setRemoteFriends(null);
    setRemoteLeaderboards(null);
    setRemoteJointChallenges(null);
    setRemoteSocialEvents(null);
    setRemoteChallengeInvites(null);
    lastDesktopSyncSignatureRef.current = null;
  };

  const desktopTelemetryMetricPatch = useMemo<Partial<DailyMetrics>>(() => {
    if (!desktopTelemetrySnapshot) {
      return {
        desktopWebBrowsingTime: 0,
        desktopVideoStreamingTime: 0,
        desktopPageLoads: 0,
        desktopDataTransferMb: 0,
      };
    }

    return {
      desktopWebBrowsingTime: Math.round(desktopTelemetrySnapshot.webBrowsingSeconds / 60),
      desktopVideoStreamingTime: Math.round(
        desktopTelemetrySnapshot.weightedVideoSeconds / 60,
      ),
      desktopPageLoads: desktopTelemetrySnapshot.pageLoadCount,
      desktopDataTransferMb: Number(
        (desktopTelemetrySnapshot.dataTransferBytes / (1024 * 1024)).toFixed(2),
      ),
    };
  }, [desktopTelemetrySnapshot]);

  const todayMetrics = useMemo(
    () =>
      applyTrackedMetrics(
        {
          ...currentTodayMetrics,
          ...desktopTelemetryMetricPatch,
          ...deriveMetricBaselines({
            currentMetrics: currentTodayMetrics,
            historySnapshots,
          }),
        },
        trackedMetrics,
      ),
      [currentTodayMetrics, desktopTelemetryMetricPatch, historySnapshots, trackedMetrics],
    );

  const todayBreakdown = useMemo(
    () => evaluateCarbonScore(todayMetrics),
    [todayMetrics],
  );

  const collectorCapabilities = useMemo(
    () =>
      buildCollectorCapabilities({
        diagnostics: permissionDiagnostics,
        liveSignalState,
        userConfirmedKeys: deviceProfile.customizedKeys,
      }),
    [deviceProfile.customizedKeys, liveSignalState, permissionDiagnostics],
  );

  const breakdownHistory = useMemo(
    () => buildHistoryBreakdowns(historySnapshots),
    [historySnapshots],
  );

  const currentLeaderboards = useMemo(
    () => ({
      friends: remoteLeaderboards?.friends ?? getLeaderboardByCohort('friends'),
      city: remoteLeaderboards?.city ?? getLeaderboardByCohort('city'),
      regional: remoteLeaderboards?.regional ?? getLeaderboardByCohort('regional'),
      country: remoteLeaderboards?.country ?? getLeaderboardByCohort('country'),
      global: remoteLeaderboards?.global ?? getLeaderboardByCohort('global'),
    }),
    [remoteLeaderboards],
  );

  const weeklyAverageScore = useMemo(
    () => {
      const lastSeven = breakdownHistory.slice(-7);
      if (lastSeven.length === 0) {
        return todayBreakdown.score;
      }

      return Math.round(
        lastSeven.reduce((sum, item) => sum + item.breakdown.score, 0) /
          lastSeven.length,
      );
    },
    [breakdownHistory, todayBreakdown.score],
  );

  const carbonPoints = useMemo(
    () =>
      todayBreakdown.score * 12 +
      todayBreakdown.topPositive.length * 40 +
      joinedChallenges.length * 25,
    [joinedChallenges.length, todayBreakdown.score, todayBreakdown.topPositive.length],
  );

  const streakDays = useMemo(
    () => {
      let streak = 0;
      const reversed = [...breakdownHistory].reverse();

      for (const item of reversed) {
        if (item.breakdown.score >= weeklyAverageScore) {
          streak += 1;
        } else {
          break;
        }
      }

      return streak;
    },
    [breakdownHistory, weeklyAverageScore],
  );

  const badges = useMemo(
    () => createBadges().filter((badge) => badge.unlocked(todayBreakdown)),
    [todayBreakdown],
  );

  useEffect(() => {
    const nextFeed = buildNotificationFeed({
      availableChallenges: challenges,
      breakdown: todayBreakdown,
      existing: notificationFeed,
      joinedChallenges,
      leaderboards: {
        regional: currentLeaderboards.regional,
        global: currentLeaderboards.global,
      },
      socialEvents: remoteSocialEvents ?? [],
      unlockedBadges: badges,
      weeklyAverageScore,
    });
    if (JSON.stringify(nextFeed) !== JSON.stringify(notificationFeed)) {
      setNotificationFeed(nextFeed);
    }

    if (permissions.notifications && notificationPreferenceEnabled) {
      const notificationSignature = nextFeed
        .filter((item) => !item.delivered && !item.read)
        .map((item) => item.ruleId)
        .sort()
        .join('|');

      if (!notificationSignature || notificationSignature === lastNotificationSyncSignatureRef.current) {
        return;
      }

      lastNotificationSyncSignatureRef.current = notificationSignature;
      void syncLocalNotifications(nextFeed).then(({ enabled, feed }) => {
        setNotificationsEnabled(enabled);
        if (JSON.stringify(feed) !== JSON.stringify(nextFeed)) {
          setNotificationFeed(feed);
        }
      });
    } else {
      setNotificationsEnabled(false);
    }
  }, [
    badges,
    currentLeaderboards.global,
    currentLeaderboards.regional,
    joinedChallenges,
    notificationFeed,
    notificationPreferenceEnabled,
    permissions.notifications,
    remoteSocialEvents,
    todayBreakdown,
    weeklyAverageScore,
  ]);

  const setNotificationPreferenceEnabled = (enabled: boolean) => {
    setNotificationPreferenceEnabledState(enabled);
    if (!enabled) {
      setNotificationsEnabled(false);
    }
  };

  useEffect(() => {
    if (!ready || !hasCompletedOnboarding || socialSyncStatus === 'syncing') {
      return;
    }

    void syncSocialGraph();
  }, [
    badges,
    hasCompletedOnboarding,
    joinedChallenges,
    ready,
    socialProfile.displayName,
    socialProfile.city,
    socialProfile.friendCode,
    socialProfile.country,
    socialProfile.region,
    socialSyncStatus,
    streakDays,
    todayBreakdown.score,
    weeklyAverageScore,
  ]);

  useEffect(() => {
    if (!ready || !hasCompletedOnboarding || socialSyncStatus !== 'ready') {
      return;
    }

    const nextSignature = buildDesktopSyncSignature({
      profileId: socialProfile.id,
      deviceProfile,
      historySnapshots,
      hasCompletedOnboarding,
      permissions,
      joinedChallenges,
      trackedMetrics,
    });

    if (nextSignature === lastDesktopSyncSignatureRef.current) {
      return;
    }

    void syncDesktopState();
  }, [
    socialProfile.id,
    deviceProfile,
    hasCompletedOnboarding,
    historySnapshots,
    joinedChallenges,
    permissions,
    ready,
    socialSyncStatus,
    trackedMetrics,
  ]);

  useEffect(() => {
    if (!ready || Platform.OS !== 'web' || !socialProfile.id) {
      return;
    }

    const pathname =
      typeof window === 'undefined' ? '' : window.location.pathname.toLowerCase();

    if (pathname.startsWith('/web')) {
      return;
    }

    void syncDesktopState();
  }, [ready, socialProfile.id]);

  useEffect(() => {
    if (!ready || Platform.OS === 'web' || !socialProfile.id || !pairedDesktopProfile) {
      return;
    }

    let active = true;

    const refreshDesktopTelemetry = async () => {
      try {
        const snapshot = await fetchPairedDesktopTelemetryForMobile(socialProfile.id!);
        if (active) {
          setDesktopTelemetrySnapshot(snapshot);
        }
      } catch {
        if (active) {
          setDesktopTelemetrySnapshot(null);
        }
      }
    };

    void refreshDesktopTelemetry();
    const intervalId = setInterval(() => {
      void refreshDesktopTelemetry();
    }, 60_000);

    return () => {
      active = false;
      clearInterval(intervalId);
    };
  }, [pairedDesktopProfile, ready, socialProfile.id]);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      hasCompletedOnboarding,
      permissions,
      breakdownHistory,
      todayBreakdown,
      todayMetrics,
      liveSignalState,
      permissionDiagnostics,
      collectorCapabilities,
      deviceProfile,
      socialProfile,
      pairedDesktopProfile,
      desktopTelemetrySnapshot,
      socialSyncStatus,
      desktopSyncStatus,
      trackedMetrics,
      notificationFeed,
      notificationsEnabled,
      notificationPreferenceEnabled,
      weeklyAverageScore,
      carbonPoints,
      streakDays,
      joinedChallenges,
      availableChallenges: challenges,
      badges,
      friends: remoteFriends ?? getLeaderboardByCohort('friends'),
      leaderboards: {
        friends:
          remoteLeaderboards?.friends ?? getLeaderboardByCohort('friends'),
        city:
          remoteLeaderboards?.city ?? getLeaderboardByCohort('city'),
        regional:
          remoteLeaderboards?.regional ?? getLeaderboardByCohort('regional'),
        country:
          remoteLeaderboards?.country ?? getLeaderboardByCohort('country'),
        global:
          remoteLeaderboards?.global ?? getLeaderboardByCohort('global'),
      },
      jointChallenges: remoteJointChallenges ?? jointChallenges,
      challengeInvites: remoteChallengeInvites ?? [],
      completeOnboarding,
      toggleChallenge,
      syncLiveSignals,
      refreshPermissionDiagnostics,
      updateTodayMetricPatch,
      updateDeviceProfile,
      syncSocialGraph,
      ensureSocialProfile,
      syncDesktopState,
      unpairDesktop,
      updateSocialProfile,
      setMetricTracked,
      setGroupTracked,
      addFriend,
      inviteToChallenge,
      acceptInvite,
      cancelInvite,
      pairDesktopByCode,
      setNotificationPreferenceEnabled,
      markNotificationRead,
      markAllNotificationsRead,
      resetLocalData,
    }),
    [
      badges,
      carbonPoints,
      hasCompletedOnboarding,
      joinedChallenges,
      liveSignalState,
      permissionDiagnostics,
      collectorCapabilities,
      deviceProfile,
      socialProfile,
      pairedDesktopProfile,
      desktopTelemetrySnapshot,
      socialSyncStatus,
      desktopSyncStatus,
      trackedMetrics,
      notificationFeed,
      notificationsEnabled,
      notificationPreferenceEnabled,
      inviteToChallenge,
      markAllNotificationsRead,
      resetLocalData,
      setGroupTracked,
      setMetricTracked,
      permissions,
      ready,
      remoteFriends,
      remoteChallengeInvites,
      remoteJointChallenges,
      remoteLeaderboards,
      streakDays,
      todayBreakdown,
      todayMetrics,
      weeklyAverageScore,
      acceptInvite,
      cancelInvite,
      ensureSocialProfile,
      pairDesktopByCode,
      unpairDesktop,
      setNotificationPreferenceEnabled,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useAppContext = () => {
  const context = useContext(AppContext);

  if (!context) {
    throw new Error('useAppContext must be used inside AppProvider');
  }

  return context;
};
