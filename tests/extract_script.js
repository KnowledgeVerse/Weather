const fs = require('fs');
const india = fs.readFileSync('India.html', 'utf8');

const funcsToExtract = [
  'cycleStormTrailMode',
  'setStormTrailMode',
  'updateStormTracksTelemetryHud',
  'buildStrikePopupContent',
  'renderLightningMarkers',
  'updateStatistics',
  'getRelativeTime',
  'positionFixedDropdown',
  'toggleMtbDropdown',
  'setLightningSource',
  'setTimePreset',
  'onTierFilterChange',
  'showToast',
  'openDeepAnalysisModal',
  'toggleStormPolygonLayer',
  'toggleStormVectorLayer',
  'toggleGjbDropdown',
  'openAllControlsModal',
  'closeAllControlsModal',
  'syncAllControlsUI',
  'repositionOpenedDropdowns',
  'setupGjbDropdownInteractions',
  'setDssClassificationMode',
  'calculateStrikeDensities',
  'updateDssCloudLegend'
];

let extracted = '';
const lines = india.split('\n');

funcsToExtract.forEach(fn => {
  const startIdx = lines.findIndex(l => l.includes(`function ${fn}(`) || l.includes(`function ${fn} (`));
  if (startIdx === -1) {
    console.warn('Could not find function:', fn);
    return;
  }
  let braceCount = 0;
  let started = false;
  let endIdx = -1;
  for (let i = startIdx; i < lines.length; i++) {
    const l = lines[i];
    for (let c of l) {
      if (c === '{') { braceCount++; started = true; }
      else if (c === '}') {
        braceCount--;
        if (started && braceCount === 0) {
          endIdx = i;
          break;
        }
      }
    }
    if (endIdx !== -1) break;
  }
  if (endIdx !== -1) {
    const fnCode = lines.slice(startIdx, endIdx + 1).join('\n');
    extracted += `\n    // ── ${fn} ──\n` + fnCode + '\n';
    console.log('Extracted', fn, 'lines:', endIdx - startIdx + 1);
  } else {
    console.warn('Could not find end of function:', fn);
  }
});

fs.writeFileSync('tests/extracted_missing_funcs.js', extracted);
console.log('Total extracted length:', extracted.length);
