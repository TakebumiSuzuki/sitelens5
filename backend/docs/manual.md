# SiteLens5 Backend マニュアル

Flask + Google Gemini を使った HTML リンク解析 API のマニュアルです。
受け取った HTML を Gemini に解析させ、含まれるリンクの中から「ランディングページ」「商品・サービスページ」「FAQページ」と思われる URL を抽出して返します。

---

## 1. 構成

```
backend/
├── app.py              # Flask アプリ本体（エンドポイント定義）
├── gemini_client.py    # Gemini 呼び出しとプロンプト
├── schemas.py          # Pydantic モデル（リクエスト/レスポンス）
├── requirements.txt    # 依存パッケージ
├── .env.example        # 環境変数テンプレート
└── docs/
    └── manual.md       # このファイル
```

### 使用ライブラリ

| ライブラリ | 用途 |
| --- | --- |
| `flask` (>=3.1.0) | HTTP サーバ / ルーティング |
| `pydantic` (>=2.9.0) | リクエスト・レスポンスのバリデーション、Gemini の構造化出力スキーマ |
| `google-genai` (>=1.33.0) | Google Gemini 公式 Python SDK |
| `python-dotenv` (>=1.0.1) | `.env` ファイルから環境変数を読み込み |

---

## 2. セットアップ

### 2.1 前提条件

- Python 3.10 以上
- Google AI Studio で発行した Gemini API キー

### 2.2 仮想環境の作成と依存インストール

```bash
cd backend
python -m venv venv
source venv/bin/activate          # Windows の場合: venv\Scripts\activate
pip install -r requirements.txt
```

### 2.3 環境変数の設定

`.env.example` をコピーして `.env` を作成し、API キーを記入します。

```bash
cp .env.example .env
```

`.env` の内容:

```
GEMINI_API_KEY=your-actual-api-key
```

`.env` ファイルは `.gitignore` に含まれているため、リポジトリにコミットされません。

---

## 3. サーバの起動

```bash
python app.py
```

デフォルトで `http://0.0.0.0:5000` で待ち受けます。
停止は `Ctrl + C` です。

---

## 4. API 仕様

### エンドポイント

```
POST /api/analyze
```

### リクエスト

- **Headers**
  - `Content-Type: application/json`
- **Body (JSON)**

| フィールド | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `page_content` | string | ✔ | 解析対象の HTML 文字列（1文字以上） |

例:

```json
{
  "page_content": "<!doctype html><html>...</html>"
}
```

### レスポンス

#### 200 OK

```json
{
  "landing_pages": ["https://example.com/", "https://example.com/home"],
  "products_and_services": ["https://example.com/products"],
  "FAQ_pages": ["https://example.com/faq"]
}
```

| フィールド | 型 | 説明 |
| --- | --- | --- |
| `landing_pages` | string[] | ランディングページ（トップ・ホーム）と思われる URL |
| `products_and_services` | string[] | 商品・サービス紹介ページと思われる URL |
| `FAQ_pages` | string[] | FAQ / よくある質問 / ヘルプページと思われる URL |

該当するリンクがないカテゴリは空配列 `[]` を返します。

#### 400 Bad Request

リクエストボディが不正な場合（`page_content` が無い、空文字など）。

```json
{
  "error": "invalid_request",
  "details": [ ... Pydantic のエラー詳細 ... ]
}
```

#### 500 Internal Server Error

Gemini API 呼び出しの失敗など、予期しないエラー。

```json
{
  "error": "internal_error",
  "message": "エラーメッセージ"
}
```

---

## 5. 動作確認

### curl での呼び出し例

```bash
curl -X POST http://localhost:5000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "page_content": "<html><body><a href=\"https://example.com/\">Home</a><a href=\"https://example.com/products\">Products</a><a href=\"https://example.com/faq\">FAQ</a></body></html>"
  }'
```

期待されるレスポンス（例）:

```json
{
  "landing_pages": ["https://example.com/"],
  "products_and_services": ["https://example.com/products"],
  "FAQ_pages": ["https://example.com/faq"]
}
```

### Python からの呼び出し例

```python
import requests

html = "<html><body><a href='https://example.com/'>Home</a></body></html>"
resp = requests.post(
    "http://localhost:5000/api/analyze",
    json={"page_content": html},
    timeout=60,
)
print(resp.json())
```

---

## 6. 内部動作の概要

1. **リクエスト受信** (`app.py`)
   Flask が `POST /api/analyze` を受け取り、`AnalyzeRequest` でバリデーションします。

2. **Gemini 呼び出し** (`gemini_client.py`)
   `google-genai` SDK の `client.models.generate_content()` を呼び出します。
   - モデル: `gemini-pro-3.1-preview`
   - `response_mime_type="application/json"` と `response_schema=AnalyzeResponse` を指定し、**構造化出力（Structured Output）** を強制しています。これにより Gemini は必ず指定したスキーマに沿った JSON を返します。

3. **レスポンス整形**
   Gemini が返した JSON を `AnalyzeResponse` Pydantic モデルにパースし、`jsonify` でクライアントに返します。

### プロンプト

`gemini_client.py` の `PROMPT` 定数に定義されています。HTML 本文はプロンプトと別に `contents=[PROMPT, html]` の形で渡されます。

---

## 7. トラブルシューティング

| 症状 | 原因 / 対処 |
| --- | --- |
| 起動時に `google.auth ...` 関連のエラー | `GEMINI_API_KEY` が `.env` に設定されていない。`.env` を確認してください |
| 500 エラーで `NOT_FOUND` / `model not found` | モデル ID `gemini-pro-3.1-preview` がアカウントで利用できない。`gemini_client.py` の `MODEL_ID` を現行のプレビュー ID（例: `gemini-3-pro-preview`）や `gemini-2.5-pro` に変更してください |
| 400 エラー `invalid_request` | リクエスト JSON に `page_content` が無い、または空文字。必須フィールドを確認してください |
| レスポンスの配列が全て空 | HTML に該当しそうなリンクが無い、または Gemini がそう判断した。HTML 内容を確認してください |
| CORS エラー（ブラウザから直接叩く場合） | 本 API は CORS を有効にしていません。必要なら `flask-cors` を追加し `CORS(app)` を有効化してください |

---

## 8. 設定の変更

### モデルを変える

`backend/gemini_client.py`:

```python
MODEL_ID = "gemini-pro-3.1-preview"   # ← ここを変更
```

### プロンプトを変える

同じく `backend/gemini_client.py` の `PROMPT` 定数を編集してください。
レスポンスのキー名（`landing_pages` / `products_and_services` / `FAQ_pages`）は `schemas.py` の `AnalyzeResponse` と連動しているため、キー名を変える場合は両方を揃える必要があります。

### ポートを変える

`backend/app.py` 末尾:

```python
app.run(host="0.0.0.0", port=5000, debug=True)
```

`port` を任意の番号に変更してください。
