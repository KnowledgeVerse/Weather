// lightningRecords.js — Frontend Controller for Lightning Intelligence Dashboard
let currentPage = 1;
const pageSize = 50;
let totalPages = 1;
let selectedDistricts = new Set();
let biharDistrictsGeoJSON = null;
let biharSubdistrictsGeoJSON = null;
let miniMap = null;
let miniMapMarker = null;
let miniMapPolyLayer = null;

// Heatmap & Charts Instances
let miniDistHeatmapLeaflet = null;
let currentGeojsonLayerMini = null;
let distHeatmapLeaflet = null;
let currentGeojsonLayerFull = null;
let currentDistMap = {};
let currentBlockMap = {};
let allBlocksData = [];
let selectedBlock = 'all';
let currentHeatmapMode = 'district'; // 'district' or 'block'
let currentChartAreaMode = 'district'; // 'district' or 'block'
let lastStatsData = null;
let currentHeatmapDayCount = null;
let currentHeatmapOffset = 0;

// Calendar Range Selection
let isCalendarRangeMode = false;
let calendarRangeStart = null;
let calendarRangeEnd = null;

let districtChart = null;
let hourlyChart = null;
let tierChart = null;
let trendChart = null;
let phenChart = null;
let levelChart = null;
let zoomedChartInstance = null;

// Filter Modes
currentSeason = 'all';
let currentTierTab = 'all';
let isIMDStandard = false;
let isGMTMode = false;
let autoRefreshTimer = null;

// Initialize on DOM Ready
document.addEventListener('DOMContentLoaded', () => {
  initThemeAndLayout();
  initPresetDates('all');
  loadDistrictCheckboxes();
  fetchBiharGeoJSON();
  fetchBiharSubdistrictsGeoJSON();
  fetchStats();
  fetchRecords(1);
  setupAutoRefresh();

  // Close dropdown on outside click
  document.addEventListener('click', (e) => {
    const wrap = document.querySelector('.multi-select-wrap');
    if (wrap && !wrap.contains(e.target)) {
      document.getElementById('districtDropdown').classList.remove('open');
    }
  });
});

// ── Theme & Layout ──
function initThemeAndLayout() {
  const isDark = localStorage.getItem('swfc_lightning_dark') === 'true';
  if (isDark) {
    document.body.classList.add('dark-mode');
    const icon = document.getElementById('themeIcon');
    if (icon) icon.className = 'fas fa-sun';
  }

  const isWide = localStorage.getItem('swfc_lightning_wide') !== 'false';
  const main = document.getElementById('mainContainer');
  if (isWide && main) {
    main.classList.add('wide-layout');
  }
}

window.toggleDarkMode = function () {
  document.body.classList.toggle('dark-mode');
  const isDark = document.body.classList.contains('dark-mode');
  localStorage.setItem('swfc_lightning_dark', isDark);
  const icon = document.getElementById('themeIcon');
  if (icon) icon.className = isDark ? 'fas fa-sun' : 'fas fa-moon';
  if (districtChart) districtChart.update();
  if (levelChart) levelChart.update();
  if (trendChart) trendChart.update();
  if (phenChart) phenChart.update();
  if (hourlyChart) hourlyChart.update();
  if (tierChart) tierChart.update();
};

window.toggleWideView = function () {
  const main = document.getElementById('mainContainer');
  main.classList.toggle('wide-layout');
  const isWide = main.classList.contains('wide-layout');
  localStorage.setItem('swfc_lightning_wide', isWide);
  const btn = document.getElementById('wideViewBtn');
  if (btn) btn.innerHTML = isWide ? '<i class="fas fa-compress-alt"></i> Normal View' : '<i class="fas fa-expand-alt"></i> Wide View';
};

// ── Fetch Bihar GeoJSON ──
async function fetchBiharGeoJSON() {
  try {
    const res = await fetch('data/bihar_districts_wgs84.json');
    if (res.ok) {
      biharDistrictsGeoJSON = await res.json();
      renderHeatmapCurrentMode();
      if (distHeatmapLeaflet && document.getElementById("districtHeatmapCard")?.style.display !== "none") {
        initFullHeatmap();
      }
    }
  } catch (err) {
    console.warn("Could not load bihar_districts_wgs84.json", err);
  }
}

// ── Fetch Bihar Subdistricts (Blocks) GeoJSON ──
async function fetchBiharSubdistrictsGeoJSON() {
  if (biharSubdistrictsGeoJSON) return biharSubdistrictsGeoJSON;
  try {
    let res = await fetch('data/bihar_subdistricts_wgs84.json');
    if (!res.ok) {
      res = await fetch('Geojson/Bihar/BIHAR_SUBDISTRICTS.geojson');
    }
    if (!res.ok) {
      res = await fetch('geojson/Bihar/BIHAR_SUBDISTRICTS.geojson');
    }
    if (res.ok) {
      biharSubdistrictsGeoJSON = await res.json();
      populateBlockDropdown();
      if (currentHeatmapMode === 'block') {
        renderHeatmapCurrentMode();
        if (distHeatmapLeaflet && document.getElementById("districtHeatmapCard")?.style.display !== "none") {
          initFullHeatmap();
        }
      }
      return biharSubdistrictsGeoJSON;
    }
  } catch (err) {
    console.warn("Could not load BIHAR_SUBDISTRICTS.geojson", err);
  }
  return null;
}

// ── Populate Block Dropdown Filter ──
function populateBlockDropdown() {
  const sel = document.getElementById('blockSelect');
  if (!sel) return;

  const currentVal = selectedBlock || 'all';
  sel.innerHTML = '<option value="all">All Blocks</option>';

  let blocks = [];
  const filterDists = Array.from(selectedDistricts).map(d => normalizeDistrictName(d));

  if (biharSubdistrictsGeoJSON && biharSubdistrictsGeoJSON.features) {
    biharSubdistrictsGeoJSON.features.forEach(f => {
      const p = f.properties || {};
      const sdt = p.sdtname;
      const dt = normalizeDistrictName(p.dtname);
      if (!sdt) return;

      if (filterDists.length === 0 || filterDists.includes(dt)) {
        blocks.push({ name: sdt, district: p.dtname });
      }
    });
  } else if (allBlocksData && allBlocksData.length > 0) {
    allBlocksData.forEach(b => {
      const dt = normalizeDistrictName(b.district);
      if (filterDists.length === 0 || filterDists.includes(dt)) {
        blocks.push({ name: b.block, district: b.district });
      }
    });
  }

  // Deduplicate and sort alphabetically
  const seen = new Set();
  const uniqueBlocks = [];
  blocks.forEach(b => {
    const k = b.name.toUpperCase();
    if (!seen.has(k)) {
      seen.add(k);
      uniqueBlocks.push(b);
    }
  });
  uniqueBlocks.sort((a, b) => a.name.localeCompare(b.name));

  uniqueBlocks.forEach(b => {
    const opt = document.createElement('option');
    opt.value = b.name;
    const strikeCount = getBlockStrikeCount(b.name, currentBlockMap);
    opt.textContent = `${b.name} (${b.district})${strikeCount > 0 ? ' ⚡' + strikeCount : ''}`;
    if (b.name.toUpperCase() === currentVal.toUpperCase()) {
      opt.selected = true;
    }
    sel.appendChild(opt);
  });
}

window.onBlockSelectChange = function (val) {
  selectedBlock = val || 'all';
  applyFilters();
};

window.filterByBlock = function (blockName) {
  if (!blockName) return;
  selectedBlock = blockName;
  const sel = document.getElementById('blockSelect');
  if (sel) {
    sel.value = blockName;
  }
  applyFilters();
  document.getElementById("lightningTableBody")?.scrollIntoView({ behavior: "smooth" });
};

// ── Unified Presets & Time Periods ──
window.applyTimePreset = function (preset, el) {
  // Synchronize all preset pills across both bars (Top Fix Bar and Filter Panel)
  document.querySelectorAll('.preset-pill').forEach(p => {
    const pVal = p.getAttribute('data-preset');
    if (pVal === preset || (preset === 'custom' && (p.classList.contains('pill-custom-range') || pVal === 'custom'))) {
      p.classList.add('active');
    } else {
      p.classList.remove('active');
    }
  });

  const fromEl = document.getElementById('dateFromInput');
  const toEl = document.getElementById('dateToInput');
  const fgFrom = document.getElementById('fgDateFrom');
  const fgTo = document.getElementById('fgDateTo');

  // Reset custom input highlights
  if (fgFrom) fgFrom.querySelector('input')?.classList.remove('custom-date-highlight');
  if (fgTo) fgTo.querySelector('input')?.classList.remove('custom-date-highlight');

  if (preset === 'custom') {
    if (fgFrom) fgFrom.querySelector('input')?.classList.add('custom-date-highlight');
    if (fgTo) fgTo.querySelector('input')?.classList.add('custom-date-highlight');
    
    // Activate Calendar Range Mode so user can select directly on calendar
    if (!isCalendarRangeMode) {
      toggleCalendarRangeMode();
    }
    const calBanner = document.getElementById("calRangeBanner");
    const calBannerText = document.getElementById("calRangeBannerText");
    if (calBanner && calBannerText) {
      calBanner.style.display = "flex";
      calBannerText.innerHTML = `📅 <b>Custom Range Mode:</b> Select Start Date & End Date in the calendar below, or edit dates in Filter Panel.`;
    }
    return;
  }

  currentSeason = 'all';
  initPresetDates(preset);

  // Synchronize Calendar Heatmap range highlighting with chosen preset
  if (preset === 'all') {
    clearCalendarRange();
  } else {
    const fVal = fromEl.value ? fromEl.value.split('T')[0] : null;
    const tVal = toEl.value ? toEl.value.split('T')[0] : null;
    if (fVal && tVal) {
      calendarRangeStart = fVal;
      calendarRangeEnd = tVal;
      updateRangeBanner();
      if (currentHeatmapDayCount) renderCalendarHeatmap(currentHeatmapDayCount);
    }
  }

  applyFilters();
};

window.onCustomDateChange = function () {
  document.querySelectorAll('.preset-pill').forEach(p => {
    const pVal = p.getAttribute('data-preset');
    if (pVal === 'custom' || p.classList.contains('pill-custom-range')) {
      p.classList.add('active');
    } else {
      p.classList.remove('active');
    }
  });

  const fgFrom = document.getElementById('fgDateFrom');
  const fgTo = document.getElementById('fgDateTo');
  if (fgFrom) fgFrom.querySelector('input')?.classList.add('custom-date-highlight');
  if (fgTo) fgTo.querySelector('input')?.classList.add('custom-date-highlight');
  
  applyFilters();
};


function initPresetDates(preset) {
  const fromEl = document.getElementById('dateFromInput');
  const toEl = document.getElementById('dateToInput');
  const now = new Date();

  function formatLocal(dt) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  }

  toEl.value = formatLocal(now);

  if (preset === '1h') {
    const d = new Date(now.getTime() - 60 * 60 * 1000);
    fromEl.value = formatLocal(d);
  } else if (preset === '6h') {
    const d = new Date(now.getTime() - 6 * 60 * 60 * 1000);
    fromEl.value = formatLocal(d);
  } else if (preset === 'today') {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    fromEl.value = formatLocal(d);
  } else if (preset === 'yesterday') {
    const yFrom = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0);
    const yTo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59);
    fromEl.value = formatLocal(yFrom);
    toEl.value = formatLocal(yTo);
  } else if (preset === '7d') {
    const d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    fromEl.value = formatLocal(d);
  } else if (preset === 'month') {
    const d = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
    fromEl.value = formatLocal(d);
  } else if (preset === 'year') {
    const d = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
    fromEl.value = formatLocal(d);
  } else if (preset === 'winter') {
    currentSeason = 'winter';
    const dFrom = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
    const dTo = new Date(now.getFullYear(), 1, 28, 23, 59, 59);
    fromEl.value = formatLocal(dFrom);
    toEl.value = formatLocal(dTo);
  } else if (preset === 'pre-monsoon') {
    currentSeason = 'pre-monsoon';
    const dFrom = new Date(now.getFullYear(), 2, 1, 0, 0, 0);
    const dTo = new Date(now.getFullYear(), 4, 31, 23, 59, 59);
    fromEl.value = formatLocal(dFrom);
    toEl.value = formatLocal(dTo);
  } else if (preset === 'monsoon') {
    currentSeason = 'monsoon';
    const dFrom = new Date(now.getFullYear(), 5, 1, 0, 0, 0);
    const dTo = new Date(now.getFullYear(), 8, 30, 23, 59, 59);
    fromEl.value = formatLocal(dFrom);
    toEl.value = formatLocal(dTo);
  } else if (preset === 'post-monsoon') {
    currentSeason = 'post-monsoon';
    const dFrom = new Date(now.getFullYear(), 9, 1, 0, 0, 0);
    const dTo = new Date(now.getFullYear(), 11, 31, 23, 59, 59);
    fromEl.value = formatLocal(dFrom);
    toEl.value = formatLocal(dTo);
  } else if (preset === 'all') {
    fromEl.value = '';
    toEl.value = '';
  }
}

// ── Segmented Tier Tab Filter ──
window.setTierTabFilter = function (tier) {
  currentTierTab = tier;
  document.querySelectorAll('.type-tab').forEach(t => t.classList.remove('active'));
  
  const tabId = {
    'all': 'tabTypeAll',
    'red': 'tabTypeRed',
    'yellow': 'tabTypeYellow',
    'green': 'tabTypeGreen',
    'archived': 'tabTypeArchived'
  }[tier] || 'tabTypeAll';

  document.getElementById(tabId)?.classList.add('active');

  const tierSelect = document.getElementById('tierSelect');
  if (tierSelect) tierSelect.value = tier;

  applyFilters();
};

// ── IMD Standard & GMT Toggles ──
window.wrToggleIMD = function (checked) {
  isIMDStandard = checked;
  applyFilters();
};

window.wrToggleGMT = function (checked) {
  isGMTMode = checked;
  fetchRecords(currentPage);
};

// ── Voice Search ──
window.startVoiceSearch = function () {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    alert("Speech recognition is not supported in this browser. Please use Google Chrome.");
    return;
  }

  const micBtn = document.getElementById('searchMicBtn');
  micBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

  const recognition = new SpeechRecognition();
  recognition.lang = 'hi-IN';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    document.getElementById('searchInput').value = transcript;
    micBtn.innerHTML = '<i class="fas fa-microphone"></i>';
    applyFilters();
  };

  recognition.onerror = () => {
    micBtn.innerHTML = '<i class="fas fa-microphone"></i>';
  };

  recognition.onend = () => {
    micBtn.innerHTML = '<i class="fas fa-microphone"></i>';
  };

  recognition.start();
};

// ── District Multi-Select Dropdown ──
const biharDistrictNames = [
  "ARARIA", "ARWAL", "AURANGABAD", "BANKA", "BEGUSARAI", "BHABUA", "BHAGALPUR", "BHOJPUR", "BUXAR",
  "DARBHANGA", "EAST CHAMPARAN", "GAYA", "GOPALGANJ", "JAHANABAD", "JAMUI", "KATIHAR", "KHAGARIA",
  "KISHANGANJ", "LAKHISARAI", "MADHEPURA", "MADHUBANI", "MONGHYR", "MUZAFFARPUR", "NALANDA",
  "NAWADA", "PATNA", "PURNEA", "ROHTAS", "SAHARSA", "SAMASTIPUR", "SARAN", "SHEIKHPURA", "SHEOHAR",
  "SITAMARHI", "SIWAN", "SUPAUL", "VAISHALI", "WEST CHAMPARAN"
];

function loadDistrictCheckboxes() {
  const container = document.getElementById('districtListContainer');
  if (!container) return;
  container.innerHTML = '';

  biharDistrictNames.forEach(dist => {
    const label = document.createElement('label');
    label.className = 'dist-row';
    label.dataset.name = dist;
    label.innerHTML = `
      <input type="checkbox" value="${dist}" onchange="handleDistrictChange(this)">
      <span>${dist}</span>
    `;
    container.appendChild(label);
  });
}

window.toggleDistrictDropdown = function () {
  document.getElementById('districtDropdown').classList.toggle('open');
};

window.filterDistrictList = function (query) {
  const q = query.toUpperCase();
  document.querySelectorAll('.dist-row').forEach(row => {
    const text = row.dataset.name.toUpperCase();
    row.style.display = text.includes(q) ? 'flex' : 'none';
  });
};

window.handleDistrictChange = function (checkbox) {
  if (checkbox.checked) {
    selectedDistricts.add(checkbox.value);
  } else {
    selectedDistricts.delete(checkbox.value);
  }
  updateSelectedDistrictsLabel();
  populateBlockDropdown();
};

window.selectAllDistricts = function (select) {
  document.querySelectorAll('#districtListContainer input[type="checkbox"]').forEach(cb => {
    cb.checked = select;
    if (select) selectedDistricts.add(cb.value);
  });
  if (!select) selectedDistricts.clear();
  updateSelectedDistrictsLabel();
  populateBlockDropdown();
};

function updateSelectedDistrictsLabel() {
  const lbl = document.getElementById('selectedDistrictsLabel');
  if (selectedDistricts.size === 0) {
    lbl.textContent = 'All Districts';
  } else if (selectedDistricts.size === 1) {
    lbl.textContent = Array.from(selectedDistricts)[0];
  } else if (selectedDistricts.size === biharDistrictNames.length) {
    lbl.textContent = 'All 38 Districts';
  } else {
    lbl.textContent = `${selectedDistricts.size} Districts Selected`;
  }
}

// ── Search & Filter Controls ──
window.handleSearchKey = function (e) {
  if (e.key === 'Enter') {
    applyFilters();
  }
};

window.applyFilters = function () {
  currentPage = 1;
  fetchStats();
  fetchRecords(1);
};

window.resetFilters = function () {
  document.getElementById('searchInput').value = '';
  document.getElementById('tierSelect').value = 'all';
  currentTierTab = 'all';
  document.querySelectorAll('.type-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('tabTypeAll')?.classList.add('active');

  selectedBlock = 'all';
  const bSel = document.getElementById('blockSelect');
  if (bSel) bSel.value = 'all';

  currentSeason = 'all';
  selectAllDistricts(false);
  clearCalendarRange();

  initPresetDates('all');
  document.querySelectorAll('.preset-pill').forEach(p => {
    if (p.getAttribute('data-preset') === 'all') {
      p.classList.add('active');
    } else {
      p.classList.remove('active');
    }
  });

  const imdToggle = document.getElementById('wrIMDToggle');
  if (imdToggle) imdToggle.checked = false;
  isIMDStandard = false;

  const gmtToggle = document.getElementById('wrGMTToggle');
  if (gmtToggle) gmtToggle.checked = false;
  isGMTMode = false;

  applyFilters();
};

function getFilterParams() {
  const params = new URLSearchParams();
  const search = document.getElementById('searchInput').value.trim();
  const from = document.getElementById('dateFromInput').value;
  const to = document.getElementById('dateToInput').value;
  const tier = document.getElementById('tierSelect')?.value || currentTierTab;
  const searchMode = document.querySelector('input[name="searchMode"]:checked')?.value || 'AND';

  if (search) {
    params.append('search', search);
    params.append('search_mode', searchMode);
  }
  if (from) params.append('date_from', from.replace('T', ' ') + ':00');
  if (to) params.append('date_to', to.replace('T', ' ') + ':59');
  if (tier && tier !== 'all') params.append('tier', tier);
  if (currentSeason && currentSeason !== 'all') params.append('season', currentSeason);
  if (isIMDStandard) params.append('imd_std', '1');

  if (selectedDistricts.size > 0 && selectedDistricts.size < biharDistrictNames.length) {
    params.append('district', Array.from(selectedDistricts).join(','));
  }

  if (selectedBlock && selectedBlock !== 'all') {
    params.append('block', selectedBlock);
  }

  params.append('state', 'Bihar');
  return params;
}

// ── Fetch & Render Stats ──
async function fetchStats() {
  const params = getFilterParams();
  try {
    const res = await fetch(`api/get_lightning_stats.php?${params.toString()}`);
    if (!res.ok) throw new Error("Stats API returned " + res.status);
    const data = await res.json();
    
    if (data.status === 'success') {
      lastStatsData = data;
      renderStatsCards(data.summary);
      renderTabCounts(data.tier_chart, data.summary.total);
      if (data.calendar_heatmap) {
        buildCalendarHeatmap(data.calendar_heatmap);
      }
      if (data.all_districts) {
        const dMap = {};
        data.all_districts.forEach(d => { dMap[d.district.toUpperCase()] = d.count; });
        currentDistMap = dMap;
      }
      if (data.all_blocks) {
        const bMap = {};
        data.all_blocks.forEach(b => { bMap[b.block.toUpperCase()] = parseInt(b.count, 10); });
        currentBlockMap = bMap;
        allBlocksData = data.all_blocks;
        populateBlockDropdown();
      }
      renderHeatmapCurrentMode();
      renderCharts(data);
    }
  } catch (err) {
    console.error("fetchStats error:", err);
  }
}

function renderStatsCards(summary) {
  document.getElementById('statTotal').textContent = summary.total.toLocaleString();
  document.getElementById('statRed').textContent = summary.red_tier.toLocaleString();
  document.getElementById('statYellow').textContent = summary.yellow_tier.toLocaleString();
  document.getElementById('statGreen').textContent = summary.green_tier.toLocaleString();

  const topDist = summary.top_district;
  const topBlk = summary.top_block;
  if (currentHeatmapMode === 'block' && topBlk && topBlk.block !== 'None') {
    document.getElementById('statTopDist').textContent = `${topBlk.block} (${topBlk.district})`;
    document.getElementById('statTopDistCount').textContent = `${topBlk.count} strikes in block`;
  } else {
    document.getElementById('statTopDist').textContent = topDist && topDist.district !== 'None' ? topDist.district : 'No strikes';
    document.getElementById('statTopDistCount').textContent = topDist && topDist.count > 0 ? `${topDist.count} strikes recorded` : '';
  }
}

function renderTabCounts(tierData, total) {
  if (!tierData) return;
  const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val.toLocaleString(); };
  setTxt('tabCountAll', total || 0);
  setTxt('tabCountRed', tierData.red || 0);
  setTxt('tabCountYellow', tierData.yellow || 0);
  setTxt('tabCountGreen', tierData.green || 0);
  setTxt('tabCountArchived', tierData.archived || 0);
}

// ═══════════════ CALENDAR HEATMAP & RANGE SELECTION ═══════════════
function buildCalendarHeatmap(calendarArray) {
  const dayCount = {};
  calendarArray.forEach(item => {
    if (item.day) {
      dayCount[item.day] = {
        total_districts: parseInt(item.total_districts) || 0,
        total_strikes: parseInt(item.total_strikes) || 0
      };
    }
  });
  renderCalendarHeatmap(dayCount);
}

window.toggleCalendarRangeMode = function () {
  isCalendarRangeMode = !isCalendarRangeMode;
  const txt = document.getElementById("calRangeModeText");
  const btn = document.getElementById("btnCalRangeToggle");
  if (txt) txt.textContent = isCalendarRangeMode ? "ON (Select 2 Dates)" : "OFF";
  if (btn) {
    if (isCalendarRangeMode) {
      btn.style.background = "#f59e0b";
      btn.style.color = "#000";
    } else {
      btn.style.background = "rgba(245, 158, 11, 0.15)";
      btn.style.color = "#d97706";
    }
  }

  if (!isCalendarRangeMode) {
    clearCalendarRange();
  } else {
    updateRangeBanner();
  }
};

window.clearCalendarRange = function () {
  calendarRangeStart = null;
  calendarRangeEnd = null;
  const banner = document.getElementById("calRangeBanner");
  if (banner) banner.style.display = "none";
  if (currentHeatmapDayCount) renderCalendarHeatmap(currentHeatmapDayCount);
};

function updateRangeBanner() {
  const banner = document.getElementById("calRangeBanner");
  const bannerText = document.getElementById("calRangeBannerText");
  if (!banner || !bannerText) return;

  if (calendarRangeStart && !calendarRangeEnd) {
    banner.style.display = "flex";
    bannerText.innerHTML = `Start Date: <b>${calendarRangeStart}</b> &nbsp;👉 <i>Click another date to complete range</i>`;
  } else if (calendarRangeStart && calendarRangeEnd) {
    banner.style.display = "flex";
    bannerText.innerHTML = `Active Range: <b>${calendarRangeStart}</b> &nbsp;➔&nbsp; <b>${calendarRangeEnd}</b>`;
  } else {
    banner.style.display = "none";
  }
}

window.changeHeatmapOffset = function (delta) {
  currentHeatmapOffset += delta;
  if (currentHeatmapOffset < 0) currentHeatmapOffset = 0;
  
  const nextBtn = document.getElementById("nextHeatmapBtn");
  if (nextBtn) {
    nextBtn.disabled = currentHeatmapOffset === 0;
  }

  if (currentHeatmapDayCount) {
    renderCalendarHeatmap(currentHeatmapDayCount);
  }
};

window.toggleHeatmapDateDisplay = function () {
  if (currentHeatmapDayCount) {
    renderCalendarHeatmap(currentHeatmapDayCount);
  }
};

function renderCalendarHeatmap(dayCount) {
  currentHeatmapDayCount = dayCount;
  const container = document.getElementById("calHeatmapGrid");
  if (!container) return;
  container.innerHTML = "";
  const showDates = document.getElementById("toggleHeatmapDates")?.checked;
  const today = new Date();
  
  const startOff = (currentHeatmapOffset * 6) + 5;
  const endOff = currentHeatmapOffset * 6;

  for (let mOff = startOff; mOff >= endOff; mOff--) {
    const d = new Date(today.getFullYear(), today.getMonth() - mOff, 1);
    const year = d.getFullYear();
    const month = d.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const monthName = d.toLocaleString("en-IN", { month: "long" }) + " " + year;
    const monthDiv = document.createElement("div");
    monthDiv.style.cssText = "min-width:160px; flex:1;";
    
    const slider = document.getElementById("heatmapSizeSlider");
    const size = slider ? parseInt(slider.value) || 36 : 36;
    const fontSizeDay = Math.max(8, Math.floor(size / 3));
    const fontSizeCnt = Math.max(10, Math.floor(size / 2.4));
    const fontMargin = Math.max(0, Math.floor(size / 4));
    
    let html = `<div style="font-size:14px; font-weight:700; margin-bottom:8px; color:var(--accent);">${monthName}</div>`;
    html += `<div style="display:grid;grid-template-columns:repeat(7,${size}px);gap:4px;margin-bottom:5px;text-align:center;font-size:${fontSizeDay}px;color:#94a3b8;font-weight:700;">
      <span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span>
    </div>`;
    html += `<div style="display:grid;grid-template-columns:repeat(7,${size}px);gap:4px;">`;
    
    const firstDay = new Date(year, month, 1).getDay();
    for (let i = 0; i < firstDay; i++) html += `<span></span>`;
    
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const dataItem = dayCount[dateStr];
      const distCnt = dataItem ? dataItem.total_districts : 0;
      const strikesCnt = dataItem ? dataItem.total_strikes : 0;
      const isFuture = new Date(dateStr) > today;

      let cellStyle = `width:${size}px;height:${size}px;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:${fontSizeCnt}px;cursor:pointer;position:relative;transition:transform 0.15s;`;
      
      let rangeClass = '';
      if (calendarRangeStart && dateStr === calendarRangeStart) rangeClass += ' cal-cell-range-start';
      if (calendarRangeEnd && dateStr === calendarRangeEnd) rangeClass += ' cal-cell-range-end';
      if (calendarRangeStart && calendarRangeEnd && dateStr >= calendarRangeStart && dateStr <= calendarRangeEnd) {
        rangeClass += ' cal-cell-in-range';
      }

      if (isFuture) {
        cellStyle += `background:rgba(0,0,0,0.03);border:1px dashed rgba(0,0,0,0.1);cursor:not-allowed;`;
        html += `<div style="${cellStyle}" class="${rangeClass}" title="${dateStr}"></div>`;
      } else {
        if (distCnt === 0) cellStyle += `background:#eef0f4;color:#64748b;`;
        else if (distCnt <= 2) cellStyle += `background:#c6e48b;color:#1e293b;`;
        else if (distCnt <= 5) cellStyle += `background:#7bc96f;color:#fff;`;
        else if (distCnt <= 10) cellStyle += `background:#239a3b;color:#fff;`;
        else if (distCnt <= 15) cellStyle += `background:#f39c12;color:#fff;`;
        else if (distCnt <= 20) cellStyle += `background:#d35400;color:#fff;`;
        else if (distCnt <= 30) cellStyle += `background:#e74c3c;color:#fff;`;
        else cellStyle += `background:#8e44ad;color:#fff;`;

        let cellText = "";
        if (showDates) {
          let countHtml = distCnt > 0 ? distCnt : "";
          cellText = `<span style="font-size:${fontSizeDay}px; position:absolute; top:2px; left:4px; line-height:1; opacity:0.8;">${day}</span><span style="font-weight:700; margin-top:${fontMargin}px;">${countHtml}</span>`;
        } else {
          cellText = distCnt > 0 ? `<span style="font-weight:700;">${distCnt}</span>` : "";
        }

        const tooltip = `${dateStr}: ${distCnt} Districts Impacted (${strikesCnt.toLocaleString()} strikes)`;
        html += `<div style="${cellStyle}" class="${rangeClass}" title="${tooltip}" onclick="handleCalendarDateClick('${dateStr}')">${cellText}</div>`;
      }
    }
    html += `</div>`;
    monthDiv.innerHTML = html;
    container.appendChild(monthDiv);
  }
}

window.handleCalendarDateClick = function (dateStr) {
  // Helper to set Custom Range active on both bars
  function activateCustomPresetBothBars() {
    document.querySelectorAll('.preset-pill').forEach(p => {
      const pVal = p.getAttribute('data-preset');
      if (pVal === 'custom' || p.classList.contains('pill-custom-range')) {
        p.classList.add('active');
      } else {
        p.classList.remove('active');
      }
    });
  }

  if (isCalendarRangeMode) {
    if (!calendarRangeStart || (calendarRangeStart && calendarRangeEnd)) {
      calendarRangeStart = dateStr;
      calendarRangeEnd = null;
      updateRangeBanner();
      if (currentHeatmapDayCount) renderCalendarHeatmap(currentHeatmapDayCount);
    } else {
      let d1 = calendarRangeStart;
      let d2 = dateStr;
      if (d1 > d2) {
        const tmp = d1;
        d1 = d2;
        d2 = tmp;
      }
      calendarRangeStart = d1;
      calendarRangeEnd = d2;
      updateRangeBanner();
      if (currentHeatmapDayCount) renderCalendarHeatmap(currentHeatmapDayCount);

      // Apply range to inputs & filter
      const fromEl = document.getElementById("dateFromInput");
      const toEl = document.getElementById("dateToInput");
      if (fromEl) fromEl.value = `${d1}T00:00`;
      if (toEl) toEl.value = `${d2}T23:59`;

      activateCustomPresetBothBars();

      applyFilters();
      document.getElementById("lightningTableBody")?.scrollIntoView({ behavior: "smooth" });
    }
  } else {
    // Single date drilldown
    clearCalendarRange();
    const fromEl = document.getElementById("dateFromInput");
    const toEl = document.getElementById("dateToInput");
    if (fromEl) fromEl.value = `${dateStr}T00:00`;
    if (toEl) toEl.value = `${dateStr}T23:59`;

    activateCustomPresetBothBars();

    applyFilters();
    document.getElementById("lightningTableBody")?.scrollIntoView({ behavior: "smooth" });
  }
};

window.filterByDate = function (dateStr) {
  handleCalendarDateClick(dateStr);
};

// ═══════════════ DISTRICT NORMALIZATION & ALIAS MAPPINGS ═══════════════
function normalizeDistrictName(raw) {
  if (!raw) return '';
  let n = String(raw).trim().toUpperCase().replace(/[_\-]/g, ' ').replace(/\s+/g, ' ');
  const aliases = {
    'KAIMUR': 'BHABUA',
    'KAIMUR (BHABUA)': 'BHABUA',
    'BHABUA (KAIMUR)': 'BHABUA',
    'MUNGER': 'MONGHYR',
    'PURNIA': 'PURNEA',
    'PURBA CHAMPARAN': 'EAST CHAMPARAN',
    'PURBI CHAMPARAN': 'EAST CHAMPARAN',
    'EAST CHAMPARAN (MOTIHARI)': 'EAST CHAMPARAN',
    'MOTIHARI': 'EAST CHAMPARAN',
    'PASHCHIM CHAMPARAN': 'WEST CHAMPARAN',
    'PASCHIM CHAMPARAN': 'WEST CHAMPARAN',
    'WEST CHAMPARAN (BETTIAH)': 'WEST CHAMPARAN',
    'BETTIAH': 'WEST CHAMPARAN',
    'JEHANABAD': 'JAHANABAD'
  };
  return aliases[n] || n;
}

function normalizeBlockName(raw) {
  if (!raw) return '';
  return String(raw).trim().toUpperCase().replace(/[_\-]/g, ' ').replace(/\s+/g, ' ');
}

function getFeatureDistrictName(feature) {
  if (!feature || !feature.properties) return '';
  const p = feature.properties;
  const raw = p.district || p.DISTRICT || p.District || p.raw_name || p.NAME || p.name || p.Dist_Name || p.dtname || p.district_name || '';
  return normalizeDistrictName(raw);
}

function getFeatureBlockName(feature) {
  if (!feature || !feature.properties) return '';
  const p = feature.properties;
  return p.sdtname || p.SDTNAME || p.subdistrict || p.sub_district || p.block || p.block_name || p.NAME || '';
}

function getDistrictStrikeCount(distName, distMap) {
  if (!distName || !distMap) return 0;
  const norm = normalizeDistrictName(distName);
  if (distMap[norm] !== undefined) return distMap[norm];
  for (const [k, v] of Object.entries(distMap)) {
    if (normalizeDistrictName(k) === norm) return v;
  }
  return 0;
}

function getBlockStrikeCount(blockName, blockMap) {
  if (!blockName || !blockMap) return 0;
  const norm = normalizeBlockName(blockName);
  if (blockMap[norm] !== undefined) return blockMap[norm];
  for (const [k, v] of Object.entries(blockMap)) {
    if (normalizeBlockName(k) === norm) return v;
  }
  return 0;
}

// ═══════════════ DISTRICT & BLOCK HEATMAP LEAFLET MAP & DYNAMIC SCALING ═══════════════
function computeDistrictHeatmapScale(distMap) {
  const counts = Object.values(distMap).filter(c => c > 0).sort((a, b) => a - b);
  if (counts.length === 0) {
    return {
      bins: [1, 2, 3, 4, 5],
      maxVal: 0,
      colors: ['#e2e8f0', '#c6e48b', '#7bc96f', '#f59e0b', '#ea580c', '#ef4444']
    };
  }

  const minVal = counts[0];
  const maxVal = counts[counts.length - 1];

  let q1, q2, q3, q4, q5;
  if (maxVal <= 5) {
    q1 = 1; q2 = 2; q3 = 3; q4 = 4; q5 = 5;
  } else if (maxVal <= 25) {
    q1 = Math.max(1, Math.round(maxVal * 0.2));
    q2 = Math.max(q1 + 1, Math.round(maxVal * 0.4));
    q3 = Math.max(q2 + 1, Math.round(maxVal * 0.6));
    q4 = Math.max(q3 + 1, Math.round(maxVal * 0.8));
    q5 = maxVal;
  } else {
    // Quantile-based scaling reflecting active period strike density
    q1 = counts[Math.floor(counts.length * 0.2)] || Math.round(maxVal * 0.15);
    q2 = counts[Math.floor(counts.length * 0.4)] || Math.round(maxVal * 0.35);
    q3 = counts[Math.floor(counts.length * 0.6)] || Math.round(maxVal * 0.60);
    q4 = counts[Math.floor(counts.length * 0.8)] || Math.round(maxVal * 0.80);
    q5 = maxVal;

    // Ensure strictly increasing thresholds
    if (q2 <= q1) q2 = q1 + 1;
    if (q3 <= q2) q3 = q2 + 1;
    if (q4 <= q3) q4 = q3 + 1;
    if (q5 <= q4) q5 = q4 + 1;
  }

  return {
    bins: [q1, q2, q3, q4, q5],
    maxVal,
    colors: ['#e2e8f0', '#c6e48b', '#7bc96f', '#f59e0b', '#ea580c', '#ef4444']
  };
}

function getDistrictColor(cnt, scale) {
  if (!cnt || cnt === 0) return '#e2e8f0';
  if (cnt <= scale.bins[0]) return '#c6e48b';
  if (cnt <= scale.bins[1]) return '#7bc96f';
  if (cnt <= scale.bins[2]) return '#f59e0b';
  if (cnt <= scale.bins[3]) return '#ea580c';
  return '#ef4444';
}

window.switchHeatmapMode = function (mode) {
  currentHeatmapMode = mode;
  
  // Update toggle buttons in mini heatmap
  const miniDistBtn = document.getElementById('btnMiniModeDist');
  const miniBlockBtn = document.getElementById('btnMiniModeBlock');
  if (miniDistBtn && miniBlockBtn) {
    miniDistBtn.classList.toggle('active', mode === 'district');
    miniBlockBtn.classList.toggle('active', mode === 'block');
  }

  // Update toggle buttons in full heatmap
  const fullDistBtn = document.getElementById('btnFullModeDist');
  const fullBlockBtn = document.getElementById('btnFullModeBlock');
  if (fullDistBtn && fullBlockBtn) {
    fullDistBtn.classList.toggle('active', mode === 'district');
    fullBlockBtn.classList.toggle('active', mode === 'block');
  }

  const miniTitle = document.getElementById('miniHeatmapTitle');
  if (miniTitle) {
    miniTitle.textContent = mode === 'block' ? 'Block Heatmap' : 'District Heatmap';
  }

  const fullTitle = document.getElementById('fullHeatmapTitle');
  if (fullTitle) {
    fullTitle.textContent = mode === 'block' ? 'Block Lightning Heatmap (Bihar)' : 'District Lightning Heatmap (Bihar)';
  }

  // Update stat card top district/block info
  if (lastStatsData && lastStatsData.summary) {
    renderStatsCards(lastStatsData.summary);
  }

  renderHeatmapCurrentMode();

  const fullCard = document.getElementById("districtHeatmapCard");
  if (fullCard && fullCard.style.display !== "none") {
    initFullDistrictHeatmap();
  }
};

window.renderHeatmapCurrentMode = function () {
  if (currentHeatmapMode === 'block') {
    if (!biharSubdistrictsGeoJSON) {
      fetchBiharSubdistrictsGeoJSON().then(geo => {
        if (geo) renderMiniBlockHeatmap(currentBlockMap);
      });
    } else {
      renderMiniBlockHeatmap(currentBlockMap);
    }
  } else {
    renderMiniDistrictHeatmap(currentDistMap);
  }
};

function renderMiniDistrictHeatmap(distMap) {
  const el = document.getElementById("miniDistHeatmap");
  if (!el || typeof L === "undefined") return;

  if (!miniDistHeatmapLeaflet) {
    const esriTiles = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { attribution: "Tiles Esri", maxZoom: 18 }
    );

    miniDistHeatmapLeaflet = L.map("miniDistHeatmap", {
      center: [25.65, 85.8],
      zoom: 6.8,
      zoomControl: false,
      scrollWheelZoom: false,
      dragging: false,
      doubleClickZoom: false,
      layers: [esriTiles]
    });
  }

  if (!biharDistrictsGeoJSON) return;

  if (currentGeojsonLayerMini) {
    miniDistHeatmapLeaflet.removeLayer(currentGeojsonLayerMini);
  }

  const scale = computeDistrictHeatmapScale(distMap || {});

  currentGeojsonLayerMini = L.geoJSON(biharDistrictsGeoJSON, {
    style: (feature) => {
      const name = getFeatureDistrictName(feature);
      const cnt = getDistrictStrikeCount(name, distMap || {});
      const color = getDistrictColor(cnt, scale);

      return {
        fillColor: color,
        weight: 1.2,
        color: "#1e293b",
        fillOpacity: cnt > 0 ? 0.85 : 0.45
      };
    },
    onEachFeature: (feature, layer) => {
      const name = getFeatureDistrictName(feature);
      const cnt = getDistrictStrikeCount(name, distMap || {});
      
      layer.bindTooltip(
        `<div style="font-family:'Inter',sans-serif;padding:3px 6px;text-align:center;">
           <div style="font-weight:700;font-size:12px;color:#0f172a;">${name}</div>
           <div style="font-size:11px;font-weight:600;color:${cnt > 0 ? '#b91c1c' : '#64748b'};margin-top:2px;">
             ⚡ ${cnt.toLocaleString()} strikes
           </div>
         </div>`,
        { sticky: true, className: 'custom-dist-tooltip' }
      );

      layer.on('mouseover', function () {
        this.setStyle({ weight: 2.5, color: '#f59e0b', fillOpacity: 0.95 });
      });
      layer.on('mouseout', function () {
        currentGeojsonLayerMini.resetStyle(this);
      });

      layer.on('click', () => {
        selectedDistricts.clear();
        selectedDistricts.add(name);
        updateSelectedDistrictsLabel();
        populateBlockDropdown();
        applyFilters();
      });
    }
  }).addTo(miniDistHeatmapLeaflet);

  try {
    const b = currentGeojsonLayerMini.getBounds();
    if (b.isValid()) miniDistHeatmapLeaflet.fitBounds(b, { padding: [4, 4] });
  } catch (e) {}

  setTimeout(() => {
    if (miniDistHeatmapLeaflet) miniDistHeatmapLeaflet.invalidateSize();
  }, 150);

  renderDynamicLegends(scale);
}

function renderMiniBlockHeatmap(blockMap) {
  const el = document.getElementById("miniDistHeatmap");
  if (!el || typeof L === "undefined") return;

  if (!miniDistHeatmapLeaflet) {
    const esriTiles = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { attribution: "Tiles Esri", maxZoom: 18 }
    );

    miniDistHeatmapLeaflet = L.map("miniDistHeatmap", {
      center: [25.65, 85.8],
      zoom: 6.8,
      zoomControl: false,
      scrollWheelZoom: false,
      dragging: false,
      doubleClickZoom: false,
      layers: [esriTiles]
    });
  }

  if (!biharSubdistrictsGeoJSON) return;

  if (currentGeojsonLayerMini) {
    miniDistHeatmapLeaflet.removeLayer(currentGeojsonLayerMini);
  }

  const scale = computeDistrictHeatmapScale(blockMap || {});

  currentGeojsonLayerMini = L.geoJSON(biharSubdistrictsGeoJSON, {
    style: (feature) => {
      const name = getFeatureBlockName(feature);
      const cnt = getBlockStrikeCount(name, blockMap || {});
      const color = getDistrictColor(cnt, scale);

      return {
        fillColor: color,
        weight: 0.8,
        color: "#1e293b",
        fillOpacity: cnt > 0 ? 0.88 : 0.4
      };
    },
    onEachFeature: (feature, layer) => {
      const name = getFeatureBlockName(feature);
      const dtname = feature.properties ? (feature.properties.dtname || '') : '';
      const cnt = getBlockStrikeCount(name, blockMap || {});
      
      layer.bindTooltip(
        `<div style="font-family:'Inter',sans-serif;padding:3px 6px;text-align:center;">
           <div style="font-weight:700;font-size:12px;color:#0f172a;">${name}</div>
           <div style="font-size:10px;color:#64748b;margin-bottom:2px;">${dtname}</div>
           <div style="font-size:11px;font-weight:600;color:${cnt > 0 ? '#b91c1c' : '#64748b'};">
             ⚡ ${cnt.toLocaleString()} strikes
           </div>
         </div>`,
        { sticky: true, className: 'custom-dist-tooltip' }
      );

      layer.on('mouseover', function () {
        this.setStyle({ weight: 2.2, color: '#f59e0b', fillOpacity: 0.95 });
      });
      layer.on('mouseout', function () {
        currentGeojsonLayerMini.resetStyle(this);
      });

      layer.on('click', () => {
        filterByBlock(name);
      });
    }
  }).addTo(miniDistHeatmapLeaflet);

  try {
    const b = currentGeojsonLayerMini.getBounds();
    if (b.isValid()) miniDistHeatmapLeaflet.fitBounds(b, { padding: [4, 4] });
  } catch (e) {}

  setTimeout(() => {
    if (miniDistHeatmapLeaflet) miniDistHeatmapLeaflet.invalidateSize();
  }, 150);

  renderDynamicLegends(scale);
}

window.toggleHeatmapView = function () {
  const card = document.getElementById("districtHeatmapCard");
  if (!card) return;
  card.style.display = "block";
  card.scrollIntoView({ behavior: "smooth" });

  setTimeout(() => {
    initFullDistrictHeatmap();
  }, 200);
};

window.closeHeatmapView = function () {
  const card = document.getElementById("districtHeatmapCard");
  if (card) card.style.display = "none";
};

window.toggleMapDataLabelsDisplay = function () {
  if (distHeatmapLeaflet) {
    initFullDistrictHeatmap();
  }
};

function initFullDistrictHeatmap() {
  const el = document.getElementById("distHeatmapMap");
  if (!el || typeof L === "undefined") return;

  if (!distHeatmapLeaflet) {
    const esriTiles = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { attribution: "Tiles Esri", maxZoom: 18 }
    );
    const osmStreet = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OSM" });

    distHeatmapLeaflet = L.map("distHeatmapMap", {
      center: [25.65, 85.8],
      zoom: 7,
      layers: [esriTiles]
    });

    L.control.layers({ "Satellite (Esri)": esriTiles, "Street (OSM)": osmStreet }, {}).addTo(distHeatmapLeaflet);
  } else {
    distHeatmapLeaflet.invalidateSize();
  }

  if (currentGeojsonLayerFull) {
    distHeatmapLeaflet.removeLayer(currentGeojsonLayerFull);
  }

  const showData = document.getElementById("toggleMapDataLabels")?.checked ?? true;

  if (currentHeatmapMode === 'block') {
    if (!biharSubdistrictsGeoJSON) return;
    const scale = computeDistrictHeatmapScale(currentBlockMap || {});

    currentGeojsonLayerFull = L.geoJSON(biharSubdistrictsGeoJSON, {
      style: (feature) => {
        const name = getFeatureBlockName(feature);
        const cnt = getBlockStrikeCount(name, currentBlockMap || {});
        const color = getDistrictColor(cnt, scale);

        return {
          fillColor: color,
          weight: 1.0,
          color: "#ffffff",
          fillOpacity: cnt > 0 ? 0.88 : 0.4
        };
      },
      onEachFeature: (feature, layer) => {
        const name = getFeatureBlockName(feature);
        const dtname = feature.properties ? (feature.properties.dtname || '') : '';
        const cnt = getBlockStrikeCount(name, currentBlockMap || {});

        if (showData && cnt > 0) {
          layer.bindTooltip(`<div class="map-data-label" style="font-weight:700;font-size:10px;">${cnt}</div>`, {
            permanent: true,
            direction: 'center',
            className: 'leaflet-data-pill'
          });
        }

        layer.bindPopup(
          `<div style="font-family:'Inter',sans-serif;padding:4px 8px;min-width:140px;text-align:center;">
             <div style="font-size:14px;font-weight:700;color:#0f172a;margin-bottom:2px;">${name}</div>
             <div style="font-size:11px;color:#64748b;margin-bottom:4px;">District: <b>${dtname}</b></div>
             <div style="font-size:12px;color:#475569;margin-bottom:6px;">⚡ <b>${cnt.toLocaleString()}</b> strikes recorded</div>
             <button type="button" onclick="filterByBlock('${name}');closeHeatmapView();" 
               style="background:linear-gradient(135deg,#f59e0b,#d97706);color:#fff;border:none;padding:4px 10px;border-radius:8px;font-size:11px;font-weight:600;cursor:pointer;">
               Filter This Block
             </button>
           </div>`
        );

        layer.on('mouseover', function () {
          this.setStyle({ weight: 2.2, color: '#f59e0b', fillOpacity: 0.95 });
        });
        layer.on('mouseout', function () {
          currentGeojsonLayerFull.resetStyle(this);
        });

        layer.on('click', () => {
          filterByBlock(name);
        });
      }
    }).addTo(distHeatmapLeaflet);

    renderDynamicLegends(scale);
  } else {
    if (!biharDistrictsGeoJSON) return;
    const scale = computeDistrictHeatmapScale(currentDistMap || {});

    currentGeojsonLayerFull = L.geoJSON(biharDistrictsGeoJSON, {
      style: (feature) => {
        const name = getFeatureDistrictName(feature);
        const cnt = getDistrictStrikeCount(name, currentDistMap || {});
        const color = getDistrictColor(cnt, scale);

        return {
          fillColor: color,
          weight: 1.5,
          color: "#ffffff",
          fillOpacity: cnt > 0 ? 0.88 : 0.45
        };
      },
      onEachFeature: (feature, layer) => {
        const name = getFeatureDistrictName(feature);
        const cnt = getDistrictStrikeCount(name, currentDistMap || {});
        
        if (showData && cnt > 0) {
          layer.bindTooltip(`<div class="map-data-label" style="font-weight:700;font-size:11px;">${cnt}</div>`, {
            permanent: true,
            direction: 'center',
            className: 'leaflet-data-pill'
          });
        }

        layer.bindPopup(
          `<div style="font-family:'Inter',sans-serif;padding:4px 8px;min-width:140px;text-align:center;">
             <div style="font-size:14px;font-weight:700;color:#0f172a;margin-bottom:4px;">${name}</div>
             <div style="font-size:12px;color:#475569;margin-bottom:6px;">⚡ <b>${cnt.toLocaleString()}</b> strikes recorded</div>
             <button type="button" onclick="selectedDistricts.clear();selectedDistricts.add('${name}');updateSelectedDistrictsLabel();populateBlockDropdown();applyFilters();closeHeatmapView();" 
               style="background:linear-gradient(135deg,#f59e0b,#d97706);color:#fff;border:none;padding:4px 10px;border-radius:8px;font-size:11px;font-weight:600;cursor:pointer;">
               Filter This District
             </button>
           </div>`
        );

        layer.on('mouseover', function () {
          this.setStyle({ weight: 2.8, color: '#f59e0b', fillOpacity: 0.95 });
        });
        layer.on('mouseout', function () {
          currentGeojsonLayerFull.resetStyle(this);
        });

        layer.on('click', () => {
          selectedDistricts.clear();
          selectedDistricts.add(name);
          updateSelectedDistrictsLabel();
          populateBlockDropdown();
          applyFilters();
        });
      }
    }).addTo(distHeatmapLeaflet);

    renderDynamicLegends(scale);
  }

  try {
    const b = currentGeojsonLayerFull.getBounds();
    if (b.isValid()) distHeatmapLeaflet.fitBounds(b, { padding: [10, 10] });
  } catch (e) {}

  setTimeout(() => {
    if (distHeatmapLeaflet) distHeatmapLeaflet.invalidateSize();
  }, 150);
}

window.exportMapToImage = function () {
  const mapEl = document.getElementById("distHeatmapMap");
  if (!mapEl) return;
  if (typeof html2canvas === "undefined") {
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
    script.onload = () => window.exportMapToImage();
    document.head.appendChild(script);
    return;
  }
  const btn = document.querySelector("#districtHeatmapCard button[onclick*='exportMapToImage']");
  const oldText = btn ? btn.innerHTML : '';
  if (btn) btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Exporting...';

  html2canvas(mapEl, { useCORS: true, logging: false }).then(canvas => {
    const link = document.createElement("a");
    const modeStr = currentHeatmapMode === 'block' ? 'Block' : 'District';
    link.download = `${modeStr}_Lightning_Heatmap_${new Date().toISOString().slice(0, 10)}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    if (btn) btn.innerHTML = oldText;
  }).catch(e => {
    console.error("Export failed", e);
    if (btn) btn.innerHTML = oldText;
  });
};

window.playMapTimeLapse = function () {
  const btn = document.getElementById("btnPlayTimeLapse");
  if (!btn) return;
  if (btn.classList.contains("playing")) {
    window.stopHeatmapTimeLapse = true;
    return;
  }

  btn.classList.add("playing");
  const oldHTML = btn.innerHTML;
  btn.innerHTML = '<i class="fas fa-stop-circle"></i> Stop Time-Lapse';
  window.stopHeatmapTimeLapse = false;

  fetch('api/get_lightning_stats.php?state=Bihar')
    .then(r => r.json())
    .then(data => {
      if (!data || !data.calendar_heatmap || data.calendar_heatmap.length === 0) {
        alert("No multi-day records available for time-lapse.");
        btn.innerHTML = oldHTML;
        btn.classList.remove("playing");
        return;
      }
      const days = data.calendar_heatmap.map(c => c.day).sort();
      let idx = 0;

      let dateBadge = document.getElementById("timeLapseDateLabel");
      if (!dateBadge) {
        dateBadge = document.createElement("div");
        dateBadge.id = "timeLapseDateLabel";
        dateBadge.style.cssText = "position:absolute;top:15px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,0.85);color:#f59e0b;padding:8px 18px;font-size:18px;font-weight:800;border-radius:20px;z-index:9999;box-shadow:0 4px 15px rgba(0,0,0,0.4);border:1px solid rgba(245,158,11,0.5);pointer-events:none;";
        document.getElementById("distHeatmapMap").appendChild(dateBadge);
      }

      const timer = setInterval(() => {
        if (window.stopHeatmapTimeLapse || idx >= days.length) {
          clearInterval(timer);
          btn.innerHTML = oldHTML;
          btn.classList.remove("playing");
          if (dateBadge) dateBadge.remove();
          initFullDistrictHeatmap();
          return;
        }

        const day = days[idx];
        dateBadge.innerHTML = `<i class="fas fa-bolt"></i> Date: ${day}`;

        fetch(`api/get_lightning_stats.php?state=Bihar&date_from=${day} 00:00:00&date_to=${day} 23:59:59`)
          .then(res => res.json())
          .then(dayData => {
            if (currentHeatmapMode === 'block') {
              if (dayData && dayData.all_blocks) {
                const dayBlockMap = {};
                dayData.all_blocks.forEach(b => { dayBlockMap[b.block.toUpperCase()] = parseInt(b.count, 10); });
                const dayScale = computeDistrictHeatmapScale(dayBlockMap);
                if (currentGeojsonLayerFull) {
                  currentGeojsonLayerFull.eachLayer(layer => {
                    const featName = getFeatureBlockName(layer.feature);
                    const c = getBlockStrikeCount(featName, dayBlockMap);
                    layer.setStyle({
                      fillColor: getDistrictColor(c, dayScale),
                      fillOpacity: c > 0 ? 0.9 : 0.35
                    });
                  });
                }
              }
            } else {
              if (dayData && dayData.all_districts) {
                const dayDistMap = {};
                dayData.all_districts.forEach(d => { dayDistMap[d.district.toUpperCase()] = d.count; });
                const dayScale = computeDistrictHeatmapScale(dayDistMap);
                if (currentGeojsonLayerFull) {
                  currentGeojsonLayerFull.eachLayer(layer => {
                    const featName = getFeatureDistrictName(layer.feature);
                    const c = getDistrictStrikeCount(featName, dayDistMap);
                    layer.setStyle({
                      fillColor: getDistrictColor(c, dayScale),
                      fillOpacity: c > 0 ? 0.9 : 0.35
                    });
                  });
                }
              }
            }
          })
          .catch(() => {});

        idx++;
      }, 1500);
    })
    .catch(() => {
      btn.innerHTML = oldHTML;
      btn.classList.remove("playing");
    });
};

function renderDynamicLegends(scale) {
  const [q1, q2, q3, q4, q5] = scale.bins;

  const html = `
    <div style="display:flex;align-items:center;gap:4px;"><span style="width:12px;height:12px;background:#e2e8f0;border-radius:2px;display:inline-block;border:1px solid rgba(0,0,0,0.15);"></span> 0</div>
    <div style="display:flex;align-items:center;gap:4px;"><span style="width:12px;height:12px;background:#c6e48b;border-radius:2px;display:inline-block;"></span> 1–${q1}</div>
    <div style="display:flex;align-items:center;gap:4px;"><span style="width:12px;height:12px;background:#7bc96f;border-radius:2px;display:inline-block;"></span> ${q1 + 1}–${q2}</div>
    <div style="display:flex;align-items:center;gap:4px;"><span style="width:12px;height:12px;background:#f59e0b;border-radius:2px;display:inline-block;"></span> ${q2 + 1}–${q3}</div>
    <div style="display:flex;align-items:center;gap:4px;"><span style="width:12px;height:12px;background:#ea580c;border-radius:2px;display:inline-block;"></span> ${q3 + 1}–${q4}</div>
    <div style="display:flex;align-items:center;gap:4px;"><span style="width:12px;height:12px;background:#ef4444;border-radius:2px;display:inline-block;"></span> >${q4}</div>
  `;

  const miniLegend = document.getElementById("miniDistHeatmapLegend");
  if (miniLegend) miniLegend.innerHTML = html;

  const fullLegend = document.getElementById("distHeatmapLegend");
  if (fullLegend) {
    const modeLabel = currentHeatmapMode === 'block' ? 'Block' : 'District';
    fullLegend.innerHTML = `
      <div style="font-weight:700; width:100%; margin-bottom:4px; color:var(--accent);">${modeLabel} Strike Density Scale (Max: ${scale.maxVal.toLocaleString()} strikes):</div>
      ${html}
    `;
  }
}

// ═══════════════ CHART RENDERING (5 CARDS) ═══════════════
window.switchChartMode = function (mode) {
  currentChartAreaMode = mode;

  const btnDist = document.getElementById('btnChartModeDist');
  const btnBlock = document.getElementById('btnChartModeBlock');
  if (btnDist && btnBlock) {
    btnDist.classList.toggle('active', mode === 'district');
    btnBlock.classList.toggle('active', mode === 'block');
  }

  const titleEl = document.getElementById('topAreaChartTitle');
  if (titleEl) {
    titleEl.textContent = mode === 'block' ? 'Top Blocks' : 'Top Districts';
  }

  if (lastStatsData) {
    renderTopAreaChart(lastStatsData);
  }
};

function renderTopAreaChart(data) {
  const isDark = document.body.classList.contains('dark-mode');
  const textColor = isDark ? '#94a3b8' : '#475569';
  const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';

  let labels = [];
  let counts = [];
  let rawKeys = [];

  if (currentChartAreaMode === 'block') {
    const blockItems = (data?.block_chart || []).slice(0, 10);
    labels = blockItems.map(b => `${b.block} (${b.district})`);
    rawKeys = blockItems.map(b => b.block);
    counts = blockItems.map(b => parseInt(b.count, 10) || 0);
  } else {
    const distItems = (data?.district_chart || []).slice(0, 10);
    labels = distItems.map(d => d.district);
    rawKeys = distItems.map(d => d.district);
    counts = distItems.map(d => parseInt(d.count, 10) || 0);
  }

  const ctxDist = document.getElementById('districtChart')?.getContext('2d');
  if (ctxDist) {
    if (districtChart) districtChart.destroy();
    districtChart = new Chart(ctxDist, {
      type: 'bar',
      data: {
        labels: labels.length > 0 ? labels : ['No Strikes'],
        datasets: [{
          label: 'Strikes Recorded',
          data: counts.length > 0 ? counts : [0],
          backgroundColor: labels.map((_, i) => `hsl(${35 + i * 14}, 92%, ${52 - i * 2}%)`),
          borderRadius: 6,
          borderSkipped: false
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (item) => ` ${item.raw.toLocaleString()} strikes` } }
        },
        scales: {
          x: { grid: { color: gridColor }, ticks: { color: textColor, font: { size: 11 } } },
          y: { grid: { display: false }, ticks: { color: textColor, font: { weight: '600', size: 11 } } }
        },
        onClick: (e, item) => {
          if (item && item.length > 0) {
            const key = rawKeys[item[0].index];
            if (key && key !== 'No Strikes') {
              if (currentChartAreaMode === 'block') {
                filterByBlock(key);
              } else {
                selectedDistricts.clear();
                selectedDistricts.add(key);
                updateSelectedDistrictsLabel();
                populateBlockDropdown();
                applyFilters();
              }
            }
          }
        }
      }
    });
  }
}

function renderCharts(data) {
  const isDark = document.body.classList.contains('dark-mode');
  const textColor = isDark ? '#94a3b8' : '#475569';
  const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';

  // 1. Top Districts / Blocks by Strikes (Horizontal Bar)
  renderTopAreaChart(data);

  // 2. Warning Level / Alert Tier Breakdown (Donut)
  const tierData = data.tier_chart || { red: 0, yellow: 0, green: 0, archived: 0 };
  const ctxLevel = document.getElementById('levelChart')?.getContext('2d');
  if (ctxLevel) {
    if (levelChart) levelChart.destroy();
    levelChart = new Chart(ctxLevel, {
      type: 'doughnut',
      data: {
        labels: ['High Alert (<30m)', 'Active (30-60m)', 'Clearing (60-90m)', 'Archived (>90m)'],
        datasets: [{
          data: [tierData.red, tierData.yellow, tierData.green, tierData.archived],
          backgroundColor: ['#ef4444', '#f59e0b', '#10b981', '#94a3b8'],
          borderWidth: 2,
          borderColor: isDark ? '#0f172a' : '#fff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: { position: 'bottom', labels: { color: textColor, boxWidth: 10, font: { size: 10 } } }
        },
        onClick: (e, item) => {
          if (item && item.length > 0) {
            const tiers = ['red', 'yellow', 'green', 'archived'];
            setTierTabFilter(tiers[item[0].index]);
          }
        }
      }
    });
  }

  // 3. Last 30 Days Trend (Line Chart)
  const trendData = data.trend_30d || [];
  const trendLabels = trendData.map(t => t.day);
  const trendCounts = trendData.map(t => t.count);

  const ctxTrend = document.getElementById('trendChart')?.getContext('2d');
  if (ctxTrend) {
    if (trendChart) trendChart.destroy();
    trendChart = new Chart(ctxTrend, {
      type: 'line',
      data: {
        labels: trendLabels.length > 0 ? trendLabels : ['Period'],
        datasets: [{
          label: 'Strikes / Day',
          data: trendCounts.length > 0 ? trendCounts : [0],
          borderColor: '#f59e0b',
          backgroundColor: 'rgba(245, 158, 11, 0.15)',
          fill: true,
          tension: 0.35,
          pointRadius: 4,
          pointBackgroundColor: '#f59e0b'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { display: false }, ticks: { color: textColor, font: { size: 9 }, maxRotation: 45 } },
          y: { grid: { color: gridColor }, ticks: { color: textColor, font: { size: 10 } } }
        },
        onClick: (e, item) => {
          if (item && item.length > 0) {
            const dayStr = trendLabels[item[0].index];
            if (dayStr) filterByDate(dayStr);
          }
        }
      }
    });
  }

  // 4. Top Phenomena / Strike Classifications (Horizontal Bar)
  const phenData = data.top_phenomena || [];
  const phenLabels = phenData.map(p => p.phenomena);
  const phenCounts = phenData.map(p => p.count);

  const ctxPhen = document.getElementById('phenChart')?.getContext('2d');
  if (ctxPhen) {
    if (phenChart) phenChart.destroy();
    phenChart = new Chart(ctxPhen, {
      type: 'bar',
      data: {
        labels: phenLabels.length > 0 ? phenLabels : ['Normal Convection'],
        datasets: [{
          label: 'Count',
          data: phenCounts.length > 0 ? phenCounts : [0],
          backgroundColor: 'rgba(139, 92, 246, 0.75)',
          borderRadius: 5
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: gridColor }, ticks: { color: textColor, font: { size: 10 } } },
          y: { grid: { display: false }, ticks: { color: textColor, font: { size: 10 } } }
        }
      }
    });
  }
}

// ═══════════════ CHART ZOOM INLINE ═══════════════
window.openChartZoom = function (chartId, title) {
  const container = document.getElementById('chartZoomInlineContainer');
  const canvas = document.getElementById('zoomedChartCanvas');
  const titleEl = document.getElementById('chartZoomInlineTitle');
  if (!container || !canvas) return;

  const chartMap = {
    'districtChart': districtChart,
    'levelChart': levelChart,
    'trendChart': trendChart,
    'phenChart': phenChart
  };
  const sourceChart = chartMap[chartId];
  if (!sourceChart) return;

  if (titleEl) titleEl.innerHTML = `<i class="fas fa-search-plus"></i> ${title || 'Detailed Chart Inspection'}`;

  container.style.display = 'block';
  container.scrollIntoView({ behavior: 'smooth' });

  if (zoomedChartInstance) zoomedChartInstance.destroy();

  zoomedChartInstance = new Chart(canvas.getContext('2d'), {
    type: sourceChart.config.type,
    data: JSON.parse(JSON.stringify(sourceChart.data)),
    options: {
      ...sourceChart.config.options,
      maintainAspectRatio: false,
      responsive: true
    }
  });
};

window.closeChartZoom = function () {
  const container = document.getElementById('chartZoomInlineContainer');
  if (container) container.style.display = 'none';
  if (zoomedChartInstance) {
    zoomedChartInstance.destroy();
    zoomedChartInstance = null;
  }
};

// ── Fetch & Render Table Records ──
async function fetchRecords(page = 1) {
  currentPage = page;
  const tbody = document.getElementById('lightningTableBody');
  tbody.innerHTML = `
    <tr>
      <td colspan="10" style="text-align:center; padding:30px; color:#94a3b8;">
        <i class="fas fa-spinner fa-spin" style="color:#f59e0b; font-size:20px; margin-bottom:8px; display:block;"></i>
        Updating records...
      </td>
    </tr>
  `;

  const params = getFilterParams();
  params.append('page', page);
  params.append('limit', pageSize);

  try {
    const res = await fetch(`api/get_lightning.php?${params.toString()}`);
    if (!res.ok) throw new Error("API status " + res.status);
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (parseErr) {
      if (text.trim().startsWith('<?php')) {
        throw new Error("PHP Environment Required: Access via localhost PHP server.");
      }
      throw parseErr;
    }

    if (data.status === 'success') {
      totalPages = data.total_pages || 1;
      document.getElementById('recordCountLabel').textContent = data.total.toLocaleString();
      document.getElementById('currentPageLabel').textContent = data.page;
      document.getElementById('totalPagesLabel').textContent = totalPages;
      renderTableRows(data.records);
      renderPagination(data.page, totalPages);

      // Trigger Deep Lightning Analysis for District & Block breakdown
      if (typeof LightningAnalysisEngine !== 'undefined') {
        const analysis = LightningAnalysisEngine.analyze(data.records);
        renderOnPageDistrictBlocks(analysis);
      }
    }
  } catch (err) {
    tbody.innerHTML = `
      <tr>
        <td colspan="10" style="text-align:center; padding:30px; color:#ef4444;">
          <i class="fas fa-exclamation-triangle" style="font-size:20px; margin-bottom:6px; display:block;"></i>
          ${err.message}
        </td>
      </tr>
    `;
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderTableRows(records) {
  const tbody = document.getElementById('lightningTableBody');
  if (!records || records.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="10" style="text-align:center; padding:40px; color:#94a3b8;">
          <i class="fas fa-bolt-slash" style="font-size:28px; opacity:0.4; margin-bottom:8px; display:block;"></i>
          No lightning strikes found matching the selected filter criteria.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = '';
  records.forEach(r => {
    const tr = document.createElement('tr');
    const tierClass = r.age_category || 'red';
    const tierLabels = { red: '🔴 <30m', yellow: '🟡 30-60m', green: '🟢 60-90m', archived: '⚪ >90m' };

    let displayTime = r.stroke_time;
    let tzLabel = 'IST';
    if (isGMTMode && displayTime) {
      try {
        const d = new Date(displayTime.replace(' ', 'T') + '+05:30');
        displayTime = d.toISOString().replace('T', ' ').slice(0, 19);
        tzLabel = 'GMT';
      } catch (e) {}
    }

    tr.innerHTML = `
      <td><input type="checkbox" class="row-select-cb" value="${r.id}"></td>
      <td style="font-weight:700; color:#64748b;">#${r.id}</td>
      <td style="font-weight:600; white-space:nowrap;">${displayTime} <small style="opacity:0.7;">${tzLabel}</small></td>
      <td><b style="color:#f59e0b;">${escapeHtml(r.district)}</b></td>
      <td><span class="badge-block">${r.block ? escapeHtml(r.block) : '-'}</span></td>
      <td><span style="font-size:12px; color:#64748b;">${escapeHtml(r.state)}</span></td>
      <td style="font-family:monospace; font-size:12px;">${Number(r.latitude).toFixed(3)}°N, ${Number(r.longitude).toFixed(3)}°E</td>
      <td><span class="badge-tier ${tierClass}">${tierLabels[tierClass] || tierClass}</span></td>
      <td><span style="font-size:11px; background:rgba(0,0,0,0.06); padding:2px 6px; border-radius:4px; font-weight:600;">${escapeHtml(r.source)}</span></td>
      <td>
        <button type="button" class="btn-map-preview" onclick="openMapModal(${r.latitude}, ${r.longitude}, '${escapeHtml(r.district)}', '${r.stroke_time}', '${tierClass}')">
          <i class="fas fa-crosshairs"></i> View
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function renderPagination(current, total) {
  const container = document.getElementById('paginationBtns');
  container.innerHTML = '';
  if (total <= 1) return;

  const prev = document.createElement('button');
  prev.className = 'page-btn';
  prev.innerHTML = '&laquo; Prev';
  prev.disabled = current <= 1;
  prev.onclick = () => fetchRecords(current - 1);
  container.appendChild(prev);

  let start = Math.max(1, current - 2);
  let end = Math.min(total, current + 2);

  if (start > 1) {
    const b = document.createElement('button');
    b.className = 'page-btn';
    b.textContent = '1';
    b.onclick = () => fetchRecords(1);
    container.appendChild(b);
    if (start > 2) {
      const dot = document.createElement('span');
      dot.style.padding = '0 6px';
      dot.textContent = '...';
      container.appendChild(dot);
    }
  }

  for (let i = start; i <= end; i++) {
    const b = document.createElement('button');
    b.className = 'page-btn' + (i === current ? ' active' : '');
    b.textContent = i;
    b.onclick = () => fetchRecords(i);
    container.appendChild(b);
  }

  if (end < total) {
    if (end < total - 1) {
      const dot = document.createElement('span');
      dot.style.padding = '0 6px';
      dot.textContent = '...';
      container.appendChild(dot);
    }
    const b = document.createElement('button');
    b.className = 'page-btn';
    b.textContent = total;
    b.onclick = () => fetchRecords(total);
    container.appendChild(b);
  }

  const next = document.createElement('button');
  next.className = 'page-btn';
  next.innerHTML = 'Next &raquo;';
  next.disabled = current >= total;
  next.onclick = () => fetchRecords(current + 1);
  container.appendChild(next);
}

// ── Render On-Page District & Block-Wise Hierarchical Table ──
function renderOnPageDistrictBlocks(analysis) {
  const tbody = document.getElementById('onPageDistrictTableBody');
  const pill = document.getElementById('distBlockSummaryPill');
  if (!tbody) return;

  if (pill && analysis) {
    const mov = analysis.movement;
    pill.innerHTML = `<b>${analysis.totalDistrictsCount}</b> Districts • <b>${analysis.totalBlocksCount}</b> Blocks Impacted • Storm Track: <b style="color:#f59e0b;">${mov && mov.hasMovement ? `${mov.cardinal} (${mov.bearingDeg}°) @ ~${mov.speedKmH} km/h` : 'Stationary Cell'}</b>`;
  }

  if (!analysis || !analysis.districtList || analysis.districtList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="11" style="text-align:center; padding:35px; color:#94a3b8;">No lightning activity recorded for the selected filter criteria.</td></tr>`;
    return;
  }

  tbody.innerHTML = '';
  analysis.districtList.forEach((d, idx) => {
    const primaryBlock = d.blocksList.length > 0 ? d.blocksList[0].blockName : '-';
    const primaryCount = d.blocksList.length > 0 ? d.blocksList[0].total : 0;

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="text-align:center;">
        <button type="button" class="dam-expand-btn" id="onPageExpBtn_${idx}" onclick="toggleOnPageBlockRow(${idx})" title="Expand Blocks">
          <i class="fas fa-chevron-right"></i>
        </button>
      </td>
      <td><b style="color:#f8fafc; font-size:13px;">${d.districtName}</b></td>
      <td><b style="color:#f59e0b; font-size:13px;">${d.total} ⚡</b></td>
      <td><span class="dam-count red">${d.red}</span></td>
      <td><span class="dam-count yellow">${d.yellow}</span></td>
      <td><span class="dam-count green">${d.green}</span></td>
      <td><span class="dam-count gray">${d.archived}</span></td>
      <td><span class="dam-blocks-pill">${d.blocksCount} Blocks</span></td>
      <td><b style="color:#38bdf8;">${primaryBlock}</b> <small style="color:#94a3b8;">(${primaryCount} ⚡)</small></td>
      <td><span class="dam-badge ${d.threatLevel.toLowerCase()}">${d.threatLevel}</span></td>
      <td>
        <div style="display:flex; gap:5px; align-items:center;">
          <a href="Bihar.html?lat=${d.centerLat}&lng=${d.centerLng}&dist=${encodeURIComponent(d.districtName)}" target="_blank" class="btn-map-preview" style="text-decoration:none; background:rgba(245,158,11,0.2); border-color:#f59e0b; color:#fef08a; display:inline-flex; align-items:center; gap:4px;" title="Open in Full Interactive Bihar Map">
            <i class="fas fa-map-location-dot"></i> Live Map
          </a>
          <button type="button" class="btn-map-preview" onclick="openMapModal(${d.centerLat}, ${d.centerLng}, '${escapeHtml(d.districtName)}', 'District Centroid', '${d.threatLevel}')" title="Spatial Preview Popup">
            <i class="fas fa-crosshairs"></i>
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);

    // Expandable Blocks Sub-row
    const subTr = document.createElement('tr');
    subTr.id = `onPageBlockSubRow_${idx}`;
    subTr.style.display = 'none';

    let bHtml = `
      <td colspan="11" class="dam-nested-td">
        <div class="dam-block-card">
          <div class="dam-block-card-title">
            <i class="fas fa-th-large" style="color:#38bdf8;"></i> Affected Blocks in <b>${d.districtName}</b> (${d.blocksCount} Blocks Impacted)
          </div>
          <table class="dam-block-table">
            <thead>
              <tr>
                <th>Block Name</th>
                <th>Total Strikes</th>
                <th>🔴 &lt;30m</th>
                <th>🟡 30-60m</th>
                <th>🟢 60-90m</th>
                <th>⚪ &gt;90m</th>
                <th>% Share in District</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
    `;

    d.blocksList.forEach(b => {
      const share = Math.round((b.total / (d.total || 1)) * 100);
      const bLat = b.lats.reduce((x, y) => x + y, 0) / (b.lats.length || 1);
      const bLng = b.lngs.reduce((x, y) => x + y, 0) / (b.lngs.length || 1);
      bHtml += `
        <tr>
          <td><b style="color:#e2e8f0;">${b.blockName}</b></td>
          <td><b style="color:#f59e0b;">${b.total} ⚡</b></td>
          <td><span class="dam-count red">${b.red}</span></td>
          <td><span class="dam-count yellow">${b.yellow}</span></td>
          <td><span class="dam-count green">${b.green}</span></td>
          <td><span class="dam-count gray">${b.archived}</span></td>
          <td>
            <div style="display:flex; align-items:center; gap:6px;">
              <div class="dam-share-bar"><div class="dam-share-fill" style="width:${share}%;"></div></div>
              <span style="font-size:11px; font-weight:700;">${share}%</span>
            </div>
          </td>
          <td>
            <div style="display:flex; gap:4px; align-items:center;">
              <a href="Bihar.html?lat=${bLat}&lng=${bLng}&dist=${encodeURIComponent(d.districtName)}" target="_blank" class="btn-map-preview" style="padding:3px 8px; font-size:11px; text-decoration:none; background:rgba(245,158,11,0.2); border-color:#f59e0b; color:#fef08a; display:inline-flex; align-items:center; gap:3px;" title="Open in Live Bihar Map">
                <i class="fas fa-map-location-dot"></i> Map
              </a>
              <button type="button" class="btn-map-preview" style="padding:3px 8px; font-size:11px;" onclick="openMapModal(${bLat}, ${bLng}, '${escapeHtml(b.blockName)} (${escapeHtml(d.districtName)})', 'Block Center', 'Block')">
                <i class="fas fa-crosshairs"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    });

    bHtml += `</tbody></table></div></td>`;
    subTr.innerHTML = bHtml;
    tbody.appendChild(subTr);
  });
}

window.toggleOnPageBlockRow = function(idx) {
  const subRow = document.getElementById(`onPageBlockSubRow_${idx}`);
  const btn = document.getElementById(`onPageExpBtn_${idx}`);
  if (!subRow || !btn) return;
  const isHidden = subRow.style.display === 'none';
  subRow.style.display = isHidden ? 'table-row' : 'none';
  btn.innerHTML = isHidden ? '<i class="fas fa-chevron-down"></i>' : '<i class="fas fa-chevron-right"></i>';
  btn.classList.toggle('expanded', isHidden);
};

window.switchResultsView = function(view) {
  const distWrap = document.getElementById('distBlockSectionWrap');
  const logWrap = document.getElementById('incidentLogSectionWrap');
  const btnDist = document.getElementById('btnTabDistBlocks');
  const btnLog = document.getElementById('btnTabIncidentLog');

  if (view === 'distblocks') {
    if (distWrap) distWrap.style.display = 'block';
    if (logWrap) logWrap.style.display = 'none';
    btnDist?.style.setProperty('background', 'rgba(245, 158, 11, 0.25)');
    btnDist?.style.setProperty('color', '#fef08a');
    btnDist?.style.setProperty('border-color', '#f59e0b');
    btnLog?.style.setProperty('background', 'rgba(255, 255, 255, 0.08)');
    btnLog?.style.setProperty('color', '#cbd5e1');
    btnLog?.style.setProperty('border-color', 'rgba(255, 255, 255, 0.15)');
  } else {
    if (distWrap) distWrap.style.display = 'none';
    if (logWrap) logWrap.style.display = 'block';
    btnLog?.style.setProperty('background', 'rgba(245, 158, 11, 0.25)');
    btnLog?.style.setProperty('color', '#fef08a');
    btnLog?.style.setProperty('border-color', '#f59e0b');
    btnDist?.style.setProperty('background', 'rgba(255, 255, 255, 0.08)');
    btnDist?.style.setProperty('color', '#cbd5e1');
    btnDist?.style.setProperty('border-color', 'rgba(255, 255, 255, 0.15)');
  }
};

window.openDeepAnalysisModal = function() {
  if (typeof LightningAnalysisEngine !== 'undefined') {
    LightningAnalysisEngine.openModal();
  }
};

// ── Interactive Leaflet Map Modal ──
window.openMapModal = function (lat, lng, district, time, tier) {
  document.getElementById('modalDistTitle').textContent = district;
  document.getElementById('mapModal').classList.add('open');

  const metaHtml = `
    <div class="meta-item"><span class="meta-lbl">District</span><span class="meta-val">${district}</span></div>
    <div class="meta-item"><span class="meta-lbl">Strike Time</span><span class="meta-val">${time} IST</span></div>
    <div class="meta-item"><span class="meta-lbl">Coordinates</span><span class="meta-val">${Number(lat).toFixed(4)}°N, ${Number(lng).toFixed(4)}°E</span></div>
    <div class="meta-item"><span class="meta-lbl">Status</span><span class="meta-val" style="text-transform:capitalize;">${tier}</span></div>
    <div style="grid-column: 1 / -1; display: flex; gap: 8px; margin-top: 10px;">
      <a href="Bihar.html?lat=${lat}&lng=${lng}&dist=${encodeURIComponent(district)}" target="_blank" class="btn-lr btn-primary" style="flex:1; text-align:center; text-decoration:none; display:inline-flex; align-items:center; justify-content:center; gap:6px; padding:8px 10px; font-size:12.5px; font-weight:700;">
        <i class="fas fa-bolt"></i> Open Full Bihar Map
      </a>
      <a href="India.html?lat=${lat}&lng=${lng}" target="_blank" class="btn-lr btn-reset" style="flex:1; text-align:center; text-decoration:none; display:inline-flex; align-items:center; justify-content:center; gap:6px; padding:8px 10px; font-size:12.5px; font-weight:700; background:rgba(56,189,248,0.15); border-color:rgba(56,189,248,0.4); color:#38bdf8;">
        <i class="fas fa-globe-asia"></i> Open Full India Map
      </a>
    </div>
  `;
  document.getElementById('modalMetaContent').innerHTML = metaHtml;

  setTimeout(() => {
    initMiniMap(lat, lng, district, tier);
  }, 100);
};

window.closeMapModal = function () {
  document.getElementById('mapModal').classList.remove('open');
};

function initMiniMap(lat, lng, district, tier) {
  if (!miniMap) {
    miniMap = L.map('miniMap', { zoomControl: true }).setView([lat, lng], 10);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 18
    }).addTo(miniMap);
  } else {
    miniMap.setView([lat, lng], 10);
    miniMap.invalidateSize();
  }

  if (miniMapMarker) miniMap.removeLayer(miniMapMarker);
  if (miniMapPolyLayer) miniMap.removeLayer(miniMapPolyLayer);

  const colors = { red: '#ef4444', yellow: '#f59e0b', green: '#10b981', archived: '#64748b' };
  const markerColor = colors[tier] || '#ef4444';

  const pulseIcon = L.divIcon({
    className: 'custom-pulse-pin',
    html: `<div style="width:16px; height:16px; border-radius:50%; background:${markerColor}; border:2px solid #fff; box-shadow:0 0 10px ${markerColor};"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8]
  });

  miniMapMarker = L.marker([lat, lng], { icon: pulseIcon }).addTo(miniMap);
  miniMapMarker.bindPopup(`
    <div style="font-family:sans-serif; min-width:180px; font-size:12px;">
      <b style="color:#f59e0b;"><i class="fas fa-bolt"></i> Lightning Incident</b><br>
      <b>District:</b> ${district}<br>
      <b>Coords:</b> ${lat.toFixed(4)}, ${lng.toFixed(4)}<br>
      <div style="margin-top:8px; display:flex; gap:6px;">
        <a href="Bihar.html?lat=${lat}&lng=${lng}&dist=${encodeURIComponent(district)}" target="_blank" style="color:#2563eb; font-weight:700; text-decoration:none;">⚡ Bihar Map &raquo;</a>
        <a href="India.html?lat=${lat}&lng=${lng}" target="_blank" style="color:#0284c7; font-weight:700; text-decoration:none;">🇮🇳 India Map &raquo;</a>
      </div>
    </div>
  `).openPopup();

  if (biharDistrictsGeoJSON) {
    miniMapPolyLayer = L.geoJSON(biharDistrictsGeoJSON, {
      filter: (feature) => {
        const name = getFeatureDistrictName(feature);
        return name === normalizeDistrictName(district);
      },
      style: {
        color: '#f59e0b',
        weight: 2.5,
        fillColor: '#f59e0b',
        fillOpacity: 0.15
      }
    }).addTo(miniMap);
  }
}

// ── Export CSV ──
window.exportData = function (type) {
  const params = getFilterParams();
  params.append('export', '1');
  params.append('format', type);
  window.location.href = `api/get_lightning.php?${params.toString()}`;
};

// ── Selection Checkboxes ──
window.toggleSelectAllRows = function (select) {
  document.querySelectorAll('.row-select-cb').forEach(cb => { cb.checked = select; });
};

// ── Auto-Refresh ──
function setupAutoRefresh() {
  const toggle = document.getElementById('autoRefreshToggle');
  if (toggle && toggle.checked) {
    startAutoRefresh();
  }
}

window.toggleAutoRefresh = function (enabled) {
  if (enabled) {
    startAutoRefresh();
  } else {
    clearInterval(autoRefreshTimer);
  }
};

function startAutoRefresh() {
  clearInterval(autoRefreshTimer);
  autoRefreshTimer = setInterval(() => {
    fetchStats();
    fetchRecords(currentPage);
  }, 30000);
}
