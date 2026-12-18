/**
 * js/weather_category_explorer.js
 * SWFC WeatherX — Windy-Style Side-by-Side Category Drawer & Layer Explorer
 * Positions #wlsWindySideDrawer directly beside #weatherLayersSidebar with 8 Windy Categories,
 * live keyword search, visual tile cards, and instant AQI-grade dynamic layer switching.
 */

(function (window, document) {
  'use strict';

  var WeatherCategoryExplorer = {
    isOpen: false,
    drawerSearchQuery: '',
    pinnedLayers: ['wind_field', 'temperature', 'rain_thunder', 'precip_accum', 'thunderstorms', 'clouds_total', 'waves', 'aqi', 'radar'],

    init: function () {
      var self = this;
      try {
        var savedPins = localStorage.getItem('swfc_pinned_layers_v1');
        if (savedPins) self.pinnedLayers = JSON.parse(savedPins);
      } catch (e) {}

      if (window.WeatherLayerController) {
        window.WeatherLayerController.subscribe(function () {
          self.updateTriggerBadge();
          if (self.isOpen) self.renderWindySideDrawer();
        });
      }
      this.updateTriggerBadge();
      this.renderWindySideDrawer();
    },

    toggleSideDrawer: function (forceState) {
      this.isOpen = (typeof forceState === 'boolean') ? forceState : !this.isOpen;
      var drawer = document.getElementById('wlsWindySideDrawer');
      var trig   = document.getElementById('wlsMoreLayersTrigger');
      var chev   = document.getElementById('wlsMoreLayersChevron');

      if (drawer) {
        drawer.style.display = this.isOpen ? 'flex' : 'none';
        if (this.isOpen) {
          drawer.classList.add('wls-drawer-open');
          var searchInput = document.getElementById('wlsSideDrawerSearch');
          if (searchInput) searchInput.focus();
        } else {
          drawer.classList.remove('wls-drawer-open');
        }
      }

      if (trig) trig.classList.toggle('active', this.isOpen);
      if (chev) chev.style.transform = this.isOpen ? 'rotate(180deg)' : 'rotate(0deg)';

      if (this.isOpen) {
        if (window.WeatherLayerController) window.WeatherLayerController.syncFromPriorityDOM();
        this.renderWindySideDrawer();
      }
    },

    openSideDrawer: function () {
      this.toggleSideDrawer(true);
    },

    closeSideDrawer: function () {
      this.toggleSideDrawer(false);
    },

    // Backwards-compatible alias for existing buttons
    togglePanel: function (forceState) {
      this.toggleSideDrawer(forceState);
    },

    updateTriggerBadge: function () {
      var badge = document.getElementById('wlsMoreLayersCountBadge');
      if (!badge || !window.WeatherLayerRegistry || !window.WeatherLayerController) return;
      var addCount = window.WeatherLayerRegistry.getAdditionalLayers().length;
      var actCount = window.WeatherLayerController.getActiveCount();
      badge.textContent = actCount > 0 ? (addCount + ' · ' + actCount + ' ON') : (addCount + ' Layers');
    },

    onDrawerSearch: function (val) {
      this.drawerSearchQuery = (val || '').toLowerCase().trim();
      this.renderWindySideDrawer();
    },

    togglePin: function (layerId, e) {
      if (e) e.stopPropagation();
      var idx = this.pinnedLayers.indexOf(layerId);
      if (idx === -1) this.pinnedLayers.push(layerId);
      else this.pinnedLayers.splice(idx, 1);
      try {
        localStorage.setItem('swfc_pinned_layers_v1', JSON.stringify(this.pinnedLayers));
      } catch (err) {}
      this.renderWindySideDrawer();
    },

    renderWindySideDrawer: function () {
      var container = document.getElementById('wlsSideDrawerContent');
      if (!container || !window.WeatherLayerRegistry || !window.WeatherLayerController) return;

      var reg = window.WeatherLayerRegistry;
      var ctrl = window.WeatherLayerController;
      var query = this.drawerSearchQuery;
      var self = this;

      var html = '';

      // If user is searching, render matching tiles in a unified flat search section
      if (query.length > 0) {
        var matches = reg.LAYERS.filter(function (l) {
          return l.name.toLowerCase().includes(query) ||
                 (l.description && l.description.toLowerCase().includes(query)) ||
                 (l.defaultParam && l.defaultParam.toLowerCase().includes(query)) ||
                 (l.parameters && l.parameters.some(function (p) { return p.label.toLowerCase().includes(query); }));
        });

        html += '<div class="wls-wd-cat-hdr">'
          + '<span class="wls-wd-cat-title"><i class="fas fa-search" style="color:#38bdf8; margin-right:6px;"></i> Search Results (' + matches.length + ')</span>'
          + '</div>';

        if (matches.length === 0) {
          html += '<div style="padding:24px; text-align:center; color:#94a3b8; font-size:12px;">'
            + 'No weather layers match "<b>' + query + '</b>". Try wind, temp, clouds, rain, waves, aqi...</div>';
        } else {
          html += '<div class="wls-wd-tiles-grid">';
          matches.forEach(function (layer) {
            html += self.buildTileCardHtml(layer);
          });
          html += '</div>';
        }

        container.innerHTML = html;
        return;
      }

      // Render Windy's 8 Categories
      reg.CATEGORIES.forEach(function (cat) {
        var layers = reg.getByCategory(cat.id);
        if (!layers || layers.length === 0) return;

        html += '<div class="wls-wd-cat-hdr">'
          + '<div class="wls-wd-cat-title">'
          + '<span style="margin-right:6px;">' + cat.name + '</span>'
          + '<span style="font-size:14px;">' + cat.emoji + '</span>'
          + '</div>'
          + '</div>';

        html += '<div class="wls-wd-tiles-grid">';
        layers.forEach(function (layer) {
          html += self.buildTileCardHtml(layer);
        });
        html += '</div>';
      });

      // Quick Combination Studio Presets at bottom of drawer
      html += '<div class="wls-wd-cat-hdr" style="margin-top:16px;">'
        + '<div class="wls-wd-cat-title"><i class="fas fa-sliders" style="color:#a855f7; margin-right:6px;"></i> Combination Presets 🎛️</div>'
        + '</div>';
      html += '<div class="wls-wd-presets-wrap">';
      reg.PRESETS.forEach(function (p) {
        html += '<div class="wls-wd-preset-pill" onclick="WeatherLayerController.applyPreset(\'' + p.id + '\')" title="' + p.desc + '">'
          + '<span>' + p.name + '</span>'
          + '</div>';
      });
      html += '</div>';

      container.innerHTML = html;
    },

    buildTileCardHtml: function (layer) {
      var ctrl = window.WeatherLayerController;
      var isActive = ctrl.isActive(layer.id);
      var isPinned = this.pinnedLayers.indexOf(layer.id) !== -1;
      var badgeHtml = layer.badge ? ('<span class="wls-wd-tile-badge">' + layer.badge + '</span>') : '';
      var pinHtml = '<span class="wls-wd-tile-pin ' + (isPinned ? 'pinned' : '') + '" onclick="WeatherCategoryExplorer.togglePin(\'' + layer.id + '\', event)" title="' + (isPinned ? 'Unpin' : 'Pin to Top') + '"><i class="fas fa-thumbtack"></i></span>';

      // Dynamic thumbnail class based on Windy layer swatch or category
      var bgClass = 'wls-tile-bg-' + (layer.category || 'generic') + (layer.swatchClass ? (' ' + layer.swatchClass) : '');

      return '<div class="wls-wd-tile-card ' + (isActive ? 'active' : '') + ' ' + bgClass + '" '
        + 'onclick="WeatherLayerController.selectLayer(\'' + layer.id + '\')" '
        + 'title="' + (layer.description || layer.name) + '">'
        + badgeHtml
        + pinHtml
        + '<div class="wls-wd-tile-center">'
        +   '<div class="wls-wd-tile-icon"><i class="fas ' + layer.icon + '"></i></div>'
        + '</div>'
        + '<div class="wls-wd-tile-label">' + layer.name + '</div>'
        + '</div>';
    }
  };

  window.WeatherCategoryExplorer = WeatherCategoryExplorer;
  document.addEventListener('DOMContentLoaded', function () {
    WeatherCategoryExplorer.init();
  });

})(window, document);
