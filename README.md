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

This is a working prototype:

- Data is stored in the browser (`localStorage`), so it's per-device and per-browser. Coach and trainee share data only when they use the same browser. "Reset demo data" in the sidebar restores the sample data.
- "Today" is pinned to `2026-01-07` (`DEMO_TODAY` in `index.html`) so the sample plan shows week 9. Set it to `null` to use the real date.
- Spreadsheet import is UI only; parsing isn't built yet.

## Next steps

1. Backend and accounts (e.g. Supabase or Firebase) so coaches and trainees share data across devices.
2. Real spreadsheet import (.xlsx/.csv parsing, Google Sheets API).
3. Push and email notifications.
4. Native iOS/Android builds if needed (e.g. wrap with Capacitor).
