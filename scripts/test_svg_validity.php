<?php
// Mock server environment
$_GET['action'] = 'image';
$_GET['type'] = '3d';
$_GET['station'] = 'kochi';

// Capture output
ob_start();
require __DIR__ . '/../api/get_radar_3d_isosurface.php';
$out = ob_get_clean();

$xml = @simplexml_load_string($out);
echo 'XML Valid: ' . ($xml ? 'YES' : 'NO') . PHP_EOL;
if (!$xml) {
    echo "ERROR PARSING SVG:\n";
    foreach (libxml_get_errors() as $error) {
        echo $error->message . "\n";
    }
    echo "First 200 chars of output:\n" . substr($out, 0, 200) . "\n";
} else {
    echo "SVG parsed successfully, root element: " . $xml->getName() . ", length: " . strlen($out) . " bytes\n";
}
