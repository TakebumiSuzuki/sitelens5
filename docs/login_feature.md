# ログイン機能ドキュメント

SiteLens5 に Google アカウントでのログイン機能を導入しました。このドキュメントでは、以下の 2 点を丁寧に説明します。

1. **セットアップ手順** — 開発者（あなた）が実際に何をすれば動く状態になるか
2. **ログインフローの詳細** — ユーザーが「Login with Google」ボタンを押した瞬間に、内部で何がどの順番で起きているか

---

## 1. セットアップ手順

ログイン機能を実際に動かすには、以下の 5 ステップを順に実施してください。

### ステップ 1: Google Cloud Console で OAuth クライアントを発行する

Google から認可コードを受け取るには、Google 側に「このアプリは正規のクライアントですよ」と登録しておく必要があります。

1. https://console.cloud.google.com/ にアクセスし、プロジェクトを新規作成します（例: `sitelens5`）。既存プロジェクトを使う場合は次のステップに進んで構いません。
2. 左メニューから **「API とサービス」→「OAuth 同意画面」** を開きます。
   - **User Type** は `External` を選択します。
   - アプリ名（例: `SiteLens5`）、ユーザーサポートメール、デベロッパー連絡先メールを入力します。
   - スコープ登録画面で、以下の 3 つを追加します。
     - `openid`
     - `.../auth/userinfo.email`
     - `.../auth/userinfo.profile`
   - テストユーザーとして、自分の Gmail アドレスを追加します。公開前はこのリストに載っているユーザーしかログインできません。
3. 左メニューから **「API とサービス」→「認証情報」** を開き、**「認証情報を作成」→「OAuth クライアント ID」** を選びます。
   - **アプリケーションの種類** は必ず **「ウェブアプリケーション」** を選択してください。
     - Chrome 拡張専用タイプを選ぶと、`chromiumapp.org` への redirect が許可できません。
   - **承認済みのリダイレクト URI** に次の値を入力します（`<EXTENSION_ID>` はステップ 2 で確定します。いったん仮の値を入れて後で書き換えても OK）。
     ```
     https://<EXTENSION_ID>.chromiumapp.org/
     ```
4. 作成完了後に表示される **クライアント ID** と **クライアント シークレット** を控えておきます。ステップ 4 の `.env` に貼ります。

### ステップ 2: 拡張機能 ID を固定する

`chrome.identity.launchWebAuthFlow` は拡張機能 ID に紐づいた redirect URI しか受け付けません。しかし、CRXJS は開発モードで拡張機能 ID を毎回ランダムに変えるため、GCP に登録した URI と一致しなくなってしまいます。これを防ぐために、`manifest.key` フィールドで ID を固定します。

1. いったん素の状態で初回ビルドを行います。
   ```bash
   cd frontend
   npm install
   npm run build
   ```
2. Chrome で `chrome://extensions` を開き、右上の **「Developer mode」** を ON にします。
3. **「パッケージ化されていない拡張機能を読み込む」** をクリックし、`frontend/dist` フォルダを選択します。読み込まれた拡張機能に表示される **ID**（32 文字の英字列）をコピーしておきます。
4. この時点では ID はこの Chrome 環境限定のものなので、公開鍵から導出される「安定した ID」を取得します。
   - 同じページの **「拡張機能をパッケージ化」** ボタンをクリックし、拡張機能のルートディレクトリとして `dist` を指定します。
   - 出力された `.crx` と `.pem` ファイルのうち、`.pem` を保管します（秘密鍵なので Git に入れないこと）。
5. `.pem` から公開鍵の DER を取り出し base64 エンコードします。
   ```bash
   openssl rsa -in dist.pem -pubout -outform DER | openssl base64 -A
   ```
   出力された長い base64 文字列をコピーします。
6. `frontend/manifest.config.ts` を開き、ファイル冒頭の `EXTENSION_KEY` 定数に貼り付けます。
   ```ts
   const EXTENSION_KEY = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A...（省略）'
   ```
7. 再度 `npm run build` を実行し、`chrome://extensions` で古い拡張機能を削除してから `dist` を読み込み直します。このとき表示される **新しい ID** が、dev でも prod でも変わらない安定 ID です。
8. ステップ 1 で仮置きした GCP の redirect URI を、この安定 ID で書き直します。
   ```
   https://<安定ID>.chromiumapp.org/
   ```

### ステップ 3: シークレットを生成する

バックエンドで使う署名鍵 2 本を生成します。

```bash
openssl rand -hex 64   # これを JWT_SECRET_KEY に使う
openssl rand -hex 64   # これを OAUTH_STATE_SECRET に使う（別の値）
```

2 本とも、他人に見えない場所に保管してください。

### ステップ 4: `backend/.env` を作成する

`backend/.env.example` をコピーして `backend/.env` を作り、以下のように埋めます。

```
GEMINI_API_KEY=（既存の値をそのまま）

GOOGLE_CLIENT_ID=（ステップ 1 で取得）
GOOGLE_CLIENT_SECRET=（ステップ 1 で取得）

OAUTH_REDIRECT_URI=https://<安定ID>.chromiumapp.org/
EXTENSION_ORIGIN=chrome-extension://<安定ID>

JWT_SECRET_KEY=（ステップ 3 の 1 本目）
OAUTH_STATE_SECRET=（ステップ 3 の 2 本目）
```

`.env` は `.gitignore` に含まれているのでコミットされません。

### ステップ 5: 起動して動作確認する

バックエンドとフロントエンドを起動します。

```bash
# ターミナル 1
cd backend
pip install -r requirements.txt
python app.py
```

```bash
# ターミナル 2
cd frontend
npm run build
```

再度 `chrome://extensions` で `dist` を読み込み直し、拡張機能のアイコンをクリックして popup を開きます。

- 初回は **「Login with Google」** ボタンが表示されます。
- クリック → Google の同意画面 → 承認すると、ウィンドウが自動で閉じて popup 画面が **「Analyze this site」** ボタンに切り替わります。
- いったん popup を閉じて再度開くと、瞬時に **「Analyze this site」** が表示されるはずです（ネットワーク遅延を待たない UX です）。

---

## 2. ログインフローの詳細

ここからは、ボタンを押した瞬間にコードのどこで何が起きているかを、登場人物ごとに追いかけます。登場人物は 4 者です。

- **Popup (Vue)** — ユーザーが目にする画面。`App.vue` と `useAuth.ts`。
- **Background (Service Worker)** — 拡張機能の裏方。`background.ts`。
- **Flask バックエンド** — `app.py` / `auth.py`。
- **Google** — OAuth 認可サーバとユーザー情報提供。

### 全体像

ログイン周りには大きく 2 つのフェーズがあります。

- **Phase A: Popup 起動時の状態チェック** — popup を開いた瞬間に「すでにログイン済みか？」を判定する。
- **Phase B: ログイン実行** — 未ログイン時に「Login with Google」ボタンを押した後の Google 認可フロー。

---

### Phase A: Popup 起動時の状態チェック

popup を開くたびに毎回走る処理です。目的は **「ユーザーを待たせずにログイン状態を判定し、正しい UI を出す」** ことです。

#### A-1. ローカルストレージから JWT を取得する

**場所**: `frontend/src/composables/useAuth.ts` の `onMounted` 内

```ts
const stored = await chrome.storage.local.get(JWT_KEY)
applyToken(stored[JWT_KEY] as string | undefined)
```

`chrome.storage.local` は拡張機能専用の安全な領域で、通常のウェブサイトからは読み書きできません。キー `sitelens_jwt` に JWT が入っていれば取り出します。

#### A-2. JWT の中身をフロント側でデコードして期限を見る

**場所**: `frontend/src/auth/jwt.ts` の `decodeJwtPayload` と `isJwtExpired`

JWT は `header.payload.signature` の 3 パートで、payload を base64url デコードすると `{ sub, email, exp, ... }` が得られます。**署名は検証しません**（クライアント側ではサーバの秘密鍵を持っていないため不可能）。期限 `exp` が今より未来なら「とりあえず有効そう」と判断し、即座に `isAuthenticated = true` にします。

この瞬間、`App.vue` は **「Analyze this site」ボタンを表示** します。ネットワーク通信は一切発生していないため、ほぼ 0 ミリ秒で UI が出ます。

#### A-3. 裏で Flask に問い合わせて本当に有効か確認する

**場所**: `useAuth.ts` の `verifyInBackground` → `background.ts` の `handleVerify`

UI を更新した「直後」に、非同期でバックグラウンドに `VERIFY_TOKEN` メッセージを送ります。Background は JWT を `Authorization: Bearer ...` ヘッダに付けて `GET /api/auth/verify` を叩きます。

Flask 側は `@jwt_required()` デコレータが署名と期限を検証します。

- `200 OK` が返ってきた場合: 何もしません（UI はすでに正しい状態）。
- `401` / `403` が返ってきた場合: JWT を `chrome.storage.local` から削除し、画面を自動的に **「Login with Google」** に切り替えます。

  - これにより、例えば「サーバの `JWT_SECRET_KEY` を変えた」「将来的に blocklist に入れた」などの **強制無効化** が直ちに popup に反映されます。
- ネットワーク障害や 5xx の場合: ローカルの JWT には触れません。一時的な障害で勝手にログアウトさせると UX が悪いためです。

---

### Phase B: ログイン実行

Phase A で「未ログイン」と判定され、ユーザーが **「Login with Google」** ボタンを押した後の処理です。

#### B-1. 認可 URL を取得する

**場所**: `background.ts` の `handleLogin` 冒頭

Popup からの `LOGIN` メッセージを受けた Background は、まず Flask の `POST /api/auth/google/url` を叩きます。

#### B-2. Flask が認可 URL を組み立てる

**場所**: `backend/auth.py` の `google_url` ルート

ここでは抽象化された OAuth ライブラリを使わず、URL を文字列で直接組み立てます。以下の要素が登場します。

1. **PKCE ペアの生成** (`_make_pkce_pair`)
   - `code_verifier` = 64 バイトランダムを base64url したもの
   - `code_challenge` = SHA-256(code_verifier) を base64url したもの
   - PKCE は「認可コードが盗まれても、`code_verifier` を知らない第三者はトークン交換できない」仕組みです。拡張機能のように配布物として秘密を保持しにくい環境では追加のガードになります。
2. **state の生成** (`_build_state`)
   - `state` は CSRF 対策のパラメータで、Google に渡して戻ってくる値を照合します。
   - サーバ側に DB を持たせたくないため、**署名付き stateless 方式** を採用しています。
     - payload = `timestamp | nonce | code_verifier` を base64url
     - sig = `HMAC-SHA256(OAUTH_STATE_SECRET, payload)`
     - `state = payload.sig`
   - この形式にすることで、サーバを再起動してもワーカーが複数あっても、state の正当性は HMAC だけで検証できます。また `code_verifier` をここに埋め込んでおくことで、callback 時にもう一度 state から取り出せます。
3. **認可 URL の連結**
   ```
   https://accounts.google.com/o/oauth2/v2/auth
     ?client_id=<GOOGLE_CLIENT_ID>
     &redirect_uri=<OAUTH_REDIRECT_URI>
     &response_type=code
     &scope=openid%20email%20profile
     &state=<上で作った state>
     &code_challenge=<code_challenge>
     &code_challenge_method=S256
     &access_type=online
     &prompt=select_account
   ```

この URL が JSON で Background に返ります。

#### B-3. Chrome が Google の認証ウィンドウを開く

**場所**: `background.ts` の `chrome.identity.launchWebAuthFlow` 呼び出し

```ts
chrome.identity.launchWebAuthFlow(
  { url: auth_url, interactive: true },
  (responseUrl) => { ... }
)
```

Chrome は内部で専用の認証ウィンドウを開き、ユーザーを Google ログイン画面に誘導します。

#### B-4. ユーザーが Google 上で承認する

ユーザーは Google アカウントでログインし、**「SiteLens5 に openid / email / profile へのアクセスを許可する」** という同意画面で **許可** を押します。

#### B-5. Chrome がリダイレクトを自動的に捕捉する

Google は承認後、`https://<EXTENSION_ID>.chromiumapp.org/?code=...&state=...` にリダイレクトします。このドメイン（`chromiumapp.org`）は実在しないダミードメインで、Chrome の拡張機能だけが捕捉できる特別なものです。

Chrome はリダイレクト URL を検出した瞬間に認証ウィンドウを自動で閉じ、その URL を `launchWebAuthFlow` のコールバックに渡します。

#### B-6. Background が code と state を取り出す

**場所**: `background.ts` の `handleLogin` 後半

```ts
const parsed = new URL(redirectUrl)
const code = parsed.searchParams.get('code')
const state = parsed.searchParams.get('state')
```

URL パラメータから `code` と `state` を抜き出します。`error` パラメータがある場合（ユーザーがキャンセルした等）はここで弾きます。

#### B-7. Background が Flask に code と state を送る

```ts
fetch(AUTH_CALLBACK_ENDPOINT, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ code, state }),
})
```

`POST /api/auth/google/callback` を叩きます。

#### B-8. Flask が state を検証する

**場所**: `backend/auth.py` の `_verify_state`

受け取った `state` を `payload.sig` に分割し、`HMAC-SHA256(OAUTH_STATE_SECRET, payload)` を再計算して一致を確認します。`hmac.compare_digest` を使うことで、タイミング攻撃を防いでいます。

さらに、payload に埋め込まれた `timestamp` が **10 分以内** であることを確認します。これで「昔発行された state を攻撃者が使い回す」のを防ぎます。

検証が通れば、payload から `code_verifier` を取り出します。

#### B-9. Flask が Google のトークンエンドポイントに直接アクセスする

**場所**: `backend/auth.py` の `_exchange_code_for_tokens`

```python
requests.post(
    "https://oauth2.googleapis.com/token",
    data={
        "code": code,
        "client_id": GOOGLE_CLIENT_ID,
        "client_secret": GOOGLE_CLIENT_SECRET,
        "redirect_uri": OAUTH_REDIRECT_URI,
        "grant_type": "authorization_code",
        "code_verifier": code_verifier,
    },
)
```

ここが **「client_secret を絶対にブラウザに渡さない」** という要件を満たしている部分です。client_secret は Flask の環境変数にしか存在せず、Chrome 拡張には一切流れません。Google はこのリクエストを検証し、アクセストークンを返します。

#### B-10. Flask がユーザー情報を取得する

**場所**: `backend/auth.py` の `_fetch_userinfo`

```python
requests.get(
    "https://openidconnect.googleapis.com/v1/userinfo",
    headers={"Authorization": f"Bearer {access_token}"},
)
```

Google のアクセストークンを使って OIDC userinfo エンドポイントを叩き、`sub`（Google のユーザー一意 ID）、`email`、`name` を取得します。

> この直後、本来ならここで「このユーザーが DB にいなければ作成する」という upsert 処理が入りますが、今回はユーザー DB の仕様が未決定のため、コード内に英語で TODO コメントだけ残しています（`# TODO: persist or upsert user record ...`）。

#### B-11. Flask が独自の JWT を発行する

**場所**: `backend/auth.py` 内の `create_access_token` 呼び出し

```python
jwt_token = create_access_token(
    identity=sub,
    additional_claims={"email": email, "name": name},
    expires_delta=timedelta(days=7),
)
return jsonify({"jwt": jwt_token}), 200
```

`flask-jwt-extended` で HS256 の JWT を発行します。

- `identity` には Google の `sub`（Google 内で変わらないユーザー ID）を入れます。
- `additional_claims` に `email` と `name` を入れ、フロントが表示に使えるようにします。
- 有効期限は 7 日です。それ以降は再ログインが必要です（今回は refresh token は実装していません）。

この JWT の署名鍵は `JWT_SECRET_KEY` で、Flask のみが持っています。**Google 由来のアクセストークンはこの時点で捨てます**（将来 Google API を叩く必要が出てきたら保持設計を追加）。

レスポンス形式はユーザー指定通り、シンプルに `{"jwt": "..."}` だけです。

#### B-12. Background が JWT を保存し、UI に成功を伝える

**場所**: `background.ts` の `handleLogin` 末尾

```ts
await chrome.storage.local.set({ [JWT_KEY]: jwt })
return { ok: true, kind: 'login', jwt, email: payload.email, exp: payload.exp }
```

JWT を `chrome.storage.local` に保存し、popup に成功レスポンスを返します。

Popup (`useAuth.ts`) はこれを受けて `isAuthenticated = true` にし、`App.vue` の表示が **「Login with Google」** から **「Analyze this site」** に切り替わります。ログインフロー完了です。

---

## 3. 補足: 設計上のポイント

### なぜ stateless な HMAC 署名の state を使うのか

一般的な OAuth 実装では、state をサーバ側メモリや Redis に保存して突き合わせます。しかしこれは以下の弱点があります。

- Flask を複数ワーカーで起動すると、発行したワーカーと callback を処理するワーカーが別だと検証に失敗する。
- サーバを再起動すると進行中の全セッションが壊れる。
- Redis などの外部依存を増やしたくない。

HMAC 署名方式ならシークレットさえ共有していればどのワーカーでも検証でき、追加インフラも不要です。

### なぜ PKCE を入れたのか

「client_secret はサーバに留めているので本当は PKCE 不要では？」という疑問は正当です。ただし今回の構成では、Google から拡張機能経由で認可コードが Flask に流れます。

- もし Background が悪意あるコードに置き換わった（サプライチェーン攻撃など）場合、PKCE がないと認可コードだけでトークン交換される恐れがあります。
- PKCE を入れておけば、code_verifier を持たない者にはコードを盗んでも意味がありません。

コード量もわずかで、堅牢化コストは非常に低いため採用しています。

### Phase A で「先に UI を更新してから非同期で検証する」理由

シンプルに「サーバに verify して結果が返ってきたら UI を更新する」方式にすると、popup が開いてから 200〜500ms ほど何も表示されない時間が発生します。この体感は悪いです。

一方、JWT の期限をローカルで見るだけなら 0ms で判定できるため、**「まず信じて表示、裏で裏取り」** という二段構成にしました。万が一サーバ側で無効と判断されても、裏取りが返ってきたタイミングで即座にログイン画面に切り替わるので安全性は担保されています。

---

## 4. 今回のスコープに含まれないこと（将来タスク）

以下は今回の変更には入っていません。コード内に英語の TODO コメントで印を残してあります。

- **ユーザー DB 化** — 現在は JWT だけで完結し、ユーザー情報をサーバ側に永続化していません。ユーザー履歴や課金など、個別ユーザーに紐づくデータを扱うようになったら SQLAlchemy + User モデルを導入してください。該当箇所は `backend/auth.py` の `google_callback` 内 `# TODO: persist or upsert user record ...`。
- **`/api/analyze` の JWT 保護** — 今回は認証導入のみで、既存の解析 API はそのまま誰でも叩ける状態です。次のステップとして `@jwt_required()` を付け、Background 側で `Authorization: Bearer` ヘッダを付けるようにすれば、ログイン済みユーザーだけが解析を実行できるようになります。
- **JWT 強制無効化（blocklist）** — `backend/auth.py` の `verify` 内 `# TODO: check jti against a revocation list here` の箇所に、DB ベースの blocklist チェックを入れれば、ログアウト時や不正検知時に JWT を即座に無効化できます。Phase A の裏側検証がすでに差し込み口として機能するように設計してあります。
- **リフレッシュトークン** — 7 日経つと強制的に再ログインになります。長期ログインを維持したい場合はリフレッシュトークン機構を追加してください。
