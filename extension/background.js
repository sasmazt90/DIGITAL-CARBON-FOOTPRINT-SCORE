const SUPABASE_URL = 'https://jbgzyvgiespdwllohgfl.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_kjxLU6g5QYhhDvCV2Ah5Ig_NsW7fEuG';
const STORAGE_KEY = 'dcfs-extension-state';
const SYNC_ALARM = 'dcfs-desktop-telemetry-sync';
const PAIRING_ALARM = 'dcfs-desktop-pairing-refresh';

const defaultTelemetry = () => ({
  snapshotDate: new Date().toISOString().slice(0, 10),
  trackingStartedAt: null,
  lastUpdatedAt: null,
  webBrowsingSeconds: 0,
  weightedVideoSeconds: 0,
  pageLoadCount: 0,
  dataTransferBytes: 0,
  websiteCategoryTime: {},
});

const defaultState = () => ({
  desktopCode: null,
  desktopProfileId: null,
  pairingStatus: 'idle',
  pairingUpdatedAt: null,
  lastSyncAt: null,
  telemetry: defaultTelemetry(),
});

const getState = async () => {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  return {
    ...defaultState(),
    ...(stored[STORAGE_KEY] ?? {}),
    telemetry: {
      ...defaultTelemetry(),
      ...(stored[STORAGE_KEY]?.telemetry ?? {}),
      websiteCategoryTime:
        stored[STORAGE_KEY]?.telemetry?.websiteCategoryTime ?? {},
    },
  };
};

const setState = async (nextState) => {
  await chrome.storage.local.set({
    [STORAGE_KEY]: nextState,
  });
};

const todayIso = () => new Date().toISOString().slice(0, 10);

const ensureTodayTelemetry = (telemetry) => {
  if (telemetry.snapshotDate === todayIso()) {
    return telemetry;
  }

  return defaultTelemetry();
};

const deriveCategoryFromUrl = (url) => {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    const pathname = parsed.pathname.toLowerCase();

    if (
      host.includes('youtube') ||
      host.includes('netflix') ||
      host.includes('vimeo') ||
      host.includes('twitch') ||
      host.includes('primevideo') ||
      host.includes('disneyplus')
    ) {
      return 'streaming';
    }

    if (
      host.includes('facebook') ||
      host.includes('instagram') ||
      host.includes('x.com') ||
      host.includes('twitter') ||
      host.includes('tiktok') ||
      host.includes('reddit')
    ) {
      return 'social';
    }

    if (
      host.includes('slack') ||
      host.includes('teams') ||
      host.includes('zoom') ||
      host.includes('meet.google')
    ) {
      return 'communication';
    }

    if (
      host.includes('github') ||
      host.includes('notion') ||
      host.includes('figma') ||
      host.includes('docs.google') ||
      host.includes('sheets.google')
    ) {
      return 'work';
    }

    if (
      host.includes('store') ||
      host.includes('amazon') ||
      host.includes('etsy') ||
      host.includes('shop')
    ) {
      return 'shopping';
    }

    if (
      host.includes('news') ||
      host.includes('cnn') ||
      host.includes('bbc') ||
      host.includes('nytimes')
    ) {
      return 'news';
    }

    if (
      host.includes('steam') ||
      host.includes('epicgames') ||
      host.includes('roblox')
    ) {
      return 'gaming';
    }

    if (parsed.origin === 'https://co2-score.sasmaz.digital' && /^\/(?:web|sync)\/?$/.test(pathname)) {
      return 'pairing';
    }

    return 'other';
  } catch {
    return 'other';
  }
};

const updateTelemetry = async (updater) => {
  const state = await getState();
  const nextTelemetry = updater(ensureTodayTelemetry(state.telemetry));
  await setState({
    ...state,
    telemetry: {
      ...nextTelemetry,
      snapshotDate: todayIso(),
      trackingStartedAt:
        nextTelemetry.trackingStartedAt ?? state.telemetry.trackingStartedAt ?? new Date().toISOString(),
      lastUpdatedAt: new Date().toISOString(),
    },
  });
};

const supabaseHeaders = () => ({
  apikey: SUPABASE_PUBLISHABLE_KEY,
  Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
  'Content-Type': 'application/json',
});

const fetchDesktopProfileByCode = async (desktopCode) => {
  const url =
    `${SUPABASE_URL}/rest/v1/profiles` +
    `?select=id,friend_code&friend_code=eq.${encodeURIComponent(desktopCode)}&limit=1`;

  const response = await fetch(url, {
    headers: supabaseHeaders(),
  });

  if (!response.ok) {
    throw new Error('Profile lookup failed.');
  }

  const rows = await response.json();
  return rows[0] ?? null;
};

const fetchActivePairing = async (desktopProfileId) => {
  const url =
    `${SUPABASE_URL}/rest/v1/desktop_pairings` +
    `?select=desktop_profile_id,mobile_profile_id,status,updated_at` +
    `&desktop_profile_id=eq.${desktopProfileId}` +
    `&status=eq.active&order=updated_at.desc&limit=1`;

  const response = await fetch(url, {
    headers: supabaseHeaders(),
  });

  if (!response.ok) {
    throw new Error('Pairing lookup failed.');
  }

  const rows = await response.json();
  return rows[0] ?? null;
};

const pushTelemetrySnapshot = async (desktopProfileId, telemetry) => {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/desktop_telemetry_daily`, {
    method: 'POST',
    headers: {
      ...supabaseHeaders(),
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify([
      {
        desktop_profile_id: desktopProfileId,
        snapshot_date: telemetry.snapshotDate,
        web_browsing_seconds: telemetry.webBrowsingSeconds,
        weighted_video_seconds: telemetry.weightedVideoSeconds,
        page_load_count: telemetry.pageLoadCount,
        data_transfer_bytes: telemetry.dataTransferBytes,
        website_category_time: telemetry.websiteCategoryTime,
      },
    ]),
  });

  if (!response.ok) {
    throw new Error('Telemetry sync failed.');
  }
};

const connectDesktopCode = async (desktopCode) => {
  const normalizedCode = (desktopCode ?? '').trim().toUpperCase();
  if (!normalizedCode) {
    return;
  }

  const profile = await fetchDesktopProfileByCode(normalizedCode);
  if (!profile?.id) {
    throw new Error('Desktop code could not be resolved.');
  }

  const state = await getState();
  await setState({
    ...state,
    desktopCode: normalizedCode,
    desktopProfileId: profile.id,
    pairingStatus: 'waiting',
    pairingUpdatedAt: new Date().toISOString(),
  });

  await refreshPairingStatus();
};

const clearDesktopConnection = async () => {
  const state = await getState();
  await setState({
    ...state,
    desktopCode: null,
    desktopProfileId: null,
    pairingStatus: 'idle',
    pairingUpdatedAt: new Date().toISOString(),
  });
};

const refreshPairingStatus = async () => {
  const state = await getState();
  if (!state.desktopProfileId) {
    return;
  }

  try {
    const pairing = await fetchActivePairing(state.desktopProfileId);
    await setState({
      ...state,
      pairingStatus: pairing ? 'paired' : 'waiting',
      pairingUpdatedAt: new Date().toISOString(),
    });
  } catch {
    await setState({
      ...state,
      pairingStatus: 'error',
      pairingUpdatedAt: new Date().toISOString(),
    });
  }
};

const syncTelemetryIfPaired = async () => {
  const state = await getState();
  if (!state.desktopProfileId) {
    return;
  }

  await refreshPairingStatus();

  const refreshed = await getState();
  if (refreshed.pairingStatus !== 'paired') {
    return;
  }

  await pushTelemetrySnapshot(refreshed.desktopProfileId, ensureTodayTelemetry(refreshed.telemetry));
  await setState({
    ...refreshed,
    lastSyncAt: new Date().toISOString(),
  });
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(SYNC_ALARM, { periodInMinutes: 60 });
  chrome.alarms.create(PAIRING_ALARM, { periodInMinutes: 1 });
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(SYNC_ALARM, { periodInMinutes: 60 });
  chrome.alarms.create(PAIRING_ALARM, { periodInMinutes: 1 });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === SYNC_ALARM) {
    void syncTelemetryIfPaired();
  }

  if (alarm.name === PAIRING_ALARM) {
    void refreshPairingStatus();
  }
});

chrome.webNavigation.onCompleted.addListener((details) => {
  if (details.frameId !== 0 || !details.url.startsWith('http')) {
    return;
  }

  void updateTelemetry((telemetry) => ({
    ...telemetry,
    pageLoadCount: telemetry.pageLoadCount + 1,
  }));
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const run = async () => {
    if (message?.type === 'SET_DESKTOP_CODE') {
      let senderUrl;
      try {
        senderUrl = new URL(_sender?.url ?? '');
      } catch {
        sendResponse({ ok: false });
        return;
      }
      if (senderUrl.origin !== 'https://co2-score.sasmaz.digital'
          || !/^\/(?:web|sync)\/?$/.test(senderUrl.pathname) || _sender.frameId !== 0) {
        sendResponse({ ok: false });
        return;
      }
      const state = await getState();
      const incomingCode = (message.desktopCode ?? '').trim().toUpperCase();
      // A new browser origin can mint a different code. Keep the existing pairing;
      // an intentional switch still requires Reset in the extension.
      if (state.desktopCode && state.desktopCode !== incomingCode) {
        sendResponse({ ok: true, retainedCurrentPairing: true });
        return;
      }
      if (state.desktopCode === incomingCode && state.desktopProfileId) {
        sendResponse({ ok: true });
        return;
      }
      await connectDesktopCode(incomingCode);
      sendResponse({ ok: true });
      return;
    }

    if (message?.type === 'CLEAR_DESKTOP_CODE') {
      await clearDesktopConnection();
      sendResponse({ ok: true });
      return;
    }

    if (message?.type === 'ACTIVE_HEARTBEAT') {
      const category = deriveCategoryFromUrl(message.url);
      await updateTelemetry((telemetry) => ({
        ...telemetry,
        webBrowsingSeconds: telemetry.webBrowsingSeconds + 1,
        weightedVideoSeconds:
          telemetry.weightedVideoSeconds + (message.weightedVideoSeconds ?? 0),
        websiteCategoryTime: {
          ...telemetry.websiteCategoryTime,
          [category]: (telemetry.websiteCategoryTime[category] ?? 0) + 1,
        },
      }));
      sendResponse({ ok: true });
      return;
    }

    if (message?.type === 'TRANSFER_DELTA') {
      await updateTelemetry((telemetry) => ({
        ...telemetry,
        dataTransferBytes:
          telemetry.dataTransferBytes + Math.max(0, message.transferBytes ?? 0),
      }));
      sendResponse({ ok: true });
      return;
    }

    if (message?.type === 'GET_EXTENSION_STATE') {
      sendResponse({ ok: true, state: await getState() });
      return;
    }

    if (message?.type === 'SYNC_NOW') {
      await syncTelemetryIfPaired();
      sendResponse({ ok: true, state: await getState() });
      return;
    }

    sendResponse({ ok: false });
  };

  void run().catch(async (error) => {
    const state = await getState();
    await setState({
      ...state,
      pairingStatus: 'error',
      pairingUpdatedAt: new Date().toISOString(),
    });
    sendResponse({ ok: false, error: error instanceof Error ? error.message : 'Unknown error' });
  });

  return true;
});
