# Campus Caller

A calling desk for college outreach: a web dashboard and an Android app that stay in step.

- `dashboard/` Next.js dashboard with a live WebSocket connection
- `phone/` React Native (Expo) app with a small Kotlin module that recognises calls from leads

**No college contacts are in this repository.** They are loaded once from the prepared file, `campus-caller-leads.json.gz`, into your own database.

## Put the dashboard online (Render, free)

1. New > Web Service, pick this repository. Root directory `dashboard`, build `npm ci && npm run build`, start `npm start`, health check `/healthz`, plan Free.
2. Add environment variables:
   - `TEAM_PASSWORD`: at least 10 characters. Everyone signs in with it.
   - `DATABASE_URL`: any Postgres address. The app keeps to its own `campus_caller` schema. Without it, changes are lost on every restart.
3. Open the address, sign in, and load `campus-caller-leads.json.gz` once.

Free web services sleep after 15 minutes without use and take about a minute to wake. Free Render databases expire 30 days after they are created.

## Build the Android app

You need Node 22 and a free Expo account. In the `phone` folder:

```
npm install
npx eas-cli login
npx eas-cli build -p android --profile preview
```

Say yes when it offers to create the project and a keystore. It ends with a link to the APK. To build on your own computer with Android Studio instead: `npx expo prebuild -p android`, then `cd android` and `./gradlew assembleRelease`. The APK is in `android/app/build/outputs/apk/release`.

Expo Go will not work, because it does not contain the call module.

## First use of the phone app

1. Install the APK and allow phone, call history and notifications. If Android greys out call history, open App info > three dots > Allow restricted settings.
2. On the dashboard, open Setup. In the app, tap Scan code.
3. In phone settings, set the app's battery use to Unrestricted, so calls are recognised when the app is closed.

Without the APK, scan the same code with the normal camera. The phone screen opens in the browser with everything except incoming calls.

## Run it on a laptop instead

```
cd dashboard
npm install
npm run demo
```

Put the prepared list, unzipped, at `dashboard/data/leads.json`. Open http://localhost:3000. The phone must be on the same Wi-Fi.

## Things to know

- **Test mode** is on at first. Every email and call goes to your own test details until you turn it off in Setup.
- **Registration links** follow the sheet a lead came from, not the person sending. A lead whose caller has no saved link cannot be messaged.
- **Student strength** is used in a message only if it has a published source or someone confirmed it. Otherwise the simple message is used.
- **Daily leads**: in Google Sheets, open one person's tab, File > Download > CSV, then Setup > Add new leads from a sheet. Leads are matched by college and contact details, so sorting the sheet or adding rows in the middle is safe. If a lead was already updated in the app, the result in the app is kept.
- **Updating the code**: every push to `main` restarts the live dashboard, so push outside calling hours.
- **Google Sheet**: nothing is connected to it and nothing is written to it. Today > Changes for the Google Sheet shows what would be filled in.
- Calls from numbers that are not in the list are ignored on the phone and never sent to the dashboard.
- After changing the phone app, run `npm run web` in `phone` to refresh the browser version in `dashboard/public/phone`.
