# 🌦️ Weather X — Implementation Plan: Database Removal & Navigation Migration

> **Target Version:** Weather X v5.0  
> **Date:** 2026-11-21  
> **Status:** Proposed / Ready for Review  

---

## 🎯 Executive Summary & Objectives

The goal of this implementation is to transition the platform into **Weather X** (a comprehensive, full-spectrum weather intelligence platform including Doppler Radar, Satellite CTT, NWP Numerical Weather Prediction models, 3D atmospheric exploration, and real-time lightning) while solving a critical server resource issue on Hostinger:

1. **Lightning Database Removal (Eliminating ~809 MB SQLite Bloat):**
   - The current SQLite database (`database/lightning.sqlite`) has reached **~809 MB**, consuming precious hosting disk space and disk I/O on Hostinger.
   - We will eliminate persistent database storage of historical strikes and transition to a **zero-database, ultra-lightweight rolling JSON cache** (`< 1.5 MB`).
   - Real-time lightning mapping will remain **100% active and functional** on live maps using recent in-memory/JSON data without saving historical records to disk.

2. **Seamless Navigation & Page Replacement:**
   - The user has already duplicated `Bihar_Lightning.html` → `Bihar.html` and `India_Lightning.html` → `India.html`.
   - Update all navigation bars, universal sidebars, headers, quick palettes, and cross-links to use `Bihar.html` and `India.html`.
   - Implement fail-safe instant redirects on `Bihar_Lightning.html` and `India_Lightning.html` to prevent broken links or bookmarks.

3. **Weather X Rebranding:**
   - Update titles, meta tags, and header badges from lightning-only identifiers to **Weather X** (e.g., "Weather X — Bihar Weather & Radar Hub" and "Weather X — India Meteorological Intelligence").

4. **Hostinger Hosting Optimization Guide:**
   - Provide clear, safe instructions to delete the massive `.sqlite` file on Hostinger File Manager and optimize cron jobs.

---

## 🏗️ Architectural Options & Decision

### Option 1 (Recommended — Best Industry Standard): Lightweight Rolling JSON Cache + Complete Database Decoupling
- **How it works:**
  - Live lightning strikes for the current window (e.g., last 90 minutes) are fetched dynamically from NOVA/IITM/ILDN and stored in a single rolling file (`data/live_lightning.json`).
  - File size is strictly capped (`~1 MB`), constantly overwriting rather than appending.
  - All database write queries in PHP (`fetch_nova_lightning.php`, `cron_fetch_lightning.php`, `save_lightning.php`) are disabled.
  - The massive `database/lightning.sqlite` (809 MB) is permanently deleted.
- **Pros:**
  - **Instantly frees ~809 MB** of Hostinger disk space.
  - **Zero database locks or crashes** from concurrent visitors or cron processes.
  - Live maps on `Bihar.html` and `India.html` continue to work smoothly with zero disruption.
  - Zero ongoing maintenance required.
- **Cons:**
  - Historical archival (querying what struck 6 months ago) is not stored on Hostinger. (This is desirable since the user explicitly requested removing stored records).

### Option 2: Retain Database with Daily Auto-Prune (Older than 24 Hours)
- **How it works:** Keep SQLite but run a daily `DELETE WHERE stroke_time < date('now', '-1 day')` and `VACUUM`.
- **Why NOT Recommended:** Still risks database file corruption during concurrent read/writes on shared hosting, produces high disk I/O, and does not fulfill the user's explicit requirement to remove the database.

> 🏆 **Selected Approach:** **Option 1 (Recommended)**

---

## 📋 Comprehensive File Change Matrix

| File Path | Status | Action Required |
|---|---|---|
| `database/lightning.sqlite` | **Delete / Retire** | Remove 809 MB file; stop database creation |
| `fetch_nova_lightning.php` | **Modify** | Remove/comment out lines 417-451 (SQLite insertion block); keep live JSON feed generation |
| `cron_fetch_lightning.php` | **Modify** | Remove SQLite batch insert; retain lightweight JSON cache output (`data/live_lightning.json`) |
| `api/cron_fetch_lightning.php`| **Modify** | Align with root fetcher; disable DB writes |
| `api/save_lightning.php` | **Modify** | Neutralize DB insert or return lightweight response |
| `api/sync_lightning_feed.php` | **Modify** | Bypass DB insertion logic |
| `sidebar.html` | **Modify** | Replace `Bihar_Lightning.html` & `India_Lightning.html` links with `Bihar.html` & `India.html`; update labels |
| `js/sidebar_component.js` | **Modify** | Update HTML strings, quick command palette (`cmdItems`), and fallback redirection URLs |
| `index.html` | **Modify** | Update top header buttons (lines 939-943) to link to `Bihar.html` and `India.html` |
| `Bihar.html` | **Modify** | Update `<title>`, `<meta>`, header badges to **Weather X Bihar**, switch button (line 4242) to `India.html` |
| `India.html` | **Modify** | Update `<title>`, `<meta>`, header badges to **Weather X India**, switch button (line 4276) to `Bihar.html` |
| `Bihar_Lightning.html` | **Modify (Redirect)** | Add instant 301/JavaScript redirect to `Bihar.html` |
| `India_Lightning.html` | **Modify (Redirect)** | Add instant 301/JavaScript redirect to `India.html` |
| `HOSTINGER_LIGHTNING_SETUP_GUIDE.md` | **Update** | Update documentation to reflect Weather X architecture and safe DB deletion steps |

---

## 🛠️ Step-by-Step Implementation Tasks

### Task 1: Decouple & Remove Database Storage Logic
- [ ] **1.1:** Edit `fetch_nova_lightning.php`:
  - Locate lines 417-451 (the `Sync to SQLite Database` block).
  - Remove/disable the SQLite PDO transaction and insert statements.
  - Ensure the script still outputs the GeoJSON/JSON and writes the fresh rolling snapshot to `data/live_lightning.json` and `data/live_lightning_iitm.json`.
- [ ] **1.2:** Edit `cron_fetch_lightning.php`:
  - Disable `$stmt->execute(...)` and `$pdo_lightning->commit()` in the loop (lines 201-233).
  - Preserve the creation of `$cachePayload` for `data/live_lightning.json` and `data/live_lightning_ildn.json`.
- [ ] **1.3:** Edit `api/cron_fetch_lightning.php` and `api/save_lightning.php` to ensure no background script attempts to write to SQLite.
- [ ] **1.4:** Remove `database/lightning.sqlite` from local workspace (freeing 809 MB immediately). Ensure `.gitignore` ignores `*.sqlite`.

---

### Task 2: Navigation & Link Migration (`Bihar.html` & `India.html`)
- [ ] **2.1: Update `sidebar.html`**:
  - Replace `href="Bihar_Lightning.html"` → `href="Bihar.html"` (line 229).
  - Replace `href="India_Lightning.html"` → `href="India.html"` (line 235).
  - Replace `href="Bihar_Lightning.html?radar=1"` → `href="Bihar.html?radar=1"` (line 244).
  - Replace `href="India_Lightning.html?model=1"` → `href="India.html?model=1"` (line 250).
  - In `cmdItems` (lines 623-624):
    - `{ title: 'Live Bihar Weather & Radar Map', url: 'Bihar.html', ... }`
    - `{ title: 'Live India Weather & Radar Map', url: 'India.html', ... }`
  - Update label text from `Live Bihar ⚡ Map` to `🌾 Bihar Weather & Radar` and `Live India ⚡ Map` to `🇮🇳 India Weather & Radar`.
- [ ] **2.2: Update `js/sidebar_component.js`**:
  - Update inner HTML template links (lines 264, 270, 279, 285).
  - Update fallback redirection handlers:
    - Line 693: `window.location.href = 'Bihar.html?radar=1';`
    - Line 712: `window.location.href = 'India.html?model=1';`
  - Update `cmdItems` array (lines 719-722) to use `Bihar.html` and `India.html`.
- [ ] **2.3: Update `index.html`**:
  - Lines 939-944: Change buttons to link to `Bihar.html` and `India.html` with updated titles:
    - `Bihar Live Map` (`Bihar.html`)
    - `India Live Map` (`India.html`)
- [ ] **2.4: Update Inter-page Links in `Bihar.html` and `India.html`**:
  - In `Bihar.html` (line 4242): Update switch button from `India_Lightning.html` to `India.html`.
  - In `India.html` (line 4276): Update switch button from `Bihar_Lightning.html` to `Bihar.html`.

---

### Task 3: Weather X Branding & Meta Updates
- [ ] **3.1: Update `Bihar.html`**:
  - Title: `<title>Weather X — Bihar Interactive Weather & Doppler Radar Map</title>`
  - Meta description: Update to reflect Weather X multi-layer weather intelligence (Radar, Satellite, Lightning, Storm Tracking).
  - Header badge/branding: Set to **Weather X Bihar**.
- [ ] **3.2: Update `India.html`**:
  - Title: `<title>Weather X — All-India Weather, Satellite & NWP Model Forecast Hub</title>`
  - Meta description: Update to reflect Weather X nationwide weather intelligence.
  - Header badge/branding: Set to **Weather X India**.

---

### Task 4: Backward Compatibility & Redirects
- [ ] **4.1:** Update `Bihar_Lightning.html`:
  - Add instant meta-refresh & JavaScript 301 redirection to `Bihar.html`:
    ```html
    <meta http-equiv="refresh" content="0; url=Bihar.html">
    <script>window.location.replace("Bihar.html" + window.location.search + window.location.hash);</script>
    ```
- [ ] **4.2:** Update `India_Lightning.html`:
  - Add instant meta-refresh & JavaScript 301 redirection to `India.html`:
    ```html
    <meta http-equiv="refresh" content="0; url=India.html">
    <script>window.location.replace("India.html" + window.location.search + window.location.hash);</script>
    ```
  - This guarantees that existing search engine indexing, user bookmarks, or external shares do not encounter 404 errors.

---

### Task 5: Hostinger File Manager & Server Cleanup Guide
- Provide a clear Hindi/English step-by-step guide for the user to execute on Hostinger:
  1. Open **Hostinger hPanel** → **File Manager**.
  2. Navigate to `public_html/swfc/Lightning/database/` (or current project folder).
  3. Select **`lightning.sqlite`** and click **Delete** (Trash bypass) → **Instantly frees ~809 MB**.
  4. Upload modified PHP files (`fetch_nova_lightning.php`, `cron_fetch_lightning.php`, etc.).
  5. Check **Cron Jobs** in hPanel:
     - Ensure the cron job runs `cron_fetch_lightning.php` which now only creates the lightweight JSON cache (`< 1 MB`) and will never recreate an 800 MB database.

---

### Task 6: Verification & Quality Assurance
- [ ] **6.1:** Run local PHP server (`php -S localhost:8080`) and test in browser.
- [ ] **6.2:** Verify navigation from:
  - Sidebar → Bihar (`Bihar.html`) & India (`India.html`).
  - Radar & NWP Model forecast shortcuts (`Bihar.html?radar=1`, `India.html?model=1`).
  - Command palette (`Ctrl + K`).
  - Inter-page switch buttons in Floating Control Drawers.
- [ ] **6.3:** Test live lightning feed:
  - Trigger `fetch_nova_lightning.php?source=IITM&window_min=90`.
  - Confirm HTTP 200 response with live stroke counts.
  - Verify that `database/lightning.sqlite` is NOT created or modified.
- [ ] **6.4:** Check old URLs (`Bihar_Lightning.html` & `India_Lightning.html`) redirect seamlessly.

---

## 🔒 Safety & Non-Destructive Principles
- **No data loss of live mapping:** The live map continues to fetch and render recent strikes via `fetch_nova_lightning.php` / `live_lightning.json`.
- **Zero downtime:** The redirect approach ensures both old and new URLs work concurrently during the transition.
- **Immediate Disk Recovery:** Removing the 809 MB file relieves server quota warnings on Hostinger immediately.
