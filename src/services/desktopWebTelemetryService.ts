export interface DesktopWebTelemetryState {
  lastUpdatedAt: string | null;
  trackingStartedAt: string | null;
  webBrowsingSeconds: number;
  weightedVideoSeconds: number;
  pageLoadCount: number;
  dataTransferBytes: number;
  websiteCategoryTime: Record<string, number>;
}

const STORAGE_KEY = 'digital-carbon-footprint-score/desktop-web-telemetry';

const defaultState = (): DesktopWebTelemetryState => ({
  lastUpdatedAt: null,
  trackingStartedAt: null,
  webBrowsingSeconds: 0,
  weightedVideoSeconds: 0,
  pageLoadCount: 0,
  dataTransferBytes: 0,
  websiteCategoryTime: {},
});

const isBrowser = () =>
  typeof window !== 'undefined' &&
  typeof document !== 'undefined' &&
  typeof localStorage !== 'undefined';

const safeParse = (value: string | null) => {
  if (!value) {
    return defaultState();
  }

  try {
    const parsed = JSON.parse(value) as Partial<DesktopWebTelemetryState>;
    return {
      ...defaultState(),
      ...parsed,
      websiteCategoryTime: parsed.websiteCategoryTime ?? {},
    };
  } catch {
    return defaultState();
  }
};

export const loadDesktopWebTelemetryState = (): DesktopWebTelemetryState => {
  if (!isBrowser()) {
    return defaultState();
  }

  return safeParse(localStorage.getItem(STORAGE_KEY));
};

export const saveDesktopWebTelemetryState = (state: DesktopWebTelemetryState) => {
  if (!isBrowser()) {
    return;
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
};

export const resetDesktopWebTelemetryState = () => {
  saveDesktopWebTelemetryState(defaultState());
};

const getCurrentCategory = () => {
  if (!isBrowser()) {
    return 'unknown';
  }

  const pathname = window.location.pathname.toLowerCase();

  if (pathname === '/' || pathname === '') {
    return 'landing';
  }

  if (pathname.startsWith('/web') || pathname.startsWith('/sync')) {
    return 'pairing';
  }

  if (
    pathname.startsWith('/privacy') ||
    pathname.startsWith('/terms') ||
    pathname.startsWith('/legal') ||
    pathname.startsWith('/delete-account') ||
    pathname.startsWith('/data-deletion')
  ) {
    return 'legal';
  }

  return 'other';
};

const getVisiblePlayingVideos = () =>
  Array.from(document.getElementsByTagName('video')).filter(
    (video) => !video.paused && !video.ended && video.readyState >= 2,
  );

const getResolutionFactor = (video: HTMLVideoElement) => {
  const height = video.videoHeight || 0;

  if (height >= 1440) {
    return 1.8;
  }

  if (height >= 1080) {
    return 1.4;
  }

  if (height >= 720) {
    return 1.1;
  }

  return 0.8;
};

const createPerformanceEntryKey = (entry: PerformanceEntry) =>
  `${entry.name}:${entry.entryType}:${entry.startTime}`;

export const startDesktopWebTelemetryCollection = (
  onUpdate?: (state: DesktopWebTelemetryState) => void,
) => {
  if (!isBrowser()) {
    return () => undefined;
  }

  let current = loadDesktopWebTelemetryState();
  const seenPerformanceEntries = new Set<string>();
  let lastFocusState = document.visibilityState === 'visible' && document.hasFocus();

  current = {
    ...current,
    trackingStartedAt: current.trackingStartedAt ?? new Date().toISOString(),
    pageLoadCount: current.pageLoadCount + 1,
    lastUpdatedAt: new Date().toISOString(),
  };
  saveDesktopWebTelemetryState(current);
  onUpdate?.(current);

  const updateState = (
    patch: Partial<DesktopWebTelemetryState> | ((state: DesktopWebTelemetryState) => DesktopWebTelemetryState),
  ) => {
    current = typeof patch === 'function' ? patch(current) : { ...current, ...patch };
    current.lastUpdatedAt = new Date().toISOString();
    saveDesktopWebTelemetryState(current);
    onUpdate?.(current);
  };

  const secondInterval = window.setInterval(() => {
    const isFocused = document.visibilityState === 'visible' && document.hasFocus();
    lastFocusState = isFocused;

    if (!isFocused) {
      return;
    }

    const category = getCurrentCategory();
    const playingVideos = getVisiblePlayingVideos();
    const weightedVideoSeconds = playingVideos.reduce(
      (sum, video) => sum + getResolutionFactor(video),
      0,
    );

    updateState((state) => ({
      ...state,
      webBrowsingSeconds: state.webBrowsingSeconds + 1,
      weightedVideoSeconds: state.weightedVideoSeconds + weightedVideoSeconds,
      websiteCategoryTime: {
        ...state.websiteCategoryTime,
        [category]: (state.websiteCategoryTime[category] ?? 0) + 1,
      },
    }));
  }, 1000);

  const transferInterval = window.setInterval(() => {
    const entries = [
      ...performance.getEntriesByType('navigation'),
      ...performance.getEntriesByType('resource'),
    ];

    let transferBytes = 0;

    for (const entry of entries) {
      const key = createPerformanceEntryKey(entry);

      if (seenPerformanceEntries.has(key)) {
        continue;
      }

      seenPerformanceEntries.add(key);
      const candidate = entry as PerformanceResourceTiming;
      transferBytes += candidate.transferSize ?? 0;
    }

    if (transferBytes <= 0) {
      return;
    }

    updateState((state) => ({
      ...state,
      dataTransferBytes: state.dataTransferBytes + transferBytes,
    }));
  }, 5000);

  const handleVisibilityChange = () => {
    const isFocused = document.visibilityState === 'visible' && document.hasFocus();

    if (isFocused === lastFocusState) {
      return;
    }

    lastFocusState = isFocused;
    updateState((state) => ({ ...state }));
  };

  window.addEventListener('focus', handleVisibilityChange);
  window.addEventListener('blur', handleVisibilityChange);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return () => {
    window.clearInterval(secondInterval);
    window.clearInterval(transferInterval);
    window.removeEventListener('focus', handleVisibilityChange);
    window.removeEventListener('blur', handleVisibilityChange);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  };
};
