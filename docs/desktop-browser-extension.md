# Desktop Browser Extension

This extension keeps collecting desktop browser telemetry for Digital Carbon Footprint Score after the `/web` tab is closed.

## Current scope

- Web browsing time
- Video streaming time
- Page load count
- Data transfer estimate
- Category score input by URL/domain

## How to load it locally

1. Open Chrome and go to `chrome://extensions`
2. Turn on `Developer mode`
3. Click `Load unpacked`
4. Select the repo's `extension` folder

## Pairing flow

1. Open `https://co2-score.sasmaz.digital/web`
2. Install and enable the extension
3. The extension reads the desktop code from the sync page or you can paste the same code into the extension popup
4. In the mobile app, pair by scanning the QR code or entering the code manually
5. Once the app creates the pairing, the extension keeps syncing desktop telemetry in the background

## Important limitation

The extension can keep working after the sync page is closed, but not after the whole browser is fully shut down. If you need tracking outside the browser lifecycle, the next step would be a native desktop agent.
