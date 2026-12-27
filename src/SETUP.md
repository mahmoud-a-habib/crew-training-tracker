# Crew Training & Qualification Tracker — Demo Source

A progressive web app (PWA) for tracking airline crew training certificates
and their expiry dates, with expiry reminders, certificate attachments,
Excel export, and optional Google Sheets sync with email expiry alerts.

This is a sanitized public copy. All sample data is fictional: the app
ships with an empty seed (`js/seed-data.js`) and falls back to its built-in
demo generator, which creates 16 fictional crew members ("Demo Crew
Member 1–16", `@example.com` emails) with generated certificates. No real
employee data, credentials, or backend endpoints are included.

## Run locally

No build step and no dependencies. Serve the folder with any static
server (a service worker is included, so `file://` also works for a quick
look, but a local server is recommended):

```bash
cd src
python3 -m http.server 8000
# open http://localhost:8000
```

Data is stored in the browser (`localStorage` / IndexedDB for
attachments). Use **Settings → Reset demo data** to regenerate the demo
dataset.

## Project structure

| Path | What it is |
| --- | --- |
| `index.html` | App shell and layout |
| `styles.css` | All styling |
| `js/store.js` | Data layer, demo-data generator, reminder logic |
| `js/seed-data.js` | Seed data hook — empty in this demo (see below) |
| `js/app.js` | Screens, forms, settings, Excel export |
| `js/ui.js`, `js/charts.js`, `js/files.js` | UI helpers, charts, attachment handling |
| `js/gsheet.js` | Google Sheets sync client (disabled until configured) |
| `js/gsheet-script.js` | Copy of the Apps Script backend shown in the setup guide |
| `apps-script/Code.gs` | Google Apps Script backend (sync + email alerts) |
| `sw.js`, `manifest.webmanifest`, `icons/` | PWA offline shell and install metadata |

## Using your own data

Set `window.AIRLINE_DATA` in `js/seed-data.js` to an object with
`employees` and `records` arrays (see `buildFromFile` in `js/store.js`
for the expected fields), or just add employees and certificates from
inside the app.

## Optional: Google Sheets sync + email alerts

Sync is off by default and makes no network calls until you configure it
in **Settings → Google Sheets Sync**. To enable it:

1. Create a Google Sheet, then open **Extensions → Apps Script**.
2. Paste the contents of `apps-script/Code.gs`.
3. Replace the placeholders at the top of the script:
   - `SECRET` → your own private sync secret (`YOUR_SYNC_SECRET`)
   - `ALERT_EMAIL` → the address that should receive expiry alerts
     (`alerts@example.com`)
   - `SPREADSHEET_ID` → leave empty if the script lives inside the
     sheet, or paste your spreadsheet ID
4. Deploy as a **Web app** (execute as you, access: anyone) and copy the
   `/exec` URL.
5. In the app, paste that URL and the same secret under
   **Settings → Google Sheets Sync**, then press **Connect & Test**.
6. To enable email alerts, run `setupEmailAlerts` once in the Apps
   Script editor; it checks certificate milestones (90/60/30/14/7/3/2
   days before expiry) every morning.

Keep the Web App URL and secret private: together they grant read/write
access to the synced data.
