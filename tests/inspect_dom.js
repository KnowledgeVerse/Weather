const fs = require('fs');
const dom = fs.readFileSync('tests/bihar_dom.html', 'utf8');
const mapIdx = dom.indexOf('id="map"');
console.log('map index:', mapIdx);
if (mapIdx !== -1) {
  console.log(dom.substring(mapIdx, mapIdx + 1500));
}
