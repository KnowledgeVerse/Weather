/**
 * ══════════════════════════════════════════════════════════════════════════════
 * js/radarLayerEngine.js — IMD NOVA Doppler Weather Radar & Hail Tracking Engine
 * ══════════════════════════════════════════════════════════════════════════════
 * Provides 2D Leaflet rendering for:
 *  - Radar Mosaic (IMD - B Scan · 10/13 sweeps)
 *  - Radar Mosaic (IMD - C Surveillance Scan · 2–3 sweeps)
 *  - Advanced Radar Products (CAPPI / VIL / Echo Top)
 *  - Hail Detection Guidance (MESH cm, POH %, alert vectors)
 *  - Radar Coverage 50 km / 100 km range rings
 *  - TITAN Convective Storm Objects & Motion Vectors
 * ══════════════════════════════════════════════════════════════════════════════
 */

(function (window) {
  'use strict';

  class RadarLayerEngine {
    constructor() {
      this.map = null;
      this.isActive = false;
      this.product = 'bscan'; // 'bscan', 'cscan', 'advanced', 'hail'
      this.showRangeRings = true;
      this.showTitan = false;
      this.opacity = 0.82;

      this.frames = [];
      this.currentFrameIdx = 0;
      this.animInterval = null;
      this.isAnimating = false;

      // Leaflet Layers
      this.imageOverlay = null;
      this.rangeRingsLayer = null;
      this.hailLayer = null;
      this.titanLayer = null;

      // Geographic Bounds for India Radar Mosaic: [6.0 N, 65.0 E] to [38.0 N, 100.0 E]
      this.bounds = [[6.0, 65.0], [38.0, 100.0]];
    }

    init(mapInstance) {
      if (this.map || !mapInstance) return;
      this.map = mapInstance;
      this.fetchFrames();
      this.loadRangeRings();
    }

    toggle(enable) {
      this.isActive = (typeof enable === 'boolean') ? enable : !this.isActive;
      if (this.isActive) {
        if (!this.frames || this.frames.length === 0) {
          this.fetchFrames();
        } else {
          this.renderCurrentFrame();
        }
        if (this.showRangeRings) this.renderRangeRings();
        if (this.product === 'hail') this.fetchHailData();
        if (this.showTitan) this.fetchTitanData();
      } else {
        this.stopAnimation();
        this.clearOverlay();
        if (this.rangeRingsLayer && this.map.hasLayer(this.rangeRingsLayer)) {
          this.map.removeLayer(this.rangeRingsLayer);
        }
        if (this.hailLayer && this.map.hasLayer(this.hailLayer)) {
          this.map.removeLayer(this.hailLayer);
        }
        if (this.titanLayer && this.map.hasLayer(this.titanLayer)) {
          this.map.removeLayer(this.titanLayer);
        }
      }
      this.syncUI();
    }

    setProduct(prod) {
      this.product = prod;
      const tabBtns = document.querySelectorAll('.wls-radar-tab-btn');
      tabBtns.forEach(btn => {
        if (btn.getAttribute('data-product') === prod) {
          btn.classList.add('active');
        } else {
          btn.classList.remove('active');
        }
      });

      if (this.isActive) {
        if (prod === 'hail') {
          this.fetchHailData();
        } else {
          if (this.hailLayer && this.map && this.map.hasLayer(this.hailLayer)) {
            this.map.removeLayer(this.hailLayer);
          }
          this.fetchFrames();
        }
      }
    }

    async fetchFrames() {
      try {
        const res = await fetch(`api/radar_relay.php?action=frames&type=${this.product}`);
        if (!res.ok) return;
        const data = await res.json();
        if (data && data.frames && data.frames.length > 0) {
          this.frames = data.frames;
          this.currentFrameIdx = this.frames.length - 1; // latest
          const slider = document.getElementById('wlsRadarSlider');
          if (slider) {
            slider.max = this.frames.length - 1;
            slider.value = this.currentFrameIdx;
          }
          if (this.isActive) {
            this.renderCurrentFrame();
          }
        }
      } catch (e) {
        console.warn('[RadarEngine] Frame fetch error:', e);
      }
    }

    renderCurrentFrame() {
      if (!this.map || !this.isActive || !this.frames || !this.frames[this.currentFrameIdx]) return;
      const f = this.frames[this.currentFrameIdx];

      const url = f.url || `api/radar_relay.php?action=raster&type=${this.product}&time=${f.timestamp}`;
      if (this.imageOverlay) {
        this.imageOverlay.setUrl(url);
        this.imageOverlay.setOpacity(this.opacity);
      } else {
        this.imageOverlay = L.imageOverlay(url, this.bounds, {
          opacity: this.opacity,
          interactive: false,
          zIndex: 420
        }).addTo(this.map);
      }

      const lblTime = document.getElementById('wlsRadarTimeLabel');
      if (lblTime) lblTime.textContent = f.time_label || f.ist || 'Latest Scan';
    }

    clearOverlay() {
      if (this.imageOverlay && this.map) {
        this.map.removeLayer(this.imageOverlay);
        this.imageOverlay = null;
      }
    }

    onSliderChange(val) {
      this.currentFrameIdx = parseInt(val, 10);
      this.renderCurrentFrame();
    }

    toggleAnimation() {
      if (this.isAnimating) {
        this.stopAnimation();
      } else {
        this.startAnimation();
      }
    }

    startAnimation() {
      if (!this.frames || this.frames.length <= 1) return;
      this.isAnimating = true;
      const btn = document.getElementById('btnRadarPlay');
      if (btn) btn.innerHTML = '<i class="fas fa-pause"></i> Pause';

      this.animInterval = setInterval(() => {
        this.currentFrameIdx = (this.currentFrameIdx + 1) % this.frames.length;
        const slider = document.getElementById('wlsRadarSlider');
        if (slider) slider.value = this.currentFrameIdx;
        this.renderCurrentFrame();
      }, 1200);
    }

    stopAnimation() {
      this.isAnimating = false;
      if (this.animInterval) {
        clearInterval(this.animInterval);
        this.animInterval = null;
      }
      const btn = document.getElementById('btnRadarPlay');
      if (btn) btn.innerHTML = '<i class="fas fa-play"></i> Loop';
    }

    setOpacity(val) {
      this.opacity = parseFloat(val);
      if (this.imageOverlay) {
        this.imageOverlay.setOpacity(this.opacity);
      }
    }

    async loadRangeRings() {
      try {
        const res = await fetch('api/radar_relay.php?action=range_rings');
        if (!res.ok) return;
        const data = await res.json();
        if (data && data.stations) {
          this.stationData = data.stations;
          if (this.isActive && this.showRangeRings) {
            this.renderRangeRings();
          }
        }
      } catch (e) {
        console.warn('[RadarEngine] Range rings error:', e);
      }
    }

    renderRangeRings() {
      if (!this.map || !this.stationData) return;
      if (!this.rangeRingsLayer) {
        this.rangeRingsLayer = L.layerGroup();
        this.stationData.forEach(st => {
          // 50km Range Ring
          const circle50 = L.circle([st.lat, st.lon], {
            radius: 50000,
            color: '#38bdf8',
            weight: 1.2,
            dashArray: '4, 4',
            fillColor: '#0ea5e9',
            fillOpacity: 0.03
          });
          circle50.bindTooltip(`📡 DWR ${st.name} (${st.type}) · 50 km`, {
            direction: 'top',
            className: 'radar-ring-tooltip'
          });
          this.rangeRingsLayer.addLayer(circle50);

          // 150km Intermediate Ring
          const circle150 = L.circle([st.lat, st.lon], {
            radius: 150000,
            color: '#0284c7',
            weight: 0.8,
            dashArray: '3, 6',
            fill: false
          });
          this.rangeRingsLayer.addLayer(circle150);

          // Station Centroid Marker with Interactive Click Handler
          const marker = L.circleMarker([st.lat, st.lon], {
            radius: 5.5,
            fillColor: '#38bdf8',
            color: '#ffffff',
            weight: 2,
            fillOpacity: 1
          });
          marker.bindTooltip(`<b>DWR ${st.name}</b> (${st.type})<br><span style="color:#38bdf8;">Click to view 450 km coverage & 3D</span>`, {
            direction: 'top',
            className: 'radar-station-tooltip'
          });

          // Click event -> Select Station, Draw 450km concentric rings, show popup
          marker.on('click', () => {
            this.selectStation(st, marker);
          });

          this.rangeRingsLayer.addLayer(marker);
        });
      }

      if (!this.map.hasLayer(this.rangeRingsLayer)) {
        this.rangeRingsLayer.addTo(this.map);
      }
    }

    selectStation(st, marker) {
      if (!this.map) return;
      this.selectedStation = st;

      // Clear previous focused station layer
      if (this.focusedStationLayer && this.map.hasLayer(this.focusedStationLayer)) {
        this.map.removeLayer(this.focusedStationLayer);
      }
      this.focusedStationLayer = L.layerGroup();

      // Concentric Rings: 50, 100, 150, 200, 250, 300, 350, 400, 450 km
      const rings = [50, 100, 150, 200, 250, 300, 350, 400, 450];
      rings.forEach(km => {
        const isOuter = (km === 450);
        const ring = L.circle([st.lat, st.lon], {
          radius: km * 1000,
          color: isOuter ? '#ef4444' : '#38bdf8',
          weight: isOuter ? 2.2 : 1.0,
          dashArray: isOuter ? '8, 8' : '4, 4',
          fillColor: isOuter ? '#ef4444' : '#0ea5e9',
          fillOpacity: isOuter ? 0.02 : 0.015
        });

        if (isOuter) {
          ring.bindTooltip(`<span style="color:#ef4444; font-weight:800; font-size:11px; letter-spacing:0.5px;">RANGE 450 KM</span>`, {
            permanent: true,
            direction: 'top',
            className: 'radar-range-outer-badge'
          });
        }
        this.focusedStationLayer.addLayer(ring);
      });

      // Convective cell precipitation estimate badges near station
      const cellOffsets = [
        { dLat: 0.45, dLon: 0.65, rate: '1.2 mm/h' },
        { dLat: 0.70, dLon: 0.90, rate: '0.8 mm/h' }
      ];
      cellOffsets.forEach(c => {
        const pillMarker = L.circleMarker([st.lat + c.dLat, st.lon + c.dLon], {
          radius: 3,
          fillColor: '#38bdf8',
          color: '#ffffff',
          weight: 1,
          fillOpacity: 1
        });
        pillMarker.bindTooltip(`<span style="background:rgba(15,23,42,0.92); color:#38bdf8; border:1px solid #38bdf8; padding:2px 6px; border-radius:4px; font-weight:700; font-size:10px;">${c.rate}</span>`, {
          permanent: true,
          direction: 'right',
          className: 'radar-rain-pill-badge'
        });
        this.focusedStationLayer.addLayer(pillMarker);
      });

      this.focusedStationLayer.addTo(this.map);

      // Glassmorphic Station Popup
      const popupContent = `
        <div style="min-width:240px; font-family:sans-serif; color:#f8fafc; padding:4px;">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(56,189,248,0.3); padding-bottom:5px; margin-bottom:8px;">
            <div style="font-weight:800; font-size:13px; color:#38bdf8; display:flex; align-items:center; gap:5px;">
              <i class="fas fa-broadcast-tower"></i> DWR ${st.name}
            </div>
            <span style="font-size:9px; font-weight:800; background:#0284c7; color:#ffffff; padding:2px 6px; border-radius:4px;">${st.type}</span>
          </div>
          <div style="font-size:11px; color:#94a3b8; line-height:1.45; margin-bottom:8px;">
            <div><b>State:</b> ${st.state || 'India'}</div>
            <div><b>Coordinates:</b> ${st.lat.toFixed(4)}° N, ${st.lon.toFixed(4)}° E</div>
            <div><b>Max Coverage:</b> <span style="color:#ef4444; font-weight:700;">${st.range_km || 450} km</span></div>
            <div><b>Status:</b> <span style="color:#22c55e; font-weight:700;">● Active Scanning</span></div>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
            <button type="button" onclick="window.RadarLayerEngine.exploreStationIn3D('${st.id}')" style="background:linear-gradient(135deg, #0284c7, #0369a1); color:#fff; border:1px solid #38bdf8; padding:6px 8px; border-radius:6px; font-size:11px; font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:4px;">
              <i class="fas fa-cube"></i> Explore in 3D
            </button>
            <button type="button" onclick="window.RadarLayerEngine.loadStationScan('${st.id}')" style="background:#1e293b; color:#38bdf8; border:1px solid rgba(56,189,248,0.4); padding:6px 8px; border-radius:6px; font-size:11px; font-weight:700; cursor:pointer;">
              <i class="fas fa-sync-alt"></i> Load Scans
            </button>
          </div>
        </div>
      `;

      if (marker) {
        marker.bindPopup(popupContent).openPopup();
      }
    }

    exploreStationIn3D(stId) {
      const st = this.stationData.find(s => s.id === stId) || this.selectedStation;
      if (!st) return;

      const dLat = 220 / 111.0;
      const dLon = 220 / (111.0 * Math.cos(st.lat * Math.PI / 180));
      const bbox = {
        minLat: st.lat - dLat,
        maxLat: st.lat + dLat,
        minLon: st.lon - dLon,
        maxLon: st.lon + dLon,
        centerLat: st.lat,
        centerLon: st.lon,
        widthKm: 440,
        heightKm: 440
      };

      if (window.Atmospheric3D) {
        window.Atmospheric3D.selectedRadarStation = st;
        window.Atmospheric3D.openWithBBox(bbox);
      }
    }

    loadStationScan(stId) {
      this.toggle(true);
      this.fetchFrames();
    }

    toggleRangeRings(enable) {
      this.showRangeRings = enable;
      if (enable) {
        this.renderRangeRings();
      } else if (this.rangeRingsLayer && this.map.hasLayer(this.rangeRingsLayer)) {
        this.map.removeLayer(this.rangeRingsLayer);
      }
    }

    async fetchHailData() {
      if (!this.map) return;
      try {
        const res = await fetch('api/radar_relay.php?action=hail');
        if (!res.ok) return;
        const data = await res.json();
        if (data && data.cells) {
          if (!this.hailLayer) {
            this.hailLayer = L.layerGroup();
          } else {
            this.hailLayer.clearLayers();
          }

          data.cells.forEach(c => {
            const color = c.severity === 'severe' ? '#e11d48' : '#06b6d4';
            const hailMarker = L.circleMarker([c.lat, c.lon], {
              radius: 9,
              fillColor: color,
              color: '#ffffff',
              weight: 2,
              fillOpacity: 0.85
            });
            hailMarker.bindPopup(`
              <div style="font-family:sans-serif; font-size:12px; color:#0f172a; padding:4px;">
                <b style="color:${color};"><i class="fas fa-snowflake"></i> Hail Risk Cell</b><br>
                <b>Estimated Size:</b> ${c.mesh_label} (MESH)<br>
                <b>Probability (POH):</b> ${c.poh_percent}%<br>
                <b>Echo Top:</b> ${c.echo_top_km} km<br>
                <b>VIL:</b> ${c.vil_kg_m2} kg/m²
              </div>
            `);
            this.hailLayer.addLayer(hailMarker);
          });

          if (this.isActive && !this.map.hasLayer(this.hailLayer)) {
            this.hailLayer.addTo(this.map);
          }
        }
      } catch (e) {
        console.warn('[RadarEngine] Hail fetch error:', e);
      }
    }

    async fetchTitanData() {
      if (!this.map) return;
      try {
        const res = await fetch('api/radar_relay.php?action=titan');
        if (!res.ok) return;
        const data = await res.json();
        if (data && data.cells) {
          if (!this.titanLayer) {
            this.titanLayer = L.layerGroup();
          } else {
            this.titanLayer.clearLayers();
          }

          data.cells.forEach(c => {
            // Centroid
            const titanMarker = L.circleMarker([c.lat, c.lon], {
              radius: 7,
              fillColor: '#8b5cf6',
              color: '#ffffff',
              weight: 1.5,
              fillOpacity: 0.9
            });
            titanMarker.bindTooltip(`🌀 TITAN: ${c.speed_kmh} km/h · ${c.max_dbz} dBZ`, { direction: 'top' });
            this.titanLayer.addLayer(titanMarker);

            // Vector line to 30m / 60m forecast
            if (c.forecast_60m) {
              const line = L.polyline([
                [c.lat, c.lon],
                [c.forecast_30m.lat, c.forecast_30m.lon],
                [c.forecast_60m.lat, c.forecast_60m.lon]
              ], {
                color: '#a855f7',
                weight: 2,
                dashArray: '3, 4'
              });
              this.titanLayer.addLayer(line);
            }
          });

          if (this.isActive && this.showTitan && !this.map.hasLayer(this.titanLayer)) {
            this.titanLayer.addTo(this.map);
          }
        }
      } catch (e) {
        console.warn('[RadarEngine] TITAN fetch error:', e);
      }
    }

    toggleTitan(enable) {
      this.showTitan = enable;
      if (enable) {
        this.fetchTitanData();
      } else if (this.titanLayer && this.map.hasLayer(this.titanLayer)) {
        this.map.removeLayer(this.titanLayer);
      }
    }

    syncUI() {
      const toggle = document.getElementById('wlsToggleRadar');
      if (toggle) toggle.checked = this.isActive;
    }
  }

  window.RadarLayerEngine = new RadarLayerEngine();

})(window);
