
    // ── cycleStormTrailMode ──
    function cycleStormTrailMode() {
      const modes = ['none', '15m', '30m', '1h', '2h', '3h', 'swath'];
      const curIdx = modes.indexOf(STATE.stormTrailMode || 'none');
      const next = modes[(curIdx + 1) % modes.length];
      setStormTrailMode(next);
    }

    // ── setStormTrailMode ──
    function setStormTrailMode(mode) {
      STATE.stormTrailMode = mode;
      const isActive = mode !== 'none';

      // Update Checkbox
      const chk = document.getElementById('chkPbStormTrail');
      if (chk) chk.checked = isActive;

      // Update Select Dropdown if not 'none'
      const sel = document.getElementById('selPbTrailTiming');
      if (sel && mode !== 'none') {
        sel.value = mode;
      }

      // Update Status text
      const stat = document.getElementById('lblPbStormTrailStatus');
      if (stat) {
        stat.textContent = isActive ? (mode === 'swath' ? 'Swath' : mode) : 'OFF';
        stat.style.color = isActive ? '#f59e0b' : '#94a3b8';
      }

      const labels = {
        '15m': 'Trail: 15m',
        '30m': 'Trail: 30m',
        '1h': 'Trail: 1h',
        '2h': 'Trail: 2h',
        '3h': 'Trail: 3h',
        'swath': 'Trail: Full Swath',
        'none': 'Trail: OFF'
      };
      const trailText = labels[mode] || 'Trail: OFF';

      ['btnStormTrail', 'btnPbStormTrail', 'btnHudStormTrail'].forEach(id => {
        const btn = document.getElementById(id);
        if (btn) btn.classList.toggle('active', isActive);
      });
      ['lblStormTrailText', 'lblPbStormTrailText', 'lblHudStormTrailText'].forEach(id => {
        const lbl = document.getElementById(id);
        if (lbl) lbl.textContent = trailText;
      });

      if (mode === 'none' && layers.stormTrail) {
        layers.stormTrail.clearLayers();
      } else {
        renderLightningMarkers();
      }
    }

    // ── updateStormTracksTelemetryHud ──
    function updateStormTracksTelemetryHud(telem) {
      if (!telem) return;
      const setTxt = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
      };
      setTxt('stHudCgTotal', Number(telem.cgTotal || 0).toLocaleString());
      setTxt('stHudIcTotal', Number(telem.icTotal || 0).toLocaleString());
      setTxt('stHudCgActive', Number(telem.cgActive || 0).toLocaleString());
      setTxt('stHudIcActive', Number(telem.icActive || 0).toLocaleString());
      setTxt('stHudCells', `${telem.activeCells || 0} / ${telem.totalCells || 0}`);
    }

    // ── buildStrikePopupContent ──
    function buildStrikePopupContent(s, lat, lng) {
      if (!s) return '';
      const tier = getStrokeTier(s);
      const relTime = getRelativeTime(s.stroke_time || s.timestamp);
      const tierLabel = tier === 'red' ? '< 30 MIN (HIGH ALERT)'
                      : (tier === 'yellow' ? '30–60 MIN (MODERATE)'
                      : (tier === 'green' ? '60–90 MIN (CLEARING)' : '> 90 MIN (PAST)'));

      const kaInfo = (typeof resolveStrokeKa === 'function') ? resolveStrokeKa(s) : { ka: Math.abs(Number(s.intensity_ka) || 25), isEstimated: false };
      const ka = kaInfo.ka;
      const isPositive = ((s.polarity || 'negative').toLowerCase() === 'positive');
      const strokeType = (s.stroke_type || 'CG').toUpperCase();
      const isIC = (strokeType === 'IC');
      const isSuperbolt = (ka >= 50);

      const isIldn = (s.source === 'ILDN' || (s.id && String(s.id).toUpperCase().includes('ILDN')));
      const sourceBadgeHtml = isIldn
        ? `<span style="font-weight:700; color:#f59e0b;"><i class="fas fa-diamond" style="font-size:10px;"></i> ILDN Network</span>`
        : `<span style="font-weight:700; color:#38bdf8;"><i class="fas fa-circle" style="font-size:10px;"></i> IITM (IMD NOVA)</span>`;

      const heightM = (s.height_m !== undefined && s.height_m !== null) ? Number(s.height_m) : null;
      const heightKm = (s.height_km !== undefined && s.height_km !== null) ? Number(s.height_km) : (heightM !== null ? Number((heightM / 1000).toFixed(2)) : null);

      let altitudeDisplayHtml = '';
      if (heightKm !== null && heightKm > 0) {
        altitudeDisplayHtml = `<span style="font-weight:700; color:#38bdf8;">☁️ ${heightKm.toFixed(1)} km <span style="font-size:10px; color:#94a3b8;">(${Math.round(heightM).toLocaleString()} m AGL)</span></span>`;
      } else if (isIC) {
        altitudeDisplayHtml = `<span style="font-weight:600; color:#c084fc;">☁️ Upper Atmosphere / Cloud Layer</span>`;
      } else {
        altitudeDisplayHtml = `<span style="font-weight:600; color:#f59e0b;">⚡ Ground Surface Strike (0 m)</span>`;
      }

      const sensorRow = (s.num_sensors !== undefined && s.num_sensors !== null && Number(s.num_sensors) > 0) ? `
        <div class="pop-row">
          <span>Sensors Detected:</span>
          <span style="font-weight:700; color:#10b981;"><i class="fas fa-tower-broadcast" style="font-size:10px; margin-right:3px;"></i>${s.num_sensors} Stations (Multilateration)</span>
        </div>
      ` : '';

      let energyCategory = 'Standard Convective Strike';
      let energyBadgeColor = '#38bdf8';
      if (ka >= 100) {
        energyCategory = 'Mega-Superbolt (>100 kA)';
        energyBadgeColor = '#d946ef';
      } else if (ka >= 50) {
        energyCategory = 'Superbolt Discharge (50–100 kA)';
        energyBadgeColor = '#ef4444';
      } else if (ka >= 30) {
        energyCategory = 'Severe Discharge (30–50 kA)';
        energyBadgeColor = '#f97316';
      } else if (ka >= 15) {
        energyCategory = 'Moderate Discharge (15–30 kA)';
        energyBadgeColor = '#facc15';
      } else {
        energyCategory = 'Minor / Low Discharge (<15 kA)';
        energyBadgeColor = '#38bdf8';
      }

      return `
        <div class="pop-hdr">
          <span><i class="fas fa-bolt"></i> Lightning Strike</span>
          <span class="pop-badge ${tier}">${tierLabel}</span>
        </div>
        <div class="pop-row"><span>Network:</span>${sourceBadgeHtml}</div>
        <div class="pop-row"><span>Marker Shape:</span><span style="font-weight:700; color:${isIldn?'#f59e0b':'#38bdf8'};">${isIldn ? '◆ Diamond / Square (ILDN)' : '● Glowing Circle (IITM)'}</span></div>
        <div class="pop-row"><span>Classification:</span><span style="font-weight:700; color:${isIC ? '#c084fc' : '#38bdf8'};">${isIC ? '☁️ Intra-Cloud (IC)' : '⚡ Cloud-to-Ground (CG)'}</span></div>
        <div class="pop-row"><span>Discharge Altitude:</span>${altitudeDisplayHtml}</div>
        <div class="pop-row"><span>Peak Current:</span><span style="font-weight:700; color:#facc15;">${ka.toFixed(1)} kA ${kaInfo.isEstimated ? '<span style="font-size:9.5px; opacity:0.8; font-weight:600; color:#cbd5e1; margin-left:3px;" title="Deterministic Atmospheric Estimate (ILDN feed does not provide amplitude)">(Modeled)</span>' : '<span style="font-size:9.5px; opacity:0.8; font-weight:600; color:#34d399; margin-left:3px;">(Sensor)</span>'} ${isSuperbolt ? '<span style="font-size:9px; background:#ef4444; color:#fff; padding:1px 4px; border-radius:3px; margin-left:4px;">SUPERBOLT</span>' : ''}</span></div>
        <div class="pop-row"><span>Energy Class:</span><span style="font-size:10.5px; font-weight:700; color:${energyBadgeColor};">${energyCategory}</span></div>
        <div class="pop-row"><span>Polarity:</span><span style="font-weight:700; color:${isPositive ? '#ef4444' : '#38bdf8'};">${isPositive ? '(+) Positive (High Risk)' : '(-) Negative'}</span></div>
        ${sensorRow}
        <div class="pop-row"><span>State / Region:</span><span>${s.state || 'India'}</span></div>
        <div class="pop-row"><span>District:</span><span>${s.district || 'India Region'}</span></div>
        ${s.block ? `<div class="pop-row"><span>Block:</span><span>${s.block}</span></div>` : ''}
        <div class="pop-row"><span>Time (IST):</span><span>${s.stroke_time || s.timestamp || 'N/A'}</span></div>
        <div class="pop-row"><span>Age:</span><span style="color:#fbbf24;">${relTime}</span></div>
        <div class="pop-row"><span>Coordinates:</span><span>${Number(lat).toFixed(4)}°N, ${Number(lng).toFixed(4)}°E</span></div>
      `;
    }

    // ── renderLightningMarkers ──
    function renderLightningMarkers() {
      layers.markers.clearLayers();
      layers.cluster.clearLayers();
      if (layers.heat) { map.removeLayer(layers.heat); layers.heat = null; }
      if (layers.stormTrail) layers.stormTrail.clearLayers();
      if (layers.stormTracks) layers.stormTracks.clearLayers();
      if (typeof LightningAnalysisEngine !== 'undefined' && LightningAnalysisEngine.clearAllLayers) {
        LightningAnalysisEngine.clearAllLayers(map);
      }

      if (!STATE.lightningActive) {
        const liveCounter = document.getElementById('liveStrikeCount');
        if (liveCounter) {
          liveCounter.textContent = (window.HimawariSatelliteEngine && window.HimawariSatelliteEngine.isActive) ? '🛰️ SATELLITE' : 'OFF';
        }
        return;
      }

      // Update Live Counter
      document.getElementById('liveStrikeCount').textContent = STATE.filteredStrokes.length;

      // ── Storm-Cell Identification, Tracking & Swath Trail Engine (SCIT Model) ──
      // High-performance optimization: Run DBSCAN analysis ONLY when Tracks or Trails are actually turned ON
      const needsStormAnalysis = window.StormCellTracker && (STATE.showStormTracks || (STATE.stormTrailMode && STATE.stormTrailMode !== 'none'));
      if (needsStormAnalysis) {
        let trailWin = 0;
        if (STATE.stormTrailMode === 'none') {
          trailWin = 0;
        } else if (STATE.stormTrailMode === '15m') {
          trailWin = 15;
        } else if (STATE.stormTrailMode === '30m') {
          trailWin = 30;
        } else if (STATE.stormTrailMode === '1h') {
          trailWin = 60;
        } else if (STATE.stormTrailMode === '2h') {
          trailWin = 120;
        } else if (STATE.stormTrailMode === '3h') {
          trailWin = 180;
        } else if (STATE.stormTrailMode === 'swath') {
          trailWin = -1;
        } else {
          trailWin = 60;
        }
        const activeWin = STATE.activeWindowMin || 20;
        const refTime = (window.StrikePlayback && window.StrikePlayback.isPlaying && window.StrikePlayback.currentVirtualTime)
          ? window.StrikePlayback.currentVirtualTime
          : Date.now();

        // Run asynchronously so UI pan/zoom thread stays 100% fluid
        setTimeout(() => {
          if (!window.StormCellTracker) return;
          const analysis = window.StormCellTracker.analyze(STATE.filteredStrokes, refTime, {
            activeWindowMin: activeWin,
            trailWindowMin: trailWin
          });

          window.StormCellTracker.renderToLeaflet(map, {
            trailGroup: layers.stormTrail,
            tracksGroup: layers.stormTracks
          }, analysis, {
            showTracks: STATE.showStormTracks,
            trailMode: STATE.stormTrailMode,
            activeCutoffMs: refTime - (activeWin * 60 * 1000)
          });

          updateStormTracksTelemetryHud(analysis.telemetry);
        }, 15);
      }

      // DSS Storm Cloud Heatmap Layer
      if (STATE.useHeatmap) {
        const { heatPoints, counts } = calculateStrikeDensities(STATE.filteredStrokes);
        layers.heat = L.heatLayer(heatPoints, {
          pane: 'heatPane',
          minOpacity: 0.45,
          max: 0.85,
          radius: getHeatmapRadius(),
          blur: 16,
          maxZoom: 12,
          gradient: getHeatmapGradient()
        }).addTo(map);
        updateDssCloudLegend(counts);
      } else {
        updateDssCloudLegend(null);
      }

      if (!STATE.showMarkers || (!STATE.showDots && !STATE.showIcons && !STATE.showKa)) {
        map.removeLayer(layers.markers);
        map.removeLayer(layers.cluster);
        return;
      }

      // Auto-enable clustering when in kA mode so nearby strokes club cleanly and display highest kA
      if (STATE.showKa || STATE.markerColorMode === 'intensity' || STATE.markerStyle === 'ka') {
        STATE.useCluster = true;
      }

      // Viewport clipping: compute padded map bounds to skip offscreen DOM markers
      let minLat = -90, maxLat = 90, minLng = -180, maxLng = 180;
      if (map && map.getBounds) {
        try {
          const b = map.getBounds();
          const pad = 0.25; // 25% viewport margin prevents pop-in
          const latSpan = b.getNorth() - b.getSouth();
          const lngSpan = b.getEast() - b.getWest();
          minLat = b.getSouth() - (latSpan * pad);
          maxLat = b.getNorth() + (latSpan * pad);
          minLng = b.getWest() - (lngSpan * pad);
          maxLng = b.getEast() + (lngSpan * pad);
        } catch(e) {}
      }

      // Performance Optimization: Throttle CSS animated ripples to top 12 freshest strikes
      let freshRippleCount = 0;
      const markerBatch = [];
      const canvasRenderer = L.canvas();

      STATE.filteredStrokes.forEach(s => {
        const lat = Number(s.latitude || s.lat);
        const lng = Number(s.longitude || s.lng);
        if (isNaN(lat) || isNaN(lng)) return;
        if (lat < minLat || lat > maxLat || lng < minLng || lng > maxLng) return;

        const tier = getStrokeTier(s);
        const isFresh = (tier === 'red');
        const allowBlink = STATE.allowBlink && STATE.pulseAnimation && (isFresh && freshRippleCount < 12);
        if (isFresh && allowBlink) freshRippleCount++;

        // Physical attributes extraction
        const strokeType = (s.stroke_type || 'CG').toUpperCase();
        const polarity = (s.polarity || 'negative').toLowerCase();
        const ka = (typeof resolveStrokeKa === 'function') ? resolveStrokeKa(s).ka : Math.abs(Number(s.intensity_ka) || 25);
        const isPositive = (polarity === 'positive');
        const isIC = (strokeType === 'IC');
        const isSuperbolt = (ka >= 50);

        // Height & Classification attributes
        const altKm = Number(s.height_km !== undefined ? s.height_km : (s.height_m ? s.height_m / 1000 : (s.height ? s.height / 1000 : 0))) || 0;
        const heightColor = getHeightGuideColor(altKm);
        const classColor = isIC ? '#f59e0b' : '#ef4444';

        // Dynamic Gradient Spectrum, Polarity, Height & Classification calculations
        const kaColor = getIntensityGradientColor(ka);
        const polColor = isPositive ? '#ef4444' : '#38bdf8';

        let dynamicCoreStyle = '';
        let dynamicRippleStyle = '';
        if (STATE.markerColorMode === 'intensity') {
          dynamicCoreStyle = `background:${kaColor} !important; border-color:#ffffff !important; box-shadow:0 0 10px ${kaColor} !important;`;
          dynamicRippleStyle = `border-color:${kaColor} !important; background:${kaColor}33 !important;`;
        } else if (STATE.markerColorMode === 'polarity') {
          dynamicCoreStyle = `background:${polColor} !important; border-color:#ffffff !important; box-shadow:0 0 8px ${polColor} !important;`;
          dynamicRippleStyle = `border-color:${polColor} !important; background:${polColor}33 !important;`;
        } else if (STATE.markerColorMode === 'height') {
          dynamicCoreStyle = `background:${heightColor} !important; border-color:#ffffff !important; box-shadow:0 0 10px ${heightColor} !important;`;
          dynamicRippleStyle = `border-color:${heightColor} !important; background:${heightColor}33 !important;`;
        } else if (STATE.markerColorMode === 'classification') {
          dynamicCoreStyle = `background:${classColor} !important; border-color:#ffffff !important; box-shadow:0 0 10px ${classColor} !important;`;
          dynamicRippleStyle = `border-color:${classColor} !important; background:${classColor}33 !important;`;
        }

        // Physical styling classes: ▲ IC Amber Triangle, ● CG Ground Circle
        const physShapeClass = isIC ? 'phys-ic-triangle' : 'phys-cg-ground';
        const polClass = isPositive ? 'pol-positive' : 'pol-negative';
        const superboltClass = isSuperbolt ? ' superbolt-active' : '';

        // Shape distinction: IITM = Circle (●), ILDN = Diamond (◆)
        const isIldn = (s.source === 'ILDN' || (s.id && String(s.id).toUpperCase().includes('ILDN')));
        const shapeClass = isIldn ? 'shape-diamond' : 'shape-circle';
        const sourceLabel = isIldn ? 'ILDN (Tripura)' : 'IITM (IMD NOVA)';

        const dSize = STATE.dotSize || 5;
        const dHalf = Math.round(dSize / 2);
        const isLead = (s._isStormLead === true);
        const leadClass = isLead ? ' lightning-storm-lead' : '';

        let marker;

        // Resolve active badge background based on active color mode
        let activeBadgeColor = kaColor;
        if (STATE.markerColorMode === 'height') activeBadgeColor = heightColor;
        else if (STATE.markerColorMode === 'classification') activeBadgeColor = classColor;
        else if (STATE.markerColorMode === 'polarity') activeBadgeColor = polColor;
        else if (STATE.markerColorMode === 'recency') {
          if (tier === 'yellow') activeBadgeColor = '#f59e0b';
          else if (tier === 'green') activeBadgeColor = '#10b981';
          else if (tier === 'archived' || tier === 'blue') activeBadgeColor = '#64748b';
          else activeBadgeColor = '#ef4444';
        }

        const valPillHtml = STATE.showMarkerValues
          ? `<span class="marker-val-pill" style="background:${activeBadgeColor} !important;">${isPositive ? '+' : ''}${Math.round(ka)}kA</span>` : '';

        if (STATE.showKa) {
          // Peak Current (kA) Badge Mode: Shows peak current value directly on strokes!
          const rippleHtml = (isFresh && allowBlink)
            ? `<div class="lightning-ka-ripple ${shapeClass} ${tier}" style="${dynamicRippleStyle}"></div>` : '';
          const kaValFormatted = ka >= 100 ? Math.round(ka) : (ka % 1 === 0 ? ka.toFixed(0) : ka.toFixed(1));
          const kaPrefix = isPositive ? '+' : '';
          const kaHtml = `
            <div class="lightning-ka-wrap ${allowBlink ? '' : 'no-blink'}${leadClass}${superboltClass}" title="${isPositive ? '+' : '-'}${ka.toFixed(1)} kA (${strokeType} ${sourceLabel})">
              ${rippleHtml}
              <div class="lightning-ka-badge ${shapeClass} ${tier} ${physShapeClass} ${polClass}" style="background:${activeBadgeColor} !important; border-color:#ffffff !important; box-shadow:0 0 10px ${activeBadgeColor} !important;">
                ${isSuperbolt ? '<span class="ka-superbolt-icon">⚡</span>' : ''}<span class="ka-val">${kaPrefix}${kaValFormatted}</span><span class="ka-unit">kA</span>
              </div>
              <div class="lightning-ka-pin" style="background:${activeBadgeColor};"></div>
            </div>
          `;
          const markerIcon = L.divIcon({
            className: 'custom-lightning-marker custom-ka-marker',
            html: kaHtml,
            iconSize: [48, 24],
            iconAnchor: [24, 23],
            popupAnchor: [0, -22]
          });
          marker = L.marker([lat, lng], { icon: markerIcon });
        } else if (STATE.showDots && STATE.showIcons) {
          // Both active: Compact lightning pin with glowing dot center
          const rippleHtml = (isFresh && allowBlink)
            ? `<div class="lightning-ripple ${shapeClass} ${tier}" style="${dynamicRippleStyle}"></div>` : '';
          const hybridHtml = `
            <div class="lightning-pin-wrap ${allowBlink ? '' : 'no-blink'}${leadClass}${superboltClass}">
              ${valPillHtml}
              ${rippleHtml}
              <div class="lightning-pin-core ${shapeClass} ${tier} ${physShapeClass} ${polClass}" style="${dynamicCoreStyle}">
                <i class="fas fa-bolt" style="font-size:8px;"></i>
              </div>
            </div>
          `;
          const markerIcon = L.divIcon({
            className: 'custom-lightning-marker',
            html: hybridHtml,
            iconSize: [22, 22],
            iconAnchor: [11, 11],
            popupAnchor: [0, -11]
          });
          marker = L.marker([lat, lng], { icon: markerIcon });
        } else if (STATE.showIcons) {
          // Icons (Pins with Lightning Bolt)
          const rippleHtml = (isFresh && allowBlink)
            ? `<div class="lightning-ripple ${shapeClass} ${tier}" style="${dynamicRippleStyle}"></div>` : '';
          const iconHtml = `
            <div class="lightning-pin-wrap ${allowBlink ? '' : 'no-blink'}${leadClass}${superboltClass}">
              ${valPillHtml}
              ${rippleHtml}
              <div class="lightning-pin-core ${shapeClass} ${tier} ${physShapeClass} ${polClass}" style="${dynamicCoreStyle}">
                <i class="fas fa-bolt"></i>
              </div>
            </div>
          `;
          const markerIcon = L.divIcon({
            className: 'custom-lightning-marker',
            html: iconHtml,
            iconSize: [22, 22],
            iconAnchor: [11, 11],
            popupAnchor: [0, -11]
          });
          marker = L.marker([lat, lng], { icon: markerIcon });
        } else {
          // Tiny Dots Mode:
          // If this strike is in the freshest active ripple window (capped to 12), use animated HTML marker
          if (isFresh && allowBlink) {
            const rippleHtml = `<div class="lightning-dot-ripple ${shapeClass} ${tier}" style="width:${dSize+10}px;height:${dSize+10}px;${dynamicRippleStyle}"></div>`;
            const dotHtml = `
              <div class="lightning-dot-wrap ${leadClass}${superboltClass}" style="width:${dSize+6}px;height:${dSize+6}px;position:relative;">
                ${valPillHtml}
                ${rippleHtml}
                <div class="lightning-dot-core ${shapeClass} ${tier} ${physShapeClass} ${polClass}" style="width:${dSize}px;height:${dSize}px;${dynamicCoreStyle}"></div>
              </div>
            `;
            const markerIcon = L.divIcon({
              className: 'custom-lightning-marker',
              html: dotHtml,
              iconSize: [dSize + 6, dSize + 6],
              iconAnchor: [dHalf + 3, dHalf + 3],
              popupAnchor: [0, -(dHalf + 3)]
            });
            marker = L.marker([lat, lng], { icon: markerIcon });
          } else if (STATE.showMarkerValues) {
            // When user requested values on markers:
            const dotHtml = `
              <div class="lightning-dot-wrap ${leadClass}${superboltClass}" style="width:${dSize+6}px;height:${dSize+6}px;position:relative;">
                ${valPillHtml}
                <div class="lightning-dot-core ${shapeClass} ${tier} ${physShapeClass} ${polClass}" style="width:${dSize}px;height:${dSize}px;${dynamicCoreStyle}"></div>
              </div>
            `;
            const markerIcon = L.divIcon({
              className: 'custom-lightning-marker',
              html: dotHtml,
              iconSize: [dSize + 6, dSize + 6],
              iconAnchor: [dHalf + 3, dHalf + 3],
              popupAnchor: [0, -(dHalf + 3)]
            });
            marker = L.marker([lat, lng], { icon: markerIcon });
          } else {
            // Ultra High-Performance Hardware-Accelerated Canvas Dot Marker:
            // Renders 10,000 strikes in <16ms via GPU Canvas (Zero DOM overhead)
            let dotColor = activeBadgeColor;

            marker = L.circleMarker([lat, lng], {
              radius: Math.max(3, Math.round(dSize / 2)),
              fillColor: dotColor,
              fillOpacity: 0.88,
              color: isSuperbolt ? '#ffffff' : (isPositive ? '#fee2e2' : '#ffffff'),
              weight: isSuperbolt ? 1.5 : 0.75,
              renderer: canvasRenderer
            });
          }
        }

        marker._ka = ka;
        marker._stroke = s;
        marker._polarity = polarity;
        marker.on('click', function() {
          if (!this.getPopup()) {
            this.bindPopup(buildStrikePopupContent(this._stroke, lat, lng)).openPopup();
          }
        });

        markerBatch.push(marker);
      });

      // ── Bulk 50x Faster MarkerCluster / Group Insertion ──
      if (STATE.useCluster) {
        if (map.hasLayer(layers.markers)) map.removeLayer(layers.markers);
        layers.cluster.addLayers(markerBatch);
        if (!map.hasLayer(layers.cluster)) map.addLayer(layers.cluster);
      } else {
        if (map.hasLayer(layers.cluster)) map.removeLayer(layers.cluster);
        if (layers.markers.addLayers) {
          layers.markers.addLayers(markerBatch);
        } else {
          for (let i = 0; i < markerBatch.length; i++) {
            layers.markers.addLayer(markerBatch[i]);
          }
        }
        if (!map.hasLayer(layers.markers)) map.addLayer(layers.markers);
      }
    }

    // ── updateStatistics ──
    function updateStatistics() {
      let r = 0, y = 0, g = 0, a = 0;
      let kaUnder5 = 0, ka5to10 = 0, ka10to15 = 0, ka15to30 = 0, ka30to50 = 0, ka50to75 = 0, ka75to100 = 0, kaOver100 = 0;
      let minKa = Infinity, maxKa = -Infinity;
      let h12 = 0, h10 = 0, h8 = 0, h6 = 0, h4 = 0, h2 = 0, h0 = 0;
      let cntIc = 0, cntCg = 0, cntIldn = 0;
      const stateMap = {};

      STATE.filteredStrokes.forEach(s => {
        const tier = getStrokeTier(s);
        if (tier === 'red') r++;
        else if (tier === 'yellow') y++;
        else if (tier === 'green') g++;
        else a++;

        const ka = Math.abs(Number(s.intensity_ka) || 0);
        if (ka > 0) {
          if (ka < minKa) minKa = ka;
          if (ka > maxKa) maxKa = ka;
        }

        if (ka < 5) kaUnder5++;
        else if (ka < 10) ka5to10++;
        else if (ka < 15) ka10to15++;
        else if (ka < 30) ka15to30++;
        else if (ka < 50) ka30to50++;
        else if (ka < 75) ka50to75++;
        else if (ka < 100) ka75to100++;
        else kaOver100++;

        // Height & Discharge classification counts
        const strokeType = (s.stroke_type || 'CG').toUpperCase();
        if (strokeType === 'IC') cntIc++; else cntCg++;

        const isIldn = (s.source === 'ILDN' || (s.id && String(s.id).toUpperCase().includes('ILDN')));
        if (isIldn) cntIldn++;

        const h = Number(s.height_km !== undefined ? s.height_km : (s.height_m ? s.height_m / 1000 : (s.height ? s.height / 1000 : 0))) || 0;
        if (h >= 12) h12++;
        else if (h >= 10) h10++;
        else if (h >= 8) h8++;
        else if (h >= 6) h6++;
        else if (h >= 4) h4++;
        else if (h >= 2) h2++;
        else h0++;

        let st = s._resolvedState || s.state || 'Other';
        if (!st || st === 'India' || st === 'India Region' || st === 'Other' || st === 'Maritime / Border') {
          const rSt = resolveMaritimeOrState(Number(s.latitude || s.lat), Number(s.longitude || s.lng));
          if (rSt && rSt !== 'India') {
            st = rSt;
            s._resolvedState = st;
          }
        }
        stateMap[st] = (stateMap[st] || 0) + 1;
      });

      document.getElementById('countTierRed').textContent = '(' + r + ')';
      document.getElementById('countTierYellow').textContent = '(' + y + ')';
      document.getElementById('countTierGreen').textContent = '(' + g + ')';
      document.getElementById('countTierArchived').textContent = '(' + a + ')';

      // Height Guide Legend Counts
      const elH12 = document.getElementById('cntHeight12'); if (elH12) elH12.textContent = `(${h12})`;
      const elH10 = document.getElementById('cntHeight10'); if (elH10) elH10.textContent = `(${h10})`;
      const elH8  = document.getElementById('cntHeight8');  if (elH8)  elH8.textContent = `(${h8})`;
      const elH6  = document.getElementById('cntHeight6');  if (elH6)  elH6.textContent = `(${h6})`;
      const elH4  = document.getElementById('cntHeight4');  if (elH4)  elH4.textContent = `(${h4})`;
      const elH2  = document.getElementById('cntHeight2');  if (elH2)  elH2.textContent = `(${h2})`;
      const elH0  = document.getElementById('cntHeight0');  if (elH0)  elH0.textContent = `(${h0})`;

      // Classification Legend Counts
      const elIc = document.getElementById('cntClassIc'); if (elIc) elIc.textContent = `(${cntIc})`;
      const elCg = document.getElementById('cntClassCg'); if (elCg) elCg.textContent = `(${cntCg})`;

      // Height Filter Panel Slots Counts
      const setElTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
      setElTxt('cnt_h_under_2', h0);
      setElTxt('cnt_h_c_2_4', h2);
      setElTxt('cnt_h_c_4_6', h4);
      setElTxt('cnt_h_c_6_8', h6);
      setElTxt('cnt_h_c_8_10', h8);
      setElTxt('cnt_h_c_10_12', h10);
      setElTxt('cnt_h_over_12', h12);

      // Discharge Filter Panel Slots Counts
      setElTxt('cnt_dis_cg', cntCg);
      setElTxt('cnt_dis_ic', cntIc);
      setElTxt('cnt_dis_ildn', cntIldn);

      // Peak Current Gradient Counts in Floating Legend & Filter Panel
      if (typeof updateKaSlotAndLegendCounts === 'function') {
        updateKaSlotAndLegendCounts(STATE.rawStrokes, STATE.filteredStrokes);
      }

      // When Lightning is OFF: Check if Satellite Detailing should be rendered
      if (!STATE.lightningActive) {
        const lb = document.getElementById('stateLeaderboardList');
        const spHdrTitle = document.getElementById('spHdrTitle');
        const spTotal = document.getElementById('spTotalStates');
        const liveCounter = document.getElementById('liveStrikeCount');
        const pillStrikes = document.getElementById('activeStatePillStrikes');

        if (window.HimawariSatelliteEngine && window.HimawariSatelliteEngine.isActive) {
          if (liveCounter) liveCounter.textContent = '🛰️ SATELLITE';
          if (pillStrikes) pillStrikes.textContent = '🛰️ Himawari-9';
          window.HimawariSatelliteEngine.renderSatelliteDetailing(lb, spHdrTitle, spTotal);
        } else {
          if (liveCounter) liveCounter.textContent = 'OFF';
          if (pillStrikes) pillStrikes.textContent = 'OFF ⚡';
          if (spHdrTitle) spHdrTitle.innerHTML = '<i class="fas fa-bolt" style="color:#ef4444;"></i> Lightning Paused';
          if (spTotal) spTotal.textContent = 'OFF';
          if (lb) {
            lb.innerHTML = '<div style="text-align:center; padding:18px 12px; color:#94a3b8; font-size:11px; line-height:1.4;"><i class="fas fa-power-off" style="color:#ef4444; font-size:18px; margin-bottom:8px; display:block;"></i>Lightning Layer is turned <b>OFF</b>.<br>Enable <b>🛰️ Satellite</b> to inspect Subcontinent Cloud Intelligence.</div>';
          }
        }
        return;
      }

      // Update top live strike counters
      const liveCounter = document.getElementById('liveStrikeCount');
      if (liveCounter) {
        liveCounter.textContent = STATE.filteredStrokes ? STATE.filteredStrokes.length : 0;
      }
      const pillStrikes = document.getElementById('activeStatePillStrikes');
      if (pillStrikes) {
        pillStrikes.textContent = (STATE.filteredStrokes ? STATE.filteredStrokes.length : 0) + ' ⚡';
      }

      // Leaderboard: Dynamic States or District Breakdown of Selected State
      const lb = document.getElementById('stateLeaderboardList');
      if (lb) {
        lb.innerHTML = '';
        if (!STATE.selectedState) {
          // All India Mode: States Leaderboard
          const spHdrTitle = document.getElementById('spHdrTitle');
          if (spHdrTitle) spHdrTitle.innerHTML = '<i class="fas fa-flag"></i> Active States / Zones';

          const sortedStates = Object.entries(stateMap).sort((a,b) => b[1] - a[1]);
          const spTotal = document.getElementById('spTotalStates');
          if (spTotal) spTotal.textContent = sortedStates.length + ' States/UTs';

          if (sortedStates.length === 0) {
            lb.innerHTML = '<div style="text-align:center; padding:10px; color:#64748b;">No active strikes</div>';
          } else {
            sortedStates.slice(0, 10).forEach(([sName, count], idx) => {
              const item = document.createElement('div');
              item.className = 'sp-item';
              item.innerHTML = `
                <span><b>#${idx + 1}</b> ${sName}</span>
                <span class="sp-count">${count} ⚡</span>
              `;
              item.onclick = () => selectState(sName);
              lb.appendChild(item);
            });
          }
        } else {
          // State Selected Mode: Show Districts Leaderboard of this state!
          const spHdrTitle = document.getElementById('spHdrTitle');
          if (spHdrTitle) {
            spHdrTitle.innerHTML = `<i class="fas fa-sitemap" style="color:#f59e0b;"></i> ${STATE.selectedState} Districts`;
          }

          const distMap = {};
          STATE.filteredStrokes.forEach(s => {
            const d = (s.district && s.district !== 'Other' && s.district !== 'India Region') ? s.district : 'Unassigned';
            distMap[d] = (distMap[d] || 0) + 1;
          });

          const sortedDists = Object.entries(distMap).sort((a,b) => b[1] - a[1]);
          const spTotal = document.getElementById('spTotalStates');
          if (spTotal) {
            spTotal.innerHTML = `
              <span>${sortedDists.length} Dist</span>
              <button onclick="selectState(null)" style="margin-left:6px; font-size:9.5px; background:rgba(239,68,68,0.25); border:1px solid #ef4444; border-radius:4px; color:#fca5a5; cursor:pointer; padding:1px 5px;" title="Reset to All States">✕ All</button>
            `;
          }

          if (sortedDists.length === 0) {
            lb.innerHTML = '<div style="text-align:center; padding:10px; color:#64748b;">No active strikes in this state</div>';
          } else {
            sortedDists.slice(0, 12).forEach(([dName, count], idx) => {
              const item = document.createElement('div');
              item.className = 'sp-item';
              item.innerHTML = `
                <span><b>#${idx + 1}</b> ${dName}</span>
                <span class="sp-count" style="color:#f59e0b;">${count} ⚡</span>
              `;
              item.onclick = () => {
                const distStrikes = STATE.filteredStrokes.filter(s => (s.district || '').toUpperCase() === dName.toUpperCase());
                if (distStrikes.length > 0) {
                  const group = L.featureGroup(distStrikes.map(s => L.marker([Number(s.latitude || s.lat), Number(s.longitude || s.lng)])));
                  map.fitBounds(group.getBounds(), { padding: [50, 50], maxZoom: 11 });
                }
                showToast('Focusing District: ' + dName);
              };
              lb.appendChild(item);
            });
          }

          // Deep Analysis quick action inside floating panel
          const deepBtn = document.createElement('button');
          deepBtn.type = 'button';
          deepBtn.style.cssText = 'width:100%; margin-top:6px; padding:5px 8px; font-size:11px; font-weight:700; background:linear-gradient(135deg, rgba(245,158,11,0.3), rgba(217,119,6,0.3)); border:1px solid #f59e0b; border-radius:6px; color:#fef08a; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:6px;';
          deepBtn.innerHTML = '<i class="fas fa-chart-pie" style="color:#f59e0b;"></i> Analysis (जिला व ब्लॉक)';
          deepBtn.onclick = () => openDeepAnalysisModal();
          lb.appendChild(deepBtn);
        }
      }

      // Update Left Metrics Sidebar telemetry
      if (typeof ActiveLayersMetrics !== 'undefined') {
        ActiveLayersMetrics.updateAllLayers();
      }
    }

    // ── getRelativeTime ──
    function getRelativeTime(timeStr) {
      if (!timeStr) return 'Just now';
      const then = new Date(timeStr.replace(' ', 'T')).getTime();
      const diffSec = Math.floor((Date.now() - then) / 1000);
      if (isNaN(diffSec) || diffSec < 60) return 'Just now';
      if (diffSec < 3600) return Math.floor(diffSec / 60) + 'm ago';
      return Math.floor(diffSec / 3600) + 'h ago';
    }

    // ── positionFixedDropdown ──
    function positionFixedDropdown(dropdownEl, triggerEl) {
      if (!dropdownEl || !triggerEl) return;
      // Portal to document.body so parent backdrop-filter or overflow-y never clips it
      if (dropdownEl.parentElement !== document.body) {
        document.body.appendChild(dropdownEl);
      }
      const rect = triggerEl.getBoundingClientRect();
      const vpWidth = window.innerWidth;
      const vpHeight = window.innerHeight;

      // Vertical position below trigger button
      dropdownEl.style.top = (rect.bottom + 6) + 'px';

      if (vpWidth <= 520) {
        dropdownEl.style.left = '8px';
        dropdownEl.style.right = '8px';
        dropdownEl.style.width = 'auto';
        dropdownEl.style.maxWidth = 'calc(100vw - 16px)';
      } else {
        dropdownEl.style.right = 'auto';
        dropdownEl.style.width = '';
        dropdownEl.style.maxWidth = 'min(440px, calc(100vw - 20px))';
        const dropWidth = dropdownEl.offsetWidth || 280;
        let left = rect.left;
        if (left + dropWidth > vpWidth - 10) {
          left = Math.max(8, vpWidth - dropWidth - 10);
        }
        dropdownEl.style.left = Math.max(8, left) + 'px';
      }

      const maxH = Math.max(180, vpHeight - (rect.bottom + 16));
      dropdownEl.style.maxHeight = maxH + 'px';
    }

    // ── toggleMtbDropdown ──
    function toggleMtbDropdown(id, e) {
      if (e && e.stopPropagation) e.stopPropagation();
      else if (window.event && window.event.stopPropagation) window.event.stopPropagation();
      const target = document.getElementById(id);
      if (!target) return;
      const triggerEl = (e && e.currentTarget) ? e.currentTarget : (document.getElementById(id + 'Btn') || target.parentElement);
      const willOpen = !target.classList.contains('open');

      document.querySelectorAll('.mtb-dropdown, .mtb-dropdown-menu').forEach(d => d.classList.remove('open'));
      document.querySelectorAll('.gjb-dropdown').forEach(d => d.classList.remove('active'));

      if (willOpen) {
        target.classList.add('open');
        positionFixedDropdown(target, triggerEl);
        if (id === 'stateSelectDrop') {
          const inp = document.getElementById('stateSearchInput');
          if (inp) setTimeout(() => inp.focus(), 80);
        }
      }
    }

    // ── setLightningSource ──
    function setLightningSource(val, label) {
      STATE.selectedSource = val;
      localStorage.setItem('swfc_lightning_source', val);
      const lbl = document.getElementById('sourceDropLabel');
      if (lbl) lbl.textContent = label;
      document.getElementById('sourceDrop')?.classList.remove('open');

      ['srcOptIITM', 'srcOptILDN', 'srcOptALL'].forEach(id => {
        document.getElementById(id)?.classList.remove('active');
      });
      if (val === 'iitm') document.getElementById('srcOptIITM')?.classList.add('active');
      else if (val === 'ildn') document.getElementById('srcOptILDN')?.classList.add('active');
      else document.getElementById('srcOptALL')?.classList.add('active');

      const srcName = val === 'iitm' ? 'IITM (IMD NOVA)' : (val === 'ildn' ? 'ILDN (Tripura)' : 'All Combined');
      showToast(`⚡ Switched to ${srcName} Feed`);
      fetchLiveStrikes(true);
    }

    // ── setTimePreset ──
    function setTimePreset(val, label) {
      STATE.currentTimePreset = val;
      const lbl = document.getElementById('timeDropLabel');
      if (lbl) lbl.textContent = label;
      document.getElementById('timeDrop')?.classList.remove('open');

      // Update active highlight in timeDrop
      document.querySelectorAll('#timeDrop .mtb-dd-item').forEach(b => {
        b.classList.remove('active');
        if (b.getAttribute('onclick') && b.getAttribute('onclick').includes(`'${val}'`)) {
          b.classList.add('active');
        }
      });

      const slotMap = {
        '5m': 'last_5',
        '10m': 'last_10',
        '15m': 'last_15',
        '30m': 'last_30',
        '1h': 'last_60',
        '1.5h': 'last_90',
        '3h': 'last_180',
        'all': 'all'
      };
      const targetSlot = slotMap[val] || 'all';

      // Synchronize slots
      const checkboxes = document.querySelectorAll('#ltSlotsList input[type="checkbox"]');
      checkboxes.forEach(cb => {
        cb.checked = (cb.value === targetSlot);
        LT_FILTER_STATE.slots[cb.value] = cb.checked;
        const row = cb.closest('.lt-slot-row');
        if (row) row.classList.toggle('active', cb.checked);
      });

      // Synchronize slider presets
      const minMap = { '5m': 5, '10m': 10, '15m': 15, '30m': 30, '1h': 60, '1.5h': 90, '3h': 180, 'all': 180 };
      const endMin = minMap[val] || 180;
      LT_FILTER_STATE.slider.start = 0;
      LT_FILTER_STATE.slider.end = endMin;
      const startInp = document.getElementById('ltSliderStart');
      const endInp = document.getElementById('ltSliderEnd');
      if (startInp) startInp.value = 0;
      if (endInp) endInp.value = endMin;
      const sTxt = document.getElementById('ltStartValTxt');
      const eTxt = document.getElementById('ltEndValTxt');
      const dTxt = document.getElementById('ltSliderValDisplay');
      if (sTxt) sTxt.textContent = '0 min ago';
      if (eTxt) eTxt.textContent = endMin + ' min ago';
      if (dTxt) dTxt.textContent = `0m — ${endMin}m ago`;

      document.querySelectorAll('.lt-chip').forEach(c => {
        const txt = c.textContent.trim();
        const matches = (val === '5m' && txt === '5m') ||
                        (val === '10m' && txt === '10m') ||
                        (val === '15m' && txt === '15m') ||
                        (val === '30m' && txt === '30m') ||
                        (val === '1h' && txt === '1h') ||
                        (val === '1.5h' && txt === '1.5h') ||
                        ((val === '3h' || val === 'all') && (txt === '3h' || txt === 'All'));
        c.classList.toggle('active', matches);
      });

      if ((val === '3h' || val === 'all') && (STATE.loadedWindowMin || 90) < 180) {
        if (typeof fetchLiveStrikes === 'function') {
          fetchLiveStrikes(false, 180);
          return;
        }
      }

      applyFiltersAndRender();
      showToast(`Filter: ${label}`);
    }

    // ── onTierFilterChange ──
    function onTierFilterChange() {
      STATE.activeTiers.red = document.getElementById('tierRedChk').checked;
      STATE.activeTiers.yellow = document.getElementById('tierYellowChk').checked;
      STATE.activeTiers.green = document.getElementById('tierGreenChk').checked;
      STATE.activeTiers.archived = document.getElementById('tierArchivedChk').checked;
      applyFiltersAndRender();
    }

    // ── showToast ──
    function showToast(msg) {
      const t = document.getElementById('liveToast');
      t.textContent = msg;
      t.classList.add('show');
      setTimeout(() => t.classList.remove('show'), 2400);
    }

    // ── openDeepAnalysisModal ──
    async function openDeepAnalysisModal() {
      if (typeof LightningAnalysisEngine === 'undefined') return;

      // Share or load geojson if LightningAnalysisEngine doesn't have it yet
      if (!window.indiaStatesData) {
        try {
          const res = await fetch('Geojson/India/INDIA-states.geojso.geojson');
          if (res.ok) {
            window.indiaStatesData = await res.json();
            initSpatialStateIndex(window.indiaStatesData);
          }
        } catch (e) {}
      }
      if (window.indiaStatesData && !LightningAnalysisEngine.indiaStatesGeoJSON) {
        LightningAnalysisEngine.setIndiaStatesGeoJSON(window.indiaStatesData);
      }

      if (!window.indiaDistrictsData) {
        try {
          const res = await fetch('Geojson/India/INDIA_DISTRICTS.geojson');
          if (res.ok) {
            window.indiaDistrictsData = await res.json();
          }
        } catch (e) {}
      }
      if (window.indiaDistrictsData && !LightningAnalysisEngine.indiaDistrictsGeoJSON) {
        LightningAnalysisEngine.setIndiaDistrictsGeoJSON(window.indiaDistrictsData);
      }

      // Re-resolve stroke states with loaded geojson
      if (typeof resolveAllRawStrokesState === 'function') {
        resolveAllRawStrokesState();
      }

      // 1. Ensure subdistricts data is loaded and spatial index built (zero startup lag)
      if (!LightningAnalysisEngine.indiaSubdistrictsGeoJSON) {
        showToast('⚡ Preparing State, District & Block Analysis Data...');
        if (typeof LightningAnalysisEngine.ensureIndiaSubdistrictsLoaded === 'function') {
          await LightningAnalysisEngine.ensureIndiaSubdistrictsLoaded();
        } else {
          try {
            const res = await fetch('Geojson/India/INDIAN_SUB_DISTRICTS.geojson');
            if (res.ok) {
              const data = await res.json();
              LightningAnalysisEngine.setIndiaSubdistrictsGeoJSON(data);
            }
          } catch (e) {
            console.warn('Subdistricts load error for analysis:', e);
          }
        }
      }

      // 2. Select strikes to analyze:
      // If a state is selected in the UI, prioritize that state's filtered strikes so that
      // the Deep Analysis opens directly with that state's districts and blocks (just like Bihar map).
      // Otherwise, analyze all active filtered strikes across India.
      let targetStrokes = STATE.filteredStrokes || [];
      if (STATE.selectedState && (!targetStrokes || targetStrokes.length === 0)) {
        const normSel = normalizeState(STATE.selectedState);
        targetStrokes = (STATE.rawStrokes || []).filter(s => {
          const st = normalizeState(s._resolvedState || s.state);
          return st === normSel;
        });
      }
      if (!targetStrokes || targetStrokes.length === 0) {
        targetStrokes = STATE.rawStrokes || [];
      }

      // 3. Compute fresh analysis with block resolution active
      const freshAnalysis = LightningAnalysisEngine.analyze(targetStrokes);

      // 4. Open modal with fresh analysis data
      LightningAnalysisEngine.openModal(freshAnalysis);
    }

    // ── toggleStormPolygonLayer ──
    function toggleStormPolygonLayer() {
      if (typeof LightningAnalysisEngine !== 'undefined') {
        const isActive = LightningAnalysisEngine.toggleClusters();
        document.getElementById('btnLayerStormPoly')?.classList.toggle('active', isActive);
        const chk = document.getElementById('chkStormPolyToggle');
        if (chk) chk.checked = isActive;
        showToast(isActive ? 'Storm Polygons: ON' : 'Storm Polygons: OFF');
      }
    }

    // ── toggleStormVectorLayer ──
    function toggleStormVectorLayer() {
      if (typeof LightningAnalysisEngine !== 'undefined') {
        const isActive = LightningAnalysisEngine.toggleMovement();
        document.getElementById('btnLayerStormVector')?.classList.toggle('active', isActive);
        const chk = document.getElementById('chkStormVectorToggle');
        if (chk) chk.checked = isActive;
        showToast(isActive ? 'Storm Movement Vector: ON' : 'Storm Movement Vector: OFF');
      }
    }

    // ── toggleGjbDropdown ──
    function toggleGjbDropdown(id, e) {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      const target = document.getElementById(id);
      if (!target) return;
      const triggerEl = (e && e.currentTarget) ? e.currentTarget : (document.querySelector(`[onclick*="${id}"]`) || target.parentElement);
      const isVis = target.classList.contains('active');

      document.querySelectorAll('.gjb-dropdown').forEach(d => d.classList.remove('active'));
      document.querySelectorAll('.mtb-dropdown').forEach(d => d.classList.remove('open'));

      if (!isVis) {
        target.classList.add('active');
        positionFixedDropdown(target, triggerEl);
        if (id === 'playbackDrop' && typeof StrikePlayback !== 'undefined' && StrikePlayback.initDateTimeInputs) {
          StrikePlayback.initDateTimeInputs();
        }
      }
    }

    // ── openAllControlsModal ──
    function openAllControlsModal() {
      const m = document.getElementById('allControlsModal');
      if (m) {
        m.classList.add('active');
        syncAllControlsUI();
      }
    }

    // ── closeAllControlsModal ──
    function closeAllControlsModal() {
      const m = document.getElementById('allControlsModal');
      if (m) m.classList.remove('active');
    }

    // ── syncAllControlsUI ──
    function syncAllControlsUI() {
      // 1. Feeds
      const src = (STATE.selectedSource || 'all').toLowerCase();
      const badge = document.getElementById('acCurrentFeedBadge');
      if (badge) {
        badge.textContent = src === 'iitm' ? 'IITM (LIVE)' : (src === 'ildn' ? 'ILDN' : 'All Combined');
      }
      ['acBtnFeedIITM', 'acBtnFeedILDN', 'acBtnFeedAll'].forEach(id => {
        document.getElementById(id)?.classList.remove('active');
      });
      if (src === 'iitm') document.getElementById('acBtnFeedIITM')?.classList.add('active');
      else if (src === 'ildn') document.getElementById('acBtnFeedILDN')?.classList.add('active');
      else document.getElementById('acBtnFeedAll')?.classList.add('active');

      const sIcon = document.getElementById('acSoundIcon');
      if (sIcon) sIcon.style.color = STATE.soundEnabled ? '#10b981' : '#94a3b8';

      // 2. Time
      const timeLbl = document.getElementById('acCurrentTimeBadge');
      if (timeLbl) timeLbl.textContent = STATE.currentTimePreset || 'All (180m)';

      // 3. Markers
      const chkDots = document.getElementById('acChkDots');
      const chkIcons = document.getElementById('acChkIcons');
      const chkKa = document.getElementById('acChkKa');
      const chkBlink = document.getElementById('acChkBlink');
      const chkCluster = document.getElementById('acChkCluster');
      if (chkDots) chkDots.checked = !!STATE.showDots;
      if (chkIcons) chkIcons.checked = !!STATE.showIcons;
      if (chkKa) chkKa.checked = !!STATE.showKa;
      if (chkBlink) chkBlink.checked = !!STATE.allowBlink;
      if (chkCluster) chkCluster.checked = !!STATE.useCluster;

      const mode = STATE.markerColorMode || 'recency';
      ['acBtnColorTime', 'acBtnColorKa', 'acBtnColorPol'].forEach(id => {
        document.getElementById(id)?.classList.remove('active');
      });
      if (mode === 'recency') document.getElementById('acBtnColorTime')?.classList.add('active');
      else if (mode === 'intensity') document.getElementById('acBtnColorKa')?.classList.add('active');
      else if (mode === 'polarity') document.getElementById('acBtnColorPol')?.classList.add('active');

      // 4. Storm Overlays
      const chkDss = document.getElementById('acChkDssCloud');
      const chkTracks = document.getElementById('acChkStormTracks');
      const chkPoly = document.getElementById('acChkStormPoly');
      const chkVec = document.getElementById('acChkStormVector');
      const selTrail = document.getElementById('acSelTrail');
      if (chkDss) chkDss.checked = !!STATE.useHeatmap;
      if (chkTracks) chkTracks.checked = !!STATE.showStormTracks;
      if (chkPoly) chkPoly.checked = !!(LightningAnalysisEngine && LightningAnalysisEngine.showClusters);
      if (chkVec) chkVec.checked = !!(LightningAnalysisEngine && LightningAnalysisEngine.showMovement);
      if (selTrail) selTrail.value = STATE.stormTrailMode || '1h';

      // 5. Boundary Layers
      const chkStates = document.getElementById('acChkStates');
      const chkDist = document.getElementById('acChkDistricts');
      const chkLabels = document.getElementById('acChkLabels');
      if (chkStates) chkStates.checked = !!STATE.showStates;
      if (chkDist) chkDist.checked = !!STATE.showDistricts;
      if (chkLabels) chkLabels.checked = !!STATE.showLabels;
    }

    // ── repositionOpenedDropdowns ──
    function repositionOpenedDropdowns() {
      document.querySelectorAll('.gjb-dropdown.active').forEach(target => {
        const trigger = document.querySelector(`[onclick*="${target.id}"]`) || target.parentElement;
        if (trigger) positionFixedDropdown(target, trigger);
      });
      document.querySelectorAll('.mtb-dropdown.open').forEach(target => {
        const trigger = document.getElementById(target.id + 'Btn') || document.querySelector(`[onclick*="${target.id}"]`) || target.parentElement;
        if (trigger) positionFixedDropdown(target, trigger);
      });
    }

    // ── setupGjbDropdownInteractions ──
    function setupGjbDropdownInteractions() {
      document.querySelectorAll('.gjb-dropdown').forEach(dd => {
        dd.addEventListener('click', function(e) {
          e.stopPropagation();
        });
      });
      if (typeof StrikePlayback !== 'undefined' && StrikePlayback.initDateTimeInputs) {
        StrikePlayback.initDateTimeInputs();
      }
    }

    // ── setDssClassificationMode ──
    function setDssClassificationMode(mode) {
      STATE.dssMode = mode;
      const btnDen = document.getElementById('btnDssModeDensity');
      const btnRec = document.getElementById('btnDssModeRecency');
      if (btnDen) btnDen.classList.toggle('active', mode === 'density');
      if (btnRec) btnRec.classList.toggle('active', mode === 'recency');

      const mDen = document.getElementById('modalDssModeDensity');
      const mRec = document.getElementById('modalDssModeRecency');
      if (mDen) mDen.classList.toggle('active', mode === 'density');
      if (mRec) mRec.classList.toggle('active', mode === 'recency');

      showToast(mode === 'density' ? 'DSS Cloud: Multi-Severity Density Patterns' : 'DSS Cloud: Recency Time Mode');
      if (STATE.useHeatmap) renderLightningMarkers();
    }

    // ── calculateStrikeDensities ──
    function calculateStrikeDensities(strokes) {
      const cellSize = 0.20; // ~22 km cell kernel
      const grid = new Map();
      strokes.forEach(s => {
        const lat = Number(s.latitude || s.lat);
        const lng = Number(s.longitude || s.lng);
        if (isNaN(lat) || isNaN(lng)) return;
        const gx = Math.floor(lat / cellSize);
        const gy = Math.floor(lng / cellSize);
        const key = gx + '_' + gy;
        grid.set(key, (grid.get(key) || 0) + 1);
      });

      const counts = { low: 0, moderate: 0, severe: 0, extreme: 0 };
      const heatPoints = strokes.map(s => {
        const lat = Number(s.latitude || s.lat);
        const lng = Number(s.longitude || s.lng);
        if (isNaN(lat) || isNaN(lng)) return null;

        if (STATE.dssMode === 'recency') {
          const tier = getStrokeTier(s);
          if (tier === 'red') counts.extreme++;
          else if (tier === 'yellow') counts.severe++;
          else if (tier === 'green') counts.moderate++;
          else counts.low++;

          return [
            lat,
            lng,
            tier === 'red' ? 1.0 : (tier === 'yellow' ? 0.75 : (tier === 'green' ? 0.5 : 0.28))
          ];
        }

        // Categorised Multi-Pattern Density Mode
        const gx = Math.floor(lat / cellSize);
        const gy = Math.floor(lng / cellSize);
        const cellCount = grid.get(gx + '_' + gy) || 1;

        let intensity = 0.18;
        if (cellCount <= 10) {
          intensity = 0.18;
          counts.low++;
        } else if (cellCount <= 30) {
          intensity = 0.48;
          counts.moderate++;
        } else if (cellCount <= 70) {
          intensity = 0.75;
          counts.severe++;
        } else {
          intensity = 1.00;
          counts.extreme++;
        }
        return [lat, lng, intensity];
      }).filter(Boolean);

      return { heatPoints, counts };
    }

    // ── updateDssCloudLegend ──
    function updateDssCloudLegend(counts) {
      const leg = document.getElementById('dssCloudLegend');
      if (!leg) return;
      if (!STATE.useHeatmap) {
        leg.style.display = 'none';
        return;
      }
      leg.style.display = 'flex';

      const g = STATE.dssGradient;
      const c = (g && Array.isArray(g.colors) && g.colors.length === 6)
        ? g.colors
        : ['#4f46e5', '#06b6d4', '#22c55e', '#facc15', '#f97316', '#ef4444'];

      const bar = document.getElementById('dssLegBar');
      if (bar) {
        bar.style.background = `linear-gradient(to right, ${c[0]} 0%, ${c[1]} 22%, ${c[2]} 45%, ${c[3]} 65%, ${c[4]} 82%, ${c[5]} 100%)`;
      }

      const presetName = g && g.preset && DSS_GRADIENT_PRESETS[g.preset]
        ? DSS_GRADIENT_PRESETS[g.preset].name : 'Custom Gradient';
      const lblName = document.getElementById('dssLegPresetName');
      if (lblName) lblName.textContent = presetName;

      const modeLbl = document.getElementById('dssLegModeLabel');
      if (modeLbl) modeLbl.textContent = STATE.dssMode === 'density' ? 'Multi-Pattern' : 'Recency Time';

      const dotLow = document.getElementById('dssDotLow');
      const dotMod = document.getElementById('dssDotMod');
      const dotSev = document.getElementById('dssDotSev');
      const dotExt = document.getElementById('dssDotExt');
      if (dotLow) dotLow.style.background = c[1] || '#06b6d4';
      if (dotMod) dotMod.style.background = c[2] || '#22c55e';
      if (dotSev) dotSev.style.background = c[4] || '#f97316';
      if (dotExt) dotExt.style.background = c[5] || '#ef4444';

      if (counts) {
        const cLow = document.getElementById('dssCountLow');
        const cMod = document.getElementById('dssCountMod');
        const cSev = document.getElementById('dssCountSev');
        const cExt = document.getElementById('dssCountExt');
        if (cLow) cLow.textContent = counts.low || 0;
        if (cMod) cMod.textContent = counts.moderate || 0;
        if (cSev) cSev.textContent = counts.severe || 0;
        if (cExt) cExt.textContent = counts.extreme || 0;
      }
    }
