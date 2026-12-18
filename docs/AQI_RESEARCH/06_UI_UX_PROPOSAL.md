# 06_UI_UX_PROPOSAL — Sidebar & Map Interface Specification
**Research Date:** November 24, 2026  
**Auditor:** Antigravity AI Meteorological Systems Engineering Team  
**Scope:** UI/UX specification for embedding AQI into the SWFC India Weather Map Priority Layers segment, styling map popups, and presenting the real-time Most Polluted Cities ranking viewer.

---

## 1. Priority Layers Placement Architecture

The user has specified an exact structural location:
> **"Priority Layers me ek new option AQI ko add kijiye 3D Explorer se pahle"**

### Proposed Priority Segment Layout (`.wls-priority-segment`):

```mermaid
graph LR
    subgraph Priority_Layers_Segment["Priority Layers (Core Meteorological Bar)"]
        Card1["⚡ Lightning<br/>Strokes & Clusters"]
        Card2["🛰️ Satellite<br/>Himawari-9 AHI IR/Vis"]
        Card3["🍃 AQI Air Quality<br/>CPCB Stations & Smog<br/>★ NEW OPTION"]
        Card4["🧊 3D Explorer<br/>Weather Volume"]
    end

    Card1 --> Card2
    Card2 --> Card3
    Card3 --> Card4
```

### HTML Wireframe for the New AQI Card:

```html
<!-- Card 3: 🍃 Air Quality (AQI) Layer (Positioned Before 3D Explorer) -->
<div class="wls-switch-card" id="wlsCardAQI" onclick="selectSidebarWeatherMode('aqi')" title="🍃 Air Quality Intelligence (Click to Configure)">
  <div class="wls-card-left">
    <div class="wls-card-icon aqi-icon">
      <span style="font-size:12px; line-height:1;">🍃</span>
    </div>
    <div class="wls-card-meta">
      <div class="wls-card-title">Air Quality</div>
      <div class="wls-card-sub">CPCB AQI &amp; Smog</div>
    </div>
  </div>
  <div class="wls-card-right" onclick="event.stopPropagation();">
    <label class="wls-toggle-switch" title="Toggle AQI Map Layer">
      <input type="checkbox" id="wlsToggleAQI" onchange="toggleSidebarAQILayer(this.checked)">
      <span class="wls-toggle-slider"></span>
    </label>
  </div>
</div>
```

---

## 2. Dedicated AQI Expandable Configuration Drawer

When `#wlsCardAQI` is clicked (or toggled active), a smooth glassmorphic accordion drawer expands underneath:

```
┌─────────────────────────────────────────────────────────────┐
│ 🍃 AIR QUALITY INTELLIGENCE (CPCB / CAMS)                   │
├─────────────────────────────────────────────────────────────┤
│ PRIMARY LAYER:                                              │
│ [ ● CPCB Station Pins ]  [ ○ Continuous Pollution Surface ]  │
│                                                             │
│ POLLUTANT SELECTOR:                                         │
│ [ AQI Overall ] [ PM2.5 ] [ PM10 ] [ NO2 ] [ O3 ] [ Dust ]  │
│                                                             │
│ LAYER OPACITY:                                              │
│ [ ──────●──────────── 75% ]                                 │
│                                                             │
│ REAL-TIME RANKINGS & HOTSPOTS:                              │
│ [ 📊 View India & World Most Polluted Cities Ranking ↗ ]    │
│                                                             │
│ 5-DAY CAMS FORECAST PLAYER:                                 │
│ [ ⏪ ] [ ▶ Play ] [ ⏩ ]   Hour: +18h (25 Nov, 06:00 IST)   │
│ [ ═══════════●══════════════════════════════════════════ ]  │
└─────────────────────────────────────────────────────────────┘
```

---

## 3. High-Precision CPCB Station Map Marker & Popups

### A. Marker Design (`L.divIcon`)
- Outer circle: Diameter 28px, background tinted with exact CPCB category color.
- Inner text: Bold white numerical AQI value (e.g. `342`).
- Halo pulse: If `AQI >= 401` (Severe/Hazardous), a CSS pulsing red/purple halo alerts the user to dangerous air pollution levels.

### B. Interactive Glassmorphic Popup
When a station pin is clicked:
1. **Header:** Station Name (e.g., *Rajbansi Nagar, Patna*), Agency (*Bihar SPCB*), and Status Badge (*Very Poor - 342*).
2. **Dominant Pollutant Banner:** Highlighted box: `Dominant: PM2.5 (184.2 µg/m³)`.
3. **8-Pollutant Micro Grid:**
   - $PM_{2.5}$: `184.2 µg/m³` (Sub-index: 342)
   - $PM_{10}$: `238.1 µg/m³` (Sub-index: 192)
   - $NO_2$: `42.5 µg/m³` (Sub-index: 53)
   - $SO_2$: `14.1 µg/m³` (Sub-index: 18)
   - $CO$: `1.8 mg/m³` (Sub-index: 90)
   - $O_3$: `62.0 µg/m³` (Sub-index: 62)
4. **Health Advisory Guidance:**
   - ⚠️ *Avoid prolonged morning outdoor exertion. Sensitive individuals must wear N95 masks.*
5. **Timeline Sparkline:** 24-hr historical trend mini-chart.

---

## 4. Standalone India & World Most Polluted Cities Viewer

To fulfill the user's specific request:
> **"mere me bhi is tarah ka aap 'https://www.aqi.in/in/world-most-polluted-cities' list dijiyega and aap ek seperate file bhi iske liye bana dijiye jisme mai in sabhi ko dekh sakoon india level pe"**

We propose a standalone, zero-dependency HTML application located at:
`docs/AQI_RESEARCH/INDIA_AQI_RANKINGS_VIEWER.html`

### UI Architecture of the Viewer:
- **Header:** Live Indian Standard Time (IST) sync, active monitoring stations count, and National Smog Advisory.
- **Top Metrics Grid:**
  - Most Polluted Indian City Today (e.g. Begusarai / Delhi NCR).
  - National Average PM2.5.
  - Number of Cities in Severe/Very Poor categories.
- **Interactive Multi-Tab Navigation:**
  - `[ 🇮🇳 All-India Live Ranking ]`
  - `[ 📍 Bihar State Focus (Patna, Gaya, Muzaffarpur, etc.) ]`
  - `[ 🌍 World Most Polluted Mega-Cities ]`
- **Dynamic Search & Filtering:** Filter by state, search city name, or sort by highest AQI, PM2.5, or PM10.
- **Card & Table Views:** High-density desktop table view with one-click flip to mobile-responsive card view.
