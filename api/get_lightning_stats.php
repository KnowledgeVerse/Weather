<?php
// get_lightning_stats.php — Summary metrics & chart analytics for Lightning Dashboard
ob_start();
error_reporting(0);
ini_set('display_errors', '0');

header('Content-Type: application/json; charset=UTF-8');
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

// Weather X Zero-DB Mode: Serve summary stats directly from live rolling JSON cache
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
    
    $total = count($records);
    $redTier = 0;
    $yellowTier = 0;
    $greenTier = 0;
    $archivedTier = 0;
    $distCounts = [];
    $blockCounts = [];
    $phenCounts = ['CG' => 0, 'IC' => 0];

    foreach ($records as $r) {
        $tier = strtolower($r['tier'] ?? $r['age_category'] ?? 'archived');
        if ($tier === 'red') $redTier++;
        elseif ($tier === 'yellow') $yellowTier++;
        elseif ($tier === 'green') $greenTier++;
        else $archivedTier++;

        $dist = trim($r['district'] ?? '');
        if ($dist && !in_array($dist, ['Outside Region', 'India Region', 'Unknown'])) {
            $distCounts[$dist] = ($distCounts[$dist] ?? 0) + 1;
        }

        $blk = trim($r['block'] ?? '');
        if ($blk) {
            $bKey = $blk . '|' . $dist;
            if (!isset($blockCounts[$bKey])) {
                $blockCounts[$bKey] = ['block' => $blk, 'district' => $dist, 'count' => 0];
            }
            $blockCounts[$bKey]['count']++;
        }

        $type = strtoupper($r['stroke_type'] ?? 'CG');
        if ($type === 'IC') $phenCounts['IC']++;
        else $phenCounts['CG']++;
    }

    // Sort districts
    arsort($distCounts);
    $allDistricts = [];
    foreach ($distCounts as $d => $c) {
        $allDistricts[] = ['district' => $d, 'count' => $c];
    }
    $topDistrict = !empty($allDistricts) ? $allDistricts[0] : ['district' => 'Normal Conditions', 'count' => 0];

    // Sort blocks
    uasort($blockCounts, fn($a, $b) => $b['count'] - $a['count']);
    $allBlocks = array_values($blockCounts);
    $topBlock = !empty($allBlocks) ? $allBlocks[0] : ['block' => 'None', 'district' => 'None', 'count' => 0];

    echo json_encode([
        'status' => 'success',
        'mode' => 'weatherx_live_cache',
        'summary' => [
            'total'        => $total,
            'red_tier'     => $redTier,
            'yellow_tier'  => $yellowTier,
            'green_tier'   => $greenTier,
            'archived'     => $archivedTier,
            'top_district' => $topDistrict,
            'top_block'    => $topBlock
        ],
        'tier_chart' => [
            'red'      => $redTier,
            'yellow'   => $yellowTier,
            'green'    => $greenTier,
            'archived' => $archivedTier
        ],
        'all_districts' => $allDistricts,
        'top_districts' => array_slice($allDistricts, 0, 10),
        'all_blocks'    => $allBlocks,
        'phenomena'     => [
            ['phenomenon' => 'Cloud-to-Ground (CG)', 'count' => $phenCounts['CG']],
            ['phenomenon' => 'Intra-Cloud (IC)', 'count' => $phenCounts['IC']]
        ],
        'trend_30d'     => [
            ['date' => date('Y-m-d'), 'count' => $total]
        ],
        'calendar_heatmap' => []
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit();
}

$dateFrom = trim($_GET['date_from'] ?? '');
$dateTo   = trim($_GET['date_to'] ?? '');
$state    = trim($_GET['state'] ?? 'Bihar');
$district = trim($_GET['district'] ?? '');
$block    = trim($_GET['block'] ?? '');
$tier     = trim($_GET['tier'] ?? '');
$season   = trim($_GET['season'] ?? '');
$search   = trim($_GET['search'] ?? '');
$imdStd   = isset($_GET['imd_std']) && ($_GET['imd_std'] === '1' || $_GET['imd_std'] === 'true');

$where = [];
$params = [];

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
if (!empty($state) && strtolower($state) !== 'all') {
    $where[] = "UPPER(state) = :state";
    $params[':state'] = strtoupper($state);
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
if (!empty($tier) && strtolower($tier) !== 'all') {
    $where[] = "age_category = :tier";
    $params[':tier'] = strtolower($tier);
}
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
if (!empty($search)) {
    $where[] = "(district LIKE :search OR block LIKE :search OR stroke_time LIKE :search OR source LIKE :search)";
    $params[':search'] = "%{$search}%";
}

$whereClause = !empty($where) ? "WHERE " . implode(" AND ", $where) : "";

// 1. Total counts & tier breakdown
$tierSql = "SELECT 
    COUNT(*) as total,
    SUM(CASE WHEN age_category = 'red' THEN 1 ELSE 0 END) as red_count,
    SUM(CASE WHEN age_category = 'yellow' THEN 1 ELSE 0 END) as yellow_count,
    SUM(CASE WHEN age_category = 'green' THEN 1 ELSE 0 END) as green_count,
    SUM(CASE WHEN age_category = 'archived' THEN 1 ELSE 0 END) as archived_count
    FROM lightning_strokes {$whereClause}";

$stmt = $pdo_lightning->prepare($tierSql);
$stmt->execute($params);
$totals = $stmt->fetch();

$totalStrikes   = intval($totals['total'] ?? 0);
$redStrikes     = intval($totals['red_count'] ?? 0);
$yellowStrikes  = intval($totals['yellow_count'] ?? 0);
$greenStrikes   = intval($totals['green_count'] ?? 0);
$archivedStrikes= intval($totals['archived_count'] ?? 0);

// 2. Most Impacted District
$topDistSql = "SELECT district, COUNT(*) as cnt 
               FROM lightning_strokes {$whereClause} " . 
               ($whereClause ? "AND" : "WHERE") . " district NOT IN ('Outside Region', 'India Region', 'Bihar Border Region', 'Unknown') 
               GROUP BY district 
               ORDER BY cnt DESC LIMIT 1";
$stmt = $pdo_lightning->prepare($topDistSql);
$stmt->execute($params);
$topDistRow = $stmt->fetch();
$topDistrict = $topDistRow ? ['district' => $topDistRow['district'], 'count' => intval($topDistRow['cnt'])] : ['district' => 'None', 'count' => 0];

// 2b. Most Impacted Block
$topBlockSql = "SELECT block, district, COUNT(*) as cnt 
               FROM lightning_strokes {$whereClause} " . 
               ($whereClause ? "AND" : "WHERE") . " block IS NOT NULL AND block != '' 
               GROUP BY block, district 
               ORDER BY cnt DESC LIMIT 1";
$stmt = $pdo_lightning->prepare($topBlockSql);
$stmt->execute($params);
$topBlockRow = $stmt->fetch();
$topBlock = $topBlockRow ? ['block' => $topBlockRow['block'], 'district' => $topBlockRow['district'], 'count' => intval($topBlockRow['cnt'])] : ['block' => 'None', 'district' => 'None', 'count' => 0];

// 3. Last Strike Time & Location
$lastSql = "SELECT stroke_time, district, block, latitude, longitude 
            FROM lightning_strokes {$whereClause} 
            ORDER BY stroke_time DESC LIMIT 1";
$stmt = $pdo_lightning->prepare($lastSql);
$stmt->execute($params);
$lastStrike = $stmt->fetch() ?: null;

// 4. District-wise breakdown (All Bihar districts for Heatmap and Top 15 for chart)
$distBreakdownSql = "SELECT district, COUNT(*) as count 
                     FROM lightning_strokes {$whereClause} " .
                     ($whereClause ? "AND" : "WHERE") . " district NOT IN ('Outside Region', 'India Region', 'Bihar Border Region', 'Unknown') 
                     GROUP BY district 
                     ORDER BY count DESC";
$stmt = $pdo_lightning->prepare($distBreakdownSql);
$stmt->execute($params);
$allDistrictDistribution = $stmt->fetchAll();
$districtDistribution = array_slice($allDistrictDistribution, 0, 15);

// 4b. Block-wise breakdown (All Bihar blocks with strikes)
$blockBreakdownSql = "SELECT block, district, COUNT(*) as count 
                     FROM lightning_strokes {$whereClause} " .
                     ($whereClause ? "AND" : "WHERE") . " block IS NOT NULL AND block != '' 
                     GROUP BY block, district 
                     ORDER BY count DESC";
$stmt = $pdo_lightning->prepare($blockBreakdownSql);
$stmt->execute($params);
$allBlockDistribution = $stmt->fetchAll();
$blockDistribution = array_slice($allBlockDistribution, 0, 15);

// 5. Hourly Distribution (24-hour Diurnal Profile)
$hourlySql = "SELECT strftime('%H:00', stroke_time) as hour_slot, COUNT(*) as count 
              FROM lightning_strokes {$whereClause} 
              GROUP BY hour_slot 
              ORDER BY hour_slot ASC";
$stmt = $pdo_lightning->prepare($hourlySql);
$stmt->execute($params);
$hourlyDistribution = $stmt->fetchAll();

// 6. Last 30 Days Trend
$trendSql = "SELECT substr(stroke_time, 1, 10) as day, 
                    COUNT(*) as count,
                    COUNT(DISTINCT district) as district_count
             FROM lightning_strokes {$whereClause}
             GROUP BY day 
             ORDER BY day DESC LIMIT 30";
$stmt = $pdo_lightning->prepare($trendSql);
$stmt->execute($params);
$trend30d = array_reverse($stmt->fetchAll());

// 7. Top Phenomena / Strike Classifications
// Meteorological activity classification based on diurnal & intensity clustering
$phenSql = "SELECT 
    CASE 
        WHEN strftime('%H', stroke_time) BETWEEN '12' AND '17' THEN 'Afternoon Convective Storm'
        WHEN strftime('%H', stroke_time) BETWEEN '18' AND '22' THEN 'Severe Evening Squall'
        WHEN strftime('%H', stroke_time) BETWEEN '05' AND '11' THEN 'Morning Thunderstorm Cell'
        ELSE 'Night Frontal Lightning'
    END as phenomena,
    COUNT(*) as count
    FROM lightning_strokes {$whereClause}
    GROUP BY phenomena
    ORDER BY count DESC";
$stmt = $pdo_lightning->prepare($phenSql);
$stmt->execute($params);
$phenomenaDistribution = $stmt->fetchAll();

// 8. Calendar Heatmap (Total Affected Districts per Day across Bihar)
$calSql = "SELECT substr(stroke_time, 1, 10) as day, 
                  COUNT(DISTINCT district) as total_districts,
                  COUNT(*) as total_strikes
           FROM lightning_strokes 
           WHERE UPPER(state) = 'BIHAR' AND district NOT IN ('Outside Region', 'India Region', 'Bihar Border Region', 'Unknown')
           GROUP BY day ORDER BY day ASC";
$calStmt = $pdo_lightning->query($calSql);
$calendarHeatmap = $calStmt->fetchAll();

ob_end_clean();
echo json_encode([
    "status" => "success",
    "summary" => [
        "total"          => $totalStrikes,
        "red_tier"       => $redStrikes,
        "yellow_tier"    => $yellowStrikes,
        "green_tier"     => $greenStrikes,
        "archived_tier"  => $archivedStrikes,
        "top_district"   => $topDistrict,
        "top_block"      => $topBlock,
        "last_strike"    => $lastStrike
    ],
    "district_chart"     => $districtDistribution,
    "all_districts"      => $allDistrictDistribution,
    "block_chart"        => $blockDistribution,
    "all_blocks"         => $allBlockDistribution,
    "hourly_chart"       => $hourlyDistribution,
    "tier_chart"         => [
        "red"      => $redStrikes,
        "yellow"   => $yellowStrikes,
        "green"    => $greenStrikes,
        "archived" => $archivedStrikes
    ],
    "trend_30d"          => $trend30d,
    "top_phenomena"      => $phenomenaDistribution,
    "calendar_heatmap"   => $calendarHeatmap
], JSON_PRETTY_PRINT);
?>
