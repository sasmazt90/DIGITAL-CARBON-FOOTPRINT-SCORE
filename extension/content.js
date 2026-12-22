const SYNC_ORIGINS = new Set([
  'https://co2-score.sasmaz.digital',
]);
const isSyncPath = (path) => /^\/(?:web|sync)\/?$/.test(path);
const SYNC_DATA_ATTR = 'dcfsDesktopSyncCode';
const seenPerformanceEntries = new Set();

const getWeightedVideoSeconds = () =>
  Array.from(document.getElementsByTagName('video'))
    .filter((video) => !video.paused && !video.ended && video.readyState >= 2)
    .reduce((sum, video) => {
      const height = video.videoHeight || 0;

      if (height >= 1440) {
        return sum + 1.8;
      }

      if (height >= 1080) {
        return sum + 1.4;
      }

      if (height >= 720) {
        return sum + 1.1;
      }

      return sum + 0.8;
    }, 0);

const collectTransferBytes = () => {
  const entries = [
    ...performance.getEntriesByType('navigation'),
    ...performance.getEntriesByType('resource'),
  ];

  let transferBytes = 0;

  for (const entry of entries) {
    const key = `${entry.name}:${entry.entryType}:${entry.startTime}`;
    if (seenPerformanceEntries.has(key)) {
      continue;
    }

    seenPerformanceEntries.add(key);
    transferBytes += entry.transferSize ?? 0;
  }

  return transferBytes;
};

const sendMessage = (message) => {
  try {
    chrome.runtime.sendMessage(message, () => {
      void chrome.runtime.lastError;
    });
  } catch {
    // Ignore runtime disconnects on unsupported pages.
  }
};

const publishDesktopCodeFromPage = () => {
  if (!SYNC_ORIGINS.has(window.location.origin) || !isSyncPath(window.location.pathname)) {
    return;
  }

  const desktopCode = document.documentElement.dataset[SYNC_DATA_ATTR];
  if (!desktopCode) {
    return;
  }

  sendMessage({
    type: 'SET_DESKTOP_CODE',
    desktopCode,
  });
};

const syncObserver = new MutationObserver(() => {
  publishDesktopCodeFromPage();
});

publishDesktopCodeFromPage();
syncObserver.observe(document.documentElement, {
  attributes: true,
  attributeFilter: [`data-${SYNC_DATA_ATTR.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`],
});

window.setInterval(() => {
  if (document.visibilityState !== 'visible' || !document.hasFocus()) {
    return;
  }

  sendMessage({
    type: 'ACTIVE_HEARTBEAT',
    url: window.location.href,
    weightedVideoSeconds: getWeightedVideoSeconds(),
  });
}, 1000);

window.setInterval(() => {
  const transferBytes = collectTransferBytes();
  if (transferBytes <= 0) {
    return;
  }

  sendMessage({
    type: 'TRANSFER_DELTA',
    transferBytes,
  });
}, 5000);
