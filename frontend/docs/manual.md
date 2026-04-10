# SiteLens5 Chrome Extension — User Guide

A Chrome extension (Manifest V3) built with Vite + Vue 3 + CRXJS + Tailwind CSS v4.
Click the "Analyse this site" button in the popup on any website to send the current page's HTML to the backend for analysis. The results are displayed as URLs grouped into three categories.

---

## 1. Prerequisites

- Node.js 18 or higher (recommended: 20 LTS)
- npm
- Google Chrome (or a Chromium-based browser)
- Backend server (during development, assumes `http://localhost:5000/api/analyze`)

---

## 2. Setup

```bash
cd frontend
npm install
```

---

## 3. Development Mode (with HMR)

```bash
npm run dev
```

- Vite starts up and generates extension files in real time under `frontend/dist/`.
- Editing source files (e.g. `src/App.vue`) will automatically reload the popup.
- Keep the terminal running.

---

## 4. Loading the Extension in Chrome

1. Open `chrome://extensions` in Chrome
2. Enable **Developer mode** (top-right toggle)
3. Click **"Load unpacked"**
4. Select the `frontend/dist` folder

If the SiteLens icon appears in the toolbar, the installation was successful. If it does not appear, click the "puzzle piece" icon in the extensions area and pin SiteLens.

> **When you change source files:** If `npm run dev` is running, the extension will rebuild automatically. However, if you change `manifest.config.ts`, you must click the **reload button (↻)** on the SiteLens card in `chrome://extensions`.

---

## 5. Basic Usage

1. Open the website you want to analyse (e.g. `https://example.com`)
2. Click the **SiteLens icon** in the toolbar to open the popup
3. Click the **"Analyse this site"** button
4. The button changes to "Analysing..." and the HTML is sent to the backend
   - Destination: `POST http://localhost:5000/api/analyze`
   - Request body: `{ "page_content": "<html>...</html>" }`
5. After roughly 30 seconds, the response is displayed in three sections:
   - **Landing Pages**
   - **Products & Services**
   - **FAQ Pages**
6. Each URL opens in a new tab when clicked
7. If you close and reopen the popup, **the previous results are restored** (saved in `chrome.storage.local`)

---

## 6. Expected Backend Specification

### Request

```
POST http://localhost:5000/api/analyze
Content-Type: application/json

{
  "page_content": "<!doctype html><html>...</html>"
}
```

### Response (JSON)

```json
{
  "landing_pages": ["https://example.com/", "https://example.com/home"],
  "products_and_services": ["https://example.com/products"],
  "FAQ_pages": ["https://example.com/faq"]
}
```

- Each key's value must be an **actual JSON array** (not a stringified array)
- Empty arrays are acceptable (displayed as "None" in the UI)
- Timeout: 60 seconds (enforced by `AbortController` in the background service worker)

---

## 7. Production Build

```bash
npm run build
```

- Runs type checking (`vue-tsc`) followed by `vite build`, outputting the final artefacts to `dist/`.
- You can submit this as a ZIP to the Chrome Web Store, or load it locally using the same procedure described above.

---

## 8. Troubleshooting

| Symptom | Resolution |
|---|---|
| Popup opens but nothing is displayed | Right-click the popup → **"Inspect"** to open DevTools and check the Console for errors |
| `Failed to fetch` / network error | The backend (`localhost:5000`) is not running |
| `Request cancelled.` | The backend took longer than 60 seconds. Adjust `REQUEST_TIMEOUT_MS` in `src/background.ts` |
| Icon is black or not shown | `public/icon-128.png` is a placeholder (1×1 PNG). Replace it with a proper 128×128 PNG |
| Source changes are not reflected | Click the **reload button (↻)** on SiteLens in `chrome://extensions`. This is especially important after changing `manifest.config.ts` |
| `host_permissions` error | If you change the backend URL, also update `host_permissions` in `manifest.config.ts` |

---

## 9. Configuration Reference

| What you want to change | File to edit |
|---|---|
| Backend URL | `src/background.ts` — `API_URL` constant, and `manifest.config.ts` — `host_permissions` |
| Timeout duration | `src/background.ts` — `REQUEST_TIMEOUT_MS` constant |
| Popup appearance and text | `src/App.vue` |
| Extension name, description, and permissions | `manifest.config.ts` |
| The three section labels and order | `src/App.vue` — `sections` array |

---

## 10. Project Structure

```
frontend/
├── docs/manual.md              # This file
├── index.html                  # Popup entry point
├── manifest.config.ts          # CRXJS MV3 manifest definition
├── vite.config.ts              # Vite config (Vue + Tailwind v4 + CRXJS)
├── public/
│   └── icon-128.png            # Placeholder icon
└── src/
    ├── main.ts                 # Vue app mount
    ├── App.vue                 # Popup UI
    ├── background.ts           # Service worker (API call, timeout, storage)
    ├── constants.ts             # Storage key constants
    ├── style.css               # @import "tailwindcss";
    ├── types.ts                # TypeScript type definitions
    ├── env.d.ts                # Vue shim
    └── composables/
        └── useAnalyze.ts       # State management and tab HTML extraction
```
