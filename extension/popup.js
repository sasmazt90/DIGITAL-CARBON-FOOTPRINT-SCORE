const statusEl = document.getElementById('pairing-status');
const lastSyncEl = document.getElementById('last-sync');
const pageLoadsEl = document.getElementById('page-loads');
const browsingTimeEl = document.getElementById('browsing-time');
const videoTimeEl = document.getElementById('video-time');
const dataTransferEl = document.getElementById('data-transfer');
const desktopCodeInput = document.getElementById('desktop-code');
const clearButton = document.getElementById('clear-code');
const openPairingPageButton = document.getElementById('open-pairing-page');

const formatMinutes = (seconds) => `${Math.round((seconds ?? 0) / 60)} min`;
const formatMegabytes = (bytes) => `${((bytes ?? 0) / (1024 * 1024)).toFixed(2)} MB`;

const formatStatus = (value) => {
  switch (value) {
    case 'paired':
      return 'Paired';
    case 'waiting':
      return 'Waiting';
    case 'error':
      return 'Error';
    case 'idle':
    default:
      return 'Idle';
  }
};

const refresh = () => {
  chrome.runtime.sendMessage({ type: 'GET_EXTENSION_STATE' }, (response) => {
    if (!response?.ok || !response.state) {
      return;
    }

    const state = response.state;
    desktopCodeInput.value = state.desktopCode ?? '';
    statusEl.textContent = formatStatus(state.pairingStatus);
    document.getElementById('pairing-help').hidden = !state.desktopCode;
    lastSyncEl.textContent = state.lastSyncAt
      ? new Date(state.lastSyncAt).toLocaleString()
      : 'Not yet';
    pageLoadsEl.textContent = `${state.telemetry?.pageLoadCount ?? 0}`;
    browsingTimeEl.textContent = formatMinutes(state.telemetry?.webBrowsingSeconds);
    videoTimeEl.textContent = formatMinutes(state.telemetry?.weightedVideoSeconds);
    dataTransferEl.textContent = formatMegabytes(state.telemetry?.dataTransferBytes);
  });
};

clearButton.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'CLEAR_DESKTOP_CODE' }, () => refresh());
});

openPairingPageButton.addEventListener('click', () => {
  chrome.tabs.create({ url: 'https://co2-score.sasmaz.digital/web' });
});

refresh();
