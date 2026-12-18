const fs = require('fs');
let bihar = fs.readFileSync('Bihar.html', 'utf8');

const oldSnip = 'function renderStateOutline(stateGeoData) {';
const start = bihar.indexOf(oldSnip);
const endSnip = 'if (!map.hasLayer(layers.stateOutline)) map.addLayer(layers.stateOutline);';
const end = bihar.indexOf(endSnip, start);

if (start === -1 || end === -1) {
  console.error('Could not find block:', start, end);
  process.exit(1);
}

const replacement = `function renderStateOutline(stateGeoData) {
      if (stateGeoData) _biharStateGeoData = stateGeoData;
      if (!_biharStateGeoData) return;

      layers.stateOutline.clearLayers();
      if (layers.stateGlow) layers.stateGlow.clearLayers();

      const glowPane = map.getPane('stateGlowPane');
      if (glowPane) glowPane.style.filter = 'none';

      // Use dedicated SVG vector renderers so strokes and glowing drop-shadows render with 100% crisp fidelity
      const svgGlowRenderer = L.svg({ pane: 'stateGlowPane' });
      const svgBorderRenderer = L.svg({ pane: 'stateBorderPane' });

      // 1. Multi-Tier Boundary Neon Glow (Follows Bihar's actual contour only)
      if (_glowIntensity > 0) {
        // Tier 1: Wide ambient halo diffusion
        L.geoJSON(_biharStateGeoData, {
          pane: 'stateGlowPane',
          renderer: svgGlowRenderer,
          style: {
            color: _glowColor,
            weight: _stateBorderWidth + 24,
            opacity: 0.18 * _glowIntensity,
            fill: false,
            interactive: false,
            lineCap: 'round',
            lineJoin: 'round'
          }
        }).addTo(layers.stateGlow);

        // Tier 2: Soft outer diffusion
        L.geoJSON(_biharStateGeoData, {
          pane: 'stateGlowPane',
          renderer: svgGlowRenderer,
          style: {
            color: _glowColor,
            weight: _stateBorderWidth + 14,
            opacity: 0.32 * _glowIntensity,
            fill: false,
            interactive: false,
            lineCap: 'round',
            lineJoin: 'round'
          }
        }).addTo(layers.stateGlow);

        // Tier 3: Vivid mid glow
        L.geoJSON(_biharStateGeoData, {
          pane: 'stateGlowPane',
          renderer: svgGlowRenderer,
          style: {
            color: _glowColor,
            weight: _stateBorderWidth + 6,
            opacity: 0.55 * _glowIntensity,
            fill: false,
            interactive: false,
            lineCap: 'round',
            lineJoin: 'round'
          }
        }).addTo(layers.stateGlow);

        // Tier 4: Intense core neon ring with drop-shadow directly on vector paths
        const coreGlowLayer = L.geoJSON(_biharStateGeoData, {
          pane: 'stateGlowPane',
          renderer: svgGlowRenderer,
          style: {
            color: _glowColor,
            weight: _stateBorderWidth + 2,
            opacity: 0.90 * _glowIntensity,
            fill: false,
            interactive: false,
            lineCap: 'round',
            lineJoin: 'round'
          },
          onEachFeature: (feature, layer) => {
            layer.on('add', () => {
              if (layer._path) {
                layer._path.style.filter = \`drop-shadow(0 0 \${Math.round(4 + _glowIntensity * 8)}px \${_glowColor})\`;
              }
            });
          }
        }).addTo(layers.stateGlow);

        coreGlowLayer.eachLayer(l => {
          if (l._path) {
            l._path.style.filter = \`drop-shadow(0 0 \${Math.round(4 + _glowIntensity * 8)}px \${_glowColor})\`;
          }
        });
      }

      // 2. High-contrast dark backing halo stroke for crisp demarcation against any basemap
      L.geoJSON(_biharStateGeoData, {
        pane: 'stateBorderPane',
        renderer: svgBorderRenderer,
        style: {
          color: '#020617',
          weight: _stateBorderWidth + 3.2,
          opacity: 0.70,
          fill: false,
          interactive: false,
          lineCap: 'round',
          lineJoin: 'round'
        }
      }).addTo(layers.stateOutline);

      // 3. Main bold outer perimeter border
      L.geoJSON(_biharStateGeoData, {
        pane: 'stateBorderPane',
        renderer: svgBorderRenderer,
        style: {
          color: _stateBorderColor,
          weight: _stateBorderWidth,
          opacity: 1.0,
          fill: false,
          interactive: false,
          lineCap: 'round',
          lineJoin: 'round'
        }
      }).addTo(layers.stateOutline);

      `;

bihar = bihar.substring(0, start) + replacement + bihar.substring(end);
fs.writeFileSync('Bihar.html', bihar, 'utf8');
console.log('✅ Updated renderStateOutline with SVG renderers!');
