# Web Smash Extension Scaffold

This repository contains the initial project skeleton for the Web Smash Chrome extension (Manifest V3) built with TypeScript and bundled via `tsup`.

## Prerequisites

- Node.js 18+
- npm 9+

## Getting Started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Build the extension:

   ```bash
   npm run build
   ```

   The bundled assets and manifest will be placed in the `dist/` directory.

3. Load the extension in Chrome:
   - Open `chrome://extensions`
   - Enable **Developer mode**
   - Click **Load unpacked**
   - Select the generated `dist/` directory

4. For iterative development:

   ```bash
   npm run dev
   ```

   This watches the TypeScript sources and copies static assets on rebuild.

## Project Structure

```
src/
  background/       # Service worker entry point
  content/          # Content script overlay bootstrap
  shared/           # Shared types and utilities
  ui/               # Options page (placeholder UI)
public/
  icons/            # Extension icons copied to dist
dist/               # Build output (generated)
```

## Scripts

- `npm run build` – Bundles TypeScript sources and copies static assets.
- `npm run dev` – Cleans, then starts the watch builder.
- `npm run lint` – Runs ESLint on the TypeScript sources.
- `npm run format` – Applies Prettier formatting across the project.
- `npm run zip` – Produces `web-smash.zip` from the latest `dist/` build.

## Notes

- The service worker and content script currently emit simple console logs as placeholders.
- Replace the placeholder icons in `public/icons/` and expand the manifest as features are implemented.
- Shared utilities and tool implementations will live under `src/shared/` and `src/content/` respectively as development progresses.

