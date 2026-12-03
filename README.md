# FitCoach (fitness-config)

Training plans, calendars and check-ins for running coaches and their athletes.

- **Coach view:** dashboard, imported training plans, notifications, per-trainee detail and replies.
- **Trainee view:** calendar with workout details, mark complete, reschedule (swap days), comments, progress chart, messages.

It's a single static page (`index.html`) with no build step. It installs as an app on phones:
open the site, then **Share → Add to Home Screen** (iOS Safari) or **Install app** (Android Chrome).

## Run locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Status

This is a browser prototype with Firebase email/password accounts, coach–trainee invitations, explicit profile switching, a coach network graph, friend requests, direct messages, and comments on shared completed workouts:

- Create a Firebase project and Web app, enable **Authentication → Email/Password**, create a **Cloud Firestore** database, and copy the Web app config values into `firebase-config.js`. Add the production site domain under **Authentication → Settings → Authorized domains**.
- Install the Firebase CLI, run `firebase login` and `firebase use --add` to select your project. Publish the included Firestore rules and indexes with `firebase deploy --only firestore`. The rules protect profile, pairing, friend, message, and workout conversation records.
- Coaches see active trainees connected to their account. Trainees must accept an invitation before accessing training views. The current Tokyo Marathon workout is the only bundled plan; other plan names are not yet backed by Firestore plan data.
- Workout plans, completion state, and the original demo comments still use browser `localStorage`; these are not synced across accounts or devices. Firebase powers authentication, profile/relationship records, friend links, direct messages, and shared workout posts/comments.
- Firebase Web app configuration is public client configuration. Never put Admin SDK service-account keys in the browser.
- "Reset demo data" resets only local workout data; it does not remove Firebase accounts, relationships, or messages.
- "Today" is pinned to `2026-01-07` (`DEMO_TODAY` in `index.html`) so the sample plan shows week 9. Set it to `null` to use the real date.
- Spreadsheet import is UI only; parsing isn't built yet.

## Next steps

1. Move workout plans and completion state from browser storage into Firestore.
2. Real spreadsheet import (.xlsx/.csv parsing, Google Sheets API).
3. Push and email notifications.
4. Native iOS/Android builds if needed (e.g. wrap with Capacitor).
