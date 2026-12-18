<?php
$sess = @json_decode(@file_get_contents(__DIR__ . '/../data/nova_session.json'), true);
$cookie = "Cookie: sessionid={$sess['sessionid']}; csrftoken={$sess['csrftoken']}";
$base = "https://nova.imd.gov.in/LTCFTN/staticfiles/dashboard-react/";

$urls = [
    'chunk' => $base . "chunk-createOperationalDashboard-7643dc54.js",
    'products' => "https://nova.imd.gov.in/api/dashboard/products/"
];
foreach ($urls as $k => $url) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER=>true, CURLOPT_SSL_VERIFYPEER=>false,
        CURLOPT_HTTPHEADER=>[$cookie, "Referer: https://nova.imd.gov.in/nova/tracking/"],
        CURLOPT_USERAGENT=>"Mozilla/5.0",
        CURLOPT_ENCODING=>""
    ]);
    $res = curl_exec($ch);
    echo "$k length: " . strlen($res) . "\n";
    @file_put_contents(__DIR__ . "/../scratch/nova_{$k}.txt", $res);
    if ($k === 'products') echo substr($res, 0, 1200) . "\n";
}
