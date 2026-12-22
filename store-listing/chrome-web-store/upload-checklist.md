# Chrome Web Store Upload Checklist

## Package to upload
- `dist/CO2-Score-Chrome-0.1.4.zip`

## Files now included in the extension package
- `manifest.json`
- `background.js`
- `content.js`
- `popup.html`
- `popup.css`
- `popup.js`
- `icon-16.png`
- `icon-32.png`
- `icon-48.png`
- `icon-128.png`

## Dashboard fields to prepare
- store name
- short description
- full description
- category
- language
- screenshots
- privacy disclosures
- support contact
- homepage URL: `https://co2-score.sasmaz.digital`
- support URL: `https://co2-score.sasmaz.digital/support`

## Screenshot ideas
- pairing flow on `co2-score.sasmaz.digital/web`
- popup showing connected status
- popup showing synced telemetry values

## Generated image assets
- `store-listing/chrome-web-store/assets/screenshot-01-pairing.png`
- `store-listing/chrome-web-store/assets/screenshot-02-extension-popup.png`
- `store-listing/chrome-web-store/assets/screenshot-03-desktop-insights.png`
- `store-listing/chrome-web-store/assets/small-promo-440x280.png`
- `store-listing/chrome-web-store/assets/marquee-promo-1400x560.png`

## Minimum icon asset checks
- 128x128 store icon
- clean square icon without cropped edges
- consistent branding with mobile app icon

## Review-sensitive permissions in this extension
- `webNavigation`
- `storage` and `alarms`
- all `http` and `https` page matches in `content_scripts`
- the specific Supabase project origin for paired sync

Be ready to explain in the dashboard that these permissions are used only to measure browsing telemetry, detect page loads, estimate transfer volume, and sync paired desktop activity into the user's Digital Carbon Footprint Score profile.
