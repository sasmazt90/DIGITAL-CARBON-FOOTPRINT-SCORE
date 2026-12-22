# Digital Carbon Footprint Score

Calm x EcoFusion mobile app for iOS and Android, built with Expo + React Native.

## Store pairing check

Run `node scripts/check-store-pairing.cjs` to exercise the mobile code reader, pairing write and Chrome worker in memory. The test makes no external requests.

## Production web app

The public site is https://co2-score.sasmaz.digital. Use /web or /sync for desktop pairing. Support, privacy, terms, legal notice and deletion instructions are served on the same origin. The privacy screen links to the full privacy policy. Vercel’s project-level /support rewrite serves https://www.sasmaz.digital/co2-score-support.html with a no-referrer policy. Keep the local support screen consistent with those instructions.

Run `npm ci`, `npm run typecheck`, `npm run vercel-build` and `node scripts/check-web.cjs` to validate the app and the exported web bundle. Run `npm run build:extension` separately to stage the unpacked browser extension. Store submissions are separate releases.

For local Android submission, supply the Play service account file as `google-play-service-account.json` in the project root. Keep that file out of Git and build uploads.

## What is inside

- Shared mobile codebase for iOS and Android
- EcoCalm pastel design system and custom brand assets
- Deterministic rule engine with all 50 requested categories
- 66 total positive/negative outcome rules
- Daily score dashboard, insights, history, challenges, badges, friends, scientific method, and settings screens
- Live signal sync for available device readings plus a Signal Lab calibration screen
- Local app-session journal that provides a truthful screen-time fallback until OS-level usage bridges land
- Shared app-usage collector contract that can accept a native `DigitalCarbonUsageBridge` later without changing the scoring flow
- Local Expo native module scaffold for `DigitalCarbonUsageBridge`, including Android Usage Access support and an in-app Usage Access screen
- Visible app-classifier registry for native usage categories and Android package matching
- Local battery journal that turns live battery samples into charging-session metrics over time
- Notification Center fed directly by triggered rules, with local device notification scheduling where supported
- Local daily history journal with persisted score snapshots and trend rebuilding
- Segmented social leaderboards, joint challenges, and a shareable weekly card flow
- Runtime permission diagnostics in onboarding and settings
- Collector readiness registry showing live vs estimated vs native-required metric families, plus rule coverage by family
- Platform-by-platform bridge status planner for iOS and Android native collector rollout
- Tooltip info system with reference links
- No external AI APIs
- Supabase-backed social sync plus desktop-continuity sync for history, device profile, and app preferences

## Run

```bash
npm install
copy .env.example .env
npm run start
npm run android
npm run ios
npm run web
```

For production-safe local runs and EAS builds, provide:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- optional `EXPO_PUBLIC_RELEASE_CHANNEL`

## Release builds

This repo now includes an `eas.json` with `development`, `preview`, and `production`
profiles so iOS and Android release builds can be created through EAS once signing
credentials are attached.

Typical commands:

```bash
npx eas build --platform ios --profile production
npx eas build --platform android --profile production
```

The in-app `Release Readiness` screen mirrors the same checklist from the product side,
including env config, desktop sync round-trip, social sync, and metric coverage.

## Architecture

- `src/engine/` - score engine, thresholds, and outcome rules
- `src/data/` - mock daily metrics, scientific references, friends, badges, challenges
- `src/screens/` - all app screens
- `src/components/` - reusable UI building blocks
- `src/context/` - onboarding, permissions, challenge state, derived app state
- `src/services/desktopSyncService.ts` - Supabase sync for history, device profile, and app preferences
- `modules/digital-carbon-usage-bridge/` - local Expo native module for app-usage bridge work

## Rule engine note

Every triggered outcome writes:

- notification
- recommendation
- source attribution
- score impact

into the daily `CarbonScoreBreakdown` object.

## Privacy note

This implementation keeps insights deterministic and local-first. Some mobile behavior signals requested in the product brief are tightly restricted by iOS/Android platform policies, so the current app uses a transparent prototype data layer that can be replaced later by approved native signal collectors where platform access exists.
