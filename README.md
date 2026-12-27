# Training & Qualification Tracker

A deployed PWA for tracking airline crew training certificates and expiry dates.

## What it does

- Tracks employees, certificate types, issue dates, and expiry dates
- Restricted access for authorized users only
- Syncs with Google Sheets
- Sends automated expiry email alerts
- Exports reports to Excel

## Tech

HTML · CSS · JavaScript · Google Sheets · Google Apps Script · Cloudflare Pages

> Production data and access configuration are private. This repository is a project showcase.

## Architecture

The app is a PWA hosted on Cloudflare Pages behind restricted access, so only authorized users can open it. Certificate data syncs with Google Sheets through a Google Apps Script endpoint, an expiry check flags certificates approaching their expiry dates and triggers automated email alerts, and reports can be exported to Excel.

```mermaid
flowchart TD
    A[Authorized user] --> B[Cloudflare Access<br/>restricted access]
    B --> C[PWA on Cloudflare Pages<br/>HTML, CSS, JavaScript]
    C <--> D[Google Apps Script endpoint]
    D <--> E[Google Sheets<br/>employees and certificates]
    E --> F[Expiry check]
    F --> G[Automated expiry email alerts]
    C --> H[Excel export]
```

## Screenshots

Demo data only.

![Dashboard](screenshots/01-dashboard.png)
![Employees](screenshots/02-employees.png)
![Certificates](screenshots/03-certificates.png)
![Alerts](screenshots/04-alerts.png)

## Code

Sanitized source is in [`src/`](src/): the PWA (HTML/CSS/JavaScript), the Google Apps Script backend (`src/apps-script/Code.gs`), and [`src/SETUP.md`](src/SETUP.md) with setup notes. It runs locally with fictional demo data; sync secret, spreadsheet ID, Web App URL, and alert email are placeholders.
