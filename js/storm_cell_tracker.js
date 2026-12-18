/**
 * ============================================================================
 * storm_cell_tracker.js — Storm-Cell Identification, Tracking & Swath Trail Engine
 * ============================================================================
 * Implements an advanced meteorological SCIT/TITAN-compatible spatial-temporal
 * thunderstorm tracking and dual-window swath trail engine for Leaflet maps:
 *   1. Spatial-Temporal Clustering (DBSCAN / Grid-Hash) within convective radius (~22 km).
 *   2. Persistent Storm-Cell Trajectory Tracking with unique IDs (#1, #2, #5... #150).
 *   3. Motion Vector Polylines (Propagation speed km/h, bearing/heading, trajectory history).
 *   4. Numbered Centroid Markers with rich analytical popups.
 *   5. Dual-Window Lightning Swath Trail (Active freshest window vs persistent fading ground swath).
 *   6. Real-Time Telemetry Metrics matching IMD/IITM reference visualizer.
 * ============================================================================
 */

(function (window) {
  'use strict';

  // Mathematical & Geodetic Helpers
  const DEG_TO_RAD = Math.PI / 180.0;
  const RAD_TO_DEG = 180.0 / Math.PI;
  const EARTH_RADIUS_KM = 6371.0;

  function haversineDistanceKm(lat1, lon1, lat2, lon2) {
    const dLat = (lat2 - lat1) * DEG_TO_RAD;
    const dLon = (lon2 - lon1) * DEG_TO_RAD;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * DEG_TO_RAD) * Math.cos(lat2 * DEG_TO_RAD) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return EARTH_RADIUS_KM * c;
  }

  function calculateBearing(lat1, lon1, lat2, lon2) {
    const phi1 = lat1 * DEG_TO_RAD;
    const phi2 = lat2 * DEG_TO_RAD;
    const dLam = (lon2 - lon1) * DEG_TO_RAD;
    const y = Math.sin(dLam) * Math.cos(phi2);
    const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLam);
    let brng = Math.atan2(y, x) * RAD_TO_DEG;
    return (brng + 360) % 360;
  }

  function bearingToCompass(deg) {
    const sectors = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    const idx = Math.round(deg / 22.5) % 16;
    return sectors[idx];
  }

  class StormCellTrackerEngine {
    constructor() {
      // Configuration
      this.clusterRadiusKm = 24.0;      // Convective cell spatial radius threshold
      this.minStrikesPerCell = 4;       // Minimum strikes to constitute a tracked cell
      this.timeSliceMinutes = 15;       // Chronological time-slice window
      this.maxSpeedKmH = 85.0;          // Maximum physical storm propagation speed
      this.maxCellInactivityMin = 45;   // Minutes before an inactive cell is marked closed

      // Tracked cells repository: Map<cellId, StormCellObject>
      this.trackedCells = new Map();
      this.nextCellId = 1;

      // Cached latest telemetry
      this.latestTelemetry = {
        cgTotal: 0,
        icTotal: 0,
        cgActive: 0,
        icActive: 0,
        activeCells: 0,
        totalCells: 0
      };
    }

    /**
     * Resets all internal cell tracking state.
     */
    reset() {
      this.trackedCells.clear();
      this.nextCellId = 1;
      this.latestTelemetry = {
        cgTotal: 0,
        icTotal: 0,
        cgActive: 0,
        icActive: 0,
        activeCells: 0,
        totalCells: 0
      };
    }

    /**
     * Parse timestamp into milliseconds.
     */
    parseTimeMs(s) {
      if (!s) return Date.now();
      if (typeof s._timeMs === 'number') return s._timeMs;
      const raw = s.stroke_time || s.timestamp || s.time || s.epoch;
      if (!raw) return Date.now();
      if (typeof raw === 'number') {
        return raw > 1e11 ? raw : raw * 1000;
      }
      const parsed = Date.parse(raw);
      return isNaN(parsed) ? Date.now() : parsed;
    }

    /**
     * Main analysis method. Analyzes input strokes up to referenceTimeMs.
     * Computes cells, trajectories, swath trail, and telemetry.
     */
    analyze(strokes, referenceTimeMs, options = {}) {
      if (!Array.isArray(strokes) || strokes.length === 0) {
        this.reset();
        return {
          activeStrikes: [],
          trailStrikes: [],
          cells: [],
          telemetry: this.latestTelemetry
        };
      }

      const activeWindowMin = options.activeWindowMin || 20;
      const trailWindowMin = (typeof options.trailWindowMin === 'number') ? options.trailWindowMin : 60; // 0 means none, -1 means full session
      const nowMs = referenceTimeMs || Date.now();
      const activeCutoffMs = nowMs - (activeWindowMin * 60 * 1000);

      let trailCutoffMs = 0;
      if (trailWindowMin > 0) {
        trailCutoffMs = nowMs - (trailWindowMin * 60 * 1000);
      } else if (trailWindowMin === 0) {
        trailCutoffMs = activeCutoffMs; // No older trail
      } else {
        trailCutoffMs = 0; // Full session swath
      }

      // Sort chronological and filter strikes up to nowMs
      const validStrokes = [];
      let cgTotal = 0, icTotal = 0, cgActive = 0, icActive = 0;
      const activeStrikes = [];
      const trailStrikes = [];

      for (let i = 0; i < strokes.length; i++) {
        const s = strokes[i];
        const lat = Number(s.latitude || s.lat);
        const lng = Number(s.longitude || s.lng);
        if (isNaN(lat) || isNaN(lng)) continue;

        const tMs = this.parseTimeMs(s);
        if (tMs > nowMs) continue; // Future strike relative to playback head

        s._lat = lat;
        s._lng = lng;
        s._timeMs = tMs;
        validStrokes.push(s);

        const type = (s.stroke_type || 'CG').toUpperCase();
        const isIC = (type === 'IC');
        if (isIC) icTotal++; else cgTotal++;

        if (tMs >= activeCutoffMs) {
          activeStrikes.push(s);
          if (isIC) icActive++; else cgActive++;
        } else if (tMs >= trailCutoffMs) {
          trailStrikes.push(s);
        }
      }

      validStrokes.sort((a, b) => a._timeMs - b._timeMs);

      // Perform Temporal Slicing & Cell Tracking
      this.rebuildCellTracks(validStrokes, nowMs, activeCutoffMs);

      // Collect active cells list
      const cellsArray = Array.from(this.trackedCells.values());
      const activeCells = cellsArray.filter(c => c.lastActiveTimeMs >= activeCutoffMs);

      this.latestTelemetry = {
        cgTotal,
        icTotal,
        cgActive,
        icActive,
        activeCells: activeCells.length,
        totalCells: cellsArray.length
      };

      return {
        activeStrikes,
        trailStrikes,
        cells: cellsArray,
        activeCells,
        telemetry: this.latestTelemetry
      };
    }

    /**
     * Rebuilds storm cells by stepping through time-slices.
     */
    rebuildCellTracks(sortedStrokes, nowMs, activeCutoffMs) {
      this.trackedCells.clear();
      this.nextCellId = 1;

      if (sortedStrokes.length === 0) return;

      const firstTime = sortedStrokes[0]._timeMs;
      const sliceDurationMs = this.timeSliceMinutes * 60 * 1000;
      let sliceStart = firstTime;

      while (sliceStart <= nowMs) {
        const sliceEnd = sliceStart + sliceDurationMs;
        // Collect strikes falling in [sliceStart - 15m, sliceEnd] to provide smooth continuity
        const sliceStrokes = sortedStrokes.filter(
          s => s._timeMs >= (sliceStart - sliceDurationMs / 2) && s._timeMs <= sliceEnd
        );

        if (sliceStrokes.length >= this.minStrikesPerCell) {
          const clusters = this.clusterSliceStrokes(sliceStrokes);
          this.matchAndAdvanceCells(clusters, sliceEnd);
        }

        sliceStart += sliceDurationMs;
      }
    }

    /**
     * Spatial clustering (Grid-Hash based DBSCAN approximation).
     */
    clusterSliceStrokes(strokes) {
      const cellSizeDeg = this.clusterRadiusKm / 111.0;
      const grid = new Map();

      strokes.forEach(s => {
        const gx = Math.floor(s._lng / cellSizeDeg);
        const gy = Math.floor(s._lat / cellSizeDeg);
        const key = `${gx}_${gy}`;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(s);
      });

      const visited = new Set();
      const clusters = [];

      for (let i = 0; i < strokes.length; i++) {
        const s = strokes[i];
        if (visited.has(i)) continue;

        const currentCluster = [s];
        visited.add(i);

        const queue = [s];
        while (queue.length > 0) {
          const curr = queue.shift();
          const gx = Math.floor(curr._lng / cellSizeDeg);
          const gy = Math.floor(curr._lat / cellSizeDeg);

          // Check 3x3 neighboring grid bins
          for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
              const nKey = `${gx + dx}_${gy + dy}`;
              const bin = grid.get(nKey);
              if (!bin) continue;

              for (let k = 0; k < bin.length; k++) {
                const cand = bin[k];
                const candIdx = strokes.indexOf(cand);
                if (visited.has(candIdx)) continue;

                const dist = haversineDistanceKm(curr._lat, curr._lng, cand._lat, cand._lng);
                if (dist <= this.clusterRadiusKm) {
                  visited.add(candIdx);
                  currentCluster.push(cand);
                  queue.push(cand);
                }
              }
            }
          }
        }

        if (currentCluster.length >= this.minStrikesPerCell) {
          clusters.push(this.createClusterObject(currentCluster));
        }
      }

      return clusters;
    }

    /**
     * Computes cluster centroid, bounds, and energy metrics.
     */
    createClusterObject(clusterStrokes) {
      let sumLat = 0, sumLng = 0, sumWeight = 0;
      let cgCount = 0, icCount = 0, maxKa = 0;
      let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
      let latestTime = 0;

      clusterStrokes.forEach(s => {
        const ka = Math.abs(Number(s.intensity_ka) || 15);
        if (ka > maxKa) maxKa = ka;
        const weight = Math.max(1, Math.min(ka / 10, 5));

        sumLat += s._lat * weight;
        sumLng += s._lng * weight;
        sumWeight += weight;

        if (s._lat < minLat) minLat = s._lat;
        if (s._lat > maxLat) maxLat = s._lat;
        if (s._lng < minLng) minLng = s._lng;
        if (s._lng > maxLng) maxLng = s._lng;

        const type = (s.stroke_type || 'CG').toUpperCase();
        if (type === 'IC') icCount++; else cgCount++;

        if (s._timeMs > latestTime) latestTime = s._timeMs;
      });

      const centroidLat = sumWeight > 0 ? (sumLat / sumWeight) : (sumLat / clusterStrokes.length);
      const centroidLng = sumWeight > 0 ? (sumLng / sumWeight) : (sumLng / clusterStrokes.length);

      return {
        lat: centroidLat,
        lng: centroidLng,
        strikeCount: clusterStrokes.length,
        cgCount,
        icCount,
        maxKa,
        timeMs: latestTime,
        bounds: [[minLat, minLng], [maxLat, maxLng]]
      };
    }

    /**
     * Matches new clusters to existing cells or initializes new numbered cells.
     */
    matchAndAdvanceCells(clusters, sliceTimeMs) {
      const activeCells = Array.from(this.trackedCells.values()).filter(c => c.active);

      const matchedCellIds = new Set();
      const matchedClusterIndices = new Set();

      // Pairwise distance matrix
      const matches = [];
      clusters.forEach((cl, clIdx) => {
        activeCells.forEach(cell => {
          const lastPoint = cell.trajectory[cell.trajectory.length - 1];
          const distKm = haversineDistanceKm(lastPoint.lat, lastPoint.lng, cl.lat, cl.lng);
          const dtHours = Math.max(0.05, (cl.timeMs - lastPoint.timeMs) / (3600 * 1000));
          const impliedSpeed = distKm / dtHours;

          if (distKm <= (this.clusterRadiusKm * 1.5) && impliedSpeed <= this.maxSpeedKmH) {
            matches.push({ clIdx, cell, distKm, impliedSpeed });
          }
        });
      });

      // Sort by closest distance
      matches.sort((a, b) => a.distKm - b.distKm);

      matches.forEach(m => {
        if (matchedClusterIndices.has(m.clIdx) || matchedCellIds.has(m.cell.id)) return;

        matchedClusterIndices.add(m.clIdx);
        matchedCellIds.add(m.cell.id);

        const cl = clusters[m.clIdx];
        const lastPt = m.cell.trajectory[m.cell.trajectory.length - 1];
        const bearing = calculateBearing(lastPt.lat, lastPt.lng, cl.lat, cl.lng);

        m.cell.trajectory.push({
          lat: cl.lat,
          lng: cl.lng,
          timeMs: cl.timeMs,
          strikeCount: cl.strikeCount,
          cgCount: cl.cgCount,
          icCount: cl.icCount,
          maxKa: cl.maxKa
        });

        m.cell.currentLat = cl.lat;
        m.cell.currentLng = cl.lng;
        m.cell.lastActiveTimeMs = cl.timeMs;
        m.cell.totalStrikes += cl.strikeCount;
        m.cell.totalCG += cl.cgCount;
        m.cell.totalIC += cl.icCount;
        if (cl.maxKa > m.cell.maxKa) m.cell.maxKa = cl.maxKa;
        m.cell.speedKmH = Math.round(m.impliedSpeed);
        m.cell.bearingDeg = Math.round(bearing);
        m.cell.heading = bearingToCompass(bearing);
      });

      // Create new cells for unmatched clusters
      clusters.forEach((cl, clIdx) => {
        if (matchedClusterIndices.has(clIdx)) return;

        const cellId = `#${this.nextCellId++}`;
        const newCell = {
          id: cellId,
          active: true,
          firstTimeMs: cl.timeMs,
          lastActiveTimeMs: cl.timeMs,
          currentLat: cl.lat,
          currentLng: cl.lng,
          speedKmH: 0,
          bearingDeg: 0,
          heading: 'STATIONARY',
          totalStrikes: cl.strikeCount,
          totalCG: cl.cgCount,
          totalIC: cl.icCount,
          maxKa: cl.maxKa,
          trajectory: [{
            lat: cl.lat,
            lng: cl.lng,
            timeMs: cl.timeMs,
            strikeCount: cl.strikeCount,
            cgCount: cl.cgCount,
            icCount: cl.icCount,
            maxKa: cl.maxKa
          }]
        };

        this.trackedCells.set(cellId, newCell);
      });

      // Deactivate stale cells
      activeCells.forEach(cell => {
        if (!matchedCellIds.has(cell.id)) {
          const inactiveDurationMin = (sliceTimeMs - cell.lastActiveTimeMs) / (60 * 1000);
          if (inactiveDurationMin > this.maxCellInactivityMin) {
            cell.active = false;
          }
        }
      });
    }

    /**
     * Leaflet Visual Renderer Generator.
     * Builds and updates visual layers on the Leaflet map.
     */
    renderToLeaflet(map, layerGroups, analysisResult, options = {}) {
      if (!map || !layerGroups) return;

      const { trailGroup, tracksGroup } = layerGroups;
      if (trailGroup) trailGroup.clearLayers();
      if (tracksGroup) tracksGroup.clearLayers();

      const showTracks = options.showTracks !== false;
      const trailMode = options.trailMode || '1h'; // 'none' | '30m' | '1h' | 'swath'

      // 1. Render Dual-Window Swath Trail (Older Faded Strikes)
      if (trailGroup && trailMode !== 'none' && analysisResult.trailStrikes.length > 0) {
        const trailStrokes = analysisResult.trailStrikes;

        // Optimized rendering: CircleMarkers with low opacity and miniature radius
        trailStrokes.forEach(s => {
          const isIC = (s.stroke_type || 'CG').toUpperCase() === 'IC';
          const color = isIC ? '#60a5fa' : '#f87171'; // Faded cyan-blue for IC, faded crimson for CG

          const marker = L.circleMarker([s._lat, s._lng], {
            radius: isIC ? 2.5 : 3.0,
            color: color,
            weight: 1,
            fillColor: color,
            fillOpacity: 0.32,
            opacity: 0.40,
            interactive: false
          });

          trailGroup.addLayer(marker);
        });
      }

      // 2. Render Storm-Cell Trajectories & Centroid Markers
      if (tracksGroup && showTracks && analysisResult.cells.length > 0) {
        analysisResult.cells.forEach(cell => {
          const traj = cell.trajectory;
          if (!traj || traj.length === 0) return;

          const isActive = (cell.lastActiveTimeMs >= (options.activeCutoffMs || 0));

          // Draw Trajectory Polyline if cell has traveled
          if (traj.length >= 2) {
            const latlngs = traj.map(pt => [pt.lat, pt.lng]);
            const polyline = L.polyline(latlngs, {
              color: isActive ? '#38bdf8' : '#64748b',
              weight: isActive ? 2.5 : 1.5,
              opacity: isActive ? 0.85 : 0.45,
              dashArray: isActive ? '4, 4' : '2, 5',
              smoothFactor: 1.0,
              interactive: false
            });
            tracksGroup.addLayer(polyline);

            // Add intermediate waypoint dots along trajectory
            for (let i = 0; i < traj.length - 1; i++) {
              const wp = traj[i];
              const wpMarker = L.circleMarker([wp.lat, wp.lng], {
                radius: 2,
                color: '#ffffff',
                fillColor: '#0284c7',
                fillOpacity: 0.7,
                weight: 1,
                interactive: false
              });
              tracksGroup.addLayer(wpMarker);
            }
          }

          // Draw Numbered Storm Cell Centroid Pin at current head
          const headPt = traj[traj.length - 1];
          const isSevere = cell.maxKa >= 60 || cell.totalStrikes >= 100;
          const bgCol = isSevere ? '#ef4444' : (isActive ? '#0284c7' : '#475569');
          const borderCol = isSevere ? '#facc15' : '#ffffff';
          const pulseHtml = isActive ? `<div class="cell-pulse-ring" style="border-color:${bgCol};"></div>` : '';

          const iconHtml = `
            <div class="cell-centroid-wrap ${isActive ? 'cell-active' : 'cell-dormant'}">
              ${pulseHtml}
              <div class="cell-centroid-badge" style="background:${bgCol}; border-color:${borderCol};">
                ${cell.id}
              </div>
            </div>
          `;

          const centroidIcon = L.divIcon({
            className: 'custom-storm-cell-marker',
            html: iconHtml,
            iconSize: [28, 28],
            iconAnchor: [14, 14],
            popupAnchor: [0, -14]
          });

          const popupContent = `
            <div style="font-family:'Inter',sans-serif; min-width:190px; color:#f8fafc; font-size:11px;">
              <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(255,255,255,0.15); padding-bottom:5px; margin-bottom:6px;">
                <span style="font-weight:800; font-size:13px; color:${isSevere ? '#ef4444' : '#38bdf8'};">
                  <i class="fas fa-meteor"></i> Storm Cell ${cell.id}
                </span>
                <span style="font-size:9.5px; background:${isActive ? '#10b981' : '#64748b'}; color:#fff; padding:1px 5px; border-radius:3px; font-weight:700;">
                  ${isActive ? 'ACTIVE CELL' : 'DISSIPATING'}
                </span>
              </div>
              <div style="display:flex; justify-content:space-between; margin-bottom:3px;">
                <span style="color:#94a3b8;">Motion Vector:</span>
                <b style="color:#facc15;">${cell.speedKmH > 0 ? `${cell.speedKmH} km/h ${cell.heading}` : 'Quasi-Stationary'}</b>
              </div>
              <div style="display:flex; justify-content:space-between; margin-bottom:3px;">
                <span style="color:#94a3b8;">Total Discharges:</span>
                <b>${cell.totalStrikes.toLocaleString()}</b>
              </div>
              <div style="display:flex; justify-content:space-between; margin-bottom:3px;">
                <span style="color:#94a3b8;">CG / IC Ratio:</span>
                <span><b style="color:#ef4444;">${cell.totalCG} CG</b> · <b style="color:#38bdf8;">${cell.totalIC} IC</b></span>
              </div>
              <div style="display:flex; justify-content:space-between; margin-bottom:3px;">
                <span style="color:#94a3b8;">Peak Amplitude:</span>
                <b style="color:#f97316;">${cell.maxKa.toFixed(1)} kA ${isSevere ? '🔥' : ''}</b>
              </div>
              <div style="display:flex; justify-content:space-between;">
                <span style="color:#94a3b8;">Track Points:</span>
                <b>${cell.trajectory.length} steps</b>
              </div>
            </div>
          `;

          const marker = L.marker([headPt.lat, headPt.lng], { icon: centroidIcon })
            .bindPopup(popupContent);

          tracksGroup.addLayer(marker);
        });
      }
    }
  }

  // Expose Singleton
  window.StormCellTracker = new StormCellTrackerEngine();

})(window);
