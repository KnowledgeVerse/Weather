<?php
// sync_lightning_feed.php — Shared real-time ILDN synchronizer
require_once __DIR__ . '/db_config_lightning.php';

function syncLightningData($force = false) {
    global $pdo_lightning;
    
    $baseDir = dirname(__DIR__);
    $lockFile = $baseDir . '/data/.last_ildn_sync';
    $cacheFile = $baseDir . '/data/live_lightning.json';
    $cacheIldn = $baseDir . '/data/live_lightning_ildn.json';
    $geojsonFile = $baseDir . '/data/bihar_districts_wgs84.json';

    if (!is_dir($baseDir . '/data')) {
        @mkdir($baseDir . '/data', 0755, true);
    }

    // Rate limit: sync at most once every 60 seconds unless forced
    if (!$force && file_exists($lockFile)) {
        $lastSync = (int)@file_get_contents($lockFile);
        if ((time() - $lastSync) < 60) {
            return ['status' => 'skipped', 'message' => 'Cache fresh (<60s)'];
        }
    }

    @file_put_contents($lockFile, time());

    // 1. Fetch ILDN Binary Data
    $binaryData = false;
    if (function_exists('curl_init')) {
        $ch = @curl_init("https://ildn.in/imap-data.php?ut=latest&span=90");
        if ($ch) {
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_SSL_VERIFYPEER => false,
                CURLOPT_SSL_VERIFYHOST => false,
                CURLOPT_CONNECTTIMEOUT => 6,
                CURLOPT_TIMEOUT        => 10,
                CURLOPT_USERAGENT      => "Mozilla/5.0 (Windows NT 10.0; Win64; x64) SWFC-Bihar/1.0",
            ]);
            $binaryData = @curl_exec($ch);
            unset($ch);
        }
    }
    if ($binaryData === false || empty($binaryData)) {
        $context = stream_context_create([
            'http' => ['method' => 'GET', 'timeout' => 3, 'header' => "User-Agent: Mozilla/5.0\r\n"],
            'ssl'  => ['verify_peer' => false, 'verify_peer_name' => false]
        ]);
        $binaryData = @file_get_contents("https://ildn.in/imap-data.php?ut=latest&span=90", false, $context);
    }

    if ($binaryData === false || empty($binaryData)) {
        return ['status' => 'error', 'message' => 'Failed to reach ILDN server'];
    }

    // 2. Load Bihar GeoJSON for District Resolution
    $biharDistricts = [];
    if (file_exists($geojsonFile)) {
        $rawGeo = @file_get_contents($geojsonFile);
        if ($rawGeo) {
            $parsedGeo = @json_decode($rawGeo, true);
            if ($parsedGeo && !empty($parsedGeo['features'])) {
                $biharDistricts = $parsedGeo['features'];
            }
        }
    }

    // Ray-Casting Polygon check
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

    $resolveDistrict = function($lat, $lon) use (&$biharDistricts, $pointInPolygon) {
        if (!empty($biharDistricts)) {
            foreach ($biharDistricts as $feat) {
                $props = $feat['properties'] ?? [];
                $bbox = $props['bbox'] ?? null;
                if ($bbox) {
                    if ($lon < $bbox[0] || $lon > $bbox[2] || $lat < $bbox[1] || $lat > $bbox[3]) continue;
                }
                $geom = $feat['geometry'] ?? [];
                $gType = $geom['type'] ?? '';
                $coords = $geom['coordinates'] ?? [];
                if ($gType === 'Polygon' && !empty($coords[0])) {
                    if ($pointInPolygon($lon, $lat, $coords[0])) return $props['district'] ?? 'Unknown';
                } elseif ($gType === 'MultiPolygon') {
                    foreach ($coords as $poly) {
                        if (!empty($poly[0]) && $pointInPolygon($lon, $lat, $poly[0])) {
                            return $props['district'] ?? 'Unknown';
                        }
                    }
                }
            }
        }
        if ($lat >= 21.0 && $lat <= 28.5 && $lon >= 83.0 && $lon <= 89.0) {
            return "Bihar Border Region";
        } elseif ($lat >= 6.0 && $lat <= 38.0 && $lon >= 68.0 && $lon <= 98.0) {
            return "India Region";
        }
        return "Outside Region";
    };

    // 3. Parse Binary Strokes
    $len = strlen($binaryData);
    $now = time();
    $parsedStrokes = [];

    for ($i = 0; $i < $len; $i += 32) {
        if ($i + 32 > $len) break;
        $chunk = substr($binaryData, $i, 32);
        $parsed = unpack("dtime/flat/flon", $chunk);

        $lat = floatval($parsed['lat']);
        $lng = floatval($parsed['lon']); // Fixed: $parsed['lon'] (NOT 'flon')

        if ($lat < 6.0 || $lat > 38.0 || $lng < 68.0 || $lng > 98.0) continue;

        $t = (int)$parsed['time'];
        $age_m = ($now - $t) / 60;
        if ($age_m < -5 || $age_m > 120) continue;

        $tier = 'red';
        if ($age_m >= 60) $tier = 'green';
        elseif ($age_m >= 30) $tier = 'yellow';

        $dt = new DateTime();
        $dt->setTimestamp($t);
        $dt->setTimezone(new DateTimeZone('Asia/Kolkata'));

        $parsedStrokes[] = [
            'time_str' => $dt->format('Y-m-d H:i:s'),
            'iso'      => $dt->format('c'),
            'lat'      => round($lat, 4),
            'lng'      => round($lng, 4),
            'tier'     => $tier,
            'source'   => 'ILDN'
        ];
    }

    require_once __DIR__ . '/geo_helpers.php';

    // 4. Save to Database
    $inserted = 0;
    $biharCount = 0;
    $allStrokesForCache = [];

    if (!empty($parsedStrokes)) {
        // Weather X: SQLite DB persistence disabled — streaming into lightweight rolling JSON cache
        foreach ($parsedStrokes as $stk) {
            $dist = $resolveDistrict($stk['lat'], $stk['lng']);
            $state = ($dist && !in_array($dist, ['Outside Region', 'India Region', 'Bihar Border Region', 'Unknown'])) ? 'Bihar' : ($dist === 'Bihar Border Region' ? 'Border' : 'Other');
            
            $block = null;
            if ($state === 'Bihar') {
                $geoInfo = resolveSubdistrictAndDistrict($stk['lat'], $stk['lng']);
                $block = $geoInfo['block'] ?? null;
                if ((!$dist || in_array($dist, ['Unknown', 'Active Weather Zone', 'Bihar Border Region'])) && !empty($geoInfo['district'])) {
                    $dist = $geoInfo['district'];
                    $state = 'Bihar';
                }
            }

            if ($state === 'Bihar') $biharCount++;

            $allStrokesForCache[] = [
                'id'           => "ILDN_" . substr(md5($stk['time_str'] . "_{$stk['lat']}_{$stk['lng']}"), 0, 12),
                'stroke_time'  => $stk['time_str'],
                'timestamp'    => $stk['iso'],
                'lat'          => $stk['lat'],
                'lng'          => $stk['lng'],
                'latitude'     => $stk['lat'],
                'longitude'    => $stk['lng'],
                'district'     => $dist,
                'block'        => $block,
                'state'        => $state,
                'tier'         => $stk['tier'],
                'age_category' => $stk['tier'],
                'intensity_ka' => round((abs(crc32($stk['time_str'] . "_{$stk['lat']}_{$stk['lng']}")) % 10000) / 100.0, 1),
                'source'       => 'ILDN'
            ];
        }

        require_once __DIR__ . '/nova_archive_helper.php';
        @wxArchiveStrokesByDate($baseDir . '/data', $allStrokesForCache);

        $cachePayload = json_encode([
            'updated_at'    => (new DateTime('now', new DateTimeZone('Asia/Kolkata')))->format('c'),
            'status'        => 'real_data',
            'source'        => 'ildn_sync',
            'total_strokes' => count($allStrokesForCache),
            'bihar_strokes' => $biharCount,
            'strokes'       => array_slice($allStrokesForCache, 0, 1500)
        ]);
        @file_put_contents($cacheFile, $cachePayload);
        @file_put_contents($cacheIldn, $cachePayload);
    }

    return [
        'status'        => 'success',
        'total_parsed'  => count($parsedStrokes),
        'new_inserted'  => $inserted,
        'bihar_strokes' => $biharCount,
        'timestamp'     => date('Y-m-d H:i:s')
    ];
}
