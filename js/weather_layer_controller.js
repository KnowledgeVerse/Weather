/**
 * js/weather_layer_controller.js
 * SWFC WeatherX — Shared Layer Controller & Dynamic Studio Orchestrator
 * Supports Windy-style instant layer selection, dedicated sidebar controls for every layer,
 * sub-parameter switching, 717-city LOD markers, particles, and zero duplicate overlays.
 */

(function (window, document) {
  'use strict';

  var FAV_KEY = 'swfc_fav_layers_v1';
  var RECENT_KEY = 'swfc_recent_layers_v1';

  var WeatherLayerController = {
    activeState: {},       // id -> boolean
    layerParams: {},       // id -> active param string
    layerOpacity: {},      // id -> float (0.2..1.0)
    layerStatus: {},       // id -> 'idle' | 'loading' | 'loaded' | 'error'
    currentActiveLayer: null, // id of currently focused layer in dynamic sidebar
    favorites: [],
    recent: [],
    listeners: [],

    init: function () {
      try {
        this.favorites = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
        this.recent = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      } catch (e) {
        this.favorites = [];
        this.recent = [];
      }

      if (window.WeatherLayerRegistry) {
        var self = this;
        window.WeatherLayerRegistry.LAYERS.forEach(function (l) {
          if (l.defaultParam) self.layerParams[l.id] = l.defaultParam;
          self.layerOpacity[l.id] = 0.65;
          self.layerStatus[l.id] = 'idle';
        });
      }
      this.syncFromPriorityDOM();
      this.syncPriorityCheckboxes();
      this.populateDynamicStateSelect();
    },

    subscribe: function (fn) {
      if (typeof fn === 'function') this.listeners.push(fn);
    },

    emitChange: function (layerId) {
      this.listeners.forEach(function (fn) {
        try { fn(layerId); } catch (e) {}
      });
    },

    syncFromPriorityDOM: function () {
      if (!window.WeatherLayerRegistry) return;
      var self = this;
      window.WeatherLayerRegistry.LAYERS.forEach(function (l) {
        if (l.isPriority && l.priorityToggleId) {
          var el = document.getElementById(l.priorityToggleId);
          if (el) self.activeState[l.id] = !!el.checked;
        }
      });
    },

    syncPriorityCheckboxes: function () {
      if (!window.WeatherLayerRegistry) return;
      var self = this;
      var activeRainSnow = window.WeatherLayerRegistry.getByCategory('rain_snow').some(function (l) {
        return l.adapter === 'GridFieldAdapter' && self.isActive(l.id);
      });
      var activeCloudsAv = window.WeatherLayerRegistry.getByCategory('clouds_aviation').some(function (l) {
        return l.adapter === 'GridFieldAdapter' && self.isActive(l.id);
      });
      window.WeatherLayerRegistry.LAYERS.forEach(function (l) {
        var active = self.isActive(l.id);
        var cardActive = active;
        if (l.id === 'precip_accum' && activeRainSnow) cardActive = true;
        if (l.id === 'clouds_total' && activeCloudsAv) cardActive = true;
        if (l.priorityToggleId) {
          var el = document.getElementById(l.priorityToggleId);
          if (el) el.checked = cardActive;
        }
        if (l.priorityCardId) {
          var card = document.getElementById(l.priorityCardId);
          if (card) card.classList.toggle('active', cardActive);
        }
        self.activeState[l.id] = active;
      });
    },

    isActive: function (id) {
      if (id === 'lightning') {
        if (window.STATE && typeof window.STATE.lightningActive === 'boolean') return window.STATE.lightningActive;
        var tgLt = document.getElementById('wlsToggleLightning');
        if (tgLt) return !!tgLt.checked;
      }
      if (id === 'radar' || id === 'radar_imd') {
        if (window.RadarLayerEngine && typeof window.RadarLayerEngine.isActive === 'boolean') return window.RadarLayerEngine.isActive;
        var tgR = document.getElementById('wlsToggleRadar');
        if (tgR) return !!tgR.checked;
      }
      if (id === 'satellite' || id === 'satellite_vis') {
        if (window.HimawariSatelliteEngine && typeof window.HimawariSatelliteEngine.isActive === 'boolean') return window.HimawariSatelliteEngine.isActive;
        var tgS = document.getElementById('wlsToggleSatellite');
        if (tgS) return !!tgS.checked;
      }
      if (id === 'titan') {
        if (window.RadarLayerEngine && typeof window.RadarLayerEngine.titanActive === 'boolean') return window.RadarLayerEngine.titanActive;
        var tgT = document.getElementById('wlsToggleTitan');
        if (tgT) return !!tgT.checked;
      }
      if (id === 'rainfall') {
        if (window.RadarLayerEngine && typeof window.RadarLayerEngine.rainfallActive === 'boolean') return window.RadarLayerEngine.rainfallActive;
        var tgRf = document.getElementById('wlsToggleRainfall');
        if (tgRf) return !!tgRf.checked;
      }
      if (id === 'hail' || id === 'hail_guidance') {
        if (window.RadarLayerEngine && typeof window.RadarLayerEngine.hailActive === 'boolean') return window.RadarLayerEngine.hailActive;
        var tgH = document.getElementById('wlsToggleHail');
        if (tgH) return !!tgH.checked;
      }
      if (id === 'district_warnings') {
        if (window.DistrictWarningsEngine && typeof window.DistrictWarningsEngine.isActive === 'boolean') return window.DistrictWarningsEngine.isActive;
        var tgDw = document.getElementById('wlsToggleDistrictWarnings');
        if (tgDw) return !!tgDw.checked;
      }
      if (id === 'model_forecast') {
        if (window.NumericalModelEngine && typeof window.NumericalModelEngine.active === 'boolean') return window.NumericalModelEngine.active;
        var tgM = document.getElementById('wlsToggleModelForecast');
        if (tgM) return !!tgM.checked;
      }
      if (id === 'deepmind') {
        if (window.DeepMindWeatherLabEngine && typeof window.DeepMindWeatherLabEngine.active === 'boolean') return window.DeepMindWeatherLabEngine.active;
        var tgDm = document.getElementById('wlsToggleDeepMind');
        if (tgDm) return !!tgDm.checked;
      }
      if (id === 'aqi') {
        if (window.WeatherXAQIEngine && typeof window.WeatherXAQIEngine.isActive === 'boolean') return window.WeatherXAQIEngine.isActive;
        var tgAqi = document.getElementById('wlsToggleAQI');
        if (tgAqi) return !!tgAqi.checked;
      }
      return !!this.activeState[id];
    },

    /**
     * Primary action when user clicks a tile in Windy side drawer or Priority Card
     * Supports two-way click-to-toggle: Selection (when inactive) & Deselection (when active)
     */
    selectLayer: function (id, param, forceState) {
      var layer = window.WeatherLayerRegistry ? window.WeatherLayerRegistry.getLayer(id) : null;
      if (!layer) return;

      var currentlyActive = this.isActive(id);

      // Deselect only if explicitly forced false, or if toggled without forceState while already active
      if (forceState === false || (forceState === undefined && currentlyActive)) {
        this.deactivate(id);
        if (this.currentActiveLayer === id) {
          this.currentActiveLayer = null;
          var secDyn = document.getElementById('wlsDynamicLayerSection');
          if (secDyn) secDyn.style.display = 'none';
        }
        this.syncPriorityCheckboxes();
        this.emitChange(id);
        return;
      }

      // ── SMART MUTEX ENGINE: Single Continuous Field Rule ──
      var isCont = (layer.adapter === 'GridFieldAdapter' || layer.id === 'aqi');
      if (isCont && window.WeatherLayerRegistry) {
        var self = this;
        window.WeatherLayerRegistry.LAYERS.forEach(function (cfLayer) {
          var cfId = cfLayer.id;
          if (cfId !== id && (cfLayer.adapter === 'GridFieldAdapter' || cfId === 'aqi') && self.isActive(cfId)) {
            self.deactivate(cfId);
            if (cfId === 'aqi' && typeof toggleSidebarAQILayer === 'function') {
              toggleSidebarAQILayer(false);
            }
          }
        });
        if (id !== 'aqi' && window.WeatherXAQIEngine && window.WeatherXAQIEngine.isActive) {
          if (typeof toggleSidebarAQILayer === 'function') toggleSidebarAQILayer(false);
          else window.WeatherXAQIEngine.toggle(false);
        }
      }

      // ── SELECTION FLOW: Activate layer ──
      this.currentActiveLayer = id;
      this.pushRecent(id);

      // 1. Existing Legacy Priority Layers handling
      if (layer.adapter === 'ExistingEngineAdapter') {
        if (typeof window.selectSidebarWeatherMode === 'function') {
          if (id === 'lightning') window.selectSidebarWeatherMode('lightning');
          else if (id === 'satellite') window.selectSidebarWeatherMode('satellite');
          else if (id === 'radar') window.selectSidebarWeatherMode('radar');
          else if (id === 'model_forecast') window.selectSidebarWeatherMode('model_forecast');
          else if (id === 'deepmind') window.selectSidebarWeatherMode('deepmind');
          else if (id === 'aqi') window.selectSidebarWeatherMode('aqi');
          else if (id === 'explorer_3d' && typeof window.toggle3DExploreDrawer === 'function') {
            window.toggle3DExploreDrawer(true);
          }
        }
        this.activate(id);
        this.syncPriorityCheckboxes();
        this.emitChange(id);
        return;
      }

      // 2. Dynamic Meteorological / Marine / Environmental Layers (including 6 Priority Category Cards)
      var activeP = param || this.layerParams[id] || layer.defaultParam;
      this.layerParams[id] = activeP;

      // Update dedicated dynamic sidebar section and activate
      this.showDynamicLayerSection(layer, activeP);

      // Activate grid renderer
      this.activate(id);
      this.syncPriorityCheckboxes();
      this.emitChange(id);
    },

    activateLayer: function (id, param) {
      return this.selectLayer(id, param, true);
    },

    togglePriorityCategory: function (id, forceState) {
      var self = this;
      if (id === 'precip_accum' || id === 'clouds_total') {
        var catId = (id === 'precip_accum') ? 'rain_snow' : 'clouds_aviation';
        var catLayers = window.WeatherLayerRegistry ? window.WeatherLayerRegistry.getByCategory(catId) : [];
        var activeSub = catLayers.find(function (l) { return l.adapter === 'GridFieldAdapter' && self.isActive(l.id); });
        if (forceState === false || (forceState === undefined && activeSub)) {
          if (activeSub) this.selectLayer(activeSub.id, null, false);
          return;
        }
        this.selectLayer(activeSub ? activeSub.id : id, null, true);
        return;
      }
      var currentlyActive = this.isActive(id);
      var next = (typeof forceState === 'boolean') ? forceState : !currentlyActive;
      if (next) {
        this.selectLayer(id, null, true);
      } else {
        this.deactivate(id);
        if (this.currentActiveLayer === id) {
          this.currentActiveLayer = null;
          var secDyn = document.getElementById('wlsDynamicLayerSection');
          if (secDyn) secDyn.style.display = 'none';
        }
        this.syncPriorityCheckboxes();
        this.emitChange(id);
      }
    },

    onAqiActivated: function () {
      this.activeState['aqi'] = true;
      var self = this;
      var hadCurrent = false;
      if (window.WeatherLayerRegistry) {
        window.WeatherLayerRegistry.LAYERS.forEach(function (cfLayer) {
          if (cfLayer.adapter === 'GridFieldAdapter' && self.isActive(cfLayer.id)) {
            self.deactivate(cfLayer.id);
            if (self.currentActiveLayer === cfLayer.id) hadCurrent = true;
          }
        });
      }
      if (hadCurrent) {
        this.currentActiveLayer = null;
        var secDyn = document.getElementById('wlsDynamicLayerSection');
        if (secDyn) secDyn.style.display = 'none';
      }
      this.syncPriorityCheckboxes();
      this.emitChange('aqi');
    },

    showDynamicLayerSection: function (layer, activeParam) {
      var sec = document.getElementById('wlsDynamicLayerSection');
      if (!sec) return;

      // Switch sidebar view to dynamic
      if (typeof window.selectSidebarWeatherMode === 'function') {
        window.selectSidebarWeatherMode('dynamic');
      } else {
        sec.style.display = 'flex';
      }

      // Header icon and labels
      var titleEl = document.getElementById('wlsDynamicLayerTitle');
      var iconEl  = document.getElementById('wlsDynamicLayerIcon');
      var badgeEl = document.getElementById('wlsDynamicLayerBadge');
      if (titleEl) titleEl.textContent = layer.name;
      if (iconEl)  iconEl.className = 'fas ' + layer.icon;
      if (badgeEl) badgeEl.textContent = layer.provider || 'Live Grid';

      // Status LOD HUD
      var lodHud = document.getElementById('wlsDynamicLodHud');
      if (lodHud) {
        var paramName = activeParam;
        if (layer.parameters) {
          var foundP = layer.parameters.find(function (p) { return p.id === activeParam; });
          if (foundP) paramName = foundP.label;
        }
        lodHud.innerHTML = '<i class="fas fa-layer-group" style="color:#38bdf8; margin-right:4px;"></i>'
          + '<span>Pan-India 717 Cities · Active: <b>' + paramName + '</b></span>';
      }

      // Sub-parameters & Category Quick-Layer Switcher (Windy Rain/Snow & Clouds/Aviation parity)
      var subParamsContainer = document.getElementById('wlsDynamicSubParams');
      if (subParamsContainer) {
        var html = '';
        if ((layer.category === 'rain_snow' || layer.category === 'clouds_aviation') && window.WeatherLayerRegistry) {
          var siblings = window.WeatherLayerRegistry.getByCategory(layer.category);
          var catTitle = layer.category === 'rain_snow' ? '💧 Rain & Snow Layers (6):' : '✈️ Clouds & Aviation Layers (14):';
          html += '<div style="font-size:10px; font-weight:800; color:#38bdf8; margin-bottom:5px; text-transform:uppercase; letter-spacing:0.04em;">' + catTitle + '</div>'
            + '<div style="display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:5px; margin-bottom:10px;">';
          siblings.forEach(function (sib) {
            var isSibCur = (sib.id === layer.id);
            var sibBadge = sib.badge ? (' <span style="background:#dc2626;color:#fff;font-size:7.5px;padding:0 3px;border-radius:3px;font-weight:900;">' + sib.badge + '</span>') : '';
            html += '<button type="button" class="wls-dynamic-param-btn ' + (isSibCur ? 'active' : '') + '" '
              + 'style="display:flex;align-items:center;gap:5px;justify-content:flex-start;text-align:left;padding:5px 7px;font-size:10.5px;" '
              + 'onclick="WeatherLayerController.selectLayer(\'' + sib.id + '\', null, true)" title="' + (sib.description || sib.name) + '">'
              + '<i class="fas ' + sib.icon + '" style="width:12px;text-align:center;color:' + (isSibCur ? '#0f172a' : (sib.accentColor || '#38bdf8')) + ';"></i>'
              + '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;">' + sib.name + '</span>' + sibBadge + '</button>';
          });
          html += '</div>';
        }
        if (layer.parameters && layer.parameters.length > 1) {
          var subHeading = layer.windyLevelMode === 'flightLevel' ? 'Flight Level / Altitude:' : (layer.windyHorizonMode ? 'Accumulation Window:' : 'Parameters:');
          html += '<div style="font-size:10.5px; font-weight:700; color:#94a3b8; margin-bottom:4px; text-transform:uppercase; letter-spacing:0.04em;">' + subHeading + '</div>'
            + '<div style="display:flex; flex-wrap:wrap; gap:6px;">';
          layer.parameters.forEach(function (p) {
            var isCur = (p.id === activeParam);
            html += '<button type="button" class="wls-dynamic-param-btn ' + (isCur ? 'active' : '') + '" '
              + 'onclick="WeatherLayerController.setParameter(\'' + layer.id + '\', \'' + p.id + '\')">'
              + p.label + '</button>';
          });
          html += '</div>';
        }
        if (html) {
          subParamsContainer.innerHTML = html;
          subParamsContainer.style.display = 'block';
        } else {
          subParamsContainer.innerHTML = '';
          subParamsContainer.style.display = 'none';
        }
      }

      // Sync Contextual Aviation Flight-Level Slider & Horizon Strip in Bottom HUD
      this.syncAviationAndHorizonControls(layer, activeParam);

      // Render Dynamic Scale Bar
      this.updateDynamicScaleBar(activeParam);
    },

    syncAviationAndHorizonControls: function (layer, activeParam) {
      var flBar = document.getElementById('wlsIntelFlBar');
      var flRow = document.getElementById('wlsIntelFlPills');
      var hzBar = document.getElementById('wlsIntelHorizonBar');
      var hzRow = document.getElementById('wlsIntelHorizonPills');
      if (flBar && flRow) {
        if (layer && layer.windyLevelMode === 'flightLevel' && layer.parameters && layer.parameters.length > 1) {
          flBar.style.display = 'flex';
          flRow.innerHTML = layer.parameters.map(function (p) {
            var act = p.id === activeParam;
            return '<button type="button" class="wls-intel-fh-btn ' + (act ? 'active' : '') + '" onclick="WeatherLayerController.setParameter(\'' + layer.id + '\', \'' + p.id + '\')">' + (p.fl || p.label) + '</button>';
          }).join('');
        } else {
          flBar.style.display = 'none';
        }
      }
      if (hzBar && hzRow) {
        if (layer && layer.windyHorizonMode && layer.parameters && layer.parameters.length > 1) {
          hzBar.style.display = 'flex';
          hzRow.innerHTML = layer.parameters.map(function (p) {
            var act = p.id === activeParam;
            return '<button type="button" class="wls-intel-fh-btn ' + (act ? 'active' : '') + '" onclick="WeatherLayerController.setParameter(\'' + layer.id + '\', \'' + p.id + '\')">' + p.label + '</button>';
          }).join('');
        } else {
          hzBar.style.display = 'none';
        }
      }
    },

    updateDynamicScaleBar: function (param) {
      var scaleEl = document.getElementById('wlsDynamicLegendScale');
      if (!scaleEl || !window.WeatherGridRenderer) return;
      var scale = window.WeatherGridRenderer.getScaleInfo(param);
      if (scale && scale.discreteSegments) {
        var segs = scale.discreteSegments.filter(function (s) { return s.color !== 'transparent'; });
        scaleEl.style.background = 'linear-gradient(90deg, ' + segs.map(function (s) { return s.color; }).join(', ') + ')';
        return;
      }
      if (scale && scale.stops) {
        scaleEl.style.background = 'linear-gradient(90deg, ' + scale.stops.map(function (s) {
          return 'rgb(' + s[1].join(',') + ') ' + Math.round(s[0] * 100) + '%';
        }).join(', ') + ')';
        return;
      }

      var colorRamps = {
        temp_2m:   ['#313695', '#4575b4', '#74add1', '#e0f3f8', '#fee090', '#fdae61', '#f46d43', '#d73027', '#a50026'],
        wind_10m:  ['#0000ff', '#00ffff', '#00ff00', '#ffff00', '#ff7f00', '#ff0000', '#ff00ff']
      };
      var colors = colorRamps[param] || colorRamps.wind_10m;
      scaleEl.style.background = 'linear-gradient(90deg, ' + colors.join(', ') + ')';
    },

    populateDynamicStateSelect: function () {
      var sel = document.getElementById('wlsDynamicStateSelect');
      if (!sel) return;

      var states = [
        "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Delhi",
        "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand",
        "Karnataka", "Kerala", "Ladakh", "Madhya Pradesh", "Maharashtra", "Manipur",
        "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim",
        "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
        "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu",
        "Lakshadweep", "Puducherry"
      ];

      var html = '<option value="">-- Jump to Any State / UT (36) --</option>';
      states.forEach(function (s) {
        html += '<option value="' + s + '">' + s + '</option>';
      });
      sel.innerHTML = html;
    },

    jumpToState: function (stateName) {
      if (!stateName || !window.WeatherGridRenderer) return;
      var master = window.WeatherGridRenderer.statesMaster || {};
      var st = master[stateName];
      if (st && window.map) {
        window.map.flyTo([st.lat, st.lon], 7, { animate: true, duration: 1.2 });
      }
    },

    toggleNumbers: function (checked) {
      if (window.WeatherGridRenderer) window.WeatherGridRenderer.toggleNumbers(checked);
    },

    toggleParticles: function (checked) {
      if (window.WeatherGridRenderer) window.WeatherGridRenderer.toggleParticles(checked);
    },

    setDisplayMode: function (mode) {
      if (window.WeatherGridRenderer) window.WeatherGridRenderer.setDisplayMode(mode);
    },

    toggle: function (id, forceState) {
      var next = (typeof forceState === 'boolean') ? forceState : !this.isActive(id);
      if (next) return this.activate(id);
      return this.deactivate(id);
    },

    activate: function (id) {
      var layer = window.WeatherLayerRegistry ? window.WeatherLayerRegistry.getLayer(id) : null;
      if (!layer) return;

      this.activeState[id] = true;
      this.pushRecent(id);

      if (layer.adapter === 'ExistingEngineAdapter') {
        this.controlExistingPriorityLayer(id, true);
        this.layerStatus[id] = 'loaded';
        this.syncPriorityCheckboxes();
      this.emitChange(id);
        return;
      }

      if (layer.adapter === 'GridFieldAdapter' && window.WeatherGridRenderer) {
        var self = this;
        var param = this.layerParams[id] || layer.defaultParam;
        var op = this.layerOpacity[id] || 0.65;
        var isMarine = !!layer.isMarine;

        this.layerStatus[id] = 'loading';
        this.syncPriorityCheckboxes();
      this.emitChange(id);

        window.WeatherGridRenderer.renderGridLayer(id, param, op, isMarine)
          .then(function () {
            self.layerStatus[id] = 'loaded';
            self.emitChange(id);
          })
          .catch(function () {
            self.layerStatus[id] = 'error';
            self.emitChange(id);
          });
        return;
      }

      if (layer.adapter === 'FloodGaugeAdapter' && window.WeatherGridRenderer) {
        var self2 = this;
        this.layerStatus[id] = 'loading';
        this.syncPriorityCheckboxes();
      this.emitChange(id);
        window.WeatherGridRenderer.renderFloodGauges()
          .then(function () {
            self2.layerStatus[id] = 'loaded';
            self2.emitChange(id);
          })
          .catch(function () {
            self2.layerStatus[id] = 'error';
            self2.emitChange(id);
          });
      }
    },

    deactivate: function (id) {
      var layer = window.WeatherLayerRegistry ? window.WeatherLayerRegistry.getLayer(id) : null;
      if (!layer) return;

      this.activeState[id] = false;
      this.layerStatus[id] = 'idle';

      if (layer.adapter === 'ExistingEngineAdapter') {
        this.controlExistingPriorityLayer(id, false);
      } else if (layer.adapter === 'GridFieldAdapter' && window.WeatherGridRenderer) {
        window.WeatherGridRenderer.removeGridLayer(id);
      } else if (layer.adapter === 'FloodGaugeAdapter' && window.WeatherGridRenderer) {
        window.WeatherGridRenderer.removeFloodGauges();
      }

      this.syncPriorityCheckboxes();
      this.emitChange(id);
    },

    controlExistingPriorityLayer: function (id, state) {
      switch (id) {
        case 'lightning':
          if (typeof toggleSidebarLightningLayer === 'function') toggleSidebarLightningLayer(state);
          break;
        case 'titan':
          if (typeof toggleSidebarTitanLayer === 'function') toggleSidebarTitanLayer(state);
          break;
        case 'rainfall':
          if (typeof toggleSidebarRainfallLayer === 'function') toggleSidebarRainfallLayer(state);
          break;
        case 'radar':
          if (typeof toggleSidebarRadarLayer === 'function') toggleSidebarRadarLayer(state);
          break;
        case 'satellite':
          if (typeof toggleSidebarSatelliteLayer === 'function') toggleSidebarSatelliteLayer(state);
          break;
        case 'hail':
          if (typeof toggleSidebarHailLayer === 'function') toggleSidebarHailLayer(state);
          break;
        case 'district_warnings':
          if (typeof toggleSidebarDistrictWarnings === 'function') toggleSidebarDistrictWarnings(state);
          break;
        case 'model_forecast':
          if (typeof toggleSidebarModelLayer === 'function') toggleSidebarModelLayer(state);
          break;
        case 'deepmind':
          if (typeof toggleSidebarDeepMindLayer === 'function') toggleSidebarDeepMindLayer(state);
          break;
        case 'aqi':
          if (typeof toggleSidebarAQILayer === 'function') toggleSidebarAQILayer(state);
          break;
        case 'explorer_3d':
          if (typeof toggle3DExploreDrawer === 'function') toggle3DExploreDrawer(state);
          break;
      }
    },

    setParameter: function (id, param) {
      this.layerParams[id] = param;
      var layer = window.WeatherLayerRegistry ? window.WeatherLayerRegistry.getLayer(id) : null;
      if (layer) {
        this.showDynamicLayerSection(layer, param);
      }
      if (this.isActive(id) && window.WeatherGridRenderer) {
        var op = this.layerOpacity[id] || 0.65;
        var isMarine = layer ? !!layer.isMarine : false;
        window.WeatherGridRenderer.renderGridLayer(id, param, op, isMarine);
      }
      this.syncPriorityCheckboxes();
      this.emitChange(id);
    },

    setOpacity: function (val) {
      var op = parseFloat(val);
      var id = this.currentActiveLayer;
      if (!id) return;
      this.layerOpacity[id] = op;
      if (this.isActive(id) && window.WeatherGridRenderer) {
        var param = this.layerParams[id];
        var layer = window.WeatherLayerRegistry ? window.WeatherLayerRegistry.getLayer(id) : null;
        var isMarine = layer ? !!layer.isMarine : false;
        window.WeatherGridRenderer.renderGridLayer(id, param, op, isMarine);
      }
    },

    toggleFavorite: function (id) {
      var idx = this.favorites.indexOf(id);
      if (idx === -1) this.favorites.push(id);
      else this.favorites.splice(idx, 1);
      try { localStorage.setItem(FAV_KEY, JSON.stringify(this.favorites)); } catch (e) {}
      this.syncPriorityCheckboxes();
      this.emitChange(id);
    },

    pushRecent: function (id) {
      this.recent = this.recent.filter(function (x) { return x !== id; });
      this.recent.unshift(id);
      if (this.recent.length > 6) this.recent.pop();
      try { localStorage.setItem(RECENT_KEY, JSON.stringify(this.recent)); } catch (e) {}
    },

    applyPreset: function (presetId) {
      if (!window.WeatherLayerRegistry) return;
      var preset = window.WeatherLayerRegistry.PRESETS.find(function (p) { return p.id === presetId; });
      if (!preset) return;

      var self = this;
      // Turn off all active Grid/Flood layers first to prevent clutter
      window.WeatherLayerRegistry.LAYERS.forEach(function (l) {
        if (!l.isPriority && self.isActive(l.id)) self.deactivate(l.id);
      });

      preset.layers.forEach(function (lid) {
        self.activate(lid);
      });

      // Focus on first layer of preset
      if (preset.layers.length > 0) {
        this.selectLayer(preset.layers[0]);
      }
    },

    getActiveCount: function () {
      this.syncFromPriorityDOM();
      if (!window.WeatherLayerRegistry) return 0;
      var self = this;
      return window.WeatherLayerRegistry.LAYERS.filter(function (l) {
        return self.isActive(l.id);
      }).length;
    }
  };

  window.WeatherLayerController = WeatherLayerController;
  document.addEventListener('DOMContentLoaded', function () {
    WeatherLayerController.init();
  });

})(window, document);
