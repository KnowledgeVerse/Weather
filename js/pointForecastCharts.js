/**
 * js/pointForecastCharts.js (V2 - Windy Detailed Parity)
 * High-DPI Canvas Renderers matching all 10 Windy reference panels:
 *  - Basic (Severity dots, Temp curve, Feels like, Rain/Snow, Wind/Gusts, Dir, Warnings)
 *  - Meteogram (Temp+Dew point rows, Combined Wind+Gust+Arrow row, 10km/FL330 Cross-section,
 *               MSLP inline labels, 24h Rain/Snow summary pills, Terrain base, LCL Cloud base)
 *  - Airgram (Expanded upper-air 1000..150 hPa interpolated isotherm contours + inline °C labels
 *             + Meteorological Wind Barbs + lower Clouds/Rain cross-section)
 *  - Wind (Multi-Model Wind Matrix across Best Match, GFS, ECMWF, ICON, GEM)
 *  - Pollen & Air Quality (Top AQI banner + PM2.5, PM10, Dust, CO, NO2, SO2, O3, UV, Pollen strips)
 *  - Waves & Tides + Compare Model Rows (Basic & Clouds/Rain)
 */
(function (global) {
  'use strict';

  const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function setupHiDPICanvas(canvas, width, height) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function convertTemp(c, unit) {
    if (c === null || c === undefined || isNaN(c)) return null;
    return unit === 'F' ? Math.round((c * 9 / 5) + 32) : Math.round(c);
  }

  function convertWind(kt, unit) {
    if (kt === null || kt === undefined || isNaN(kt)) return null;
    if (unit === 'kmh') return Math.round(kt * 1.852);
    if (unit === 'ms') return Math.round(kt * 0.514444);
    return Math.round(kt);
  }

  function convertRain(mm, unit) {
    if (mm === null || mm === undefined || isNaN(mm)) return 0;
    return unit === 'in' ? +(mm / 25.4).toFixed(2) : +mm.toFixed(1);
  }

  function windColor(kt) {
    if (kt === null || kt === undefined) return 'rgba(30,41,59,0.5)';
    if (kt < 4) return 'rgba(203, 213, 225, 0.25)';
    if (kt < 8) return 'rgba(56, 189, 248, 0.52)';
    if (kt < 14) return 'rgba(34, 197, 94, 0.72)';
    if (kt < 20) return 'rgba(234, 179, 8, 0.80)';
    if (kt < 28) return 'rgba(249, 115, 22, 0.86)';
    if (kt < 38) return 'rgba(239, 68, 68, 0.90)';
    return 'rgba(219, 39, 119, 0.92)';
  }

  function cloudBaseColor(cb) {
    if (cb === null || cb === undefined) return 'rgba(15, 23, 42, 0.45)';
    if (cb <= 250) return 'rgba(244, 114, 182, 0.38)'; // pink low ceiling
    if (cb <= 600) return 'rgba(251, 146, 60, 0.35)';
    if (cb <= 1500) return 'rgba(56, 189, 248, 0.30)';
    return 'rgba(45, 212, 191, 0.28)';
  }

  function tempToIsothermRGB(tC) {
    if (tC === null || tC === undefined || isNaN(tC)) return [30, 41, 59, 0.5];
    if (tC >= 25) return [220, 38, 38, 0.65];
    if (tC >= 15) return [249, 115, 22, 0.56];
    if (tC >= 5)  return [234, 179, 8, 0.50];
    if (tC >= 0)  return [134, 239, 172, 0.52];
    if (tC >= -10) return [125, 211, 252, 0.45];
    if (tC >= -20) return [147, 197, 253, 0.42];
    if (tC >= -30) return [165, 180, 252, 0.48];
    if (tC >= -40) return [192, 132, 252, 0.54];
    if (tC >= -50) return [217, 70, 239, 0.62];
    return [148, 163, 184, 0.45];
  }

  function aqiColor(aqi) {
    if (aqi === null || aqi === undefined) return { bg: '#334155', fg: '#f8fafc', label: '--' };
    if (aqi <= 50) return { bg: '#4ade80', fg: '#052e16', label: 'Good' };
    if (aqi <= 100) return { bg: '#a3e635', fg: '#1a2e05', label: 'Satisfactory' };
    if (aqi <= 200) return { bg: '#facc15', fg: '#422006', label: 'Moderate' };
    if (aqi <= 300) return { bg: '#fb923c', fg: '#431407', label: 'Poor' };
    if (aqi <= 400) return { bg: '#ef4444', fg: '#ffffff', label: 'Very Poor' };
    return { bg: '#991b1b', fg: '#ffffff', label: 'Severe' };
  }

  function wmoToSymbol(code, isNight) {
    if (code === 0) return isNight ? '🌙' : '☀️';
    if (code <= 2) return isNight ? '☁️' : '⛅';
    if (code === 3) return '☁️';
    if (code === 45 || code === 48) return '🌫️';
    if (code >= 51 && code <= 67) return '🌧️';
    if (code >= 71 && code <= 77) return '🌨️';
    if (code >= 80 && code <= 82) return '🌦️';
    if (code >= 95) return '⛈️';
    return '🌤️';
  }

  function drawWindArrow(ctx, x, y, dirDeg, color) {
    if (dirDeg === null || dirDeg === undefined || isNaN(dirDeg)) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(((dirDeg + 180) * Math.PI) / 180);
    ctx.strokeStyle = color || '#e2e8f0';
    ctx.fillStyle = color || '#e2e8f0';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 4.5);
    ctx.lineTo(0, -4.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -5.5);
    ctx.lineTo(-2.8, -1);
    ctx.lineTo(2.8, -1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawWindBarb(ctx, x, y, speedKt, dirDeg, color) {
    if (speedKt === null || dirDeg === null || isNaN(speedKt) || isNaN(dirDeg)) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((dirDeg * Math.PI) / 180);
    ctx.strokeStyle = color || '#0f172a';
    ctx.fillStyle = color || '#0f172a';
    ctx.lineWidth = 1.3;

    if (speedKt < 2.5) {
      ctx.beginPath();
      ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const staffLen = 14;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -staffLen);
    ctx.stroke();

    let rem = Math.round(speedKt / 5) * 5;
    let pos = -staffLen;

    while (rem >= 50) {
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(6.5, pos + 2);
      ctx.lineTo(0, pos + 4);
      ctx.closePath();
      ctx.fill();
      pos += 4.5;
      rem -= 50;
    }
    while (rem >= 10) {
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(7, pos - 2.5);
      ctx.stroke();
      pos += 3;
      rem -= 10;
    }
    if (rem >= 5) {
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(4, pos - 1.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function sampleHourlyIndices(times, stepHours, maxDays) {
    if (!Array.isArray(times) || times.length === 0) return [];
    const maxLen = Math.min(times.length, (maxDays || 16) * 24);
    const step = Math.max(1, stepHours || 3);
    const out = [];
    for (let i = 0; i < maxLen; i += step) out.push(i);
    return out;
  }

  function computeDailyStats(hourly) {
    const times = hourly?.time || [];
    const map = {};
    for (let i = 0; i < times.length; i++) {
      const d = times[i].slice(0, 10);
      if (!map[d]) map[d] = { rain: 0, snow: 0, maxGust: 0, warn: null };
      map[d].rain += Number(hourly.precipitation?.[i] || 0);
      map[d].snow += Number(hourly.snowfall?.[i] || 0);
      map[d].maxGust = Math.max(map[d].maxGust, Number(hourly.wind_gusts_10m?.[i] || 0));
      if (hourly.warning_flag?.[i]) map[d].warn = hourly.warning_flag[i];
    }
    return map;
  }

  function drawDayHeadersAndGrid(ctx, hourly, indices, colW, totalH, topH, daily) {
    const times = hourly.time || [];
    const dayStats = computeDailyStats(hourly);
    const solarByDay = {};
    if (daily && Array.isArray(daily.sunrise) && Array.isArray(daily.sunset)) {
      for (let i = 0; i < daily.sunrise.length; i++) {
        const sr = daily.sunrise[i];
        const ss = daily.sunset[i];
        if (sr && ss && sr.length >= 16 && ss.length >= 16) {
          const dk = sr.slice(0, 10);
          solarByDay[dk] = {
            sr: parseInt(sr.slice(11, 13), 10) + parseInt(sr.slice(14, 16), 10) / 60,
            ss: parseInt(ss.slice(11, 13), 10) + parseInt(ss.slice(14, 16), 10) / 60
          };
        }
      }
    }
    let lastDay = '';

    for (let k = 0; k < indices.length; k++) {
      const tStr = times[indices[k]];
      const x = k * colW;
      const dayKey = tStr.slice(0, 10);
      const hr = parseInt(tStr.slice(11, 13), 10);
      const min = parseInt(tStr.slice(14, 16) || '0', 10);
      const hrFloat = hr + min / 60;
      const sol = solarByDay[dayKey];
      const isNight = sol ? (hrFloat < sol.sr || hrFloat >= sol.ss) : (hr < 6 || hr >= 18);

      // Windy-style alternating Day vs Night background bands across entire chart
      ctx.fillStyle = isNight ? 'rgba(2, 6, 23, 0.44)' : 'rgba(255, 255, 255, 0.045)';
      ctx.fillRect(x, topH, colW, totalH - topH);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.06)';
      ctx.fillRect(x, topH, 1, totalH - topH);

      if (dayKey !== lastDay) {
        lastDay = dayKey;
        const dt = new Date(tStr);
        const dayLbl = `${DAY_NAMES[dt.getDay()]} ${dt.getDate()}`;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.30)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, totalH);
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 11px Inter, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(dayLbl, x + 6, 14);

        // Severity dot next to day name
        const ds = dayStats[dayKey];
        if (ds) {
          const dotColor = ds.warn ? '#ef4444' : (ds.rain > 2 || ds.maxGust > 25 ? '#f59e0b' : '#22c55e');
          const lblW = ctx.measureText(dayLbl).width;
          ctx.fillStyle = dotColor;
          ctx.beginPath();
          ctx.arc(x + 12 + lblW, 10.5, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const ampm = hr >= 12 ? 'PM' : 'AM';
      const h12 = (hr % 12) || 12;
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 9.5px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${h12}${ampm}`, x + colW / 2, 31);
    }
  }

  /**
   * Rich Windy-Parity Vertical Cloud & Rain Cross-Section Canvas:
   * - Daily 24h Rain (blue) & Snow (cyan) badges along top
   * - Altitude & Flight Level ruler (10km/FL330 .. 300m/1000ft AGL)
   * - Smooth interpolated Low/Mid/High clouds
   * - Boxed MSLP hPa spline labels
   * - 0°C freezing line
   * - Rain / Convective / Snow bars with peak labels
   * - Terrain elevation baseline
   */
  function drawRichCloudAndRainSection(ctx, hourly, indices, colW, yTop, height, units, elevM) {
    const times = hourly.time || [];
    const cl = hourly.cloud_cover_low || [];
    const cm = hourly.cloud_cover_mid || [];
    const ch = hourly.cloud_cover_high || [];
    const rain = hourly.rain || hourly.precipitation || [];
    const showers = hourly.showers || [];
    const snow = hourly.snowfall || [];
    const mslp = hourly.pressure_msl || [];
    const fzl = hourly.freezing_level_height || [];
    const dayStats = computeDailyStats(hourly);

    const totalW = indices.length * colW;
    const terrainH = 10;
    const plotH = height - terrainH;

    ctx.save();
    // Subtle dark tint so alternating Day/Night vertical bands stay visible beneath clouds
    ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
    ctx.fillRect(0, yTop, totalW, height);

    // 1. Horizontal Flight Level & Altitude Grid lines (Windy 7-tier FL scale)
    const levelsSpec = [
      { frac: 0.08, lbl: '9km FL300' },
      { frac: 0.23, lbl: '6km FL200' },
      { frac: 0.37, lbl: '4.5km FL150' },
      { frac: 0.51, lbl: '3.5km FL115' },
      { frac: 0.65, lbl: '2.5km 8200ft' },
      { frac: 0.79, lbl: '1.5km 5000ft' },
      { frac: 0.92, lbl: '300m 1000ft AGL' }
    ];
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.20)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    levelsSpec.forEach(ls => {
      const ly = yTop + ls.frac * plotH;
      ctx.beginPath();
      ctx.moveTo(0, ly);
      ctx.lineTo(totalW, ly);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // 2. Smooth Continuous Cloud Gradient per time step mapped to FL bands
    for (let k = 0; k < indices.length; k++) {
      const idx = indices[k];
      const nextIdx = indices[Math.min(indices.length - 1, k + 1)];
      const x = k * colW;

      const drawInterpolatedBand = (yStart, bHeight, valA, valB, shadeBase) => {
        const aA = Math.min(0.88, (valA || 0) / 100 * shadeBase);
        const aB = Math.min(0.88, (valB || 0) / 100 * shadeBase);
        if (aA < 0.03 && aB < 0.03) return;
        const g = ctx.createLinearGradient(x, 0, x + colW, 0);
        g.addColorStop(0, `rgba(148, 163, 184, ${aA.toFixed(2)})`);
        g.addColorStop(1, `rgba(148, 163, 184, ${aB.toFixed(2)})`);
        ctx.fillStyle = g;
        ctx.fillRect(x, yStart, colW + 0.6, bHeight);
      };

      drawInterpolatedBand(yTop + 2, plotH * 0.34, ch[idx], ch[nextIdx], 0.64);
      drawInterpolatedBand(yTop + plotH * 0.30, plotH * 0.38, cm[idx], cm[nextIdx], 0.78);
      drawInterpolatedBand(yTop + plotH * 0.62, plotH * 0.36, cl[idx], cl[nextIdx], 0.90);
    }

    // 3. Freezing level dashed line (0..10km scale)
    if (fzl.length) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.70)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      let started = false;
      indices.forEach((idx, k) => {
        const z = fzl[idx];
        if (z === null || z === undefined) return;
        const x = k * colW + colW / 2;
        const y = yTop + plotH - Math.min(1, z / 10000) * plotH;
        if (!started) { ctx.moveTo(x, y); started = true; }
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 4. Rain, Convective Showers & Snow Bars
    for (let k = 0; k < indices.length; k++) {
      const idx = indices[k];
      const x = k * colW;
      const cx = x + colW / 2;
      const rVal = rain[idx] || 0;
      const sVal = showers[idx] || 0;
      const snVal = snow[idx] || 0;

      if (snVal > 0.05) {
        const snH = Math.min(plotH - 18, Math.max(4, snVal * 10));
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(x + colW * 0.25, yTop + plotH - snH, colW * 0.5, snH);
        if (snVal >= 0.3) {
          ctx.fillStyle = '#67e8f9';
          ctx.font = '700 8.5px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${snVal.toFixed(1)}cm`, cx, yTop + plotH - snH - 3);
        }
      } else if (rVal > 0.05) {
        const rH = Math.min(plotH - 18, Math.max(4, rVal * 5.2));
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(x + colW * 0.25, yTop + plotH - rH, colW * 0.5, rH);
        if (sVal > 0.05) {
          const cH = Math.min(rH, sVal * 5.2);
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(x + colW * 0.25, yTop + plotH - cH, colW * 0.5, cH);
        }
        if (rVal >= 0.4) {
          ctx.fillStyle = '#93c5fd';
          ctx.font = '700 8.5px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${convertRain(rVal, units.rain)}mm`, cx, yTop + plotH - rH - 3);
        }
      }
    }

    // 5. MSLP hPa Spline + Boxed Peak/Daily Callouts
    const validP = indices.map(i => mslp[i]).filter(v => v !== null && v !== undefined);
    if (validP.length > 2) {
      const pMin = Math.min(...validP) - 2;
      const pMax = Math.max(...validP) + 2;
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.78)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const coordsP = [];
      indices.forEach((idx, k) => {
        const p = mslp[idx];
        if (p === null || p === undefined) return;
        const x = k * colW + colW / 2;
        const y = yTop + 14 + ((pMax - p) / Math.max(1, pMax - pMin)) * (plotH - 28);
        coordsP.push({ x, y, p });
        if (coordsP.length === 1) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Callout labels every ~8 columns
      for (let i = 4; i < coordsP.length; i += 8) {
        const pt = coordsP[i];
        const lbl = `${Math.round(pt.p)}hPa`;
        const w = 42;
        ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
        ctx.fillRect(pt.x - w / 2, pt.y - 7, w, 13);
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 8.5px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(lbl, pt.x, pt.y + 2.5);
      }
    }

    // 6. 24-Hour Daily Rain / Snow Badges along top right of each day
    let lastDayBadge = '';
    for (let k = 0; k < indices.length; k++) {
      const dKey = times[indices[k]]?.slice(0, 10);
      if (dKey && dKey !== lastDayBadge) {
        lastDayBadge = dKey;
        const ds = dayStats[dKey];
        if (ds && (ds.rain >= 0.3 || ds.snow >= 0.2)) {
          const bx = k * colW + colW * 1.4;
          if (ds.rain >= 0.3) {
            ctx.fillStyle = '#1d4ed8';
            ctx.fillRect(bx, yTop + 3, 42, 13);
            ctx.fillStyle = '#fff';
            ctx.font = '700 8.5px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`${ds.rain.toFixed(1)}mm`, bx + 21, yTop + 12);
          }
          if (ds.snow >= 0.2) {
            ctx.fillStyle = '#0891b2';
            ctx.fillRect(bx, yTop + 17, 42, 13);
            ctx.fillStyle = '#fff';
            ctx.fillText(`${ds.snow.toFixed(1)}cm`, bx + 21, yTop + 26);
          }
        }
      }
    }

    // 7. Left-edge FL Ruler Labels inside plot
    levelsSpec.forEach(ls => {
      const ly = yTop + ls.frac * plotH;
      const boxW = ls.lbl.length > 12 ? 86 : 64;
      ctx.fillStyle = 'rgba(11, 17, 32, 0.78)';
      ctx.fillRect(2, ly - 9, boxW, 11);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 8px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(ls.lbl, 5, ly - 1);
    });

    // 8. Terrain Elevation Baseline
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, yTop + plotH, totalW, terrainH);
    if (elevM !== null && elevM !== undefined) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 8px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`Terrain ${Math.round(elevM)}m (${Math.round(elevM * 3.28084)}ft)`, 6, yTop + plotH + 8);
    }

    ctx.restore();
  }

  const Charts = {
    getColWidth(stepHours) {
      return stepHours === 1 ? 30 : 42;
    },

    getRowLabels(tab, units) {
      const tU = `°${units.temp}`;
      const wU = units.wind === 'kmh' ? 'km/h' : (units.wind === 'ms' ? 'm/s' : 'kt');
      const rU = units.rain;

      if (tab === 'basic') {
        return [
          { label: 'Hours', unit: '', h: 38 },
          { label: 'Weather', unit: '', h: 28 },
          { label: 'Temp', unit: tU, h: 44 },
          { label: 'Feels like', unit: tU, h: 24 },
          { label: 'Rain / Snow', unit: rU, h: 34 },
          { label: 'Wind', unit: wU, h: 24 },
          { label: 'Wind gusts', unit: wU, h: 24 },
          { label: 'Wind dir', unit: '', h: 22 },
          { label: 'Warnings', unit: '', h: 22 }
        ];
      }
      if (tab === 'meteogram') {
        return [
          { label: 'Hours', unit: '', h: 38 },
          { label: 'Temp / Dew pt', unit: tU, h: 52 },
          { label: 'Wind / Gusts', unit: wU, h: 36 },
          { label: 'Clouds, rain', unit: rU, h: 174 },
          { label: 'Cloud base', unit: 'm', h: 24 }
        ];
      }
      if (tab === 'airgram') {
        return [
          { label: 'Hours', unit: '', h: 38 },
          { label: 'Pressure / Temp', unit: 'hPa', h: 226 },
          { label: 'Clouds, rain', unit: rU, h: 108 },
          { label: 'Cloud base', unit: 'm', h: 20 }
        ];
      }
      if (tab === 'wind') {
        return [
          { label: 'Hours', unit: '', h: 38 },
          { label: 'Best Match', unit: wU, h: 42 },
          { label: 'GFS 22km', unit: wU, h: 42 },
          { label: 'ECMWF 9km', unit: wU, h: 42 },
          { label: 'ICON 13km', unit: wU, h: 42 },
          { label: 'CMC GEM 15km', unit: wU, h: 42 }
        ];
      }
      if (tab === 'aqi') {
        return [
          { label: 'Hours', unit: '', h: 38 },
          { label: 'Air quality', unit: 'AQI', h: 54 },
          { label: 'PM2.5', unit: 'µg/m³', h: 24 },
          { label: 'PM10', unit: 'µg/m³', h: 24 },
          { label: 'Dust mass', unit: 'µg/m³', h: 22 },
          { label: 'CO', unit: 'µg/m³', h: 22 },
          { label: 'NO₂ / SO₂', unit: 'µg/m³', h: 24 },
          { label: 'O₃ / UV / Pollen', unit: '', h: 32 }
        ];
      }
      if (tab === 'waves') {
        return [
          { label: 'Hours', unit: '', h: 38 },
          { label: 'Waves', unit: 'm', h: 64 },
          { label: 'Swell', unit: 'm', h: 54 },
          { label: 'Period', unit: 's', h: 42 },
          { label: 'Direction', unit: '', h: 30 }
        ];
      }
      return [];
    },

    renderBasic(canvas, data, opts) {
      const hourly = data.hourly;
      const times = hourly.time || [];
      const indices = sampleHourlyIndices(times, opts.stepHours, opts.horizonDays);
      if (!indices.length) return { indices: [], colW: 40 };

      const colW = this.getColWidth(opts.stepHours);
      const width = Math.max(600, indices.length * colW);
      const height = 260;
      const ctx = setupHiDPICanvas(canvas, width, height);

      drawDayHeadersAndGrid(ctx, hourly, indices, colW, height, 38, opts?.daily || null);

      const temps = indices.map(i => hourly.temperature_2m?.[i]).filter(v => v !== null && v !== undefined);
      const tMin = Math.min(...temps, 5) - 3;
      const tMax = Math.max(...temps, 35) + 3;

      ctx.save();
      ctx.beginPath();
      indices.forEach((idx, k) => {
        const t = hourly.temperature_2m[idx];
        const x = k * colW + colW / 2;
        const y = 108 - ((t - tMin) / Math.max(1, tMax - tMin)) * 34;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.lineTo((indices.length - 1) * colW + colW / 2, 112);
      ctx.lineTo(colW / 2, 112);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, 70, 0, 112);
      grad.addColorStop(0, 'rgba(249, 115, 22, 0.35)');
      grad.addColorStop(1, 'rgba(249, 115, 22, 0.03)');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();

      for (let k = 0; k < indices.length; k++) {
        const idx = indices[k];
        const x = k * colW;
        const cx = x + colW / 2;
        const hr = parseInt(times[idx].slice(11, 13), 10);
        const isNight = hr < 6 || hr >= 18;

        const wmo = hourly.weather_code ? hourly.weather_code[idx] : 0;
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(wmoToSymbol(wmo, isNight), cx, 55);

        const tDisp = convertTemp(hourly.temperature_2m?.[idx], opts.units.temp);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 11.5px Inter, sans-serif';
        ctx.fillText(tDisp !== null ? `${tDisp}°` : '--', cx, 94);

        const flDisp = convertTemp(hourly.apparent_temperature?.[idx] ?? hourly.temperature_2m?.[idx], opts.units.temp);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 10px Inter, sans-serif';
        ctx.fillText(flDisp !== null ? `${flDisp}°` : '--', cx, 126);

        const rVal = hourly.precipitation?.[idx] || 0;
        const snVal = hourly.snowfall?.[idx] || 0;
        if (snVal > 0.05) {
          const barH = Math.min(20, Math.max(4, snVal * 6));
          ctx.fillStyle = '#06b6d4';
          ctx.fillRect(x + colW * 0.28, 166 - barH, colW * 0.44, barH);
          ctx.fillStyle = '#67e8f9';
          ctx.font = '700 8.5px Inter, sans-serif';
          ctx.fillText(`${snVal.toFixed(1)}cm`, cx, 163 - barH);
        } else if (rVal > 0.05) {
          const barH = Math.min(20, Math.max(4, rVal * 3.5));
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(x + colW * 0.28, 166 - barH, colW * 0.44, barH);
          ctx.fillStyle = '#7dd3fc';
          ctx.font = '700 9px Inter, sans-serif';
          ctx.fillText(convertRain(rVal, opts.units.rain), cx, 163 - barH);
        } else {
          ctx.fillStyle = '#475569';
          ctx.font = '500 9px Inter, sans-serif';
          ctx.fillText('-', cx, 158);
        }

        const wsKt = hourly.wind_speed_10m?.[idx] ?? 0;
        ctx.fillStyle = windColor(wsKt);
        ctx.fillRect(x, 169, colW - 1, 22);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 10.5px Inter, sans-serif';
        ctx.fillText(convertWind(wsKt, opts.units.wind) ?? '-', cx, 184);

        const wgKt = hourly.wind_gusts_10m?.[idx] ?? wsKt;
        ctx.fillStyle = windColor(wgKt);
        ctx.fillRect(x, 193, colW - 1, 22);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '600 10px Inter, sans-serif';
        ctx.fillText(convertWind(wgKt, opts.units.wind) ?? '-', cx, 208);

        drawWindArrow(ctx, cx, 226, hourly.wind_direction_10m?.[idx], '#cbd5e1');

        const warn = hourly.warning_flag?.[idx];
        if (warn) {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
          ctx.fillRect(x + 1, 239, colW - 2, 18);
          ctx.fillStyle = '#fca5a5';
          ctx.font = '700 8px Inter, sans-serif';
          ctx.fillText('⚠️', cx, 251);
        }
      }
      return { indices, colW };
    },

    renderMeteogram(canvas, data, opts) {
      const hourly = data.hourly;
      const times = hourly.time || [];
      const indices = sampleHourlyIndices(times, opts.stepHours, opts.horizonDays);
      if (!indices.length) return { indices: [], colW: 40 };

      const colW = this.getColWidth(opts.stepHours);
      const width = Math.max(600, indices.length * colW);
      const height = 324;
      const ctx = setupHiDPICanvas(canvas, width, height);

      drawDayHeadersAndGrid(ctx, hourly, indices, colW, height, 38, opts?.daily || null);

      // Dual Temp & Dew point lines (y: 42..90)
      const temps = indices.map(i => hourly.temperature_2m?.[i]).filter(v => v !== null);
      const dews = indices.map(i => hourly.dew_point_2m?.[i] ?? (hourly.temperature_2m?.[i] - 4)).filter(v => v !== null);
      const tMin = Math.min(...temps, ...dews) - 2;
      const tMax = Math.max(...temps, ...dews) + 2;

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      indices.forEach((idx, k) => {
        const x = k * colW + colW / 2;
        const y = 78 - ((hourly.temperature_2m[idx] - tMin) / Math.max(1, tMax - tMin)) * 28;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();

      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      indices.forEach((idx, k) => {
        const d = hourly.dew_point_2m?.[idx] ?? (hourly.temperature_2m[idx] - 4);
        const x = k * colW + colW / 2;
        const y = 84 - ((d - tMin) / Math.max(1, tMax - tMin)) * 24;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();

      for (let k = 0; k < indices.length; k++) {
        const idx = indices[k];
        const x = k * colW;
        const cx = x + colW / 2;
        const hr = parseInt(times[idx].slice(11, 13), 10);
        const isNight = hr < 6 || hr >= 18;
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(wmoToSymbol(hourly.weather_code?.[idx] ?? 0, isNight), cx, 50);

        // Temp above, Dew Point below
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 10.5px Inter, sans-serif';
        ctx.fillText(`${convertTemp(hourly.temperature_2m?.[idx], opts.units.temp)}°`, cx, 67);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 9.5px Inter, sans-serif';
        const tdVal = hourly.dew_point_2m?.[idx] ?? (hourly.temperature_2m?.[idx] - 4);
        ctx.fillText(`${convertTemp(tdVal, opts.units.temp)}°`, cx, 85);

        // Combined Wind Arrow + Speed on top, Gust on bottom (y: 90..126)
        const wsKt = hourly.wind_speed_10m?.[idx] ?? 0;
        const wgKt = hourly.wind_gusts_10m?.[idx] ?? wsKt;
        ctx.fillStyle = windColor(wgKt);
        ctx.fillRect(x, 90, colW - 1, 36);
        drawWindArrow(ctx, cx - 9, 102, hourly.wind_direction_10m?.[idx], '#ffffff');
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 10px Inter, sans-serif';
        ctx.fillText(`${convertWind(wsKt, opts.units.wind)}`, cx + 7, 105);
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.font = '600 9.5px Inter, sans-serif';
        ctx.fillText(`${convertWind(wgKt, opts.units.wind)}`, cx, 121);
      }

      // Rich Vertical Cloud & Rain Cross-Section (y: 126..300)
      drawRichCloudAndRainSection(ctx, hourly, indices, colW, 126, 174, opts.units, data.elevation);

      // LCL Cloud Base (m) heatmap strip (y: 300..324)
      for (let k = 0; k < indices.length; k++) {
        const idx = indices[k];
        const x = k * colW;
        const cx = x + colW / 2;
        const cb = hourly.cloud_base_m?.[idx];
        ctx.fillStyle = cloudBaseColor(cb);
        ctx.fillRect(x, 300, colW - 1, 24);
        ctx.fillStyle = (cb !== null && cb !== undefined && cb <= 300) ? '#fda4af' : '#cbd5e1';
        ctx.font = '700 9px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(cb !== null && cb !== undefined ? `${cb}` : '--', cx, 315);
      }
      return { indices, colW };
    },

    renderAirgram(canvas, airData, opts) {
      const hourly = airData.hourly || {};
      const times = hourly.time || [];
      const levels = airData.levels || [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200, 150];
      const indices = sampleHourlyIndices(times, opts.stepHours, Math.min(7, opts.horizonDays));
      if (!indices.length) return { indices: [], colW: 40 };

      const colW = this.getColWidth(opts.stepHours);
      const width = Math.max(600, indices.length * colW);
      const height = 392;
      const ctx = setupHiDPICanvas(canvas, width, height);

      drawDayHeadersAndGrid(ctx, hourly, indices, colW, height, 38, opts?.daily || null);

      const sortedLvls = [...levels].sort((a, b) => a - b); // 150 top -> 1000 bottom
      const gridTop = 38;
      const gridH = 226;
      const rowH = gridH / sortedLvls.length;

      for (let r = 0; r < sortedLvls.length; r++) {
        const lvl = sortedLvls[r];
        const y = gridTop + r * rowH;
        const tempArr = hourly[`temperature_${lvl}hPa`] || [];
        const wsArr = hourly[`wind_speed_${lvl}hPa`] || [];
        const wdArr = hourly[`wind_direction_${lvl}hPa`] || [];

        for (let k = 0; k < indices.length; k++) {
          const idx = indices[k];
          const nextIdx = indices[Math.min(indices.length - 1, k + 1)];
          const x = k * colW;
          const tA = tempArr[idx];
          const tB = tempArr[nextIdx];
          const cA = tempToIsothermRGB(tA);
          const cB = tempToIsothermRGB(tB);

          const grad = ctx.createLinearGradient(x, 0, x + colW, 0);
          grad.addColorStop(0, `rgba(${cA[0]},${cA[1]},${cA[2]},${cA[3]})`);
          grad.addColorStop(1, `rgba(${cB[0]},${cB[1]},${cB[2]},${cB[3]})`);
          ctx.fillStyle = grad;
          ctx.fillRect(x, y, colW + 0.6, rowH + 0.6);

          // Subtle isotherm contour degree label every ~6 cols
          if (k % 6 === 2 && tA !== null && tA !== undefined && r % 2 === 1) {
            ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
            ctx.font = '700 8px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`${Math.round(tA)}°`, x + colW / 2, y + 8);
          }

          if (opts.stepHours >= 3 || k % 2 === 0) {
            drawWindBarb(ctx, x + colW / 2, y + rowH / 2 + 2, wsArr[idx], wdArr[idx], '#f8fafc');
          }
        }

        // Left & Right hPa labels
        ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
        ctx.fillRect(2, y + 2, 34, 11);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '700 8.5px Inter, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`${lvl}h`, 4, y + 10);
      }

      // Lower Rich Cloud/Rain/MSLP Cross-Section (y: 264..372)
      drawRichCloudAndRainSection(ctx, hourly, indices, colW, 264, 108, opts.units, airData.elevation);

      // Cloud base row (y: 372..392)
      for (let k = 0; k < indices.length; k++) {
        const idx = indices[k];
        const x = k * colW;
        const cb = hourly.cloud_base_m?.[idx];
        ctx.fillStyle = cloudBaseColor(cb);
        ctx.fillRect(x, 372, colW - 1, 20);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '700 8.5px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(cb !== null && cb !== undefined ? `${cb}` : '--', x + colW / 2, 385);
      }
      return { indices, colW };
    },

    renderWindMatrix(canvas, modelsObj, activeForecastData, opts) {
      const order = ['best_match', 'gfs_seamless', 'ecmwf_ifs025', 'icon_seamless', 'gem_seamless'];
      const refHourly = activeForecastData?.hourly || modelsObj?.best_match?.hourly;
      const times = refHourly?.time || [];
      const indices = sampleHourlyIndices(times, opts.stepHours, opts.horizonDays);
      if (!indices.length) return { indices: [], colW: 40 };

      const colW = this.getColWidth(opts.stepHours);
      const width = Math.max(600, indices.length * colW);
      const height = 248;
      const ctx = setupHiDPICanvas(canvas, width, height);

      drawDayHeadersAndGrid(ctx, refHourly, indices, colW, height, 38, opts?.daily || null);

      const rowH = 42;
      order.forEach((mKey, rowIdx) => {
        const yTop = 38 + rowIdx * rowH;
        const mHourly = modelsObj?.[mKey]?.hourly || (rowIdx === 0 ? activeForecastData?.hourly : null);
        if (!mHourly || !mHourly.time) {
          ctx.fillStyle = 'rgba(30, 41, 59, 0.35)';
          ctx.fillRect(0, yTop + 1, width, rowH - 2);
          ctx.fillStyle = '#64748b';
          ctx.font = '600 10px Inter, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(`Loading ${mKey}...`, 12, yTop + 24);
          return;
        }

        // Map reference timestamp to this model's index
        const timeIndexMap = {};
        mHourly.time.forEach((t, i) => { timeIndexMap[t] = i; });

        for (let k = 0; k < indices.length; k++) {
          const refT = times[indices[k]];
          const idx = timeIndexMap[refT];
          const x = k * colW;
          const cx = x + colW / 2;
          if (idx === undefined) continue;

          const ws = mHourly.wind_speed_10m?.[idx];
          const wg = mHourly.wind_gusts_10m?.[idx] ?? ws;
          const wd = mHourly.wind_direction_10m?.[idx];

          ctx.fillStyle = windColor(ws);
          ctx.fillRect(x, yTop + 1, colW - 0.5, rowH - 2);

          drawWindArrow(ctx, cx - 9, yTop + 14, wd, '#ffffff');
          ctx.fillStyle = '#ffffff';
          ctx.font = '700 10px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${convertWind(ws, opts.units.wind) ?? '-'}`, cx + 7, yTop + 17);

          ctx.fillStyle = 'rgba(255,255,255,0.86)';
          ctx.font = '600 9.5px Inter, sans-serif';
          ctx.fillText(`${convertWind(wg, opts.units.wind) ?? '-'}`, cx, yTop + 34);
        }
      });

      return { indices, colW };
    },

    renderAqi(canvas, aqiData, opts) {
      const hourly = aqiData.hourly || {};
      const times = hourly.time || [];
      const indices = sampleHourlyIndices(times, opts.stepHours, 5);
      if (!indices.length) return { indices: [], colW: 40 };

      const colW = this.getColWidth(opts.stepHours);
      const width = Math.max(600, indices.length * colW);
      const height = 242;
      const ctx = setupHiDPICanvas(canvas, width, height);

      drawDayHeadersAndGrid(ctx, hourly, indices, colW, height, 38, opts?.daily || null);

      for (let k = 0; k < indices.length; k++) {
        const idx = indices[k];
        const x = k * colW;
        const cx = x + colW / 2;

        // Top AQI strip (y: 38..92)
        const aqi = hourly.cpcb_aqi?.[idx];
        const meta = aqiColor(aqi);
        ctx.fillStyle = meta.bg;
        ctx.fillRect(x, 38, colW - 0.5, 54);
        ctx.fillStyle = meta.fg;
        ctx.font = '800 11.5px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(aqi !== null && aqi !== undefined ? `${aqi}` : '--', cx, 62);
        if (k % 3 === 1) {
          ctx.font = '700 8.5px Inter, sans-serif';
          ctx.fillText(meta.label, cx, 78);
        }

        const drawStrip = (y, h, val, bg, fg) => {
          ctx.fillStyle = bg;
          ctx.fillRect(x, y, colW - 0.5, h);
          ctx.fillStyle = fg;
          ctx.font = '700 9.5px Inter, sans-serif';
          ctx.fillText(val, cx, y + h * 0.68);
        };

        const pm25 = hourly.pm2_5?.[idx];
        drawStrip(92, 24, pm25 !== null && pm25 !== undefined ? Math.round(pm25) : '-', pm25 > 60 ? 'rgba(239,68,68,0.55)' : 'rgba(14,165,233,0.45)', '#f8fafc');

        const pm10 = hourly.pm10?.[idx];
        drawStrip(116, 24, pm10 !== null && pm10 !== undefined ? Math.round(pm10) : '-', pm10 > 100 ? 'rgba(249,115,22,0.55)' : 'rgba(56,189,248,0.35)', '#f8fafc');

        const dust = hourly.dust?.[idx];
        drawStrip(140, 22, dust !== null && dust !== undefined ? Math.round(dust) : '-', 'rgba(100,116,139,0.5)', '#e2e8f0');

        const co = hourly.carbon_monoxide?.[idx];
        drawStrip(162, 22, co !== null && co !== undefined ? Math.round(co) : '-', 'rgba(202,138,4,0.65)', '#fef08a');

        const no2 = hourly.nitrogen_dioxide?.[idx];
        const so2 = hourly.sulphur_dioxide?.[idx];
        drawStrip(184, 24, no2 !== null && no2 !== undefined ? `${Math.round(no2)}/${Math.round(so2 || 0)}` : '-', 'rgba(2,132,199,0.5)', '#e0f2fe');

        const uv = hourly.uv_index?.[idx];
        const pollen = (hourly.grass_pollen?.[idx] || 0) + (hourly.birch_pollen?.[idx] || 0) + (hourly.ragweed_pollen?.[idx] || 0);
        drawStrip(208, 32, uv !== null && uv !== undefined ? `UV ${uv.toFixed(0)} · ${Math.round(pollen)}` : '-', pollen > 15 ? 'rgba(234,88,12,0.45)' : 'rgba(22,163,74,0.4)', '#f8fafc');
      }
      return { indices, colW };
    },

    renderWaves(canvas, marineData, opts) {
      const hourly = marineData.hourly || {};
      const times = hourly.time || [];
      const indices = sampleHourlyIndices(times, opts.stepHours, 7);
      if (!indices.length) return { indices: [], colW: 40 };

      const colW = this.getColWidth(opts.stepHours);
      const width = Math.max(600, indices.length * colW);
      const height = 228;
      const ctx = setupHiDPICanvas(canvas, width, height);

      drawDayHeadersAndGrid(ctx, hourly, indices, colW, height, 38, opts?.daily || null);

      for (let k = 0; k < indices.length; k++) {
        const idx = indices[k];
        const x = k * colW;
        const cx = x + colW / 2;

        const wh = hourly.wave_height?.[idx];
        const sh = hourly.swell_wave_height?.[idx];
        const wp = hourly.wave_period?.[idx];
        const wd = hourly.wave_direction?.[idx];

        ctx.fillStyle = 'rgba(14, 165, 233, 0.35)';
        ctx.fillRect(x, 42, colW - 1, 56);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(wh !== undefined && wh !== null ? `${wh.toFixed(1)}m` : '--', cx, 74);

        ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
        ctx.fillRect(x, 102, colW - 1, 48);
        ctx.fillStyle = '#7dd3fc';
        ctx.font = '600 10.5px Inter, sans-serif';
        ctx.fillText(sh !== undefined && sh !== null ? `${sh.toFixed(1)}m` : '--', cx, 130);

        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(wp !== undefined && wp !== null ? `${Math.round(wp)}s` : '--', cx, 174);

        drawWindArrow(ctx, cx, 210, wd, '#38bdf8');
      }
      return { indices, colW };
    },

    renderCompareModelRow(canvas, modelData, mode, opts) {
      const hourly = modelData.hourly || {};
      const times = hourly.time || [];
      const indices = sampleHourlyIndices(times, opts.stepHours, opts.horizonDays);
      if (!indices.length) return;

      const colW = this.getColWidth(opts.stepHours);
      const width = Math.max(600, indices.length * colW);
      const height = 148;
      const ctx = setupHiDPICanvas(canvas, width, height);

      drawDayHeadersAndGrid(ctx, hourly, indices, colW, height, 34);

      if (mode === 'clouds') {
        drawRichCloudAndRainSection(ctx, hourly, indices, colW, 38, 108, opts.units, modelData.elevation);
        return;
      }

      for (let k = 0; k < indices.length; k++) {
        const idx = indices[k];
        const x = k * colW;
        const cx = x + colW / 2;
        const hr = parseInt(times[idx].slice(11, 13), 10);
        const isNight = hr < 6 || hr >= 18;

        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(wmoToSymbol(hourly.weather_code?.[idx] ?? 0, isNight), cx, 52);

        const tDisp = convertTemp(hourly.temperature_2m?.[idx], opts.units.temp);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 10.5px Inter, sans-serif';
        ctx.fillText(tDisp !== null ? `${tDisp}°` : '--', cx, 74);

        const rVal = hourly.precipitation?.[idx] || 0;
        if (rVal > 0.05) {
          ctx.fillStyle = '#38bdf8';
          ctx.font = '700 9px Inter, sans-serif';
          ctx.fillText(convertRain(rVal, opts.units.rain), cx, 94);
        } else {
          ctx.fillStyle = '#475569';
          ctx.font = '500 9px Inter, sans-serif';
          ctx.fillText('-', cx, 94);
        }

        const wsKt = hourly.wind_speed_10m?.[idx] ?? 0;
        ctx.fillStyle = windColor(wsKt);
        ctx.fillRect(x, 102, colW - 1, 20);
        ctx.fillStyle = '#fff';
        ctx.font = '700 10px Inter, sans-serif';
        ctx.fillText(convertWind(wsKt, opts.units.wind) ?? '-', cx, 116);

        drawWindArrow(ctx, cx, 134, hourly.wind_direction_10m?.[idx], '#cbd5e1');
      }
    }
  };

  global.PointForecastCharts = Charts;
})(window);
