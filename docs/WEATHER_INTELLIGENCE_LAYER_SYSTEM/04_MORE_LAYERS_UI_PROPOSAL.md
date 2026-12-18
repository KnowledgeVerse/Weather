# 04. More Layers UI Proposal (3-Tier Architecture)

## 1. Core Requirement
Preserve all existing Priority Layer cards (`Lightning` through `3D Explorer`) **100% untouched** inside `.wls-priority-segment`. Immediately below them, introduce the **Level 2: MORE LAYERS** expandable trigger, which opens **Level 3: Categorized Layer Explorer**.

---

## 2. Visual Hierarchy (3-Tier Arrangement)

```
┌──────────────────────────────────────────────────────┐
│  LEVEL 1: PRIORITY LAYERS (11 Existing Cards)        │
│  [⚡ Lightning] [🎯 TITAN] [🌧️ Rainfall] [📡 Radar]   │
│  [🛰️ Satellite] [❄️ Hail]  [⚠️ Warnings] [🌀 Forecast]│
│  [🧠 DeepMind]  [💨 AQI]   [🧊 3D Explorer]          │
├──────────────────────────────────────────────────────┤
│  LEVEL 2: MORE LAYERS TRIGGER (Always Visible Below) │
│  ┌────────────────────────────────────────────────┐  │
│  │ ➕  MORE LAYERS                       [24] ▾   │  │
│  │     Explore additional meteorological layers   │  │
│  └────────────────────────────────────────────────┘  │
├──────────────────────────────────────────────────────┤
│  LEVEL 3: CATEGORIZED LAYER EXPLORER (On Expand)     │
│  • Search bar ("Search wind, CAPE, flood, fire...")  │
│  • Filter Pills: [All] [Active (2)] [★ Fav] [Recent] │
│  • 5 Category Accordions + Layer Combination Studio  │
└──────────────────────────────────────────────────────┘
```

---

## 3. Trigger Card Specification (`#wlsMoreLayersTrigger`)
- **Icon**: `+` (`fa-plus-circle` in glowing cyan/emerald pill).
- **Title**: `MORE LAYERS`
- **Subtitle**: `Explore additional meteorological layers`
- **Badge**: Dynamic pill showing total registered additional layers (e.g., `20+ Layers`) and active count if any non-priority layers are ON (e.g. `2 Active`).
- **Behavior**: Clicking toggles the **Categorized Layer Explorer** drawer/workspace smoothly with CSS transition without disturbing any active Priority Layer.

---

## 4. Key Controls Inside More Layers Panel
1. **Instant Search Input**: Real-time fuzzy filter matching layer name, parameter (e.g., `CAPE`, `NO2`, `GloFAS`), or category.
2. **Quick Views**:
   - `All Layers`: Complete categorized directory.
   - `Active Layers`: Shows only currently enabled layers across both Priority & More Layers with quick opacity/OFF controls.
   - `Favorites (★)`: User-starred layers persisted in `localStorage`.
   - `Recently Used`: Last 5 toggled layers for 1-click return.
3. **Per-Layer Row Controls**:
   - Status Dot (`Live`, `Model`, `Key Req.`, `Unavailable`).
   - ON/OFF Toggle Switch (bound to Central Layer Controller).
   - `⚙ Settings` icon to expand inline opacity, parameter selector, and data-source metadata (`Model Run`, `Valid Time`, `Resolution`).
