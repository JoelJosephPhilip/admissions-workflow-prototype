# Admissions Workflow Prototype

This project is a lightweight prototype by Joel Joseph Philip for AI-assisted university admissions research. It shows how live source checks, verification status, and manual review fallback can support a more reliable admissions research workflow.

The prototype focuses on four universities across the US and UK and demonstrates a workflow where users can run live research on demand, review source health, and save results only when they choose to.

## Candidate
Joel Joseph Philip

## Overview
This prototype demonstrates a user-facing admissions research workflow for Callus Company Inc.

It is designed to show:

- live university admissions refresh on demand
- explicit verification status by source
- manual review handling for blocked sources
- user-controlled saving instead of automatic persistence

## Tech Stack
- HTML
- CSS
- Vanilla JavaScript
- Node.js built-in `http`, `fs`, and `path` modules

No external npm packages are required.

## Folder Contents
- `index.html` - main UI
- `styles.css` - interface styling
- `app.js` - client-side behavior
- `server.js` - local backend and static server
- `admissionsRefresh.js` - live refresh logic for university sources
- `package.json` - start script
- `data/store.json` - saved state

## Setup

### 1. Prerequisite
Install Node.js.

Recommended:
- Node 18 or later

### 2. Open the prototype folder
```powershell
cd prototype
```

### 3. Start the server
```powershell
node server.js
```

Or:
```powershell
npm start
```

### 4. Open the app
Open:

- [http://localhost:3000](http://localhost:3000)

## How to Use

### Run live research
Click `Run Research Now`.

This does:
- attempts live refresh from official sources
- updates the visible timeline
- updates source status
- updates the manual review queue if a source is blocked

This does **not** save results automatically.

### Save current state
Click `Save Current State`.

This stores:
- current visible results
- selected universities
- filters
- schedule settings
- alerts
- run history

## Current Live Refresh Behavior
- MIT: live refresh works
- Stanford: live refresh works
- Oxford: may fall back to stored snapshot if the site blocks automated access
- UCL: may fall back to stored snapshot if the site blocks automated access

## Important Product Behavior
- `Run Research Now` is live-only
- results remain unsaved until the user clicks `Save Current State`
- blocked sources are surfaced in the review queue rather than hidden

## Known Limitations
- some university websites block automated access with `403`
- extraction rules are currently hardcoded for the four universities in this assessment
- this is a prototype, not a production crawler or scheduling service

## Demo Notes
Best review flow:

1. Open the app
2. Click `Run Research Now`
3. Check `Latest execution result`
4. Check `Refresh status by university`
5. Check `Manual reviewer follow-up`
6. Click `Save Current State` only if you want to persist the current run
