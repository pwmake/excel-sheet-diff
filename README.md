# Excel Sheet Diff

Compare attributes across sheets from two Excel files (`.xls` / `.xlsx`) strictly client-side in the browser, deployable on **Cloudflare Pages** or **self-hosted on any VPS via Docker** behind a shared-password gate.

![01](./img/01.png)
![02](./img/02.png)

## Features

- **100% Client-Side Parsing:** Excel files are parsed locally via SheetJS (`xlsx`) and never uploaded to a server.
- **Bilingual UI (English & 中文):** Built-in `EN / 中文` switcher in both the login screen and app header, persisted in `localStorage`.
- **Optional Password Gate:** If `APP_PASSWORD` is configured, verifies the shared password and issues HMAC-SHA256 signed `HttpOnly` session cookies (`SESSION_SECRET`) on both Cloudflare Pages (`functions/`) and Docker (`server.mjs`). If `APP_PASSWORD` is omitted, anonymous access is allowed automatically and the Logout button is hidden.
- **Auto Header Detection & Override:** Scans the first 15 rows to skip single-cell title banners and detect column headers automatically, with manual 1-indexed override and live column preview.
- **Flexible Column Mapping:** Independent key column selectors plus 1 or more value column pairs (`Numeric` with `1e-6` epsilon tolerance or `Text`).
- **Duplicate Key Detection & Blank Drift Flagging:** Highlights duplicate keys and flags blank-vs-number discrepancies.
- **KPI Summary, Filter Tabs, Search & CSV Export:** Exports filtered results as `.csv` with UTF-8 BOM (`\uFEFF`) so Chinese characters open properly in Excel.

---

## Local Development & Testing

### 1. Install Dependencies

```bash
npm install
```

### 2. Run Unit & Acceptance Tests

```bash
npm test
```

### 3. Configure Local Auth Secrets

Copy `.dev.vars.example` to `.dev.vars` (gitignored):

```bash
cp .dev.vars.example .dev.vars
```

Edit `.dev.vars` to set your local `APP_PASSWORD` and `SESSION_SECRET`.

### 4. Build & Run Locally with Wrangler Pages Dev

```bash
npm run build
npx wrangler pages dev dist
```

Open `http://localhost:8788` in your browser and sign in with the `APP_PASSWORD` from `.dev.vars`.

---

## Cloudflare Pages Deployment

### Option A: Git Integration (Cloudflare Dashboard)

1. Push this repository to GitHub / GitLab.
2. In the **Cloudflare Dashboard**, go to **Workers & Pages → Create → Pages → Connect to Git**.
3. Configure build settings:
   - **Framework preset:** `Vite` (or `None`)
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. *(Optional)* Add **Environment Variables (Encrypted / Secret)** under **Settings → Environment variables** for both **Production** and **Preview** if you want to enable the password gate (leave `APP_PASSWORD` unset to allow anonymous access):
   - `APP_PASSWORD`: Shared password to unlock the app.
   - `SESSION_SECRET`: Long random string (e.g. `openssl rand -hex 32`) required when `APP_PASSWORD` is set.
5. Trigger a deployment. Cloudflare automatically deploys `dist/` along with `functions/`.

### Option B: Direct CLI Deployment via Wrangler

```bash
npm run build
npx wrangler pages deploy dist --project-name excel-sheet-diff
```

Then set the secrets on the Cloudflare Pages project:

```bash
npx wrangler pages secret put APP_PASSWORD --project-name excel-sheet-diff
npx wrangler pages secret put SESSION_SECRET --project-name excel-sheet-diff
```

---

## Self-Hosted VPS Deployment (Docker)

You can host the application on any Linux VPS using the included multi-stage `Dockerfile` and standalone Node.js server (`server.mjs`), which enforces the same HMAC-SHA256 password gate without requiring Cloudflare Pages.

### Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `APP_PASSWORD` | No | — | Shared password to enable the login gate; leave unset to allow anonymous access |
| `SESSION_SECRET` | Only if `APP_PASSWORD` is set | — | Random secret (`>= 32` chars) used to sign `HttpOnly` session cookies |
| `PORT` | No | `8080` | HTTP port inside the container |
| `COOKIE_SECURE` | No | `auto` | `auto` sets `Secure` when `X-Forwarded-Proto: https` is present; set `true` or `false` to override |

Generate a strong `SESSION_SECRET`:

```bash
openssl rand -hex 32
```

### Option 1: Docker CLI

1. **Build the image** on your VPS:

```bash
docker build -t excel-sheet-diff:latest .
```

2. **Run the container** (binding to localhost `127.0.0.1:8080` if using a reverse proxy, or `8080:8080` for direct access):

```bash
docker run -d \
  --name excel-sheet-diff \
  --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  -e APP_PASSWORD="your-strong-password" \
  -e SESSION_SECRET="$(openssl rand -hex 32)" \
  excel-sheet-diff:latest
```

3. **Verify container health:**

```bash
curl http://127.0.0.1:8080/healthz
# Output: ok
```

### Option 2: Docker Compose

Create a `.env` file on your VPS (never commit it):

```env
APP_PASSWORD=your-strong-password
SESSION_SECRET=replace-with-output-of-openssl-rand-hex-32
```

Create `docker-compose.yml`:

```yaml
services:
  excel-sheet-diff:
    build: .
    container_name: excel-sheet-diff
    restart: unless-stopped
    ports:
      - "127.0.0.1:8080:8080"
    env_file:
      - .env
    environment:
      - PORT=8080
      - COOKIE_SECURE=auto
```

Start or rebuild after pulling updates:

```bash
docker compose up -d --build
```

### Putting HTTPS in Front (Recommended on a VPS)

Always terminate TLS with a reverse proxy so passwords and session cookies are encrypted in transit.

#### Caddy (Automatic HTTPS)

```caddyfile
diff.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

#### Nginx

```nginx
server {
    listen 443 ssl http2;
    server_name diff.example.com;

    # ssl_certificate / ssl_certificate_key ...

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

> **Note:** When forwarding `X-Forwarded-Proto: https` (default in Caddy and shown in the Nginx config above), `COOKIE_SECURE=auto` automatically marks the session cookie as `Secure`. If you test over plain HTTP without TLS, leave `COOKIE_SECURE=auto` (or `false`) so browsers accept the session cookie.
