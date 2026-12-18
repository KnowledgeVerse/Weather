<?php
/**
 * migrate_add_block.php — Adds 'block' column and backfills existing records
 * using BIHAR_SUBDISTRICTS.geojson point-in-polygon resolution.
 * 
 * Usage: php migrate_add_block.php
 * Or visit: http://localhost:8080/api/migrate_add_block.php
 */

ini_set('max_execution_time', 300);
ini_set('memory_limit', '512M');
if (function_exists('apache_setenv')) {
    @apache_setenv('no-gzip', '1');
}
@ini_set('zlib.output_compression', '0');
@ini_set('implicit_flush', '1');
header('X-Accel-Buffering: no');

require_once __DIR__ . '/db_config_lightning.php';

if ($pdo_lightning === null) {
    header("Content-Type: text/html; charset=UTF-8");
    echo "<h2>🌦️ Weather X: Database Decoupled</h2><p>Database storage has been disabled to prevent Hostinger storage bloat.</p>";
    exit();
}

$messages = [];
$errors = [];

try {
    // 1. Check if 'block' column already exists
    $cols = $pdo_lightning->query("PRAGMA table_info(lightning_strokes)")->fetchAll(PDO::FETCH_ASSOC);
    $colNames = array_column($cols, 'name');
    
    if (!in_array('block', $colNames)) {
        $pdo_lightning->exec("ALTER TABLE lightning_strokes ADD COLUMN block TEXT DEFAULT NULL");
        $pdo_lightning->exec("CREATE INDEX IF NOT EXISTS idx_block ON lightning_strokes (block)");
        $messages[] = "✅ Added 'block' column to lightning_strokes.";
        $messages[] = "✅ Created index idx_block.";
    } else {
        $messages[] = "ℹ️ Column 'block' already exists.";
    }

    // 2. Load BIHAR_SUBDISTRICTS.geojson flexibly
    $baseDir = dirname(__DIR__);
    $candidateFiles = [
        $baseDir . '/data/bihar_subdistricts_wgs84.json',
        $baseDir . '/Geojson/Bihar/BIHAR_SUBDISTRICTS.geojson',
        $baseDir . '/Geojson/Bihar/bihar_subdistricts.geojson',
        $baseDir . '/Geojson/bihar/BIHAR_SUBDISTRICTS.geojson',
        $baseDir . '/Geojson/bihar/bihar_subdistricts.geojson',
        $baseDir . '/geojson/Bihar/BIHAR_SUBDISTRICTS.geojson',
        $baseDir . '/geojson/Bihar/bihar_subdistricts.geojson',
        $baseDir . '/geojson/bihar/BIHAR_SUBDISTRICTS.geojson',
        $baseDir . '/geojson/bihar/bihar_subdistricts.geojson',
        $baseDir . '/GeoJSON/Bihar/BIHAR_SUBDISTRICTS.geojson',
        $baseDir . '/GeoJSON/bihar/BIHAR_SUBDISTRICTS.geojson',
        $baseDir . '/data/BIHAR_SUBDISTRICTS.geojson',
        $baseDir . '/data/bihar_subdistricts.geojson'
    ];

    $geojsonFile = null;
    foreach ($candidateFiles as $candidate) {
        if (file_exists($candidate)) {
            $geojsonFile = $candidate;
            break;
        }
    }

    if (!$geojsonFile) {
        foreach (['Geojson', 'geojson', 'GeoJSON', 'data', 'GeoJson'] as $gFolder) {
            $folderPath = $baseDir . '/' . $gFolder;
            if (is_dir($folderPath)) {
                $items = @scandir($folderPath);
                if ($items) {
                    foreach ($items as $item) {
                        if ($item === '.' || $item === '..') continue;
                        $itemPath = $folderPath . '/' . $item;
                        if (is_dir($itemPath)) {
                            $subFiles = @scandir($itemPath);
                            if ($subFiles) {
                                foreach ($subFiles as $sf) {
                                    if (stripos($sf, 'subdistrict') !== false && substr($sf, -8) === '.geojson') {
                                        $geojsonFile = $itemPath . '/' . $sf;
                                        break 2;
                                    }
                                }
                            }
                        } elseif (stripos($item, 'subdistrict') !== false && (substr($item, -8) === '.geojson' || substr($item, -5) === '.json')) {
                            $geojsonFile = $itemPath;
                            break 2;
                        }
                    }
                }
            }
        }
    }

    if (!$geojsonFile || !file_exists($geojsonFile)) {
        $errors[] = "❌ BIHAR_SUBDISTRICTS.geojson not found. Searched in Geojson/ and data/ folders.";
        goto output;
    }
    
    $rawGeo = file_get_contents($geojsonFile);
    $parsedGeo = json_decode($rawGeo, true);
    if (!$parsedGeo || empty($parsedGeo['features'])) {
        $errors[] = "❌ Failed to parse BIHAR_SUBDISTRICTS.geojson";
        goto output;
    }
    
    $subdistricts = $parsedGeo['features'];
    $messages[] = "✅ Loaded " . count($subdistricts) . " subdistrict features.";
    
    // 3. Pre-compute bounding boxes for speed
    foreach ($subdistricts as &$feat) {
        $coords = $feat['geometry']['coordinates'] ?? [];
        $gType = $feat['geometry']['type'] ?? '';
        
        $allCoords = [];
        if ($gType === 'Polygon' && !empty($coords[0])) {
            $allCoords = $coords[0];
        } elseif ($gType === 'MultiPolygon') {
            foreach ($coords as $poly) {
                if (!empty($poly[0])) {
                    $allCoords = array_merge($allCoords, $poly[0]);
                }
            }
        }
        
        if (!empty($allCoords)) {
            $lons = array_column($allCoords, 0);
            $lats = array_column($allCoords, 1);
            $feat['_bbox'] = [min($lons), min($lats), max($lons), max($lats)];
        } else {
            $feat['_bbox'] = null;
        }
    }
    unset($feat);
    
    // 4. Ray-casting point-in-polygon
    $pointInPolygon = function($x, $y, $polygon) {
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
    };
    
    $resolveBlock = function($lat, $lon) use (&$subdistricts, $pointInPolygon) {
        foreach ($subdistricts as $feat) {
            $bbox = $feat['_bbox'] ?? null;
            if ($bbox) {
                if ($lon < $bbox[0] || $lon > $bbox[2] || $lat < $bbox[1] || $lat > $bbox[3]) continue;
            }
            $geom = $feat['geometry'] ?? [];
            $gType = $geom['type'] ?? '';
            $coords = $geom['coordinates'] ?? [];
            $props = $feat['properties'] ?? [];
            
            if ($gType === 'Polygon' && !empty($coords[0])) {
                if ($pointInPolygon($lon, $lat, $coords[0])) {
                    return [
                        'block'    => $props['sdtname'] ?? null,
                        'district' => $props['dtname'] ?? null
                    ];
                }
            } elseif ($gType === 'MultiPolygon') {
                foreach ($coords as $poly) {
                    if (!empty($poly[0]) && $pointInPolygon($lon, $lat, $poly[0])) {
                        return [
                            'block'    => $props['sdtname'] ?? null,
                            'district' => $props['dtname'] ?? null
                        ];
                    }
                }
            }
        }
        return null;
    };
    
    // 5. Backfill: Get all Bihar strokes where block is NULL or empty
    $countStmt = $pdo_lightning->query("SELECT COUNT(*) FROM lightning_strokes WHERE (block IS NULL OR block = '') AND (UPPER(state) = 'BIHAR' OR (latitude BETWEEN 24.2 AND 27.6 AND longitude BETWEEN 83.1 AND 88.3))");
    $nullCount = (int)$countStmt->fetchColumn();
    $messages[] = "ℹ️ Found {$nullCount} records in Bihar region with no block assignment.";
    
    if ($nullCount === 0) {
        $messages[] = "✅ All Bihar records already have block assignments. Nothing to backfill.";
        goto output;
    }
    
    // Process in batches of 500
    $batchSize = 500;
    $updateStmt = $pdo_lightning->prepare("UPDATE lightning_strokes SET block = :block, district = CASE WHEN district IN ('Unknown', 'Active Weather Zone', 'Bihar Border Region', 'India Region', '') AND :dist IS NOT NULL THEN :dist2 ELSE district END, state = 'Bihar' WHERE id = :id");
    $skipStmt = $pdo_lightning->prepare("UPDATE lightning_strokes SET block = '-' WHERE id = :id");
    $totalUpdated = 0;
    $totalSkipped = 0;
    
    $selectStmt = $pdo_lightning->prepare("SELECT id, district, latitude, longitude FROM lightning_strokes WHERE (block IS NULL OR block = '') AND (UPPER(state) = 'BIHAR' OR (latitude BETWEEN 24.2 AND 27.6 AND longitude BETWEEN 83.1 AND 88.3)) LIMIT :batch");
    
    $maxBatches = 50; // process up to 25,000 in one run
    $batchCount = 0;

    while ($batchCount < $maxBatches) {
        $batchCount++;
        $selectStmt->bindValue(':batch', $batchSize, PDO::PARAM_INT);
        $selectStmt->execute();
        $rows = $selectStmt->fetchAll(PDO::FETCH_ASSOC);
        
        if (empty($rows)) break;
        
        $pdo_lightning->beginTransaction();
        foreach ($rows as $row) {
            $info = $resolveBlock(floatval($row['latitude']), floatval($row['longitude']));
            if ($info && !empty($info['block'])) {
                $updateStmt->execute([
                    ':block' => $info['block'],
                    ':dist'  => $info['district'],
                    ':dist2' => $info['district'],
                    ':id'    => $row['id']
                ]);
                $totalUpdated++;
            } else {
                $skipStmt->execute([':id' => $row['id']]);
                $totalSkipped++;
            }
        }
        $pdo_lightning->commit();
        
        if (php_sapi_name() !== 'cli') {
            echo " "; // keep-alive
            @flush();
        }
    }
    
    $messages[] = "✅ Batch complete: {$totalUpdated} records updated with block, {$totalSkipped} outside subdistrict polygons marked.";
    
    // Check remaining count
    $remStmt = $pdo_lightning->query("SELECT COUNT(*) FROM lightning_strokes WHERE (block IS NULL OR block = '') AND (UPPER(state) = 'BIHAR' OR (latitude BETWEEN 24.2 AND 27.6 AND longitude BETWEEN 83.1 AND 88.3))");
    $remaining = (int)$remStmt->fetchColumn();

    if ($remaining > 0) {
        $messages[] = "⏳ Still {$remaining} records remaining in queue.";
    } else {
        $messages[] = "🎉 All Bihar records have been successfully backfilled with block names!";
    }
    
} catch (PDOException $e) {
    $errors[] = "❌ Database error: " . $e->getMessage();
}

output:

// Output
if (php_sapi_name() === 'cli' || (isset($_GET['format']) && $_GET['format'] === 'json')) {
    header("Content-Type: application/json; charset=UTF-8");
    echo json_encode([
        "success"   => empty($errors),
        "messages"  => $messages,
        "errors"    => $errors,
        "remaining" => $remaining ?? 0
    ], JSON_PRETTY_PRINT);
    exit();
}
?>
<!DOCTYPE html>
<html lang="hi">
<head>
  <meta charset="UTF-8">
  <title>⚡ Block Migration — Bihar SWFC</title>
  <?php if (!empty($remaining) && $remaining > 0 && isset($_GET['auto'])): ?>
    <meta http-equiv="refresh" content="2;url=migrate_add_block.php?auto=1">
  <?php endif; ?>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Inter', sans-serif; background: #0f172a; color: #e2e8f0; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; padding: 20px; }
    .card { background: #1e293b; border: 1px solid rgba(255,255,255,0.1); border-radius: 16px; padding: 32px; max-width: 620px; width: 100%; box-shadow: 0 20px 40px rgba(0,0,0,0.5); }
    h2 { color: #f1c40f; margin-top: 0; display: flex; align-items: center; gap: 10px; font-size: 20px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 12px; }
    .msg { padding: 10px 14px; margin: 8px 0; border-radius: 8px; background: rgba(46,204,113,0.15); border: 1px solid #2ecc71; color: #2ecc71; font-size: 13px; font-weight: 500; }
    .err { background: rgba(231,76,60,0.15); border: 1px solid #e74c3c; color: #e74c3c; }
    .actions { display: flex; gap: 10px; margin-top: 20px; flex-wrap: wrap; }
    .btn { padding: 10px 18px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 13px; display: inline-flex; align-items: center; gap: 6px; transition: all 0.2s; }
    .btn-gold { background: linear-gradient(135deg, #f39c12, #f1c40f); color: #000; }
    .btn-blue { background: #3b82f6; color: #fff; }
    .btn:hover { transform: translateY(-2px); opacity: 0.9; }
  </style>
</head>
<body>
  <div class="card">
    <h2>⚡ Block Column Migration</h2>
    <?php foreach ($messages as $m): ?>
      <div class="msg"><?= htmlspecialchars($m) ?></div>
    <?php endforeach; ?>
    <?php foreach ($errors as $e): ?>
      <div class="msg err"><?= htmlspecialchars($e) ?></div>
    <?php endforeach; ?>
    <div class="actions">
      <?php if (!empty($remaining) && $remaining > 0): ?>
        <a href="migrate_add_block.php?auto=1" class="btn btn-gold">▶️ Auto Continue (<?= $remaining ?> Remaining)</a>
      <?php else: ?>
        <a href="../index.html" class="btn btn-gold">⚡ Go to Lightning Dashboard</a>
      <?php endif; ?>
      <a href="setup_lightning_db.php" class="btn btn-blue">⚙️ Database Setup</a>
    </div>
  </div>
</body>
</html>
