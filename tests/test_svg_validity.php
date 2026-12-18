<?php
// Test SVG output directly
$radarStations = [
    'kochi' => [
        'id' => 'kochi',
        'code' => 'VOCI',
        'name' => 'Kochi DWR (VOCI)',
        'lat' => 9.931,
        'lon' => 76.267,
        'elevation_m' => 2,
        'max_range_km' => 250,
        'band' => 'C-Band',
        'state' => 'Kerala'
    ]
];

include __DIR__ . '/../api/get_radar_3d_isosurface.php';
// call renderStation3DIsosurfaceSVG
ob_start();
renderStation3DIsosurfaceSVG($radarStations['kochi']);
$svg = ob_get_clean();

echo "SVG Length: " . strlen($svg) . " bytes\n";
echo "First 100 bytes:\n" . substr($svg, 0, 100) . "\n";
echo "Last 100 bytes:\n" . substr($svg, -100) . "\n";

// Check if valid XML/SVG
$xml = simplexml_load_string($svg);
if ($xml === false) {
    echo "❌ XML Parsing Error in generated SVG!\n";
    foreach(libxml_get_errors() as $error) {
        echo "\t", $error->message;
    }
} else {
    echo "✅ Valid SVG XML structure!\n";
}
