/**
 * analysis/analysis_engine.js
 * SWFC WeatherX — Dedicated Meteorological & Sounding Analysis Engine
 */

(function (window, document) {
  'use strict';

  var CITIES = [
    { name: 'New Delhi (NCR)', lat: 28.6139, lon: 77.2090 },
    { name: 'Patna (Bihar)', lat: 25.5941, lon: 85.1376 },
    { name: 'Gaya (Bihar)', lat: 24.7955, lon: 85.0002 },
    { name: 'Bhagalpur (Bihar)', lat: 25.2425, lon: 86.9842 },
    { name: 'Muzaffarpur (Bihar)', lat: 26.1209, lon: 85.3647 },
    { name: 'Kolkata (West Bengal)', lat: 22.5726, lon: 88.3639 },
    { name: 'Mumbai (Maharashtra)', lat: 19.0760, lon: 72.8777 },
    { name: 'Pune (Maharashtra)', lat: 18.5204, lon: 73.8567 },
    { name: 'Bengaluru (Karnataka)', lat: 12.9716, lon: 77.5946 },
    { name: 'Chennai (Tamil Nadu)', lat: 13.0827, lon: 80.2707 },
    { name: 'Hyderabad (Telangana)', lat: 17.3850, lon: 78.4867 },
    { name: 'Lucknow (Uttar Pradesh)', lat: 26.8467, lon: 80.9462 },
    { name: 'Varanasi (Uttar Pradesh)', lat: 25.3176, lon: 82.9739 },
    { name: 'Jaipur (Rajasthan)', lat: 26.9124, lon: 75.7873 },
    { name: 'Ahmedabad (Gujarat)', lat: 23.0225, lon: 72.5714 },
    { name: 'Bhopal (Madhya Pradesh)', lat: 23.2599, lon: 77.4126 },
    { name: 'Bhubaneswar (Odisha)', lat: 20.2961, lon: 85.8245 },
    { name: 'Guwahati (Assam)', lat: 26.1445, lon: 91.7362 },
    { name: 'Ranchi (Jharkhand)', lat: 23.3441, lon: 85.3096 },
    { name: 'Dehradun (Uttarakhand)', lat: 30.3165, lon: 78.0322 },
    { name: 'Shimla (Himachal Pradesh)', lat: 31.1048, lon: 77.1734 },
    { name: 'Srinagar (J&K)', lat: 34.0837, lon: 74.7973 }
  ];

  var meteoChart = null;
  var windChart = null;
  var pressureChart = null;
  var cachedHourly = null;

  function init() {
    populateCityDropdown();
    var select = document.getElementById('citySelect');
    if (select) {
      select.addEventListener('change', function () {
        var idx = parseInt(this.value, 10);
        if (CITIES[idx]) {
          document.getElementById('inputLat').value = CITIES[idx].lat;
          document.getElementById('inputLon').value = CITIES[idx].lon;
          fetchAnalysisData(CITIES[idx].lat, CITIES[idx].lon, CITIES[idx].name);
        }
      });
    }

    var btn = document.getElementById('btnFetchCoord');
    if (btn) {
      btn.addEventListener('click', function () {
        var lat = parseFloat(document.getElementById('inputLat').value);
        var lon = parseFloat(document.getElementById('inputLon').value);
        if (!isNaN(lat) && !isNaN(lon)) {
          fetchAnalysisData(lat, lon, lat.toFixed(2) + '°N, ' + lon.toFixed(2) + '°E');
        }
      });
    }

    // Default load: New Delhi
    fetchAnalysisData(CITIES[0].lat, CITIES[0].lon, CITIES[0].name);
  }

  function populateCityDropdown() {
    var sel = document.getElementById('citySelect');
    if (!sel) return;
    sel.innerHTML = CITIES.map(function (c, i) {
      return '<option value="' + i + '">' + c.name + '</option>';
    }).join('');
  }

  function fetchAnalysisData(lat, lon, label) {
    document.getElementById('displayLocation').textContent = label;
    document.getElementById('displayCoords').textContent = lat.toFixed(4) + '°N, ' + lon.toFixed(4) + '°E';

    // 1. Fetch Timeseries
    fetch('../api/weather_intel_relay.php?action=timeseries&lat=' + lat + '&lon=' + lon)
      .then(function (r) { return r.json(); })
      .then(function (json) {
        if (json && json.hourly) {
          cachedHourly = json.hourly;
          renderMetricsSummary(json.hourly);
          renderMeteogramChart(json.hourly);
          renderWindChart(json.hourly);
          renderPressureChart(json.hourly);
          renderDataTable(json.hourly);
        }
      })
      .catch(function (err) {
        console.error('Timeseries fetch failed:', err);
      });

    // 2. Fetch Vertical Sounding
    fetch('../api/weather_intel_relay.php?action=sounding&lat=' + lat + '&lon=' + lon)
      .then(function (r) { return r.json(); })
      .then(function (json) {
        if (json && (json.sounding || json.hourly)) {
          renderSoundingProfile(json);
        }
      })
      .catch(function (err) {
        console.error('Sounding fetch failed:', err);
      });
  }

  function renderMetricsSummary(h) {
    var curTemp = h.temperature_2m ? h.temperature_2m[0] : '--';
    var curDew = h.dew_point_2m ? h.dew_point_2m[0] : '--';
    var curWind = h.wind_speed_10m ? h.wind_speed_10m[0] : '--';
    var curGust = h.wind_gusts_10m ? h.wind_gusts_10m[0] : '--';
    var curPress = h.surface_pressure ? h.surface_pressure[0] : '--';
    var curRh = h.relative_humidity_2m ? h.relative_humidity_2m[0] : '--';
    var curCape = h.cape ? h.cape[0] : '--';
    var curVis = h.visibility ? (h.visibility[0] / 1000).toFixed(1) : '--';

    document.getElementById('valTemp').textContent = curTemp + '°C';
    document.getElementById('subTemp').textContent = 'Dew Point: ' + curDew + '°C | RH: ' + curRh + '%';

    document.getElementById('valWind').textContent = curWind + ' km/h';
    document.getElementById('subWind').textContent = 'Gusts: ' + curGust + ' km/h (10m)';

    document.getElementById('valPressure').textContent = curPress + ' hPa';
    document.getElementById('subPressure').textContent = 'Surface Isobaric Station Pressure';

    document.getElementById('valInstability').textContent = (curCape !== null ? curCape : '0') + ' J/kg';
    document.getElementById('subInstability').textContent = (curCape > 1000 ? 'Moderate Convective' : 'Stable Air') + ' | Vis: ' + curVis + ' km';
  }

  function renderMeteogramChart(h) {
    var ctx = document.getElementById('chartMeteogram');
    if (!ctx) return;
    var labels = (h.time || []).slice(0, 48).map(function (t) {
      var d = new Date(t);
      return d.toLocaleDateString('en-IN', { weekday: 'short' }) + ' ' + d.getHours() + ':00';
    });

    if (meteoChart) meteoChart.destroy();
    meteoChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Air Temp (°C)',
            data: (h.temperature_2m || []).slice(0, 48),
            borderColor: '#f97316',
            backgroundColor: 'rgba(249, 115, 22, 0.1)',
            borderWidth: 2.5,
            yAxisID: 'yTemp',
            tension: 0.3,
            fill: true
          },
          {
            label: 'Dew Point (°C)',
            data: (h.dew_point_2m || []).slice(0, 48),
            borderColor: '#38bdf8',
            borderWidth: 1.8,
            borderDash: [5, 4],
            yAxisID: 'yTemp',
            tension: 0.3
          },
          {
            label: 'Hourly Rain (mm)',
            data: (h.precipitation || []).slice(0, 48),
            type: 'bar',
            backgroundColor: 'rgba(56, 189, 248, 0.6)',
            borderColor: '#0284c7',
            yAxisID: 'yRain'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { labels: { color: '#cbd5e1', font: { size: 11, weight: 600 } } }
        },
        scales: {
          x: { ticks: { color: '#94a3b8', maxTicksLimit: 12 }, grid: { color: 'rgba(255,255,255,0.05)' } },
          yTemp: {
            type: 'linear',
            position: 'left',
            title: { display: true, text: 'Temperature (°C)', color: '#f97316' },
            ticks: { color: '#f97316' },
            grid: { color: 'rgba(255,255,255,0.06)' }
          },
          yRain: {
            type: 'linear',
            position: 'right',
            title: { display: true, text: 'Precipitation (mm)', color: '#38bdf8' },
            ticks: { color: '#38bdf8', beginAtZero: true },
            grid: { display: false }
          }
        }
      }
    });
  }

  function renderWindChart(h) {
    var ctx = document.getElementById('chartWind');
    if (!ctx) return;
    var labels = (h.time || []).slice(0, 48).map(function (t) {
      var d = new Date(t);
      return d.getHours() + ':00';
    });

    if (windChart) windChart.destroy();
    windChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Wind Gusts (km/h)',
            data: (h.wind_gusts_10m || []).slice(0, 48),
            borderColor: '#f43f5e',
            backgroundColor: 'rgba(244, 63, 94, 0.08)',
            borderWidth: 2,
            tension: 0.3,
            fill: true
          },
          {
            label: '10m Speed (km/h)',
            data: (h.wind_speed_10m || []).slice(0, 48),
            borderColor: '#10b981',
            borderWidth: 2.2,
            tension: 0.3
          },
          {
            label: '80m Wind (km/h)',
            data: (h.wind_speed_80m || []).slice(0, 48),
            borderColor: '#38bdf8',
            borderWidth: 1.5,
            borderDash: [4, 4],
            tension: 0.3
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#cbd5e1' } } },
        scales: {
          x: { ticks: { color: '#94a3b8', maxTicksLimit: 12 }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.06)' } }
        }
      }
    });
  }

  function renderPressureChart(h) {
    var ctx = document.getElementById('chartPressure');
    if (!ctx) return;
    var labels = (h.time || []).slice(0, 48).map(function (t) {
      var d = new Date(t);
      return d.getHours() + ':00';
    });

    if (pressureChart) pressureChart.destroy();
    pressureChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Surface Pressure MSLP (hPa)',
            data: (h.surface_pressure || []).slice(0, 48),
            borderColor: '#c084fc',
            backgroundColor: 'rgba(192, 132, 252, 0.1)',
            borderWidth: 2.2,
            tension: 0.3,
            fill: true
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#cbd5e1' } } },
        scales: {
          x: { ticks: { color: '#94a3b8', maxTicksLimit: 12 }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { ticks: { color: '#c084fc' }, grid: { color: 'rgba(255,255,255,0.06)' } }
        }
      }
    });
  }

  function renderSoundingProfile(json) {
    var container = document.getElementById('soundingProfileContainer');
    if (!container) return;

    var rows = [];
    if (json.sounding && Array.isArray(json.sounding)) {
      rows = json.sounding;
    } else if (json.hourly) {
      var levels = [1000, 925, 850, 700, 500, 300, 250, 200];
      levels.forEach(function (p) {
        var tKey = 'temperature_' + p + 'hPa';
        var wKey = 'wind_speed_' + p + 'hPa';
        var rhKey = 'relative_humidity_' + p + 'hPa';
        var tVal = json.hourly[tKey] ? json.hourly[tKey][0] : null;
        var wVal = json.hourly[wKey] ? json.hourly[wKey][0] : null;
        var rhVal = json.hourly[rhKey] ? json.hourly[rhKey][0] : null;
        if (tVal !== null) {
          // Approx dew point from T and RH
          var dew = (rhVal !== null) ? round(tVal - ((100 - rhVal) / 5), 1) : '--';
          rows.push({ pressure: p, temperature: tVal, dew_point: dew, wind_speed: wVal });
        }
      });
    }

    if (rows.length === 0) {
      container.innerHTML = '<div style="color:#94a3b8; padding:12px;">Sounding data processing...</div>';
      return;
    }

    var html = '<div class="sounding-row header">' +
      '<span>Level</span><span>Temp</span><span>Dew Pt</span><span>Wind</span></div>';

    rows.forEach(function (r) {
      html += '<div class="sounding-row">' +
        '<span class="p-level">' + r.pressure + ' hPa</span>' +
        '<span style="color:#f97316; font-weight:700;">' + r.temperature + '°C</span>' +
        '<span style="color:#38bdf8;">' + r.dew_point + '°C</span>' +
        '<span style="color:#10b981;">' + (r.wind_speed !== undefined ? r.wind_speed + ' km/h' : '--') + '</span>' +
      '</div>';
    });

    container.innerHTML = html;
  }

  function renderDataTable(h) {
    var tbody = document.getElementById('tableBody');
    if (!tbody) return;
    var times = (h.time || []).slice(0, 36);
    var html = '';
    times.forEach(function (t, i) {
      var d = new Date(t);
      var timeStr = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) + ' ' + d.getHours() + ':00';
      html += '<tr>' +
        '<td style="font-weight:600; color:#fff;">' + timeStr + '</td>' +
        '<td style="color:#f97316; font-weight:700;">' + (h.temperature_2m[i] !== undefined ? h.temperature_2m[i] + '°C' : '--') + '</td>' +
        '<td style="color:#38bdf8;">' + (h.dew_point_2m[i] !== undefined ? h.dew_point_2m[i] + '°C' : '--') + '</td>' +
        '<td>' + (h.relative_humidity_2m[i] !== undefined ? h.relative_humidity_2m[i] + '%' : '--') + '</td>' +
        '<td style="color:#10b981; font-weight:700;">' + (h.wind_speed_10m[i] !== undefined ? h.wind_speed_10m[i] + ' km/h' : '--') + '</td>' +
        '<td style="color:#f43f5e;">' + (h.wind_gusts_10m[i] !== undefined ? h.wind_gusts_10m[i] + ' km/h' : '--') + '</td>' +
        '<td style="color:#c084fc;">' + (h.surface_pressure[i] !== undefined ? h.surface_pressure[i] + ' hPa' : '--') + '</td>' +
        '<td style="color:#38bdf8; font-weight:700;">' + (h.precipitation[i] !== undefined ? h.precipitation[i] + ' mm' : '0.0 mm') + '</td>' +
        '<td>' + (h.cloud_cover[i] !== undefined ? h.cloud_cover[i] + '%' : '--') + '</td>' +
      '</tr>';
    });
    tbody.innerHTML = html;
  }

  function exportCSV() {
    if (!cachedHourly || !cachedHourly.time) return;
    var h = cachedHourly;
    var csv = 'Time,Temperature_2m_C,Dew_Point_2m_C,RH_pct,Wind_10m_kmh,Gust_10m_kmh,Pressure_hPa,Precipitation_mm,Cloud_Cover_pct\n';
    for (var i = 0; i < h.time.length; i++) {
      csv += [
        h.time[i],
        h.temperature_2m[i] || '',
        h.dew_point_2m[i] || '',
        h.relative_humidity_2m[i] || '',
        h.wind_speed_10m[i] || '',
        h.wind_gusts_10m[i] || '',
        h.surface_pressure[i] || '',
        h.precipitation[i] || '',
        h.cloud_cover[i] || ''
      ].join(',') + '\n';
    }
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', 'swfc_weather_analysis_' + Date.now() + '.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // ════════════════════════════════════════════════════════════
  // ALL-INDIA 717 CITIES METEOROLOGICAL RANKINGS ENGINE
  // ════════════════════════════════════════════════════════════
  var allCities = [];
  var allStates = [];
  var weatherGridNodes = [];
  var currentRankMetric = 'temp_hottest';
  var rankStateFilter = '';
  var rankSearchQuery = '';

  function initRankingsEngine() {
    // 1. Setup Tab Listeners
    document.querySelectorAll('.rank-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('.rank-tab').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        currentRankMetric = btn.getAttribute('data-metric');
        renderRankingsView();
      });
    });

    var stateSel = document.getElementById('rankStateSelect');
    if (stateSel) {
      stateSel.addEventListener('change', function () {
        rankStateFilter = this.value;
        renderRankingsView();
      });
    }

    var searchInput = document.getElementById('rankSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        rankSearchQuery = this.value.toLowerCase().trim();
        renderRankingsView();
      });
    }

    // 2. Fetch Cities & Grid Nodes
    Promise.all([
      fetch('../api/get_aqi_data.php?action=all_cities').then(function (r) { return r.json(); }),
      fetch('../api/weather_intel_relay.php?action=grid').then(function (r) { return r.json(); })
    ]).then(function (res) {
      var citiesJson = res[0];
      var gridJson = res[1];

      if (citiesJson && citiesJson.cities) {
        allCities = citiesJson.cities;
        allStates = citiesJson.states || [];
        populateRankStateDropdown();
      }
      if (gridJson && gridJson.grid) {
        weatherGridNodes = gridJson.grid;
      }
      computeAndRenderRankings();
    }).catch(function (err) {
      console.warn('Rankings data fetch warning:', err);
    });
  }

  function populateRankStateDropdown() {
    var sel = document.getElementById('rankStateSelect');
    if (!sel) return;
    var html = '<option value="">All States & UTs (36)</option>';
    allStates.forEach(function (st) {
      html += '<option value="' + st + '">' + st + '</option>';
    });
    sel.innerHTML = html;
  }

  function sampleIdwMetric(lat, lon, key) {
    if (!weatherGridNodes || weatherGridNodes.length === 0) return 0;
    var num = 0, den = 0;
    for (var i = 0; i < weatherGridNodes.length; i++) {
      var n = weatherGridNodes[i];
      var dLat = lat - n.lat, dLon = lon - n.lon;
      var d2 = dLat * dLat + dLon * dLon;
      var v = (n[key] !== undefined) ? n[key] : (n.forecast && n.forecast['0'] ? n.forecast['0'][key] : 0);
      if (d2 < 0.04) return v;
      var w = 1.0 / (d2 * Math.sqrt(d2) + 0.08);
      num += v * w;
      den += w;
    }
    return den > 0 ? (num / den) : 0;
  }

  var processedCityRankings = [];

  function computeAndRenderRankings() {
    if (!allCities || allCities.length === 0) return;

    processedCityRankings = allCities.map(function (c) {
      var t = round(sampleIdwMetric(c.lat, c.lon, 'temp_2m'), 1);
      var w = round(sampleIdwMetric(c.lat, c.lon, 'wind_10m'), 1);
      var g = round(sampleIdwMetric(c.lat, c.lon, 'gust_10m'), 1);
      var p = round(sampleIdwMetric(c.lat, c.lon, 'precip'), 1);
      var mslp = round(sampleIdwMetric(c.lat, c.lon, 'mslp'), 1);
      var cape = Math.round(sampleIdwMetric(c.lat, c.lon, 'cape'));
      var vis = round(sampleIdwMetric(c.lat, c.lon, 'vis_km'), 1);

      return {
        name: c.name,
        state: c.state,
        lat: c.lat,
        lon: c.lon,
        temp_2m: t,
        wind_10m: w,
        gust_10m: g,
        precip: p,
        mslp: mslp,
        cape: cape,
        vis_km: vis
      };
    });

    renderRankingsView();
  }

  function renderRankingsView() {
    if (processedCityRankings.length === 0) return;

    // Filter
    var filtered = processedCityRankings.filter(function (c) {
      if (rankStateFilter && c.state !== rankStateFilter) return false;
      if (rankSearchQuery && !c.name.toLowerCase().includes(rankSearchQuery) && !c.state.toLowerCase().includes(rankSearchQuery)) return false;
      return true;
    });

    // Sort according to metric
    filtered.sort(function (a, b) {
      switch (currentRankMetric) {
        case 'temp_hottest': return b.temp_2m - a.temp_2m;
        case 'temp_coldest': return a.temp_2m - b.temp_2m;
        case 'wind_speed': return b.wind_10m - a.wind_10m;
        case 'wind_gusts': return b.gust_10m - a.gust_10m;
        case 'rain_heavy': return b.precip - a.precip;
        case 'cape': return b.cape - a.cape;
        case 'mslp_low': return a.mslp - b.mslp;
        case 'vis_fog': return a.vis_km - b.vis_km;
        default: return b.temp_2m - a.temp_2m;
      }
    });

    // Render Podium
    renderPodium(filtered.slice(0, 3));

    // Render Table
    renderRankTable(filtered);
  }

  function getMetricDisplay(c, metricKey) {
    switch (metricKey) {
      case 'temp_hottest': return { val: c.temp_2m + '°C', label: 'Max Temp', color: '#f97316' };
      case 'temp_coldest': return { val: c.temp_2m + '°C', label: 'Min Temp', color: '#38bdf8' };
      case 'wind_speed': return { val: c.wind_10m + ' km/h', label: '10m Wind', color: '#10b981' };
      case 'wind_gusts': return { val: c.gust_10m + ' km/h', label: 'Wind Gust', color: '#f43f5e' };
      case 'rain_heavy': return { val: c.precip + ' mm/h', label: 'Rain QPF', color: '#0284c7' };
      case 'cape': return { val: c.cape + ' J/kg', label: 'CAPE', color: '#a855f7' };
      case 'mslp_low': return { val: c.mslp + ' hPa', label: 'MSLP', color: '#eab308' };
      case 'vis_fog': return { val: c.vis_km + ' km', label: 'Visibility', color: '#cbd5e1' };
      default: return { val: c.temp_2m + '°C', label: 'Temp', color: '#f97316' };
    }
  }

  function renderPodium(top3) {
    var pDiv = document.getElementById('rankPodiumGrid');
    if (!pDiv) return;
    if (top3.length === 0) { pDiv.innerHTML = ''; return; }

    var badges = ['badge-gold', 'badge-silver', 'badge-bronze'];
    var medals = ['🥇', '🥈', '🥉'];
    var html = '';

    top3.forEach(function (c, i) {
      var m = getMetricDisplay(c, currentRankMetric);
      html += '<div class="podium-card">' +
        '<div class="podium-badge ' + badges[i] + '">' + medals[i] + '</div>' +
        '<div>' +
          '<div class="podium-city">' + c.name + '</div>' +
          '<div class="podium-state">' + c.state + '</div>' +
        '</div>' +
        '<div class="podium-metric" style="color:' + m.color + ';">' + m.val + '</div>' +
      '</div>';
    });
    pDiv.innerHTML = html;
  }

  function renderRankTable(list) {
    var tbody = document.getElementById('rankTableBody');
    if (!tbody) return;
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:18px; color:#94a3b8;">No matching cities found.</td></tr>';
      return;
    }

    var html = '';
    var displayLimit = Math.min(list.length, 100); // Top 100 on page for high performance
    for (var i = 0; i < displayLimit; i++) {
      var c = list[i];
      var m = getMetricDisplay(c, currentRankMetric);
      var statusTag = (c.temp_2m > 38 ? '🔥 Heatwave' : (c.temp_2m < 12 ? '❄️ Cold' : (c.precip > 5 ? '🌧️ Heavy Rain' : (c.wind_10m > 35 ? '💨 Squall' : '🌤️ Nominal'))));

      html += '<tr>' +
        '<td style="font-weight:700; color:' + (i < 3 ? '#facc15' : '#94a3b8') + ';">#' + (i + 1) + '</td>' +
        '<td style="font-weight:700; color:#fff;">' + c.name + '</td>' +
        '<td style="color:#94a3b8;">' + c.state + '</td>' +
        '<td style="font-weight:800; color:' + m.color + ';">' + m.val + '</td>' +
        '<td style="color:#f97316; font-weight:600;">' + c.temp_2m + '°C</td>' +
        '<td style="color:#10b981;">' + c.wind_10m + ' km/h</td>' +
        '<td style="color:#c084fc;">' + c.mslp + ' hPa</td>' +
        '<td><span style="background:rgba(255,255,255,0.06); padding:2px 8px; border-radius:4px; font-size:11px;">' + statusTag + '</span></td>' +
      '</tr>';
    }
    if (list.length > displayLimit) {
      html += '<tr><td colspan="8" style="text-align:center; padding:10px; color:#94a3b8; font-size:11px;">Showing Top 100 of ' + list.length + ' cities. Use search/filter or export full CSV.</td></tr>';
    }
    tbody.innerHTML = html;
  }

  function exportRankingsCSV() {
    if (!processedCityRankings || processedCityRankings.length === 0) return;
    var csv = 'Rank,City,State,Latitude,Longitude,Temperature_C,Wind_10m_kmh,Wind_Gusts_kmh,Precipitation_mm,MSLP_hPa,CAPE_Jkg,Visibility_km\n';
    processedCityRankings.forEach(function (c, idx) {
      csv += [
        idx + 1,
        '"' + c.name + '"',
        '"' + c.state + '"',
        c.lat,
        c.lon,
        c.temp_2m,
        c.wind_10m,
        c.gust_10m,
        c.precip,
        c.mslp,
        c.cape,
        c.vis_km
      ].join(',') + '\n';
    });
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', 'swfc_all_india_717_cities_weather_rankings.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function round(val, d) {
    var p = Math.pow(10, d);
    return Math.round(val * p) / p;
  }

  window.AnalysisEngine = {
    init: init,
    exportCSV: exportCSV,
    exportRankingsCSV: exportRankingsCSV
  };

  document.addEventListener('DOMContentLoaded', function () {
    init();
    initRankingsEngine();
  });

})(window, document);
