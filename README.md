# DSA Question Bookmarker (Chrome Extension)

A Chrome extension to bookmark DSA practice problems from sites like LeetCode, Codeforces, GeeksforGeeks, and more.

## Features

- Save the current tab as a DSA bookmark (URL, title, tags, difficulty, note)
- Two-tab popup UI:
  - `Add bookmark`
  - `Bookmarks` (search + filter by site)
- Upsert behavior by URL (saving same URL updates the existing bookmark)
- Open bookmarked links in a new tab
- Export bookmarks to JSON
- Import bookmarks from exported JSON format
- Clear all bookmarks with confirmation
- Dark/light mode toggle in popup
- Optional Buy Me a Coffee icon button (build-time feature flag)

## Tech Stack

- Manifest V3
- Vite + TypeScript
- `@crxjs/vite-plugin`
- `chrome.storage.sync` for bookmark data
- `chrome.storage.local` for popup theme preference

## Project Setup

```bash
npm install
```

## Scripts

- `npm run dev` - watch build (rebuilds on file changes)
- `npm run build` - production build
- `npm run build:bmc` - production build with Buy Me a Coffee button enabled
- `npm run check` - TypeScript type-check

## Build and Load in Chrome

1. Build the extension:
   ```bash
   npm run build
   ```
2. Open `chrome://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked**
5. Select the generated `dist` folder

## Data Model (Bookmarks)

Bookmarks are stored as a JSON array under one sync key (`bookmarks`) with this shape:

- `id: string`
- `url: string`
- `title: string`
- `hostname: string`
- `tags: string[]`
- `note: string`
- `createdAt: string` (ISO)
- `difficulty?: "easy" | "medium" | "hard"`

## Import/Export Notes

- Export writes the current bookmarks list to a local `.json` file.
- Import expects the same exported array format.
- Import replaces all current bookmarks after confirmation.

## Buy Me a Coffee Feature Toggle (Dev/Build Only)

This is intentionally **not configurable in the UI**.

- Build-time flag: `VITE_ENABLE_BMC=true`
- If enabled, a coffee icon appears in the popup header.

You can enable it in either way:

```bash
VITE_ENABLE_BMC=true npm run build
```

or:

1. Copy `.env.example` to `.env.local`
2. Set:
   ```env
   VITE_ENABLE_BMC=true
   ```
3. Run `npm run build`

## Permissions

From `manifest.json`:

- `storage` - persist bookmarks
- `activeTab` - read active tab URL/title when filling bookmark form
- `contextMenus` - context menu entry to quickly bookmark current page

## Current Status

This is a local-first extension with no backend.  
Future additions can include optional cloud sync, richer metadata, and smarter site-specific parsing.
