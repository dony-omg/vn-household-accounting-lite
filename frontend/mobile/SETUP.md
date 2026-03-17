# VN Accounting Mobile — Setup Guide

Expo managed workflow React Native app sharing business logic with the web app.

## Prerequisites

```bash
npm install -g eas-cli
```

## Development

```bash
cd mobile
npm install

# Start Metro bundler (choose platform)
npm run ios        # iOS simulator
npm run android    # Android emulator
npm start          # Expo Go (scan QR)
```

## Project structure

```
mobile/
├── App.tsx                      # Entry point; navigation + FCM setup
├── app.json                     # Expo config (bundle IDs, permissions, plugins)
├── babel.config.js              # Path aliases: @shared → ../src, @mobile → ./src
├── eas.example.json             # EAS build profiles (rename to eas.json)
├── src/
│   ├── navigation/
│   │   └── AppNavigator.tsx     # Bottom-tab + stack navigator, deep-link config
│   ├── screens/
│   │   ├── DashboardScreen.tsx  # KPI cards, recent transactions, quick actions
│   │   ├── AddTransactionScreen.tsx  # Add/edit revenue & expense with validation
│   │   ├── ReceiptScannerScreen.tsx  # Camera + simulated OCR → pre-fill form
│   │   └── ReportsScreen.tsx    # Bar chart, category breakdown, share report
│   ├── shared/
│   │   └── store/
│   │       └── transactionStore.ts  # Zustand store (AsyncStorage persistence)
│   ├── services/
│   │   └── notifications.ts    # FCM/Expo push token, deep-link listeners
│   ├── components/
│   │   └── KpiCard.tsx
│   └── utils/
│       └── currency.ts         # formatVND, formatVNDCompact
```

## Shared code with web app

The `@shared` alias points to `../src` (the web app source). Both apps share:

- **Types** — `../src/types/index.ts`
- **Store logic** — adapted per platform (web uses `localStorage`, mobile uses `AsyncStorage`)
- **Currency utils** — copied to `mobile/src/utils/currency.ts`

In a full monorepo (Turborepo / nx), move shared code to `packages/shared` and
reference it as a workspace dependency in both `package.json` files.

## FCM Push Notifications

1. Create a Firebase project at console.firebase.google.com
2. Download `google-services.json` (Android) → `mobile/google-services.json`
3. Download `GoogleService-Info.plist` (iOS) → `mobile/GoogleService-Info.plist`
4. Run `eas build` to generate a native build with FCM enabled
5. Your backend sends pushes to the Expo push token received in `App.tsx`

Deep-link payload format:

```json
{
  "to": "ExponentPushToken[...]",
  "title": "VN Accounting",
  "body": "Cảnh báo: doanh thu hôm nay thấp",
  "data": {
    "screen": "Reports",
    "params": {}
  }
}
```

Available `screen` values: `Dashboard`, `AddTransaction`, `ReceiptScanner`, `Reports`

## Production builds (EAS)

```bash
cp eas.example.json eas.json
# Fill in appleId, ascAppId, appleTeamId in eas.json

# Build
npm run build:android   # → .aab for Google Play
npm run build:ios       # → .ipa for App Store

# Submit
npm run submit:android
npm run submit:ios
```

## OCR integration

`ReceiptScannerScreen` currently uses a local simulation. Replace `performOcr()` with:

```ts
async function performOcr(imageUri: string): Promise<OcrResult> {
  const form = new FormData()
  form.append('image', { uri: imageUri, type: 'image/jpeg', name: 'receipt.jpg' } as any)

  const res = await fetch('https://api.your-backend.vn/ocr/receipt', {
    method: 'POST',
    body: form,
    headers: { Authorization: `Bearer ${getAuthToken()}` },
  })
  return res.json()
}
```

Backend should proxy to Google Cloud Vision or AWS Textract and return the `OcrResult` schema.
