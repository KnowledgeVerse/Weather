<?php
$sess = @json_decode(@file_get_contents(__DIR__ . '/../data/nova_session.json'), true);
if (!$sess || empty($sess['sessionid'])) {
    // Trigger auth via fetch_nova_lightning logic or login
    $ch = curl_init("https://nova.imd.gov.in/login/");
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER=>true, CURLOPT_HEADER=>true, CURLOPT_SSL_VERIFYPEER=>false]);
    $res = curl_exec($ch);
    $hSize = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    $hdr = substr($res, 0, $hSize); $body = substr($res, $hSize);
    preg_match('/Set-Cookie:\s*csrftoken=([^;]+)/', $hdr, $cm); $csrf = $cm[1] ?? '';
    preg_match('/name=["\']csrfmiddlewaretoken["\']\s+value=["\']([^"\']+)["\']/', $body, $bm); $csrfForm = $bm[1] ?? $csrf;
    $ch2 = curl_init("https://nova.imd.gov.in/login/");
    curl_setopt_array($ch2, [
        CURLOPT_RETURNTRANSFER=>true, CURLOPT_HEADER=>true, CURLOPT_SSL_VERIFYPEER=>false, CURLOPT_POST=>true,
        CURLOPT_POSTFIELDS=>http_build_query(['csrfmiddlewaretoken'=>$csrfForm,'user_id'=>'IMDNowcast','password'=>'IMdN)wCAst@!@#','action'=>'login']),
        CURLOPT_HTTPHEADER=>["Referer: https://nova.imd.gov.in/login/","Origin: https://nova.imd.gov.in","X-CSRFToken: $csrf","Cookie: csrftoken=$csrf","Content-Type: application/x-www-form-urlencoded"]
    ]);
    $res2 = curl_exec($ch2);
    $h2 = substr($res2, 0, curl_getinfo($ch2, CURLINFO_HEADER_SIZE));
    preg_match('/Set-Cookie:\s*sessionid=([^;]+)/', $h2, $sm);
    $sess = ['sessionid'=>$sm[1] ?? '', 'csrftoken'=>$csrf];
}
$cookie = "Cookie: sessionid={$sess['sessionid']}; csrftoken={$sess['csrftoken']}";
$ch = curl_init("https://nova.imd.gov.in/nova/tracking/");
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER=>true, CURLOPT_SSL_VERIFYPEER=>false,
    CURLOPT_HTTPHEADER=>[$cookie, "Referer: https://nova.imd.gov.in/"],
    CURLOPT_USERAGENT=>"Mozilla/5.0"
]);
$html = curl_exec($ch);
echo "HTML length: " . strlen($html) . "\n";
preg_match_all('/<script[^>]+src=["\']([^"\']+)["\']/', $html, $sm);
echo "Scripts:\n";
foreach ($sm[1] as $s) echo "  $s\n";
preg_match_all('/\/api\/[a-zA-Z0-9_\/\-]+/', $html, $am);
echo "Inline APIs:\n";
foreach (array_unique($am[0]) as $a) echo "  $a\n";
// Save html to scratch for inspection
@file_put_contents(__DIR__ . '/../scratch/nova_tracking_live.html', $html);
