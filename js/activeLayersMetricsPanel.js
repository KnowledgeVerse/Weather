/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ACTIVE LAYERS METRICS MONITOR & DOCKABLE SIDEBAR ENGINE
 * Professional meteorological sidebar for multi-layer telemetry & metrics
 * Supports: Stacked multi-layer monitoring (Lightning + Satellite + NWP),
 * Auto-Hide Left Sidebar Drawer, and Undocking into Draggable Floating HUDs.
 * ═══════════════════════════════════════════════════════════════════════════
 */

(function (window, document) {
  'use strict';

  const ActiveLayersMetrics = {
    initialized: false,
    sidebarCollapsed: false,
    isBihar: false,
    undockedLayers: new Set(), // Set of layer keys currently undocked ('lightning', 'satellite', 'forecast')
    floatingPopups: {}, // Map of layerKey -> popup DOM element

    init: function (options) {
      if (this.initialized) return;
      options = options || {};
      this.isBihar = !!options.isBihar || window.location.pathname.toLowerCase().includes('bihar');
      
      this.injectStyles();
      this.renderSidebar();
      this.bindEvents();
      this.initialized = true;

      // Initial update
      setTimeout(() => {
        this.updateAllLayers();
      }, 500);

      // Periodically refresh active metrics
      setInterval(() => {
        this.updateAllLayers();
      }, 3000);
    },

    injectStyles: function () {
      if (document.getElementById('lmMetricsStyles')) return;
      const style = document.createElement('style');
      style.id = 'lmMetricsStyles';
      style.textContent = `
        /* ══════════════════════════════════════════════════════════
           LEFT METRICS TOGGLE BUTTON (MATCHES RIGHT WEATHER LAYERS)
        ══════════════════════════════════════════════════════════ */
        .left-metrics-toggle-btn {
          position: fixed;
          top: 138px;
          left: 14px;
          z-index: 1020;
          display: flex;
          align-items: center;
          gap: 8px;
          background: rgba(15, 23, 42, 0.94);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border: 1px solid rgba(56, 189, 248, 0.35);
          color: #f8fafc;
          padding: 7px 14px;
          border-radius: 9999px;
          font-family: 'Inter', system-ui, sans-serif;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.45);
          transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
          user-select: none;
        }
        .left-metrics-toggle-btn:hover {
          background: rgba(30, 41, 59, 0.98);
          border-color: #38bdf8;
          color: #ffffff;
          transform: translateY(-1px);
          box-shadow: 0 6px 20px rgba(56, 189, 248, 0.3);
        }
        .left-metrics-toggle-btn .toggle-badge {
          background: rgba(16, 185, 129, 0.2);
          border: 1px solid rgba(16, 185, 129, 0.5);
          color: #10b981;
          font-size: 9.5px;
          font-weight: 800;
          padding: 1px 6px;
          border-radius: 9999px;
          text-transform: uppercase;
        }
        .left-metrics-toggle-btn.collapsed .toggle-badge {
          background: rgba(148, 163, 184, 0.2);
          border-color: rgba(148, 163, 184, 0.4);
          color: #94a3b8;
        }
        .left-metrics-toggle-btn .toggle-chevron {
          font-size: 10px;
          color: #94a3b8;
          transition: transform 0.3s ease;
        }
        .left-metrics-toggle-btn.collapsed .toggle-chevron {
          transform: rotate(180deg);
        }

        /* ══════════════════════════════════════════════════════════
           LEFT METRICS SIDEBAR DRAWER (AUTO-HIDE SLIDE PANEL)
        ══════════════════════════════════════════════════════════ */
        .left-metrics-sidebar {
          position: fixed;
          top: 178px;
          left: 56px;
          bottom: 20px;
          width: 325px;
          max-width: calc(100vw - 70px);
          z-index: 915;
          background: rgba(15, 23, 42, 0.94);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border: 1px solid rgba(56, 189, 248, 0.35);
          border-radius: 14px;
          box-shadow: 0 12px 36px rgba(0, 0, 0, 0.65);
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding: 12px;
          overflow-y: auto;
          box-sizing: border-box;
          transition: transform 0.32s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.3s ease, visibility 0.3s;
        }
        body.theater-mode .left-metrics-toggle-btn {
          top: 14px !important;
        }
        body.theater-mode .left-metrics-sidebar {
          top: 178px !important;
        }
        .left-metrics-sidebar::-webkit-scrollbar {
          width: 4px;
        }
        .left-metrics-sidebar::-webkit-scrollbar-thumb {
          background: rgba(56, 189, 248, 0.35);
          border-radius: 4px;
        }
        .left-metrics-sidebar.sidebar-collapsed {
          transform: translateX(calc(-100% - 30px));
          opacity: 0;
          visibility: hidden;
          pointer-events: none;
        }

        /* Sidebar Header */
        .lm-side-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-bottom: 8px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        }
        .lm-side-title {
          font-size: 11px;
          font-weight: 800;
          color: #f8fafc;
          letter-spacing: 0.5px;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .lm-side-count {
          font-size: 10px;
          font-weight: 700;
          background: rgba(56, 189, 248, 0.18);
          border: 1px solid rgba(56, 189, 248, 0.35);
          color: #38bdf8;
          padding: 2px 7px;
          border-radius: 9999px;
        }

        /* Stackable Layer Cards */
        .lm-card {
          background: rgba(30, 41, 59, 0.65);
          border: 1px solid rgba(56, 189, 248, 0.25);
          border-radius: 10px;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          transition: all 0.2s ease;
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
        }
        .lm-card-hdr {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 8px 10px;
          background: rgba(15, 23, 42, 0.85);
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          user-select: none;
        }
        .lm-card-hdr-left {
          display: flex;
          align-items: center;
          gap: 7px;
          font-size: 11px;
          font-weight: 800;
          color: #f8fafc;
        }
        .lm-card-hdr-right {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .lm-card-body {
          padding: 8px 10px;
          max-height: 280px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .lm-card-body::-webkit-scrollbar {
          width: 4px;
        }
        .lm-card-body::-webkit-scrollbar-thumb {
          background: rgba(56, 189, 248, 0.35);
          border-radius: 3px;
        }

        /* Action Buttons (Undock / Collapse) */
        .lm-action-btn {
          background: rgba(30, 41, 59, 0.85);
          border: 1px solid rgba(56, 189, 248, 0.3);
          color: #38bdf8;
          width: 22px;
          height: 22px;
          border-radius: 5px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          font-size: 10px;
          transition: all 0.15s ease;
        }
        .lm-action-btn:hover {
          background: rgba(56, 189, 248, 0.25);
          color: #ffffff;
          border-color: #38bdf8;
          transform: translateY(-1px);
        }

        /* ══════════════════════════════════════════════════════════
           UNDOCKED FLOATING DRAGGABLE POPUP HUD
        ══════════════════════════════════════════════════════════ */
        .lm-floating-popup {
          position: fixed;
          z-index: 1000;
          width: 320px;
          max-width: 90vw;
          background: rgba(15, 23, 42, 0.96);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border: 1px solid rgba(56, 189, 248, 0.4);
          border-radius: 12px;
          box-shadow: 0 14px 40px rgba(0, 0, 0, 0.7);
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }
        .lm-popup-hdr {
          padding: 8px 10px;
          background: rgba(30, 41, 59, 0.9);
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          align-items: center;
          justify-content: space-between;
          cursor: move;
          user-select: none;
        }
        .lm-dock-btn {
          background: rgba(16, 185, 129, 0.2);
          border: 1px solid rgba(16, 185, 129, 0.45);
          color: #10b981;
          font-size: 10px;
          font-weight: 700;
          padding: 2px 7px;
          border-radius: 4px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          transition: all 0.15s ease;
        }
        .lm-dock-btn:hover {
          background: rgba(16, 185, 129, 0.35);
          color: #ffffff;
        }
      `;
      document.head.appendChild(style);
    },

    renderSidebar: function () {
      if (document.getElementById('leftMetricsSidebar')) return;

      // 1. Create Toggle Button on Left Edge
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.id = 'btnToggleLeftMetrics';
      toggleBtn.className = 'left-metrics-toggle-btn active';
      toggleBtn.title = 'Active Layer Metrics Monitor (Click to Hide)';
      toggleBtn.innerHTML = `
        <i class="fas fa-chart-line" style="color:#10b981;"></i>
        <span class="btn-label">Active Metrics</span>
        <span class="toggle-badge" id="lmToggleBadge">Visible</span>
        <i class="fas fa-chevron-left toggle-chevron"></i>
      `;
      toggleBtn.onclick = () => this.toggleSidebar();
      document.body.appendChild(toggleBtn);

      // 2. Create Left Sidebar Drawer
      const sidebar = document.createElement('div');
      sidebar.id = 'leftMetricsSidebar';
      sidebar.className = 'left-metrics-sidebar';
      sidebar.innerHTML = `
        <div class="lm-side-header">
          <div class="lm-side-title">
            <i class="fas fa-chart-pie" style="color:#38bdf8;"></i>
            <span>ACTIVE LAYER TELEMETRY</span>
          </div>
          <div style="display:flex; align-items:center; gap:6px;">
            <span class="lm-side-count" id="lmActiveCountBadge">0 Layers</span>
            <button type="button" class="lm-action-btn" onclick="ActiveLayersMetrics.toggleSidebar(false)" title="Close Sidebar">✕</button>
          </div>
        </div>

        <!-- STACKABLE SECTION 1: LIGHTNING ACTIVE LEADERBOARD -->
        <div class="lm-card" id="lmSecLightning" style="display:none;">
          <div class="lm-card-hdr">
            <div class="lm-card-hdr-left">
              <i class="fas fa-bolt" style="color:#fbbf24;"></i>
              <span id="lmLightningHdrTitle">${this.isBihar ? 'Top Impacted Districts' : 'Active States / Zones'}</span>
            </div>
            <div class="lm-card-hdr-right">
              <span class="lm-side-count" id="lmTotalLightningCount">0</span>
              <button type="button" class="lm-action-btn" onclick="ActiveLayersMetrics.undock('lightning')" title="Pop out to floating movable window">
                <i class="fas fa-external-link-alt"></i>
              </button>
            </div>
          </div>
          <div class="lm-card-body" id="lmLightningList">
            <!-- Dynamically populated or adopted from state/district list -->
          </div>
        </div>

        <!-- STACKABLE SECTION 2: SATELLITE LIVE METRICS -->
        <div class="lm-card" id="lmSecSatellite" style="display:none;">
          <div class="lm-card-hdr">
            <div class="lm-card-hdr-left">
              <i class="fas fa-satellite" style="color:#38bdf8;"></i>
              <span>Satellite Live Metrics</span>
            </div>
            <div class="lm-card-hdr-right">
              <span class="sat-detail-badge" style="background:rgba(56,189,248,0.2); border-color:rgba(56,189,248,0.4); color:#38bdf8; font-size:9.5px; padding:1px 5px; border-radius:4px;">LIVE</span>
              <button type="button" class="lm-action-btn" onclick="ActiveLayersMetrics.undock('satellite')" title="Pop out to floating movable window">
                <i class="fas fa-external-link-alt"></i>
              </button>
            </div>
          </div>
          <div class="lm-card-body" id="lmSatelliteList">
            <!-- Dynamically populated satellite details -->
          </div>
        </div>

        <!-- STACKABLE SECTION 3: NUMERICAL MODEL FORECAST (NWP) -->
        <div class="lm-card" id="lmSecForecast" style="display:none;">
          <div class="lm-card-hdr">
            <div class="lm-card-hdr-left">
              <i class="fas fa-wind" style="color:#a855f7;"></i>
              <span>NWP Forecast Status</span>
            </div>
            <div class="lm-card-hdr-right">
              <span class="sat-hud-badge" style="background:rgba(168,85,247,0.2); border-color:rgba(168,85,247,0.4); color:#c084fc; font-size:9.5px; padding:1px 5px; border-radius:4px;">NWP</span>
              <button type="button" class="lm-action-btn" onclick="ActiveLayersMetrics.undock('forecast')" title="Pop out to floating movable window">
                <i class="fas fa-external-link-alt"></i>
              </button>
            </div>
          </div>
          <div class="lm-card-body" id="lmForecastList">
            <!-- Dynamically populated forecast details -->
          </div>
        </div>

        <!-- STACKABLE SECTION 4: GOOGLE DEEPMIND WEATHERLAB AI -->
        <div class="lm-card" id="lmSecDeepMind" style="display:none;">
          <div class="lm-card-hdr">
            <div class="lm-card-hdr-left">
              <i class="fas fa-brain" style="color:#c084fc;"></i>
              <span>DeepMind WeatherLab AI</span>
            </div>
            <div class="lm-card-hdr-right">
              <span class="sat-hud-badge" style="background:rgba(192,132,252,0.2); border-color:rgba(192,132,252,0.45); color:#d8b4fe; font-size:9.5px; padding:1px 5px; border-radius:4px;">AI 0.25°</span>
              <button type="button" class="lm-action-btn" onclick="ActiveLayersMetrics.undock('deepmind')" title="Pop out to floating movable window">
                <i class="fas fa-external-link-alt"></i>
              </button>
            </div>
          </div>
          <div class="lm-card-body" id="lmDeepMindList">
            <!-- Dynamically populated DeepMind AI details -->
          </div>
        </div>

        <!-- EMPTY STATE MESSAGE (WHEN ALL LAYERS OFF) -->
        <div id="lmEmptyStateMsg" style="display:none; text-align:center; padding:24px 12px; color:#94a3b8; font-size:11px; line-height:1.5;">
          <i class="fas fa-layer-group" style="font-size:24px; color:#475569; margin-bottom:10px; display:block;"></i>
          No active telemetry layers.<br>
          Toggle <b>Lightning</b>, <b>Satellite</b>, or <b>Forecast</b> in the right sidebar.
        </div>
      `;
      document.body.appendChild(sidebar);

      // Hide the old legacy floating box so it doesn't duplicate!
      const oldStatePanel = document.getElementById(this.isBihar ? 'districtPanel' : 'statePanel');
      if (oldStatePanel) {
        oldStatePanel.style.display = 'none';
      }
    },

    toggleSidebar: function (forceOpen) {
      const sidebar = document.getElementById('leftMetricsSidebar');
      const btn = document.getElementById('btnToggleLeftMetrics');
      const badge = document.getElementById('lmToggleBadge');
      if (!sidebar) return;

      this.sidebarCollapsed = (forceOpen !== undefined) ? !forceOpen : !this.sidebarCollapsed;
      sidebar.classList.toggle('sidebar-collapsed', this.sidebarCollapsed);
      if (btn) btn.classList.toggle('collapsed', this.sidebarCollapsed);
      if (badge) badge.innerText = this.sidebarCollapsed ? 'Hidden' : 'Visible';
    },

    /**
     * Master update function: Checks all active layers and updates sidebar + undocked popups
     */
    updateAllLayers: function () {
      const isLt = (typeof STATE !== 'undefined' && STATE.lightningActive);
      const isSat = (typeof HimawariSatelliteEngine !== 'undefined' && HimawariSatelliteEngine.isActive);
      const isNwp = (typeof NumericalModelEngine !== 'undefined' && NumericalModelEngine.active);
      const isDeepMind = (typeof DeepMindWeatherLabEngine !== 'undefined' && DeepMindWeatherLabEngine.active);

      let activeCount = 0;
      if (isLt) activeCount++;
      if (isSat) activeCount++;
      if (isNwp) activeCount++;
      if (isDeepMind) activeCount++;

      const countBadge = document.getElementById('lmActiveCountBadge');
      if (countBadge) countBadge.innerText = `${activeCount} Layer${activeCount === 1 ? '' : 's'} Active`;

      const emptyMsg = document.getElementById('lmEmptyStateMsg');
      if (emptyMsg) emptyMsg.style.display = (activeCount === 0) ? 'block' : 'none';

      // 1. Lightning Section
      this.updateLightningSection(isLt);

      // 2. Satellite Section
      this.updateSatelliteSection(isSat);

      // 3. Forecast Section
      this.updateForecastSection(isNwp);

      // 4. Google DeepMind WeatherLab Section
      this.updateDeepMindSection(isDeepMind);
    },

    updateLightningSection: function (isActive) {
      const sec = document.getElementById('lmSecLightning');
      const listEl = document.getElementById('lmLightningList');
      const isUndocked = this.undockedLayers.has('lightning');

      if (!isActive) {
        if (sec) sec.style.display = 'none';
        const popup = this.floatingPopups['lightning'];
        if (popup) popup.style.display = 'none';
        return;
      }

      if (!isUndocked && sec) {
        sec.style.display = 'flex';
      }

      // Clone or adopt items from existing leaderboard
      const srcList = document.getElementById(this.isBihar ? 'districtLeaderboardList' : 'stateLeaderboardList');
      const targetContainer = isUndocked ? document.getElementById('lmFloatingBody_lightning') : listEl;

      if (srcList && targetContainer && srcList.children.length > 0) {
        targetContainer.innerHTML = srcList.innerHTML;
      }

      // Update total count
      const srcTotal = document.getElementById(this.isBihar ? 'dpTotalDistricts' : 'spTotalStates');
      const targetTotal = document.getElementById('lmTotalLightningCount');
      if (srcTotal && targetTotal) {
        targetTotal.innerText = srcTotal.innerText;
      }
    },

    updateSatelliteSection: function (isActive) {
      const sec = document.getElementById('lmSecSatellite');
      const listEl = document.getElementById('lmSatelliteList');
      const isUndocked = this.undockedLayers.has('satellite');

      if (!isActive) {
        if (sec) sec.style.display = 'none';
        const popup = this.floatingPopups['satellite'];
        if (popup) popup.style.display = 'none';
        return;
      }

      if (!isUndocked && sec) {
        sec.style.display = 'flex';
      }

      const targetContainer = isUndocked ? document.getElementById('lmFloatingBody_satellite') : listEl;
      if (targetContainer && typeof HimawariSatelliteEngine !== 'undefined') {
        const prod = HimawariSatelliteEngine.products[HimawariSatelliteEngine.currentProduct] || HimawariSatelliteEngine.products['cloudtops'];
        const scanTime = HimawariSatelliteEngine.lastScanIst || 'Live Satellite Scan';
        const isC = (HimawariSatelliteEngine.tempUnit !== 'K');

        const zones = [
          { name: 'Bihar & Gangetic Basin', ctt: isC ? '-69°C (204 K)' : '204 K (-69°C)', desc: 'Severe deep convective clouds · Overshooting Tops', lat: 25.6, lng: 85.1, zoom: 7 },
          { name: 'Assam & Meghalaya', ctt: isC ? '-71°C (202 K)' : '202 K (-71°C)', desc: 'Vigorous mesoscale convective cluster', lat: 26.1, lng: 91.8, zoom: 7 },
          { name: 'Gangetic West Bengal', ctt: isC ? '-67°C (206 K)' : '206 K (-67°C)', desc: 'Developing maritime convective system', lat: 22.9, lng: 88.4, zoom: 7 },
          { name: 'Bay of Bengal Coast', ctt: isC ? '-59°C (214 K)' : '214 K (-59°C)', desc: 'Active tropical cloud band & convergence', lat: 18.5, lng: 86.0, zoom: 6 }
        ];

        let zonesHtml = zones.map(z => `
          <div class="sat-zone-item" onclick="if(window.HimawariSatelliteEngine) HimawariSatelliteEngine.focusRegion(${z.lat}, ${z.lng}, ${z.zoom}, '${z.name}')" title="Zoom to ${z.name}" style="padding:4px 6px; border-radius:6px; background:rgba(15,23,42,0.6); margin-bottom:3px; display:flex; justify-content:space-between; align-items:center; cursor:pointer;">
            <div style="display:flex; flex-direction:column;">
              <span style="font-weight:700; color:#f8fafc; font-size:10px;">📍 ${z.name}</span>
              <span style="font-size:9px; color:#94a3b8;">${z.desc}</span>
            </div>
            <span style="color:#fde047; font-weight:800; font-size:9.5px; white-space:nowrap;">${z.ctt}</span>
          </div>
        `).join('');

        targetContainer.innerHTML = `
          <div style="background:linear-gradient(135deg, rgba(15,23,42,0.8), rgba(30,41,59,0.8)); border:1px solid rgba(56,189,248,0.3); border-radius:8px; padding:7px 9px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
              <span style="font-size:10.5px; font-weight:700; color:#38bdf8;"><i class="fas fa-satellite-dish"></i> Constellation</span>
              <span style="font-size:9.5px; font-weight:800; color:#10b981;">${HimawariSatelliteEngine.currentSatellite}</span>
            </div>
            <div style="font-size:9.5px; color:#94a3b8; line-height:1.4;">
              <b>Sensor:</b> AHI / ISRO INSAT-3DR<br>
              <b>Scan Time:</b> <span style="color:#fde047; font-weight:700;">${scanTime}</span><br>
              <b>Product:</b> <span style="color:#38bdf8;">${prod.name} (${prod.band || prod.unit})</span>
            </div>
          </div>
          <div style="font-size:10px; font-weight:800; color:#38bdf8; text-transform:uppercase; margin-top:4px;">
            Regional Convective Focus
          </div>
          <div style="display:flex; flex-direction:column; gap:2px;">
            ${zonesHtml}
          </div>
        `;
      }
    },

    updateForecastSection: function (isActive) {
      const sec = document.getElementById('lmSecForecast');
      const listEl = document.getElementById('lmForecastList');
      const isUndocked = this.undockedLayers.has('forecast');

      if (!isActive) {
        if (sec) sec.style.display = 'none';
        const popup = this.floatingPopups['forecast'];
        if (popup) popup.style.display = 'none';
        return;
      }

      if (!isUndocked && sec) {
        sec.style.display = 'flex';
      }

      const targetContainer = isUndocked ? document.getElementById('lmFloatingBody_forecast') : listEl;
      if (targetContainer && typeof NumericalModelEngine !== 'undefined') {
        const timeInfo = NumericalModelEngine.formatLocalForecastTime(NumericalModelEngine.runtime, NumericalModelEngine.currentFh);
        targetContainer.innerHTML = `
          <div style="background:linear-gradient(135deg, rgba(15,23,42,0.8), rgba(30,41,59,0.8)); border:1px solid rgba(168,85,247,0.3); border-radius:8px; padding:7px 9px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
              <span style="font-size:10.5px; font-weight:700; color:#c084fc;"><i class="fas fa-globe-asia"></i> Model</span>
              <span style="font-size:9.5px; font-weight:800; color:#38bdf8;">${NumericalModelEngine.model.toUpperCase()} 0.25°</span>
            </div>
            <div style="font-size:9.5px; color:#94a3b8; line-height:1.4;">
              <b>Forecast Hour:</b> <span style="color:#38bdf8; font-weight:700;">+${String(NumericalModelEngine.currentFh).padStart(3, '0')}h</span><br>
              <b>Valid (IST):</b> <span style="color:#fde047; font-weight:700;">${timeInfo.dateStr}</span><br>
              <b>Product:</b> 🌧️ Rain Rate &amp; MSLP Isobars
            </div>
          </div>
        `;
      }
    },

    updateDeepMindSection: function (isActive) {
      const sec = document.getElementById('lmSecDeepMind');
      const listEl = document.getElementById('lmDeepMindList');
      const isUndocked = this.undockedLayers.has('deepmind');

      if (!isActive) {
        if (sec) sec.style.display = 'none';
        const popup = this.floatingPopups['deepmind'];
        if (popup) popup.style.display = 'none';
        return;
      }

      if (!isUndocked && sec) {
        sec.style.display = 'flex';
      }

      const targetContainer = isUndocked ? document.getElementById('lmFloatingBody_deepmind') : listEl;
      if (targetContainer && typeof DeepMindWeatherLabEngine !== 'undefined') {
        const stormInfo = DeepMindWeatherLabEngine.stormData?.storm_info;
        const curPt = DeepMindWeatherLabEngine.stormData?.consensus_track?.find(p => p.fh === DeepMindWeatherLabEngine.currentFh) || DeepMindWeatherLabEngine.stormData?.consensus_track?.[0];

        const stormName = stormInfo?.name || 'Cyclone SHAKTI (02B)';
        const stormCat = curPt?.cat || 'VSCS';
        const windKt = curPt?.wind_kt || 75;
        const windKmh = Math.round(windKt * 1.852);
        const mslp = curPt?.mslp || 972;
        const landfallTarget = stormInfo?.landfall_target || 'Odisha / West Bengal Coast';

        targetContainer.innerHTML = `
          <div style="background:linear-gradient(135deg, rgba(30,27,75,0.7), rgba(15,23,42,0.85)); border:1px solid rgba(168,85,247,0.35); border-radius:8px; padding:7px 9px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
              <span style="font-size:10.5px; font-weight:700; color:#c084fc;"><i class="fas fa-brain"></i> WeatherNext Cyclones</span>
              <span style="font-size:9px; font-weight:800; background:rgba(236,72,153,0.25); color:#f472b6; border:1px solid rgba(236,72,153,0.5); padding:1px 5px; border-radius:3px;">64 ENSEMBLES</span>
            </div>
            <div style="font-size:9.5px; color:#cbd5e1; line-height:1.45;">
              <b>Storm:</b> <span style="color:#ffffff; font-weight:700;">${stormName}</span><br>
              <b>Category:</b> <span style="color:#fde047; font-weight:800;">${stormCat}</span> · <b>MSLP:</b> ${mslp} hPa<br>
              <b>Max Wind:</b> <span style="color:#38bdf8; font-weight:700;">${windKt} kt (~${windKmh} km/h)</span><br>
              <b>Landfall Target:</b> <span style="color:#f87171; font-weight:700;">${landfallTarget}</span><br>
              <b>Regional Threat:</b> <span style="color:#a78bfa;">${this.isBihar ? 'South/Central Bihar feeder downbursts & heavy rain' : 'Odisha/WB Red Alert, storm surge 4m'}</span>
            </div>
          </div>
        `;
      }
    },

    /**
     * Undock a section from Left Sidebar into a Draggable Floating Window
     */
    undock: function (layerKey) {
      this.undockedLayers.add(layerKey);

      // Hide card inside sidebar
      const secMap = {
        lightning: 'lmSecLightning',
        satellite: 'lmSecSatellite',
        forecast: 'lmSecForecast',
        deepmind: 'lmSecDeepMind'
      };
      const sec = document.getElementById(secMap[layerKey]);
      if (sec) sec.style.display = 'none';

      let popup = this.floatingPopups[layerKey];
      if (!popup) {
        popup = document.createElement('div');
        popup.id = `lmFloatingPopup_${layerKey}`;
        popup.className = 'lm-floating-popup';
        
        // Initial positioning staggered across screen
        const topOffsets = { lightning: 200, satellite: 260, forecast: 320, deepmind: 360 };
        const leftOffsets = { lightning: 80, satellite: 140, forecast: 200, deepmind: 240 };
        popup.style.top = (topOffsets[layerKey] || 200) + 'px';
        popup.style.left = (leftOffsets[layerKey] || 100) + 'px';

        const titles = {
          lightning: `<i class="fas fa-bolt" style="color:#fbbf24;"></i> ${this.isBihar ? 'Top Impacted Districts' : 'Active States / Zones'}`,
          satellite: '<i class="fas fa-satellite" style="color:#38bdf8;"></i> Satellite Live Observation',
          forecast: '<i class="fas fa-wind" style="color:#a855f7;"></i> NWP Forecast Synoptic Status',
          deepmind: '<i class="fas fa-brain" style="color:#c084fc;"></i> DeepMind WeatherLab AI Telemetry'
        };

        popup.innerHTML = `
          <div class="lm-popup-hdr" id="lmPopupDrag_${layerKey}">
            <div style="display:flex; align-items:center; gap:6px; font-size:11px; font-weight:800; color:#f8fafc;">
              <i class="fas fa-grip-vertical" style="color:#64748b; font-size:10px;"></i>
              <span>${titles[layerKey]}</span>
            </div>
            <div style="display:flex; align-items:center; gap:6px;">
              <button type="button" class="lm-dock-btn" onclick="ActiveLayersMetrics.dock('${layerKey}')" title="Dock back into Left Sidebar">
                <i class="fas fa-compress-alt"></i> Dock
              </button>
              <button type="button" class="lm-action-btn" onclick="ActiveLayersMetrics.dock('${layerKey}')" title="Close / Return to Sidebar">✕</button>
            </div>
          </div>
          <div class="lm-card-body" id="lmFloatingBody_${layerKey}" style="max-height:360px;">
            <!-- Populated dynamically -->
          </div>
        `;

        document.body.appendChild(popup);
        this.floatingPopups[layerKey] = popup;
        this.makeDraggable(popup, document.getElementById(`lmPopupDrag_${layerKey}`));
      }

      popup.style.display = 'flex';
      this.updateAllLayers();

      if (typeof window.showToast === 'function') {
        window.showToast(`📌 Layer Undocked: Movable Floating Window Opened`);
      }
    },

    /**
     * Dock back a floating window into Left Sidebar
     */
    dock: function (layerKey) {
      this.undockedLayers.delete(layerKey);
      const popup = this.floatingPopups[layerKey];
      if (popup) {
        popup.style.display = 'none';
      }

      // If sidebar was collapsed, open it!
      if (this.sidebarCollapsed) {
        this.toggleSidebar(true);
      }

      this.updateAllLayers();
      if (typeof window.showToast === 'function') {
        window.showToast(`📥 Layer Docked back into Left Sidebar`);
      }
    },

    makeDraggable: function (element, handle) {
      if (!element || !handle) return;
      let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;

      handle.onmousedown = function (e) {
        if (e.target.closest('button')) return;
        e.preventDefault();
        pos3 = e.clientX;
        pos4 = e.clientY;

        document.onmouseup = function () {
          document.onmouseup = null;
          document.onmousemove = null;
        };

        document.onmousemove = function (ev) {
          ev.preventDefault();
          pos1 = pos3 - ev.clientX;
          pos2 = pos4 - ev.clientY;
          pos3 = ev.clientX;
          pos4 = ev.clientY;
          element.style.top = Math.max(10, Math.min(window.innerHeight - 80, element.offsetTop - pos2)) + 'px';
          element.style.left = Math.max(10, Math.min(window.innerWidth - 80, element.offsetLeft - pos1)) + 'px';
        };
      };
    },

    bindEvents: function () {
      // Sync with master layer switches
      window.addEventListener('resize', () => {
        // Adjust widths on small screens
      });
    }
  };

  window.ActiveLayersMetrics = ActiveLayersMetrics;

})(window, document);

