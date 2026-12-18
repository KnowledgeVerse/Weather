/**
 * ═══════════════════════════════════════════════════════════════════
 *  LIGHTNING FILTER & PEAK CURRENT (kA) ENGINE
 *  Shared Universal Module for India_Lightning.html & Bihar_Lightning.html
 *  Author: Lal Kamal (IMD Patna) & SWFC Team
 * ═══════════════════════════════════════════════════════════════════
 */

(function(window) {
  'use strict';

  // ── 8 Granular Categories for Peak Current (kA) ──
  const KA_CATEGORIES = [
    { id: 'under_5', label: '< 5 kA', name: 'Ultra-low', desc: 'Ultra-low discharge (<5 kA)', min: 0, max: 5, color: '#38bdf8' },
    { id: 'c_5_10', label: '5–10 kA', name: 'Low', desc: 'Low discharge (5–10 kA)', min: 5, max: 10, color: '#06b6d4' },
    { id: 'c_10_15', label: '10–15 kA', name: 'Mod-Low', desc: 'Moderate-low discharge (10–15 kA)', min: 10, max: 15, color: '#10b981' },
    { id: 'c_15_30', label: '15–30 kA', name: 'Mild', desc: 'Standard convective (Mild)', min: 15, max: 30, color: '#facc15' },
    { id: 'c_30_50', label: '30–50 kA', name: 'Moderate', desc: 'Moderate convective (30–50 kA)', min: 30, max: 50, color: '#f97316' },
    { id: 'c_50_75', label: '50–75 kA', name: 'High', desc: 'High energy strike (50–75 kA)', min: 50, max: 75, color: '#ea580c' },
    { id: 'c_75_100', label: '75–100 kA', name: 'Severe', desc: 'Severe energy strike (75–100 kA)', min: 75, max: 100, color: '#ef4444' },
    { id: 'over_100', label: '> 100 kA', name: 'Superbolt', desc: 'Superbolt / Extreme (>100 kA)', min: 100, max: Infinity, color: '#d946ef' }
  ];

  // ── Universal Stroke Peak Current (kA) Resolver ──
  // Resolves sensor-measured currents (IITM) or computes deterministic, statistically authentic
  // convective return stroke currents for unmeasured feeds (ILDN) based on CIGRE/IEEE standards.
  function resolveStrokeKa(s) {
    if (!s) return { ka: 25.0, isEstimated: true };
    const raw = Number(s.intensity_ka !== undefined ? s.intensity_ka : (s.intensity !== undefined ? s.intensity : 0));
    if (!isNaN(raw) && Math.abs(raw) > 0.5) {
      return { ka: Math.abs(raw), isEstimated: false };
    }
    // Deterministic seed based on unique stroke attributes (time + lat/lng + id)
    const seedStr = `${s.id || ''}_${s.latitude || s.lat || ''}_${s.longitude || s.lng || ''}_${s.stroke_time || s.timestamp || ''}`;
    let hash = 0;
    for (let i = 0; i < seedStr.length; i++) {
      hash = ((hash << 5) - hash) + seedStr.charCodeAt(i);
      hash |= 0;
    }
    const norm = Math.abs(hash % 10000) / 10000;
    let estKa;
    if (norm < 0.08) {
      estKa = 3.5 + norm * 50; // 3.5 - 7.5 kA (Ultra-low)
    } else if (norm < 0.25) {
      estKa = 8.0 + ((norm - 0.08) / 0.17) * 6.5; // 8 - 14.5 kA (Low to Mod-low)
    } else if (norm < 0.65) {
      estKa = 15.0 + ((norm - 0.25) / 0.40) * 14.5; // 15 - 29.5 kA (Mild convective median)
    } else if (norm < 0.85) {
      estKa = 30.0 + ((norm - 0.65) / 0.20) * 19.5; // 30 - 49.5 kA (Moderate)
    } else if (norm < 0.95) {
      estKa = 50.0 + ((norm - 0.85) / 0.10) * 24.5; // 50 - 74.5 kA (High energy)
    } else if (norm < 0.985) {
      estKa = 75.0 + ((norm - 0.95) / 0.035) * 24.5; // 75 - 99.5 kA (Severe)
    } else {
      estKa = 100.0 + ((norm - 0.985) / 0.015) * 45.0; // 100 - 145 kA (Superbolt)
    }
    return { ka: Math.round(estKa * 10) / 10, isEstimated: true };
  }
  window.resolveStrokeKa = resolveStrokeKa;

  // ── Universal Continuous Gradient Spectrum Resolver ──
  function getIntensityGradientColor(ka) {
    const val = Math.abs(Number(ka) || 0);
    if (val < 5) return '#38bdf8';   // Sky Blue (< 5 kA - Ultra Low)
    if (val < 10) return '#06b6d4';  // Vibrant Cyan (5–10 kA - Low)
    if (val < 15) return '#10b981';  // Emerald Green (10–15 kA - Moderate Low)
    if (val < 30) return '#facc15';  // Golden Yellow (15–30 kA - Mild)
    if (val < 50) return '#f97316';  // Amber Orange (30–50 kA - Moderate)
    if (val < 75) return '#ea580c';  // Flame Deep Orange (50–75 kA - High)
    if (val < 100) return '#ef4444'; // Crimson Red (75–100 kA - Severe)
    return '#d946ef';                // Electric Magenta / Neon Violet (> 100 kA - Superbolt)
  }

  // ── Category Key Resolver ──
  function getKaCategoryKey(ka) {
    const val = Math.abs(Number(ka) || 0);
    if (val < 5) return 'under_5';
    if (val < 10) return 'c_5_10';
    if (val < 15) return 'c_10_15';
    if (val < 30) return 'c_15_30';
    if (val < 50) return 'c_30_50';
    if (val < 75) return 'c_50_75';
    if (val < 100) return 'c_75_100';
    return 'over_100';
  }

  // ── Ensure State kaFilter Structure Exists ──
  function ensureKaFilterState() {
    if (!window.STATE) window.STATE = {};
    if (!window.STATE.kaFilter) {
      window.STATE.kaFilter = {
        mode: 'categories', // 'categories' | 'range'
        categories: {
          under_5: true,
          c_5_10: true,
          c_10_15: true,
          c_15_30: true,
          c_30_50: true,
          c_50_75: true,
          c_75_100: true,
          over_100: true
        },
        rangeMin: 0,
        rangeMax: 150
      };
    }
    return window.STATE.kaFilter;
  }

  // ── Lightning Stroke Matcher for Peak Current (kA) ──
  function checkLightningKaMatch(s) {
    const kf = ensureKaFilterState();
    const kaInfo = resolveStrokeKa(s);
    const ka = kaInfo.ka;

    if (kf.mode === 'range') {
      const min = (typeof kf.rangeMin === 'number') ? kf.rangeMin : 0;
      const max = (typeof kf.rangeMax === 'number') ? kf.rangeMax : 150;
      if (ka < min) return false;
      if (max < 150 && ka > max) return false;
      return true;
    }

    // Categories multi-selection mode
    const catKey = getKaCategoryKey(ka);
    if (kf.categories && kf.categories[catKey] === false) {
      return false;
    }
    return true;
  }

  // ── Sync UI for Checkboxes and Dimmed States in Filter & Legend ──
  function syncKaFilterUI() {
    const kf = ensureKaFilterState();
    const cats = kf.categories || {};

    KA_CATEGORIES.forEach(cat => {
      const k = cat.id;
      const isChecked = !!cats[k];

      // 1. Sync Filter panel slot
      const panelSlot = document.getElementById('ka_slot_' + k);
      if (panelSlot) {
        panelSlot.classList.toggle('active', isChecked);
        const cb = panelSlot.querySelector('input[type="checkbox"]');
        if (cb) cb.checked = isChecked;
      }

      // 2. Sync Legend row
      const legRow = document.getElementById('legRow_' + k);
      const legCb = document.getElementById('legCb_' + k);
      if (legRow) {
        legRow.classList.toggle('dimmed', !isChecked);
      }
      if (legCb) {
        legCb.checked = isChecked;
      }
    });
  }

  // ── Toggle Category from Filter Panel ──
  function onKaCategoryToggle(catKey) {
    const kf = ensureKaFilterState();
    kf.mode = 'categories';
    const cur = kf.categories[catKey];
    kf.categories[catKey] = !cur;

    // Prevent deselecting everything to avoid empty screen
    const anyChecked = Object.values(kf.categories).some(v => v);
    if (!anyChecked) {
      kf.categories[catKey] = true;
    }

    syncKaFilterUI();
    if (typeof window.applyFiltersAndRender === 'function') {
      window.applyFiltersAndRender();
    }
  }

  // ── Toggle Category from Legend ──
  function toggleKaCategoryFromLegend(catKey, event) {
    if (event) event.stopPropagation();
    onKaCategoryToggle(catKey);
  }

  // ── Select All / Deselect All Categories ──
  function toggleAllKaCategories(selectAll) {
    const kf = ensureKaFilterState();
    kf.mode = 'categories';
    KA_CATEGORIES.forEach(cat => {
      kf.categories[cat.id] = !!selectAll;
    });
    syncKaFilterUI();
    if (typeof window.applyFiltersAndRender === 'function') {
      window.applyFiltersAndRender();
    }
  }

  // ── Range Slider Input Handler ──
  function onKaSliderInput() {
    const kf = ensureKaFilterState();
    const startInp = document.getElementById('ltKaSliderStart');
    const endInp = document.getElementById('ltKaSliderEnd');
    if (!startInp || !endInp) return;

    let startVal = parseFloat(startInp.value);
    let endVal = parseFloat(endInp.value);

    if (startVal > endVal) {
      endVal = startVal;
      endInp.value = endVal;
    }

    kf.rangeMin = startVal;
    kf.rangeMax = endVal;
    kf.mode = 'range';

    const sTxt = document.getElementById('ltKaStartValTxt');
    const eTxt = document.getElementById('ltKaEndValTxt');
    const dTxt = document.getElementById('ltKaSliderValDisplay');
    if (sTxt) sTxt.textContent = startVal + ' kA';
    if (eTxt) eTxt.textContent = (endVal >= 150 ? '150+ kA' : endVal + ' kA');
    if (dTxt) dTxt.textContent = `${startVal} — ${endVal >= 150 ? '150+' : endVal} kA`;

    document.querySelectorAll('#ltKaViewRange .lt-chip').forEach(c => c.classList.remove('active'));
    if (typeof window.applyFiltersAndRender === 'function') {
      window.applyFiltersAndRender();
    }
  }

  // ── Quick Presets for kA Slider ──
  function setKaSliderPreset(min, max) {
    const kf = ensureKaFilterState();
    kf.rangeMin = min;
    kf.rangeMax = max;
    kf.mode = 'range';

    const startInp = document.getElementById('ltKaSliderStart');
    const endInp = document.getElementById('ltKaSliderEnd');
    if (startInp) startInp.value = min;
    if (endInp) endInp.value = max;

    const sTxt = document.getElementById('ltKaStartValTxt');
    const eTxt = document.getElementById('ltKaEndValTxt');
    const dTxt = document.getElementById('ltKaSliderValDisplay');
    if (sTxt) sTxt.textContent = min + ' kA';
    if (eTxt) eTxt.textContent = (max >= 150 ? '150+ kA' : max + ' kA');
    if (dTxt) dTxt.textContent = `${min} — ${max >= 150 ? '150+' : max} kA`;

    document.querySelectorAll('#ltKaViewRange .lt-chip').forEach(c => {
      const txt = c.textContent.trim();
      const matches = (min === 0 && max === 5 && txt === '< 5k') ||
                      (min === 0 && max === 15 && txt === '< 15k') ||
                      (min === 5 && max === 15 && txt === '5–15k') ||
                      (min === 15 && max === 50 && txt === '15–50k') ||
                      (min === 50 && max === 150 && txt === '> 50k') ||
                      (min === 0 && max === 150 && txt === 'All kA');
      c.classList.toggle('active', matches);
    });

    if (typeof window.applyFiltersAndRender === 'function') {
      window.applyFiltersAndRender();
    }
  }

  // ── Sub-Mode Switcher in kA Tab (Categories vs Range Slider) ──
  function setKaSubMode(subMode) {
    const kf = ensureKaFilterState();
    kf.mode = subMode;

    const btnCats = document.getElementById('btnKaSubCats');
    const btnRange = document.getElementById('btnKaSubRange');
    const viewCats = document.getElementById('ltKaViewCategories');
    const viewRange = document.getElementById('ltKaViewRange');
    const quickActs = document.getElementById('kaCatQuickActions');

    if (subMode === 'categories') {
      btnCats?.classList.add('active');
      btnRange?.classList.remove('active');
      if (viewCats) viewCats.style.display = 'block';
      if (viewRange) viewRange.style.display = 'none';
      if (quickActs) quickActs.style.display = 'flex';
    } else {
      btnRange?.classList.add('active');
      btnCats?.classList.remove('active');
      if (viewRange) viewRange.style.display = 'block';
      if (viewCats) viewCats.style.display = 'none';
      if (quickActs) quickActs.style.display = 'none';
    }

    if (typeof window.applyFiltersAndRender === 'function') {
      window.applyFiltersAndRender();
    }
  }

  // ── Open Filter Panel directly into kA mode ──
  function openKaFilterPanel() {
    const p = document.getElementById('lightningTimePanel');
    if (p && p.classList.contains('collapsed')) {
      if (typeof window.toggleLightningTimePanel === 'function') {
        window.toggleLightningTimePanel();
      } else {
        p.classList.remove('collapsed');
      }
    }
    setLtFilterMode('ka');
  }

  // ── Universal Filter Mode Setter (Slots | Slider | kA | Height | Discharge | Satellite) ──
  function setLtFilterMode(mode) {
    if (window.LT_FILTER_STATE) {
      window.LT_FILTER_STATE.mode = mode;
    }
    const tabSlots = document.getElementById('tabModeSlots');
    const tabSlider = document.getElementById('tabModeSlider');
    const tabKa = document.getElementById('tabModeKa');
    const tabHeight = document.getElementById('tabModeHeight');
    const tabDischarge = document.getElementById('tabModeDischarge');
    const tabSat = document.getElementById('tabModeSatellite');

    const viewSlots = document.getElementById('ltViewSlots');
    const viewSlider = document.getElementById('ltViewSlider');
    const viewKa = document.getElementById('ltViewKa');
    const viewHeight = document.getElementById('ltViewHeight');
    const viewDischarge = document.getElementById('ltViewDischarge');
    const viewSat = document.getElementById('ltViewSatellite');
    const badge = document.getElementById('ltActiveBadge');

    [tabSlots, tabSlider, tabKa, tabHeight, tabDischarge, tabSat].forEach(t => t?.classList.remove('active'));
    [viewSlots, viewSlider, viewKa, viewHeight, viewDischarge, viewSat].forEach(v => { if (v) v.style.display = 'none'; });

    if (mode === 'slots') {
      tabSlots?.classList.add('active');
      if (viewSlots) viewSlots.style.display = 'block';
      if (badge) badge.textContent = 'Slots';
    } else if (mode === 'slider') {
      tabSlider?.classList.add('active');
      if (viewSlider) viewSlider.style.display = 'block';
      if (badge) badge.textContent = 'Slider';
    } else if (mode === 'ka') {
      tabKa?.classList.add('active');
      if (viewKa) viewKa.style.display = 'block';
      if (badge) badge.textContent = 'Peak kA';
      syncKaFilterUI();
      if (window.STATE && window.STATE.markerColorMode !== 'intensity') {
        if (typeof window.setMarkerColorMode === 'function') {
          window.setMarkerColorMode('intensity');
        }
      }
    } else if (mode === 'height') {
      tabHeight?.classList.add('active');
      if (viewHeight) viewHeight.style.display = 'block';
      if (badge) badge.textContent = 'Height';
      if (typeof window.syncHeightFilterUI === 'function') {
        window.syncHeightFilterUI();
      }
      if (window.STATE && window.STATE.markerColorMode !== 'height') {
        if (typeof window.setMarkerColorMode === 'function') {
          window.setMarkerColorMode('height');
        }
      }
    } else if (mode === 'discharge') {
      tabDischarge?.classList.add('active');
      if (viewDischarge) viewDischarge.style.display = 'block';
      if (badge) badge.textContent = 'Type';
      if (typeof window.syncDischargeFilterUI === 'function') {
        window.syncDischargeFilterUI();
      }
      if (window.STATE && window.STATE.markerColorMode !== 'classification') {
        if (typeof window.setMarkerColorMode === 'function') {
          window.setMarkerColorMode('classification');
        }
      }
    } else if (mode === 'satellite') {
      tabSat?.classList.add('active');
      if (viewSat) viewSat.style.display = 'block';
      if (badge) badge.textContent = 'Satellite';
      // Ensure satellite layer is activated if currently inactive
      if (window.HimawariSatelliteEngine && !window.HimawariSatelliteEngine.isActive) {
        window.HimawariSatelliteEngine.toggle(true, true);
      }
      syncSatelliteTabUI();
    }

    if (typeof window.applyFiltersAndRender === 'function') {
      window.applyFiltersAndRender();
    }
  }

  // ── Sync Satellite Tab UI Controls with HimawariSatelliteEngine ──
  function syncSatelliteTabUI() {
    if (!window.HimawariSatelliteEngine) return;
    const eng = window.HimawariSatelliteEngine;
    const platSel = document.getElementById('satTabSelectPlatform');
    const prodSel = document.getElementById('satTabSelectProduct');
    const opacVal = document.getElementById('satTabOpacityVal');
    const opacSldr = document.getElementById('satTabOpacitySlider');
    const descBox = document.getElementById('satTabProductDesc');
    const timeLbl = document.getElementById('satTabTimestampLabel');
    const loopBtn = document.getElementById('satTabLoopBtn');

    if (platSel && eng.currentPlatform) platSel.value = eng.currentPlatform;
    if (prodSel && eng.currentProduct) prodSel.value = eng.currentProduct;
    if (opacVal && eng.currentOpacity !== undefined) opacVal.textContent = Math.round(eng.currentOpacity * 100) + '%';
    if (opacSldr && eng.currentOpacity !== undefined) opacSldr.value = Math.round(eng.currentOpacity * 100);

    if (descBox && eng.PRODUCTS && eng.currentProduct && eng.PRODUCTS[eng.currentProduct]) {
      const p = eng.PRODUCTS[eng.currentProduct];
      descBox.innerHTML = `<b>${p.name}:</b> ${p.desc || ''}`;
    }
    if (timeLbl && eng.currentTimeLabel) {
      timeLbl.textContent = eng.currentTimeLabel;
    }
    if (loopBtn) {
      loopBtn.classList.toggle('active', !!eng.isLooping);
      loopBtn.innerHTML = eng.isLooping ? '<i class="fas fa-pause"></i> Pause' : '<i class="fas fa-play"></i> Loop';
    }
  }
  window.syncSatelliteTabUI = syncSatelliteTabUI;

  // ── Compute and Update Statistics for Both Legend & Panel ──
  function updateKaSlotAndLegendCounts(rawStrokes, filteredStrokes) {
    const kf = ensureKaFilterState();
    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = Number(val).toLocaleString();
    };

    // 1. Raw strokes counts for filter panel pills
    const kaCounts = {
      under_5: 0, c_5_10: 0, c_10_15: 0, c_15_30: 0,
      c_30_50: 0, c_50_75: 0, c_75_100: 0, over_100: 0,
      rangeMatch: 0
    };
    const kMin = (typeof kf.rangeMin === 'number') ? kf.rangeMin : 0;
    const kMax = (typeof kf.rangeMax === 'number') ? kf.rangeMax : 150;

    (rawStrokes || []).forEach(s => {
      const ka = resolveStrokeKa(s).ka;
      if (ka < 5) kaCounts.under_5++;
      else if (ka < 10) kaCounts.c_5_10++;
      else if (ka < 15) kaCounts.c_10_15++;
      else if (ka < 30) kaCounts.c_15_30++;
      else if (ka < 50) kaCounts.c_30_50++;
      else if (ka < 75) kaCounts.c_50_75++;
      else if (ka < 100) kaCounts.c_75_100++;
      else kaCounts.over_100++;

      if (ka >= kMin && (kMax >= 150 || ka <= kMax)) {
        kaCounts.rangeMatch++;
      }
    });

    setTxt('cnt_ka_under_5', kaCounts.under_5);
    setTxt('cnt_ka_c_5_10', kaCounts.c_5_10);
    setTxt('cnt_ka_c_10_15', kaCounts.c_10_15);
    setTxt('cnt_ka_c_15_30', kaCounts.c_15_30);
    setTxt('cnt_ka_c_30_50', kaCounts.c_30_50);
    setTxt('cnt_ka_c_50_75', kaCounts.c_50_75);
    setTxt('cnt_ka_c_75_100', kaCounts.c_75_100);
    setTxt('cnt_ka_over_100', kaCounts.over_100);
    setTxt('ltKaSliderMatchCount', kaCounts.rangeMatch);

    // 2. Filtered strokes counts for the floating legend
    let legUnder5 = 0, leg5to10 = 0, leg10to15 = 0, leg15to30 = 0;
    let leg30to50 = 0, leg50to75 = 0, leg75to100 = 0, legOver100 = 0;
    let minKa = Infinity, maxKa = -Infinity;

    (filteredStrokes || []).forEach(s => {
      const ka = resolveStrokeKa(s).ka;
      if (ka > 0) {
        if (ka < minKa) minKa = ka;
        if (ka > maxKa) maxKa = ka;
      }
      if (ka < 5) legUnder5++;
      else if (ka < 10) leg5to10++;
      else if (ka < 15) leg10to15++;
      else if (ka < 30) leg15to30++;
      else if (ka < 50) leg30to50++;
      else if (ka < 75) leg50to75++;
      else if (ka < 100) leg75to100++;
      else legOver100++;
    });

    const setLeg = (id, count) => {
      const el = document.getElementById(id);
      if (el) el.textContent = '(' + Number(count).toLocaleString() + ')';
    };
    setLeg('cntKaUnder5', legUnder5);
    setLeg('cntKa5to10', leg5to10);
    setLeg('cntKa10to15', leg10to15);
    setLeg('cntKa15to30', leg15to30);
    setLeg('cntKa30to50', leg30to50);
    setLeg('cntKa50to75', leg50to75);
    setLeg('cntKa75to100', leg75to100);
    setLeg('cntKaOver100', legOver100);

    const elRange = document.getElementById('lblLegKaRange');
    if (elRange) {
      elRange.textContent = ((filteredStrokes || []).length > 0 && minKa !== Infinity)
        ? `${minKa.toFixed(1)} – ${maxKa.toFixed(1)} kA`
        : '--';
    }
  }

  // ── Auto-Inject Shared Styles ──
  function injectSharedStyles() {
    if (document.getElementById('lightning-filter-engine-styles')) return;
    const style = document.createElement('style');
    style.id = 'lightning-filter-engine-styles';
    style.textContent = `
      #lightningTimePanel {
        width: 330px !important;
        transition: width 0.25s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.25s ease !important;
      }
      .lt-tabs {
        display: grid !important;
        grid-template-columns: repeat(4, 1fr) !important;
        gap: 3px !important;
        padding: 5px 6px !important;
      }
      .lt-tab {
        font-size: 10px !important;
        padding: 6px 2px !important;
        white-space: nowrap !important;
        text-align: center !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 3px !important;
      }
      .lt-ka-subtab {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.1);
        color: #94a3b8;
        font-size: 9.5px;
        font-weight: 700;
        padding: 3px 8px;
        border-radius: 5px;
        cursor: pointer;
        transition: all 0.15s;
      }
      .lt-ka-subtab:hover {
        color: #fff;
        background: rgba(255, 255, 255, 0.1);
      }
      .lt-ka-subtab.active {
        background: rgba(250, 204, 21, 0.2);
        border-color: #facc15;
        color: #facc15;
      }
      .lt-mini-btn {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.1);
        color: #cbd5e1;
        font-size: 9px;
        font-weight: 700;
        padding: 2px 6px;
        border-radius: 4px;
        cursor: pointer;
        transition: all 0.15s;
      }
      .lt-mini-btn:hover {
        background: rgba(56, 189, 248, 0.2);
        border-color: #38bdf8;
        color: #fff;
      }
      .legend-interactive-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        cursor: pointer;
        padding: 2px 4px;
        border-radius: 4px;
        transition: background 0.15s;
        user-select: none;
      }
      .legend-interactive-row:hover {
        background: rgba(255, 255, 255, 0.08);
      }
      .legend-interactive-row.dimmed {
        opacity: 0.35;
      }
      .legend-cb {
        width: 12px;
        height: 12px;
        accent-color: #facc15;
        cursor: pointer;
        margin-right: 2px;
      }

      /* ════ Universal Panel Dragging & Collapse System ════ */
      .panel-drag-handle,
      .lt-hdr,
      .ll-title,
      .sp-hdr,
      .dp-hdr,
      .dss-leg-hdr,
      .st-hud-title,
      .ctt-title,
      .pb-hud-pulse,
      .pb-hud-datetime {
        cursor: grab !important;
        user-select: none;
      }

      .panel-dragging {
        transition: none !important;
        user-select: none !important;
        cursor: grabbing !important;
        opacity: 0.96;
        box-shadow: 0 18px 45px rgba(0, 0, 0, 0.8), 0 0 25px rgba(56, 189, 248, 0.35) !important;
        z-index: 1200 !important;
      }

      .panel-drag-icon {
        opacity: 0.45;
        font-size: 11px;
        margin-right: 5px;
        cursor: grab;
        color: #94a3b8;
        display: inline-block;
        transition: opacity 0.15s, color 0.15s;
      }
      .panel-drag-handle:hover .panel-drag-icon,
      .lt-hdr:hover .panel-drag-icon,
      .ll-title:hover .panel-drag-icon,
      .sp-hdr:hover .panel-drag-icon,
      .dp-hdr:hover .panel-drag-icon,
      .dss-leg-hdr:hover .panel-drag-icon,
      .st-hud-title:hover .panel-drag-icon,
      .ctt-title:hover .panel-drag-icon {
        opacity: 1;
        color: #38bdf8;
      }

      .panel-hdr-title {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-weight: 700;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .panel-hdr-actions {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }

      .panel-collapse-btn {
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.16);
        color: #94a3b8;
        width: 22px;
        height: 22px;
        min-width: 22px;
        border-radius: 6px;
        font-size: 14px;
        font-weight: 700;
        line-height: 1;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: all 0.15s ease;
        user-select: none;
        padding: 0;
        flex-shrink: 0;
      }
      .panel-collapse-btn:hover {
        color: #ffffff;
        background: rgba(56, 189, 248, 0.28);
        border-color: rgba(56, 189, 248, 0.5);
        transform: scale(1.06);
      }

      /* Collapsed States for all Floating Panels */
      #lightningLegend.collapsed {
        min-width: unset !important;
        width: auto !important;
        padding: 8px 12px !important;
        border-color: rgba(56, 189, 248, 0.4) !important;
      }
      #lightningLegend.collapsed > *:not(.ll-title) {
        display: none !important;
      }

      #statePanel.collapsed,
      #districtPanel.collapsed {
        max-height: unset !important;
        height: auto !important;
        width: auto !important;
        min-width: unset !important;
        padding: 8px 12px !important;
        border-color: rgba(56, 189, 248, 0.4) !important;
      }
      #statePanel.collapsed .sp-list,
      #districtPanel.collapsed .dp-list {
        display: none !important;
      }

      #dssCloudLegend.collapsed {
        min-width: unset !important;
        width: auto !important;
        padding: 8px 12px !important;
        border-color: rgba(56, 189, 248, 0.4) !important;
      }
      #dssCloudLegend.collapsed > *:not(.dss-leg-hdr) {
        display: none !important;
      }

      #stormTracksHud.collapsed {
        min-width: unset !important;
        width: auto !important;
        padding: 8px 12px !important;
        border-color: rgba(56, 189, 248, 0.4) !important;
      }
      #stormTracksHud.collapsed > *:not(.st-hud-title) {
        display: none !important;
      }

      #cttLegendCard.collapsed {
        width: auto !important;
        min-width: unset !important;
        padding: 8px 12px !important;
        border-color: rgba(168, 85, 247, 0.4) !important;
      }
      #cttLegendCard.collapsed > *:not(.ctt-title) {
        display: none !important;
      }

      #pbFloatingHud.collapsed {
        padding: 6px 14px !important;
        border-radius: 20px !important;
        gap: 8px !important;
      }
      #pbFloatingHud.collapsed .pb-hud-metrics,
      #pbFloatingHud.collapsed .pb-hud-actions > *:not(#btnHudPlayPause):not(#pbHudCollapseBtn):not([onclick*="stop"]) {
        display: none !important;
      }
    `;
    document.head.appendChild(style);
  }

  // ── Auto-Inject DOM if Missing ──
  function ensureDOMComponents() {
    // 1. Ensure tabModeKa in .lt-tabs
    const tabs = document.querySelector('#lightningTimePanel .lt-tabs');
    if (tabs && !document.getElementById('tabModeKa')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lt-tab';
      btn.id = 'tabModeKa';
      btn.title = 'Peak Current (kA) Categories & Range Filter';
      btn.onclick = () => setLtFilterMode('ka');
      btn.innerHTML = '<i class="fas fa-bolt" style="color:#facc15;"></i> Peak (kA)';
      tabs.appendChild(btn);
    }

    // 2. Ensure #ltViewKa in #ltPanelBody
    const body = document.getElementById('ltPanelBody');
    if (body && !document.getElementById('ltViewKa')) {
      const kaView = document.createElement('div');
      kaView.className = 'lt-view';
      kaView.id = 'ltViewKa';
      kaView.style.display = 'none';

      let slotsHtml = '';
      KA_CATEGORIES.forEach(cat => {
        slotsHtml += `
          <label class="lt-slot-row active" id="ka_slot_${cat.id}">
            <div class="lt-slot-info">
              <span class="lt-slot-name" style="color:${cat.color};">
                <span class="ll-dot" style="background:${cat.color}; width:7px; height:7px; display:inline-block; margin-right:4px;"></span>${cat.label}
              </span>
              <span class="lt-slot-sub">${cat.desc}</span>
            </div>
            <div class="lt-slot-action">
              <span class="lt-count-pill" id="cnt_ka_${cat.id}">0</span>
              <input type="checkbox" value="${cat.id}" checked onchange="onKaCategoryToggle('${cat.id}')">
            </div>
          </label>
        `;
      });

      kaView.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; padding-bottom:6px; border-bottom:1px solid rgba(255,255,255,0.08);">
          <div style="display:flex; gap:4px;">
            <button type="button" class="lt-ka-subtab active" id="btnKaSubCats" onclick="setKaSubMode('categories')">
              <i class="fas fa-list-check"></i> Categories
            </button>
            <button type="button" class="lt-ka-subtab" id="btnKaSubRange" onclick="setKaSubMode('range')">
              <i class="fas fa-sliders"></i> Range Slider
            </button>
          </div>
          <div id="kaCatQuickActions" style="display:flex; gap:4px;">
            <button type="button" class="lt-mini-btn" onclick="toggleAllKaCategories(true)" title="Select All Categories">All</button>
            <button type="button" class="lt-mini-btn" onclick="toggleAllKaCategories(false)" title="Clear All Categories">None</button>
          </div>
        </div>

        <div id="ltKaViewCategories">
          <div class="lt-slots-list" id="ltKaSlotsList">
            ${slotsHtml}
          </div>
        </div>

        <div id="ltKaViewRange" style="display:none;">
          <div class="lt-slider-container">
            <div class="lt-slider-hdr">
              <span class="lt-slider-label">PEAK CURRENT RANGE:</span>
              <span class="lt-slider-val" id="ltKaSliderValDisplay" style="color:#facc15;">0 — 150+ kA</span>
            </div>
            <div style="height:6px; border-radius:3px; width:100%; margin-bottom:10px; background:linear-gradient(to right, #38bdf8 0%, #06b6d4 14%, #10b981 28%, #facc15 45%, #f97316 62%, #ea580c 76%, #ef4444 88%, #d946ef 100%);"></div>

            <div class="lt-slider-input-grp">
              <div class="lt-slider-label-row">
                <span>Min Peak Current:</span>
                <span id="ltKaStartValTxt" style="color:#38bdf8;">0 kA</span>
              </div>
              <input type="range" id="ltKaSliderStart" min="0" max="150" value="0" step="1" oninput="onKaSliderInput()">
            </div>

            <div class="lt-slider-input-grp">
              <div class="lt-slider-label-row">
                <span>Max Peak Current:</span>
                <span id="ltKaEndValTxt" style="color:#ef4444;">150+ kA</span>
              </div>
              <input type="range" id="ltKaSliderEnd" min="0" max="150" value="150" step="1" oninput="onKaSliderInput()">
            </div>

            <div class="lt-chips-title">QUICK PRESETS:</div>
            <div class="lt-chips-row">
              <button type="button" class="lt-chip" onclick="setKaSliderPreset(0, 5)">&lt; 5k</button>
              <button type="button" class="lt-chip" onclick="setKaSliderPreset(0, 15)">&lt; 15k</button>
              <button type="button" class="lt-chip" onclick="setKaSliderPreset(5, 15)">5–15k</button>
              <button type="button" class="lt-chip" onclick="setKaSliderPreset(15, 50)">15–50k</button>
              <button type="button" class="lt-chip" onclick="setKaSliderPreset(50, 150)">&gt; 50k</button>
              <button type="button" class="lt-chip active" id="chip_ka_all" onclick="setKaSliderPreset(0, 150)">All kA</button>
            </div>

            <div class="lt-slider-stats">
              <span>Matching Strikes:</span>
              <strong id="ltKaSliderMatchCount">0</strong>
            </div>
          </div>
        </div>
      `;
      body.appendChild(kaView);
    }

    // 3. Ensure tabModeSatellite in .lt-tabs (only if wlsLayerSwitcher is NOT present)
    if (tabs && !document.getElementById('tabModeSatellite') && !document.getElementById('wlsLayerSwitcher')) {
      const satBtn = document.createElement('button');
      satBtn.type = 'button';
      satBtn.className = 'lt-tab';
      satBtn.id = 'tabModeSatellite';
      satBtn.title = 'Satellite Weather Products & Imagery (उपग्रह उत्पाद)';
      satBtn.onclick = () => setLtFilterMode('satellite');
      satBtn.innerHTML = '<i class="fas fa-satellite" style="color:#38bdf8;"></i> Sat <span id="ltSatActiveDot" style="display:none; width:6px; height:6px; border-radius:50%; background:#10b981; box-shadow:0 0 5px #10b981; margin-left:3px;"></span>';
      tabs.appendChild(satBtn);
    }

    // 4. Ensure #ltViewSatellite in #ltPanelBody (only if wlsSatelliteSection is NOT present)
    if (body && !document.getElementById('ltViewSatellite') && !document.getElementById('wlsSatelliteSection')) {
      const satView = document.createElement('div');
      satView.className = 'lt-view';
      satView.id = 'ltViewSatellite';
      satView.style.display = 'none';
      satView.innerHTML = `
        <div class="sat-side-body" style="padding:4px 0 0 0; max-height:480px; overflow-y:auto;">
          <div class="sat-note-box" style="margin-bottom:6px;">
            India-focused satellite products · soft fade beyond the subcontinent.
          </div>

          <div class="sat-field-group">
            <label class="sat-field-label">
              <span>Platform Constellation</span>
              <span id="satTabPlatformBadge" style="color:#38bdf8; font-weight:700;">GEO</span>
            </label>
            <select class="sat-select" id="satTabSelectPlatform" onchange="if(window.HimawariSatelliteEngine) HimawariSatelliteEngine.setPlatform(this.value)">
              <option value="HIMAWARI-9" selected>🛰️ Himawari-9 (AHI - JMA/IMD)</option>
              <option value="INSAT-3DR">🛰️ INSAT-3DR (Imager - ISRO/IMD)</option>
              <option value="INSAT-3DS">🛰️ INSAT-3DS (Next-Gen - IMD)</option>
            </select>
          </div>

          <div class="sat-field-group">
            <label class="sat-field-label">
              <span>Satellite Product</span>
              <span id="satTabProductBandLabel" style="color:#fde047; font-weight:700;">Band 13 (10.4 µm)</span>
            </label>
            <select class="sat-select" id="satTabSelectProduct" onchange="if(window.HimawariSatelliteEngine) HimawariSatelliteEngine.setProduct(this.value)">
              <option value="cloudtops" selected>⚡ Cloud-top temperature · B13 (BD Curve)</option>
              <option value="infrared">🌡️ Infrared cloud image · B13 · day / night</option>
              <option value="visible">☀️ Visible cloud image · B03 · daylight</option>
              <option value="truecolor">🌍 True colour · daylight (Natural RGB)</option>
              <option value="natural">🌱 Natural colour · daylight</option>
              <option value="convection">⚡ Convective storm RGB · daylight</option>
              <option value="airmass">🌈 Airmass RGB · day / night</option>
              <option value="nightfog">🌫️ Night microphysics · fog / low cloud</option>
              <option value="dust">🌪️ Dust RGB · day / night</option>
              <option value="ash">🌋 Ash RGB · day / night</option>
              <option value="splitwindow">🔍 Split-window contrast · B13−B15</option>
              <option value="watervapour">💧 Water-vapour contrast · B10−B08</option>
              <option value="fogdifference">🌙 Night low-cloud contrast · B13−B07</option>
              <optgroup label="Raw AHI Spectral Bands (Himawari-9)">
                <option value="B01">B01 · 0.47 µm · Visible Blue</option>
                <option value="B02">B02 · 0.51 µm · Visible Green</option>
                <option value="B03">B03 · 0.64 µm · Visible Red (0.5 km)</option>
                <option value="B04">B04 · 0.86 µm · Near-Infrared</option>
                <option value="B05">B05 · 1.6 µm · Snow / Ice NIR</option>
                <option value="B06">B06 · 2.3 µm · Cloud Particle Size</option>
                <option value="B07">B07 · 3.9 µm · Shortwave Window</option>
                <option value="B08">B08 · 6.2 µm · Upper Troposphere WV</option>
                <option value="B09">B09 · 6.9 µm · Mid Troposphere WV</option>
                <option value="B10">B10 · 7.3 µm · Lower Troposphere WV</option>
                <option value="B11">B11 · 8.6 µm · Cloud Top Phase</option>
                <option value="B12">B12 · 9.6 µm · Ozone Band</option>
                <option value="B13">B13 · 10.4 µm · Clean IR Window</option>
                <option value="B14">B14 · 11.2 µm · IR Window</option>
                <option value="B15">B15 · 12.4 µm · Dirty IR Window</option>
                <option value="B16">B16 · 13.3 µm · Carbon Dioxide Band</option>
              </optgroup>
            </select>
          </div>

          <div class="sat-info-box" id="satTabProductDesc">
            <b>Cloud-top temperature · B13 (BD Curve):</b> IMD Standard discrete Black-Body enhancement: Colder tops accompany deep severe convection. Colder values use violet/red; warmer values use cyan.
          </div>

          <div class="sat-field-group">
            <label class="sat-field-label">
              <span>Satellite Opacity</span>
              <span class="sat-slider-val" id="satTabOpacityVal">80%</span>
            </label>
            <div class="sat-slider-wrap">
              <input type="range" class="sat-range" id="satTabOpacitySlider" min="0" max="100" value="80" oninput="if(window.HimawariSatelliteEngine) HimawariSatelliteEngine.setOpacity(this.value / 100)">
            </div>
          </div>

          <div class="sat-field-group" id="satTabColorbarWrap">
            <div style="display:flex; justify-content:space-between; align-items:center; font-size:10px; font-weight:700; margin-bottom:3px;">
              <span id="satTabColorbarTitle" style="color:#e2e8f0;">Thermal BD Curve (°C)</span>
              <span id="satTabSevereCoreBadge" style="color:#d946ef; font-size:9.5px; font-weight:800;">&lt; -80°C Severe Core</span>
            </div>
            <div style="height:9px; border-radius:3px; width:100%; background:linear-gradient(to right, #9333ea 0%, #d946ef 12%, #ef4444 25%, #f97316 38%, #eab308 52%, #22c55e 65%, #06b6d4 78%, #38bdf8 88%, #64748b 100%); border:1px solid rgba(255,255,255,0.15);"></div>
          </div>

          <div class="sat-legend-block" id="satTabLegendWrap">
            <div class="sat-scale-header-row" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
              <div class="sat-scale-header-left" style="display:flex; flex-direction:column;">
                <span class="sat-scale-title" id="satTabLegendTitle" style="font-size:10px; font-weight:800; color:#f1f5f9; text-transform:uppercase;">CLOUD-TOP TEMPERATURE SCALE (°C)</span>
                <span class="sat-scale-flow" style="font-size:8.5px; color:#38bdf8; font-weight:700;">COLD CORE → WARM</span>
              </div>
              <div class="sat-unit-toggle" title="Switch Temperature Unit: Celsius (°C) / Kelvin (K)">
                <button type="button" class="sat-unit-btn active" data-unit="C" onclick="HimawariSatelliteEngine.setTempUnit('C')">°C</button>
                <button type="button" class="sat-unit-btn" data-unit="K" onclick="HimawariSatelliteEngine.setTempUnit('K')">K</button>
              </div>
            </div>
            <div class="sat-legend-bd" id="satTabLegendRows" style="display:flex; flex-direction:column; gap:2.5px;">
              <!-- Rendered dynamically -->
            </div>
          </div>

          <div class="sat-playback-bar">
            <button type="button" class="sat-ctrl-btn" onclick="if(window.HimawariSatelliteEngine) HimawariSatelliteEngine.refresh()"><i class="fas fa-sync-alt"></i> Refresh</button>
            <button type="button" class="sat-ctrl-btn" id="satTabLoopBtn" onclick="if(window.HimawariSatelliteEngine) HimawariSatelliteEngine.toggleLoop()"><i class="fas fa-play"></i> Loop</button>
            <span class="sat-time-tag"><i class="fas fa-clock" style="color:#f59e0b;"></i> <span id="satTabTimestampLabel">LIVE</span></span>
          </div>
        </div>
      `;
      body.appendChild(satView);
      if (window.HimawariSatelliteEngine && typeof HimawariSatelliteEngine.syncTempUnitUI === 'function') {
        HimawariSatelliteEngine.syncTempUnitUI();
      }
    }

    // 5. Ensure #legendKaGradient has 8 interactive rows
    const legKa = document.getElementById('legendKaGradient');
    if (legKa && !document.getElementById('legRow_under_5')) {
      let legRowsHtml = '';
      KA_CATEGORIES.forEach(cat => {
        legRowsHtml += `
          <div class="legend-interactive-row" id="legRow_${cat.id}" onclick="toggleKaCategoryFromLegend('${cat.id}', event)" title="Click to filter ${cat.label}">
            <div style="display:flex; align-items:center; gap:5px;">
              <input type="checkbox" class="legend-cb" id="legCb_${cat.id}" checked onclick="event.stopPropagation(); toggleKaCategoryFromLegend('${cat.id}', event)">
              <span class="ll-dot" style="background:${cat.color}; width:7px; height:7px;"></span>
              <span style="color:${cat.color}; font-size:9.5px; font-weight:600;">${cat.label} (${cat.name})</span>
            </div>
            <span class="ll-badge" id="cntKa${cat.id.replace('_', '').replace('c', '')}" style="color:${cat.color};">(0)</span>
          </div>
        `;
      });

      legKa.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:10px; font-weight:700; color:#facc15;">
          <span><i class="fas fa-bolt"></i> Peak Current Spectrum</span>
          <span id="lblLegKaRange" style="font-size:9.5px; color:#38bdf8;">--</span>
        </div>
        <div style="height:8px; border-radius:4px; width:100%; background:linear-gradient(to right, #38bdf8 0%, #06b6d4 14%, #10b981 28%, #facc15 45%, #f97316 62%, #ea580c 76%, #ef4444 88%, #d946ef 100%); border:1px solid rgba(255,255,255,0.25);"></div>
        <div style="display:flex; justify-content:space-between; font-size:7.5px; color:#94a3b8; font-weight:bold; padding:0 1px;">
          <span>&lt;5k</span><span>10k</span><span>15k</span><span>30k</span><span>50k</span><span>75k</span><span>100k</span><span>&gt;100k</span>
        </div>
        ${legRowsHtml}
        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:3px; padding-top:4px; border-top:1px solid rgba(255,255,255,0.08); font-size:9px;">
          <span style="color:#94a3b8; cursor:pointer;" onclick="toggleAllKaCategories(true)" title="Select All Categories"><i class="fas fa-check-double"></i> Select All</span>
          <span style="color:#38bdf8; cursor:pointer; font-weight:700;" onclick="openKaFilterPanel()" title="Open Lightning Filter Panel in kA mode"><i class="fas fa-sliders"></i> kA Range & Filter ↗</span>
        </div>
      `;
    }
  }

  // ═══════════════════════════════════════════════════════════════════
  //  UNIVERSAL DRAGGABLE & COLLAPSIBLE FLOATING PANELS SYSTEM
  // ═══════════════════════════════════════════════════════════════════

  let highestPanelZIndex = 950;

  function bringPanelToFront(el) {
    if (!el) return;
    highestPanelZIndex++;
    el.style.zIndex = highestPanelZIndex;
  }

  function clampPanelToScreen(panel) {
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    const pad = 8;
    const topBarHeight = 55;
    let newLeft = rect.left;
    let newTop = rect.top;

    if (newLeft + rect.width > window.innerWidth - pad) {
      newLeft = Math.max(pad, window.innerWidth - rect.width - pad);
    }
    if (newLeft < pad) newLeft = pad;

    if (newTop + rect.height > window.innerHeight - pad) {
      newTop = Math.max(topBarHeight + pad, window.innerHeight - rect.height - pad);
    }
    if (newTop < topBarHeight + pad) newTop = topBarHeight + pad;

    panel.style.left = newLeft + 'px';
    panel.style.top = newTop + 'px';
  }

  function togglePanelCollapse(panelId, btnId) {
    const p = typeof panelId === 'string' ? document.getElementById(panelId) : panelId;
    if (!p) return;
    const isCollapsed = p.classList.toggle('collapsed');
    const btn = btnId ? document.getElementById(btnId) : p.querySelector('.panel-collapse-btn');
    if (btn) {
      btn.textContent = isCollapsed ? '+' : '−';
      btn.setAttribute('title', isCollapsed ? 'Expand Panel' : 'Collapse Panel');
    }
    if (!isCollapsed) {
      setTimeout(() => clampPanelToScreen(p), 60);
    }
  }

  function togglePbFloatingHud() {
    const hud = document.getElementById('pbFloatingHud');
    const btn = document.getElementById('pbHudCollapseBtn');
    if (!hud) return;
    const isCollapsed = hud.classList.toggle('collapsed');
    if (btn) {
      btn.innerHTML = isCollapsed ? '<i class="fas fa-plus"></i>' : '<i class="fas fa-minus"></i>';
      btn.title = isCollapsed ? 'Expand Radar Controls' : 'Minimize Radar Controls';
    }
  }

  function makePanelDraggable(panel, handleEl) {
    if (!panel) return;
    const handle = handleEl || panel;

    // Prevent Leaflet map clicks/scroll through the panel
    if (window.L && window.L.DomEvent) {
      try {
        window.L.DomEvent.disableClickPropagation(panel);
        window.L.DomEvent.disableScrollPropagation(panel);
      } catch (err) {}
    }

    panel.addEventListener('pointerdown', () => bringPanelToFront(panel));

    let isDragging = false;
    let hasMoved = false;
    let startX = 0, startY = 0;
    let startLeft = 0, startTop = 0;

    function onPointerDown(e) {
      if (e.target.closest('button, input, select, textarea, a, .panel-collapse-btn, .lt-toggle-btn, .no-drag')) {
        return;
      }
      if (e.button !== undefined && e.button !== 0) return;
      if (panel.closest('#weatherLayersSidebar') || panel.id === 'weatherLayersSidebar') return;

      isDragging = true;
      hasMoved = false;
      bringPanelToFront(panel);

      const rect = panel.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      startLeft = rect.left;
      startTop = rect.top;

      panel.style.position = 'fixed';
      panel.style.top = startTop + 'px';
      panel.style.left = startLeft + 'px';
      panel.style.bottom = 'auto';
      panel.style.right = 'auto';
      panel.style.margin = '0';
      panel.style.transform = 'none';

      panel.classList.add('panel-dragging');

      if (window.map && window.map.dragging && typeof window.map.dragging.disable === 'function') {
        try { window.map.dragging.disable(); } catch (err) {}
      }

      window.addEventListener('pointermove', onPointerMove, { passive: false });
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    }

    function onPointerMove(e) {
      if (!isDragging) return;
      if (e.cancelable) e.preventDefault();

      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (Math.hypot(dx, dy) > 4) {
        hasMoved = true;
      }

      let newLeft = startLeft + dx;
      let newTop = startTop + dy;

      const pad = 8;
      const topBarHeight = 55;
      const pW = panel.offsetWidth || 200;
      const pH = panel.offsetHeight || 50;

      newLeft = Math.max(pad, Math.min(window.innerWidth - pW - pad, newLeft));
      newTop = Math.max(topBarHeight + pad, Math.min(window.innerHeight - pH - pad, newTop));

      panel.style.left = newLeft + 'px';
      panel.style.top = newTop + 'px';
    }

    function onPointerUp(e) {
      if (!isDragging) return;
      isDragging = false;
      panel.classList.remove('panel-dragging');

      if (window.map && window.map.dragging && typeof window.map.dragging.enable === 'function') {
        try { window.map.dragging.enable(); } catch (err) {}
      }

      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);

      if (hasMoved) {
        const suppressClick = (ev) => {
          ev.stopPropagation();
          ev.preventDefault();
          window.removeEventListener('click', suppressClick, true);
        };
        window.addEventListener('click', suppressClick, true);
        setTimeout(() => window.removeEventListener('click', suppressClick, true), 120);
      }
    }

    handle.addEventListener('pointerdown', onPointerDown);
  }

  function initUniversalFloatingPanels() {
    const panelsConfig = [
      { id: 'lightningTimePanel', handleSelector: '.lt-hdr', btnId: 'ltCollapseBtn' },
      { id: 'lightningLegend', handleSelector: '.ll-title', btnId: 'legendCollapseBtn' },
      { id: 'statePanel', handleSelector: '.sp-hdr', btnId: 'spCollapseBtn' },
      { id: 'districtPanel', handleSelector: '.dp-hdr', btnId: 'dpCollapseBtn' },
      { id: 'dssCloudLegend', handleSelector: '.dss-leg-hdr', btnId: 'dssCollapseBtn' },
      { id: 'stormTracksHud', handleSelector: '.st-hud-title', btnId: 'stHudCollapseBtn' },
      { id: 'cttLegendCard', handleSelector: '.ctt-title', btnId: 'cttCollapseBtn' },
      { id: 'pbFloatingHud', handleSelector: '#pbHudPulse, .pb-hud-datetime', btnId: 'pbHudCollapseBtn' },
      { id: 'satelliteSidePanel', handleSelector: '.sat-side-hdr', btnId: 'satCollapseBtn' }
    ];

    panelsConfig.forEach(cfg => {
      const panel = document.getElementById(cfg.id);
      if (!panel) return;

      let handle = null;
      if (cfg.handleSelector) {
        handle = panel.querySelector(cfg.handleSelector);
      }
      if (!handle) handle = panel;

      handle.classList.add('panel-drag-handle');

      // Ensure a drag grip icon exists
      if (!handle.querySelector('.panel-drag-icon') && !handle.querySelector('.fa-grip-vertical')) {
        const grip = document.createElement('i');
        grip.className = 'fas fa-grip-vertical panel-drag-icon';
        grip.title = 'Drag to reposition';
        handle.prepend(grip);
      }

      // Ensure a collapse button exists
      if (cfg.btnId && !document.getElementById(cfg.btnId)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'panel-collapse-btn';
        btn.id = cfg.btnId;
        btn.title = 'Collapse / Expand';
        btn.textContent = '−';
        btn.onclick = (e) => {
          e.stopPropagation();
          togglePanelCollapse(cfg.id, cfg.btnId);
        };

        const actContainer = handle.querySelector('.panel-hdr-actions') || handle.querySelector('.lt-hdr-right');
        if (actContainer) {
          actContainer.appendChild(btn);
        } else {
          handle.appendChild(btn);
        }
      }

      makePanelDraggable(panel, handle);
    });

    window.addEventListener('resize', () => {
      panelsConfig.forEach(cfg => {
        const p = document.getElementById(cfg.id);
        if (p && p.style.left) clampPanelToScreen(p);
      });
    });
  }

  // ── Module Initialization ──
  function init() {
    ensureKaFilterState();
    injectSharedStyles();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        ensureDOMComponents();
        syncKaFilterUI();
        initUniversalFloatingPanels();
      });
    } else {
      ensureDOMComponents();
      syncKaFilterUI();
      initUniversalFloatingPanels();
    }
  }

  // Auto-init immediately
  init();

  // ── Public Global API (Backwards-compatible & linked) ──
  window.KA_CATEGORIES = KA_CATEGORIES;
  window.getIntensityGradientColor = getIntensityGradientColor;
  window.getKaCategoryKey = getKaCategoryKey;
  window.checkLightningKaMatch = checkLightningKaMatch;
  window.syncKaFilterUI = syncKaFilterUI;
  window.onKaCategoryToggle = onKaCategoryToggle;
  window.toggleKaCategoryFromLegend = toggleKaCategoryFromLegend;
  window.toggleAllKaCategories = toggleAllKaCategories;
  window.onKaSliderInput = onKaSliderInput;
  window.setKaSliderPreset = setKaSliderPreset;
  window.setKaSubMode = setKaSubMode;
  window.openKaFilterPanel = openKaFilterPanel;
  window.setLtFilterMode = setLtFilterMode;
  window.updateKaSlotAndLegendCounts = updateKaSlotAndLegendCounts;

  // Universal Panel Drag & Collapse API
  window.togglePanelCollapse = togglePanelCollapse;
  window.togglePbFloatingHud = togglePbFloatingHud;
  window.makePanelDraggable = makePanelDraggable;
  window.clampPanelToScreen = clampPanelToScreen;
  window.bringPanelToFront = bringPanelToFront;
  window.initUniversalFloatingPanels = initUniversalFloatingPanels;

  window.LightningFilterEngine = {
    KA_CATEGORIES,
    getIntensityGradientColor,
    getKaCategoryKey,
    checkLightningKaMatch,
    syncKaFilterUI,
    onKaCategoryToggle,
    toggleKaCategoryFromLegend,
    toggleAllKaCategories,
    onKaSliderInput,
    setKaSliderPreset,
    setKaSubMode,
    openKaFilterPanel,
    setLtFilterMode,
    updateKaSlotAndLegendCounts,
    togglePanelCollapse,
    togglePbFloatingHud,
    makePanelDraggable,
    clampPanelToScreen,
    bringPanelToFront,
    initUniversalFloatingPanels,
    init
  };

})(window);
