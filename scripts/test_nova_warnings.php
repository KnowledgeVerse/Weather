<?php
$sess = @json_decode(@file_get_contents(__DIR__ . '/../data/nova_session.json'), true);
$cookie = "Cookie: sessionid={$sess['sessionid']}; csrftoken={$sess['csrftoken']}";
$url = "https://nova.imd.gov.in/api/warnings/district-map/";
$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER=>true, CURLOPT_SSL_VERIFYPEER=>false,
    CURLOPT_HTTPHEADER=>[$cookie, "Referer: https://nova.imd.gov.in/nova/tracking/", "X-Requested-With: XMLHttpRequest"],
    CURLOPT_USERAGENT=>"Mozilla/5.0",
    CURLOPT_ENCODING=>""
]);
$res = curl_exec($ch);
$code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
echo "HTTP $code, length=" . strlen($res) . "\n";
$j = @json_decode($res, true);
if ($j) {
    echo "Keys: " . implode(', ', array_keys($j)) . "\n";
    if (isset($j['summary'])) { echo "Summary: "; print_r($j['summary']); }
    if (isset($j['counts'])) { echo "Counts: "; print_r($j['counts']); }
    if (isset($j['features'])) {
        echo "Features count: " . count($j['features']) . "\n";
        echo "Sample feature properties: "; print_r($j['features'][0]['properties'] ?? []);
    } elseif (isset($j['districts'])) {
        echo "Districts count: " . count($j['districts']) . "\n";
    }
    echo "First 600 chars:\n" . substr($res, 0, 600) . "\n";
} else {
    echo substr($res, 0, 500) . "\n";
}
