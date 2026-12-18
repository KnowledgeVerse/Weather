<?php
/**
 * ============================================================================
 * Public REST API — Lightning Records & Real-Time Data Feed
 * ============================================================================
 * Use this API on external websites, mobile apps, dashboards, or GIS maps
 * to fetch real-time and historical lightning strike records, summary stats,
 * district rankings, and GeoJSON features.
 *
 * CORS: Enabled for all origins (*) with preflight OPTIONS support.
 *
 * Supported Actions (?action=...):
 *  - records    : Paginated records with multi-criteria filtering (default)
 *  - latest     : Real-time latest strokes (last 15/30/60 mins, tickers, overlays)
 *  - stats      : Summary metrics, tier breakdown, top districts & trends
 *  - districts  : District-wise strike counts (ideal for thematic maps/tables)
 *  - geojson    : RFC 7946 GeoJSON FeatureCollection (direct Leaflet/Mapbox feed)
 *  - export     : CSV spreadsheet download
 * ============================================================================
 */

ob_start();
error_reporting(0);
ini_set('display_errors', '0');
date_default_timezone_set('Asia/Kolkata');

// Universal CORS Headers
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, Accept, Origin');
header('Access-Control-Max-Age: 86400');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: Sat, 26 Jul 1997 05:00:00 GMT');

// Handle CORS Preflight
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

require_once __DIR__ . '/db_config_lightning.php';
require_once __DIR__ . '/sync_lightning_feed.php';
require_once __DIR__ . '/nova_archive_helper.php';

// Sync live feed if needed (built-in 60s cooldown)
if (!isset($_GET['nosync'])) {
    @syncLightningData(false);
}

// Determine Action
$action = strtolower(trim($_GET['action'] ?? 'records'));
if (empty($action) || $action === 'list' || $action === 'get') {
    $action = 'records';
}

// Format check
$format = strtolower(trim($_GET['format'] ?? 'json'));
if ($action === 'geojson') {
    $action = 'records';
    $format = 'geojson';
}

// ----------------------------------------------------------------------------
// ACTION: Available Dates (Works in BOTH SQLite & Zero-DB Mode)
// ----------------------------------------------------------------------------
if ($action === 'available_dates') {
    $dataDir = dirname(__DIR__) . '/data';
    $dates = wxGetAvailableArchiveDates($dataDir, $pdo_lightning);
    ob_end_clean();
    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode([
        'status' => 'success',
        'action' => 'available_dates',
        'count'  => count($dates),
        'dates'  => $dates
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit();
}

// ----------------------------------------------------------------------------
// Shared Helper: Query JSON Archives + Rolling Live Caches (Zero-DB & Fallback)
// ----------------------------------------------------------------------------
function wxQueryJsonArchivesAndLive($dataDir, $params) {
    $dateFrom  = $params['dateFrom'] ?? '';
    $dateTo    = $params['dateTo'] ?? '';
    $state     = strtolower($params['state'] ?? '');
    $district  = strtolower($params['district'] ?? '');
    $source    = strtolower($params['source'] ?? 'all');
    $tier      = strtolower($params['tier'] ?? '');
    $limit     = intval($params['limit'] ?? 15000);
    $bboxWest  = $params['bboxWest'] ?? null;
    $bboxSouth = $params['bboxSouth'] ?? null;
    $bboxEast  = $params['bboxEast'] ?? null;
    $bboxNorth = $params['bboxNorth'] ?? null;

    $candidateFiles = [];
    $archiveDir = $dataDir . '/archives';

    // Determine date range to scan archives
    $startDate = !empty($dateFrom) ? substr(str_replace('T', ' ', $dateFrom), 0, 10) : date('Y-m-d');
    $endDate   = !empty($dateTo)   ? substr(str_replace('T', ' ', $dateTo), 0, 10)   : $startDate;

    $tsStart = strtotime($startDate);
    $tsEnd   = strtotime($endDate);
    if ($tsStart && $tsEnd && $tsEnd >= $tsStart) {
        $days = min(31, intval(($tsEnd - $tsStart) / 86400) + 1);
        for ($d = 0; $d < $days; $d++) {
            $dStr = date('Y-m-d', $tsStart + ($d * 86400));
            $archF = $archiveDir . "/{$dStr}.json";
            if (file_exists($archF) && filesize($archF) > 20) {
                $candidateFiles[] = $archF;
            }
        }
    }

    // Always include live rolling caches if querying today, yesterday, or no date filter
    $todayStr = date('Y-m-d');
    $yesterdayStr = date('Y-m-d', time() - 86400);
    if (empty($dateFrom) || ($startDate <= $todayStr && $endDate >= $yesterdayStr)) {
        $liveFiles = [
            $dataDir . '/live_lightning_iitm_720m.json',
            $dataDir . '/live_lightning_iitm_180m.json',
            $dataDir . '/live_lightning_iitm.json',
            $dataDir . '/live_lightning.json',
            $dataDir . '/live_lightning_ildn.json',
            $dataDir . '/live_lightning_ildn_nova.json'
        ];
        foreach ($liveFiles as $lf) {
            if (file_exists($lf) && filesize($lf) > 50) {
                $candidateFiles[] = $lf;
            }
        }
    }

    $fromTs = !empty($dateFrom) ? strtotime(str_replace('T', ' ', $dateFrom)) : null;
    $toTs   = !empty($dateTo)   ? strtotime(str_replace('T', ' ', $dateTo))   : null;

    $dedup = [];
    foreach ($candidateFiles as $cf) {
        $parsed = @json_decode(@file_get_contents($cf), true);
        $rows = $parsed['records'] ?? ($parsed['strokes'] ?? []);
        if (!is_array($rows)) continue;

        foreach ($rows as $r) {
            if (!is_array($r)) continue;
            $tStr = wxNormalizeStrokeTimeStr($r);
            if (!$tStr) continue;
            $rTs = strtotime($tStr);
            if ($rTs === false) continue;

            if ($fromTs !== null && $rTs < $fromTs) continue;
            if ($toTs !== null && $rTs > $toTs) continue;

            $lat = floatval($r['latitude'] ?? $r['lat'] ?? 0);
            $lng = floatval($r['longitude'] ?? $r['lng'] ?? 0);
            if ($lat == 0 && $lng == 0) continue;

            $rState = strtolower($r['state'] ?? '');
            $rDist  = strtolower($r['district'] ?? '');
            if (!empty($state) && $state !== 'all') {
                if ($state === 'bihar') {
                    $inBiharBbox = ($lat >= 24.0 && $lat <= 28.0 && $lng >= 83.0 && $lng <= 88.5);
                    $isBiharTag  = ($rState === 'bihar' || ($inBiharBbox && !in_array($rDist, ['india region', 'outside region', 'other', ''])));
                    if (!$isBiharTag) continue;
                } elseif ($rState !== $state) {
                    continue;
                }
            }

            if (!empty($district) && $district !== 'all' && $rDist !== $district) continue;
            $rSrc = strtolower($r['source'] ?? '');
            if (!empty($source) && $source !== 'all' && $rSrc !== $source) continue;
            $rTier = strtolower($r['age_category'] ?? $r['tier'] ?? '');
            if (!empty($tier) && $tier !== 'all' && $rTier !== $tier) continue;

            if ($bboxWest !== null && $bboxSouth !== null && $bboxEast !== null && $bboxNorth !== null) {
                if ($lat < $bboxSouth || $lat > $bboxNorth || $lng < $bboxWest || $lng > $bboxEast) continue;
            }

            if (empty($r['stroke_time'])) $r['stroke_time'] = $tStr;
            if (empty($r['latitude']))    $r['latitude']    = $lat;
            if (empty($r['longitude']))   $r['longitude']   = $lng;
            if (empty($r['lat']))         $r['lat']         = $lat;
            if (empty($r['lng']))         $r['lng']         = $lng;

            $key = $r['id'] ?? "{$tStr}_{$lat}_{$lng}";
            $dedup[$key] = $r;
        }
    }

    $results = array_values($dedup);
    usort($results, fn($a, $b) => strcmp($b['stroke_time'] ?? '', $a['stroke_time'] ?? ''));
    if (count($results) > $limit) {
        $results = array_slice($results, 0, $limit);
    }
    return $results;
}

// Weather X Zero-DB Mode: Full Date/Time & Spatial Query over Daily JSON Archives + Live Feeds
if ($pdo_lightning === null) {
    $dataDir    = dirname(__DIR__) . '/data';
    $limit      = min(15000, max(1, intval($_GET['limit'] ?? 15000)));
    $district   = trim($_GET['district'] ?? '');
    $state      = trim($_GET['state'] ?? '');
    $source     = strtolower(trim($_GET['source'] ?? 'all'));
    $tier       = strtolower(trim($_GET['tier'] ?? ''));
    $dateFrom   = trim($_GET['date_from'] ?? '');
    $dateTo     = trim($_GET['date_to'] ?? '');
    $singleDate = trim($_GET['date'] ?? '');
    $hours      = isset($_GET['hours']) ? floatval($_GET['hours']) : null;
    $minutes    = isset($_GET['minutes']) ? intval($_GET['minutes']) : null;
    $preset     = strtolower(trim($_GET['preset'] ?? ''));
    $bboxWest   = isset($_GET['west'])  ? floatval($_GET['west'])  : null;
    $bboxSouth  = isset($_GET['south']) ? floatval($_GET['south']) : null;
    $bboxEast   = isset($_GET['east'])  ? floatval($_GET['east'])  : null;
    $bboxNorth  = isset($_GET['north']) ? floatval($_GET['north']) : null;

    $now = time();
    if (!empty($singleDate)) {
        $dateFrom = $singleDate . ' 00:00:00';
        $dateTo   = $singleDate . ' 23:59:59';
    } elseif ($hours !== null && $hours > 0) {
        $dateFrom = date('Y-m-d H:i:s', $now - intval($hours * 3600));
        $dateTo   = date('Y-m-d H:i:s', $now);
    } elseif ($minutes !== null && $minutes > 0) {
        $dateFrom = date('Y-m-d H:i:s', $now - ($minutes * 60));
        $dateTo   = date('Y-m-d H:i:s', $now);
    } elseif (!empty($preset)) {
        if ($preset === 'today') {
            $dateFrom = date('Y-m-d 00:00:00', $now);
            $dateTo   = date('Y-m-d 23:59:59', $now);
        } elseif ($preset === 'yesterday') {
            $y = $now - 86400;
            $dateFrom = date('Y-m-d 00:00:00', $y);
            $dateTo   = date('Y-m-d 23:59:59', $y);
        }
    }

    if (!empty($dateFrom)) {
        $dateFrom = str_replace('T', ' ', $dateFrom);
        if (strlen($dateFrom) === 10) $dateFrom .= ' 00:00:00';
        elseif (strlen($dateFrom) === 16) $dateFrom .= ':00';
    }
    if (!empty($dateTo)) {
        $dateTo = str_replace('T', ' ', $dateTo);
        if (strlen($dateTo) === 10) $dateTo .= ' 23:59:59';
        elseif (strlen($dateTo) === 16) $dateTo .= ':59';
    }

    $records = wxQueryJsonArchivesAndLive($dataDir, [
        'dateFrom'  => $dateFrom,
        'dateTo'    => $dateTo,
        'state'     => $state,
        'district'  => $district,
        'source'    => $source,
        'tier'      => $tier,
        'limit'     => $limit,
        'bboxWest'  => $bboxWest,
        'bboxSouth' => $bboxSouth,
        'bboxEast'  => $bboxEast,
        'bboxNorth' => $bboxNorth
    ]);
    $totalCount = count($records);

    if ($format === 'geojson') {
        $features = [];
        foreach ($records as $r) {
            $lat = $r['lat'] ?? $r['latitude'] ?? null;
            $lng = $r['lng'] ?? $r['longitude'] ?? null;
            if ($lat !== null && $lng !== null) {
                $features[] = [
                    'type'     => 'Feature',
                    'geometry' => ['type' => 'Point', 'coordinates' => [(float)$lng, (float)$lat]],
                    'properties' => $r
                ];
            }
        }
        ob_end_clean();
        header('Content-Type: application/geo+json; charset=UTF-8');
        echo json_encode([
            'type'     => 'FeatureCollection',
            'features' => $features,
            'source'   => 'Weather X Archive + Live Cache'
        ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        exit();
    }

    ob_end_clean();
    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode([
        'status'  => 'success',
        'mode'    => 'weatherx_archive_and_live_cache',
        'total'   => $totalCount,
        'count'   => $totalCount,
        'filters_applied' => [
            'date_from' => $dateFrom ?: null,
            'date_to'   => $dateTo ?: null,
            'state'     => $state ?: 'all',
            'district'  => $district ?: 'all'
        ],
        'records' => $records,
        'summary' => [
            'total_strikes'    => $totalCount,
            'unique_districts' => count(array_unique(array_filter(array_column($records, 'district'))))
        ]
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit();
}

// ----------------------------------------------------------------------------
// Request Parameters
// ----------------------------------------------------------------------------
$page       = max(1, intval($_GET['page'] ?? 1));
$limit      = intval($_GET['limit'] ?? 50);
if ($limit <= 0) $limit = 50;
if ($limit > 15000) $limit = 15000;
$offset     = ($page - 1) * $limit;

$district   = trim($_GET['district'] ?? '');
$block      = trim($_GET['block'] ?? '');
$state      = trim($_GET['state'] ?? '');
$source     = strtolower(trim($_GET['source'] ?? 'all'));
$tier       = strtolower(trim($_GET['tier'] ?? ''));
$season     = strtolower(trim($_GET['season'] ?? ''));
$search     = trim($_GET['search'] ?? '');
$dateFrom   = trim($_GET['date_from'] ?? '');
$dateTo     = trim($_GET['date_to'] ?? '');
$singleDate = trim($_GET['date'] ?? '');
$hours      = isset($_GET['hours']) ? floatval($_GET['hours']) : null;
$minutes    = isset($_GET['minutes']) ? intval($_GET['minutes']) : null;
$preset     = strtolower(trim($_GET['preset'] ?? ''));
$sortField  = strtolower(trim($_GET['sort'] ?? 'stroke_time'));
$sortOrder  = strtoupper(trim($_GET['order'] ?? 'DESC')) === 'ASC' ? 'ASC' : 'DESC';

// Viewport Bounding Box Parameters (for progressive map loading)
$bboxWest   = isset($_GET['west'])  ? floatval($_GET['west'])  : null;
$bboxSouth  = isset($_GET['south']) ? floatval($_GET['south']) : null;
$bboxEast   = isset($_GET['east'])  ? floatval($_GET['east'])  : null;
$bboxNorth  = isset($_GET['north']) ? floatval($_GET['north']) : null;
$zoom       = isset($_GET['zoom'])  ? intval($_GET['zoom'])    : null;

// Handle Presets & Relative Time Shortcuts
$now = time();
if (!empty($singleDate)) {
    $dateFrom = $singleDate . ' 00:00:00';
    $dateTo   = $singleDate . ' 23:59:59';
} elseif ($hours !== null && $hours > 0) {
    $dateFrom = date('Y-m-d H:i:s', $now - intval($hours * 3600));
    $dateTo   = date('Y-m-d H:i:s', $now);
} elseif ($minutes !== null && $minutes > 0) {
    $dateFrom = date('Y-m-d H:i:s', $now - ($minutes * 60));
    $dateTo   = date('Y-m-d H:i:s', $now);
} elseif (!empty($preset)) {
    switch ($preset) {
        case 'today':
            $dateFrom = date('Y-m-d 00:00:00', $now);
            $dateTo   = date('Y-m-d 23:59:59', $now);
            break;
        case 'yesterday':
            $y = $now - 86400;
            $dateFrom = date('Y-m-d 00:00:00', $y);
            $dateTo   = date('Y-m-d 23:59:59', $y);
            break;
        case '1h':
            $dateFrom = date('Y-m-d H:i:s', $now - 3600);
            $dateTo   = date('Y-m-d H:i:s', $now);
            break;
        case '6h':
            $dateFrom = date('Y-m-d H:i:s', $now - (6 * 3600));
            $dateTo   = date('Y-m-d H:i:s', $now);
            break;
        case '7d':
        case 'week':
            $dateFrom = date('Y-m-d 00:00:00', $now - (7 * 86400));
            $dateTo   = date('Y-m-d 23:59:59', $now);
            break;
        case 'month':
            $dateFrom = date('Y-m-01 00:00:00', $now);
            $dateTo   = date('Y-m-t 23:59:59', $now);
            break;
        case 'year':
            $dateFrom = date('Y-01-01 00:00:00', $now);
            $dateTo   = date('Y-12-31 23:59:59', $now);
            break;
        case 'winter':
            $season = 'winter';
            break;
        case 'pre-monsoon':
            $season = 'pre-monsoon';
            break;
        case 'monsoon':
            $season = 'monsoon';
            break;
        case 'post-monsoon':
            $season = 'post-monsoon';
            break;
        case 'all':
            $dateFrom = '';
            $dateTo   = '';
            break;
    }
}

// ----------------------------------------------------------------------------
// Build SQL WHERE Conditions
// ----------------------------------------------------------------------------
$where = [];
$params = [];

if (!empty($dateFrom)) {
    $dateFrom = str_replace('T', ' ', $dateFrom);
    if (strlen($dateFrom) === 10) $dateFrom .= ' 00:00:00';
    elseif (strlen($dateFrom) === 16) $dateFrom .= ':00';
    $where[] = "stroke_time >= :date_from";
    $params[':date_from'] = $dateFrom;
}
if (!empty($dateTo)) {
    $dateTo = str_replace('T', ' ', $dateTo);
    if (strlen($dateTo) === 10) $dateTo .= ' 23:59:59';
    elseif (strlen($dateTo) === 16) $dateTo .= ':59';
    $where[] = "stroke_time <= :date_to";
    $params[':date_to'] = $dateTo;
}

if (!empty($district) && strtolower($district) !== 'all') {
    $distList = array_filter(array_map('trim', explode(',', $district)));
    if (!empty($distList)) {
        $distPlaceholders = [];
        foreach ($distList as $i => $d) {
            $key = ":dist_{$i}";
            $distPlaceholders[] = $key;
            $params[$key] = strtoupper($d);
        }
        $where[] = "UPPER(district) IN (" . implode(',', $distPlaceholders) . ")";
    }
}

if (!empty($block) && strtolower($block) !== 'all') {
    $blockList = array_filter(array_map('trim', explode(',', $block)));
    if (!empty($blockList)) {
        $blockPlaceholders = [];
        foreach ($blockList as $i => $b) {
            $key = ":block_{$i}";
            $blockPlaceholders[] = $key;
            $params[$key] = strtoupper($b);
        }
        $where[] = "UPPER(block) IN (" . implode(',', $blockPlaceholders) . ")";
    }
}

if (!empty($state) && strtolower($state) !== 'all') {
    $where[] = "UPPER(state) = :state";
    $params[':state'] = strtoupper($state);
}

if (!empty($tier) && $tier !== 'all') {
    $where[] = "LOWER(age_category) = :tier";
    $params[':tier'] = strtolower($tier);
}

if (!empty($season) && $season !== 'all') {
    if ($season === 'winter') {
        $where[] = "strftime('%m', stroke_time) IN ('01', '02')";
    } elseif ($season === 'pre-monsoon') {
        $where[] = "strftime('%m', stroke_time) IN ('03', '04', '05')";
    } elseif ($season === 'monsoon') {
        $where[] = "strftime('%m', stroke_time) IN ('06', '07', '08', '09')";
    } elseif ($season === 'post-monsoon') {
        $where[] = "strftime('%m', stroke_time) IN ('10', '11', '12')";
    }
}

if (!empty($source) && $source !== 'all') {
    $where[] = "UPPER(source) = :source";
    $params[':source'] = strtoupper($source);
}

if (!empty($search)) {
    $where[] = "(UPPER(district) LIKE :search OR UPPER(block) LIKE :search OR stroke_time LIKE :search OR source LIKE :search OR CAST(id AS TEXT) = :search_exact)";
    $params[':search'] = "%" . strtoupper($search) . "%";
    $params[':search_exact'] = $search;
}

// Viewport Bounding Box Filter (spatial queries use idx_lat_lng index)
if ($bboxWest !== null && $bboxSouth !== null && $bboxEast !== null && $bboxNorth !== null) {
    // Apply 10% padding to avoid popping at edges
    $latPad = abs($bboxNorth - $bboxSouth) * 0.10;
    $lngPad = abs($bboxEast - $bboxWest) * 0.10;
    $where[] = "latitude BETWEEN :bbox_south AND :bbox_north";
    $where[] = "longitude BETWEEN :bbox_west AND :bbox_east";
    $params[':bbox_south'] = $bboxSouth - $latPad;
    $params[':bbox_north'] = $bboxNorth + $latPad;
    $params[':bbox_west']  = $bboxWest - $lngPad;
    $params[':bbox_east']  = $bboxEast + $lngPad;

    // Auto-adjust limit based on zoom level for progressive density
    if ($zoom !== null && !isset($_GET['limit'])) {
        if ($zoom <= 5)       $limit = 3000;
        elseif ($zoom <= 7)   $limit = 5000;
        elseif ($zoom <= 10)  $limit = 8000;
        else                  $limit = 12000;
    }
}

$whereClause = !empty($where) ? "WHERE " . implode(" AND ", $where) : "";

// Safe sort columns
$allowedSorts = ['stroke_time', 'id', 'district', 'intensity_ka', 'age_category'];
if (!in_array($sortField, $allowedSorts)) {
    $sortField = 'stroke_time';
}

// ----------------------------------------------------------------------------
// ACTION: CSV Export
// ----------------------------------------------------------------------------
if ($action === 'export' || $format === 'csv') {
    ob_end_clean();
    header('Content-Type: text/csv; charset=UTF-8');
    header('Content-Disposition: attachment; filename="lightning_records_' . date('Ymd_His') . '.csv"');
    
    $out = fopen('php://output', 'w');
    fprintf($out, chr(0xEF).chr(0xBB).chr(0xBF)); // UTF-8 BOM
    fputcsv($out, ['ID', 'Stroke Time (IST)', 'District', 'Block', 'State', 'Latitude', 'Longitude', 'Alert Tier', 'Intensity (kA)', 'Source']);

    $exportSql = "SELECT id, stroke_time, district, block, state, latitude, longitude, age_category, intensity_ka, source 
                  FROM lightning_strokes {$whereClause} 
                  ORDER BY {$sortField} {$sortOrder} LIMIT 10000";
    $stmt = $pdo_lightning->prepare($exportSql);
    $stmt->execute($params);
    while ($row = $stmt->fetch()) {
        fputcsv($out, [
            $row['id'],
            $row['stroke_time'],
            $row['district'],
            $row['block'] ?? '',
            $row['state'],
            $row['latitude'],
            $row['longitude'],
            strtoupper($row['age_category']),
            $row['intensity_ka'] ?? 0,
            $row['source']
        ]);
    }
    fclose($out);
    exit();
}

// ----------------------------------------------------------------------------
// ACTION: Latest / Real-Time Feed
// ----------------------------------------------------------------------------
if ($action === 'latest' || $action === 'live') {
    $liveMinutes = $minutes ? $minutes : ($hours ? intval($hours * 60) : 60);
    $liveLimit   = isset($_GET['limit']) ? min(10000, max(1, intval($_GET['limit']))) : 2500;

    $liveWhere = ["stroke_time >= :since_time"];
    $liveParams = [':since_time' => date('Y-m-d H:i:s', $now - ($liveMinutes * 60))];

    if (!empty($state) && strtolower($state) !== 'all') {
        $liveWhere[] = "UPPER(state) = :live_state";
        $liveParams[':live_state'] = strtoupper($state);
    }
    if (!empty($district) && strtolower($district) !== 'all') {
        $liveWhere[] = "UPPER(district) = :live_dist";
        $liveParams[':live_dist'] = strtoupper($district);
    }
    if (!empty($block) && strtolower($block) !== 'all') {
        $liveWhere[] = "UPPER(block) = :live_block";
        $liveParams[':live_block'] = strtoupper($block);
    }
    if (!empty($tier) && $tier !== 'all') {
        $liveWhere[] = "LOWER(age_category) = :live_tier";
        $liveParams[':live_tier'] = strtolower($tier);
    }
    if (!empty($source) && $source !== 'all') {
        $liveWhere[] = "UPPER(source) = :live_source";
        $liveParams[':live_source'] = strtoupper($source);
    }
    // Viewport bounding box for live feed
    if ($bboxWest !== null && $bboxSouth !== null && $bboxEast !== null && $bboxNorth !== null) {
        $latPad = abs($bboxNorth - $bboxSouth) * 0.10;
        $lngPad = abs($bboxEast - $bboxWest) * 0.10;
        $liveWhere[] = "latitude BETWEEN :live_bbox_south AND :live_bbox_north";
        $liveWhere[] = "longitude BETWEEN :live_bbox_west AND :live_bbox_east";
        $liveParams[':live_bbox_south'] = $bboxSouth - $latPad;
        $liveParams[':live_bbox_north'] = $bboxNorth + $latPad;
        $liveParams[':live_bbox_west']  = $bboxWest - $lngPad;
        $liveParams[':live_bbox_east']  = $bboxEast + $lngPad;
        // Auto-adjust live limit based on zoom
        if ($zoom !== null) {
            if ($zoom <= 5)       $liveLimit = min($liveLimit, 3000);
            elseif ($zoom <= 7)   $liveLimit = min($liveLimit, 5000);
            elseif ($zoom <= 10)  $liveLimit = min($liveLimit, 8000);
        }
    }

    $liveSql = "SELECT id, stroke_time, district, block, state, latitude, longitude, age_category, intensity_ka, source 
                FROM lightning_strokes 
                WHERE " . implode(" AND ", $liveWhere) . " 
                ORDER BY stroke_time DESC 
                LIMIT {$liveLimit}";

    $stmt = $pdo_lightning->prepare($liveSql);
    $stmt->execute($liveParams);
    $records = $stmt->fetchAll();

    // Fallback: If DB returned 0 records and source is IITM or ALL, load fresh IITM cache
    if (empty($records) && ($source === 'iitm' || $source === 'all')) {
        $iitmCache = dirname(__DIR__) . '/data/live_lightning_iitm.json';
        if (file_exists($iitmCache)) {
            $raw = @file_get_contents($iitmCache);
            $parsed = @json_decode($raw, true);
            if ($parsed && !empty($parsed['records'])) {
                $records = array_slice($parsed['records'], 0, $liveLimit);
            }
        }
    }

    if ($format === 'geojson') {
        outputGeoJSON($records);
    }

    ob_end_clean();
    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode([
        'status'       => 'success',
        'api_version'  => '1.0',
        'action'       => 'latest',
        'timestamp'    => date('Y-m-d H:i:s'),
        'window_mins'  => $liveMinutes,
        'count'        => count($records),
        'records'      => $records
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit();
}

// ----------------------------------------------------------------------------
// ACTION: Summary Stats
// ----------------------------------------------------------------------------
if ($action === 'stats' || $action === 'summary') {
    // Total count in current filter
    $countSql = "SELECT COUNT(*) FROM lightning_strokes {$whereClause}";
    $stmtCount = $pdo_lightning->prepare($countSql);
    $stmtCount->execute($params);
    $totalFiltered = (int)$stmtCount->fetchColumn();

    // Quick standard metrics (all-time or today-based)
    $todayStart = date('Y-m-d 00:00:00');
    $h1Start    = date('Y-m-d H:i:s', $now - 3600);
    $h6Start    = date('Y-m-d H:i:s', $now - (6 * 3600));
    $h24Start   = date('Y-m-d H:i:s', $now - (24 * 3600));
    $d7Start    = date('Y-m-d 00:00:00', $now - (7 * 86400));

    $metricsStmt = $pdo_lightning->query("
        SELECT
            COUNT(*) as all_time_total,
            SUM(CASE WHEN stroke_time >= '{$todayStart}' THEN 1 ELSE 0 END) as today_total,
            SUM(CASE WHEN stroke_time >= '{$h1Start}' THEN 1 ELSE 0 END) as last_1h_total,
            SUM(CASE WHEN stroke_time >= '{$h6Start}' THEN 1 ELSE 0 END) as last_6h_total,
            SUM(CASE WHEN stroke_time >= '{$h24Start}' THEN 1 ELSE 0 END) as last_24h_total,
            SUM(CASE WHEN stroke_time >= '{$d7Start}' THEN 1 ELSE 0 END) as last_7d_total,
            MAX(stroke_time) as latest_stroke_time
        FROM lightning_strokes
    ");
    $metrics = $metricsStmt->fetch() ?: [];

    // Tier Breakdown in current filter
    $tierSql = "SELECT age_category, COUNT(*) as count FROM lightning_strokes {$whereClause} GROUP BY age_category";
    $stmtTier = $pdo_lightning->prepare($tierSql);
    $stmtTier->execute($params);
    $tierRows = $stmtTier->fetchAll();
    $tierCounts = ['red' => 0, 'yellow' => 0, 'green' => 0];
    foreach ($tierRows as $tr) {
        $c = strtolower($tr['age_category'] ?? '');
        if (isset($tierCounts[$c])) {
            $tierCounts[$c] = (int)$tr['count'];
        }
    }

    // Top 10 Districts in current filter
    $topDistSql = "SELECT district, COUNT(*) as strike_count 
                   FROM lightning_strokes {$whereClause} 
                   GROUP BY district 
                   ORDER BY strike_count DESC 
                   LIMIT 10";
    $stmtTop = $pdo_lightning->prepare($topDistSql);
    $stmtTop->execute($params);
    $topDistricts = $stmtTop->fetchAll();

    ob_end_clean();
    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode([
        'status'             => 'success',
        'api_version'        => '1.0',
        'action'             => 'stats',
        'timestamp'          => date('Y-m-d H:i:s'),
        'filtered_total'     => $totalFiltered,
        'metrics'            => [
            'today'          => (int)($metrics['today_total'] ?? 0),
            'last_1_hour'    => (int)($metrics['last_1h_total'] ?? 0),
            'last_6_hours'   => (int)($metrics['last_6h_total'] ?? 0),
            'last_24_hours'  => (int)($metrics['last_24h_total'] ?? 0),
            'last_7_days'    => (int)($metrics['last_7d_total'] ?? 0),
            'all_time_total' => (int)($metrics['all_time_total'] ?? 0),
            'latest_stroke'  => $metrics['latest_stroke_time'] ?? null
        ],
        'tier_breakdown'     => $tierCounts,
        'top_districts'      => $topDistricts
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit();
}

// ----------------------------------------------------------------------------
// ACTION: District Strike Counts (for thematic heatmaps & ranking tables)
// ----------------------------------------------------------------------------
if ($action === 'districts') {
    $distSql = "SELECT district, COUNT(*) as strike_count, 
                       MAX(stroke_time) as last_stroke_time,
                       AVG(intensity_ka) as avg_intensity
                FROM lightning_strokes {$whereClause} 
                GROUP BY district 
                ORDER BY strike_count DESC";
    $stmtDist = $pdo_lightning->prepare($distSql);
    $stmtDist->execute($params);
    $districtsData = $stmtDist->fetchAll();

    ob_end_clean();
    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode([
        'status'         => 'success',
        'api_version'    => '1.0',
        'action'         => 'districts',
        'timestamp'      => date('Y-m-d H:i:s'),
        'total_districts'=> count($districtsData),
        'districts'      => $districtsData
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit();
}

// ----------------------------------------------------------------------------
// ACTION: Block Strike Counts (for subdistrict heatmaps & ranking tables)
// ----------------------------------------------------------------------------
if ($action === 'blocks') {
    $blockSql = "SELECT block, district, COUNT(*) as strike_count, 
                        MAX(stroke_time) as last_stroke_time,
                        AVG(intensity_ka) as avg_intensity
                 FROM lightning_strokes {$whereClause} " .
                 ($whereClause ? "AND" : "WHERE") . " block IS NOT NULL AND block != '' 
                 GROUP BY block, district 
                 ORDER BY strike_count DESC";
    $stmtBlock = $pdo_lightning->prepare($blockSql);
    $stmtBlock->execute($params);
    $blocksData = $stmtBlock->fetchAll();

    ob_end_clean();
    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode([
        'status'        => 'success',
        'api_version'   => '1.0',
        'action'        => 'blocks',
        'timestamp'     => date('Y-m-d H:i:s'),
        'total_blocks'  => count($blocksData),
        'blocks'        => $blocksData
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit();
}

// ----------------------------------------------------------------------------
// ACTION: Paginated Records (Default)
// ----------------------------------------------------------------------------
// Total matching count
$countSql = "SELECT COUNT(*) FROM lightning_strokes {$whereClause}";
$stmtCount = $pdo_lightning->prepare($countSql);
$stmtCount->execute($params);
$totalRecords = (int)$stmtCount->fetchColumn();

// Fetch records
$recordsSql = "SELECT id, stroke_time, district, block, state, latitude, longitude, age_category, intensity_ka, source, created_at 
               FROM lightning_strokes {$whereClause} 
               ORDER BY {$sortField} {$sortOrder} 
               LIMIT :limit OFFSET :offset";

$stmt = $pdo_lightning->prepare($recordsSql);
foreach ($params as $k => $v) {
    $stmt->bindValue($k, $v);
}
$stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
$stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
$stmt->execute();
$records = $stmt->fetchAll();

// Fallback to Daily JSON Archives + Rolling Live Feeds if SQLite returned 0 rows
if (empty($records) && $page === 1) {
    $archiveRecords = wxQueryJsonArchivesAndLive(dirname(__DIR__) . '/data', [
        'dateFrom'  => $dateFrom,
        'dateTo'    => $dateTo,
        'state'     => $state,
        'district'  => $district,
        'source'    => $source,
        'tier'      => $tier,
        'limit'     => $limit,
        'bboxWest'  => $bboxWest,
        'bboxSouth' => $bboxSouth,
        'bboxEast'  => $bboxEast,
        'bboxNorth' => $bboxNorth
    ]);
    if (!empty($archiveRecords)) {
        $records = $archiveRecords;
        $totalRecords = count($records);
    }
}

// Handle GeoJSON format output
if ($format === 'geojson') {
    outputGeoJSON($records, [
        'total' => $totalRecords,
        'page'  => $page,
        'limit' => $limit
    ]);
}

// Standard JSON Output
ob_end_clean();
header('Content-Type: application/json; charset=UTF-8');
echo json_encode([
    'status'       => 'success',
    'api_version'  => '1.0',
    'action'       => 'records',
    'timestamp'    => date('Y-m-d H:i:s'),
    'pagination'   => [
        'total_records' => $totalRecords,
        'page'          => $page,
        'limit'         => $limit,
        'total_pages'   => $limit > 0 ? ceil($totalRecords / $limit) : 1,
        'has_next'      => ($page * $limit) < $totalRecords,
        'has_prev'      => $page > 1
    ],
    'filters_applied' => [
        'date_from' => $dateFrom ?: null,
        'date_to'   => $dateTo ?: null,
        'district'  => $district ?: 'all',
        'state'     => $state ?: 'all',
        'tier'      => $tier ?: 'all',
        'season'    => $season ?: 'all',
        'search'    => $search ?: null,
        'bbox'      => ($bboxWest !== null) ? ['west' => $bboxWest, 'south' => $bboxSouth, 'east' => $bboxEast, 'north' => $bboxNorth] : null,
        'zoom'      => $zoom
    ],
    'count'        => count($records),
    'records'      => $records
], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
exit();

// ----------------------------------------------------------------------------
// Helper: Output GeoJSON FeatureCollection
// ----------------------------------------------------------------------------
function outputGeoJSON($rows, $meta = []) {
    $features = [];
    foreach ($rows as $row) {
        $features[] = [
            'type'       => 'Feature',
            'geometry'   => [
                'type'        => 'Point',
                'coordinates' => [
                    floatval($row['longitude']),
                    floatval($row['latitude'])
                ]
            ],
            'properties' => [
                'id'           => intval($row['id']),
                'stroke_time'  => $row['stroke_time'],
                'district'     => $row['district'],
                'state'        => $row['state'] ?? 'Bihar',
                'tier'         => $row['age_category'],
                'intensity_ka' => floatval($row['intensity_ka'] ?? 0),
                'source'       => $row['source'] ?? 'ILDN'
            ]
        ];
    }

    $geojson = [
        'type'        => 'FeatureCollection',
        'timestamp'   => date('Y-m-d H:i:s'),
        'metadata'    => $meta,
        'total_count' => count($features),
        'features'    => $features
    ];

    ob_end_clean();
    header('Content-Type: application/geo+json; charset=UTF-8');
    echo json_encode($geojson, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit();
}
