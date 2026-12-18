<?php
/**
 * api/nova_archive_helper.php
 * Shared daily JSON archiving & timestamp normalization helpers for WeatherX.
 * Works 100% in Zero-DB Mode (Hostinger shared hosting without SQLite).
 */

if (!function_exists('wxNormalizeStrokeTimeStr')) {
    function wxNormalizeStrokeTimeStr($row) {
        if (!empty($row['stroke_time'])) {
            return substr(str_replace('T', ' ', trim($row['stroke_time'])), 0, 19);
        }
        if (!empty($row['timestamp'])) {
            $ts = strtotime($row['timestamp']);
            if ($ts !== false) {
                $dt = new DateTime();
                $dt->setTimestamp($ts);
                $dt->setTimezone(new DateTimeZone('Asia/Kolkata'));
                return $dt->format('Y-m-d H:i:s');
            }
        }
        return null;
    }
}

if (!function_exists('wxArchiveStrokesByDate')) {
    function wxArchiveStrokesByDate($dataDir, $strokes) {
        if (empty($strokes) || !is_array($strokes)) {
            return 0;
        }
        $archiveDir = rtrim($dataDir, '/\\') . '/archives';
        if (!is_dir($archiveDir)) {
            @mkdir($archiveDir, 0755, true);
        }

        $grouped = [];
        foreach ($strokes as $s) {
            if (!is_array($s)) continue;
            $tStr = wxNormalizeStrokeTimeStr($s);
            if (!$tStr || strlen($tStr) < 10) continue;
            $dateKey = substr($tStr, 0, 10);
            if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateKey)) continue;

            if (empty($s['stroke_time'])) {
                $s['stroke_time'] = $tStr;
            }
            if (empty($s['id'])) {
                $lat = $s['lat'] ?? $s['latitude'] ?? 0;
                $lng = $s['lng'] ?? $s['longitude'] ?? 0;
                $src = $s['source'] ?? 'WX';
                $s['id'] = "{$src}_" . substr(md5("{$tStr}_{$lat}_{$lng}"), 0, 12);
            }
            $grouped[$dateKey][] = $s;
        }

        $savedTotal = 0;
        foreach ($grouped as $dateKey => $dayStrokes) {
            $archFile = $archiveDir . "/{$dateKey}.json";
            $existingMap = [];
            if (file_exists($archFile) && filesize($archFile) > 10) {
                $raw = @file_get_contents($archFile);
                $parsed = @json_decode($raw, true);
                $existingRows = $parsed['records'] ?? ($parsed['strokes'] ?? []);
                if (is_array($existingRows)) {
                    foreach ($existingRows as $er) {
                        $eid = $er['id'] ?? (($er['stroke_time'] ?? '') . '_' . ($er['lat'] ?? $er['latitude'] ?? '') . '_' . ($er['lng'] ?? $er['longitude'] ?? ''));
                        $existingMap[$eid] = $er;
                    }
                }
            }

            foreach ($dayStrokes as $ns) {
                $nid = $ns['id'] ?? (($ns['stroke_time'] ?? '') . '_' . ($ns['lat'] ?? $ns['latitude'] ?? '') . '_' . ($ns['lng'] ?? $ns['longitude'] ?? ''));
                $existingMap[$nid] = $ns;
            }

            $merged = array_values($existingMap);
            usort($merged, function ($a, $b) {
                $ta = $a['stroke_time'] ?? $a['timestamp'] ?? '';
                $tb = $b['stroke_time'] ?? $b['timestamp'] ?? '';
                return strcmp($tb, $ta);
            });

            if (count($merged) > 25000) {
                $merged = array_slice($merged, 0, 25000);
            }

            $payload = json_encode([
                'date'          => $dateKey,
                'updated_at'    => date('c'),
                'total_strokes' => count($merged),
                'records'       => $merged
            ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

            if ($payload !== false) {
                @file_put_contents($archFile, $payload, LOCK_EX);
                $savedTotal += count($dayStrokes);
            }
        }
        return $savedTotal;
    }
}

if (!function_exists('wxGetAvailableArchiveDates')) {
    function wxGetAvailableArchiveDates($dataDir, $pdo = null) {
        $dateMap = []; // date => ['date' => ..., 'count' => ..., 'sources' => [...]]

        // 1. Scan data/archives/*.json
        $archiveDir = rtrim($dataDir, '/\\') . '/archives';
        if (is_dir($archiveDir)) {
            $files = @glob($archiveDir . '/*.json');
            if (is_array($files)) {
                foreach ($files as $f) {
                    $base = basename($f, '.json');
                    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $base)) continue;
                    $cnt = 0;
                    $raw = @file_get_contents($f);
                    $parsed = @json_decode($raw, true);
                    if (is_array($parsed)) {
                        $cnt = intval($parsed['total_strokes'] ?? count($parsed['records'] ?? []));
                    }
                    if ($cnt > 0) {
                        $dateMap[$base] = [
                            'date'   => $base,
                            'count'  => $cnt,
                            'source' => 'archive'
                        ];
                    }
                }
            }
        }

        // 2. Scan rolling live JSON caches
        $liveFiles = [
            $dataDir . '/live_lightning_iitm.json',
            $dataDir . '/live_lightning_iitm_180m.json',
            $dataDir . '/live_lightning_iitm_720m.json',
            $dataDir . '/live_lightning.json',
            $dataDir . '/live_lightning_ildn.json'
        ];
        foreach ($liveFiles as $lf) {
            if (!file_exists($lf) || filesize($lf) < 50) continue;
            $parsed = @json_decode(@file_get_contents($lf), true);
            $rows = $parsed['records'] ?? ($parsed['strokes'] ?? []);
            if (!is_array($rows) || empty($rows)) continue;
            $perDate = [];
            foreach ($rows as $r) {
                $tStr = wxNormalizeStrokeTimeStr($r);
                if ($tStr && strlen($tStr) >= 10) {
                    $dk = substr($tStr, 0, 10);
                    $perDate[$dk] = ($perDate[$dk] ?? 0) + 1;
                }
            }
            foreach ($perDate as $dk => $cnt) {
                if (!isset($dateMap[$dk])) {
                    $dateMap[$dk] = ['date' => $dk, 'count' => $cnt, 'source' => 'live'];
                } else {
                    $dateMap[$dk]['count'] = max($dateMap[$dk]['count'], $cnt);
                }
            }
        }

        // 3. Query SQLite if available
        if ($pdo !== null) {
            try {
                $stmt = $pdo->query("SELECT substr(stroke_time, 1, 10) as d, COUNT(*) as c FROM lightning_strokes WHERE stroke_time IS NOT NULL GROUP BY d ORDER BY d DESC LIMIT 180");
                if ($stmt) {
                    while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
                        $dk = $row['d'] ?? '';
                        $cnt = intval($row['c'] ?? 0);
                        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $dk) && $cnt > 0) {
                            if (!isset($dateMap[$dk])) {
                                $dateMap[$dk] = ['date' => $dk, 'count' => $cnt, 'source' => 'sqlite'];
                            } else {
                                $dateMap[$dk]['count'] = max($dateMap[$dk]['count'], $cnt);
                            }
                        }
                    }
                }
            } catch (Exception $e) {
                // ignore
            }
        }

        krsort($dateMap);
        return array_values($dateMap);
    }
}
