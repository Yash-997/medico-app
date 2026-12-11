# Medico (React Native)

The Medico mobile app: Expo SDK 58, React Native 0.88, TypeScript.

## Run it

1. Publish `../firebase/database.rules.json` in Firebase console > Realtime Database > Rules.
2. Make sure `.env` exists. It's generated from `google-services.json`; see `.env.example` for the keys. It isn't committed.
3. Install and start:
   ```
   npm install
   npx expo run:android      # builds a development app and opens it on the emulator
   ```
   Use `expo run:android` (a development build) rather than Expo Go, so the native date picker and notification setup match the release app.

### Release APK

```
npx expo prebuild --platform android
cd android && gradlew assembleRelease
```
The APK is in `android/app/build/outputs/apk/release/`. It's signed with the debug key: fine for testing and demos, not for the Play Store.

## Checks

```
npm run typecheck
npm test                  # unit tests for adherence, alerts, validation
```
The database rules are tested separately against the Firebase emulator (60 cases).

## Structure

| Folder | What's there |
|---|---|
| `src/theme` | Burgundy design tokens, light and dark themes |
| `src/brand` | The Medico logo (SVG, animated) |
| `src/components` | Shared UI: buttons, fields, cards, skeletons, toasts, bottom sheets, dialogs, chart |
| `src/lib` | Firebase setup, all reads and writes (`repo.ts`), pure logic (`logic.ts`), notifications |
| `src/store` | Session state (Zustand): signed-in user and live data for the selected person |
| `src/navigation` | Auth, onboarding and main navigators; bottom tabs |
| `src/screens` | Screens by area |

## What depends on missing infrastructure

| Feature | Status | Needs |
|---|---|---|
| Vital signs, temperature | Not shown | The ESP32 box has no sensors; it has a clock and a button |
| Doctor search, online booking | Integration screen only | A doctor directory and booking API |
| Document upload, profile photos | Not available | Firebase Storage |
| Symptom check | Information page only | A clinically validated service |
| Push when the app is closed | Appointment reminders only (scheduled locally) | Firebase Cloud Messaging and a Cloud Function (Blaze plan) |
