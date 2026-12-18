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
