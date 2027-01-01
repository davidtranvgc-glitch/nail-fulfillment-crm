<?php
/**
 * Simple Marketing US — Public Read-Only Client Live Progress Report (/crm/report.php?k=TOKEN)
 * Trang báo cáo tiến độ chuyên biệt cho từng Chủ Tiệm Nail Mỹ (Không cần đăng nhập, chỉ xem, song ngữ VI/EN)
 * Bảo mật: Chỉ hiển thị chỉ số tăng trưởng Google Maps, tiến độ sản lượng & mốc hoàn thành công khai;
 * tuyệt đối không lộ ghi chú nội bộ, giá nội bộ hay thông tin khách hàng khác.
 */

header('Content-Type: text/html; charset=utf-8');
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-cache, no-store, must-revalidate');

require_once __DIR__ . DIRECTORY_SEPARATOR . 'shared' . DIRECTORY_SEPARATOR . 'enterprise-backend.php';

$dataDir       = __DIR__ . DIRECTORY_SEPARATOR . 'data';
$fulfillDbFile = $dataDir . DIRECTORY_SEPARATOR . 'fulfillment-online-db.json';
$token         = isset($_GET['k']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$_GET['k']) : '';
$langReq       = isset($_GET['lang']) ? strtolower(trim((string)$_GET['lang'])) : '';

$client = simplecrmFindClientByReportToken($dataDir, $fulfillDbFile, $token);

function esc($s) {
    return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
}

if (!$client) {
    http_response_code(404);
    ?>
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Simple Marketing US — Client Progress Report</title>
  <style>
    body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px; background:#F6F8F8; color:#0F172A; font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Inter',sans-serif; }
    .card { max-width:460px; width:100%; background:#fff; border:1px solid #E2E8F0; border-top:3px solid #0B2A24; border-radius:14px; padding:30px; text-align:center; box-shadow:0 6px 24px rgba(15,23,42,0.06); }
    h1 { margin:10px 0 8px; font-size:20px; color:#0B2A24; }
    p { margin:0; font-size:14px; color:#64748B; line-height:1.55; }
  </style>
</head>
<body>
  <div class="card">
    <div style="font-size:36px;">🔒</div>
    <h1>Link báo cáo không tồn tại hoặc đã được thay đổi</h1>
    <p>Report link is invalid or has been refreshed for security. Please contact your Account Manager at <strong>Simple Marketing US</strong> for your latest live report link.</p>
  </div>
</body>
</html>
    <?php
    exit;
}

$lang = ($langReq === 'en' || ($langReq === '' && stripos((string)($client['preferredLanguage'] ?? ''), 'Anh') !== false)) ? 'en' : 'vi';

$t = $lang === 'en' ? [
    'docTitle'       => 'Client Success Live Report',
    'eyebrow'        => 'SIMPLE MARKETING US • LIVE PERFORMANCE REPORT',
    'salonLabel'     => 'Client Salon',
    'pkgLabel'       => 'Active Service Plan',
    'periodLabel'    => 'Service Period',
    'statusActive'   => 'Active & Running',
    'statusSetup'    => 'Technical Setup In Progress',
    'statusOnboard'  => 'Onboarding & Activation',
    'statusPaused'   => 'Temporarily Paused',
    'daysLeft'       => 'days remaining',
    'expired'        => 'Renewal Due',
    'growthTitle'    => 'Before → After Growth Snapshot',
    'ratingTitle'    => 'Google Maps Star Rating',
    'reviewsTitle'   => 'Total Google Reviews',
    'seoTitle'       => 'Website & Local SEO Status',
    'before'         => 'Initial Baseline',
    'now'            => 'Current',
    'delivTitle'     => 'Contracted Deliverables Progress',
    'tasksTitle'     => 'Completed Milestones & Implementation Checklist',
    'updatesTitle'   => 'Recent Marketing Activity Updates',
    'shippingTitle'  => 'POS / Hardware Equipment Delivery',
    'trackingNo'     => 'Tracking Number',
    'openMaps'       => 'Open Google Maps',
    'openWeb'        => 'Visit Salon Website',
    'footerNote'     => 'Live progress report synced directly from Simple Marketing US Operations Hub. Updated automatically.',
    'noDeliv'        => 'Campaign deliverables are being configured.',
    'noUpdates'      => 'Initial setup and optimization work is underway.',
    'done'           => 'Completed',
    'inProg'         => 'In Progress'
] : [
    'docTitle'       => 'Báo Cáo Tiến Độ Trực Tiếp',
    'eyebrow'        => 'SIMPLE MARKETING US • BÁO CÁO HIỆU QUẢ TRỰC TIẾP',
    'salonLabel'     => 'Tiệm Nail Khách Hàng',
    'pkgLabel'       => 'Gói Dịch Vụ Đang Triển Khai',
    'periodLabel'    => 'Thời Hạn Gói Dịch Vụ',
    'statusActive'   => 'Đang Vận Hành Ổn Định',
    'statusSetup'    => 'Đang Cài Đặt Kỹ Thuật',
    'statusOnboard'  => 'Đang Khởi Tạo & Thu Hồ Sơ',
    'statusPaused'   => 'Đang Bảo Lưu Gói',
    'daysLeft'       => 'ngày còn lại',
    'expired'        => 'Đến hạn gia hạn',
    'growthTitle'    => 'Hiệu Quả Tăng Trưởng Trước → Sau',
    'ratingTitle'    => 'Điểm Sao Google Maps',
    'reviewsTitle'   => 'Tổng Số Đánh Giá Google Reviews',
    'seoTitle'       => 'Tình Trạng Website & Local SEO',
    'before'         => 'Lúc mới nhận',
    'now'            => 'Hiện tại',
    'delivTitle'     => 'Tiến Độ Sản Lượng Cam Kết Theo Gói',
    'tasksTitle'     => 'Các Hạng Mục Triển Khai Đã & Đang Thực Hiện',
    'updatesTitle'   => 'Cập Nhật Hoạt Động Marketing Gần Đây',
    'shippingTitle'  => 'Tiến Độ Giao Thiết Bị POS / Ấn Phẩm',
    'trackingNo'     => 'Mã Vận Đơn',
    'openMaps'       => 'Xem Google Maps Tiệm',
    'openWeb'        => 'Mở Website Tiệm',
    'footerNote'     => 'Báo cáo trực tiếp đồng bộ theo thời gian thực từ Hệ thống Vận hành Simple Marketing US.',
    'noDeliv'        => 'Hạng mục sản lượng đang được thiết lập.',
    'noUpdates'      => 'Đội ngũ kỹ thuật & Marketing đang triển khai tối ưu cho tiệm.',
    'done'           => 'Hoàn thành',
    'inProg'         => 'Đang triển khai'
];

$stage = (string)($client['stage'] ?? 'active');
$stageText = $t['statusActive'];
$stageColor = '#0F766E';
$stageBg = '#F0FDFA';
if ($stage === 'setup') { $stageText = $t['statusSetup']; $stageColor = '#4338CA'; $stageBg = '#EEF2FF'; }
elseif ($stage === 'onboarding') { $stageText = $t['statusOnboard']; $stageColor = '#0369A1'; $stageBg = '#F0F9FF'; }
elseif ($stage === 'paused' || !empty($client['isPausedPackage'])) { $stageText = $t['statusPaused']; $stageColor = '#B45309'; $stageBg = '#FFFBEB'; }

$fmtDate = function ($iso) {
    if (empty($iso)) return '—';
    $ts = strtotime((string)$iso);
    return $ts ? date('d/m/Y', $ts) : '—';
};

$daysRemaining = null;
if (!empty($client['expiresAt'])) {
    $expTs = strtotime((string)$client['expiresAt']);
    if ($expTs) $daysRemaining = (int)ceil(($expTs - time()) / 86400);
}

$metrics = is_array($client['metrics'] ?? null) ? $client['metrics'] : [];
$baseRating = (float)($metrics['baselineRating'] ?? 0);
$curRating  = (float)($metrics['currentRating'] ?? $baseRating);
$deltaRating = round($curRating - $baseRating, 2);

$baseRev = (int)($metrics['baselineReviews'] ?? 0);
$curRev  = (int)($metrics['currentReviews'] ?? $baseRev);
$deltaRev = $curRev - $baseRev;

$baseSeo = (string)($metrics['baselineWebSeo'] ?? '—');
$curSeo  = (string)($metrics['currentWebSeo'] ?? ($baseSeo !== '' ? $baseSeo : '—'));

$deliverables = is_array($client['deliverables'] ?? null) ? $client['deliverables'] : [];
$tasks = is_array($client['tasks'] ?? null) ? $client['tasks'] : [];
$mktLogs = is_array($client['marketingLogs'] ?? null) ? $client['marketingLogs'] : [];
$vault = is_array($client['vault'] ?? null) ? $client['vault'] : [];

$doneTasks = 0;
foreach ($tasks as $tk) { if (!empty($tk['done'])) $doneTasks++; }
$taskPct = count($tasks) > 0 ? (int)round(($doneTasks / count($tasks)) * 100) : 100;

$otherLang = $lang === 'en' ? 'vi' : 'en';
$switchUrl = '?k=' . rawurlencode($token) . '&lang=' . $otherLang;
?>
<!DOCTYPE html>
<html lang="<?php echo esc($lang); ?>">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title><?php echo esc(($client['salonName'] ?? 'Nail Salon') . ' — ' . $t['docTitle']); ?></title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@700;800&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #F6F8F8;
      --surface: #FFFFFF;
      --border: #E2E8F0;
      --ink: #0F172A;
      --muted: #64748B;
      --brand-dark: #0B2A24;
      --brand: #0F766E;
      --accent: #14B8A6;
      --tint: #F0FDFA;
      --mint: #CCFBF1;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'Inter', system-ui, sans-serif;
      -webkit-font-smoothing: antialiased;
      padding: 20px 14px 48px;
    }
    .wrap { max-width: 880px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
    .topbar {
      display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
      background: var(--surface); border: 1px solid var(--border); border-top: 3px solid var(--brand-dark);
      border-radius: 14px; padding: 16px 20px; box-shadow: 0 2px 10px rgba(15,23,42,0.035);
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand-logo {
      width: 42px; height: 42px; border-radius: 10px; border: 1px solid var(--border); background: #fff;
      display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0;
    }
    .brand-logo img { width: 100%; height: 100%; object-fit: contain; transform: scale(1.65); }
    .eyebrow { font-size: 11px; font-weight: 800; letter-spacing: 0.06em; color: var(--brand); }
    .salon-title { margin: 2px 0 0; font-size: 21px; font-weight: 800; letter-spacing: -0.02em; color: var(--brand-dark); }
    .lang-btn {
      text-decoration: none; font-size: 13px; font-weight: 700; color: var(--brand-dark);
      background: var(--tint); border: 1px solid #99F6E4; padding: 7px 13px; border-radius: 8px;
    }
    .hero-meta {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px;
      background: var(--brand-dark); color: #fff; border-radius: 14px; padding: 18px 20px;
      box-shadow: 0 8px 24px rgba(11,42,36,0.16);
    }
    .hero-meta .lbl { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #99F6E4; font-weight: 700; }
    .hero-meta .val { font-size: 15.5px; font-weight: 700; margin-top: 4px; color: #fff; }
    .status-pill {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 7px;
      font-size: 12.5px; font-weight: 700; margin-top: 5px;
      background: <?php echo esc($stageBg); ?>; color: <?php echo esc($stageColor); ?>;
    }
    .section-card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 18px 20px;
      box-shadow: 0 1px 3px rgba(15,23,42,0.035);
    }
    .sec-title { margin: 0 0 14px; font-size: 15.5px; font-weight: 800; color: var(--brand-dark); display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
    .kpi-box {
      border: 1px solid var(--border); border-top: 2.5px solid var(--brand); border-radius: 11px;
      padding: 14px 16px; background: #FAFDFC;
    }
    .kpi-box .k-lbl { font-size: 12px; font-weight: 600; color: var(--muted); }
    .kpi-box .k-main { display: flex; align-items: baseline; gap: 8px; margin: 6px 0 4px; flex-wrap: wrap; }
    .kpi-box .k-now { font-size: 26px; font-weight: 800; color: var(--brand-dark); letter-spacing: -0.02em; }
    .kpi-box .k-delta { font-size: 12.5px; font-weight: 800; padding: 2px 8px; border-radius: 6px; background: #CCFBF1; color: #0F766E; }
    .kpi-box .k-sub { font-size: 12.5px; color: var(--muted); }
    .deliv-list { display: flex; flex-direction: column; gap: 12px; }
    .deliv-row .d-top { display: flex; justify-content: space-between; font-size: 13.5px; font-weight: 700; margin-bottom: 5px; }
    .bar-track { height: 8px; border-radius: 999px; background: #E2E8F0; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #0F766E, #14B8A6); }
    .check-list { display: flex; flex-direction: column; gap: 8px; }
    .check-item {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 10px 12px; border-radius: 9px; border: 1px solid #EEF2F6; background: #FAFCFC; font-size: 13.5px;
    }
    .check-item.is-done { background: #F0FDFA; border-color: #CCFBF1; }
    .badge-sm { font-size: 11.5px; font-weight: 700; padding: 2px 8px; border-radius: 6px; white-space: nowrap; }
    .badge-done { background: #CCFBF1; color: #0F766E; }
    .badge-prog { background: #F1F5F9; color: #475569; }
    .log-item { padding: 10px 12px; border-left: 3px solid var(--accent); background: #F8FAFC; border-radius: 0 8px 8px 0; font-size: 13.5px; }
    .log-date { font-size: 11.5px; font-weight: 700; color: var(--muted); margin-bottom: 3px; }
    .action-links { display: flex; flex-wrap: wrap; gap: 10px; }
    .link-btn {
      text-decoration: none; display: inline-flex; align-items: center; gap: 7px; padding: 10px 16px;
      border-radius: 9px; font-size: 13.5px; font-weight: 700;
      background: var(--brand-dark); color: #fff;
    }
    .link-btn.secondary { background: #fff; color: var(--brand-dark); border: 1px solid var(--border); }
    .footer { text-align: center; font-size: 12px; color: var(--muted); padding-top: 4px; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="topbar">
      <div class="brand">
        <div class="brand-logo">
          <img src="./ops/assets/logo.webp" alt="Simple Marketing US" onerror="this.style.display='none'" />
        </div>
        <div>
          <div class="eyebrow"><?php echo esc($t['eyebrow']); ?></div>
          <h1 class="salon-title"><?php echo esc($client['salonName'] ?? 'Nail Salon'); ?></h1>
        </div>
      </div>
      <a class="lang-btn" href="<?php echo esc($switchUrl); ?>">
        <?php echo $lang === 'en' ? '🇻🇳 Xem Tiếng Việt' : '🇺🇸 Switch to English'; ?>
      </a>
    </div>

    <div class="hero-meta">
      <div>
        <div class="lbl"><?php echo esc($t['salonLabel']); ?></div>
        <div class="val"><?php echo esc(trim(($client['ownerName'] ?? '') . (!empty($client['stateCode']) ? ' • ' . $client['stateCode'] : ''))); ?></div>
        <div class="status-pill">● <?php echo esc($stageText); ?></div>
      </div>
      <div>
        <div class="lbl"><?php echo esc($t['pkgLabel']); ?></div>
        <div class="val"><?php echo esc($client['packageName'] ?? 'Marketing Package'); ?></div>
        <div style="font-size:12.5px;color:#CCFBF1;margin-top:4px;"><?php echo esc($client['billingCycle'] ?? ''); ?></div>
      </div>
      <div>
        <div class="lbl"><?php echo esc($t['periodLabel']); ?></div>
        <div class="val"><?php echo esc($fmtDate($client['startDate'] ?? '') . ' → ' . $fmtDate($client['expiresAt'] ?? '')); ?></div>
        <div style="font-size:12.5px;color:#99F6E4;margin-top:4px;font-weight:700;">
          <?php
            if ($daysRemaining !== null) {
                echo $daysRemaining >= 0 ? ('⏳ ' . $daysRemaining . ' ' . esc($t['daysLeft'])) : ('⚠️ ' . esc($t['expired']));
            }
          ?>
        </div>
      </div>
    </div>

    <div class="section-card">
      <h2 class="sec-title"><span>📈 <?php echo esc($t['growthTitle']); ?></span></h2>
      <div class="kpi-grid">
        <div class="kpi-box">
          <div class="k-lbl"><?php echo esc($t['ratingTitle']); ?></div>
          <div class="k-main">
            <span class="k-now"><?php echo number_format($curRating, 1); ?> ★</span>
            <?php if ($deltaRating > 0): ?>
              <span class="k-delta">+<?php echo number_format($deltaRating, 1); ?> ★</span>
            <?php endif; ?>
          </div>
          <div class="k-sub"><?php echo esc($t['before']); ?>: <strong><?php echo number_format($baseRating, 1); ?> ★</strong></div>
        </div>
        <div class="kpi-box">
          <div class="k-lbl"><?php echo esc($t['reviewsTitle']); ?></div>
          <div class="k-main">
            <span class="k-now"><?php echo number_format($curRev); ?></span>
            <?php if ($deltaRev > 0): ?>
              <span class="k-delta">+<?php echo number_format($deltaRev); ?> reviews</span>
            <?php endif; ?>
          </div>
          <div class="k-sub"><?php echo esc($t['before']); ?>: <strong><?php echo number_format($baseRev); ?></strong></div>
        </div>
        <div class="kpi-box">
          <div class="k-lbl"><?php echo esc($t['seoTitle']); ?></div>
          <div class="k-main">
            <span class="k-now" style="font-size:16px;line-height:1.35;"><?php echo esc($curSeo); ?></span>
          </div>
          <div class="k-sub"><?php echo esc($t['before']); ?>: <?php echo esc($baseSeo); ?></div>
        </div>
      </div>
    </div>

    <div class="section-card">
      <h2 class="sec-title">
        <span>🎯 <?php echo esc($t['delivTitle']); ?></span>
        <span class="badge-sm badge-done"><?php echo esc($doneTasks . '/' . count($tasks) . ' • ' . $taskPct . '%'); ?></span>
      </h2>
      <?php if (empty($deliverables)): ?>
        <div style="font-size:13.5px;color:#64748B;"><?php echo esc($t['noDeliv']); ?></div>
      <?php else: ?>
        <div class="deliv-list">
          <?php foreach ($deliverables as $d):
            $curD = (int)($d['completed'] ?? ($d['current'] ?? 0));
            $tgtD = max(1, (int)($d['target'] ?? 1));
            $unitD = trim((string)($d['unit'] ?? ''));
            $pctD = min(100, (int)round(($curD / $tgtD) * 100));
          ?>
            <div class="deliv-row">
              <div class="d-top">
                <span><?php echo esc($d['label'] ?? 'Deliverable'); ?></span>
                <span style="color:#0F766E;"><?php echo esc($curD . ' / ' . $tgtD . ($unitD !== '' ? ' ' . $unitD : '') . ' (' . $pctD . '%)'); ?></span>
              </div>
              <div class="bar-track"><div class="bar-fill" style="width:<?php echo $pctD; ?>%;"></div></div>
            </div>
          <?php endforeach; ?>
        </div>
      <?php endif; ?>
    </div>

    <?php if (!empty($client['hasHardware']) && (!empty($vault['shippingStatus']) || !empty($vault['trackingNumber']))): ?>
      <div class="section-card">
        <h2 class="sec-title"><span>📦 <?php echo esc($t['shippingTitle']); ?></span></h2>
        <div style="display:flex;flex-wrap:wrap;gap:14px;font-size:14px;">
          <div>Status: <strong style="color:#0F766E;"><?php echo esc($vault['shippingStatus'] ?? 'Đang chuẩn bị'); ?></strong></div>
          <?php if (!empty($vault['trackingNumber'])): ?>
            <div><?php echo esc($t['trackingNo']); ?>: <code style="background:#F1F5F9;padding:3px 8px;border-radius:6px;font-weight:700;"><?php echo esc($vault['trackingNumber']); ?></code></div>
          <?php endif; ?>
        </div>
      </div>
    <?php endif; ?>

    <?php if (!empty($tasks)): ?>
      <div class="section-card">
        <h2 class="sec-title"><span>✅ <?php echo esc($t['tasksTitle']); ?></span></h2>
        <div class="check-list">
          <?php foreach ($tasks as $tk):
            $isDone = !empty($tk['done']);
          ?>
            <div class="check-item <?php echo $isDone ? 'is-done' : ''; ?>">
              <span><?php echo $isDone ? '✅ ' : '⏳ '; ?><?php echo esc($tk['title'] ?? ''); ?></span>
              <span class="badge-sm <?php echo $isDone ? 'badge-done' : 'badge-prog'; ?>">
                <?php echo esc($isDone ? $t['done'] : $t['inProg']); ?>
              </span>
            </div>
          <?php endforeach; ?>
        </div>
      </div>
    <?php endif; ?>

    <?php if (!empty($mktLogs)): ?>
      <div class="section-card">
        <h2 class="sec-title"><span>📝 <?php echo esc($t['updatesTitle']); ?></span></h2>
        <div class="check-list">
          <?php foreach (array_slice($mktLogs, 0, 10) as $ml): ?>
            <div class="log-item">
              <div class="log-date"><?php echo esc($fmtDate($ml['at'] ?? '')); ?></div>
              <div><?php echo esc($ml['text'] ?? ''); ?></div>
            </div>
          <?php endforeach; ?>
        </div>
      </div>
    <?php endif; ?>

    <?php if (!empty($vault['googleMapsUrl']) || !empty($vault['websiteUrl'])): ?>
      <div class="action-links">
        <?php if (!empty($vault['googleMapsUrl'])): ?>
          <a class="link-btn" href="<?php echo esc($vault['googleMapsUrl']); ?>" target="_blank" rel="noopener">📍 <?php echo esc($t['openMaps']); ?></a>
        <?php endif; ?>
        <?php if (!empty($vault['websiteUrl'])): ?>
          <a class="link-btn secondary" href="<?php echo esc($vault['websiteUrl']); ?>" target="_blank" rel="noopener">🌐 <?php echo esc($t['openWeb']); ?></a>
        <?php endif; ?>
      </div>
    <?php endif; ?>

    <div class="footer">
      <?php echo esc($t['footerNote']); ?> • Simple Marketing US
    </div>
  </div>
</body>
</html>
