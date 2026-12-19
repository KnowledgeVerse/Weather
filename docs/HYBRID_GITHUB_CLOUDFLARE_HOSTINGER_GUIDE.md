# Hybrid Hosting Architecture Guide: GitHub + Cloudflare Workers + Hostinger Backend

Is guide me bataya gaya hai ki kaise aap kisi bhi **Frontend (HTML/CSS/JS) + PHP/Database Backend** project ko **GitHub** se **Cloudflare Workers (Static Assets)** par host kar sakte hain, jabki saari dynamic PHP/DB APIs aapke **Hostinger** server se run hongi.

---

## 1. Architecture Overview (Kaise Kaam Karta Hai)

- **Cloudflare Workers (Static Assets):** HTML, CSS, JS, GeoJSON, aur images ko global edge se ultra-fast serve karta hai (GitHub push par auto-deploy).
- **Hostinger Server:** PHP scripts, database (MySQL / SQLite), aur server-side relays/cron jobs run karta hai.
- **Edge Reverse Proxy (`worker.js`):** Jab browser `/api/...` ya koi `.php` route call karta hai, to Cloudflare Worker use **same-origin** par intercept karke `HOSTINGER_ORIGIN` par forward karta hai aur response wapas browser ko deta hai.

```mermaid
flowchart LR
    User["Browser (https://your-app.domain.com)"] -->|"Static: HTML / CSS / JS"| CF["Cloudflare Worker (env.ASSETS)"]
    User -->|"Dynamic: /api/*.php"| Worker["Cloudflare Worker Proxy (worker.js)"]
    Worker -->|"Forward via HOSTINGER_ORIGIN"| Hostinger["Hostinger PHP + Database"]
    Hostinger -->|"JSON / PNG / GIF / HTML / CSV"| Worker
    Worker -->|"Same-Origin Response (No CORS Issue)"| User
    GitHub["GitHub Repo (main)"] -->|"Auto Build & Deploy"| CF
```

### Is Architecture Ke Main Fayde
1. **Zero Existing JS Rewrite:** Existing frontend me `fetch('api/xyz.php')`, `img.src`, aur `iframe.src` jaise calls ko change nahi karna padta.
2. **Zero CORS & Iframe Errors:** Browser ke liye API aur UI **same origin** par rehte hain.
3. **Hostinger 100% Untouched:** Department / primary site Hostinger par pehle jaisi chalti rehti hai.
4. **Public Repo Safe:** Credentials aur PHP database configs `.gitignore` aur `.assetsignore` ke through protected rehte hain.

---

## 2. Step-by-Step Implementation (Kisi Bhi Project Ke Liye)

### Step 1: Security — `.gitignore` Update Karein
GitHub par push karne se pehle saari sensitive files, databases, aur runtime caches ko exclude karein:

```gitignore
# Credentials & Secrets (NEVER push to GitHub)
api/db_config.php
api/*credentials*.php
*credentials*
.env

# Databases, Runtime Caches & Logs
database/*.sqlite
*.sqlite
data/cache/
data/archives/
*.log

# Build Packages & Local Scratch
*.zip
.vscode/
scratch/
__pycache__/
*.bak
*.tmp
```

---

### Step 2: `wrangler.jsonc` Banayein (Project Root)
Ye Cloudflare Workers ko batata hai ki static assets root folder (`.`) me hain aur PHP routes pehle `worker.js` ke through jayenge:

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "your-project-name",
  "main": "worker.js",
  "compatibility_date": "2026-12-01",
  "assets": {
    "directory": ".",
    "binding": "ASSETS",
    "run_worker_first": [
      "/api/*",
      "/fetch_nova_lightning.php",
      "/fetch_lightning.php"
    ]
  }
}
```

> **Note:** Agar aapke project me sirf `/api/*` endpoints hain (root me koi `.php` endpoint nahi), to `run_worker_first` me sirf `["/api/*"]` rakhein.

---

### Step 3: `.assetsignore` Banayein (Project Root)
Taaki PHP source files, backend folders, docs, aur configs Cloudflare static bundle me upload na hon:

```text
api/
functions/
scripts/
docs/
tests/
vendor/
database/
*.php
*.py
*.md
worker.js
wrangler.jsonc
.git/
.gitignore
.htaccess
```

---

### Step 4: `worker.js` Banayein (Project Root)
Ye Worker static assets ko `env.ASSETS` se serve karega aur backend API routes ko `env.HOSTINGER_ORIGIN` par proxy karega:

```javascript
/**
 * Cloudflare Worker + Static Assets Reverse Proxy
 *
 * Environment Variable required in Cloudflare Dashboard:
 *   HOSTINGER_ORIGIN = https://your-hostinger-domain.com
 */
const ROOT_PHP_ROUTES = new Set([
  '/fetch_nova_lightning.php',
  '/fetch_lightning.php'
]);

export default {
  async fetch(request, env) {
    const incomingUrl = new URL(request.url);
    const isPhpApiRoute =
      incomingUrl.pathname.startsWith('/api/') ||
      ROOT_PHP_ROUTES.has(incomingUrl.pathname);

    // 1. Static files -> serve from Cloudflare Edge Assets
    if (!isPhpApiRoute) {
      return env.ASSETS.fetch(request);
    }

    // 2. CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With'
        }
      });
    }

    // 3. Validate HOSTINGER_ORIGIN
    const hostingerOrigin = String(env.HOSTINGER_ORIGIN || '').trim().replace(/\/+$/, '');
    if (!hostingerOrigin) {
      return new Response(
        JSON.stringify({
          status: 'error',
          message: 'HOSTINGER_ORIGIN variable is not configured in Cloudflare Worker Settings.'
        }),
        {
          status: 502,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        }
      );
    }

    // 4. Proxy request to Hostinger
    const targetUrl = `${hostingerOrigin}${incomingUrl.pathname}${incomingUrl.search}`;
    const fwdHeaders = new Headers();
    for (const h of ['Accept', 'Content-Type', 'User-Agent']) {
      const val = request.headers.get(h);
      if (val) fwdHeaders.set(h, val);
    }

    const init = {
      method: request.method,
      headers: fwdHeaders,
      redirect: 'follow'
    };
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      init.body = request.body;
    }

    try {
      const upstream = await fetch(targetUrl, init);
      const respHeaders = new Headers(upstream.headers);
      respHeaders.set('Access-Control-Allow-Origin', '*');
      respHeaders.delete('X-Frame-Options');
      respHeaders.delete('Content-Security-Policy');
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: respHeaders
      });
    } catch (err) {
      return new Response(
        JSON.stringify({
          status: 'error',
          message: 'Upstream Hostinger API unreachable',
          detail: String(err && err.message ? err.message : err)
        }),
        {
          status: 502,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        }
      );
    }
  }
};
```

---

### Step 5 (Optional): `api/.htaccess` & Browser API Bridge
Agar aap chahein ki static frontend kabhi **GitHub Pages** (`*.github.io`, jahan Worker nahi hota) par bhi direct Hostinger ko call kar sake, to:

1. **`api/.htaccess`** (Hostinger par CORS allow karne ke liye):
   ```apache
   <IfModule mod_headers.c>
       Header always set Access-Control-Allow-Origin "*"
       Header always set Access-Control-Allow-Methods "GET, POST, OPTIONS"
       Header always set Access-Control-Allow-Headers "Content-Type, Authorization, X-Requested-With"
   </IfModule>

   <IfModule mod_rewrite.c>
       RewriteEngine On
       RewriteCond %{REQUEST_METHOD} OPTIONS
       RewriteRule ^(.*)$ $1 [R=204,L]
   </IfModule>
   ```
2. **`js/deploy_config.js` + `js/api_bridge.js`**: `<head>` me load karein taaki static-only host (`*.github.io`) par `fetch`, `XHR`, `img.src`, `iframe.src` automatically `HOSTINGER_ORIGIN` par route ho jayein, aur Cloudflare/Hostinger par native same-origin path use ho.

---

## 3. GitHub & Cloudflare Dashboard Setup Checklist

1. **GitHub Push:**
   ```powershell
   git init
   git branch -M main
   git add .
   git commit -m "Setup Cloudflare Worker static assets & Hostinger API proxy"
   git remote add origin https://github.com/<username>/<repo>.git
   git push -u origin main
   ```
2. **Cloudflare Dashboard:**
   - **Workers & Pages → Create → Import a repository** → apna GitHub repo select karein (`npx wrangler deploy` automatic chalega).
   - **Settings → Variables and Secrets → `+ Add`**:
     - **Variable name:** `HOSTINGER_ORIGIN`
     - **Value:** `https://aapka-hostinger-domain.com` *(bina trailing `/` ke)*
   - **Deployments** se latest build deploy/retry karein.
3. **Hostinger:**
   - Normal PHP + DB files Hostinger par upload rakhein (koi extra server change required nahi).

---

## 4. Doosre Project Me Paste Karne Ke Liye Ready Prompt

> "Mujhe is project ko **GitHub + Cloudflare Workers (Static Assets)** par host karna hai, jabki saari **PHP / backend API calls (`/api/*` aur root `.php` endpoints)** mere **Hostinger** server se run hongi.
> Mere liye ye setup kar do:
> 1. `.gitignore` update karo taaki saari credential/DB config files, `.sqlite`, `.log`, cache folders, aur `.zip` files GitHub par na jayein.
> 2. `wrangler.jsonc`, `worker.js`, aur `.assetsignore` banao jisme Cloudflare Worker static UI ko `env.ASSETS` se serve kare aur `/api/*` (plus koi root `.php` endpoints) ko `env.HOSTINGER_ORIGIN` par reverse-proxy kare (CORS + GET/POST + binary/JSON/iframe support ke saath).
> 3. Hostinger backend par koi breaking change na ho aur `api/.htaccess` me optional CORS headers bhi add kar do."
