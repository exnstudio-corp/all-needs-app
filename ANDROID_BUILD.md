# Building the Android app

The app is the All Needs website, bundled inside an Android shell (Capacitor).
Pages open offline. Data (stock, prices, sales) comes from the live site when
there is a connection. Sales made without a connection are saved on the phone
and sent when it comes back.

## Before you build

1. Open `public/js/app-config.js` and set `NETLIFY_ORIGIN` to your live site,
   for example `https://your-site.netlify.app`. Without this, the app cannot
   reach the API.
2. Run the database migration: `supabase-schema.sql` (the offline sales
   columns are at the end). It is safe to run again.

## Build steps

Install Node.js (18 or newer), Java 17, and Android Studio.

```
npm install
npx cap add android        # first time only
npx cap sync android
npx cap open android       # opens Android Studio
```

In Android Studio: Build > Build Bundle(s) / APK(s) > Build APK(s).
The APK is written to `android/app/build/outputs/apk/debug/`.

For a release build, create a signing key in Android Studio
(Build > Generate Signed App Bundle / APK) and keep the key file safe.

## What works in the app

- Storefront, dashboard, sell, overview, billing and signup pages.
- Sales made offline: they show as pending on the Sell page and are recorded
  automatically when the connection returns. A sale that is refused later
  (for example, not enough stock by then) is shown for review.
- A retried sale is never recorded twice.

## Not included in this build

- **Home-screen widgets.** Widgets need native Android code (Glance or
  AppWidget). They are a separate piece of work.
- **Push notifications inside the app.** Browser push does not reach the
  Android app. Background alerts need Firebase Cloud Messaging, which is a
  separate step. The scheduled reminders still reach browsers.
