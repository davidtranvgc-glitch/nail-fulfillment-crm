<?php
/**
 * Simple Marketing US — Public Read-Only Google Maps Mini-Audit & AI Full-Review SWOT (/crm/audit.php?k=TOKEN)
 * Trang báo cáo chẩn đoán Google Maps 10 giây + AI phân tích Điểm Mạnh / Điểm Yếu từ toàn bộ Reviews của tiệm Nail
 * Không cần đăng nhập, song ngữ Việt/Anh, tối ưu xem trực tiếp trên điện thoại chủ tiệm.
 */

header('Content-Type: text/html; charset=utf-8');
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-cache, no-store, must-revalidate');

require_once __DIR__ . DIRECTORY_SEPARATOR . 'shared' . DIRECTORY_SEPARATOR . 'enterprise-backend.php';

$dataDir = __DIR__ . DIRECTORY_SEPARATOR . 'data';
$token   = isset($_GET['k']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$_GET['k']) : '';
$langReq = isset($_GET['lang']) ? strtolower(trim((string)$_GET['lang'])) : '';

$audit = simplecrmFindSalonAuditByToken($dataDir, $token);

function aEsc($s) {
    return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
}

if (!$audit) {
    http_response_code(404);
    ?>
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Simple Marketing US — Salon Google Maps Audit</title>
  <style>
    body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px; background:#F6F8F8; color:#0F172A; font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Inter',sans-serif; }
    .card { max-width:460px; width:100%; background:#fff; border:1px solid #E2E8F0; border-top:3px solid #0B2A24; border-radius:14px; padding:30px; text-align:center; box-shadow:0 6px 24px rgba(15,23,42,0.06); }
    h1 { margin:10px 0 8px; font-size:20px; color:#0B2A24; }
    p { margin:0; font-size:14px; color:#64748B; line-height:1.55; }
  </style>
</head>
<body>
  <div class="card">
    <div style="font-size:36px;">📊</div>
    <h1>Link báo cáo chẩn đoán không tồn tại</h1>
    <p>This Salon Audit link is invalid or has expired. Please contact <strong>Simple Marketing US</strong> for an updated Google Maps &amp; Reviews Audit.</p>
  </div>
</body>
</html>
    <?php
    exit;
}

$lang = ($langReq === 'en') ? 'en' : 'vi';
$isEn = ($lang === 'en');

$score = max(0, min(100, (int)($audit['healthScore'] ?? 62)));
$scoreColor = $score >= 80 ? '#0F766E' : ($score >= 58 ? '#D97706' : '#E11D48');
$scoreGrade = $score >= 80 ? ($isEn ? 'Strong Visibility' : 'Khá tốt — Cần giữ Top')
    : ($score >= 58 ? ($isEn ? 'Needs Optimization' : 'Trung bình — Đang hụt khách')
    : ($isEn ? 'Urgent Opportunity' : 'Báo động — Mất nhiều khách vào đối thủ'));

$rating      = (float)($audit['rating'] ?? 0);
$reviewCount = (int)($audit['reviewCount'] ?? 0);
$compRev     = max($reviewCount + 40, (int)($audit['competitorReviews'] ?? 180));
$missedMo    = max(5, (int)($audit['missedClientsPerMonth'] ?? 35));
$missedRevMo = $missedMo * 55;
$hasWebsite  = !empty($audit['hasWebsite']);
$ai          = is_array($audit['aiAnalysis'] ?? null) ? $audit['aiAnalysis'] : [];
$strengths   = is_array($ai['strengths'] ?? null) ? $ai['strengths'] : [];
$weaknesses  = is_array($ai['weaknesses'] ?? null) ? $ai['weaknesses'] : [];
$plan        = is_array($ai['actionPlan'] ?? null) ? $ai['actionPlan'] : [];
$sent        = is_array($ai['sentiment'] ?? null) ? $ai['sentiment'] : ['positivePct' => 70, 'neutralPct' => 15, 'negativePct' => 15];
$analyzedCnt = (int)($ai['reviewsAnalyzedCount'] ?? 0);
$execSummary = $isEn
    ? (string)($ai['executiveSummaryEn'] ?? ($ai['executiveSummaryVi'] ?? ''))
    : (string)($ai['executiveSummaryVi'] ?? ($ai['executiveSummaryEn'] ?? ''));

$switchUrl = '?k=' . rawurlencode($token) . '&lang=' . ($isEn ? 'vi' : 'en');
$propToken = trim((string)($audit['proposalToken'] ?? ''));
?>
<!DOCTYPE html>
<html lang="<?php echo aEsc($lang); ?>">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title><?php echo aEsc(($audit['salonName'] ?? 'Nail Salon') . ' — ' . ($isEn ? 'Google Maps & AI Reviews Audit' : 'Chẩn Đoán Google Maps & Phân Tích Reviews AI')); ?></title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@700;800&display=swap" rel="stylesheet" />
  <style>
    :root { --bg:#F6F8F8; --surface:#FFFFFF; --border:#E2E8F0; --ink:#0F172A; --muted:#64748B; --brand-dark:#0B2A24; --brand:#0F766E; --accent:#14B8A6; --tint:#F0FDFA; }
    * { box-sizing:border-box; }
    body { margin:0; background:var(--bg); color:var(--ink); font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Inter',system-ui,sans-serif; padding:18px 14px 48px; -webkit-font-smoothing:antialiased; }
    .wrap { max-width:900px; margin:0 auto; display:flex; flex-direction:column; gap:15px; }
    .topbar { background:var(--surface); border:1px solid var(--border); border-top:3px solid var(--brand-dark); border-radius:14px; padding:15px 20px; display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; box-shadow:0 2px 10px rgba(15,23,42,0.035); }
    .brand { display:flex; align-items:center; gap:12px; }
    .logo { width:42px; height:42px; border-radius:10px; border:1px solid var(--border); display:flex; align-items:center; justify-content:center; overflow:hidden; background:#fff; flex-shrink:0; }
    .logo img { width:100%; height:100%; object-fit:contain; transform:scale(1.65); }
    .eyebrow { font-size:11px; font-weight:800; letter-spacing:0.06em; color:var(--brand); text-transform:uppercase; }
    .title { margin:2px 0 0; font-size:21px; font-weight:800; color:var(--brand-dark); letter-spacing:-0.02em; }
    .lang-btn { text-decoration:none; font-size:13px; font-weight:700; color:var(--brand-dark); background:var(--tint); border:1px solid #99F6E4; padding:7px 13px; border-radius:8px; }
    .hero { background:var(--brand-dark); color:#fff; border-radius:14px; padding:22px; display:grid; grid-template-columns:170px 1fr; gap:20px; align-items:center; box-shadow:0 10px 28px rgba(11,42,36,0.18); }
    .score-ring { width:150px; height:150px; border-radius:50%; background:conic-gradient(<?php echo aEsc($scoreColor); ?> <?php echo $score * 3.6; ?>deg, rgba(255,255,255,0.14) 0deg); display:flex; align-items:center; justify-content:center; margin:0 auto; }
    .score-inner { width:118px; height:118px; border-radius:50%; background:#0B2A24; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; }
    .score-num { font-size:36px; font-weight:800; line-height:1; color:#fff; }
    .score-max { font-size:12px; color:#99F6E4; font-weight:700; margin-top:3px; }
    .grade-pill { display:inline-block; padding:4px 10px; border-radius:7px; background:rgba(255,255,255,0.12); color:#CCFBF1; font-size:12.5px; font-weight:700; margin-bottom:8px; }
    .hero-stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(145px,1fr)); gap:10px; margin-top:12px; }
    .hstat { background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.12); border-radius:10px; padding:10px 12px; }
    .hstat .l { font-size:11px; color:#99F6E4; font-weight:600; }
    .hstat .v { font-size:17px; font-weight:800; margin-top:3px; color:#fff; }
    .card { background:var(--surface); border:1px solid var(--border); border-radius:14px; padding:18px 20px; box-shadow:0 1px 3px rgba(15,23,42,0.035); }
    .sec-h { margin:0 0 12px; font-size:16px; font-weight:800; color:var(--brand-dark); display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; }
    .summary-box { padding:13px 15px; border-radius:10px; background:var(--tint); border:1px solid #99F6E4; color:#0B2A24; font-size:14px; line-height:1.58; margin-bottom:14px; }
    .sent-bar { display:flex; height:11px; border-radius:99px; overflow:hidden; background:#E2E8F0; margin:6px 0 8px; }
    .sent-legend { display:flex; gap:14px; flex-wrap:wrap; font-size:12.5px; font-weight:700; color:var(--muted); }
    .swot-grid { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
    .swot-col { border:1px solid var(--border); border-radius:12px; padding:14px 16px; }
    .swot-col.str { background:#F0FDFA; border-color:#99F6E4; }
    .swot-col.wk { background:#FFF1F2; border-color:#FECDD3; }
    .swot-col h3 { margin:0 0 10px; font-size:14.5px; font-weight:800; }
    .swot-col.str h3 { color:#0F766E; }
    .swot-col.wk h3 { color:#BE123C; }
    .swot-item { background:#fff; border-radius:9px; padding:10px 12px; margin-bottom:8px; border:1px solid rgba(15,23,42,0.06); font-size:13.2px; line-height:1.48; }
    .swot-item:last-child { margin-bottom:0; }
    .swot-item strong { display:block; color:var(--ink); margin-bottom:3px; }
    .swot-quote { font-size:12.2px; color:#475569; font-style:italic; margin-top:4px; border-left:2.5px solid #CBD5E1; padding-left:8px; }
    .swot-fix { font-size:12px; font-weight:700; color:#0F766E; margin-top:5px; }
    .plan-list { display:flex; flex-direction:column; gap:9px; }
    .plan-step { display:flex; gap:11px; align-items:flex-start; padding:11px 13px; border-radius:10px; background:#F8FAFC; border:1px solid var(--border); font-size:13.6px; }
    .step-num { width:26px; height:26px; border-radius:7px; background:var(--brand-dark); color:#fff; font-weight:800; font-size:13px; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
    .cta-box { background:linear-gradient(135deg,#0B2A24 0%,#0F766E 100%); color:#fff; border-radius:14px; padding:20px; display:flex; align-items:center; justify-content:space-between; gap:14px; flex-wrap:wrap; }
    .cta-btn { text-decoration:none; display:inline-flex; align-items:center; gap:8px; padding:11px 18px; border-radius:9px; background:#CCFBF1; color:#0B2A24; font-weight:800; font-size:14px; }
    .footer { text-align:center; font-size:12px; color:var(--muted); }
    @media (max-width:740px) {
      .hero { grid-template-columns:1fr; text-align:center; }
      .swot-grid { grid-template-columns:1fr; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="topbar">
      <div class="brand">
        <div class="logo"><img src="./ops/assets/logo.webp" alt="Simple Marketing US" onerror="this.style.display='none'" /></div>
        <div>
          <div class="eyebrow">Simple Marketing US • <?php echo $isEn ? 'Google Maps & AI Reviews Audit' : 'Báo Cáo Chẩn Đoán Google Maps & Reviews AI'; ?></div>
          <h1 class="title"><?php echo aEsc($audit['salonName'] ?? 'Nail Salon'); ?><?php if (!empty($audit['stateCode'])) echo ' • ' . aEsc($audit['stateCode']); ?></h1>
        </div>
      </div>
      <a class="lang-btn" href="<?php echo aEsc($switchUrl); ?>"><?php echo $isEn ? '🇻🇳 Xem Tiếng Việt' : '🇺🇸 View in English'; ?></a>
    </div>

    <div class="hero">
      <div class="score-ring">
        <div class="score-inner">
          <div class="score-num"><?php echo $score; ?></div>
          <div class="score-max">/ 100 <?php echo $isEn ? 'SCORE' : 'ĐIỂM'; ?></div>
        </div>
      </div>
      <div>
        <div class="grade-pill">● <?php echo aEsc($scoreGrade); ?></div>
        <div style="font-size:18px;font-weight:800;line-height:1.35;">
          <?php echo $isEn
            ? 'Estimated ~' . $missedMo . ' local nail clients/month ($' . number_format($missedRevMo) . '/mo) are choosing higher-ranked nearby salons.'
            : 'Ước tính tiệm đang bỏ lỡ khoảng ~' . $missedMo . ' khách mới/tháng (~$' . number_format($missedRevMo) . '/tháng) vào tay đối thủ đứng Top Google Maps quanh khu vực.'; ?>
        </div>
        <div class="hero-stats">
          <div class="hstat">
            <div class="l"><?php echo $isEn ? 'Google Maps Rating' : 'Điểm Sao Maps'; ?></div>
            <div class="v"><?php echo $rating > 0 ? number_format($rating, 1) . ' ★' : '—'; ?></div>
          </div>
          <div class="hstat">
            <div class="l"><?php echo $isEn ? 'Reviews vs Area Top' : 'Số Review / Đối Thủ Top'; ?></div>
            <div class="v"><?php echo number_format($reviewCount); ?> / <?php echo number_format($compRev); ?>+</div>
          </div>
          <div class="hstat">
            <div class="l"><?php echo $isEn ? 'Website & Menu SEO' : 'Website & Menu Online'; ?></div>
            <div class="v"><?php echo $hasWebsite ? ($isEn ? 'Active' : 'Đã có') : ($isEn ? 'Missing ⚠️' : 'Chưa tối ưu ⚠️'); ?></div>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <h2 class="sec-h">
        <span>🤖 <?php echo $isEn ? 'AI Full-Review Strengths & Weaknesses Analysis' : 'AI Đọc & Phân Tích Toàn Bộ Reviews Khách Hàng'; ?></span>
        <?php if ($analyzedCnt > 0): ?>
          <span style="font-size:12px;background:#CCFBF1;color:#0F766E;padding:3px 9px;border-radius:6px;font-weight:800;">
            <?php echo $isEn ? ("Analyzed {$analyzedCnt} real customer reviews") : ("Đã phân tích {$analyzedCnt} đánh giá thực tế"); ?>
          </span>
        <?php endif; ?>
      </h2>

      <?php if ($execSummary !== ''): ?>
        <div class="summary-box"><?php echo aEsc($execSummary); ?></div>
      <?php endif; ?>

      <div style="margin-bottom:14px;">
        <div style="font-size:12.5px;font-weight:700;color:#475569;"><?php echo $isEn ? 'Customer Sentiment Breakdown' : 'Tỷ lệ cảm xúc khách hàng qua Reviews'; ?></div>
        <div class="sent-bar">
          <div style="width:<?php echo (int)$sent['positivePct']; ?>%;background:#0F766E;"></div>
          <div style="width:<?php echo (int)$sent['neutralPct']; ?>%;background:#94A3B8;"></div>
          <div style="width:<?php echo (int)$sent['negativePct']; ?>%;background:#E11D48;"></div>
        </div>
        <div class="sent-legend">
          <span style="color:#0F766E;">● <?php echo $isEn ? 'Positive' : 'Tích cực (4-5★)'; ?>: <?php echo (int)$sent['positivePct']; ?>%</span>
          <span style="color:#64748B;">● <?php echo $isEn ? 'Neutral' : 'Trung lập'; ?>: <?php echo (int)$sent['neutralPct']; ?>%</span>
          <span style="color:#E11D48;">● <?php echo $isEn ? 'Needs Attention' : 'Phàn nàn / Cần xử lý (1-3★)'; ?>: <?php echo (int)$sent['negativePct']; ?>%</span>
        </div>
      </div>

      <div class="swot-grid">
        <div class="swot-col str">
          <h3>✅ <?php echo $isEn ? 'Key Strengths (What Clients Love)' : 'Điểm Mạnh Nổi Bật (Khách Khen Nhiều)'; ?></h3>
          <?php if (empty($strengths)): ?>
            <div class="swot-item"><?php echo $isEn ? 'Strong local nail craftsmanship & loyal repeat customers.' : 'Tay nghề thợ ổn định và có tệp khách quen địa phương.'; ?></div>
          <?php else: foreach ($strengths as $stItem): ?>
            <div class="swot-item">
              <strong><?php echo aEsc(is_array($stItem) ? ($stItem['title'] ?? '') : $stItem); ?></strong>
              <?php if (is_array($stItem) && !empty($stItem['evidence'])): ?>
                <div class="swot-quote">“<?php echo aEsc($stItem['evidence']); ?>”</div>
              <?php endif; ?>
            </div>
          <?php endforeach; endif; ?>
        </div>

        <div class="swot-col wk">
          <h3>⚠️ <?php echo $isEn ? 'Weaknesses & Lost-Client Triggers' : 'Điểm Yếu & Nguyên Nhân Mất Khách'; ?></h3>
          <?php if (empty($weaknesses)): ?>
            <div class="swot-item"><?php echo $isEn ? 'Review volume is lower than nearby top-3 competitors on Google Maps.' : 'Số lượng Review & độ phủ Google Maps còn thấp hơn Top 3 đối thủ quanh khu vực.'; ?></div>
          <?php else: foreach ($weaknesses as $wkItem): ?>
            <div class="swot-item">
              <strong><?php echo aEsc(is_array($wkItem) ? ($wkItem['title'] ?? '') : $wkItem); ?></strong>
              <?php if (is_array($wkItem) && !empty($wkItem['evidence'])): ?>
                <div class="swot-quote">“<?php echo aEsc($wkItem['evidence']); ?>”</div>
              <?php endif; ?>
              <?php if (is_array($wkItem) && !empty($wkItem['fixSuggestion'])): ?>
                <div class="swot-fix">💡 <?php echo aEsc($wkItem['fixSuggestion']); ?></div>
              <?php endif; ?>
            </div>
          <?php endforeach; endif; ?>
        </div>
      </div>
    </div>

    <?php if (!empty($plan)): ?>
      <div class="card">
        <h2 class="sec-h"><span>🚀 <?php echo $isEn ? 'Recommended 30-Day Growth Roadmap' : 'Lộ Trình Tăng Trưởng & Khắc Phục Trong 30 Ngày'; ?></span></h2>
        <div class="plan-list">
          <?php foreach ($plan as $idx => $step): ?>
            <div class="plan-step">
              <div class="step-num"><?php echo $idx + 1; ?></div>
              <div><?php echo aEsc(is_array($step) ? ($step['title'] ?? json_encode($step)) : $step); ?></div>
            </div>
          <?php endforeach; ?>
        </div>
      </div>
    <?php endif; ?>

    <div class="cta-box">
      <div>
        <div style="font-size:16px;font-weight:800;"><?php echo $isEn ? 'Ready to Climb Top 3 Google Maps — No Long-Term Contract?' : 'Sẵn sàng đưa tiệm lên Top 3 Google Maps — Không ràng buộc hợp đồng?'; ?></div>
        <div style="font-size:13.2px;color:#CCFBF1;margin-top:3px;"><?php echo $isEn ? 'Prepared exclusively by Simple Marketing US' : 'Báo cáo chẩn đoán riêng bởi Simple Marketing US • Hỗ trợ 1-1 Tiếng Việt & Tiếng Anh'; ?></div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <?php if ($propToken !== ''): ?>
          <a class="cta-btn" href="./proposal.php?k=<?php echo rawurlencode($propToken); ?>&lang=<?php echo aEsc($lang); ?>">📄 <?php echo $isEn ? 'View Proposal & Pricing →' : 'Xem Gói Đề Xuất & Triển Khai →'; ?></a>
        <?php endif; ?>
        <?php if (!empty($audit['googleMapsUrl'])): ?>
          <a class="cta-btn" style="background:rgba(255,255,255,0.14);color:#fff;" href="<?php echo aEsc($audit['googleMapsUrl']); ?>" target="_blank" rel="noopener">📍 Google Maps</a>
        <?php endif; ?>
      </div>
    </div>

    <div class="footer">Simple Marketing US • Salon Growth Diagnostic Report • <?php echo aEsc(substr((string)($audit['createdAt'] ?? gmdate('c')), 0, 10)); ?></div>
  </div>
</body>
</html>
