<?php
// save_lightning.php — Endpoint to save lightning strokes to SQLite
ob_start();
error_reporting(0);
ini_set('display_errors', '0');

header('Content-Type: application/json; charset=UTF-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

require_once __DIR__ . '/db_config_lightning.php';

$raw = file_get_contents('php://input');
$data = @json_decode($raw, true);

if (!$data) {
    echo json_encode(["status" => "error", "message" => "Invalid JSON payload"]);
    exit();
}

// Support single object or array of strokes
$strokes = isset($data['strokes']) && is_array($data['strokes']) ? $data['strokes'] : (isset($data[0]) ? $data : [$data]);

if (empty($strokes)) {
    echo json_encode(["status" => "error", "message" => "No strokes provided"]);
    exit();
}

// Load Bihar GeoJSON if needed for district matching
$baseDir = dirname(__DIR__);
$geojsonFile = $baseDir . '/data/bihar_districts_wgs84.json';
$biharDistricts = [];
if (file_exists($geojsonFile)) {
    $rawGeo = @file_get_contents($geojsonFile);
    if ($rawGeo) {
        $parsed = @json_decode($rawGeo, true);
        if ($parsed && !empty($parsed['features'])) {
            $biharDistricts = $parsed['features'];
        }
    }
}

function pointInPolyFast($x, $y, $polygon) {
    $inside = false;
    $n = count($polygon);
    if ($n < 3) return false;
    $p1 = $polygon[0];
    for ($i = 1; $i <= $n; $i++) {
        $p2 = $polygon[$i % $n];
        if ($y > min($p1[1], $p2[1])) {
            if ($y <= max($p1[1], $p2[1])) {
                if ($x <= max($p1[0], $p2[0])) {
                    if ($p1[1] != $p2[1]) {
                        $xinters = ($y - $p1[1]) * ($p2[0] - $p1[0]) / ($p2[1] - $p1[1]) + $p1[0];
                    }
                    if ($p1[0] == $p2[0] || $x <= $xinters) {
                        $inside = !$inside;
                    }
                }
            }
        }
        $p1 = $p2;
    }
    return $inside;
}

function resolveDistrictSingle($lat, $lon, &$biharDistricts) {
    if (empty($biharDistricts)) return 'Unknown';
    foreach ($biharDistricts as $feat) {
        $props = $feat['properties'] ?? [];
        $bbox = $props['bbox'] ?? null;
        if ($bbox) {
            if ($lon < $bbox[0] || $lon > $bbox[2] || $lat < $bbox[1] || $lat > $bbox[3]) {
                continue;
            }
        }
        $geom = $feat['geometry'] ?? [];
        $gType = $geom['type'] ?? '';
        $coords = $geom['coordinates'] ?? [];
        if ($gType === 'Polygon' && !empty($coords[0])) {
            if (pointInPolyFast($lon, $lat, $coords[0])) {
                return $props['district'] ?? 'Unknown';
            }
        } elseif ($gType === 'MultiPolygon') {
            foreach ($coords as $poly) {
                if (!empty($poly[0]) && pointInPolyFast($lon, $lat, $poly[0])) {
                    return $props['district'] ?? 'Unknown';
                }
            }
        }
    }
    if ($lat >= 21.0 && $lat <= 28.5 && $lon >= 83.0 && $lon <= 89.0) {
        return "Bihar Border Region";
    }
    return "Outside Region";
}

require_once __DIR__ . '/geo_helpers.php';

$stmt = $pdo_lightning->prepare("
    INSERT OR IGNORE INTO lightning_strokes 
    (stroke_time, district, block, state, latitude, longitude, age_category, source, intensity_ka, stroke_hash)
    VALUES (:st, :dist, :block, :state, :lat, :lng, :tier, :src, :ka, :hash)
");

$inserted = 0;
$nowTime = time();

$pdo_lightning->beginTransaction();
foreach ($strokes as $s) {
    $lat = isset($s['lat']) ? floatval($s['lat']) : (isset($s['latitude']) ? floatval($s['latitude']) : 0);
    $lng = isset($s['lng']) ? floatval($s['lng']) : (isset($s['longitude']) ? floatval($s['longitude']) : 0);
    if ($lat == 0 && $lng == 0) continue;

    $dist = !empty($s['district']) && $s['district'] !== 'Unknown' && $s['district'] !== 'Active Weather Zone' 
            ? trim($s['district']) 
            : resolveDistrictSingle($lat, $lng, $biharDistricts);
            
    $state = ($dist && !in_array($dist, ['Outside Region', 'India Region', 'Bihar Border Region', 'Unknown'])) ? 'Bihar' : ($dist === 'Bihar Border Region' ? 'Border' : 'Other');

    $block = !empty($s['block']) ? trim($s['block']) : null;
    if (!$block && $state === 'Bihar') {
        $geoInfo = resolveSubdistrictAndDistrict($lat, $lng);
        $block = $geoInfo['block'] ?? null;
        if ((!$dist || in_array($dist, ['Unknown', 'Active Weather Zone'])) && !empty($geoInfo['district'])) {
            $dist = $geoInfo['district'];
        }
    }

    // Parse time
    $tsRaw = !empty($s['timestamp']) ? $s['timestamp'] : (!empty($s['stroke_time']) ? $s['stroke_time'] : 'now');
    $dt = new DateTime($tsRaw, new DateTimeZone('Asia/Kolkata'));
    $timeStr = $dt->format('Y-m-d H:i:s');
    $strokeTimeUnix = $dt->getTimestamp();

    $ageMins = ($nowTime - $strokeTimeUnix) / 60;
    $tier = !empty($s['tier']) ? $s['tier'] : (!empty($s['age_category']) ? $s['age_category'] : ($ageMins < 30 ? 'red' : ($ageMins < 60 ? 'yellow' : ($ageMins < 90 ? 'green' : 'archived'))));
    $source = !empty($s['source']) ? $s['source'] : 'CLIENT';
    $intensity = isset($s['intensity_ka']) ? floatval($s['intensity_ka']) : 0.0;

    $hash = sprintf("%s_%.3f_%.3f", $timeStr, $lat, $lng);

    $stmt->execute([
        ':st'    => $timeStr,
        ':dist'  => $dist,
        ':block' => $block,
        ':state' => $state,
        ':lat'   => $lat,
        ':lng'   => $lng,
        ':tier'  => $tier,
        ':src'   => $source,
        ':ka'    => $intensity,
        ':hash'  => $hash
    ]);
    if ($stmt->rowCount() > 0) {
        $inserted++;
    }
}
$pdo_lightning->commit();

ob_end_clean();
echo json_encode([
    "status"   => "success",
    "received" => count($strokes),
    "inserted" => $inserted
]);
?>
