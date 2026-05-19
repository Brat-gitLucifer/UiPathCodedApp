# UiPath Shared Bucket Explorer

A Vite + React app to browse files in UiPath Storage Buckets (Shared folder scope), with upload and download actions restricted to the selected bucket.

## Features

- Bucket dropdown for folder-scoped bucket discovery
- File table for the selected bucket
- Upload file to selected bucket only
- Download file from selected bucket only
- Local API middleware that uses `uip` CLI commands
- Configurable via `.env`

## Prerequisites

- Node.js 18+
- npm
- UiPath CLI (`uip`)
- UiPath CLI authenticated session

## Setup

1. Install dependencies:

```bash
npm install
```

2. Copy environment template:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

3. Update `.env` values as needed.

## Environment Variables

- `VITE_APP_TITLE` - Browser title
- `VITE_APP_PROTOCOL` - App protocol (e.g., `http`)
- `VITE_APP_HOST` - App host (e.g., `localhost`)
- `VITE_APP_PORT` - App port (e.g., `5173`)
- `VITE_APP_BASE_URL` - Optional full app URL override
- `VITE_UIPATH_BASE_URL` - UiPath API base URL (display/config context)
- `VITE_UIPATH_FOLDER_ID` - Folder ID (display/config context)
- `VITE_UIPATH_FOLDER_SCOPE` - Folder path used in CLI calls (e.g., `Shared`)

## UiPath Authentication

This app does not authenticate directly in browser. It uses your local `uip` CLI session.

Run:

```bash
uip login
uip login status --output json
```

If not logged in or lacking access to folder/buckets, API calls will fail.

## Run Locally

```bash
npm run dev
```

Open:

- `http://localhost:5173` (or your configured host/port)

## Build

```bash
npm run build
```

## Safety for GitHub

- `.env` is ignored and should never be committed.
- Commit `.env.example` only.
- Do not commit credentials, tokens, or auth files.

## Current Architecture

- Frontend: `src/App.jsx`
- App entry + runtime guard: `src/main.jsx`
- Local API middleware and UiPath CLI bridge: `vite.config.js`

