<?php
// setup_lightning_db.php — Schema initializer & migrator for lightning.sqlite
require_once __DIR__ . '/db_config_lightning.php';

if ($pdo_lightning === null) {
    header("Content-Type: text/html; charset=UTF-8");
    echo "<h2>🌦️ Weather X: Database Decoupled</h2><p>Database storage has been disabled to prevent Hostinger storage bloat. Live streams use lightweight rolling JSON cache.</p>";
    exit();
}

$messages = [];
$errors = [];

try {
    // 1. Create main lightning_strokes table
    $sqlStrokes = "CREATE TABLE IF NOT EXISTS lightning_strokes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        stroke_time DATETIME NOT NULL,
        district TEXT NOT NULL,
        block TEXT DEFAULT NULL,
        state TEXT DEFAULT 'Bihar',
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        age_category TEXT DEFAULT 'red',
        source TEXT DEFAULT 'ILDN',
        intensity_ka REAL DEFAULT 0,
        stroke_hash TEXT UNIQUE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )";
    $pdo_lightning->exec($sqlStrokes);

    // Auto-migrate if block column was missing in an existing table
    $cols = $pdo_lightning->query("PRAGMA table_info(lightning_strokes)")->fetchAll(PDO::FETCH_ASSOC);
    $colNames = array_column($cols, 'name');
    if (!in_array('block', $colNames)) {
        $pdo_lightning->exec("ALTER TABLE lightning_strokes ADD COLUMN block TEXT DEFAULT NULL");
    }
    $messages[] = "✅ Table 'lightning_strokes' is ready.";

    // 2. Create indexes for high-speed queries
    $indexes = [
        "CREATE INDEX IF NOT EXISTS idx_stroke_time ON lightning_strokes (stroke_time DESC)",
        "CREATE INDEX IF NOT EXISTS idx_district ON lightning_strokes (district)",
        "CREATE INDEX IF NOT EXISTS idx_state ON lightning_strokes (state)",
        "CREATE INDEX IF NOT EXISTS idx_age_category ON lightning_strokes (age_category)",
        "CREATE INDEX IF NOT EXISTS idx_stroke_hash ON lightning_strokes (stroke_hash)",
        // Spatial indexes for viewport-based bounding-box queries (performance optimization)
        "CREATE INDEX IF NOT EXISTS idx_lat_lng ON lightning_strokes (latitude, longitude)",
        "CREATE INDEX IF NOT EXISTS idx_spatial_time ON lightning_strokes (stroke_time DESC, latitude, longitude)"
    ];
    foreach ($indexes as $idxSql) {
        $pdo_lightning->exec($idxSql);
    }
    $messages[] = "✅ High-speed indexes created successfully.";

    // 3. Create lightning_daily_stats table for fast aggregation
    $sqlStats = "CREATE TABLE IF NOT EXISTS lightning_daily_stats (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        stat_date DATE NOT NULL,
        district TEXT NOT NULL,
        strike_count INTEGER DEFAULT 0,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(stat_date, district)
    )";
    $pdo_lightning->exec($sqlStats);
    $messages[] = "✅ Table 'lightning_daily_stats' is ready.";

    // 4. Check Block GeoJSON readiness for Hostinger Linux filesystem
    $baseDir = dirname(__DIR__);
    $blockGeoCandidate = null;
    $checkFiles = [
        $baseDir . '/data/bihar_subdistricts_wgs84.json',
        $baseDir . '/Geojson/Bihar/BIHAR_SUBDISTRICTS.geojson',
        $baseDir . '/Geojson/Bihar/bihar_subdistricts.geojson',
        $baseDir . '/Geojson/bihar/BIHAR_SUBDISTRICTS.geojson',
        $baseDir . '/geojson/Bihar/BIHAR_SUBDISTRICTS.geojson',
        $baseDir . '/geojson/bihar/BIHAR_SUBDISTRICTS.geojson'
    ];
    foreach ($checkFiles as $cf) {
        if (file_exists($cf)) {
            $blockGeoCandidate = $cf;
            break;
        }
    }

    if ($blockGeoCandidate) {
        $messages[] = "✅ Block GeoJSON boundary file is available (" . basename($blockGeoCandidate) . ").";
    } else {
        $errors[] = "⚠️ Missing Block Boundary File: Please upload 'data/bihar_subdistricts_wgs84.json' to Hostinger so blocks can be detected.";
    }

    // 5. Check if unassigned block records exist
    $nullStmt = $pdo_lightning->query("SELECT COUNT(*) FROM lightning_strokes WHERE (block IS NULL OR block = '') AND (UPPER(state) = 'BIHAR' OR (latitude BETWEEN 24.2 AND 27.6 AND longitude BETWEEN 83.1 AND 88.3))");
    $unassignedBlocks = (int)$nullStmt->fetchColumn();
    if ($unassignedBlocks > 0) {
        $messages[] = "ℹ️ Notice: {$unassignedBlocks} records have no block assigned yet.";
    } else {
        $messages[] = "✅ All Bihar records have blocks assigned.";
    }

    $dbPath = realpath($db_file) ?: $db_file;

} catch (PDOException $e) {
    $errors[] = "❌ Database error: " . $e->getMessage();
}

// Return JSON if requested by CLI or API, otherwise styled HTML
if (php_sapi_name() === 'cli' || isset($_GET['format']) && $_GET['format'] === 'json') {
    header("Content-Type: application/json; charset=UTF-8");
    echo json_encode([
        "success" => empty($errors),
        "messages" => $messages,
        "errors" => $errors,
        "db_file" => $dbPath ?? $db_file
    ], JSON_PRETTY_PRINT);
    exit();
}
?>
<!DOCTYPE html>
<html lang="hi">
<head>
  <meta charset="UTF-8">
  <title>⚡ Lightning DB Setup — Bihar SWFC</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Inter', sans-serif; background: #0f172a; color: #e2e8f0; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; padding: 20px; }
    .card { background: #1e293b; border: 1px solid rgba(255,255,255,0.1); border-radius: 16px; padding: 32px; max-width: 580px; width: 100%; box-shadow: 0 20px 40px rgba(0,0,0,0.5); }
    h2 { color: #f1c40f; margin-top: 0; display: flex; align-items: center; gap: 10px; font-size: 20px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 12px; }
    .msg { padding: 10px 14px; margin: 8px 0; border-radius: 8px; background: rgba(46,204,113,0.15); border: 1px solid #2ecc71; color: #2ecc71; font-size: 13px; font-weight: 500; }
    .err { background: rgba(231,76,60,0.15); border: 1px solid #e74c3c; color: #e74c3c; }
    .path-box { font-size: 11px; color: #94a3b8; background: #0f172a; padding: 10px; border-radius: 6px; word-break: break-all; margin: 16px 0; border: 1px solid #334155; }
    .actions { display: flex; gap: 10px; margin-top: 20px; flex-wrap: wrap; }
    .btn { padding: 10px 18px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 13px; display: inline-flex; align-items: center; gap: 6px; transition: all 0.2s; }
    .btn-gold { background: linear-gradient(135deg, #f39c12, #f1c40f); color: #000; }
    .btn-blue { background: #3b82f6; color: #fff; }
    .btn:hover { transform: translateY(-2px); opacity: 0.9; }
  </style>
</head>
<body>
  <div class="card">
    <h2>⚡ Lightning Database Setup / अपग्रेड</h2>
    <?php foreach ($messages as $m): ?>
      <div class="msg"><?= htmlspecialchars($m) ?></div>
    <?php endforeach; ?>
    <?php foreach ($errors as $e): ?>
      <div class="msg err"><?= htmlspecialchars($e) ?></div>
    <?php endforeach; ?>
    <div class="path-box">📁 Database File: <b><?= htmlspecialchars($dbPath ?? $db_file) ?></b></div>
    <div class="actions">
      <?php if (!empty($unassignedBlocks) && $unassignedBlocks > 0): ?>
        <a href="migrate_add_block.php" class="btn btn-gold">🔄 Run Block Backfill Migration (<?= $unassignedBlocks ?> records)</a>
      <?php endif; ?>
      <a href="../index.html" class="btn btn-gold">⚡ Lightning Dashboard</a>
      <a href="https://biharmausam.com/swfc/Nowcast_Warning_SWFC/" class="btn btn-blue">🗺️ SWFC Nowcast Portal</a>
    </div>
  </div>
</body>
</html>
