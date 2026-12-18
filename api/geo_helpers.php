<?php
/**
 * geo_helpers.php — Fast District and Block point-in-polygon resolution for Bihar
 */

function getBiharSubdistrictsGeom() {
    static $subdistricts = null;
    if ($subdistricts !== null) return $subdistricts;

    $baseDir = dirname(__DIR__);
    
    // Check multiple candidate locations (case-insensitive on Windows, case-sensitive on Linux)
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

    // Dynamic scan fallback if exact name casing differed on Linux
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
        return [];
    }

    $raw = @file_get_contents($geojsonFile);
    if (!$raw) return [];

    $parsed = @json_decode($raw, true);
    if (!$parsed || empty($parsed['features'])) return [];

    $feats = $parsed['features'];
    foreach ($feats as &$feat) {
        $coords = $feat['geometry']['coordinates'] ?? [];
        $gType  = $feat['geometry']['type'] ?? '';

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

    $subdistricts = $feats;
    return $subdistricts;
}

function pointInPolygonFastGeo($x, $y, $polygon) {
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

/**
 * Resolves subdistrict/block name (and optionally district name) from lat/lon
 * Returns: ['block' => string|null, 'district' => string|null]
 */
function resolveSubdistrictAndDistrict($lat, $lon) {
    $subdistricts = getBiharSubdistrictsGeom();
    if (empty($subdistricts)) return ['block' => null, 'district' => null];

    foreach ($subdistricts as $feat) {
        $bbox = $feat['_bbox'] ?? null;
        if ($bbox) {
            if ($lon < $bbox[0] || $lon > $bbox[2] || $lat < $bbox[1] || $lat > $bbox[3]) {
                continue;
            }
        }

        $geom   = $feat['geometry'] ?? [];
        $gType  = $geom['type'] ?? '';
        $coords = $geom['coordinates'] ?? [];
        $props  = $feat['properties'] ?? [];

        if ($gType === 'Polygon' && !empty($coords[0])) {
            if (pointInPolygonFastGeo($lon, $lat, $coords[0])) {
                return [
                    'block'    => $props['sdtname'] ?? null,
                    'district' => $props['dtname'] ?? null
                ];
            }
        } elseif ($gType === 'MultiPolygon') {
            foreach ($coords as $poly) {
                if (!empty($poly[0]) && pointInPolygonFastGeo($lon, $lat, $poly[0])) {
                    return [
                        'block'    => $props['sdtname'] ?? null,
                        'district' => $props['dtname'] ?? null
                    ];
                }
            }
        }
    }

    return ['block' => null, 'district' => null];
}
