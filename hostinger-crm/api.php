<?php
/**
 * Simple CRM Suite (Hostinger Unified Edition) — /crm/api.php
 * Trạm PHP Trung Tâm Đồng Bộ 2 Chiều Realtime 24/7 cho:
 *   - /crm/sale/ (CRM Sale Cold Call)
 *   - /crm/ops/  (CRM Vận Hành & Chăm Sóc Sau Chốt Đơn)
 * Tích hợp:
 *   1. Bảo mật Mã PIN Nội Bộ (Mặc định: 219920) trên toàn bộ API & Cookie HttpOnly
 *   2. Khóa tệp nguyên tử flock(LOCK_EX) chống xung đột ghi đồng thời + Sao lưu tự động 90 ngày
 *   3. Cầu nối 2 chiều tự động: Closed Won (Sale -> Ops) & Tiến độ Vận hành/Upsell (Ops -> Sale)
 *   4. Cổng Auto-Update OTA từ GitHub: Mỗi khi cập nhật tính năng mới, Hostinger tự động kéo về an toàn (giữ nguyên 100% /crm/data/)
 *   5. Gửi/Nhận Email Hóa đơn SMTP/IMAP Hostinger & Trợ lý AI
 */

header('Content-Type: application/json; charset=utf-8');
if (!empty($_SERVER['HTTP_ORIGIN'])) {
    header('Access-Control-Allow-Origin: ' . $_SERVER['HTTP_ORIGIN']);
    header('Access-Control-Allow-Credentials: true');
} else {
    header('Access-Control-Allow-Origin: *');
}
header('Access-Control-Allow-Private-Network: true');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-CRM-Pin, X-CRM-Token');
header('Cache-Control: no-cache, no-store, must-revalidate');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

$rootCrmDir = __DIR__;
$dataDir = $rootCrmDir . DIRECTORY_SEPARATOR . 'data';
if (!is_dir($dataDir)) {
    @mkdir($dataDir, 0755, true);
}

// Tự động bảo vệ thư mục data nếu chưa có .htaccess
$dataHtaccess = $dataDir . DIRECTORY_SEPARATOR . '.htaccess';
if (!file_exists($dataHtaccess)) {
    @file_put_contents($dataHtaccess, "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n");
}

$dbFile          = $dataDir . DIRECTORY_SEPARATOR . 'shared-online-db.json';
$fulfillDbFile   = $dataDir . DIRECTORY_SEPARATOR . 'fulfillment-online-db.json';
$smtpFile        = $dataDir . DIRECTORY_SEPARATOR . 'smtp-config.local.json';
$mediaFile       = $dataDir . DIRECTORY_SEPARATOR . 'media-library.json';
$aiCfgFile       = $dataDir . DIRECTORY_SEPARATOR . 'ai-config.local.json';
$aiKbFile        = $dataDir . DIRECTORY_SEPARATOR . 'ai-knowledge.json';
$pinCfgFile      = $dataDir . DIRECTORY_SEPARATOR . 'pin-config.local.json';
$emailTrackFile  = $dataDir . DIRECTORY_SEPARATOR . 'email-tracking.json';
$commCfgFile     = $dataDir . DIRECTORY_SEPARATOR . 'commission-settings.json';
$otaStateFile    = $dataDir . DIRECTORY_SEPARATOR . 'ota-check-state.json';
$otaVersionFile  = $rootCrmDir . DIRECTORY_SEPARATOR . 'ota-version.json';
$dailyBackupDir  = $dataDir . DIRECTORY_SEPARATOR . 'daily-backups';
if (!is_dir($dailyBackupDir)) {
    @mkdir($dailyBackupDir, 0755, true);
}

require_once $rootCrmDir . DIRECTORY_SEPARATOR . 'shared' . DIRECTORY_SEPARATOR . 'enterprise-backend.php';

$OTA_MANIFEST_GH_API = 'https://api.github.com/repos/davidtranvgc-glitch/nail-fulfillment-crm/contents/hostinger-crm/ota-manifest.json';
$OTA_MANIFEST_RAW    = 'https://raw.githubusercontent.com/davidtranvgc-glitch/nail-fulfillment-crm/main/hostinger-crm/ota-manifest.json';

function getExpectedPinCode($pinCfgFile) {
    $pin = '219920';
    if (file_exists($pinCfgFile)) {
        $dec = json_decode((string)@file_get_contents($pinCfgFile), true);
        if (is_array($dec) && !empty($dec['pin'])) {
            $pin = trim((string)$dec['pin']);
        }
    }
    return $pin;
}

function getCurrentBuildId($otaVersionFile) {
    if (file_exists($otaVersionFile)) {
        $dec = json_decode((string)@file_get_contents($otaVersionFile), true);
        if (is_array($dec) && !empty($dec['buildId'])) {
            return (string)$dec['buildId'];
        }
    }
    return '20261230-initial';
}

$expectedPin   = getExpectedPinCode($pinCfgFile);
$expectedToken = hash('sha256', 'simplecrm_pin_v1:' . $expectedPin);
$action        = isset($_GET['action']) ? trim((string)$_GET['action']) : 'sync';

$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || (isset($_SERVER['SERVER_PORT']) && (int)$_SERVER['SERVER_PORT'] === 443)
    || (!empty($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');
$scheme = $isHttps ? 'https' : 'http';
$host = isset($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : 'localhost';
$scriptDir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/crm/api.php')), '/');
if (substr($scriptDir, -5) === '/sale') {
    $crmBaseWebPath = substr($scriptDir, 0, -5);
} elseif (substr($scriptDir, -4) === '/ops') {
    $crmBaseWebPath = substr($scriptDir, 0, -4);
} else {
    $crmBaseWebPath = $scriptDir;
}
$publicUrl = $scheme . '://' . $host . ($crmBaseWebPath !== '' ? $crmBaseWebPath : '') . '/';

// ==================== 1. XÁC THỰC MÃ PIN NỘI BỘ (219920) ====================
function setPinAuthCookie($token, $isHttps, $ttlSeconds) {
    $expire = $ttlSeconds > 0 ? (time() + $ttlSeconds) : (time() - 3600);
    if (PHP_VERSION_ID >= 70300) {
        setcookie('simple_crm_auth', $token, [
            'expires'  => $expire,
            'path'     => '/',
            'secure'   => $isHttps,
            'httponly' => true,
            'samesite' => 'Lax'
        ]);
    } else {
        setcookie('simple_crm_auth', $token, $expire, '/; SameSite=Lax', '', $isHttps, true);
    }
}

if ($action === 'verify_pin') {
    $lockInfo = simplecrmCheckPinLockout($dataDir);
    if (!empty($lockInfo['locked'])) {
        $minsLeft = max(1, (int)ceil(((int)$lockInfo['retryAfterSec']) / 60));
        http_response_code(429);
        echo json_encode([
            'ok'            => false,
            'locked'        => true,
            'retryAfterSec' => (int)$lockInfo['retryAfterSec'],
            'error'         => "IP này tạm bị khóa do nhập sai PIN 5 lần liên tiếp. Vui lòng thử lại sau {$minsLeft} phút."
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $in = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($in)) $in = [];
    $pinIn = isset($in['pin']) ? trim((string)$in['pin']) : (isset($_SERVER['HTTP_X_CRM_PIN']) ? trim((string)$_SERVER['HTTP_X_CRM_PIN']) : '');
    $tokIn = isset($in['token']) ? trim((string)$in['token']) : (isset($_SERVER['HTTP_X_CRM_TOKEN']) ? trim((string)$_SERVER['HTTP_X_CRM_TOKEN']) : '');

    $authUser = simplecrmResolveUserByCredential($dataDir, $expectedPin, $pinIn, $tokIn);
    if ($authUser !== null) {
        simplecrmRecordPinResult($dataDir, true);
        setPinAuthCookie($authUser['token'], $isHttps, 2592000); // 30 ngày
        if ($pinIn !== '') {
            simplecrmAppendAudit($dataDir, $authUser['name'], $authUser['role'], 'login', $authUser['id'], 'Đăng nhập bằng mã PIN cá nhân (' . strtoupper($authUser['role']) . ')');
        }
        echo json_encode([
            'ok'      => true,
            'token'   => $authUser['token'],
            'user'    => [
                'id'      => $authUser['id'],
                'name'    => $authUser['name'],
                'role'    => $authUser['role'],
                'isAdmin' => $authUser['isAdmin']
            ],
            'buildId' => getCurrentBuildId($otaVersionFile)
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $failInfo = simplecrmRecordPinResult($dataDir, false);
    if (!empty($failInfo['justLocked'])) {
        simplecrmAppendAudit($dataDir, 'Security Guard', 'system', 'pin_brute_force_locked', simplecrmClientIp(), 'Khóa tạm 15 phút IP ' . simplecrmClientIp() . ' sau 5 lần nhập sai PIN liên tiếp');
    }
    usleep(350000);
    http_response_code(!empty($failInfo['locked']) ? 429 : 401);
    echo json_encode([
        'ok'        => false,
        'locked'    => !empty($failInfo['locked']),
        'remaining' => (int)($failInfo['remaining'] ?? 0),
        'error'     => !empty($failInfo['locked'])
            ? 'Bạn đã nhập sai PIN 5 lần liên tiếp. IP đã bị khóa tạm 15 phút để bảo vệ dữ liệu!'
            : ('Mã PIN nhân viên không chính xác (còn ' . (int)($failInfo['remaining'] ?? 0) . ' lần thử trước khi khóa tạm 15 phút).')
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'logout_pin') {
    setPinAuthCookie('', $isHttps, -3600);
    echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
    exit;
}

// ==================== PUBLIC EMAIL TRACKING PIXEL & CLICK REDIRECT (CHẠY TRÊN GMAIL KHÁCH) ====================
function readEmailTrackStatePhp($trackFile) {
    if (file_exists($trackFile)) {
        $dec = json_decode((string)@file_get_contents($trackFile), true);
        if (is_array($dec)) {
            if (!isset($dec['revision'])) $dec['revision'] = 1;
            if (!isset($dec['messages']) || !is_array($dec['messages'])) $dec['messages'] = [];
            if (!isset($dec['events']) || !is_array($dec['events'])) $dec['events'] = [];
            return $dec;
        }
    }
    return ['revision' => 1, 'messages' => [], 'events' => []];
}

function writeEmailTrackStatePhp($trackFile, $st) {
    $fp = @fopen($trackFile, 'c+');
    if (!$fp) {
        @file_put_contents($trackFile, json_encode($st, JSON_UNESCAPED_UNICODE));
        return;
    }
    @flock($fp, LOCK_EX);
    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, json_encode($st, JSON_UNESCAPED_UNICODE));
    fflush($fp);
    @flock($fp, LOCK_UN);
    fclose($fp);
}

if ($action === 'mail_track_open') {
    $tid = isset($_GET['tid']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$_GET['tid']) : '';
    if ($tid !== '') {
        $st = readEmailTrackStatePhp($emailTrackFile);
        if (isset($st['messages'][$tid]) && is_array($st['messages'][$tid])) {
            $msg = &$st['messages'][$tid];
            $sentTs = !empty($msg['sentAt']) ? strtotime((string)$msg['sentAt']) : 0;
            if ($sentTs <= 0 || (time() - $sentTs) >= 3) {
                $nowIso = gmdate('c');
                $msg['openCount'] = (int)($msg['openCount'] ?? 0) + 1;
                if (empty($msg['firstOpenedAt'])) $msg['firstOpenedAt'] = $nowIso;
                $msg['lastOpenedAt'] = $nowIso;
                $st['revision'] = (int)($st['revision'] ?? 1) + 1;
                $st['events'][] = [
                    'rev'       => $st['revision'],
                    'type'      => 'open',
                    'tid'       => $tid,
                    'leadId'    => (string)($msg['leadId'] ?? ''),
                    'salonName' => (string)($msg['salonName'] ?? ''),
                    'to'        => (string)($msg['to'] ?? ''),
                    'subject'   => (string)($msg['subject'] ?? ''),
                    'openCount' => $msg['openCount'],
                    'at'        => $nowIso
                ];
                if (count($st['events']) > 220) {
                    $st['events'] = array_slice($st['events'], -220);
                }
                writeEmailTrackStatePhp($emailTrackFile, $st);
            }
        }
    }
    header('Content-Type: image/gif');
    header('Cache-Control: no-cache, no-store, must-revalidate, max-age=0');
    header('Pragma: no-cache');
    echo base64_decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');
    exit;
}

if ($action === 'mail_track_click') {
    $tid = isset($_GET['tid']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$_GET['tid']) : '';
    $lid = isset($_GET['lid']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$_GET['lid']) : '';
    $targetUrl = '';
    if ($tid !== '' && $lid !== '') {
        $st = readEmailTrackStatePhp($emailTrackFile);
        if (isset($st['messages'][$tid]['links'][$lid])) {
            $targetUrl = (string)$st['messages'][$tid]['links'][$lid];
            $msg = &$st['messages'][$tid];
            $nowIso = gmdate('c');
            $msg['clickCount'] = (int)($msg['clickCount'] ?? 0) + 1;
            if (empty($msg['firstClickedAt'])) $msg['firstClickedAt'] = $nowIso;
            $msg['lastClickedAt'] = $nowIso;
            $msg['lastClickedUrl'] = $targetUrl;
            $st['revision'] = (int)($st['revision'] ?? 1) + 1;
            $st['events'][] = [
                'rev'        => $st['revision'],
                'type'       => 'click',
                'tid'        => $tid,
                'leadId'     => (string)($msg['leadId'] ?? ''),
                'salonName'  => (string)($msg['salonName'] ?? ''),
                'to'         => (string)($msg['to'] ?? ''),
                'subject'    => (string)($msg['subject'] ?? ''),
                'url'        => $targetUrl,
                'clickCount' => $msg['clickCount'],
                'at'         => $nowIso
            ];
            if (count($st['events']) > 220) {
                $st['events'] = array_slice($st['events'], -220);
            }
            writeEmailTrackStatePhp($emailTrackFile, $st);
        }
    }
    if ($targetUrl !== '' && preg_match('/^https?:\/\//i', $targetUrl)) {
        header('Location: ' . $targetUrl, true, 302);
        exit;
    }
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Link không tồn tại hoặc đã hết hạn.';
    exit;
}

// ==================== PUBLIC 1-TAP PROPOSAL ACCEPTANCE (CHỦ TIỆM KÝ DUYỆT TRÊN ĐIỆN THOẠI -> TỰ CHỐT WON + ĐỔ SANG OPS) ====================
if ($action === 'accept_proposal' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $in = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($in) || empty($in['token'])) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Thiếu mã xác nhận báo giá.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $tok = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$in['token']);
    $prop = simplecrmFindProposalByToken($dataDir, $tok);
    if (!$prop) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Báo giá không tồn tại.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    if (($prop['status'] ?? '') === 'accepted') {
        echo json_encode(['ok' => true, 'alreadyAccepted' => true], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $signer = trim((string)($in['signatureName'] ?? ($prop['ownerName'] ?? 'Chủ tiệm')));
    $sigData = isset($in['signatureDataUrl']) ? (string)$in['signatureDataUrl'] : '';
    if (strlen($sigData) > 350000) $sigData = '';
    $paidAlready = !empty($in['paidAlready']);
    $nowIso = gmdate('c');

    $prop['status']           = 'accepted';
    $prop['acceptedAt']       = $nowIso;
    $prop['signatureName']    = $signer;
    $prop['signatureDataUrl'] = $sigData;
    $prop['paidAlready']      = $paidAlready;
    $prop['acceptedIp']       = simplecrmClientIp();
    simplecrmSaveProposal($dataDir, $prop);

    $payStatusText = $paidAlready ? 'Đã thanh toán' : 'Chờ thanh toán';
    $leadId = trim((string)($prop['leadId'] ?? ''));
    $normPhone = preg_replace('/\D+/', '', (string)($prop['phone'] ?? ''));
    if (strlen($normPhone) === 11 && substr($normPhone, 0, 1) === '1') $normPhone = substr($normPhone, 1);
    $salonName = (string)($prop['salonName'] ?? 'Tiệm Nail');
    $pkgName   = (string)($prop['packageName'] ?? 'Gói dịch vụ');
    $dealVal   = (float)($prop['dealValue'] ?? 0);

    // 1. Tự động chuyển Lead sang Closed Won bên Sale CRM
    $updatedLeadId = $leadId;
    $sDbRaw = json_decode((string)@file_get_contents($dbFile), true);
    if (!is_array($sDbRaw)) $sDbRaw = ['revision' => 1, 'updatedAt' => $nowIso, 'leads' => [], 'deletedIds' => [], 'salesTeam' => ['Leon', 'Sully']];
    if (!isset($sDbRaw['leads']) || !is_array($sDbRaw['leads'])) $sDbRaw['leads'] = [];
    $targetKey = '';
    if ($leadId !== '' && isset($sDbRaw['leads'][$leadId])) {
        $targetKey = $leadId;
    } elseif ($normPhone !== '' && strlen($normPhone) === 10) {
        foreach ($sDbRaw['leads'] as $lid => $lv) {
            if (is_array($lv) && preg_replace('/\D+/', '', (string)($lv['phone'] ?? '')) === $normPhone) {
                $targetKey = (string)$lid;
                break;
            }
        }
    }
    if ($targetKey !== '' && isset($sDbRaw['leads'][$targetKey])) {
        $ld = $sDbRaw['leads'][$targetKey];
        $nextSRev = (int)($sDbRaw['revision'] ?? 1) + 1;
        $ld['status']        = 'won';
        $ld['wonAt']         = $nowIso;
        $ld['dealValue']     = $dealVal > 0 ? $dealVal : (float)($ld['dealValue'] ?? 0);
        $ld['dealPackage']   = $pkgName;
        $ld['paymentStatus'] = $payStatusText;
        if (!empty($salonName)) $ld['salonName'] = $salonName;
        if (!empty($signer)) $ld['ownerName'] = $signer;
        $ld['updatedAt']     = $nowIso;
        $ld['updatedBy']     = 'Customer E-Sign';
        $ld['row_version']   = max(1, (int)($ld['row_version'] ?? 1)) + 1;
        $ld['_serverRev']    = $nextSRev;
        if (!isset($ld['callLogs']) || !is_array($ld['callLogs'])) $ld['callLogs'] = [];
        array_unshift($ld['callLogs'], [
            'id'           => 'log_esign_' . time(),
            'at'           => $nowIso,
            'by'           => 'Digital Proposal',
            'note'         => "✍️🎉 [Chủ tiệm tự ký duyệt trên điện thoại] {$signer} đã xác nhận gói {$pkgName} ($" . number_format($dealVal) . ") • {$payStatusText}",
            'stageTo'      => 'won',
            'isSystemOnly' => true
        ]);
        $sDbRaw['leads'][$targetKey] = $ld;
        $sDbRaw['revision'] = $nextSRev;
        $sDbRaw['updatedAt'] = $nowIso;
        @file_put_contents($dbFile, json_encode($sDbRaw, JSON_UNESCAPED_UNICODE));
        simplecrmMirrorSalesToSqlite($dataDir, $sDbRaw, [$targetKey], [], false);
        $updatedLeadId = $targetKey;
    }

    // 2. Tự động tạo hồ sơ Onboarding bên CRM Vận Hành (/crm/ops)
    $fDbRaw = json_decode((string)@file_get_contents($fulfillDbFile), true);
    if (!is_array($fDbRaw)) $fDbRaw = ['revision' => 1, 'updatedAt' => $nowIso, 'clients' => [], 'deletedIds' => []];
    if (!isset($fDbRaw['clients']) || !is_array($fDbRaw['clients'])) $fDbRaw['clients'] = [];
    $nextFRev = (int)($fDbRaw['revision'] ?? 1) + 1;
    $newCid = 'client_prop_' . time() . '_' . substr($tok, 0, 5);
    $fDbRaw['clients'][$newCid] = [
        'id'                 => $newCid,
        'reportToken'        => bin2hex(random_bytes(12)),
        'row_version'        => 1,
        '_serverRev'         => $nextFRev,
        'external_lead_id'   => $updatedLeadId,
        'salonName'          => $salonName,
        'ownerName'          => $signer,
        'phone'              => (string)($prop['phone'] ?? ''),
        'mobilePhone'        => (string)($prop['phone'] ?? ''),
        'normalizedPhone'    => $normPhone,
        'email'              => (string)($prop['email'] ?? ''),
        'stateCode'          => (string)($prop['stateCode'] ?? 'CA'),
        'packageName'        => $pkgName,
        'billingCycle'       => (string)($prop['billingCycle'] ?? '3 tháng'),
        'dealValue'          => $dealVal,
        'lifetimeValue'      => $dealVal,
        'paymentStatus'      => $payStatusText,
        'stage'              => 'onboarding',
        'salesRep'           => (string)($prop['salesRep'] ?? 'Leon'),
        'salesHandoverNotes' => "✍️ Khách tự ký duyệt qua Link Báo Giá ({$signer}) lúc {$nowIso}. " . (string)($prop['customNote'] ?? ''),
        'createdAt'          => $nowIso,
        'startDate'          => $nowIso,
        'lastUpdatedAt'      => $nowIso
    ];
    $fDbRaw['revision'] = $nextFRev;
    $fDbRaw['updatedAt'] = $nowIso;
    @file_put_contents($fulfillDbFile, json_encode($fDbRaw, JSON_UNESCAPED_UNICODE));
    simplecrmMirrorFulfillToSqlite($dataDir, $fDbRaw, [$newCid], [], false);

    // 3. Bắn Push Notification tức thì vào feed CRM + Outgoing Webhook (Slack / Zapier) + Audit Trail
    $trSt = readEmailTrackStatePhp($emailTrackFile);
    $trSt['revision'] = (int)($trSt['revision'] ?? 1) + 1;
    $trSt['events'][] = [
        'rev'       => $trSt['revision'],
        'type'      => 'proposal_accepted',
        'tid'       => 'prop_' . $tok,
        'leadId'    => $updatedLeadId,
        'salonName' => $salonName,
        'to'        => (string)($prop['email'] ?? $signer),
        'subject'   => "✍️ {$signer} vừa KÝ DUYỆT gói {$pkgName} ($" . number_format($dealVal) . ")!",
        'snippet'   => "Trạng thái: {$payStatusText} — Đã tự động chuyển Closed Won & đổ sang CRM Vận Hành!",
        'at'        => $nowIso
    ];
    writeEmailTrackStatePhp($emailTrackFile, $trSt);

    simplecrmAppendAudit($dataDir, $signer, 'customer', 'proposal_accepted_auto_won', $updatedLeadId ?: $tok, "Chủ tiệm ký duyệt trực tiếp gói {$pkgName} ($" . number_format($dealVal) . ") -> Tự động chốt Closed Won & tạo hồ sơ Ops");
    simplecrmFireOutgoingWebhooks($dataDir, 'deal_won', [
        'title'       => "✍️🎉 KHÁCH VỪA KÝ DUYỆT BÁO GIÁ ONLINE — {$salonName}!",
        'message'     => "Người ký: {$signer} | Gói: {$pkgName} ($" . number_format($dealVal) . ") | {$payStatusText} | Đã tự đổ sang CRM Vận Hành!",
        'leadId'      => $updatedLeadId,
        'salonName'   => $salonName,
        'dealPackage' => $pkgName,
        'dealValue'   => $dealVal
    ]);

    echo json_encode(['ok' => true, 'acceptedAt' => $nowIso, 'clientId' => $newCid], JSON_UNESCAPED_UNICODE);
    exit;
}

$currentUser = simplecrmAuthenticateRequest($dataDir, $expectedPin);
if ($currentUser === null) {
    http_response_code(401);
    echo json_encode([
        'ok'          => false,
        'pinRequired' => true,
        'error'       => 'Yêu cầu mở khóa Mã PIN nội bộ để đồng bộ dữ liệu.'
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$currentActor = $currentUser['name'];
$currentRole  = $currentUser['role'];
$isAdminUser  = !empty($currentUser['isAdmin']);

// ==================== RBAC ENDPOINTS (WHOAMI • USERS • AUDIT TRAIL) ====================
if ($action === 'whoami') {
    echo json_encode([
        'ok'            => true,
        'storageEngine' => simplecrmHasSqlite() ? 'sqlite_wal' : 'json_locked',
        'user'          => [
            'id'      => $currentUser['id'],
            'name'    => $currentUser['name'],
            'role'    => $currentUser['role'],
            'isAdmin' => $isAdminUser
        ]
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'rbac_users') {
    $users = simplecrmReadRbacUsers($dataDir, $expectedPin);
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        if (!$isAdminUser) {
            http_response_code(403);
            echo json_encode(['ok' => false, 'error' => 'Chỉ tài khoản Admin mới có quyền quản lý phân quyền nhân sự.'], JSON_UNESCAPED_UNICODE);
            exit;
        }
        $in = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $op = (string)($in['op'] ?? 'upsert');
        if ($op === 'upsert') {
            $uId   = trim((string)($in['id'] ?? ''));
            $uName = trim((string)($in['name'] ?? ''));
            $uRole = in_array(($in['role'] ?? 'sale'), ['admin', 'sale', 'ops'], true) ? (string)$in['role'] : 'sale';
            $uPin  = preg_replace('/\D+/', '', (string)($in['pin'] ?? ''));
            if ($uName === '') {
                http_response_code(400);
                echo json_encode(['ok' => false, 'error' => 'Vui lòng nhập tên nhân viên.'], JSON_UNESCAPED_UNICODE);
                exit;
            }
            $foundIdx = -1;
            if ($uId !== '') {
                foreach ($users as $idx => $u) {
                    if (($u['id'] ?? '') === $uId) { $foundIdx = $idx; break; }
                }
            }
            if ($foundIdx < 0 && strlen($uPin) !== 6) {
                http_response_code(400);
                echo json_encode(['ok' => false, 'error' => 'Mã PIN nhân viên mới phải gồm đúng 6 chữ số.'], JSON_UNESCAPED_UNICODE);
                exit;
            }
            $newHash = (strlen($uPin) === 6) ? simplecrmPinHash($uPin) : '';
            if ($newHash !== '') {
                foreach ($users as $idx => $u) {
                    if ($idx !== $foundIdx && !empty($u['pinHash']) && hash_equals((string)$u['pinHash'], $newHash)) {
                        http_response_code(400);
                        echo json_encode(['ok' => false, 'error' => 'Mã PIN 6 số này đã được gán cho tài khoản khác. Vui lòng chọn mã PIN khác.'], JSON_UNESCAPED_UNICODE);
                        exit;
                    }
                }
            }
            if ($foundIdx >= 0) {
                if (!empty($users[$foundIdx]['protected']) && $uRole !== 'admin') {
                    http_response_code(400);
                    echo json_encode(['ok' => false, 'error' => 'Không thể hạ quyền tài khoản Admin gốc.'], JSON_UNESCAPED_UNICODE);
                    exit;
                }
                $users[$foundIdx]['name'] = $uName;
                $users[$foundIdx]['role'] = $uRole;
                if ($newHash !== '') $users[$foundIdx]['pinHash'] = $newHash;
                simplecrmAppendAudit($dataDir, $currentActor, $currentRole, 'rbac_update_user', $users[$foundIdx]['id'], "Cập nhật tài khoản {$uName} ({$uRole})" . ($newHash !== '' ? ' + đổi mã PIN' : ''));
            } else {
                $newId = 'usr_' . time() . '_' . substr(md5($uName . mt_rand()), 0, 5);
                $users[] = [
                    'id'        => $newId,
                    'name'      => $uName,
                    'role'      => $uRole,
                    'pinHash'   => $newHash,
                    'active'    => true,
                    'protected' => false,
                    'createdAt' => gmdate('c')
                ];
                simplecrmAppendAudit($dataDir, $currentActor, $currentRole, 'rbac_create_user', $newId, "Tạo tài khoản mới {$uName} ({$uRole})");
            }
            simplecrmWriteRbacUsers($dataDir, $users);
        } elseif ($op === 'toggle_active' || $op === 'delete') {
            $uId = trim((string)($in['id'] ?? ''));
            foreach ($users as $idx => $u) {
                if (($u['id'] ?? '') === $uId) {
                    if (!empty($u['protected'])) {
                        http_response_code(400);
                        echo json_encode(['ok' => false, 'error' => 'Không thể khóa hoặc xóa tài khoản Admin gốc.'], JSON_UNESCAPED_UNICODE);
                        exit;
                    }
                    if ($op === 'delete') {
                        $delName = $u['name'] ?? $uId;
                        array_splice($users, $idx, 1);
                        simplecrmAppendAudit($dataDir, $currentActor, $currentRole, 'rbac_delete_user', $uId, "Xóa tài khoản {$delName}");
                    } else {
                        $users[$idx]['active'] = empty($u['active']);
                        $stTxt = $users[$idx]['active'] ? 'Mở khóa' : 'Tạm khóa';
                        simplecrmAppendAudit($dataDir, $currentActor, $currentRole, 'rbac_toggle_user', $uId, "{$stTxt} tài khoản " . ($u['name'] ?? $uId));
                    }
                    simplecrmWriteRbacUsers($dataDir, $users);
                    break;
                }
            }
        }
    }
    echo json_encode([
        'ok'          => true,
        'currentUser' => [
            'id'      => $currentUser['id'],
            'name'    => $currentUser['name'],
            'role'    => $currentUser['role'],
            'isAdmin' => $isAdminUser
        ],
        'users'       => $isAdminUser ? simplecrmSanitizeUsersForAdmin($users) : []
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'audit_log') {
    if (!$isAdminUser) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'Chỉ tài khoản Admin mới có quyền xem Nhật ký kiểm soát hệ thống.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $lim = isset($_GET['limit']) ? (int)$_GET['limit'] : 120;
    echo json_encode([
        'ok'   => true,
        'logs' => simplecrmReadAuditLogs($dataDir, $lim)
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'outgoing_webhooks') {
    $cfg = simplecrmReadWebhookConfig($dataDir);
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        if (!$isAdminUser) {
            http_response_code(403);
            echo json_encode(['ok' => false, 'error' => 'Chỉ tài khoản Admin mới được phép cấu hình Webhook bên ngoài.'], JSON_UNESCAPED_UNICODE);
            exit;
        }
        $in = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $op = (string)($in['op'] ?? 'save');
        if ($op === 'test') {
            $testRes = simplecrmFireOutgoingWebhooks($dataDir, 'test_ping', [
                'title'   => '✅ Simple CRM — Kết nối Webhook thành công!',
                'message' => 'Kiểm thử từ tài khoản ' . $currentActor . ' lúc ' . date('H:i d/m/Y') . ' • Sẵn sàng nhận tin Closed Won, Phản hồi Email & Support khẩn cấp.',
                'actor'   => $currentActor
            ], true);
            echo json_encode(['ok' => true, 'testResult' => $testRes], JSON_UNESCAPED_UNICODE);
            exit;
        }
        $nextCfg = [
            'enabled'         => !empty($in['enabled']),
            'slackUrl'        => trim((string)($in['slackUrl'] ?? '')),
            'zapierUrl'       => trim((string)($in['zapierUrl'] ?? '')),
            'onClosedWon'     => !empty($in['onClosedWon']),
            'onEmailReply'    => !empty($in['onEmailReply']),
            'onUrgentSupport' => !empty($in['onUrgentSupport']),
            'updatedAt'       => gmdate('c')
        ];
        simplecrmWriteWebhookConfig($dataDir, $nextCfg);
        simplecrmAppendAudit($dataDir, $currentActor, $currentRole, 'webhook_config', 'outgoing_webhooks', 'Cập nhật cấu hình Outgoing Webhook (' . ($nextCfg['enabled'] ? 'BẬT' : 'TẮT') . ')');
        echo json_encode(['ok' => true, 'config' => $nextCfg], JSON_UNESCAPED_UNICODE);
        exit;
    }
    echo json_encode(['ok' => true, 'config' => $isAdminUser ? $cfg : ['enabled' => !empty($cfg['enabled'])]], JSON_UNESCAPED_UNICODE);
    exit;
}

// ==================== SALON MINI-AUDIT (AI FULL-REVIEW SWOT), PROPOSALS & EXECUTIVE FORECAST ====================
if ($action === 'ai_analyze_reviews' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $in = json_decode((string)file_get_contents('php://input'), true) ?: [];
    $cur = ['provider' => 'gemini_ultra', 'apiKey' => ''];
    if (file_exists($aiCfgFile)) {
        $dec = json_decode((string)@file_get_contents($aiCfgFile), true);
        if (is_array($dec)) $cur = array_merge($cur, $dec);
    }
    $useKey = !empty($in['apiKey']) ? trim((string)$in['apiKey']) : (string)$cur['apiKey'];
    $isGemKey = ($useKey !== '') && strpos($useKey, 'sk-') !== 0 && strpos($useKey, 'gsk_') !== 0;
    if (!$isGemKey || !function_exists('curl_init')) {
        echo json_encode(['ok' => false, 'noKey' => true], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $salonName   = trim((string)($in['salonName'] ?? 'Nail Salon'));
    $stateCode   = trim((string)($in['stateCode'] ?? 'US'));
    $rating      = (float)($in['rating'] ?? 0);
    $reviewCount = (int)($in['reviewCount'] ?? 0);
    $hasWebsite  = !empty($in['hasWebsite']);
    $rawReviews  = mb_substr((string)($in['rawReviewsText'] ?? ''), 0, 95000);

    $prompt = "Bạn là Chuyên gia Kiểm toán Google Maps & Marketing Tiệm Nail tại Mỹ (Simple Marketing US).\n"
        . "Hãy ĐỌC KỸ TOÀN BỘ danh sách đánh giá (reviews) của khách hàng dưới đây cho tiệm Nail \"{$salonName}\" ({$stateCode}, điểm hiện tại: {$rating}★, tổng {$reviewCount} reviews, Website: " . ($hasWebsite ? 'Có' : 'Chưa có') . ").\n"
        . "Trả về DUY NHẤT 1 JSON hợp lệ với đúng cấu trúc sau:\n"
        . "{\n"
        . "  \"healthScore\": <số nguyên 0-100>,\n"
        . "  \"missedClientsPerMonth\": <số nguyên ước lượng lượng khách mất/tháng>,\n"
        . "  \"reviewsAnalyzedCount\": <số lượng review đã đọc>,\n"
        . "  \"sentiment\": {\"positivePct\": <0-100>, \"neutralPct\": <0-100>, \"negativePct\": <0-100>},\n"
        . "  \"executiveSummaryVi\": \"Tóm tắt sắc bén 2-3 câu bằng Tiếng Việt về bức tranh tổng thể của tiệm\",\n"
        . "  \"executiveSummaryEn\": \"Sharp 2-3 sentence executive summary in English\",\n"
        . "  \"strengths\": [{\"title\": \"Tên điểm mạnh\", \"evidence\": \"Trích dẫn thực tế ngắn từ review khách\"}],\n"
        . "  \"weaknesses\": [{\"title\": \"Tên điểm yếu / phàn nàn lặp lại\", \"evidence\": \"Trích dẫn thực tế ngắn từ review 1-3 sao\", \"fixSuggestion\": \"Cách Simple Marketing US khắc phục cụ thể\"}],\n"
        . "  \"actionPlan\": [\"Bước 1...\", \"Bước 2...\", \"Bước 3...\", \"Bước 4...\"],\n"
        . "  \"salesHookVi\": \"Câu mở lời 2 câu cực thuyết phục để Sale gửi SMS/gọi chốt chủ tiệm dựa trên điểm yếu thật vừa đọc\",\n"
        . "  \"salesHookEn\": \"2-sentence consultative sales hook in English\"\n"
        . "}\n\n"
        . "TOÀN BỘ REVIEWS KHÁCH HÀNG CỦA TIỆM:\n" . ($rawReviews !== '' ? $rawReviews : '(Chưa dán nội dung review chi tiết — hãy phân tích dựa trên điểm sao, tổng số review và tình trạng website của tiệm.)');

    $body = [
        'contents' => [['role' => 'user', 'parts' => [['text' => $prompt]]]],
        'generationConfig' => [
            'temperature'      => 0.25,
            'maxOutputTokens'  => 4096,
            'responseMimeType' => 'application/json'
        ]
    ];

    $rawText = '';
    $usedModel = '';
    foreach (['gemini-3-flash-preview', 'gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-pro', 'gemini-2.0-flash'] as $mCand) {
        $ch = curl_init('https://generativelanguage.googleapis.com/v1beta/models/' . $mCand . ':generateContent?key=' . urlencode($useKey));
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS     => json_encode($body),
            CURLOPT_TIMEOUT        => 45
        ]);
        $respRaw = curl_exec($ch);
        curl_close($ch);
        $dec = json_decode((string)$respRaw, true);
        if (!empty($dec['candidates'][0]['content']['parts'])) {
            foreach ($dec['candidates'][0]['content']['parts'] as $p) {
                if (empty($p['thought'])) $rawText .= ($p['text'] ?? '');
            }
            if (trim($rawText) !== '') { $usedModel = $mCand; break; }
        }
    }

    $parsed = json_decode($rawText, true);
    if (!is_array($parsed) && preg_match('/\{[\s\S]*\}/', $rawText, $jm)) {
        $parsed = json_decode($jm[0], true);
    }
    echo json_encode([
        'ok'        => is_array($parsed),
        'analysis'  => is_array($parsed) ? $parsed : null,
        'modelUsed' => $usedModel
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

// ==================== LIVE WEB & DIRECTORY GROUNDING ENGINE (0Đ • CHỐNG BỊA SỐ LIỆU KHI KEY FREE TIER BỊ CHẶN GOOGLE_SEARCH 429) ====================
function simplecrmFetchLiveSalonWebEvidencePhp($salonName, $zipcode, $cityState = '') {
    if (!function_exists('curl_init')) {
        return ['evidence' => '', 'sources' => []];
    }
    $loc = trim($cityState . ($zipcode !== '' ? " {$zipcode}" : ''));
    $queries = [
        ['tag' => 'HỒ SƠ & REVIEW TIỆM MỤC TIÊU', 'q' => "\"{$salonName}\" {$loc} nail salon reviews rating address phone website"],
        ['tag' => 'ĐỐI CHIẾU BIRDEYE / GOOGLE / YELP / CHAMBER', 'q' => "\"{$salonName}\" {$zipcode} birdeye OR chamberofcommerce OR bestprosintown OR yelp reviews rating"],
        ['tag' => 'ĐỐI THỦ TIỆM NAIL CÙNG KHU VỰC ZIPCODE (RESULTS NEAR)', 'q' => ($zipcode !== '' ? "nail salon near {$zipcode} reviews" : "best nail salons {$loc} reviews rating address")]
    ];

    $ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    $blocks = [];
    $sourcesMap = [];

    foreach ($queries as $item) {
        $url = 'https://search.yahoo.com/search?p=' . rawurlencode(trim($item['q']));
        $html = '';
        $code = 0;
        for ($att = 1; $att <= 2; $att++) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_USERAGENT      => $ua,
                CURLOPT_TIMEOUT        => 8,
                CURLOPT_CONNECTTIMEOUT => 4,
                CURLOPT_SSL_VERIFYPEER => false
            ]);
            $html = (string)curl_exec($ch);
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($code >= 200 && $code < 400 && $html !== '') break;
            usleep(900000);
        }
        if ($code < 200 || $code >= 400 || $html === '') continue;

        if (preg_match_all('/\/RU=(https?%3[aA]%2[fF]%2[fF][^\/"\'&]+)/', $html, $ruMatches)) {
            foreach ($ruMatches[1] as $encUrl) {
                $realUrl = rawurldecode($encUrl);
                $host = strtolower((string)parse_url($realUrl, PHP_URL_HOST));
                if ($host === '' || strpos($host, 'yahoo.') !== false || strpos($host, 'bing.') !== false || strpos($host, 'gemini.') !== false) continue;
                if (!isset($sourcesMap[$realUrl]) && count($sourcesMap) < 8) {
                    $sourcesMap[$realUrl] = [
                        'title' => preg_replace('/^www\./', '', $host),
                        'url'   => $realUrl
                    ];
                }
            }
        }

        $clean = preg_replace('/<script[\s\S]*?<\/script>/i', ' ', $html);
        $clean = preg_replace('/<style[\s\S]*?<\/style>/i', ' ', (string)$clean);
        $clean = html_entity_decode(strip_tags((string)$clean), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $clean = trim((string)preg_replace('/\s+/', ' ', $clean));
        $posNear = strpos($clean, 'Results near');
        $posSr = strpos($clean, 'Search Results');
        if (strpos($item['tag'], 'RESULTS NEAR') !== false && $posNear !== false) {
            $clean = substr($clean, $posNear);
        } elseif ($posSr !== false && $posSr > 0) {
            $clean = substr($clean, $posSr);
        } elseif ($posNear !== false && $posNear > 0) {
            $clean = substr($clean, $posNear);
        } elseif (strlen($clean) > 750) {
            $clean = substr($clean, 700);
        }
        $snippet = mb_substr($clean, 0, 3400);
        if ($snippet !== '') {
            $blocks[] = "=== [" . $item['tag'] . "] ===\n" . $snippet;
        }
    }

    return [
        'evidence' => implode("\n\n", $blocks),
        'sources'  => array_values($sourcesMap)
    ];
}

if ($action === 'ai_quick_salon_eval' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $in = json_decode((string)file_get_contents('php://input'), true) ?: [];
    $cur = ['provider' => 'gemini_ultra', 'apiKey' => ''];
    if (file_exists($aiCfgFile)) {
        $dec = json_decode((string)@file_get_contents($aiCfgFile), true);
        if (is_array($dec)) $cur = array_merge($cur, $dec);
    }
    $useKey = !empty($in['apiKey']) ? trim((string)$in['apiKey']) : (string)$cur['apiKey'];
    $isGemKey = ($useKey !== '') && strpos($useKey, 'sk-') !== 0 && strpos($useKey, 'gsk_') !== 0;
    if (!$isGemKey || !function_exists('curl_init')) {
        echo json_encode(['ok' => false, 'noKey' => true], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $query       = trim((string)($in['query'] ?? ''));
    $salonName   = trim((string)($in['salonName'] ?? $query));
    $zip         = trim((string)($in['zip'] ?? ''));
    $city        = trim((string)($in['city'] ?? ''));
    $stateCode   = trim((string)($in['stateCode'] ?? ''));
    $manualRat   = isset($in['rating']) && $in['rating'] !== '' ? (float)$in['rating'] : 0;
    $manualRev   = isset($in['reviewCount']) && $in['reviewCount'] !== '' ? (int)$in['reviewCount'] : 0;
    $rawReviews  = mb_substr((string)($in['rawReviewsText'] ?? ''), 0, 50000);

    $locStr = trim(implode(', ', array_filter([$city, $stateCode])) . ($zip !== '' ? " {$zip}" : ''));
    $extraCtx = '';
    if ($manualRat > 0 || $manualRev > 0) {
        $extraCtx .= "\nSố liệu Sale vừa đối chiếu trực tiếp từ Google Maps: {$manualRat}★, {$manualRev} reviews.";
    }
    if ($rawReviews !== '') {
        $extraCtx .= "\nReviews thực tế Sale vừa dán từ Google Maps:\n" . $rawReviews;
    }

    $liveWebQuick = simplecrmFetchLiveSalonWebEvidencePhp($salonName, $zip, trim($city . ' ' . $stateCode));
    if ($liveWebQuick['evidence'] !== '') {
        $extraCtx .= "\n\nDỮ LIỆU WEB & DANH BẠ THỰC TẾ VỪA QUÉT TRỰC TUYẾN (CHỈ DÙNG SỐ LIỆU CÓ THẬT TRONG ĐÂY, TUYỆT ĐỐI KHÔNG BỊA CON SỐ):\n" . $liveWebQuick['evidence'];
    }

    $prompt = "Bạn là Chuyên gia Kiểm toán Google Maps & Marketing Tiệm Nail tại Mỹ (Simple Marketing US).\n"
        . "Hãy dùng Google Search tìm thông tin THỰC TẾ MỚI NHẤT về tiệm Nail: \"{$salonName}\"" . ($locStr !== '' ? " tại khu vực {$locStr}" : '') . " (truy vấn gốc: \"{$query}\").\n"
        . "Tìm điểm sao Google/Yelp, số lượng reviews, địa chỉ, số điện thoại tiệm, website, các lời khen (điểm mạnh) và lời phàn nàn (điểm yếu) nổi bật của khách hàng về tiệm này, cùng mặt bằng cạnh tranh trong mã ZIP {$zip}."
        . $extraCtx . "\n\n"
        . "BẮT BUỘC trả về DUY NHẤT 1 khối JSON hợp lệ (không thêm chữ thừa ngoài JSON) theo đúng cấu trúc:\n"
        . "{\n"
        . "  \"foundOnline\": true,\n"
        . "  \"verifiedSalonName\": \"Tên chính xác của tiệm tìm được\",\n"
        . "  \"address\": \"Địa chỉ thực tế (hoặc chuỗi rỗng nếu không rõ)\",\n"
        . "  \"phone\": \"Số điện thoại tiệm (hoặc chuỗi rỗng nếu không rõ)\",\n"
        . "  \"websiteUrl\": \"Link website thực tế (hoặc chuỗi rỗng nếu chưa có)\",\n"
        . "  \"hasWebsite\": false,\n"
        . "  \"rating\": 4.3,\n"
        . "  \"reviewCount\": 85,\n"
        . "  \"competitorAvgReviews\": 220,\n"
        . "  \"priceLevel\": \"$$\",\n"
        . "  \"healthScore\": 62,\n"
        . "  \"missedClientsPerMonth\": 38,\n"
        . "  \"opportunityLevel\": \"Rất Cao 🔥\",\n"
        . "  \"sentiment\": {\"positivePct\": 74, \"neutralPct\": 10, \"negativePct\": 16},\n"
        . "  \"executiveSummaryVi\": \"Tóm tắt sắc bén 2-3 câu bằng Tiếng Việt về tình trạng Google Maps, review và cơ hội chốt tiệm này\",\n"
        . "  \"strengths\": [{\"title\": \"Điểm mạnh cụ thể\", \"evidence\": \"Bằng chứng ngắn từ review/thông tin tìm được\"}],\n"
        . "  \"weaknesses\": [{\"title\": \"Điểm yếu / lỗ hổng mất khách\", \"evidence\": \"Bằng chứng thực tế\", \"fixSuggestion\": \"Giải pháp cụ thể của Simple Marketing US\"}],\n"
        . "  \"recommendedPackage\": {\"name\": \"CHỈ CHỌN 1 trong 6 gói thật của Simple Marketing US: 'Gói Tăng 50 Google Reviews 5★ (149 USD)', 'Gói Tăng 100 Google Reviews 5★ + Local SEO (279 USD)', 'Gói Marketing Tổng Thể 3 Tháng (397 USD)', 'Thiết Kế Website & Local SEO (499 USD)', 'Gói Combo 6 Tháng + Ello POS (749 USD)', hoặc 'Gói VIP 12 Tháng + Ello POS (1,399 USD)'\", \"priceUsd\": 397, \"reason\": \"Lý do ngắn gọn\"},\n"
        . "  \"coldCallHookVi\": \"Câu mở lời gọi Cold Call tự nhiên 15 giây bằng tiếng Việt gọi thẳng tên tiệm & khu vực\",\n"
        . "  \"smsPitchVi\": \"Tin nhắn SMS ngắn 2-3 câu cá nhân hóa gửi RingCentral\"\n"
        . "}";

    $body = [
        'contents' => [['role' => 'user', 'parts' => [['text' => $prompt]]]],
        'tools'    => [['google_search' => new stdClass()]],
        'generationConfig' => [
            'temperature'     => 0.2,
            'maxOutputTokens' => 4096
        ]
    ];

    $rawText = '';
    $usedModel = '';
    $sources = $liveWebQuick['sources'];
    foreach (['gemini-3.1-pro-preview', 'gemini-pro-latest', 'gemini-2.5-pro', 'gemini-3-flash-preview', 'gemini-2.5-flash', 'gemini-3.5-flash-lite'] as $mCand) {
        $ch = curl_init('https://generativelanguage.googleapis.com/v1beta/models/' . $mCand . ':generateContent?key=' . urlencode($useKey));
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS     => json_encode($body),
            CURLOPT_TIMEOUT        => 35
        ]);
        $respRaw = curl_exec($ch);
        $httpC = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($httpC >= 400) continue;
        $dec = json_decode((string)$respRaw, true);
        if (!empty($dec['candidates'][0]['content']['parts'])) {
            foreach ($dec['candidates'][0]['content']['parts'] as $p) {
                if (empty($p['thought'])) $rawText .= ($p['text'] ?? '');
            }
            if (!empty($dec['candidates'][0]['groundingMetadata']['groundingChunks']) && is_array($dec['candidates'][0]['groundingMetadata']['groundingChunks'])) {
                foreach ($dec['candidates'][0]['groundingMetadata']['groundingChunks'] as $gc) {
                    if (!empty($gc['web']['uri'])) {
                        array_unshift($sources, [
                            'title' => (string)($gc['web']['title'] ?? 'Google Search Source'),
                            'url'   => (string)$gc['web']['uri']
                        ]);
                    }
                }
            }
            if (trim($rawText) !== '') { $usedModel = $mCand; break; }
        }
    }

    // Fallback khi Key ở Free Tier bị 429 với google_search -> chạy trên dữ liệu Live Web Evidence thực tế vừa quét
    if (trim($rawText) === '' && $liveWebQuick['evidence'] !== '') {
        $bodyNoTool = [
            'contents' => [['role' => 'user', 'parts' => [['text' => $prompt]]]],
            'generationConfig' => ['temperature' => 0.05, 'maxOutputTokens' => 4096]
        ];
        foreach (['gemini-3.1-pro-preview', 'gemini-pro-latest', 'gemini-2.5-pro', 'gemini-3-flash-preview', 'gemini-2.5-flash', 'gemini-3.5-flash-lite'] as $mCand) {
            $ch = curl_init('https://generativelanguage.googleapis.com/v1beta/models/' . $mCand . ':generateContent?key=' . urlencode($useKey));
            curl_setopt_array($ch, [
                CURLOPT_POST           => true,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
                CURLOPT_POSTFIELDS     => json_encode($bodyNoTool),
                CURLOPT_TIMEOUT        => 35
            ]);
            $respRaw = curl_exec($ch);
            $httpC = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($httpC >= 400) continue;
            $dec = json_decode((string)$respRaw, true);
            if (!empty($dec['candidates'][0]['content']['parts'])) {
                foreach ($dec['candidates'][0]['content']['parts'] as $p) {
                    if (empty($p['thought'])) $rawText .= ($p['text'] ?? '');
                }
                if (trim($rawText) !== '') { $usedModel = $mCand; break; }
            }
        }
    }

    $cleanJson = preg_replace('/^```(?:json)?\s*|\s*```$/m', '', trim($rawText));
    $parsed = json_decode((string)$cleanJson, true);
    if (!is_array($parsed) && preg_match('/\{[\s\S]*\}/', (string)$rawText, $jm)) {
        $parsed = json_decode($jm[0], true);
    }
    if (is_array($parsed)) {
        $parsed['sources'] = array_slice($sources, 0, 5);
    }
    echo json_encode([
        'ok'        => is_array($parsed),
        'eval'      => is_array($parsed) ? $parsed : null,
        'modelUsed' => $usedModel,
        'grounded'  => (!empty($sources) || $liveWebQuick['evidence'] !== '')
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'web_grounding' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $in = json_decode((string)file_get_contents('php://input'), true) ?: [];
    $sName = trim((string)($in['salonName'] ?? ''));
    $zCode = substr(preg_replace('/[^0-9]/', '', (string)($in['zipcode'] ?? '')), 0, 5);
    $cState = trim((string)($in['cityState'] ?? ''));
    if ($sName === '') {
        echo json_encode(['ok' => false, 'error' => 'Missing salonName'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $ev = simplecrmFetchLiveSalonWebEvidencePhp($sName, $zCode, $cState);
    echo json_encode([
        'ok'           => ($ev['evidence'] !== ''),
        'evidenceText' => $ev['evidence'],
        'sources'      => $ev['sources']
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'ai_salon_competitor_audit' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $in = json_decode((string)file_get_contents('php://input'), true) ?: [];
    $cur = ['provider' => 'gemini_ultra', 'apiKey' => ''];
    if (file_exists($aiCfgFile)) {
        $dec = json_decode((string)@file_get_contents($aiCfgFile), true);
        if (is_array($dec)) $cur = array_merge($cur, $dec);
    }
    $useKey = !empty($in['apiKey']) ? trim((string)$in['apiKey']) : (string)$cur['apiKey'];
    $preferTier = trim((string)($in['modelTier'] ?? 'ultra_pro'));
    $isGemKey = ($useKey !== '') && strpos($useKey, 'sk-') !== 0 && strpos($useKey, 'gsk_') !== 0;
    if (!$isGemKey || !function_exists('curl_init')) {
        echo json_encode(['ok' => false, 'noKey' => true], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $salonName = trim((string)($in['salonName'] ?? ''));
    $zipcode   = substr(preg_replace('/[^0-9]/', '', (string)($in['zipcode'] ?? '')), 0, 5);
    $cityState = trim((string)($in['cityState'] ?? ''));

    if ($salonName === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Thiếu tên tiệm Nail cần phân tích.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // Luôn lấy dữ liệu Web & Directory trực tiếp thời gian thực để đối chiếu chéo chống ảo giác 100%
    $liveWeb = simplecrmFetchLiveSalonWebEvidencePhp($salonName, $zipcode, $cityState);
    $evidenceText = $liveWeb['evidence'];
    $liveSources  = $liveWeb['sources'];

    $locHint = trim($cityState . ($zipcode !== '' ? " {$zipcode}" : ''));
    $jsonSchemaPrompt = "BẮT BUỘC trả về DUY NHẤT 1 khối JSON hợp lệ (KHÔNG markdown ```json, KHÔNG chữ thừa ngoài JSON) theo đúng cấu trúc:\n"
        . "{\n"
        . "  \"target_salon\": {\n"
        . "    \"name\": \"Tên chính xác của tiệm mục tiêu\",\n"
        . "    \"zipcode\": \"{$zipcode}\",\n"
        . "    \"city_state\": \"Thành phố, Bang (VD: Bee Cave, TX)\",\n"
        . "    \"address\": \"Địa chỉ chính xác đầy đủ số phòng/suite có trong dữ liệu thực tế\",\n"
        . "    \"phone\": \"Số điện thoại chính xác có trong dữ liệu thực tế (hoặc chuỗi rỗng nếu không thấy)\",\n"
        . "    \"rating\": 4.2,\n"
        . "    \"review_count\": 268,\n"
        . "    \"data_source_note\": \"Ghi rõ nguồn đối chiếu thực tế (VD: 4.2★ • 268 Google Reviews / 556 tổng đánh giá Birdeye / 162 Yelp)\",\n"
        . "    \"has_website\": true,\n"
        . "    \"website_status\": \"Mô tả rõ trạng thái website thực tế\",\n"
        . "    \"website_url\": \"URL website hoặc chuỗi rỗng\",\n"
        . "    \"praise_summary\": \"Tóm tắt 1-2 câu tiếng Việt điểm khách khen thực tế\",\n"
        . "    \"complaint_summary\": \"Tóm tắt 1-2 câu tiếng Việt điểm khách phàn nàn thực tế\"\n"
        . "  },\n"
        . "  \"competitors\": [\n"
        . "    {\n"
        . "      \"name\": \"Tên tiệm đối thủ THẬT có trong khu vực\",\n"
        . "      \"rating\": 4.5,\n"
        . "      \"review_count\": 106,\n"
        . "      \"gap_note\": \"Địa chỉ/nguồn review thực tế & nhận định chênh lệch\"\n"
        . "    }\n"
        . "  ],\n"
        . "  \"strengths\": [\"Điểm mạnh thực tế 1\", \"Điểm mạnh 2\", \"Điểm mạnh 3\"],\n"
        . "  \"weaknesses\": [\"Lỗ hổng mất khách thực tế 1\", \"Lỗ hổng 2\", \"Lỗ hổng 3\"],\n"
        . "  \"recommendations\": {\n"
        . "    \"short_term_visibility\": [\"Đề xuất ngắn hạn 1\", \"Đề xuất 2\"],\n"
        . "    \"operations_retention\": [\"Đề xuất POS/SMS giữ khách 1\", \"Đề xuất 2\"]\n"
        . "  },\n"
        . "  \"cold_call_hook\": [\n"
        . "    \"Câu mở lời 1 sát ĐÚNG số liệu thực tế vừa tìm được\",\n"
        . "    \"Câu mở lời 2 so sánh khéo với tên đối thủ thật cùng khu vực\"\n"
        . "  ]\n"
        . "}";

    $strictRules = "QUY TẮC CHỐNG SAI SỐ LIỆU TUYỆT ĐỐI:\n"
        . "1. CHỈ sử dụng đúng địa chỉ (kèm đúng mã Suite/Unit), số điện thoại, điểm sao, số lượng review và tên các tiệm đối thủ CÓ THẬT trong dữ liệu tra cứu trực tuyến.\n"
        . "2. Khi một tiệm có nhiều nguồn review (VD: Google/ChamberOfCommerce/BestPros 268-273 reviews, Birdeye tổng hợp 556 reviews, Yelp 162 reviews), hãy ưu tiên lấy con số Google Reviews hoặc tổng review chính xác của đúng địa chỉ đó (KHÔNG nhầm sang chi nhánh ở thành phố khác!), đồng thời ghi rõ chi tiết từng nguồn vào trường `data_source_note`.\n"
        . "3. Danh sách competitors BẮT BUỘC lấy từ khối [ĐỐI THỦ TIỆM NAIL CÙNG KHU VỰC ZIPCODE (RESULTS NEAR)] (đúng tên, sao, số review, địa chỉ thật), ưu tiên tiệm có địa chỉ cùng Zipcode; KHÔNG đưa chính tiệm mục tiêu vào danh sách đối thủ.\n"
        . "4. TUYỆT ĐỐI KHÔNG tự bịa hay đoán mò con số từ trí nhớ cũ. Nếu một chỉ số không xuất hiện trong dữ liệu thực tế thì để 0 hoặc chuỗi rỗng.\n\n";

    $fullPrompt = "Bạn là Chuyên gia Phân tích Thị trường & Đối thủ Google Maps ngành Tiệm Nail tại Mỹ (Simple Marketing US).\n"
        . "Phân tích tiệm Nail mục tiêu: \"{$salonName}\"" . ($locHint !== '' ? " tại khu vực {$locHint}" : '') . " và 3–5 đối thủ thật cùng khu vực.\n\n"
        . $strictRules
        . ($evidenceText !== '' ? "DỮ LIỆU WEB & DANH BẠ THỰC TẾ VỪA QUÉT TRỰC TUYẾN:\n" . $evidenceText . "\n\n" : '')
        . $jsonSchemaPrompt;

    // Ưu tiên Gemini Ultra / Pro trước nếu người dùng chọn chế độ Ultra/Pro
    $proFirst = ['gemini-3.1-pro-preview', 'gemini-pro-latest', 'gemini-2.5-pro', 'gemini-3-flash-preview', 'gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
    $flashFirst = ['gemini-3-flash-preview', 'gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-pro-preview', 'gemini-2.5-pro'];
    $modelsOrder = ($preferTier === 'flash_fast') ? $flashFirst : $proFirst;

    $rawText = '';
    $usedModel = '';
    $sources = $liveSources;
    $usedNativeGoogleSearch = false;

    // Nhịp 1: Thử bật thêm Google Search Grounding gốc của Gemini (hoạt động ngay khi Key bật Billing Tier 1 / Ultra Pro)
    foreach (array_slice($modelsOrder, 0, 4) as $mCand) {
        $bodySearch = [
            'contents' => [['role' => 'user', 'parts' => [['text' => $fullPrompt]]]],
            'tools'    => [['google_search' => new stdClass()]],
            'generationConfig' => ['temperature' => 0.05, 'maxOutputTokens' => 4096]
        ];
        $ch = curl_init('https://generativelanguage.googleapis.com/v1beta/models/' . $mCand . ':generateContent?key=' . urlencode($useKey));
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS     => json_encode($bodySearch),
            CURLOPT_TIMEOUT        => 35
        ]);
        $respRaw = curl_exec($ch);
        $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($httpCode >= 400) continue;
        $dec = json_decode((string)$respRaw, true);
        if (!empty($dec['candidates'][0]['content']['parts'])) {
            foreach ($dec['candidates'][0]['content']['parts'] as $p) {
                if (empty($p['thought'])) $rawText .= ($p['text'] ?? '');
            }
            if (!empty($dec['candidates'][0]['groundingMetadata']['groundingChunks']) && is_array($dec['candidates'][0]['groundingMetadata']['groundingChunks'])) {
                foreach ($dec['candidates'][0]['groundingMetadata']['groundingChunks'] as $gc) {
                    if (!empty($gc['web']['uri'])) {
                        array_unshift($sources, [
                            'title' => (string)($gc['web']['title'] ?? 'Google Search'),
                            'url'   => (string)$gc['web']['uri']
                        ]);
                        $usedNativeGoogleSearch = true;
                    }
                }
            }
            if (trim($rawText) !== '') { $usedModel = $mCand; break; }
        }
    }

    // Nhịp 2: Nếu Key ở Free Tier bị Google chặn native google_search (HTTP 429), phân tích trực tiếp trên dữ liệu Live Web Evidence thực tế vừa quét!
    if (trim($rawText) === '' && $evidenceText !== '') {
        $bodyGrounded = [
            'contents' => [['role' => 'user', 'parts' => [['text' => $fullPrompt]]]],
            'generationConfig' => ['temperature' => 0.05, 'maxOutputTokens' => 4096]
        ];
        foreach ($modelsOrder as $mCand) {
            $ch = curl_init('https://generativelanguage.googleapis.com/v1beta/models/' . $mCand . ':generateContent?key=' . urlencode($useKey));
            curl_setopt_array($ch, [
                CURLOPT_POST           => true,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
                CURLOPT_POSTFIELDS     => json_encode($bodyGrounded),
                CURLOPT_TIMEOUT        => 35
            ]);
            $respRaw = curl_exec($ch);
            $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($httpCode >= 400) continue;
            $dec = json_decode((string)$respRaw, true);
            if (!empty($dec['candidates'][0]['content']['parts'])) {
                foreach ($dec['candidates'][0]['content']['parts'] as $p) {
                    if (empty($p['thought'])) $rawText .= ($p['text'] ?? '');
                }
                if (trim($rawText) !== '') { $usedModel = $mCand; break; }
            }
        }
    }

    $cleanJson = preg_replace('/^```(?:json)?\s*|\s*```$/m', '', trim($rawText));
    $parsed = json_decode((string)$cleanJson, true);
    if (!is_array($parsed) && preg_match('/\{[\s\S]*\}/', (string)$rawText, $jm)) {
        $parsed = json_decode($jm[0], true);
    }
    $isGrounded = ($usedNativeGoogleSearch || $evidenceText !== '');
    if (is_array($parsed)) {
        $parsed['grounding_sources'] = array_slice($sources, 0, 6);
        $parsed['is_grounded'] = $isGrounded;
    }
    echo json_encode([
        'ok'         => is_array($parsed),
        'audit'      => is_array($parsed) ? $parsed : null,
        'modelUsed'  => $usedModel,
        'grounded'   => $isGrounded,
        'groundMode' => $usedNativeGoogleSearch ? 'google_search_native' : ($evidenceText !== '' ? 'live_web_verified' : 'none'),
        'evidenceText' => $usedNativeGoogleSearch ? '' : $evidenceText
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'salon_audits') {
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $in = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $in['createdBy'] = $currentActor;
        $saved = simplecrmSaveSalonAudit($dataDir, $in);
        simplecrmAppendAudit($dataDir, $currentActor, $currentRole, 'create_salon_audit', $saved['token'], 'Tạo Link Mini-Audit & AI SWOT cho ' . (string)($saved['salonName'] ?? 'Tiệm Nail'));
        echo json_encode([
            'ok'       => true,
            'audit'    => $saved,
            'auditUrl' => $publicUrl . 'audit.php?k=' . rawurlencode($saved['token']) . '&lang=vi'
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $tok = isset($_GET['token']) ? trim((string)$_GET['token']) : '';
    echo json_encode([
        'ok'    => true,
        'audit' => $tok !== '' ? simplecrmFindSalonAuditByToken($dataDir, $tok) : null
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'salon_proposals') {
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $in = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $in['salesRep'] = !empty($in['salesRep']) ? (string)$in['salesRep'] : $currentActor;
        $saved = simplecrmSaveProposal($dataDir, $in);
        simplecrmAppendAudit($dataDir, $currentActor, $currentRole, 'create_proposal', $saved['token'], 'Tạo Link Báo giá ký tay cho ' . (string)($saved['salonName'] ?? 'Tiệm Nail') . ' ($' . number_format((float)($saved['dealValue'] ?? 0)) . ')');
        echo json_encode([
            'ok'          => true,
            'proposal'    => $saved,
            'proposalUrl' => $publicUrl . 'proposal.php?k=' . rawurlencode($saved['token']) . '&lang=vi'
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $tok = isset($_GET['token']) ? trim((string)$_GET['token']) : '';
    echo json_encode([
        'ok'       => true,
        'proposal' => $tok !== '' ? simplecrmFindProposalByToken($dataDir, $tok) : null
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'executive_summary') {
    if (!$isAdminUser) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'Chỉ tài khoản Admin mới có quyền xem Bảng Dự Báo Dòng Tiền Tổng Hợp.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $fDb = readFulfillDb($fulfillDbFile);
    $nowTs = time();
    $in30d = $nowTs + 30 * 86400;
    $opsActiveCount = 0;
    $opsExpiring30dCount = 0;
    $opsExpiring30dValue = 0.0;
    $opsTotalLtv = 0.0;
    foreach (($fDb['clients'] ?? []) as $c) {
        if (!is_array($c) || isForbiddenDemoRecordPhp($c)) continue;
        $opsTotalLtv += (float)($c['lifetimeValue'] ?? ($c['dealValue'] ?? 0));
        if (($c['stage'] ?? '') === 'active') {
            $opsActiveCount++;
            if (!empty($c['expiresAt'])) {
                $eTs = strtotime((string)$c['expiresAt']);
                if ($eTs && $eTs <= $in30d) {
                    $opsExpiring30dCount++;
                    $opsExpiring30dValue += (float)($c['dealValue'] ?? 0);
                }
            }
        }
    }
    echo json_encode([
        'ok'                  => true,
        'opsActiveCount'      => $opsActiveCount,
        'opsExpiring30dCount' => $opsExpiring30dCount,
        'opsExpiring30dValue' => $opsExpiring30dValue,
        'opsTotalLtv'         => $opsTotalLtv
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

// ==================== 2. ĐỌC / GHI NGUYÊN TỬ VỚI FLOCK(LOCK_EX) ====================
function normalizePhone10Php($raw) {
    $d = preg_replace('/\D+/', '', (string)$raw);
    if (strlen($d) === 11 && substr($d, 0, 1) === '1') {
        return substr($d, 1);
    }
    if (strlen($d) > 10) {
        return substr($d, -10);
    }
    return $d;
}

// Chặn & lọc sạch triệt để 100% mọi bản ghi Data Mẫu / Demo ở tầng Máy chủ Hostinger
function isForbiddenDemoRecordPhp($rec, $fallbackKey = '') {
    if (!is_array($rec)) return false;
    if (!empty($rec['isDemo']) || !empty($rec['isSampleData'])) return true;
    $id  = (string)($rec['id'] ?? $fallbackKey);
    $ext = (string)($rec['external_lead_id'] ?? '');
    $sal = (string)($rec['salonName'] ?? '');
    $ph  = normalizePhone10Php($rec['normalizedPhone'] ?? ($rec['mobilePhone'] ?? ($rec['phone'] ?? '')));

    foreach (['DEMO_', 'sample_salon_', 'client_seed_', 'CC-WON-', 'CC-WEBHOOK-', 'CC-LIVE-'] as $pfx) {
        if ($id !== '' && strpos($id, $pfx) === 0) return true;
        if ($ext !== '' && strpos($ext, $pfx) === 0) return true;
    }
    if (in_array($ext, ['WON-2401', 'WON-2395', 'WON-2388', 'WON-2340', 'WON-2290', 'WON-2104', 'WON-1980', 'WON-2175'], true)) {
        return true;
    }
    if (in_array($ph, ['7145582391', '4047318842', '7138926410', '4076259183', '4807193360', '7034489021', '4256107845', '8564925518'], true)) {
        return true;
    }
    if ($ph !== '' && preg_match('/^\d{3}55501\d{2}$/', $ph)) {
        return true;
    }
    if ($sal !== '' && (stripos($sal, '[MẪU]') !== false || stripos($sal, 'Sync Test') !== false)) {
        return true;
    }
    return false;
}

function defaultSalesDb() {
    return [
        'revision'   => 1,
        'updatedAt'  => gmdate('c'),
        'leads'      => [],
        'deletedIds' => [],
        'salesTeam'  => ['Leon', 'Sully']
    ];
}

function defaultFulfillDb() {
    return [
        'revision'   => 1,
        'updatedAt'  => gmdate('c'),
        'clients'    => [],
        'deletedIds' => []
    ];
}

function readSharedDb($file) {
    $def = defaultSalesDb();
    if (!file_exists($file)) return $def;
    $fp = @fopen($file, 'r');
    if (!$fp) return $def;
    flock($fp, LOCK_SH);
    $raw = stream_get_contents($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
    $dec = json_decode((string)$raw, true);
    if (!is_array($dec)) return $def;
    $dec['revision']   = isset($dec['revision']) ? (int)$dec['revision'] : 1;
    $rawLeads          = (isset($dec['leads']) && is_array($dec['leads'])) ? $dec['leads'] : [];
    $dec['deletedIds'] = (isset($dec['deletedIds']) && is_array($dec['deletedIds'])) ? $dec['deletedIds'] : [];
    $cleanLeads = [];
    foreach ($rawLeads as $k => $v) {
        if (isForbiddenDemoRecordPhp($v, (string)$k)) {
            $dec['deletedIds'][(string)$k] = gmdate('c');
            continue;
        }
        $cleanLeads[$k] = $v;
    }
    $dec['leads']     = $cleanLeads;
    $dec['salesTeam'] = (isset($dec['salesTeam']) && is_array($dec['salesTeam']) && count($dec['salesTeam']) > 0) ? $dec['salesTeam'] : ['Leon', 'Sully'];
    return $dec;
}

function readFulfillDb($file) {
    $def = defaultFulfillDb();
    if (!file_exists($file)) return $def;
    $fp = @fopen($file, 'r');
    if (!$fp) return $def;
    flock($fp, LOCK_SH);
    $raw = stream_get_contents($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
    $dec = json_decode((string)$raw, true);
    if (!is_array($dec)) return $def;
    $dec['revision']   = isset($dec['revision']) ? (int)$dec['revision'] : 1;
    $rawClients        = (isset($dec['clients']) && is_array($dec['clients'])) ? $dec['clients'] : [];
    $dec['deletedIds'] = (isset($dec['deletedIds']) && is_array($dec['deletedIds'])) ? $dec['deletedIds'] : [];
    $cleanClients = [];
    foreach ($rawClients as $k => $v) {
        if (isForbiddenDemoRecordPhp($v, (string)$k)) {
            $dec['deletedIds'][(string)$k] = gmdate('c');
            continue;
        }
        $cleanClients[$k] = $v;
    }
    $dec['clients'] = $cleanClients;
    return $dec;
}

function mutateJsonLocked($file, $defaultState, $callback) {
    $fp = @fopen($file, 'c+');
    if (!$fp) return $defaultState;
    flock($fp, LOCK_EX);
    rewind($fp);
    $raw = stream_get_contents($fp);
    $state = json_decode((string)$raw, true);
    if (!is_array($state)) {
        $state = $defaultState;
    } else {
        foreach ($defaultState as $k => $v) {
            if (!isset($state[$k]) || (is_array($v) && !is_array($state[$k]))) {
                $state[$k] = $v;
            }
        }
    }
    $shouldWrite = $callback($state);
    if ($shouldWrite) {
        $encoded = json_encode([
            'revision'   => (int)($state['revision'] ?? 1),
            'updatedAt'  => $state['updatedAt'] ?? gmdate('c'),
            'salesTeam'  => $state['salesTeam'] ?? null,
            'leads'      => isset($state['leads']) ? (empty($state['leads']) ? new stdClass() : $state['leads']) : null,
            'clients'    => isset($state['clients']) ? (empty($state['clients']) ? new stdClass() : $state['clients']) : null,
            'deletedIds' => empty($state['deletedIds']) ? new stdClass() : $state['deletedIds']
        ], JSON_UNESCAPED_UNICODE);
        // Lọc bỏ các khóa null không thuộc loại DB tương ứng
        $cleanArr = json_decode($encoded, true);
        if (!array_key_exists('leads', $defaultState)) {
            unset($cleanArr['leads'], $cleanArr['salesTeam']);
        }
        if (!array_key_exists('clients', $defaultState)) {
            unset($cleanArr['clients']);
        }
        if (isset($cleanArr['leads']) && empty($cleanArr['leads'])) $cleanArr['leads'] = new stdClass();
        if (isset($cleanArr['clients']) && empty($cleanArr['clients'])) $cleanArr['clients'] = new stdClass();
        if (empty($cleanArr['deletedIds'])) $cleanArr['deletedIds'] = new stdClass();

        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($cleanArr, JSON_UNESCAPED_UNICODE));
        fflush($fp);
    }
    flock($fp, LOCK_UN);
    fclose($fp);
    return $state;
}

// ==================== 3. AUTO-UPDATE OTA TỪ GITHUB -> HOSTINGER ====================
function httpGetUrlPhp($url, $timeoutSec = 6, $isGithubApi = false) {
    $headers = [
        'User-Agent: SimpleCRM-Hostinger-Updater/2.0',
        'Cache-Control: no-cache'
    ];
    if ($isGithubApi) {
        $headers[] = 'Accept: application/vnd.github.v3+json';
    }
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_HTTPHEADER     => $headers,
            CURLOPT_CONNECTTIMEOUT => min(4, $timeoutSec),
            CURLOPT_TIMEOUT        => $timeoutSec,
            CURLOPT_SSL_VERIFYPEER => true
        ]);
        $body = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($code >= 200 && $code < 300 && is_string($body) && $body !== '') {
            return $body;
        }
    }
    $ctx = stream_context_create([
        'http' => [
            'method'  => 'GET',
            'header'  => implode("\r\n", $headers) . "\r\n",
            'timeout' => $timeoutSec
        ]
    ]);
    $raw = @file_get_contents($url, false, $ctx);
    return (is_string($raw) && $raw !== '') ? $raw : null;
}

function fetchRemoteOtaManifest($ghApiUrl, $rawUrl, $timeoutSec = 5) {
    $apiRaw = httpGetUrlPhp($ghApiUrl . '?t=' . time(), $timeoutSec, true);
    if ($apiRaw) {
        $meta = json_decode($apiRaw, true);
        if (is_array($meta) && !empty($meta['content'])) {
            $decodedStr = base64_decode(preg_replace('/\s+/', '', (string)$meta['content']));
            $manifest = json_decode((string)$decodedStr, true);
            if (is_array($manifest) && !empty($manifest['buildId']) && !empty($manifest['files'])) {
                return $manifest;
            }
        }
    }
    $directRaw = httpGetUrlPhp($rawUrl . '?t=' . time(), $timeoutSec, false);
    if ($directRaw) {
        $manifest = json_decode($directRaw, true);
        if (is_array($manifest) && !empty($manifest['buildId']) && !empty($manifest['files'])) {
            return $manifest;
        }
    }
    return null;
}

function runOtaSyncIfAvailable($rootCrmDir, $otaVersionFile, $otaStateFile, $ghApiUrl, $rawUrl, $forceNow = false) {
    @ignore_user_abort(true);
    @set_time_limit(90);
    $now = time();
    $curBuild = getCurrentBuildId($otaVersionFile);

    if (!$forceNow && file_exists($otaStateFile)) {
        $st = json_decode((string)@file_get_contents($otaStateFile), true);
        if (is_array($st) && isset($st['checkedEpoch']) && ($now - (int)$st['checkedEpoch']) < 45) {
            return ['ok' => true, 'throttled' => true, 'updated' => false, 'buildId' => $curBuild];
        }
    }

    @file_put_contents($otaStateFile, json_encode(['checkedEpoch' => $now, 'checkedAt' => gmdate('c')]));

    $manifest = fetchRemoteOtaManifest($ghApiUrl, $rawUrl, $forceNow ? 10 : 4);
    if (!$manifest) {
        return ['ok' => false, 'updated' => false, 'buildId' => $curBuild, 'error' => 'Không kết nối được kho cập nhật GitHub.'];
    }

    $remoteBuild = (string)$manifest['buildId'];
    if (!$forceNow && $remoteBuild === $curBuild) {
        return ['ok' => true, 'updated' => false, 'buildId' => $curBuild];
    }

    $filesMap = is_array($manifest['files']) ? $manifest['files'] : [];
    $rawBase  = isset($manifest['repoRawBase'])
        ? rtrim((string)$manifest['repoRawBase'], '/')
        : 'https://raw.githubusercontent.com/davidtranvgc-glitch/nail-fulfillment-crm/main/hostinger-crm';
    $apiBase  = 'https://api.github.com/repos/davidtranvgc-glitch/nail-fulfillment-crm/contents/hostinger-crm';

    $updatedFiles = [];
    foreach ($filesMap as $relPath => $expectedSha) {
        $cleanRel = ltrim(str_replace('\\', '/', (string)$relPath), '/');
        if ($cleanRel === '' || strpos($cleanRel, '..') !== false) continue;
        // TUYỆT ĐỐI KHÔNG BAO GIỜ ĐỤNG VÀO THƯ MỤC DỮ LIỆU KHÁCH HÀNG /crm/data/
        if (strpos($cleanRel, 'data/') === 0 || $cleanRel === 'data') continue;

        $expectedSha = strtolower(trim((string)$expectedSha));
        if (strlen($expectedSha) !== 64) continue;

        $localDest = $rootCrmDir . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $cleanRel);
        if (file_exists($localDest)) {
            $curSha = strtolower((string)@hash_file('sha256', $localDest));
            if ($curSha === $expectedSha) continue;
        }

        // Tải file mới và kiểm tra khớp SHA-256 tuyệt đối trước khi ghi
        $downloaded = null;
        $candidateRaw = httpGetUrlPhp($rawBase . '/' . $cleanRel . '?v=' . urlencode($remoteBuild) . '&t=' . $now, 12, false);
        if ($candidateRaw !== null && strtolower(hash('sha256', $candidateRaw)) === $expectedSha) {
            $downloaded = $candidateRaw;
        } else {
            // Fallback qua GitHub Contents API (Zero CDN cache) nếu Raw CDN chưa kịp làm mới
            $ghItemRaw = httpGetUrlPhp($apiBase . '/' . $cleanRel . '?t=' . $now, 12, true);
            if ($ghItemRaw) {
                $ghItem = json_decode($ghItemRaw, true);
                if (is_array($ghItem) && !empty($ghItem['content'])) {
                    $bin = base64_decode(preg_replace('/\s+/', '', (string)$ghItem['content']));
                    if (is_string($bin) && strtolower(hash('sha256', $bin)) === $expectedSha) {
                        $downloaded = $bin;
                    }
                }
            }
        }

        if ($downloaded === null) {
            // Nếu 1 file chưa khớp SHA-256 trên CDN thì dừng an toàn, sẽ tự hoàn tất ở nhịp sau
            return [
                'ok'           => true,
                'updated'      => count($updatedFiles) > 0,
                'partial'      => true,
                'buildId'      => $curBuild,
                'updatedCount' => count($updatedFiles),
                'updatedFiles' => $updatedFiles
            ];
        }

        $parentDir = dirname($localDest);
        if (!is_dir($parentDir)) {
            @mkdir($parentDir, 0755, true);
        }
        $tmpFile = $localDest . '.ota_tmp_' . mt_rand(1000, 9999);
        if (@file_put_contents($tmpFile, $downloaded) !== false) {
            @rename($tmpFile, $localDest);
            $updatedFiles[] = $cleanRel;
        }
    }

    @file_put_contents($otaVersionFile, json_encode([
        'buildId'   => $remoteBuild,
        'updatedAt' => gmdate('c'),
        'notes'     => $manifest['notes'] ?? ''
    ], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));

    return [
        'ok'           => true,
        'updated'      => ($remoteBuild !== $curBuild || count($updatedFiles) > 0),
        'buildId'      => $remoteBuild,
        'updatedCount' => count($updatedFiles),
        'updatedFiles' => $updatedFiles
    ];
}

// ==================== 4. SAO LƯU TỰ ĐỘNG 30 NGÀY NÉN .JSON.GZ (CẢ SALE & VẬN HÀNH) ====================
function saveDailyBackupPhp($dailyDir, $salesDb, $fulfillDb = null) {
    simplecrmSaveDailySnapshot($dailyDir, $salesDb, $fulfillDb);
}

function listDailyBackupsPhp($dailyDir) {
    return simplecrmListDailyBackups($dailyDir);
}

// ==================== 5. ĐỒNG BỘ NGƯỢC TỪ VẬN HÀNH (/crm/ops) VỀ SALE (/crm/sale) ====================
function buildReverseSnapshotFromClientPhp($c) {
    $stage = (string)($c['stage'] ?? 'onboarding');
    $stageLabels = [
        'onboarding' => '1. Chờ kích hoạt',
        'setup'      => '2. Đang cài đặt',
        'active'     => '3. Đang vận hành',
        'paused'     => 'Tạm dừng / Ngừng DV'
    ];
    $tasks = (isset($c['tasks']) && is_array($c['tasks'])) ? $c['tasks'] : [];
    $totalTasks = count($tasks);
    $completedTasks = 0;
    foreach ($tasks as $t) {
        if (!empty($t['done'])) $completedTasks++;
    }
    $progressPct = $totalTasks > 0 ? (int)round(($completedTasks / $totalTasks) * 100) : 0;

    $nowMs = round(microtime(true) * 1000);
    $lastUpdTs = !empty($c['lastUpdatedAt']) ? strtotime((string)$c['lastUpdatedAt']) : false;
    $daysSinceUpdate = $lastUpdTs ? max(0, (int)floor((time() - $lastUpdTs) / 86400)) : 0;
    $isStagnantOrange = ($stage === 'onboarding' || $stage === 'setup') && ($daysSinceUpdate > 3);

    $daysUntilExpiry = null;
    if (!empty($c['expiresAt'])) {
        $expTs = strtotime((string)$c['expiresAt']);
        if ($expTs !== false) {
            $daysUntilExpiry = (int)ceil(($expTs - time()) / 86400);
        }
    }
    $isExpiringRed = ($stage === 'active') && ($daysUntilExpiry !== null) && ($daysUntilExpiry <= 14);

    $vault = (isset($c['vault']) && is_array($c['vault'])) ? $c['vault'] : [];
    $metrics = (isset($c['metrics']) && is_array($c['metrics'])) ? $c['metrics'] : [];
    $hasHw = !empty($c['hasHardware']);

    return [
        'fulfillmentId'    => (string)($c['id'] ?? ''),
        'external_lead_id' => (string)($c['external_lead_id'] ?? ''),
        'normalizedPhone'  => normalizePhone10Php($c['normalizedPhone'] ?? ($c['phone'] ?? '')),
        'salonName'        => (string)($c['salonName'] ?? ''),
        'ownerName'        => (string)($c['ownerName'] ?? ''),
        'email'            => (string)($c['email'] ?? ''),
        'dealPackage'      => (string)($c['packageName'] ?? ''),
        'dealValue'        => (float)($c['dealValue'] ?? 0),
        'billingCycle'     => (string)($c['billingCycle'] ?? ''),
        'paymentStatus'    => (string)($c['paymentStatus'] ?? 'Chờ thanh toán'),
        'trackType'        => (string)($c['trackType'] ?? 'full_track'),
        'stage'            => $stage,
        'stageLabel'       => $stageLabels[$stage] ?? $stage,
        'completedTasks'   => $completedTasks,
        'totalTasks'       => $totalTasks,
        'progressPct'      => $progressPct,
        'currentRating'    => (float)($metrics['currentRating'] ?? 0),
        'currentReviews'   => (int)($metrics['currentReviews'] ?? 0),
        'shippingStatus'   => $hasHw ? (string)($vault['shippingStatus'] ?? 'Đang chuẩn bị') : '',
        'trackingNumber'   => (string)($vault['trackingNumber'] ?? ''),
        'daysUntilExpiry'  => $daysUntilExpiry,
        'isStagnantOrange' => $isStagnantOrange,
        'isExpiringRed'    => $isExpiringRed,
        'updatedAt'        => (string)($c['lastUpdatedAt'] ?? gmdate('c'))
    ];
}

function applyReverseSnapshotsToSalesDb($dbFile, $snapshots) {
    if (empty($snapshots)) return;
    mutateJsonLocked($dbFile, defaultSalesDb(), function (&$salesDb) use ($snapshots) {
        $changed = false;
        $nowIso = gmdate('c');
        foreach ($snapshots as $snap) {
            if (!is_array($snap)) continue;
            $extId = trim((string)($snap['external_lead_id'] ?? ''));
            $normP = normalizePhone10Php($snap['normalizedPhone'] ?? '');
            $targetKey = null;

            if ($extId !== '' && isset($salesDb['leads'][$extId])) {
                $targetKey = $extId;
            } elseif ($normP !== '' && strlen($normP) === 10) {
                foreach ($salesDb['leads'] as $lid => $leadItem) {
                    if (is_array($leadItem) && normalizePhone10Php($leadItem['phone'] ?? '') === $normP) {
                        $targetKey = $lid;
                        break;
                    }
                }
            }

            if ($targetKey !== null && isset($salesDb['leads'][$targetKey])) {
                $lead = $salesDb['leads'][$targetKey];
                $lead['fulfillment'] = $snap;
                if (!empty($snap['salonName'])) $lead['salonName'] = $snap['salonName'];
                if (!empty($snap['ownerName'])) $lead['ownerName'] = $snap['ownerName'];
                if (!empty($snap['email'])) $lead['email'] = $snap['email'];
                if (!empty($snap['dealPackage'])) $lead['dealPackage'] = $snap['dealPackage'];
                if (!empty($snap['dealValue']) && (float)$snap['dealValue'] > 0) {
                    $lead['dealValue'] = (float)$snap['dealValue'];
                }
                if (!empty($snap['paymentStatus'])) {
                    $lead['paymentStatus'] = $snap['paymentStatus'];
                }
                $lead['updatedAt'] = $nowIso;
                $salesDb['leads'][$targetKey] = $lead;
                $changed = true;
            }
        }
        if ($changed) {
            $salesDb['revision'] = (int)($salesDb['revision'] ?? 1) + 1;
            $salesDb['updatedAt'] = $nowIso;
        }
        return $changed;
    });
}

// ==================== 6. SMTP & IMAP HOSTINGER ====================
function readSmtpConfig($file) {
    $cfg = [
        'host'      => 'smtp.hostinger.com',
        'port'      => 465,
        'user'      => 'info@simplemarketingus.com',
        'pass'      => '',
        'fromName'  => 'Simple Marketing US',
        'fromEmail' => 'info@simplemarketingus.com'
    ];
    if (file_exists($file)) {
        $dec = json_decode((string)@file_get_contents($file), true);
        if (is_array($dec)) {
            foreach (['host', 'port', 'user', 'pass', 'fromName', 'fromEmail'] as $k) {
                if (!empty($dec[$k])) $cfg[$k] = $dec[$k];
            }
        }
    }
    return $cfg;
}

function smtpReadResp($fp) {
    $text = '';
    $code = 0;
    while (!feof($fp)) {
        $line = fgets($fp, 1024);
        if ($line === false) break;
        $text .= trim($line) . ' ';
        if (preg_match('/^(\d{3})\s/', $line, $m)) {
            $code = (int)$m[1];
            break;
        }
    }
    return ['code' => $code, 'text' => trim($text)];
}

function sendHostingerSmtpPhp($payload, $smtpFile) {
    $cfg = readSmtpConfig($smtpFile);
    if (!empty($payload['smtpPass'])) $cfg['pass'] = (string)$payload['smtpPass'];
    if (!empty($payload['smtpUser'])) {
        $cfg['user'] = trim((string)$payload['smtpUser']);
        $cfg['fromEmail'] = $cfg['user'];
    }
    if (empty($cfg['pass'])) {
        return ['ok' => false, 'error' => 'Chưa cấu hình mật khẩu SMTP Hostinger trên Hosting.'];
    }

    $toRaw = isset($payload['to']) ? (string)$payload['to'] : '';
    $ccRaw = isset($payload['cc']) ? (string)$payload['cc'] : '';
    $bccRaw = isset($payload['bcc']) ? (string)$payload['bcc'] : '';
    $subject = isset($payload['subject']) ? (string)$payload['subject'] : 'Invoice from Simple Marketing US';
    $htmlBody = isset($payload['htmlBody']) ? (string)$payload['htmlBody'] : '';
    $textBody = isset($payload['textBody']) ? (string)$payload['textBody'] : '';

    $filterEmails = function ($str) {
        $out = [];
        foreach (preg_split('/[,;]+/', $str) as $part) {
            $e = trim($part);
            if ($e !== '' && filter_var($e, FILTER_VALIDATE_EMAIL)) $out[] = $e;
        }
        return $out;
    };
    $toList = $filterEmails($toRaw);
    $ccList = $filterEmails($ccRaw);
    $bccList = $filterEmails($bccRaw);
    if (empty($toList)) {
        return ['ok' => false, 'error' => 'Địa chỉ Email người nhận không hợp lệ.'];
    }

    $inlineParts = [];
    $idx = 0;
    $htmlProcessed = preg_replace_callback('/src\s*=\s*"data:(image\/[a-zA-Z0-9.+-]+);base64,([^"]+)"/', function ($m) use (&$inlineParts, &$idx) {
        $idx++;
        $mimeType = $m[1];
        $b64 = preg_replace('/\s+/', '', $m[2]);
        $ext = (stripos($mimeType, 'jp') !== false) ? 'jpg' : 'png';
        $cid = 'qr_inline_' . $idx . '_' . substr(md5(uniqid('', true)), 0, 8) . '@simplemarketingus.com';
        $inlineParts[] = ['cid' => $cid, 'mimeType' => $mimeType, 'filename' => "payment-qr-$idx.$ext", 'base64' => $b64];
        return 'src="cid:' . $cid . '"';
    }, $htmlBody);

    if (trim($textBody) === '') {
        $textBody = strip_tags(preg_replace('/<br\s*\/?>|<\/p>|<\/div>/i', "\r\n", $htmlProcessed));
    }

    global $emailTrackFile, $publicUrl;
    $trackId = 'trk_' . time() . '_' . substr(md5(uniqid((string)mt_rand(), true)), 0, 8);
    $trackApiBase = rtrim((string)$publicUrl, '/') . '/api.php';
    $linksMap = [];
    $lIdx = 0;
    $htmlTracked = preg_replace_callback('/(<a\b[^>]*?\bhref\s*=\s*")((?:https?:\/\/)[^"]+)(")/i', function ($m) use (&$linksMap, &$lIdx, $trackApiBase, $trackId) {
        $origUrl = html_entity_decode($m[2], ENT_QUOTES, 'UTF-8');
        if (stripos($origUrl, 'mail_track_') !== false) return $m[0];
        $lIdx++;
        $lid = 'L' . $lIdx;
        $linksMap[$lid] = $origUrl;
        $redir = $trackApiBase . '?action=mail_track_click&tid=' . rawurlencode($trackId) . '&lid=' . rawurlencode($lid);
        return $m[1] . htmlspecialchars($redir, ENT_QUOTES, 'UTF-8') . $m[3];
    }, $htmlProcessed);
    $pixelTag = '<img src="' . htmlspecialchars($trackApiBase . '?action=mail_track_open&tid=' . rawurlencode($trackId), ENT_QUOTES, 'UTF-8') . '" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;opacity:0;" />';
    $htmlForCustomer = $htmlTracked . $pixelTag;

    $uid = md5(uniqid((string)mt_rand(), true));
    $bndMixed = "=_SM_Mixed_$uid";
    $bndRel = "=_SM_Related_$uid";
    $bndAlt = "=_SM_Alt_$uid";

    $encHeader = function ($s, $quoteAscii = false) {
        $clean = trim(preg_replace('/[\r\n]+/', ' ', (string)$s));
        if ($clean === '') return '';
        if (preg_match('/^[\x20-\x7E]+$/', $clean)) {
            if ($quoteAscii) return '"' . addcslashes($clean, '\\"') . '"';
            return $clean;
        }
        if (function_exists('mb_encode_mimeheader')) {
            return mb_encode_mimeheader($clean, 'UTF-8', 'B', "\r\n ");
        }
        return '=?UTF-8?B?' . base64_encode($clean) . '?=';
    };
    $mime = "From: " . $encHeader($cfg['fromName'], true) . " <" . $cfg['fromEmail'] . ">\r\n";
    $mime .= "To: " . implode(', ', $toList) . "\r\n";
    if (!empty($ccList)) $mime .= "Cc: " . implode(', ', $ccList) . "\r\n";
    $mime .= "Reply-To: " . $cfg['fromEmail'] . "\r\n";
    $mime .= "Subject: " . $encHeader($subject, false) . "\r\n";
    $mime .= "Date: " . date('r') . "\r\n";
    $mime .= "Message-ID: <$uid@simplemarketingus.com>\r\n";
    $mime .= "MIME-Version: 1.0\r\n";
    $mime .= "Content-Type: multipart/mixed; boundary=\"$bndMixed\"\r\n\r\n";

    $mime .= "--$bndMixed\r\nContent-Type: multipart/related; boundary=\"$bndRel\"\r\n\r\n";
    $mime .= "--$bndRel\r\nContent-Type: multipart/alternative; boundary=\"$bndAlt\"\r\n\r\n";

    $mime .= "--$bndAlt\r\nContent-Type: text/plain; charset=\"UTF-8\"\r\nContent-Transfer-Encoding: base64\r\n\r\n";
    $mime .= rtrim(chunk_split(base64_encode($textBody), 76, "\r\n")) . "\r\n\r\n";

    $wrappedHtmlCustomer = '<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;color:#111827;">' . $htmlForCustomer . '</body></html>';
    $wrappedHtmlClean    = '<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;color:#111827;">' . $htmlProcessed . '</body></html>';

    $mimePrefix = $mime;
    $mimeSuffix = "\r\n--$bndAlt--\r\n";
    foreach ($inlineParts as $inl) {
        $mimeSuffix .= "--$bndRel\r\nContent-Type: {$inl['mimeType']}; name=\"{$inl['filename']}\"\r\n";
        $mimeSuffix .= "Content-Transfer-Encoding: base64\r\nContent-ID: <{$inl['cid']}>\r\n";
        $mimeSuffix .= "Content-Disposition: inline; filename=\"{$inl['filename']}\"\r\n\r\n";
        $mimeSuffix .= rtrim(chunk_split($inl['base64'], 76, "\r\n")) . "\r\n\r\n";
    }
    $mimeSuffix .= "--$bndRel--\r\n";

    if (!empty($payload['attachments']) && is_array($payload['attachments'])) {
        foreach ($payload['attachments'] as $att) {
            if (empty($att['base64'])) continue;
            $rawB64 = preg_replace('/^data:[^;]+;base64,/', '', (string)$att['base64']);
            $rawB64 = preg_replace('/\s+/', '', $rawB64);
            if ($rawB64 === '') continue;
            $fn = !empty($att['filename']) ? preg_replace('/["\r\n]/', '', (string)$att['filename']) : 'Invoice.pdf';
            $ct = !empty($att['contentType']) ? (string)$att['contentType'] : 'application/pdf';
            $mimeSuffix .= "--$bndMixed\r\nContent-Type: $ct; name=\"$fn\"\r\nContent-Transfer-Encoding: base64\r\n";
            $mimeSuffix .= "Content-Disposition: attachment; filename=\"$fn\"\r\n\r\n";
            $mimeSuffix .= rtrim(chunk_split($rawB64, 76, "\r\n")) . "\r\n\r\n";
        }
    }
    $mimeSuffix .= "--$bndMixed--\r\n";

    $htmlHdr = "--$bndAlt\r\nContent-Type: text/html; charset=\"UTF-8\"\r\nContent-Transfer-Encoding: base64\r\n\r\n";
    $mimeCustomer = $mimePrefix . $htmlHdr . rtrim(chunk_split(base64_encode($wrappedHtmlCustomer), 76, "\r\n")) . "\r\n" . $mimeSuffix;
    $mime         = $mimePrefix . $htmlHdr . rtrim(chunk_split(base64_encode($wrappedHtmlClean), 76, "\r\n")) . "\r\n" . $mimeSuffix;

    $fp = @stream_socket_client('ssl://' . $cfg['host'] . ':' . (int)$cfg['port'], $errno, $errstr, 20);
    if (!$fp) return ['ok' => false, 'error' => "Không thể kết nối SMTP Hostinger: $errstr ($errno)"];
    stream_set_timeout($fp, 25);
    $b = smtpReadResp($fp);
    if ($b['code'] !== 220) { fclose($fp); return ['ok' => false, 'error' => 'SMTP Banner lỗi: ' . $b['text']]; }

    fwrite($fp, "EHLO simplemarketingus.com\r\n");
    smtpReadResp($fp);
    fwrite($fp, "AUTH LOGIN\r\n");
    smtpReadResp($fp);
    fwrite($fp, base64_encode($cfg['user']) . "\r\n");
    smtpReadResp($fp);
    fwrite($fp, base64_encode($cfg['pass']) . "\r\n");
    $auth = smtpReadResp($fp);
    if ($auth['code'] !== 235) { fclose($fp); return ['ok' => false, 'error' => 'Xác thực Hostinger thất bại: ' . $auth['text']]; }

    fwrite($fp, "MAIL FROM:<{$cfg['fromEmail']}>\r\n");
    $mf = smtpReadResp($fp);
    if ($mf['code'] !== 250) { fclose($fp); return ['ok' => false, 'error' => 'MAIL FROM lỗi: ' . $mf['text']]; }

    foreach (array_merge($toList, $ccList, $bccList) as $rcpt) {
        fwrite($fp, "RCPT TO:<$rcpt>\r\n");
        $rc = smtpReadResp($fp);
        if ($rc['code'] !== 250 && $rc['code'] !== 251) {
            fclose($fp);
            return ['ok' => false, 'error' => "Người nhận $rcpt bị từ chối: " . $rc['text']];
        }
    }

    fwrite($fp, "DATA\r\n");
    $dt = smtpReadResp($fp);
    if ($dt['code'] !== 354) { fclose($fp); return ['ok' => false, 'error' => 'SMTP DATA lỗi: ' . $dt['text']]; }

    $dotStuffed = preg_replace('/^\./m', '..', $mimeCustomer);
    fwrite($fp, $dotStuffed . "\r\n.\r\n");
    $q = smtpReadResp($fp);
    fwrite($fp, "QUIT\r\n");
    fclose($fp);

    if ($q['code'] !== 250) return ['ok' => false, 'error' => 'Gửi thư thất bại: ' . $q['text']];

    if (!empty($emailTrackFile)) {
        $tState = readEmailTrackStatePhp($emailTrackFile);
        $tState['revision'] = (int)($tState['revision'] ?? 1) + 1;
        $tState['messages'][$trackId] = [
            'trackId'        => $trackId,
            'leadId'         => (string)($payload['leadId'] ?? ''),
            'salonName'      => (string)($payload['salonName'] ?? ''),
            'to'             => implode(', ', $toList),
            'subject'        => $subject,
            'by'             => (string)($payload['by'] ?? 'Sale'),
            'sentAt'         => gmdate('c'),
            'openCount'      => 0,
            'firstOpenedAt'  => '',
            'lastOpenedAt'   => '',
            'clickCount'     => 0,
            'firstClickedAt' => '',
            'lastClickedAt'  => '',
            'links'          => $linksMap
        ];
        if (count($tState['messages']) > 400) {
            $tState['messages'] = array_slice($tState['messages'], -400, null, true);
        }
        writeEmailTrackStatePhp($emailTrackFile, $tState);
    }

    $savedToSent = false;
    $imapFp = @stream_socket_client('ssl://imap.hostinger.com:993', $ie, $is, 10);
    if ($imapFp) {
        stream_set_timeout($imapFp, 10);
        @fgets($imapFp, 1024);
        $qU = '"' . addcslashes($cfg['user'], '\\"') . '"';
        $qP = '"' . addcslashes($cfg['pass'], '\\"') . '"';
        fwrite($imapFp, "S1 LOGIN $qU $qP\r\n");
        $logged = false;
        while (!feof($imapFp)) {
            $ln = fgets($imapFp, 1024);
            if ($ln === false || preg_match('/^S1 (NO|BAD)/', $ln)) break;
            if (preg_match('/^S1 OK/', $ln)) { $logged = true; break; }
        }
        if ($logged) {
            $len = strlen($mime);
            fwrite($imapFp, "S2 APPEND \"INBOX.Sent\" (\\Seen) {{$len}}\r\n");
            $cont = fgets($imapFp, 1024);
            if ($cont !== false && strpos($cont, '+') === 0) {
                fwrite($imapFp, $mime . "\r\n");
                while (!feof($imapFp)) {
                    $ln2 = fgets($imapFp, 1024);
                    if ($ln2 === false || preg_match('/^S2 (NO|BAD)/', $ln2)) break;
                    if (preg_match('/^S2 OK/', $ln2)) { $savedToSent = true; break; }
                }
            }
        }
        @fwrite($imapFp, "S3 LOGOUT\r\n");
        @fclose($imapFp);
    }

    return ['ok' => true, 'fromEmail' => $cfg['fromEmail'], 'recipients' => $toList, 'queuedInfo' => $q['text'], 'savedToSent' => $savedToSent, 'trackId' => $trackId, 'trackedLinks' => count($linksMap)];
}

// ==================== 7. ĐỊNH TUYẾN CÁC ACTION API ====================

if ($action === 'ping') {
    $otaRes = runOtaSyncIfAvailable($rootCrmDir, $otaVersionFile, $otaStateFile, $OTA_MANIFEST_GH_API, $OTA_MANIFEST_RAW, false);
    $sDb = readSharedDb($dbFile);
    $fDb = readFulfillDb($fulfillDbFile);
    $curBuild = getCurrentBuildId($otaVersionFile);

    $wonCount = 0;
    foreach ($sDb['leads'] as $ld) {
        if (is_array($ld) && ($ld['status'] ?? '') === 'won' && empty($ld['isDemo'])) $wonCount++;
    }

    echo json_encode([
        'ok'                  => true,
        'app'                 => 'SimpleCRMSuite',
        'mode'                => 'server_php',
        'storageEngine'       => simplecrmHasSqlite() ? 'sqlite_wal' : 'json_locked',
        'deltaSyncSupported'  => true,
        'currentUser'         => [
            'id'      => $currentUser['id'],
            'name'    => $currentUser['name'],
            'role'    => $currentUser['role'],
            'isAdmin' => $isAdminUser
        ],
        'hasFulfillmentSync'  => true,
        'revision'            => (int)$sDb['revision'],
        'fulfillmentRevision' => (int)$fDb['revision'],
        'leadsCount'          => count($sDb['leads']),
        'wonCount'            => $wonCount,
        'fulfillmentCount'    => count($fDb['clients']),
        'buildId'             => $curBuild,
        'otaUpdatedTo'        => (!empty($otaRes['updated']) && !empty($otaRes['buildId'])) ? $otaRes['buildId'] : null,
        'publicUrl'           => $publicUrl
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'ota_status') {
    $curBuild = getCurrentBuildId($otaVersionFile);
    $manifest = fetchRemoteOtaManifest($OTA_MANIFEST_GH_API, $OTA_MANIFEST_RAW, 6);
    $remoteBuild = $manifest ? (string)$manifest['buildId'] : $curBuild;
    echo json_encode([
        'ok'          => true,
        'buildId'     => $curBuild,
        'remoteBuild' => $remoteBuild,
        'hasUpdate'   => ($manifest && $remoteBuild !== $curBuild),
        'notes'       => $manifest['notes'] ?? ''
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'ota_update') {
    $res = runOtaSyncIfAvailable($rootCrmDir, $otaVersionFile, $otaStateFile, $OTA_MANIFEST_GH_API, $OTA_MANIFEST_RAW, true);
    echo json_encode($res, JSON_UNESCAPED_UNICODE);
    exit;
}

// --- ĐỒNG BỘ CRM VẬN HÀNH (/crm/ops <-> /crm/data/fulfillment-online-db.json & shared-online-db.json) ---
if ($action === 'fulfillment_sync') {
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $payload = json_decode((string)file_get_contents('php://input'), true);
        if (!is_array($payload)) $payload = [];
        $pAct = isset($payload['action']) ? (string)$payload['action'] : 'push';
        $nowIso = gmdate('c');
        $reverseSnapshots = [];

        $changedClientIds = [];
        $deletedClientIds = [];
        $didClearAllOps = false;
        $fState = mutateJsonLocked($fulfillDbFile, defaultFulfillDb(), function (&$fDb) use ($payload, $pAct, $nowIso, &$reverseSnapshots, &$changedClientIds, &$deletedClientIds, &$didClearAllOps, $isAdminUser) {
            $changed = false;
            $nextRev = (int)($fDb['revision'] ?? 1) + 1;
            if ($pAct === 'clear_all') {
                if (!$isAdminUser) return false;
                foreach (array_keys($fDb['clients']) as $cid) {
                    $fDb['deletedIds'][(string)$cid] = $nowIso;
                    $deletedClientIds[] = (string)$cid;
                }
                $fDb['clients'] = [];
                $fDb['revision'] = $nextRev;
                $fDb['updatedAt'] = $nowIso;
                $didClearAllOps = true;
                return true;
            }

            if (!empty($payload['deletedIds']) && is_array($payload['deletedIds'])) {
                foreach ($payload['deletedIds'] as $delId) {
                    $idStr = trim((string)$delId);
                    if ($idStr !== '') {
                        $fDb['deletedIds'][$idStr] = $nowIso;
                        unset($fDb['clients'][$idStr]);
                        $deletedClientIds[] = $idStr;
                        $changed = true;
                    }
                }
            }

            // Tự động quét sạch mọi bản ghi mẫu còn sót trên ổ cứng Server
            foreach (array_keys($fDb['clients']) as $ek) {
                if (isForbiddenDemoRecordPhp($fDb['clients'][$ek], (string)$ek)) {
                    $fDb['deletedIds'][(string)$ek] = $nowIso;
                    unset($fDb['clients'][$ek]);
                    $deletedClientIds[] = (string)$ek;
                    $changed = true;
                }
            }

            if (!empty($payload['upserts']) && is_array($payload['upserts'])) {
                foreach ($payload['upserts'] as $client) {
                    if (!is_array($client) || empty($client['id'])) continue;
                    $cid = (string)$client['id'];
                    if (isForbiddenDemoRecordPhp($client, $cid)) {
                        $fDb['deletedIds'][$cid] = $nowIso;
                        unset($fDb['clients'][$cid]);
                        $deletedClientIds[] = $cid;
                        $changed = true;
                        continue;
                    }
                    unset($fDb['deletedIds'][$cid]);
                    if (empty($client['reportToken'])) {
                        $client['reportToken'] = bin2hex(random_bytes(12));
                    }

                    if (isset($fDb['clients'][$cid]) && is_array($fDb['clients'][$cid])) {
                        $existing = $fDb['clients'][$cid];
                        $eTime = (string)($existing['lastUpdatedAt'] ?? '');
                        $nTime = (string)($client['lastUpdatedAt'] ?? '');
                        $newer = ($nTime >= $eTime) ? $client : $existing;
                        $older = ($nTime >= $eTime) ? $existing : $client;

                        // Gộp toàn bộ lịch sử nhật ký (logs) không mất dòng nào
                        $logMap = [];
                        foreach ([$newer['logs'] ?? [], $older['logs'] ?? []] as $lgArr) {
                            if (is_array($lgArr)) {
                                foreach ($lgArr as $lg) {
                                    if (is_array($lg) && !empty($lg['id']) && !isset($logMap[$lg['id']])) {
                                        $logMap[$lg['id']] = $lg;
                                    }
                                }
                            }
                        }
                        $mergedLogs = array_values($logMap);
                        usort($mergedLogs, function ($a, $b) {
                            return strcmp((string)($b['at'] ?? ''), (string)($a['at'] ?? ''));
                        });
                        $mergedClient = array_merge($older, $newer);
                        $mergedClient['logs'] = $mergedLogs;
                        $mergedClient['row_version'] = max((int)($existing['row_version'] ?? 1), (int)($client['row_version'] ?? 1)) + 1;
                        $mergedClient['_serverRev'] = $nextRev;
                        $fDb['clients'][$cid] = $mergedClient;
                        $reverseSnapshots[] = buildReverseSnapshotFromClientPhp($mergedClient);
                    } else {
                        $client['row_version'] = max(1, (int)($client['row_version'] ?? 1));
                        $client['_serverRev'] = $nextRev;
                        $fDb['clients'][$cid] = $client;
                        $reverseSnapshots[] = buildReverseSnapshotFromClientPhp($client);
                    }
                    $changedClientIds[] = $cid;
                    $changed = true;
                }
            }

            if ($changed) {
                $fDb['revision'] = $nextRev;
                $fDb['updatedAt'] = $nowIso;
            }
            return $changed;
        });

        simplecrmMirrorFulfillToSqlite($dataDir, $fState, $changedClientIds, $deletedClientIds, $didClearAllOps);
        if (!empty($deletedClientIds)) {
            simplecrmAppendAudit($dataDir, $currentActor, $currentRole, 'ops_delete_client', implode(',', array_slice($deletedClientIds, 0, 5)), 'Xóa ' . count($deletedClientIds) . ' hồ sơ khách hàng Vận hành');
        }

        // Bắn Outgoing Webhook (Slack/Zapier) nếu phát sinh phiếu Support Khẩn cấp mới
        if (!empty($payload['upserts']) && is_array($payload['upserts'])) {
            foreach ($payload['upserts'] as $upC) {
                if (!is_array($upC) || empty($upC['supportTickets']) || !is_array($upC['supportTickets'])) continue;
                foreach ($upC['supportTickets'] as $tk) {
                    if (is_array($tk) && ($tk['priority'] ?? '') === 'urgent' && ($tk['status'] ?? '') === 'open') {
                        $tkTs = !empty($tk['createdAt']) ? strtotime((string)$tk['createdAt']) : 0;
                        if ($tkTs > 0 && (time() - $tkTs) <= 90) {
                            simplecrmFireOutgoingWebhooks($dataDir, 'urgent_support', [
                                'title'       => '🔴 PHIẾU SUPPORT KHẨN CẤP — ' . (string)($upC['salonName'] ?? 'Tiệm Nail'),
                                'message'     => 'Loại: ' . (string)($tk['category'] ?? '') . ' | Nội dung: ' . (string)($tk['description'] ?? '') . ' | Phụ trách: ' . (string)($tk['assignee'] ?? ''),
                                'salonName'   => (string)($upC['salonName'] ?? ''),
                                'ticketCode'  => (string)($tk['code'] ?? ''),
                                'category'    => (string)($tk['category'] ?? ''),
                                'description' => (string)($tk['description'] ?? '')
                            ]);
                        }
                    }
                }
            }
        }

        // Đồng bộ ngược tiến độ Vận hành / Thanh toán / Upsell sang bảng CRM Sale ngay trên Server!
        if (!empty($reverseSnapshots)) {
            applyReverseSnapshotsToSalesDb($dbFile, $reverseSnapshots);
            $sDbNow = readSharedDb($dbFile);
            simplecrmMirrorSalesToSqlite($dataDir, $sDbNow, array_keys($sDbNow['leads']), [], false);
            saveDailyBackupPhp($dailyBackupDir, $sDbNow, $fState);
        }

        echo json_encode([
            'ok'            => true,
            'revision'      => (int)($fState['revision'] ?? 1),
            'storageEngine' => simplecrmHasSqlite() ? 'sqlite_wal' : 'json_locked'
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // GET fulfillment_sync (hỗ trợ True Delta Sync khi truyền &delta=1)
    $since      = isset($_GET['since']) ? (int)$_GET['since'] : 0;
    $salesSince = isset($_GET['salesSince']) ? (int)$_GET['salesSince'] : 0;
    $wantDelta  = !empty($_GET['delta']) && $since > 0;

    $fDb = readFulfillDb($fulfillDbFile);
    $sDb = readSharedDb($dbFile);

    $fRev = (int)$fDb['revision'];
    $sRev = (int)$sDb['revision'];

    if ($since > 0 && $since >= $fRev && $salesSince >= $sRev) {
        echo json_encode([
            'ok'            => true,
            'upToDate'      => true,
            'isDelta'       => $wantDelta,
            'storageEngine' => simplecrmHasSqlite() ? 'sqlite_wal' : 'json_locked',
            'revision'      => $fRev,
            'salesRevision' => $sRev
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $wonLeads = [];
    foreach ($sDb['leads'] as $lid => $lead) {
        if (!is_array($lead)) continue;
        if (!empty($lead['isDemo'])) continue;
        if (($lead['status'] ?? '') === 'won') {
            if (empty($lead['id'])) $lead['id'] = (string)$lid;
            $wonLeads[] = $lead;
        }
    }

    if ($wantDelta) {
        $fDelta = simplecrmQueryFulfillDelta($dataDir, $fDb, $since);
        echo json_encode([
            'ok'            => true,
            'upToDate'      => false,
            'isDelta'       => true,
            'storageEngine' => $fDelta['engine'],
            'revision'      => $fRev,
            'salesRevision' => $sRev,
            'updatedAt'     => $fDb['updatedAt'] ?? gmdate('c'),
            'clients'       => empty($fDelta['clients']) ? new stdClass() : $fDelta['clients'],
            'deletedIds'    => empty($fDelta['deletedIds']) ? new stdClass() : $fDelta['deletedIds'],
            'wonLeads'      => $wonLeads
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    simplecrmEnsureSqliteHydratedFulfill($dataDir, $fDb);
    echo json_encode([
        'ok'            => true,
        'upToDate'      => false,
        'isDelta'       => false,
        'storageEngine' => simplecrmHasSqlite() ? 'sqlite_wal' : 'json_locked',
        'revision'      => $fRev,
        'salesRevision' => $sRev,
        'updatedAt'     => $fDb['updatedAt'] ?? gmdate('c'),
        'clients'       => empty($fDb['clients']) ? new stdClass() : $fDb['clients'],
        'deletedIds'    => empty($fDb['deletedIds']) ? new stdClass() : $fDb['deletedIds'],
        'wonLeads'      => $wonLeads
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'fulfillment_intake' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $in = json_decode((string)file_get_contents('php://input'), true);
    if (is_array($in)) {
        $extId = trim((string)($in['external_lead_id'] ?? ($in['id'] ?? '')));
        $normP = normalizePhone10Php($in['phone'] ?? '');
        mutateJsonLocked($dbFile, defaultSalesDb(), function (&$sDb) use ($in, $extId, $normP) {
            $nowIso = gmdate('c');
            $targetKey = null;
            if ($extId !== '' && isset($sDb['leads'][$extId])) {
                $targetKey = $extId;
            } elseif ($normP !== '' && strlen($normP) === 10) {
                foreach ($sDb['leads'] as $lid => $l) {
                    if (is_array($l) && normalizePhone10Php($l['phone'] ?? '') === $normP) {
                        $targetKey = $lid;
                        break;
                    }
                }
            }
            if ($targetKey !== null) {
                $lead = $sDb['leads'][$targetKey];
                $lead['status'] = 'won';
                if (!empty($in['paymentStatus'])) $lead['paymentStatus'] = (string)$in['paymentStatus'];
                if (!empty($in['googleMapsUrl'])) $lead['googleMapsUrl'] = (string)$in['googleMapsUrl'];
                if (!empty($in['salesHandoverNotes'])) $lead['handoverNote'] = (string)$in['salesHandoverNotes'];
                if (!empty($in['packageName'])) $lead['dealPackage'] = (string)$in['packageName'];
                if (isset($in['dealValue']) && (float)$in['dealValue'] > 0) $lead['dealValue'] = (float)$in['dealValue'];
                $lead['updatedAt'] = $nowIso;
                $sDb['leads'][$targetKey] = $lead;
                $sDb['revision'] = (int)($sDb['revision'] ?? 1) + 1;
                $sDb['updatedAt'] = $nowIso;
                return true;
            }
            return false;
        });
    }
    echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'fulfillment_reverse' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $snap = json_decode((string)file_get_contents('php://input'), true);
    if (is_array($snap)) {
        applyReverseSnapshotsToSalesDb($dbFile, [$snap]);
    }
    echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'message_templates' || $action === 'sale_sms_templates') {
    $tplFileName = ($action === 'sale_sms_templates') ? 'sale-sms-templates.json' : 'message-templates.json';
    $tplFile = $dataDir . DIRECTORY_SEPARATOR . $tplFileName;
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $in = json_decode((string)file_get_contents('php://input'), true);
        if (is_array($in) && isset($in['templates']) && is_array($in['templates'])) {
            @file_put_contents($tplFile, json_encode([
                'updatedAt'  => gmdate('c'),
                'templates'  => $in['templates'],
                'deletedIds' => (isset($in['deletedIds']) && is_array($in['deletedIds']) && !empty($in['deletedIds'])) ? $in['deletedIds'] : new stdClass()
            ], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
        }
        echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $list = [];
    $delMap = new stdClass();
    if (file_exists($tplFile)) {
        $dec = json_decode((string)@file_get_contents($tplFile), true);
        if (is_array($dec)) {
            if (isset($dec['templates']) && is_array($dec['templates'])) $list = $dec['templates'];
            if (isset($dec['deletedIds']) && is_array($dec['deletedIds']) && !empty($dec['deletedIds'])) $delMap = $dec['deletedIds'];
        }
    }
    echo json_encode(['ok' => true, 'templates' => $list, 'deletedIds' => $delMap], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'media') {
    $defMedia = [
        'folders' => [
            ['id' => 'fld_posters', 'name' => 'Poster Khuyến Mãi', 'icon' => '🎨', 'createdAt' => '2026-01-01T00:00:00.000Z'],
            ['id' => 'fld_products', 'name' => 'Ảnh Sản Phẩm & POS', 'icon' => '💅', 'createdAt' => '2026-01-01T00:01:00.000Z'],
            ['id' => 'fld_reviews', 'name' => 'Review & Feedback', 'icon' => '⭐', 'createdAt' => '2026-01-01T00:02:00.000Z'],
            ['id' => 'fld_designs', 'name' => 'Mẫu Website / Design', 'icon' => '📱', 'createdAt' => '2026-01-01T00:03:00.000Z']
        ],
        'items' => []
    ];
    $mState = $defMedia;
    if (file_exists($mediaFile)) {
        $dec = json_decode((string)@file_get_contents($mediaFile), true);
        if (is_array($dec)) {
            $mState['folders'] = isset($dec['folders']) && is_array($dec['folders']) ? $dec['folders'] : $defMedia['folders'];
            $mState['items'] = isset($dec['items']) && is_array($dec['items']) ? $dec['items'] : [];
        }
    }
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $p = json_decode((string)file_get_contents('php://input'), true);
        if (is_array($p)) {
            $op = isset($p['op']) ? $p['op'] : '';
            if ($op === 'save_folder' && !empty($p['folder']['id'])) {
                $found = false;
                foreach ($mState['folders'] as $k => $f) {
                    if ($f['id'] === $p['folder']['id']) { $mState['folders'][$k] = $p['folder']; $found = true; break; }
                }
                if (!$found) $mState['folders'][] = $p['folder'];
            } elseif ($op === 'delete_folder' && !empty($p['folderId'])) {
                $delId = $p['folderId'];
                $fbId = isset($p['fallbackFolderId']) ? $p['fallbackFolderId'] : '';
                $mState['folders'] = array_values(array_filter($mState['folders'], function ($f) use ($delId) { return $f['id'] !== $delId; }));
                foreach ($mState['items'] as $k => $it) {
                    if (isset($it['folderId']) && $it['folderId'] === $delId) $mState['items'][$k]['folderId'] = $fbId;
                }
            } elseif ($op === 'save_item' && !empty($p['item']['id'])) {
                $found = false;
                foreach ($mState['items'] as $k => $it) {
                    if ($it['id'] === $p['item']['id']) { $mState['items'][$k] = $p['item']; $found = true; break; }
                }
                if (!$found) array_unshift($mState['items'], $p['item']);
            } elseif ($op === 'delete_item' && !empty($p['itemId'])) {
                $delId = $p['itemId'];
                $mState['items'] = array_values(array_filter($mState['items'], function ($it) use ($delId) { return $it['id'] !== $delId; }));
            }
            @file_put_contents($mediaFile, json_encode($mState, JSON_UNESCAPED_UNICODE));
        }
        echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
        exit;
    }
    echo json_encode(['ok' => true, 'folders' => $mState['folders'], 'items' => $mState['items']], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'mail_inbox') {
    $mCfg = readSmtpConfig($smtpFile);
    if (empty($mCfg['pass'])) {
        echo json_encode(['ok' => false, 'error' => 'Chưa cấu hình mật khẩu Email công ty.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $fld = (isset($_GET['folder']) && ($_GET['folder'] === 'Sent' || $_GET['folder'] === 'INBOX.Sent')) ? 'INBOX.Sent' : 'INBOX';
    $forceFresh = !empty($_GET['force']);
    if (!$forceFresh) {
        $cached = simplecrmReadImapCache($dataDir, $fld, 20);
        if ($cached !== null) {
            echo json_encode($cached, JSON_UNESCAPED_UNICODE);
            exit;
        }
    }
    $fp = @stream_socket_client('ssl://imap.hostinger.com:993', $errno, $errstr, 12);
    if (!$fp) {
        echo json_encode(['ok' => false, 'error' => "Lỗi kết nối IMAP: $errstr"], JSON_UNESCAPED_UNICODE);
        exit;
    }
    stream_set_timeout($fp, 12);
    @fgets($fp, 1024);
    $qU = '"' . addcslashes($mCfg['user'], '\\"') . '"';
    $qP = '"' . addcslashes($mCfg['pass'], '\\"') . '"';
    fwrite($fp, "M1 LOGIN $qU $qP\r\n");
    $ok = false;
    while (!feof($fp)) {
        $ln = fgets($fp, 1024);
        if ($ln === false || preg_match('/^M1 (NO|BAD)/', $ln)) break;
        if (preg_match('/^M1 OK/', $ln)) { $ok = true; break; }
    }
    if (!$ok) {
        fclose($fp);
        echo json_encode(['ok' => false, 'error' => 'Không đăng nhập được IMAP Hostinger.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    fwrite($fp, "M2 EXAMINE \"$fld\"\r\n");
    $exists = 0;
    while (!feof($fp)) {
        $ln = fgets($fp, 1024);
        if ($ln === false) break;
        if (preg_match('/^\*\s+(\d+)\s+EXISTS/', $ln, $m)) $exists = (int)$m[1];
        if (preg_match('/^M2 /', $ln)) break;
    }
    $emails = [];
    $unreadCount = 0;
    if ($exists > 0) {
        $start = max(1, $exists - 19);
        fwrite($fp, "M3 FETCH $start:$exists (FLAGS BODY.PEEK[HEADER.FIELDS (FROM TO SUBJECT DATE MESSAGE-ID IN-REPLY-TO)])\r\n");
        $rawMsgs = [];
        $cur = null;
        while (!feof($fp)) {
            $ln = fgets($fp, 2048);
            if ($ln === false || preg_match('/^M3 /', $ln)) {
                if ($cur) $rawMsgs[] = $cur;
                break;
            }
            if (preg_match('/^\*\s+(\d+)\s+FETCH\s+\((.*)$/', trim($ln), $m)) {
                if ($cur) $rawMsgs[] = $cur;
                $cur = ['seq' => (int)$m[1], 'seen' => (strpos($m[2], '\\Seen') !== false), 'hdr' => ''];
                continue;
            }
            if ($cur && trim($ln) !== ')') {
                $cur['hdr'] .= $ln;
            }
        }
        foreach (array_reverse($rawMsgs) as $rm) {
            $unfolded = preg_replace("/\r?\n[ \t]+/", ' ', $rm['hdr']);
            $f = ''; $t = ''; $s = ''; $d = ''; $mid = ''; $irt = '';
            foreach (preg_split("/\r?\n/", $unfolded) as $hl) {
                if (stripos($hl, 'From:') === 0) $f = function_exists('iconv_mime_decode') ? @iconv_mime_decode(trim(substr($hl, 5)), 0, 'UTF-8') : trim(substr($hl, 5));
                elseif (stripos($hl, 'To:') === 0) $t = function_exists('iconv_mime_decode') ? @iconv_mime_decode(trim(substr($hl, 3)), 0, 'UTF-8') : trim(substr($hl, 3));
                elseif (stripos($hl, 'Subject:') === 0) $s = function_exists('iconv_mime_decode') ? @iconv_mime_decode(trim(substr($hl, 8)), 0, 'UTF-8') : trim(substr($hl, 8));
                elseif (stripos($hl, 'Date:') === 0) $d = trim(substr($hl, 5));
                elseif (stripos($hl, 'Message-ID:') === 0) $mid = trim(substr($hl, 11));
                elseif (stripos($hl, 'In-Reply-To:') === 0) $irt = trim(substr($hl, 12));
            }
            if (!$rm['seen']) $unreadCount++;
            $tsEpoch = $d !== '' ? (int)@strtotime($d) : 0;
            $subjClean = $s !== '' ? $s : '(Không tiêu đề)';
            $isReply = ($irt !== '' || preg_match('/^\s*(re|fwd)\s*:/i', $subjClean) === 1);
            $stableKey = $mid !== '' ? ('mid_' . md5($mid)) : ('hdr_' . md5(strtolower($f) . '|' . $subjClean . '|' . $d));
            $emails[] = [
                'seq'            => $rm['seq'],
                'msgKey'         => $stableKey,
                'seen'           => $rm['seen'],
                'from'           => $f,
                'to'             => $t,
                'subject'        => $subjClean,
                'date'           => $d,
                'timestampEpoch' => $tsEpoch,
                'messageId'      => $mid,
                'inReplyTo'      => $irt,
                'isReply'        => $isReply
            ];
        }
    }
    @fwrite($fp, "M4 LOGOUT\r\n");
    @fclose($fp);
    $mailResPayload = ['ok' => true, 'folder' => $fld, 'total' => $exists, 'unreadCount' => $unreadCount, 'emails' => $emails, 'fromCache' => false];
    simplecrmWriteImapCache($dataDir, $fld, $mailResPayload);
    echo json_encode($mailResPayload, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'mail_read_body') {
    $mCfg = readSmtpConfig($smtpFile);
    if (empty($mCfg['pass'])) {
        echo json_encode(['ok' => false, 'error' => 'Chưa cấu hình mật khẩu Email công ty.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $fld = (isset($_GET['folder']) && ($_GET['folder'] === 'Sent' || $_GET['folder'] === 'INBOX.Sent')) ? 'INBOX.Sent' : 'INBOX';
    $seq = isset($_GET['seq']) ? max(1, (int)$_GET['seq']) : 0;
    if ($seq <= 0) {
        echo json_encode(['ok' => false, 'error' => 'Số thứ tự thư không hợp lệ.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $fp = @stream_socket_client('ssl://imap.hostinger.com:993', $errno, $errstr, 12);
    if (!$fp) {
        echo json_encode(['ok' => false, 'error' => "Lỗi kết nối IMAP: $errstr"], JSON_UNESCAPED_UNICODE);
        exit;
    }
    stream_set_timeout($fp, 12);
    @fgets($fp, 1024);
    $qU = '"' . addcslashes($mCfg['user'], '\\"') . '"';
    $qP = '"' . addcslashes($mCfg['pass'], '\\"') . '"';
    fwrite($fp, "R1 LOGIN $qU $qP\r\n");
    $ok = false;
    while (!feof($fp)) {
        $ln = fgets($fp, 1024);
        if ($ln === false || preg_match('/^R1 (NO|BAD)/', $ln)) break;
        if (preg_match('/^R1 OK/', $ln)) { $ok = true; break; }
    }
    $rawBody = '';
    if ($ok) {
        fwrite($fp, "R2 EXAMINE \"$fld\"\r\n");
        while (!feof($fp)) {
            $ln = fgets($fp, 1024);
            if ($ln === false || preg_match('/^R2 /', $ln)) break;
        }
        fwrite($fp, "R3 FETCH $seq (BODY.PEEK[TEXT])\r\n");
        $collecting = false;
        while (!feof($fp)) {
            $ln = fgets($fp, 4096);
            if ($ln === false || preg_match('/^R3 (OK|NO|BAD)/', $ln)) break;
            if (!$collecting && preg_match('/BODY\[TEXT\]\s*\{\d+\}/i', $ln)) {
                $collecting = true;
                continue;
            }
            if ($collecting) {
                $rawBody .= $ln;
            }
        }
    }
    @fwrite($fp, "R4 LOGOUT\r\n");
    @fclose($fp);

    $rawBody = preg_replace('/\)\s*$/', '', $rawBody);
    $cleanText = $rawBody;
    if (preg_match('/Content-Transfer-Encoding:\s*base64\s*\r?\n\r?\n([A-Za-z0-9+\/=\r\n]+)/i', $rawBody, $bm)) {
        $dec = base64_decode(preg_replace('/\s+/', '', $bm[1]));
        if ($dec !== false && $dec !== '') $cleanText = $dec;
    } elseif (stripos($rawBody, 'quoted-printable') !== false || preg_match('/=[0-9A-F]{2}/', $rawBody)) {
        $cleanText = quoted_printable_decode($rawBody);
    }
    $cleanText = preg_replace('/^--[^\r\n]+[\r\n]+(?:Content-[^\r\n]+[\r\n]+)+/m', '', $cleanText);
    $plainView = trim(html_entity_decode(strip_tags(preg_replace('/<br\s*\/?>|<\/p>|<\/div>/i', "\n", $cleanText)), ENT_QUOTES, 'UTF-8'));
    echo json_encode([
        'ok'       => true,
        'seq'      => $seq,
        'folder'   => $fld,
        'bodyText' => mb_substr($plainView !== '' ? $plainView : trim(strip_tags($rawBody)), 0, 12000)
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'mail_tracking_feed') {
    $st = readEmailTrackStatePhp($emailTrackFile);
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $in = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $op = (string)($in['op'] ?? '');
        if ($op === 'simulate_event') {
            $rawEvType = (string)($in['eventType'] ?? 'open');
            $evType = ($rawEvType === 'click') ? 'click' : (($rawEvType === 'reply') ? 'reply' : 'open');
            $tid = !empty($in['tid']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$in['tid']) : ('trk_sim_' . time());
            $nowIso = gmdate('c');
            if (!isset($st['messages'][$tid])) {
                $st['messages'][$tid] = [
                    'trackId'    => $tid,
                    'leadId'     => (string)($in['leadId'] ?? ''),
                    'salonName'  => (string)($in['salonName'] ?? 'Tiệm Nail Khách Hàng'),
                    'to'         => (string)($in['to'] ?? 'owner@nailsalon.com'),
                    'subject'    => (string)($in['subject'] ?? 'Bảng giá & Hóa đơn Simple Marketing US'),
                    'by'         => (string)($in['by'] ?? 'Leon'),
                    'sentAt'     => $nowIso,
                    'openCount'  => 0,
                    'clickCount' => 0,
                    'replyCount' => 0,
                    'links'      => []
                ];
            }
            $msg = &$st['messages'][$tid];
            if ($evType === 'click') {
                $msg['clickCount'] = (int)($msg['clickCount'] ?? 0) + 1;
                $msg['lastClickedAt'] = $nowIso;
            } elseif ($evType === 'reply') {
                $msg['replyCount'] = (int)($msg['replyCount'] ?? 0) + 1;
                $msg['lastRepliedAt'] = $nowIso;
            } else {
                $msg['openCount'] = (int)($msg['openCount'] ?? 0) + 1;
                $msg['lastOpenedAt'] = $nowIso;
            }
            $st['revision'] = (int)($st['revision'] ?? 1) + 1;
            $st['events'][] = [
                'rev'        => $st['revision'],
                'type'       => $evType,
                'tid'        => $tid,
                'leadId'     => (string)($msg['leadId'] ?? ''),
                'salonName'  => (string)($msg['salonName'] ?? ''),
                'to'         => (string)($msg['to'] ?? ''),
                'from'       => (string)($in['from'] ?? ($msg['to'] ?? '')),
                'subject'    => (string)($in['subject'] ?? ($msg['subject'] ?? '')),
                'snippet'    => (string)($in['snippet'] ?? ''),
                'url'        => (string)($in['url'] ?? 'https://simplemarketingus.com/invoice'),
                'openCount'  => (int)($msg['openCount'] ?? 0),
                'clickCount' => (int)($msg['clickCount'] ?? 0),
                'replyCount' => (int)($msg['replyCount'] ?? 0),
                'at'         => $nowIso
            ];
            writeEmailTrackStatePhp($emailTrackFile, $st);
            echo json_encode(['ok' => true, 'revision' => $st['revision']], JSON_UNESCAPED_UNICODE);
            exit;
        }
    }
    $since = isset($_GET['since']) ? (int)$_GET['since'] : 0;
    $newEvents = array_values(array_filter($st['events'], function ($ev) use ($since) {
        return (int)($ev['rev'] ?? 0) > $since;
    }));
    $msgsList = array_reverse(array_values($st['messages']));
    echo json_encode([
        'ok'       => true,
        'revision' => (int)$st['revision'],
        'events'   => $newEvents,
        'messages' => array_slice($msgsList, 0, 100)
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'commission_settings') {
    $defComm = [
        'defaultRatePct'    => 10,
        'monthlyGoalUsd'    => 1000,
        'repRates'          => new stdClass(),
        'manualAdjustments' => [],
        'updatedAt'         => gmdate('c')
    ];
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        if (!$isAdminUser) {
            http_response_code(403);
            echo json_encode(['ok' => false, 'error' => 'Chỉ tài khoản Admin mới được phép chỉnh sửa cài đặt hoa hồng.'], JSON_UNESCAPED_UNICODE);
            exit;
        }
        $in = json_decode((string)file_get_contents('php://input'), true);
        if (is_array($in)) {
            $saveObj = [
                'defaultRatePct'    => isset($in['defaultRatePct']) ? max(0, min(100, (float)$in['defaultRatePct'])) : 10,
                'monthlyGoalUsd'    => isset($in['monthlyGoalUsd']) ? max(0, (float)$in['monthlyGoalUsd']) : 1000,
                'repRates'          => (isset($in['repRates']) && is_array($in['repRates']) && !empty($in['repRates'])) ? $in['repRates'] : new stdClass(),
                'manualAdjustments' => (isset($in['manualAdjustments']) && is_array($in['manualAdjustments'])) ? array_values($in['manualAdjustments']) : [],
                'updatedAt'         => gmdate('c')
            ];
            @file_put_contents($commCfgFile, json_encode($saveObj, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
            simplecrmAppendAudit($dataDir, $currentActor, $currentRole, 'commission_update', 'commission_settings', "Cập nhật hoa hồng mặc định {$saveObj['defaultRatePct']}% • Mục tiêu \${$saveObj['monthlyGoalUsd']}");
            echo json_encode(['ok' => true, 'settings' => $saveObj], JSON_UNESCAPED_UNICODE);
            exit;
        }
    }
    $curComm = $defComm;
    if (file_exists($commCfgFile)) {
        $dec = json_decode((string)@file_get_contents($commCfgFile), true);
        if (is_array($dec)) $curComm = array_merge($curComm, $dec);
    }
    echo json_encode(['ok' => true, 'settings' => $curComm], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'mail_status') {
    $mCfg = readSmtpConfig($smtpFile);
    echo json_encode([
        'ok'         => true,
        'configured' => !empty($mCfg['pass']),
        'host'       => $mCfg['host'],
        'port'       => (int)$mCfg['port'],
        'fromEmail'  => $mCfg['fromEmail'],
        'fromName'   => $mCfg['fromName']
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'save_smtp_config' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $payload = json_decode((string)file_get_contents('php://input'), true);
    $cur = readSmtpConfig($smtpFile);
    if (!empty($payload['user'])) { $cur['user'] = trim($payload['user']); $cur['fromEmail'] = $cur['user']; }
    if (!empty($payload['pass'])) { $cur['pass'] = (string)$payload['pass']; }
    if (!empty($payload['fromName'])) { $cur['fromName'] = trim($payload['fromName']); }
    @file_put_contents($smtpFile, json_encode($cur, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
    echo json_encode(['ok' => true, 'fromEmail' => $cur['fromEmail']], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'send_mail' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $payload = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($payload)) {
        echo json_encode(['ok' => false, 'error' => 'Payload không hợp lệ.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    echo json_encode(sendHostingerSmtpPhp($payload, $smtpFile), JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'daily_backups') {
    $sDb = readSharedDb($dbFile);
    $fDb = readFulfillDb($fulfillDbFile);
    if ($_SERVER['REQUEST_METHOD'] === 'GET' && !empty($_GET['download'])) {
        if (!$isAdminUser) {
            http_response_code(403);
            echo json_encode(['ok' => false, 'error' => 'Chỉ tài khoản Admin mới được phép tải bản sao lưu hệ thống.'], JSON_UNESCAPED_UNICODE);
            exit;
        }
        $dlDate = preg_replace('/[^0-9\-]/', '', (string)$_GET['download']);
        $rawJson = simplecrmReadDailyBackupJson($dailyBackupDir, $dlDate);
        if ($rawJson !== null) {
            simplecrmAppendAudit($dataDir, $currentActor, $currentRole, 'backup_download', $dlDate, "Tải xuống bản sao lưu ngày {$dlDate}");
            echo $rawJson;
            exit;
        }
    }
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $in = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $bAct = (string)($in['action'] ?? 'snapshot_now');
        if ($bAct === 'restore' && !empty($in['date'])) {
            if (!$isAdminUser) {
                http_response_code(403);
                echo json_encode(['ok' => false, 'error' => 'Chỉ tài khoản Admin mới có quyền khôi phục dữ liệu từ bản sao lưu.'], JSON_UNESCAPED_UNICODE);
                exit;
            }
            $rDate = preg_replace('/[^0-9\-]/', '', (string)$in['date']);
            $rJson = simplecrmReadDailyBackupJson($dailyBackupDir, $rDate);
            if ($rJson !== null) {
                $rData = json_decode($rJson, true);
                if (is_array($rData) && isset($rData['leads'])) {
                    $sDb = mutateJsonLocked($dbFile, defaultSalesDb(), function (&$state) use ($rData) {
                        $state['leads'] = is_array($rData['leads']) ? $rData['leads'] : [];
                        $state['deletedIds'] = is_array($rData['deletedIds'] ?? null) ? $rData['deletedIds'] : [];
                        if (!empty($rData['salesTeam'])) $state['salesTeam'] = $rData['salesTeam'];
                        $state['revision'] = (int)($state['revision'] ?? 1) + 1;
                        $state['updatedAt'] = gmdate('c');
                        return true;
                    });
                    simplecrmMirrorSalesToSqlite($dataDir, $sDb, [], [], true);
                }
                if (is_array($rData) && isset($rData['fulfillmentClients']) && is_array($rData['fulfillmentClients'])) {
                    $fDb = mutateJsonLocked($fulfillDbFile, defaultFulfillDb(), function (&$fState) use ($rData) {
                        $fState['clients'] = $rData['fulfillmentClients'];
                        $fState['revision'] = (int)($fState['revision'] ?? 1) + 1;
                        $fState['updatedAt'] = gmdate('c');
                        return true;
                    });
                    simplecrmMirrorFulfillToSqlite($dataDir, $fDb, [], [], true);
                }
                simplecrmAppendAudit($dataDir, $currentActor, $currentRole, 'backup_restore', $rDate, "Khôi phục toàn bộ dữ liệu CRM về bản sao lưu ngày {$rDate}");
            }
        }
    }
    saveDailyBackupPhp($dailyBackupDir, $sDb, $fDb);
    echo json_encode([
        'ok'            => true,
        'today'         => date('Y-m-d'),
        'revision'      => (int)$sDb['revision'],
        'retentionDays' => 30,
        'compressed'    => function_exists('gzencode'),
        'backups'       => listDailyBackupsPhp($dailyBackupDir)
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'ai_knowledge') {
    $docs = [];
    if (file_exists($aiKbFile)) {
        $dec = json_decode((string)@file_get_contents($aiKbFile), true);
        if (is_array($dec)) $docs = $dec;
    }
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $in = json_decode((string)file_get_contents('php://input'), true);
        if (is_array($in)) {
            $kbAct = isset($in['action']) ? (string)$in['action'] : 'upsert';
            if ($kbAct === 'delete' && !empty($in['id'])) {
                $delId = (string)$in['id'];
                $docs = array_values(array_filter($docs, function ($d) use ($delId) { return ($d['id'] ?? '') !== $delId; }));
            } elseif (!empty($in['doc']) && is_array($in['doc'])) {
                $newDoc = $in['doc'];
                $newId = (string)($newDoc['id'] ?? '');
                $docs = array_values(array_filter($docs, function ($d) use ($newId) { return ($d['id'] ?? '') !== $newId; }));
                array_unshift($docs, $newDoc);
            }
            @file_put_contents($aiKbFile, json_encode($docs, JSON_UNESCAPED_UNICODE));
        }
    }
    echo json_encode(['ok' => true, 'docs' => $docs], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'ai_config') {
    $cur = ['provider' => 'auto', 'apiKey' => ''];
    if (file_exists($aiCfgFile)) {
        $dec = json_decode((string)@file_get_contents($aiCfgFile), true);
        if (is_array($dec)) $cur = array_merge($cur, $dec);
    }
    $doVerify = false;
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $in = json_decode((string)file_get_contents('php://input'), true);
        if (is_array($in)) {
            if (!empty($in['provider'])) $cur['provider'] = (string)$in['provider'];
            if (!empty($in['apiKey'])) $cur['apiKey'] = trim((string)$in['apiKey']);
            if (!empty($in['verify'])) $doVerify = true;
            @file_put_contents($aiCfgFile, json_encode($cur, JSON_UNESCAPED_UNICODE));
        }
    }
    $k = (string)$cur['apiKey'];
    $verifiedOk = false;
    $bestModel = '';
    $verifyErr = '';
    if ($doVerify && $k !== '' && function_exists('curl_init')) {
        $ch = curl_init('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=' . urlencode($k));
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12]);
        $rawList = curl_exec($ch);
        $codeList = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        $mDec = json_decode((string)$rawList, true);
        if ($codeList >= 200 && $codeList < 300 && !empty($mDec['models']) && is_array($mDec['models'])) {
            $verifiedOk = true;
            $avail = [];
            foreach ($mDec['models'] as $mo) {
                if (!empty($mo['name'])) $avail[] = str_replace('models/', '', (string)$mo['name']);
            }
            foreach (['gemini-3-flash-preview', 'gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-pro', 'gemini-2.0-flash'] as $pref) {
                if (in_array($pref, $avail, true)) { $bestModel = $pref; break; }
            }
            if ($bestModel === '' && !empty($avail)) $bestModel = $avail[0];
        } else {
            $verifyErr = !empty($mDec['error']['message']) ? (string)$mDec['error']['message'] : ('HTTP ' . $codeList);
        }
    }
    $masked = strlen($k) > 8 ? (substr($k, 0, 4) . '...' . substr($k, -4)) : ($k !== '' ? '****' : '');
    echo json_encode([
        'ok'           => true,
        'provider'     => $cur['provider'],
        'hasServerKey' => ($k !== ''),
        'maskedKey'    => $masked,
        'verified'     => $verifiedOk,
        'bestModel'    => $bestModel,
        'verifyError'  => $verifyErr
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'ai_extract' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $cur = ['provider' => 'gemini_ultra', 'apiKey' => ''];
    if (file_exists($aiCfgFile)) {
        $dec = json_decode((string)@file_get_contents($aiCfgFile), true);
        if (is_array($dec)) $cur = array_merge($cur, $dec);
    }
    $in = json_decode((string)file_get_contents('php://input'), true);
    $useKey = !empty($in['apiKey']) ? trim((string)$in['apiKey']) : (string)$cur['apiKey'];
    $isGemKey = ($useKey !== '') && strpos($useKey, 'sk-') !== 0 && strpos($useKey, 'gsk_') !== 0;
    if (!$isGemKey || !function_exists('curl_init')) {
        echo json_encode(['ok' => false, 'noKey' => true], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $mimeT = !empty($in['mimeType']) ? (string)$in['mimeType'] : 'image/jpeg';
    $b64D = isset($in['base64Data']) ? (string)$in['base64Data'] : '';
    $prompt = 'Trích xuất đầy đủ, rõ ràng và chính xác toàn bộ nội dung văn bản, kịch bản sale, bảng giá hoặc kiến thức quan trọng trong tài liệu/hình ảnh này. Giữ nguyên ngôn ngữ gốc, đi thẳng vào nội dung chính, không bình luận thừa.';
    $body = [
        'contents' => [['role' => 'user', 'parts' => [['text' => $prompt], ['inline_data' => ['mime_type' => $mimeT, 'data' => $b64D]]]]],
        'generationConfig' => ['temperature' => 0.2, 'maxOutputTokens' => 4096]
    ];
    $extText = '';
    $usedM = '';
    foreach (['gemini-3-flash-preview', 'gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-pro', 'gemini-2.0-flash'] as $mName) {
        $ch = curl_init('https://generativelanguage.googleapis.com/v1beta/models/' . $mName . ':generateContent?key=' . urlencode($useKey));
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS     => json_encode($body),
            CURLOPT_TIMEOUT        => 35
        ]);
        $raw = curl_exec($ch);
        curl_close($ch);
        $dec = json_decode((string)$raw, true);
        if (!empty($dec['candidates'][0]['content']['parts'])) {
            foreach ($dec['candidates'][0]['content']['parts'] as $p) $extText .= ($p['text'] ?? '');
            if (trim($extText) !== '') { $usedM = $mName; break; }
        }
    }
    echo json_encode(['ok' => (trim($extText) !== ''), 'text' => $extText, 'modelUsed' => $usedM], JSON_UNESCAPED_UNICODE);
    exit;
}

// ==================== LƯU & PHÁT FILE GHI ÂM CUỘC GỌI + GEMINI AUDIO AI ANALYZER ====================
$callAudioDir = $dataDir . DIRECTORY_SEPARATOR . 'call-audio';
if (!is_dir($callAudioDir)) {
    @mkdir($callAudioDir, 0755, true);
}

if ($action === 'upload_call_audio' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $in = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($in) || empty($in['base64Audio'])) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Thiếu dữ liệu âm thanh cuộc gọi.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $rawId = isset($in['recId']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$in['recId']) : ('rec_' . time() . '_' . mt_rand(1000, 9999));
    if ($rawId === '') $rawId = 'rec_' . time();
    $extMap = [
        'audio/webm' => 'webm',
        'video/webm' => 'webm',
        'audio/ogg'  => 'ogg',
        'audio/mpeg' => 'mp3',
        'audio/mp3'  => 'mp3',
        'audio/mp4'  => 'm4a',
        'audio/x-m4a'=> 'm4a',
        'audio/aac'  => 'm4a',
        'audio/wav'  => 'wav'
    ];
    $mimeClean = strtolower(trim(explode(';', (string)($in['mimeType'] ?? 'audio/webm'))[0]));
    $ext = isset($extMap[$mimeClean]) ? $extMap[$mimeClean] : preg_replace('/[^a-z0-9]/', '', strtolower((string)($in['ext'] ?? 'webm')));
    if (!in_array($ext, ['webm', 'ogg', 'mp3', 'm4a', 'wav', 'mp4'], true)) $ext = 'webm';

    $b64 = (string)$in['base64Audio'];
    if (strpos($b64, ',') !== false) {
        $b64 = substr($b64, strpos($b64, ',') + 1);
    }
    $bin = base64_decode($b64, true);
    if ($bin === false || strlen($bin) < 64) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Dữ liệu âm thanh không hợp lệ.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    if (strlen($bin) > 26 * 1024 * 1024) {
        http_response_code(413);
        echo json_encode(['ok' => false, 'error' => 'File ghi âm vượt quá giới hạn 25MB.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $safeFile = substr($rawId, 0, 72) . '.' . $ext;
    $destPath = $callAudioDir . DIRECTORY_SEPARATOR . $safeFile;
    @file_put_contents($destPath, $bin);

    echo json_encode([
        'ok'        => true,
        'fileName'  => $safeFile,
        'sizeBytes' => strlen($bin),
        'streamUrl' => 'api.php?action=stream_call_audio&file=' . rawurlencode($safeFile)
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'stream_call_audio' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $fileReq = isset($_GET['file']) ? basename((string)$_GET['file']) : '';
    if (!preg_match('/^[a-zA-Z0-9_-]{3,80}\.(webm|ogg|mp3|m4a|wav|mp4)$/', $fileReq)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Không tìm thấy file ghi âm.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $fp = $callAudioDir . DIRECTORY_SEPARATOR . $fileReq;
    if (!is_file($fp)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'File ghi âm không tồn tại trên máy chủ.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $ext = strtolower(pathinfo($fp, PATHINFO_EXTENSION));
    $ctMap = [
        'webm' => 'audio/webm',
        'ogg'  => 'audio/ogg',
        'mp3'  => 'audio/mpeg',
        'm4a'  => 'audio/mp4',
        'mp4'  => 'audio/mp4',
        'wav'  => 'audio/wav'
    ];
    $ct = isset($ctMap[$ext]) ? $ctMap[$ext] : 'application/octet-stream';
    $size = filesize($fp);

    header('Content-Type: ' . $ct);
    header('Accept-Ranges: bytes');
    header('Cache-Control: private, max-age=86400');

    if (!empty($_SERVER['HTTP_RANGE']) && preg_match('/bytes=(\d+)-(\d*)/', (string)$_SERVER['HTTP_RANGE'], $m)) {
        $start = (int)$m[1];
        $end = ($m[2] !== '') ? min($size - 1, (int)$m[2]) : ($size - 1);
        if ($start <= $end && $start < $size) {
            http_response_code(206);
            header("Content-Range: bytes {$start}-{$end}/{$size}");
            header('Content-Length: ' . ($end - $start + 1));
            $fh = fopen($fp, 'rb');
            if ($fh) {
                fseek($fh, $start);
                $rem = $end - $start + 1;
                while ($rem > 0 && !feof($fh)) {
                    $chunk = fread($fh, min(65536, $rem));
                    if ($chunk === false || $chunk === '') break;
                    echo $chunk;
                    $rem -= strlen($chunk);
                }
                fclose($fh);
            }
            exit;
        }
    }

    header('Content-Length: ' . $size);
    readfile($fp);
    exit;
}

if ($action === 'ai_call_analyze' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $cur = ['provider' => 'gemini_ultra', 'apiKey' => ''];
    if (file_exists($aiCfgFile)) {
        $dec = json_decode((string)@file_get_contents($aiCfgFile), true);
        if (is_array($dec)) $cur = array_merge($cur, $dec);
    }
    $in = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($in)) $in = [];
    $useKey = !empty($in['apiKey']) ? trim((string)$in['apiKey']) : (string)$cur['apiKey'];
    $isGemKey = ($useKey !== '') && strpos($useKey, 'sk-') !== 0 && strpos($useKey, 'gsk_') !== 0;
    if (!$isGemKey || !function_exists('curl_init')) {
        echo json_encode(['ok' => false, 'noKey' => true], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $mimeT = strtolower(trim(explode(';', (string)($in['mimeType'] ?? 'audio/webm'))[0]));
    if ($mimeT === 'video/webm') $mimeT = 'audio/webm';
    if ($mimeT === '') $mimeT = 'audio/webm';

    $b64Audio = isset($in['base64Audio']) ? (string)$in['base64Audio'] : '';
    if (strpos($b64Audio, ',') !== false) {
        $b64Audio = substr($b64Audio, strpos($b64Audio, ',') + 1);
    }
    $promptText = isset($in['prompt']) ? (string)$in['prompt'] : '';
    $parts = [['text' => $promptText]];
    if ($b64Audio !== '') {
        $parts[] = ['inline_data' => ['mime_type' => $mimeT, 'data' => $b64Audio]];
    }

    $body = [
        'contents' => [['role' => 'user', 'parts' => $parts]],
        'generationConfig' => [
            'temperature'      => 0.1,
            'maxOutputTokens'  => 4096,
            'responseMimeType' => 'application/json'
        ]
    ];

    $rawText = '';
    $usedModel = '';
    foreach (['gemini-3-flash-preview', 'gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-pro', 'gemini-2.0-flash'] as $mCandidate) {
        $ch = curl_init('https://generativelanguage.googleapis.com/v1beta/models/' . $mCandidate . ':generateContent?key=' . urlencode($useKey));
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS     => json_encode($body),
            CURLOPT_TIMEOUT        => 55
        ]);
        $respRaw = curl_exec($ch);
        curl_close($ch);
        $dec = json_decode((string)$respRaw, true);
        if (!empty($dec['candidates'][0]['content']['parts'])) {
            foreach ($dec['candidates'][0]['content']['parts'] as $p) {
                if (empty($p['thought'])) $rawText .= ($p['text'] ?? '');
            }
            if (trim($rawText) === '') {
                foreach ($dec['candidates'][0]['content']['parts'] as $p) $rawText .= ($p['text'] ?? '');
            }
            if (trim($rawText) !== '') {
                $usedModel = $mCandidate;
                break;
            }
        }
    }

    echo json_encode([
        'ok'        => (trim($rawText) !== ''),
        'rawJson'   => $rawText,
        'modelUsed' => $usedModel
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'ai_chat' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $cur = ['provider' => 'gemini_ultra', 'apiKey' => ''];
    if (file_exists($aiCfgFile)) {
        $dec = json_decode((string)@file_get_contents($aiCfgFile), true);
        if (is_array($dec)) $cur = array_merge($cur, $dec);
    }
    $in = json_decode((string)file_get_contents('php://input'), true);
    $prov = !empty($in['provider']) ? (string)$in['provider'] : $cur['provider'];
    $useKey = !empty($in['apiKey']) ? trim((string)$in['apiKey']) : (string)$cur['apiKey'];
    if ($useKey === '' || $prov === 'builtin' || !function_exists('curl_init')) {
        echo json_encode(['ok' => false, 'noKey' => true], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $sys = isset($in['systemPrompt']) ? (string)$in['systemPrompt'] : '';
    $msgs = (isset($in['messages']) && is_array($in['messages'])) ? $in['messages'] : [];
    $looksGem = strpos($useKey, 'sk-') !== 0 && strpos($useKey, 'gsk_') !== 0;
    $isGemini = ($prov !== 'openai') && (strpos($prov, 'gemini') === 0 || $looksGem);
    $reply = '';
    $usedModel = '';
    if ($isGemini) {
        $contents = [];
        foreach ($msgs as $m) {
            $txt = trim((string)($m['content'] ?? ''));
            if ($txt === '') continue;
            $role = (($m['role'] ?? '') === 'assistant' || ($m['role'] ?? '') === 'model') ? 'model' : 'user';
            if (empty($contents) && $role === 'model') continue;
            $lastIdx = count($contents) - 1;
            if ($lastIdx >= 0 && $contents[$lastIdx]['role'] === $role) {
                $contents[$lastIdx]['parts'][0]['text'] .= "\n\n" . $txt;
            } else {
                $contents[] = ['role' => $role, 'parts' => [['text' => $txt]]];
            }
        }
        if (empty($contents)) $contents[] = ['role' => 'user', 'parts' => [['text' => 'Xin chào']]];
        foreach (['gemini-3-flash-preview', 'gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-pro', 'gemini-2.0-flash'] as $mCandidate) {
            $ch = curl_init('https://generativelanguage.googleapis.com/v1beta/models/' . $mCandidate . ':generateContent?key=' . urlencode($useKey));
            curl_setopt_array($ch, [
                CURLOPT_POST           => true,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
                CURLOPT_POSTFIELDS     => json_encode(['systemInstruction' => ['parts' => [['text' => $sys]]], 'contents' => $contents, 'generationConfig' => ['temperature' => 0.7, 'maxOutputTokens' => 4096]]),
                CURLOPT_TIMEOUT        => 35
            ]);
            $raw = curl_exec($ch);
            curl_close($ch);
            $dec = json_decode((string)$raw, true);
            if (!empty($dec['candidates'][0]['content']['parts'])) {
                foreach ($dec['candidates'][0]['content']['parts'] as $p) {
                    if (empty($p['thought'])) $reply .= ($p['text'] ?? '');
                }
                if (trim($reply) === '') {
                    foreach ($dec['candidates'][0]['content']['parts'] as $p) $reply .= ($p['text'] ?? '');
                }
                if (trim($reply) !== '') { $usedModel = $mCandidate; break; }
            }
        }
    } else {
        $isGroq = strpos($useKey, 'gsk_') === 0;
        $url = $isGroq ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://api.openai.com/v1/chat/completions';
        $model = $isGroq ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini';
        $oaMsgs = [['role' => 'system', 'content' => $sys]];
        foreach ($msgs as $m) $oaMsgs[] = ['role' => (string)($m['role'] ?? 'user'), 'content' => (string)($m['content'] ?? '')];
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER     => ['Content-Type: application/json', 'Authorization: Bearer ' . $useKey],
            CURLOPT_POSTFIELDS     => json_encode(['model' => $model, 'temperature' => 0.7, 'messages' => $oaMsgs]),
            CURLOPT_TIMEOUT        => 28
        ]);
        $raw = curl_exec($ch);
        curl_close($ch);
        $dec = json_decode((string)$raw, true);
        $reply = (string)($dec['choices'][0]['message']['content'] ?? '');
        $usedModel = $model;
    }
    echo json_encode(['ok' => ($reply !== ''), 'reply' => $reply, 'modelUsed' => $usedModel], JSON_UNESCAPED_UNICODE);
    exit;
}

// --- MẶC ĐỊNH: ĐỒNG BỘ CRM SALE COLD CALL (action === 'sync' • SQLite WAL Delta Sync + Row-Version Optimistic Locking) ---
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $since     = isset($_GET['since']) ? (int)$_GET['since'] : 0;
    $wantDelta = !empty($_GET['delta']) && $since > 0;
    $db = readSharedDb($dbFile);
    $engineName = simplecrmHasSqlite() ? 'sqlite_wal' : 'json_locked';
    $srvInfo = [
        'ok'                 => true,
        'mode'               => 'server_php',
        'storageEngine'      => $engineName,
        'deltaSyncSupported' => true,
        'hasFulfillmentSync' => true,
        'revision'           => (int)$db['revision'],
        'buildId'            => getCurrentBuildId($otaVersionFile),
        'publicUrl'          => $publicUrl
    ];
    if ($since > 0 && $since >= (int)$db['revision']) {
        echo json_encode([
            'ok'            => true,
            'upToDate'      => true,
            'isDelta'       => $wantDelta,
            'storageEngine' => $engineName,
            'revision'      => (int)$db['revision'],
            'serverInfo'    => $srvInfo
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($wantDelta) {
        $delta = simplecrmQuerySalesDelta($dataDir, $db, $since);
        echo json_encode([
            'ok'            => true,
            'upToDate'      => false,
            'isDelta'       => true,
            'storageEngine' => $delta['engine'],
            'revision'      => (int)$db['revision'],
            'updatedAt'     => isset($db['updatedAt']) ? $db['updatedAt'] : gmdate('c'),
            'leads'         => empty($delta['leads']) ? new stdClass() : $delta['leads'],
            'deletedIds'    => empty($delta['deletedIds']) ? new stdClass() : $delta['deletedIds'],
            'salesTeam'     => isset($db['salesTeam']) ? $db['salesTeam'] : ['Leon', 'Sully'],
            'serverInfo'    => $srvInfo
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    simplecrmEnsureSqliteHydratedSales($dataDir, $db);
    echo json_encode([
        'ok'            => true,
        'upToDate'      => false,
        'isDelta'       => false,
        'storageEngine' => $engineName,
        'revision'      => (int)$db['revision'],
        'updatedAt'     => isset($db['updatedAt']) ? $db['updatedAt'] : gmdate('c'),
        'leads'         => empty($db['leads']) ? new stdClass() : $db['leads'],
        'deletedIds'    => empty($db['deletedIds']) ? new stdClass() : $db['deletedIds'],
        'salesTeam'     => isset($db['salesTeam']) ? $db['salesTeam'] : ['Leon', 'Sully'],
        'serverInfo'    => $srvInfo
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $payload = json_decode((string)file_get_contents('php://input'), true);
    $nowIso = gmdate('c');
    $changedLeadIds = [];
    $deletedLeadIds = [];
    $didResetAll = false;
    $conflictsMerged = 0;
    $mergedRowsOut = [];
    $auditEvents = [];

    if (is_array($payload) && (($payload['action'] ?? '') === 'reset') && !$isAdminUser) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'Chỉ tài khoản Admin mới được phép Reset toàn bộ kho dữ liệu.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $updatedSalesDb = mutateJsonLocked($dbFile, defaultSalesDb(), function (&$db) use ($payload, $nowIso, &$changedLeadIds, &$deletedLeadIds, &$didResetAll, &$conflictsMerged, &$mergedRowsOut, &$auditEvents, $isAdminUser) {
        if (!is_array($payload)) return false;
        $act = isset($payload['action']) ? (string)$payload['action'] : 'push';
        $nextRev = (int)($db['revision'] ?? 1) + 1;

        if ($act === 'reset') {
            $db['leads'] = [];
            $db['deletedIds'] = [];
            $db['revision'] = $nextRev;
            $db['updatedAt'] = $nowIso;
            $didResetAll = true;
            $auditEvents[] = ['action' => 'factory_reset', 'target' => 'all_leads', 'summary' => 'Khôi phục kho dữ liệu Sale về mặc định gốc'];
            return true;
        }

        $changed = false;
        if (!empty($payload['deletedIds']) && is_array($payload['deletedIds'])) {
            foreach ($payload['deletedIds'] as $delId) {
                $idStr = trim((string)$delId);
                if ($idStr !== '') {
                    if (!$isAdminUser && strpos($idStr, 'DEMO_') !== 0) {
                        continue; // Sale không được xóa dữ liệu khách hàng thật trên máy chủ
                    }
                    $db['deletedIds'][$idStr] = $nowIso;
                    unset($db['leads'][$idStr]);
                    $deletedLeadIds[] = $idStr;
                    $changed = true;
                }
            }
            if (!empty($deletedLeadIds)) {
                $auditEvents[] = ['action' => 'lead_delete', 'target' => implode(',', array_slice($deletedLeadIds, 0, 5)), 'summary' => 'Xóa ' . count($deletedLeadIds) . ' hồ sơ khách hàng'];
            }
        }

        // Tự động quét sạch mọi bản ghi mẫu DEMO_* còn sót trên ổ cứng Server
        foreach (array_keys($db['leads']) as $ek) {
            if (isForbiddenDemoRecordPhp($db['leads'][$ek], (string)$ek)) {
                $db['deletedIds'][(string)$ek] = $nowIso;
                unset($db['leads'][$ek]);
                $deletedLeadIds[] = (string)$ek;
                $changed = true;
            }
        }

        if (!empty($payload['upserts']) && is_array($payload['upserts'])) {
            foreach ($payload['upserts'] as $item) {
                if (!is_array($item) || empty($item['id'])) continue;
                $idStr = (string)$item['id'];
                if (isForbiddenDemoRecordPhp($item, $idStr)) {
                    $db['deletedIds'][$idStr] = $nowIso;
                    unset($db['leads'][$idStr]);
                    $deletedLeadIds[] = $idStr;
                    $changed = true;
                    continue;
                }
                unset($db['deletedIds'][$idStr]);

                $prevVersion = 0;
                $incomingVersion = (int)($item['row_version'] ?? 0);

                // Gộp thông minh + Optimistic Locking (row_version) để 3–5 người làm song song không bao giờ ghi đè mất dữ liệu
                if (isset($db['leads'][$idStr]) && is_array($db['leads'][$idStr])) {
                    $prev = $db['leads'][$idStr];
                    $prevVersion = max(1, (int)($prev['row_version'] ?? 1));
                    $wasWon = (($prev['status'] ?? '') === 'won');

                    if ($incomingVersion > 0 && $incomingVersion < $prevVersion) {
                        $conflictsMerged++;
                        // Gộp các trường rỗng từ bản mới hơn trên Server để không ghi đè dữ liệu đồng nghiệp vừa nhập
                        foreach (['salonName', 'ownerName', 'email', 'address', 'zipCode', 'city', 'dealPackage', 'paymentStatus'] as $fk) {
                            if ((!isset($item[$fk]) || $item[$fk] === '') && !empty($prev[$fk])) {
                                $item[$fk] = $prev[$fk];
                            }
                        }
                    }

                    if (!$isAdminUser && isset($prev['customCommissionAmount'])) {
                        $item['customCommissionAmount'] = $prev['customCommissionAmount'];
                    }

                    if (!empty($prev['fulfillment']) && empty($item['fulfillment'])) {
                        $item['fulfillment'] = $prev['fulfillment'];
                    } elseif (!empty($prev['fulfillment']) && !empty($item['fulfillment'])) {
                        $pUpd = (string)($prev['fulfillment']['updatedAt'] ?? '');
                        $nUpd = (string)($item['fulfillment']['updatedAt'] ?? '');
                        if ($pUpd > $nUpd) {
                            $item['fulfillment'] = $prev['fulfillment'];
                        }
                    }

                    // Hợp nhất callLogs
                    $logMap = [];
                    foreach ([$item['callLogs'] ?? [], $prev['callLogs'] ?? []] as $arr) {
                        if (is_array($arr)) {
                            foreach ($arr as $lg) {
                                if (!is_array($lg)) continue;
                                $lk = !empty($lg['id']) ? (string)$lg['id'] : (($lg['at'] ?? '') . '_' . ($lg['note'] ?? ''));
                                if ($lk !== '' && !isset($logMap[$lk])) $logMap[$lk] = $lg;
                            }
                        }
                    }
                    if (!empty($logMap)) {
                        $mergedLogs = array_values($logMap);
                        usort($mergedLogs, function ($a, $b) {
                            return strcmp((string)($b['at'] ?? ''), (string)($a['at'] ?? ''));
                        });
                        $item['callLogs'] = $mergedLogs;
                        $item['callCount'] = max((int)($item['callCount'] ?? 0), (int)($prev['callCount'] ?? 0), count($mergedLogs));
                    }

                    // Hợp nhất callRecordings (Link ghi âm cuộc gọi chốt mẫu không bao giờ bị mất)
                    $recMap = [];
                    foreach ([$item['callRecordings'] ?? [], $prev['callRecordings'] ?? []] as $rArr) {
                        if (is_array($rArr)) {
                            foreach ($rArr as $rc) {
                                if (!is_array($rc)) continue;
                                $rk = !empty($rc['id']) ? (string)$rc['id'] : (($rc['url'] ?? '') . '_' . ($rc['at'] ?? ''));
                                if ($rk !== '' && !isset($recMap[$rk])) $recMap[$rk] = $rc;
                            }
                        }
                    }
                    if (!empty($recMap)) {
                        $mergedRecs = array_values($recMap);
                        usort($mergedRecs, function ($a, $b) {
                            return strcmp((string)($b['at'] ?? ''), (string)($a['at'] ?? ''));
                        });
                        $item['callRecordings'] = $mergedRecs;
                    }

                    $prevCare = isset($prev['lastCaredAt']) ? (int)$prev['lastCaredAt'] : 0;
                    $itemCare = isset($item['lastCaredAt']) ? (int)$item['lastCaredAt'] : 0;
                    if ($itemCare <= 0 && $prevCare > 0) {
                        $item['lastCaredAt'] = $prevCare;
                    }

                    // Giữ lại Cache AI Soi Tiệm & Đối Thủ Khu Vực khi nhiều máy đồng bộ
                    if (empty($item['aiSalonCompetitorAudit']) && !empty($prev['aiSalonCompetitorAudit'])) {
                        $item['aiSalonCompetitorAudit'] = $prev['aiSalonCompetitorAudit'];
                    }
                    if (empty($item['aiAuditCachedAt']) && !empty($prev['aiAuditCachedAt'])) {
                        $item['aiAuditCachedAt'] = $prev['aiAuditCachedAt'];
                    }

                    // Không để bản ghi "raw" cũ ghi đè trạng thái đã chăm sóc / Closed Won
                    if (($item['status'] ?? 'raw') === 'raw' && ($prev['status'] ?? 'raw') !== 'raw') {
                        $explicitRevert = !empty($item['callLogs'][0]) && (($item['callLogs'][0]['stageTo'] ?? '') === 'raw');
                        if (!$explicitRevert) {
                            $item['status'] = $prev['status'];
                        }
                    }

                    if (!$wasWon && (($item['status'] ?? '') === 'won')) {
                        $valStr = '$' . number_format((float)($item['dealValue'] ?? 0));
                        $salStr = (string)($item['salonName'] ?: ($item['phone'] ?? $idStr));
                        $auditEvents[] = ['action' => 'deal_won', 'target' => $idStr, 'summary' => "Chốt đơn Closed Won: {$salStr} ({$valStr})"];
                    }
                } elseif (($item['status'] ?? '') === 'won') {
                    $valStr = '$' . number_format((float)($item['dealValue'] ?? 0));
                    $salStr = (string)($item['salonName'] ?: ($item['phone'] ?? $idStr));
                    $auditEvents[] = ['action' => 'deal_won', 'target' => $idStr, 'summary' => "Chốt đơn Closed Won: {$salStr} ({$valStr})"];
                }

                $item['row_version'] = max($prevVersion, $incomingVersion) + 1;
                $item['_serverRev']  = $nextRev;
                $db['leads'][$idStr] = $item;
                $changedLeadIds[]    = $idStr;
                if ($incomingVersion > 0 && $incomingVersion < $prevVersion) {
                    $mergedRowsOut[$idStr] = $item;
                }
                $changed = true;
            }
        }

        if (!empty($payload['salesTeam']) && is_array($payload['salesTeam'])) {
            $db['salesTeam'] = array_values(array_filter(array_map('trim', $payload['salesTeam'])));
            $changed = true;
        }

        if ($changed) {
            $db['revision'] = $nextRev;
            $db['updatedAt'] = $nowIso;
        }
        return $changed;
    });

    simplecrmMirrorSalesToSqlite($dataDir, $updatedSalesDb, $changedLeadIds, $deletedLeadIds, $didResetAll);
    foreach (array_slice($auditEvents, 0, 10) as $ae) {
        simplecrmAppendAudit($dataDir, $currentActor, $currentRole, $ae['action'], $ae['target'], $ae['summary']);
        if ($ae['action'] === 'deal_won') {
            $wonLeadObj = isset($updatedSalesDb['leads'][$ae['target']]) ? $updatedSalesDb['leads'][$ae['target']] : [];
            simplecrmFireOutgoingWebhooks($dataDir, 'deal_won', [
                'title'       => '🎉 CHỐT ĐƠN MỚI (CLOSED WON)!',
                'message'     => $ae['summary'] . ' | Sale: ' . $currentActor . (!empty($wonLeadObj['dealPackage']) ? ' | Gói: ' . $wonLeadObj['dealPackage'] : ''),
                'leadId'      => $ae['target'],
                'salonName'   => (string)($wonLeadObj['salonName'] ?? ''),
                'ownerName'   => (string)($wonLeadObj['ownerName'] ?? ''),
                'phone'       => (string)($wonLeadObj['phone'] ?? ''),
                'dealPackage' => (string)($wonLeadObj['dealPackage'] ?? ''),
                'dealValue'   => (float)($wonLeadObj['dealValue'] ?? 0),
                'salesRep'    => $currentActor
            ]);
        }
    }

    $fDbNow = readFulfillDb($fulfillDbFile);
    saveDailyBackupPhp($dailyBackupDir, $updatedSalesDb, $fDbNow);

    echo json_encode([
        'ok'              => true,
        'revision'        => (int)($updatedSalesDb['revision'] ?? 1),
        'storageEngine'   => simplecrmHasSqlite() ? 'sqlite_wal' : 'json_locked',
        'conflictsMerged' => $conflictsMerged,
        'mergedRows'      => empty($mergedRowsOut) ? new stdClass() : $mergedRowsOut
    ], JSON_UNESCAPED_UNICODE);
    exit;
}
