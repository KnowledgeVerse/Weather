<?php
// get_lightning.php — Advanced filtering & pagination API for Lightning Records
ob_start();
error_reporting(0);
ini_set('display_errors', '0');

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, Accept, Origin');
header('Access-Control-Max-Age: 86400');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: Sat, 26 Jul 1997 05:00:00 GMT');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

require_once __DIR__ . '/db_config_lightning.php';
require_once __DIR__ . '/sync_lightning_feed.php';
// Auto-sync live ILDN lightning data (cached with 60s cooldown)
@syncLightningData(false);

// Weather X Zero-DB Mode: Serve directly from rolling live JSON cache when SQLite is disabled
if ($pdo_lightning === null) {
    $cacheFile = dirname(__DIR__) . '/data/live_lightning.json';
    if (!file_exists($cacheFile)) {
        $cacheFile = dirname(__DIR__) . '/data/live_lightning_iitm.json';
    }
    $records = [];
    if (file_exists($cacheFile)) {
        $data = @json_decode(file_get_contents($cacheFile), true);
        if (!empty($data['records'])) {
            $records = $data['records'];
        } elseif (!empty($data['strokes'])) {
            $records = $data['strokes'];
        }
    }
    echo json_encode([
        'status' => 'success',
        'mode' => 'weatherx_live_cache',
        'total' => count($records),
        'records' => $records,
        'page' => 1,
        'limit' => count($records)
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit();
}

// Filter inputs
$dateFrom = trim($_GET['date_from'] ?? '');
$dateTo   = trim($_GET['date_to'] ?? '');
$district = trim($_GET['district'] ?? '');
$block    = trim($_GET['block'] ?? '');
$state    = trim($_GET['state'] ?? '');
$tier     = trim($_GET['tier'] ?? '');
$season   = trim($_GET['season'] ?? '');
$search   = trim($_GET['search'] ?? '');
$searchMode = strtoupper(trim($_GET['search_mode'] ?? 'AND'));
$format   = trim($_GET['format'] ?? '');
$export   = isset($_GET['export']) && $_GET['export'] == '1';

$page  = max(1, intval($_GET['page'] ?? 1));
$limit = intval($_GET['limit'] ?? 50);
if ($limit <= 0) $limit = 50;
if ($limit > 5000) $limit = 5000;
$offset = ($page - 1) * $limit;

$where = [];
$params = [];

// Date filters
if (!empty($dateFrom)) {
    if (strlen($dateFrom) === 10) $dateFrom .= ' 00:00:00';
    $where[] = "stroke_time >= :date_from";
    $params[':date_from'] = $dateFrom;
}
if (!empty($dateTo)) {
    if (strlen($dateTo) === 10) $dateTo .= ' 23:59:59';
    $where[] = "stroke_time <= :date_to";
    $params[':date_to'] = $dateTo;
}

// District filter (handles comma-separated list like "PATNA,GAYA")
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

// Block filter (handles comma-separated list like "KOCHAS,BHAGWANPUR")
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

// State filter (defaults to Bihar if requested, or specific state)
if (!empty($state) && strtolower($state) !== 'all') {
    $where[] = "UPPER(state) = :state";
    $params[':state'] = strtoupper($state);
}

// Tier filter (red, yellow, green)
if (!empty($tier) && strtolower($tier) !== 'all') {
    $where[] = "age_category = :tier";
    $params[':tier'] = strtolower($tier);
}

// Season filter
if (!empty($season) && strtolower($season) !== 'all') {
    $s = strtolower($season);
    if ($s === 'winter') {
        $where[] = "strftime('%m', stroke_time) IN ('01', '02')";
    } elseif ($s === 'pre-monsoon') {
        $where[] = "strftime('%m', stroke_time) IN ('03', '04', '05')";
    } elseif ($s === 'monsoon') {
        $where[] = "strftime('%m', stroke_time) IN ('06', '07', '08', '09')";
    } elseif ($s === 'post-monsoon') {
        $where[] = "strftime('%m', stroke_time) IN ('10', '11', '12')";
    }
}

// Universal Search
if (!empty($search)) {
    $where[] = "(district LIKE :search OR block LIKE :search OR stroke_time LIKE :search OR source LIKE :search OR CAST(id AS TEXT) = :search_exact)";
    $params[':search'] = "%{$search}%";
    $params[':search_exact'] = $search;
}

$whereClause = !empty($where) ? "WHERE " . implode(" AND ", $where) : "";

// Handle CSV Export
if ($export || $format === 'csv') {
    ob_end_clean();
    header('Content-Type: text/csv; charset=UTF-8');
    header('Content-Disposition: attachment; filename="lightning_records_' . date('Ymd_His') . '.csv"');
    
    $out = fopen('php://output', 'w');
    // UTF-8 BOM for Excel
    fprintf($out, chr(0xEF).chr(0xBB).chr(0xBF));
    fputcsv($out, ['ID', 'Stroke Time (IST)', 'District', 'Block', 'State', 'Latitude', 'Longitude', 'Alert Tier', 'Source']);

    $exportSql = "SELECT id, stroke_time, district, block, state, latitude, longitude, age_category, source 
                  FROM lightning_strokes {$whereClause} 
                  ORDER BY stroke_time DESC LIMIT 10000";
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
            $row['source']
        ]);
    }
    fclose($out);
    exit();
}

// Get Total Count
$countSql = "SELECT COUNT(*) as total FROM lightning_strokes {$whereClause}";
$stmtCount = $pdo_lightning->prepare($countSql);
$stmtCount->execute($params);
$totalRecords = intval($stmtCount->fetchColumn());

// Get Records
$recordsSql = "SELECT id, stroke_time, district, block, state, latitude, longitude, age_category, source, intensity_ka, created_at 
               FROM lightning_strokes {$whereClause} 
               ORDER BY stroke_time DESC 
               LIMIT :limit OFFSET :offset";

$stmt = $pdo_lightning->prepare($recordsSql);
foreach ($params as $k => $v) {
    $stmt->bindValue($k, $v);
}
$stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
$stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
$stmt->execute();
$records = $stmt->fetchAll();

ob_end_clean();
header('Content-Type: application/json; charset=UTF-8');
echo json_encode([
    "status"        => "success",
    "total"         => $totalRecords,
    "page"          => $page,
    "limit"         => $limit,
    "total_pages"   => ceil($totalRecords / $limit),
    "records"       => $records
]);
?>
