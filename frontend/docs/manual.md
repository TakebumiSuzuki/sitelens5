# SiteLens5 Chrome Extension — 使い方

Vite + Vue 3 + CRXJS + Tailwind CSS v4 で構築した Chrome 拡張機能 (Manifest V3) です。
任意のウェブサイト上でポップアップから「Analyze this site」ボタンを押すと、現在のページの HTML をバックエンドに送信し、解析結果のURL群を3カテゴリに分けて表示します。

---

## 1. 前提

- Node.js 18 以上 (推奨: 20 LTS)
- npm
- Google Chrome (または Chromium 系ブラウザ)
- バックエンド (開発中は `http://localhost:5000/api/analyze` を想定)

---

## 2. セットアップ

```bash
cd frontend
npm install
```

---

## 3. 開発モード (HMR あり)

```bash
npm run dev
```

- Vite が起動し、`frontend/dist/` に拡張機能ファイルがリアルタイム生成されます。
- ソース (`src/App.vue` など) を編集すると、ポップアップが自動リロードされます。
- ターミナルは起動したままにしてください。

---

## 4. Chrome に拡張機能を読み込む

1. Chrome で `chrome://extensions` を開く
2. 右上の **デベロッパーモード** を ON
3. **「パッケージ化されていない拡張機能を読み込む」** をクリック
4. `frontend/dist` フォルダを選択

ツールバーに SiteLens のアイコンが表示されれば成功です。表示されない場合は拡張機能一覧の「パズルピース」アイコンからピン留めしてください。

> **ソースを変更したとき:** `npm run dev` 実行中であれば自動で再ビルドされますが、`manifest.config.ts` を変更した場合は `chrome://extensions` の SiteLens カード右下の **再読み込みボタン (↻)** を押してください。

---

## 5. 基本的な使い方

1. 解析したいウェブサイトを開く (例: `https://example.com`)
2. ツールバーの **SiteLens アイコン** をクリック → ポップアップが開く
3. **「Analyze this site」** ボタンをクリック
4. ボタンが「Analyzing...」になり、バックエンドに HTML が送信される
   - 送信先: `POST http://localhost:5000/api/analyze`
   - 送信ボディ: `{ "page_content": "<html>...</html>" }`
5. 約30秒後、レスポンスが返ると以下の3セクションに分けてリンクが表示されます:
   - **Landing Pages**
   - **Products & Services**
   - **FAQ Pages**
6. 各URLはクリックすると新しいタブで開きます
7. ポップアップを閉じて再度開いても、**前回の結果が復元** されます (`chrome.storage.local` に保存)

---

## 6. 期待されるバックエンドの仕様

### リクエスト

```
POST http://localhost:5000/api/analyze
Content-Type: application/json

{
  "page_content": "<!doctype html><html>...</html>"
}
```

### レスポンス (JSON)

```json
{
  "landing_pages": ["https://example.com/", "https://example.com/home"],
  "products_and_services": ["https://example.com/products"],
  "FAQ_pages": ["https://example.com/faq"]
}
```

- 各キーの値は **実際の JSON 配列** (文字列化された配列ではない)
- 配列が空でも OK (その場合「None」と表示)
- タイムアウト: 60秒 (フロント側で `AbortController` により強制中断)

### CORS

拡張機能からのリクエストでは、バックエンドで以下のヘッダーを返す必要があります:

```
Access-Control-Allow-Origin: chrome-extension://<extension-id>
Access-Control-Allow-Methods: POST, OPTIONS
Access-Control-Allow-Headers: Content-Type
```

または開発中は `Access-Control-Allow-Origin: *` でも動きます。
(Flask の場合 `flask-cors` の導入が手軽です。)

---

## 7. 本番ビルド

```bash
npm run build
```

- 型チェック (`vue-tsc`) → `vite build` が走り、`dist/` に最終成果物が出力されます。
- これを ZIP にまとめて Chrome ウェブストアに提出したり、上記と同じ手順でローカル読み込みできます。

---

## 8. トラブルシューティング

| 症状 | 対処 |
|---|---|
| ポップアップを開いても何も表示されない | ポップアップを右クリック → **「検証」** で DevTools を開き、Console のエラーを確認 |
| `Failed to fetch` / ネットワークエラー | バックエンド (`localhost:5000`) が起動していない、または CORS 設定が不足 |
| `Request timed out.` | バックエンド処理が60秒以上かかっている。`src/composables/useAnalyze.ts` の `REQUEST_TIMEOUT_MS` を調整 |
| アイコンが真っ黒/未表示 | `public/icon-128.png` はプレースホルダ (1x1 PNG) です。任意の 128x128 PNG に差し替えてください |
| ソース変更が反映されない | `chrome://extensions` で SiteLens の **再読み込みボタン (↻)** を押す。`manifest.config.ts` を変更した場合は特に必須 |
| `host_permissions` エラー | バックエンドの URL を変更した場合は `manifest.config.ts` の `host_permissions` も更新する |

---

## 9. 設定を変更したい場所

| やりたいこと | 編集するファイル |
|---|---|
| バックエンド URL を変える | `src/composables/useAnalyze.ts` の `API_URL`、`manifest.config.ts` の `host_permissions` |
| タイムアウト時間を変える | `src/composables/useAnalyze.ts` の `REQUEST_TIMEOUT_MS` |
| ポップアップの見た目・文言 | `src/App.vue` |
| 拡張機能の名前・説明・権限 | `manifest.config.ts` |
| 表示する3セクションの並び・ラベル | `src/App.vue` の `sections` 配列 |

---

## 10. プロジェクト構成

```
frontend/
├── docs/manual.md              # このファイル
├── index.html                  # popup エントリ
├── manifest.config.ts          # CRXJS で MV3 manifest を生成
├── vite.config.ts              # Vite 設定 (Vue + Tailwind v4 + CRXJS)
├── public/
│   └── icon-128.png            # プレースホルダアイコン
└── src/
    ├── main.ts                 # Vue アプリマウント
    ├── App.vue                 # ポップアップ UI
    ├── style.css               # @import "tailwindcss";
    ├── types.ts                # AnalyzeResponse 型
    ├── env.d.ts                # Vue shim
    └── composables/
        └── useAnalyze.ts       # HTML取得・fetch・storage のロジック
```
