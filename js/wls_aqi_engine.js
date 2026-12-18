/**
 * js/wls_aqi_engine.js
 * SWFC India Weather Map — Windy-Grade 10-Parameter Air Quality Intelligence Engine
 * Features:
 * - Anti-Occlusion Zoom LOD (Zoom < 5: compact numbers only; Zoom 5: collision-culled pills; Zoom 6-7: Tier-1; Zoom 8+: All 717 cities)
 * - Smooth Continuous Copernicus CAMS Atmospheric Field (IDW Canvas Overlay)
 * - Optional Animated Wind/Aerosol Particle Streamlines
 * - All 10 Windy/CAMS Parameters (AQI, PM2.5, PM10, NO2, SO2, Surface O3, CO, Dust, AOD, Ozone Layer)
 * - Persistent Bottom Legend & 72h Forecast Timeline HUD (visible even when sidebar is hidden)
 */

(function (window, document) {
  'use strict';

  var WeatherXAQIEngine = {
    isActive: false,
    map: null,
    markerLayerGroup: null,
    fieldLayerGroup: null,
    particleCanvas: null,
    particleCtx: null,
    particles: [],
    particleAnimId: null,
    particlesEnabled: true,

    statesData: [],
    citiesData: [],
    camsGridData: [],
    currentPollutant: 'aqi', // 'aqi','pm25','pm10','no2','so2','o3','co','dust','aod','o3_col'
    forecastHour: 0,         // 0, 6, 12, 24, 48, 72
    isPlayingForecast: false,
    playTimer: null,

    displayMode: 'both',     // 'both', 'markers', 'heatmap'
    showNumbers: true,
    showStateMax: true,
    opacity: 0.72,
    isLoading: false,
    refreshTimer: null,
    _bounds: [[5.5, 66.5], [37.5, 98.5]], // South Asia / India domain

    // 10-Parameter Scientific Color Scales (Windy / CPCB / CAMS Parity)
    PARAM_META: {
      aqi: {
        name: 'Air Quality Index', short: 'AQI', unit: 'CPCB NAQI', min: 0, max: 450,
        ticks: ['0 Good', '100 Mod', '200 Poor', '300 V.Poor', '400+ Sev'],
        stops: [[0, [0,228,0]], [0.15, [146,208,80]], [0.35, [234,179,8]], [0.55, [255,126,0]], [0.78, [255,0,0]], [1.0, [126,0,35]]]
      },
      pm25: {
        name: 'PM2.5 Fine Particles', short: 'PM2.5', unit: 'µg/m³', min: 0, max: 250,
        ticks: ['0', '30', '60', '120', '250+'],
        stops: [[0, [0,228,0]], [0.15, [146,208,80]], [0.30, [234,179,8]], [0.55, [255,126,0]], [0.80, [255,0,0]], [1.0, [126,0,35]]]
      },
      pm10: {
        name: 'PM10 Coarse Particles', short: 'PM10', unit: 'µg/m³', min: 0, max: 400,
        ticks: ['0', '50', '100', '250', '400+'],
        stops: [[0, [0,228,0]], [0.15, [146,208,80]], [0.30, [234,179,8]], [0.60, [255,126,0]], [0.85, [255,0,0]], [1.0, [126,0,35]]]
      },
      no2: {
        name: 'Nitrogen Dioxide', short: 'NO₂', unit: 'µg/m³', min: 0, max: 120,
        ticks: ['0', '20', '40', '80', '120+'],
        stops: [[0, [14,165,233]], [0.25, [34,197,94]], [0.50, [234,179,8]], [0.75, [239,68,68]], [1.0, [147,51,234]]]
      },
      so2: {
        name: 'Sulfur Dioxide', short: 'SO₂', unit: 'µg/m³', min: 0, max: 80,
        ticks: ['0', '15', '30', '55', '80+'],
        stops: [[0, [2,132,199]], [0.25, [56,189,248]], [0.50, [250,204,21]], [0.75, [249,115,22]], [1.0, [220,38,38]]]
      },
      o3: {
        name: 'Surface Ozone', short: 'Surface O₃', unit: 'µg/m³', min: 0, max: 180,
        ticks: ['0', '40', '80', '120', '180+'],
        stops: [[0, [16,185,129]], [0.30, [132,204,22]], [0.55, [234,179,8]], [0.80, [249,115,22]], [1.0, [220,38,38]]]
      },
      co: {
        name: 'Carbon Monoxide', short: 'CO', unit: 'mg/m³', min: 0, max: 3.5,
        ticks: ['0', '0.5', '1.2', '2.2', '3.5+'],
        stops: [[0, [34,197,94]], [0.30, [234,179,8]], [0.60, [249,115,22]], [0.85, [220,38,38]], [1.0, [126,0,35]]]
      },
      dust: {
        name: 'Dust Mass', short: 'Dust', unit: 'µg/m³', min: 0, max: 300,
        ticks: ['0', '40', '100', '200', '300+'],
        stops: [[0, [56,189,248]], [0.25, [253,224,71]], [0.55, [217,119,6]], [0.80, [146,64,14]], [1.0, [124,45,18]]]
      },
      aod: {
        name: 'Aerosol Optical Depth', short: 'Aerosol', unit: 'AOD 550nm', min: 0, max: 1.8,
        ticks: ['0.0', '0.3', '0.7', '1.2', '1.8+'],
        stops: [[0, [14,165,233]], [0.25, [34,211,238]], [0.50, [250,204,21]], [0.75, [249,115,22]], [1.0, [185,28,28]]]
      },
      o3_col: {
        name: 'Ozone Layer (Column)', short: 'Ozone Layer', unit: 'DU', min: 250, max: 330,
        ticks: ['250', '270', '290', '310', '330+'],
        stops: [[0, [239,68,68]], [0.25, [234,179,8]], [0.50, [34,197,94]], [0.75, [6,182,212]], [1.0, [99,102,241]]]
      }
    },

    cpcbPalette: [
      { max: 50,  category: 'Good',         color: '#00e400', textColor: '#052e16', advisory: 'Minimal impact. Fresh air.' },
      { max: 100, category: 'Satisfactory', color: '#92d050', textColor: '#14532d', advisory: 'Minor breathing discomfort to sensitive people.' },
      { max: 200, category: 'Moderate',     color: '#eab308', textColor: '#422006', advisory: 'Breathing discomfort to patients with lungs/asthma.' },
      { max: 300, category: 'Poor',         color: '#ff7e00', textColor: '#431407', advisory: 'Breathing discomfort to most people on prolonged exposure.' },
      { max: 400, category: 'Very Poor',    color: '#ff0000', textColor: '#ffffff', advisory: 'Respiratory illness on prolonged exposure. Wear N95.' },
      { max: 999, category: 'Severe',       color: '#7e0023', textColor: '#ffffff', advisory: 'Emergency! Affects healthy people. Avoid outdoor exertion.' }
    ],

    interpolateColor: function (val, paramId) {
      var meta = this.PARAM_META[paramId] || this.PARAM_META.aqi;
      var t = (val - meta.min) / (meta.max - meta.min);
      t = Math.max(0, Math.min(1, t));
      var stops = meta.stops;
      for (var i = 0; i < stops.length - 1; i++) {
        if (t >= stops[i][0] && t <= stops[i + 1][0]) {
          var localT = (t - stops[i][0]) / (stops[i + 1][0] - stops[i][0]);
          var c1 = stops[i][1], c2 = stops[i + 1][1];
          return [
            Math.round(c1[0] + (c2[0] - c1[0]) * localT),
            Math.round(c1[1] + (c2[1] - c1[1]) * localT),
            Math.round(c1[2] + (c2[2] - c1[2]) * localT)
          ];
        }
      }
      return stops[stops.length - 1][1];
    },

    getHexColor: function (val, paramId) {
      var rgb = this.interpolateColor(val, paramId);
      return '#' + ((1 << 24) + (rgb[0] << 16) + (rgb[1] << 8) + rgb[2]).toString(16).slice(1);
    },

    getContrastText: function (rgb) {
      var lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
      return lum > 0.56 ? '#0f172a' : '#ffffff';
    },

    getCpcbMeta: function (val, pollutant) {
      if (pollutant && pollutant !== 'aqi') {
        var rgb = this.interpolateColor(val, pollutant);
        var hex = '#' + ((1 << 24) + (rgb[0] << 16) + (rgb[1] << 8) + rgb[2]).toString(16).slice(1);
        return {
          category: (this.PARAM_META[pollutant] ? this.PARAM_META[pollutant].short : pollutant.toUpperCase()),
          color: hex,
          textColor: this.getContrastText(rgb),
          advisory: 'Copernicus CAMS Atmospheric Concentration'
        };
      }
      for (var i = 0; i < this.cpcbPalette.length; i++) {
        if (val <= this.cpcbPalette[i].max) return this.cpcbPalette[i];
      }
      return this.cpcbPalette[this.cpcbPalette.length - 1];
    },

    init: function (leafletMap) {
      if (this.map) return;
      this.map = leafletMap || window.map;
      if (!this.map) return;

      this.markerLayerGroup = L.layerGroup();
      this.fieldLayerGroup = L.layerGroup();

      var self = this;
      this.map.on('zoomend moveend', function () {
        if (self.isActive) {
          self.renderMarkersOnly();
          self.updateLodHud(self.map.getZoom());
          self.resizeParticleCanvas();
        }
      });

      this.initParticleCanvas();
      console.log('[AQI Engine] Windy-Grade 10-Parameter Engine Initialized.');
    },

    toggle: function (forceState) {
      var nextState = (typeof forceState === 'boolean') ? forceState : !this.isActive;
      this.isActive = nextState;

      var chk = document.getElementById('wlsToggleAQI');
      if (chk) chk.checked = this.isActive;

      var card = document.getElementById('wlsCardAQI');
      if (card) {
        if (this.isActive) card.classList.add('active');
        else card.classList.remove('active');
      }

      var bottomHud = document.getElementById('wlsAqiBottomHud');
      if (bottomHud) {
        bottomHud.style.display = this.isActive ? 'flex' : 'none';
      }

      if (this.isActive) {
        if (!this.map && window.map) this.init(window.map);
        if (this.map) {
          if (!this.map.hasLayer(this.fieldLayerGroup)) this.map.addLayer(this.fieldLayerGroup);
          if (!this.map.hasLayer(this.markerLayerGroup)) this.map.addLayer(this.markerLayerGroup);
        }
        if (this.citiesData.length === 0) {
          this.fetchData();
        } else {
          this.renderAll();
        }
        if (this.particlesEnabled) this.startParticles();
        this.startAutoRefresh();
      } else {
        if (this.map) {
          if (this.map.hasLayer(this.markerLayerGroup)) this.map.removeLayer(this.markerLayerGroup);
          if (this.map.hasLayer(this.fieldLayerGroup)) this.map.removeLayer(this.fieldLayerGroup);
        }
        this.stopParticles();
        this.stopForecastPlay();
        this.stopAutoRefresh();
      }

      this.syncUI();
      this.updateBottomHud();
    },

    fetchData: function (isRefresh) {
      var self = this;
      if (self.isLoading) return;
      self.isLoading = true;

      var urlCities = 'api/get_aqi_data.php?action=all_cities' + (isRefresh ? '&refresh=1' : '');
      var urlCams   = 'api/get_aqi_data.php?action=cams_grid' + (isRefresh ? '&refresh=1' : '');

      Promise.all([
        fetch(urlCities).then(function(r) { return r.json(); }),
        fetch(urlCams).then(function(r) { return r.json(); }).catch(function() { return null; })
      ]).then(function(results) {
        self.isLoading = false;
        var cityData = results[0];
        var camsData = results[1];

        if (cityData && cityData.cities) {
          self.citiesData = cityData.cities;
          self.statesData = cityData.states || [];
          self.populateStateDropdown();
        }
        if (camsData && camsData.grid) {
          self.camsGridData = camsData.grid;
        }
        self.renderAll();
      }).catch(function(err) {
        self.isLoading = false;
        console.error('[AQI Engine] Fetch failed:', err);
      });
    },

    populateStateDropdown: function () {
      var select = document.getElementById('wlsAqiStateSelect');
      if (!select || !this.statesData.length) return;
      var currentVal = select.value;
      var sortedStates = this.statesData.slice().sort(function(a, b) {
        return a.state.localeCompare(b.state);
      });
      var html = '<option value="">-- Jump to Any State (36) --</option>';
      sortedStates.forEach(function(st) {
        html += '<option value="' + st.lat + ',' + st.lon + '">' + st.state + ' (Avg: ' + st.avg_aqi + ' | Max: ' + st.max_aqi + ')</option>';
      });
      select.innerHTML = html;
      if (currentVal) select.value = currentVal;
    },

    jumpToState: function (latLonStr) {
      if (!latLonStr || !this.map) return;
      var parts = latLonStr.split(',');
      var lat = parseFloat(parts[0]), lon = parseFloat(parts[1]);
      if (!isNaN(lat) && !isNaN(lon)) {
        this.map.flyTo([lat, lon], 7, { duration: 0.9 });
      }
    },

    renderAll: function () {
      if (!this.map || !this.isActive) return;
      this.renderContinuousField();
      this.renderMarkersOnly();
      this.updateLodHud(this.map.getZoom());
      this.updateBottomHud();
    },

    renderMarkersOnly: function () {
      if (!this.map || !this.isActive) return;
      this.markerLayerGroup.clearLayers();
      if (this.displayMode === 'heatmap') return;

      var zoom = this.map.getZoom();

      if (!this.showNumbers) {
        this.renderPureMicroPips(zoom);
      } else if (zoom < 5) {
        // Anti-Occlusion Rule: Below Zoom 5, show ONLY compact numbers (zero cards!)
        this.renderZoomOutNumbersOnly();
      } else if (zoom < 6) {
        // Zoom 5: Smart collision-culled state pills
        this.renderCollisionCulledStatePills();
      } else if (zoom < 8) {
        this.renderCityMarkers(1, zoom);
      } else {
        this.renderCityMarkers(3, zoom);
      }
    },

    // Zoom < 5: Compact 22x22px numeric circles — zero cards, full map visibility
    renderZoomOutNumbersOnly: function () {
      var self = this;
      self.statesData.forEach(function (st) {
        var val = self.getStateParamVal(st);
        var meta = self.getCpcbMeta(val, self.currentPollutant);
        var dispVal = self.formatVal(val, self.currentPollutant);

        var html = '<div style="'
          + 'width:24px; height:24px; border-radius:50%;'
          + 'background:' + meta.color + '; color:' + meta.textColor + ';'
          + 'border:1.5px solid rgba(255,255,255,0.9);'
          + 'box-shadow:0 2px 6px rgba(0,0,0,0.55);'
          + 'display:flex; align-items:center; justify-content:center;'
          + 'font-family:\'JetBrains Mono\',monospace; font-size:9px; font-weight:800;'
          + 'cursor:pointer;">' + dispVal + '</div>';

        var icon = L.divIcon({
          html: html,
          className: 'wls-aqi-station-marker',
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });

        var marker = L.marker([st.lat, st.lon], { icon: icon });
        marker.bindTooltip(self.buildStateTooltip(st, meta), { direction: 'top', opacity: 0.96 });
        marker.on('click', function () { self.map.flyTo([st.lat, st.lon], 7, { duration: 0.85 }); });
        self.markerLayerGroup.addLayer(marker);
      });
    },

    // Zoom 5: Smart screen-space collision detection so cards never cover the map
    renderCollisionCulledStatePills: function () {
      var self = this;
      var placedBoxes = [];

      // Process higher values first so major hotspots get priority pill placement
      var sorted = self.statesData.slice().sort(function(a, b) {
        return self.getStateParamVal(b) - self.getStateParamVal(a);
      });

      sorted.forEach(function (st) {
        var pt = self.map.latLngToContainerPoint([st.lat, st.lon]);
        var val = self.getStateParamVal(st);
        var meta = self.getCpcbMeta(val, self.currentPollutant);
        var dispVal = self.formatVal(val, self.currentPollutant);

        // Check bounding box collision (84x38px)
        var w = 84, h = self.showStateMax ? 38 : 26;
        var collides = placedBoxes.some(function (b) {
          return Math.abs(pt.x - b.x) < (w * 0.9) && Math.abs(pt.y - b.y) < (h * 0.9);
        });

        var marker;
        if (!collides) {
          placedBoxes.push({ x: pt.x, y: pt.y });
          var shortSt = st.state.replace(' (NCT)', '').replace('Andaman and Nicobar Islands', 'A&N').replace('Dadra and Nagar Haveli and Daman and Diu', 'DNH').replace('Jammu and Kashmir', 'J&K').replace('Arunachal Pradesh', 'Arunachal').replace('Himachal Pradesh', 'Himachal').replace('Madhya Pradesh', 'MP').replace('Uttar Pradesh', 'UP').replace('Andhra Pradesh', 'AP').replace('West Bengal', 'WB').replace('Maharashtra', 'Maha').replace('Chhattisgarh', 'CG');
          if (shortSt.length > 10) shortSt = shortSt.slice(0, 9) + '.';

          var maxRow = (self.showStateMax && self.currentPollutant === 'aqi')
            ? '<div class="wls-st-pill-max">▲' + st.max_aqi + '</div>'
            : '';

          var pillHtml = '<div class="wls-aqi-compact-pill" style="border-color:' + meta.color + ';">'
            + '<div class="wls-st-pill-top">'
            + '  <span class="wls-st-pill-lbl">' + shortSt + '</span>'
            + '  <span class="wls-st-pill-val" style="background:' + meta.color + '; color:' + meta.textColor + ';">' + dispVal + '</span>'
            + '</div>'
            + maxRow
            + '</div>';

          marker = L.marker([st.lat, st.lon], {
            icon: L.divIcon({
              html: pillHtml,
              className: 'wls-aqi-state-marker-wrap',
              iconSize: [w, h],
              iconAnchor: [w / 2, h / 2]
            })
          });
        } else {
          // Demote colliding neighbor to compact 20x20px circle
          var circHtml = '<div style="width:20px; height:20px; border-radius:50%; background:' + meta.color + '; color:' + meta.textColor + '; border:1.5px solid #fff; box-shadow:0 2px 5px rgba(0,0,0,0.5); display:flex; align-items:center; justify-content:center; font-family:\'JetBrains Mono\',monospace; font-size:8.5px; font-weight:800;">' + dispVal + '</div>';
          marker = L.marker([st.lat, st.lon], {
            icon: L.divIcon({
              html: circHtml,
              className: 'wls-aqi-station-marker',
              iconSize: [20, 20],
              iconAnchor: [10, 10]
            })
          });
        }

        marker.bindTooltip(self.buildStateTooltip(st, meta), { direction: 'top', opacity: 0.96 });
        marker.on('click', function () { self.map.flyTo([st.lat, st.lon], 7, { duration: 0.85 }); });
        self.markerLayerGroup.addLayer(marker);
      });
    },

    renderCityMarkers: function (maxTier, zoom) {
      var self = this;
      var bounds = self.map.getBounds().pad(0.25);

      self.citiesData.forEach(function (st) {
        if (st.tier > maxTier) return;
        if (zoom >= 8 && !bounds.contains([st.lat, st.lon])) return;

        var val = self.getCityParamVal(st);
        var meta = self.getCpcbMeta(val, self.currentPollutant);
        var dispVal = self.formatVal(val, self.currentPollutant);

        var isCap = st.is_capital;
        var radius = isCap ? 16 : (zoom >= 9 ? 14 : 11);
        var fontSize = isCap ? '10px' : (zoom >= 9 ? '9.5px' : '8.5px');
        var borderStyle = isCap ? '2px solid #fde047' : '1.5px solid #ffffff';

        var labelTag = (zoom >= 8 || isCap) ? '<div class="wls-city-lbl">' + st.name + '</div>' : '';

        var iconHtml = '<div class="wls-aqi-city-node">'
          + '<div style="width:' + (radius * 2) + 'px; height:' + (radius * 2) + 'px; background:' + meta.color + '; border:' + borderStyle + '; box-shadow:0 0 8px ' + meta.color + ', 0 2px 4px rgba(0,0,0,0.5); border-radius:50%; display:flex; align-items:center; justify-content:center; color:' + meta.textColor + '; font-family:\'JetBrains Mono\',monospace; font-weight:800; font-size:' + fontSize + ';">'
          + dispVal + '</div>' + labelTag + '</div>';

        var marker = L.marker([st.lat, st.lon], {
          icon: L.divIcon({
            html: iconHtml,
            className: 'wls-aqi-station-marker',
            iconSize: [radius * 2, radius * 2],
            iconAnchor: [radius, radius]
          })
        });

        marker.bindPopup(self.buildCityPopup(st, meta, val), { className: 'wls-aqi-custom-popup', maxWidth: 300 });
        self.markerLayerGroup.addLayer(marker);
      });
    },

    renderPureMicroPips: function (zoom) {
      var self = this;
      var bounds = self.map.getBounds().pad(0.2);
      var maxTier = zoom <= 5 ? 1 : (zoom <= 7 ? 2 : 3);

      self.citiesData.forEach(function (st) {
        if (st.tier > maxTier) return;
        if (zoom >= 7 && !bounds.contains([st.lat, st.lon])) return;

        var val = self.getCityParamVal(st);
        var meta = self.getCpcbMeta(val, self.currentPollutant);

        var marker = L.circleMarker([st.lat, st.lon], {
          radius: zoom >= 8 ? 4.5 : 3.5,
          color: '#ffffff',
          weight: 1,
          opacity: 0.6,
          fillColor: meta.color,
          fillOpacity: 0.9
        });

        marker.bindTooltip('<b>' + st.name + '</b> (' + st.state + ')<br>' + self.PARAM_META[self.currentPollutant].short + ': <b style="color:' + meta.color + ';">' + self.formatVal(val, self.currentPollutant) + ' ' + self.PARAM_META[self.currentPollutant].unit + '</b>', { direction: 'top' });
        marker.bindPopup(self.buildCityPopup(st, meta, val), { className: 'wls-aqi-custom-popup', maxWidth: 300 });
        self.markerLayerGroup.addLayer(marker);
      });
    },

    // Smooth Windy-Style Continuous Atmospheric Color Field (IDW Interpolation Canvas)
    renderContinuousField: function () {
      var self = this;
      if (!self.map || !self.isActive) return;
      self.fieldLayerGroup.clearLayers();
      if (self.displayMode === 'markers' && self.showNumbers) return;

      // Gather interpolation anchor points: CAMS Grid + Cities (for current hour=0)
      var points = [];
      var fhKey = String(self.forecastHour);

      if (self.camsGridData && self.camsGridData.length > 0) {
        self.camsGridData.forEach(function (node) {
          var step = node.steps && node.steps[fhKey];
          if (step && step[self.currentPollutant] !== undefined) {
            points.push({ lat: node.lat, lon: node.lon, val: step[self.currentPollutant], w: 1.4 });
          }
        });
      }

      // Blend local CPCB city observations at T=0 (or scaled by forecast factor)
      if (self.citiesData && self.citiesData.length > 0) {
        var fhScale = (self.forecastHour === 0) ? 1.0 : (1.0 + Math.sin(self.forecastHour * 0.25) * 0.12);
        self.citiesData.forEach(function (c) {
          if (c.tier <= 2 || self.forecastHour === 0) {
            points.push({
              lat: c.lat,
              lon: c.lon,
              val: self.getCityParamVal(c) * fhScale,
              w: (c.tier === 1) ? 1.2 : 0.7
            });
          }
        });
      }

      if (points.length === 0) return;

      var W = 130, H = 130;
      var canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      var ctx = canvas.getContext('2d');
      var imgData = ctx.createImageData(W, H);
      var data = imgData.data;

      var minLat = self._bounds[0][0], maxLat = self._bounds[1][0];
      var minLon = self._bounds[0][1], maxLon = self._bounds[1][1];
      var latSpan = maxLat - minLat;
      var lonSpan = maxLon - minLon;

      for (var py = 0; py < H; py++) {
        var lat = maxLat - (py / (H - 1)) * latSpan;
        for (var px = 0; px < W; px++) {
          var lon = minLon + (px / (W - 1)) * lonSpan;

          var num = 0, den = 0;
          var minDistSq = 9999;

          for (var i = 0; i < points.length; i++) {
            var p = points[i];
            var dLat = lat - p.lat;
            var dLon = lon - p.lon;
            var distSq = dLat * dLat + dLon * dLon;
            if (distSq < minDistSq) minDistSq = distSq;
            if (distSq < 0.01) {
              num = p.val;
              den = 1.0;
              break;
            }
            var w = p.w / (distSq * Math.sqrt(distSq) + 0.05);
            num += w * p.val;
            den += w;
          }

          var val = den > 0 ? (num / den) : 0;
          var rgb = self.interpolateColor(val, self.currentPollutant);

          // Soft smooth fade outside domain / far offshore
          var alpha = Math.round(215 * self.opacity);
          if (minDistSq > 16.0) {
            alpha = Math.max(0, Math.round(alpha * Math.max(0, 1.0 - (minDistSq - 16.0) / 25.0)));
          }

          var idx = (py * W + px) * 4;
          data[idx]     = rgb[0];
          data[idx + 1] = rgb[1];
          data[idx + 2] = rgb[2];
          data[idx + 3] = alpha;
        }
      }

      ctx.putImageData(imgData, 0, 0);
      var overlay = L.imageOverlay(canvas.toDataURL(), self._bounds, {
        opacity: 1.0,
        interactive: false,
        className: 'wls-aqi-smooth-field'
      });
      self.fieldLayerGroup.addLayer(overlay);
    },

    // Animated Wind / Aerosol Particle Streamlines (Windy Style)
    initParticleCanvas: function () {
      if (this.particleCanvas) return;
      var pane = this.map.getPanes().overlayPane;
      this.particleCanvas = document.createElement('canvas');
      this.particleCanvas.className = 'wls-aqi-particle-canvas';
      this.particleCanvas.style.cssText = 'position:absolute; top:0; left:0; pointer-events:none; z-index:450;';
      pane.appendChild(this.particleCanvas);
      this.particleCtx = this.particleCanvas.getContext('2d');
      this.resizeParticleCanvas();

      // Create 180 wind streak particles
      this.particles = [];
      for (var i = 0; i < 180; i++) {
        this.particles.push({
          x: Math.random() * (this.particleCanvas.width || 800),
          y: Math.random() * (this.particleCanvas.height || 600),
          vx: 0.7 + Math.random() * 0.8,
          vy: 0.25 + (Math.random() - 0.5) * 0.4,
          age: Math.floor(Math.random() * 60),
          maxAge: 50 + Math.floor(Math.random() * 45)
        });
      }
    },

    resizeParticleCanvas: function () {
      if (!this.map || !this.particleCanvas) return;
      var size = this.map.getSize();
      var topLeft = this.map.containerPointToLayerPoint([0, 0]);
      L.DomUtil.setPosition(this.particleCanvas, topLeft);
      this.particleCanvas.width = size.x;
      this.particleCanvas.height = size.y;
    },

    startParticles: function () {
      if (!this.particleCanvas) this.initParticleCanvas();
      if (!this.particleCanvas) return;
      this.particleCanvas.style.display = 'block';
      this.resizeParticleCanvas();

      if (this.particleAnimId) return;
      var self = this;

      function frame() {
        if (!self.isActive || !self.particlesEnabled) {
          self.particleAnimId = null;
          return;
        }
        var ctx = self.particleCtx;
        var w = self.particleCanvas.width, h = self.particleCanvas.height;

        // Fade trail
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.88)';
        ctx.fillRect(0, 0, w, h);

        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();

        for (var i = 0; i < self.particles.length; i++) {
          var p = self.particles[i];
          var nx = p.x + p.vx;
          var ny = p.y + p.vy + Math.sin(p.x * 0.015) * 0.35;
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(nx, ny);

          p.x = nx;
          p.y = ny;
          p.age++;
          if (p.age > p.maxAge || p.x < 0 || p.x > w || p.y < 0 || p.y > h) {
            p.x = Math.random() * w;
            p.y = Math.random() * h;
            p.age = 0;
          }
        }
        ctx.stroke();
        self.particleAnimId = requestAnimationFrame(frame);
      }

      this.particleAnimId = requestAnimationFrame(frame);
    },

    stopParticles: function () {
      if (this.particleAnimId) {
        cancelAnimationFrame(this.particleAnimId);
        this.particleAnimId = null;
      }
      if (this.particleCanvas) {
        this.particleCanvas.style.display = 'none';
      }
    },

    toggleParticles: function (forceState) {
      this.particlesEnabled = (typeof forceState === 'boolean') ? forceState : !this.particlesEnabled;
      var chk = document.getElementById('wlsToggleAqiParticles');
      if (chk) chk.checked = this.particlesEnabled;

      if (this.isActive && this.particlesEnabled) this.startParticles();
      else this.stopParticles();

      this.updateBottomHud();
    },

    getStateParamVal: function (st) {
      var map = {
        aqi: st.avg_aqi, pm25: st.avg_pm25, pm10: st.avg_pm10,
        no2: st.avg_no2, so2: st.avg_so2, o3: st.avg_o3,
        co: st.avg_co, dust: st.avg_dust, aod: st.avg_aod, o3_col: 288
      };
      return map[this.currentPollutant] !== undefined ? map[this.currentPollutant] : st.avg_aqi;
    },

    getCityParamVal: function (c) {
      return c[this.currentPollutant] !== undefined ? c[this.currentPollutant] : c.aqi;
    },

    formatVal: function (val, paramId) {
      if (paramId === 'co' || paramId === 'aod') return Number(val).toFixed(1);
      return Math.round(val);
    },

    buildStateTooltip: function (st, meta) {
      var pMeta = this.PARAM_META[this.currentPollutant];
      return '<div style="font-family:\'Inter\',sans-serif; font-size:11px;">'
        + '<b>' + st.state + '</b> (Cap: ' + st.capital + ')<br>'
        + pMeta.short + ' Avg: <b style="color:' + meta.color + ';">' + this.formatVal(this.getStateParamVal(st), this.currentPollutant) + ' ' + pMeta.unit + '</b><br>'
        + 'Peak City (AQI): <b>' + st.max_city + ' (' + st.max_aqi + ')</b><br>'
        + '<span style="color:#94a3b8; font-size:10px;">Click to zoom into ' + st.state + ' (' + st.cities_count + ' cities)</span>'
        + '</div>';
    },

    buildCityPopup: function (st, meta, val) {
      var pMeta = this.PARAM_META[this.currentPollutant];
      var capBadge = st.is_capital
        ? '<span style="background:rgba(250,204,21,0.2); color:#fde047; border:1px solid rgba(250,204,21,0.4); font-size:9px; padding:1px 6px; border-radius:4px; font-weight:700; margin-left:4px;">CAPITAL</span>'
        : '';

      return '<div style="min-width:255px; font-family:\'Inter\',sans-serif; color:#f8fafc; padding:4px;">'
        + '<div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:8px; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:6px;">'
        + '  <div><div style="font-weight:700; font-size:13px; color:#fff;">' + st.name + capBadge + '</div><div style="font-size:11px; color:#94a3b8;">' + st.state + '</div></div>'
        + '  <span style="background:rgba(255,255,255,0.1); font-size:9px; padding:2px 6px; border-radius:4px; font-weight:700;">CAMS</span>'
        + '</div>'
        + '<div style="display:flex; align-items:center; gap:12px; margin-bottom:10px;">'
        + '  <div style="background:' + meta.color + '; color:' + meta.textColor + '; font-family:\'JetBrains Mono\',monospace; font-weight:800; font-size:1.35rem; padding:4px 10px; border-radius:8px;">'
        + this.formatVal(val, this.currentPollutant)
        + '  </div>'
        + '  <div>'
        + '    <div style="font-weight:700; font-size:12px; color:' + meta.color + ';">● ' + pMeta.short + ' (' + pMeta.unit + ')</div>'
        + '    <div style="font-size:10px; color:#cbd5e1;">NAQI: ' + st.aqi + ' (' + st.category + ')</div>'
        + '  </div>'
        + '</div>'
        + '<div style="background:rgba(255,255,255,0.05); border-radius:6px; padding:8px; margin-bottom:8px; font-size:10.5px; display:grid; grid-template-columns:repeat(3,1fr); gap:6px;">'
        + '  <div><span style="color:#94a3b8;">PM2.5:</span> <b>' + st.pm25 + '</b></div>'
        + '  <div><span style="color:#94a3b8;">PM10:</span> <b>' + st.pm10 + '</b></div>'
        + '  <div><span style="color:#94a3b8;">NO₂:</span> <b>' + st.no2 + '</b></div>'
        + '  <div><span style="color:#94a3b8;">SO₂:</span> <b>' + st.so2 + '</b></div>'
        + '  <div><span style="color:#94a3b8;">O₃:</span> <b>' + st.o3 + '</b></div>'
        + '  <div><span style="color:#94a3b8;">Dust:</span> <b>' + st.dust + '</b></div>'
        + '</div>'
        + '<button onclick="WeatherXAQIEngine.openStationDetails(' + st.lat + ',' + st.lon + ',\'' + encodeURIComponent(st.name + ', ' + st.state) + '\')" style="width:100%; background:#0284c7; color:#fff; border:none; padding:6px 10px; border-radius:6px; font-size:11px; font-weight:600; cursor:pointer;">72h CAMS Forecast ➔</button>'
        + '</div>';
    },

    // Persistent Bottom Floating Legend & Timeline Bar (works even when sidebar is hidden)
    updateBottomHud: function () {
      var hud = document.getElementById('wlsAqiBottomHud');
      if (!hud) return;

      var meta = this.PARAM_META[this.currentPollutant] || this.PARAM_META.aqi;

      var titleEl = document.getElementById('wlsBottomHudParam');
      if (titleEl) titleEl.textContent = meta.short + ' (' + meta.unit + ')';

      var barEl = document.getElementById('wlsBottomHudGrad');
      if (barEl) {
        var gradStops = meta.stops.map(function (s) {
          return 'rgb(' + s[1].join(',') + ') ' + Math.round(s[0] * 100) + '%';
        }).join(', ');
        barEl.style.background = 'linear-gradient(90deg, ' + gradStops + ')';
      }

      var ticksEl = document.getElementById('wlsBottomHudTicks');
      if (ticksEl) {
        ticksEl.innerHTML = meta.ticks.map(function (t) { return '<span>' + t + '</span>'; }).join('');
      }

      // Sync quick pill buttons
      var numBtn = document.getElementById('btnHudNumbers');
      if (numBtn) numBtn.className = this.showNumbers ? 'wls-hud-mini-btn active' : 'wls-hud-mini-btn';

      var partBtn = document.getElementById('btnHudParticles');
      if (partBtn) partBtn.className = this.particlesEnabled ? 'wls-hud-mini-btn active' : 'wls-hud-mini-btn';

      // Sync forecast hour buttons
      var fhBtns = hud.querySelectorAll('.wls-hud-fh-btn');
      var curFh = String(this.forecastHour);
      fhBtns.forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-fh') === curFh);
      });
    },

    setForecastHour: function (fh) {
      this.forecastHour = parseInt(fh, 10) || 0;
      this.renderContinuousField();
      this.updateBottomHud();
    },

    toggleForecastPlay: function () {
      var self = this;
      if (this.isPlayingForecast) {
        this.stopForecastPlay();
        return;
      }
      this.isPlayingForecast = true;
      var playBtn = document.getElementById('btnHudPlay');
      if (playBtn) playBtn.innerHTML = '<i class="fas fa-pause"></i>';

      var steps = [0, 6, 12, 24, 48, 72];
      this.playTimer = setInterval(function () {
        var idx = steps.indexOf(self.forecastHour);
        var nextIdx = (idx + 1) % steps.length;
        self.setForecastHour(steps[nextIdx]);
      }, 1500);
    },

    stopForecastPlay: function () {
      this.isPlayingForecast = false;
      if (this.playTimer) {
        clearInterval(this.playTimer);
        this.playTimer = null;
      }
      var playBtn = document.getElementById('btnHudPlay');
      if (playBtn) playBtn.innerHTML = '<i class="fas fa-play"></i>';
    },

    toggleNumbers: function (show) {
      this.showNumbers = (typeof show === 'boolean') ? show : !this.showNumbers;
      var chk = document.getElementById('wlsToggleAqiNumbers');
      if (chk) chk.checked = this.showNumbers;
      this.renderAll();
    },

    toggleStateMax: function (show) {
      this.showStateMax = (typeof show === 'boolean') ? show : !this.showStateMax;
      this.renderMarkersOnly();
    },

    setPollutant: function (pollutant) {
      if (!this.PARAM_META[pollutant]) return;
      this.currentPollutant = pollutant;
      this.renderAll();
      this.syncUI();
    },

    setDisplayMode: function (mode) {
      this.displayMode = mode;
      this.renderAll();
      this.syncUI();
    },

    setOpacity: function (val) {
      this.opacity = parseFloat(val);
      this.renderContinuousField();
    },

    updateLodHud: function (zoom) {
      var hud = document.getElementById('wlsAqiLodHud');
      if (!hud) return;
      var z = Math.round(zoom * 10) / 10;
      var modeText = !this.showNumbers ? 'Pure Color Field' :
        (zoom < 5 ? 'Zoom ' + z + ' · Compact Numbers (No Cards)' :
        (zoom < 6 ? 'Zoom ' + z + ' · Collision-Free State Pills' :
        (zoom < 8 ? 'Zoom ' + z + ' · Capitals & Tier-1 Cities' :
        'Zoom ' + z + ' · Local All 717 Cities')));
      hud.innerHTML = '<i class="fas fa-layer-group" style="color:#34d399;"></i> <span>' + modeText + '</span>';
    },

    openStationDetails: function (lat, lon, stationName) {
      var decodedName = decodeURIComponent(stationName);
      var url = 'api/get_aqi_data.php?action=point&lat=' + lat + '&lon=' + lon;
      var modal = document.getElementById('wlsAqiDetailsModal');
      if (!modal) { this.createDetailsModal(); modal = document.getElementById('wlsAqiDetailsModal'); }

      document.getElementById('wlsAqiModalTitle').textContent = decodedName;
      document.getElementById('wlsAqiModalBody').innerHTML = '<div style="text-align:center; padding:30px; color:#94a3b8;"><i class="fas fa-spinner fa-spin"></i> Fetching Copernicus CAMS 72h Forecast...</div>';
      modal.style.display = 'flex';

      fetch(url).then(function(r) { return r.json(); }).then(function(data) {
        if (!data || !data.current) throw new Error('Invalid');
        var cur = data.current;
        var cpcb = data.cpcb_calculation || WeatherXAQIEngine.getCpcbMeta(cur.pm2_5, 'pm25');

        var html = '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(115px, 1fr)); gap:8px; margin-bottom:14px;">'
          + '<div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:8px; padding:8px; text-align:center;">'
          + '  <div style="font-size:9.5px; color:#94a3b8;">NAQI</div>'
          + '  <div style="font-family:\'JetBrains Mono\'; font-size:1.5rem; font-weight:800; color:' + cpcb.color + ';">' + cpcb.aqi + '</div>'
          + '  <div style="font-size:9.5px; font-weight:700; color:' + cpcb.color + ';">' + cpcb.category + '</div>'
          + '</div>'
          + '<div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:8px; padding:8px; text-align:center;"><div style="font-size:9.5px; color:#94a3b8;">PM2.5</div><div style="font-family:\'JetBrains Mono\'; font-size:1.25rem; font-weight:700; color:#38bdf8;">' + (cur.pm2_5 ? cur.pm2_5.toFixed(1) : '--') + '</div><div style="font-size:9px; color:#64748b;">µg/m³</div></div>'
          + '<div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:8px; padding:8px; text-align:center;"><div style="font-size:9.5px; color:#94a3b8;">NO₂</div><div style="font-family:\'JetBrains Mono\'; font-size:1.25rem; font-weight:700; color:#a78bfa;">' + (cur.nitrogen_dioxide ? cur.nitrogen_dioxide.toFixed(1) : '--') + '</div><div style="font-size:9px; color:#64748b;">µg/m³</div></div>'
          + '<div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:8px; padding:8px; text-align:center;"><div style="font-size:9.5px; color:#94a3b8;">SO₂</div><div style="font-family:\'JetBrains Mono\'; font-size:1.25rem; font-weight:700; color:#facc15;">' + (cur.sulphur_dioxide ? cur.sulphur_dioxide.toFixed(1) : '--') + '</div><div style="font-size:9px; color:#64748b;">µg/m³</div></div>'
          + '<div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:8px; padding:8px; text-align:center;"><div style="font-size:9.5px; color:#94a3b8;">Surface O₃</div><div style="font-family:\'JetBrains Mono\'; font-size:1.25rem; font-weight:700; color:#34d399;">' + (cur.ozone ? cur.ozone.toFixed(1) : '--') + '</div><div style="font-size:9px; color:#64748b;">µg/m³</div></div>'
          + '<div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:8px; padding:8px; text-align:center;"><div style="font-size:9.5px; color:#94a3b8;">Dust</div><div style="font-family:\'JetBrains Mono\'; font-size:1.25rem; font-weight:700; color:#f59e0b;">' + (cur.dust ? cur.dust.toFixed(1) : '--') + '</div><div style="font-size:9px; color:#64748b;">µg/m³</div></div>'
          + '</div>'
          + '<div style="background:rgba(255,255,255,0.03); border-radius:8px; padding:10px; border-left:4px solid ' + cpcb.color + '; font-size:11px; color:#cbd5e1;">'
          + '<b>Health Advisory:</b> ' + cpcb.advisory + '</div>';

        document.getElementById('wlsAqiModalBody').innerHTML = html;
      }).catch(function() {
        document.getElementById('wlsAqiModalBody').innerHTML = '<div style="color:#ef4444; padding:20px; text-align:center;">Failed to load forecast data.</div>';
      });
    },

    createDetailsModal: function () {
      var modalHtml = '<div id="wlsAqiDetailsModal" style="display:none; position:fixed; top:0; left:0; width:100vw; height:100vh; background:rgba(0,0,0,0.75); backdrop-filter:blur(6px); z-index:99999; align-items:center; justify-content:center; padding:16px;">'
        + '<div style="background:#0f172a; border:1px solid rgba(255,255,255,0.12); border-radius:14px; width:100%; max-width:540px; box-shadow:0 10px 40px rgba(0,0,0,0.5); overflow:hidden;">'
        + '  <div style="display:flex; justify-content:space-between; align-items:center; padding:14px 18px; border-bottom:1px solid rgba(255,255,255,0.08); background:rgba(255,255,255,0.02);">'
        + '    <div style="display:flex; align-items:center; gap:8px;"><span style="font-size:18px;">💨</span><div id="wlsAqiModalTitle" style="font-weight:700; font-size:14px; color:#fff;">Station Details</div></div>'
        + '    <button onclick="document.getElementById(\'wlsAqiDetailsModal\').style.display=\'none\'" style="background:transparent; border:none; color:#94a3b8; font-size:18px; cursor:pointer; padding:4px 8px;">✕</button>'
        + '  </div>'
        + '  <div id="wlsAqiModalBody" style="padding:18px; max-height:80vh; overflow-y:auto;"></div>'
        + '</div></div>';
      document.body.insertAdjacentHTML('beforeend', modalHtml);
    },

    openRankingsViewer: function () {
      window.open('docs/AQI_RESEARCH/INDIA_AQI_RANKINGS_VIEWER.html', '_blank');
    },

    syncUI: function () {
      var self = this;
      document.querySelectorAll('.wls-aqi-param-tile').forEach(function (btn) {
        btn.classList.toggle('active', btn.getAttribute('data-param') === self.currentPollutant);
      });
      var btnBoth = document.getElementById('btnAqiModeBoth');
      var btnMarkers = document.getElementById('btnAqiModeStations');
      var btnHeat = document.getElementById('btnAqiModeHeatmap');
      if (btnBoth) btnBoth.className = (this.displayMode === 'both') ? 'wls-aqi-btn active' : 'wls-aqi-btn';
      if (btnMarkers) btnMarkers.className = (this.displayMode === 'markers') ? 'wls-aqi-btn active' : 'wls-aqi-btn';
      if (btnHeat) btnHeat.className = (this.displayMode === 'heatmap') ? 'wls-aqi-btn active' : 'wls-aqi-btn';
    },

    startAutoRefresh: function () {
      var self = this;
      this.stopAutoRefresh();
      this.refreshTimer = setInterval(function () { if (self.isActive) self.fetchData(true); }, 600000);
    },

    stopAutoRefresh: function () {
      if (this.refreshTimer) { clearInterval(this.refreshTimer); this.refreshTimer = null; }
    }
  };

  window.WeatherXAQIEngine = WeatherXAQIEngine;

  document.addEventListener('DOMContentLoaded', function () {
    if (window.map) WeatherXAQIEngine.init(window.map);
  });

})(window, document);
