<?php
$sess = @json_decode(@file_get_contents(__DIR__ . '/../data/nova_session.json'), true);
$cookie = "Cookie: sessionid={$sess['sessionid']}; csrftoken={$sess['csrftoken']}";
$tests = [
    'start_end_iso' => 'https://nova.imd.gov.in/api/lightning/geojson/?start=' . urlencode('2026-12-07T08:00:00+05:30') . '&end=' . urlencode('2026-12-07T14:00:00+05:30') . '&source=IITM&limit=50',
    'window_720'    => 'https://nova.imd.gov.in/api/lightning/geojson/?window_min=720&source=IITM&limit=50',
];
foreach ($tests as $name => $url) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER=>true, CURLOPT_SSL_VERIFYPEER=>false,
        CURLOPT_HTTPHEADER=>[$cookie, "Referer: https://nova.imd.gov.in/nova/tracking/", "X-Requested-With: XMLHttpRequest"],
        CURLOPT_USERAGENT=>"Mozilla/5.0"
    ]);
    $res = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $j = @json_decode($res, true);
    $cnt = isset($j['features']) ? count($j['features']) : -1;
    $first = $j['features'][0]['properties']['stroke_time'] ?? ($j['features'][0]['properties']['timestamp'] ?? '');
    echo "$name: HTTP $code | features=$cnt | first=$first\n";
}
