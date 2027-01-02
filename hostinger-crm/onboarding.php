<?php
/**
 * Simple Marketing US — 1-Tap Branded Salon Onboarding Portal (/crm/onboarding.php?k=TOKEN)
 * Chủ tiệm mở link trực tiếp trên simplemarketingus.com (không cần đăng nhập / không cần PIN):
 *   - Chế độ 1 (Mặc định): Biểu mẫu Setup nhanh 1 chạm (Điền thông tin tiệm, giờ mở cửa, Google Maps, giao máy POS, tải ảnh Menu/tiệm) -> Tự đồng bộ thẳng về CRM Vận Hành (/crm/ops) & bắn Push báo Sale/Setup!
 *   - Chế độ 2 (Tùy chọn): Mở / nhúng trực tiếp Form Google Sites (sites.google.com/view/simplemarketing-cngngknailsalo/full-page-embed)
 */

header('Content-Type: text/html; charset=utf-8');
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-cache, no-store, must-revalidate');

require_once __DIR__ . DIRECTORY_SEPARATOR . 'shared' . DIRECTORY_SEPARATOR . 'enterprise-backend.php';

$DEFAULT_GSITES = 'https://sites.google.com/view/simplemarketing-cngngknailsalo/full-page-embed';

$dataDir  = __DIR__ . DIRECTORY_SEPARATOR . 'data';
$token    = isset($_GET['k']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$_GET['k']) : '';
$langReq  = isset($_GET['lang']) ? strtolower(trim((string)$_GET['lang'])) : '';
$editMode = isset($_GET['edit']) && $_GET['edit'] === '1';
$onb      = $token !== '' ? simplecrmFindOnboardingByToken($dataDir, $token) : null;

function oEsc($s) {
    return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
}

if (!$onb) {
    http_response_code(404);
    ?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Simple Marketing US — Salon Onboarding Form</title>
  <style>
    body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px; background:#F6F8F8; color:#0F172A; font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Inter',sans-serif; }
    .card { max-width:500px; width:100%; background:#fff; border:1px solid #E2E8F0; border-top:3px solid #0B2A24; border-radius:14px; padding:30px; text-align:center; }
    .btn { display:inline-block; margin-top:14px; padding:11px 22px; border-radius:10px; background:#0F766E; color:#fff; text-decoration:none; font-weight:700; font-size:14px; }
  </style>
</head>
<body>
  <div class="card">
    <div style="font-size:36px;">📋</div>
    <h1 style="font-size:20px;color:#0B2A24;margin:10px 0 8px;">Onboarding Link Not Found</h1>
    <p style="font-size:14px;color:#64748B;line-height:1.55;">This personalized link may be invalid or expired. You can still submit your salon setup details using our standard portal below, or contact <strong>Simple Marketing US</strong> at <strong>713-972-6667</strong>.</p>
    <a class="btn" href="<?php echo oEsc($DEFAULT_GSITES); ?>" target="_blank" rel="noopener">Open Standard Setup Form →</a>
  </div>
</body>
</html>
    <?php
    exit;
}

$defaultLang = (($onb['defaultLang'] ?? 'en') === 'vi') ? 'vi' : 'en';
$lang = ($langReq === 'vi' || $langReq === 'en') ? $langReq : $defaultLang;
$isEn = ($lang === 'en');
$isSubmitted = (($onb['status'] ?? '') === 'submitted') && !$editMode;
$switchUrl   = '?k=' . rawurlencode($token) . '&lang=' . ($isEn ? 'vi' : 'en') . ($editMode ? '&edit=1' : '');
$editUrl     = '?k=' . rawurlencode($token) . '&lang=' . rawurlencode($lang) . '&edit=1';
$gSitesUrl   = !empty($onb['googleSitesUrl']) ? (string)$onb['googleSitesUrl'] : $DEFAULT_GSITES;
$sub         = is_array($onb['submittedData'] ?? null) ? $onb['submittedData'] : [];
$uploaded    = is_array($onb['uploadedFiles'] ?? null) ? $onb['uploadedFiles'] : [];

$vSalon   = $sub['salonName'] ?? ($onb['salonName'] ?? '');
$vOwner   = $sub['ownerName'] ?? ($onb['ownerName'] ?? '');
$vCell    = $sub['mobilePhone'] ?? ($onb['phone'] ?? '');
$vLand    = $sub['salonPhone'] ?? ($onb['salonPhone'] ?? '');
$vEmail   = $sub['email'] ?? ($onb['email'] ?? '');
$vAddr    = $sub['address'] ?? ($onb['address'] ?? '');
$vState   = $sub['stateCode'] ?? ($onb['stateCode'] ?? '');
$vHours   = $sub['businessHours'] ?? 'Mon–Sat: 9:30 AM – 7:00 PM | Sun: 11:00 AM – 5:00 PM';
$vLangPref= $sub['preferredLanguage'] ?? ($isEn ? 'English' : 'Tiếng Việt');
$vMaps    = $sub['googleMapsUrl'] ?? ($onb['googleMapsUrl'] ?? '');
$vWeb     = $sub['websiteUrl'] ?? '';
$vSocial  = $sub['socialLinks'] ?? '';
$vCore    = $sub['coreServices'] ?? '';
$vPromo   = $sub['keyPromotions'] ?? '';
$vBrand   = $sub['brandColors'] ?? '';
$vNotes   = $sub['specialNotes'] ?? '';
$vHasPos  = isset($sub['needsPosShipping']) ? !empty($sub['needsPosShipping']) : !empty($onb['includesPos']);
$vShipAdr = $sub['posShippingAddress'] ?? $vAddr;
$vShipRcv = $sub['posReceiverName'] ?? $vOwner;
$vShipPh  = $sub['posReceiverPhone'] ?? $vCell;
$vTables  = $sub['stationCount'] ?? '';
?>
<!DOCTYPE html>
<html lang="<?php echo oEsc($lang); ?>">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title><?php echo oEsc(($vSalon ?: 'Nail Salon') . ' — ' . ($isEn ? 'Salon Onboarding Form | Simple Marketing US' : 'Phiếu Thông Tin Setup Tiệm | Simple Marketing US')); ?></title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    :root { --bg:#F6F8F8; --surface:#fff; --border:#E2E8F0; --ink:#0F172A; --muted:#64748B; --brand-dark:#0B2A24; --brand:#0F766E; --accent:#14B8A6; --tint:#F0FDFA; }
    * { box-sizing:border-box; }
    body { margin:0; background:var(--bg); color:var(--ink); font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Inter',system-ui,sans-serif; padding:18px 14px 56px; line-height:1.45; }
    .wrap { max-width:820px; margin:0 auto; display:flex; flex-direction:column; gap:15px; }
    .topbar { background:var(--surface); border:1px solid var(--border); border-top:3px solid var(--brand-dark); border-radius:14px; padding:14px 18px; display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; }
    .brand { display:flex; align-items:center; gap:11px; }
    .logo { width:40px; height:40px; border-radius:9px; border:1px solid var(--border); display:flex; align-items:center; justify-content:center; overflow:hidden; background:#fff; }
    .logo img { width:100%; height:100%; object-fit:contain; transform:scale(1.65); }
    .lang-btn { text-decoration:none; font-size:12.5px; font-weight:700; color:var(--brand-dark); background:var(--tint); border:1px solid #99F6E4; padding:7px 13px; border-radius:8px; }
    .hero { background:linear-gradient(135deg,#0B2A24 0%,#0F766E 100%); color:#fff; border-radius:14px; padding:22px; box-shadow:0 10px 26px rgba(11,42,36,0.16); }
    .pill { display:inline-block; padding:4px 10px; border-radius:7px; background:rgba(20,184,166,0.24); color:#CCFBF1; font-size:12px; font-weight:700; margin-bottom:8px; }
    .mode-switch { display:flex; gap:8px; flex-wrap:wrap; background:var(--surface); border:1px solid var(--border); border-radius:12px; padding:7px; }
    .mode-tab { flex:1; min-width:210px; border:1px solid transparent; background:transparent; border-radius:9px; padding:10px 14px; font-size:13.5px; font-weight:700; color:#475569; cursor:pointer; text-align:center; text-decoration:none; display:inline-flex; align-items:center; justify-content:center; gap:6px; }
    .mode-tab.active { background:#0B2A24; color:#fff; }
    .mode-tab:not(.active):hover { background:#F0FDFA; color:#0F766E; border-color:#99F6E4; }
    .card { background:var(--surface); border:1px solid var(--border); border-radius:14px; padding:20px; }
    .card h2 { margin:0 0 4px; font-size:15.5px; font-weight:800; color:var(--brand-dark); display:flex; align-items:center; gap:7px; }
    .card-sub { margin:0 0 14px; font-size:12.8px; color:var(--muted); }
    .grid-2 { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
    .grid-3 { display:grid; grid-template-columns:1fr 1fr 1fr; gap:12px; }
    @media (max-width:640px) { .grid-2, .grid-3 { grid-template-columns:1fr; } }
    label.fld { display:flex; flex-direction:column; gap:5px; font-size:12.8px; font-weight:700; color:#334155; }
    .inp, .ta, .sel { width:100%; border-radius:9px; border:1px solid #CBD5E1; background:#fff; color:var(--ink); font-family:inherit; font-size:14px; padding:9px 11px; }
    .inp:focus, .ta:focus, .sel:focus { outline:none; border-color:#0F766E; box-shadow:0 0 0 3px rgba(20,184,166,0.16); }
    .ta { min-height:76px; resize:vertical; }
    .upload-zone { border:1.5px dashed #14B8A6; background:var(--tint); border-radius:12px; padding:18px; text-align:center; cursor:pointer; transition:all .15s; }
    .upload-zone:hover { background:#E6FFFA; }
    .thumb-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(115px,1fr)); gap:10px; margin-top:12px; }
    .thumb-item { position:relative; border:1px solid #CBD5E1; border-radius:9px; overflow:hidden; background:#F8FAFC; }
    .thumb-item img { width:100%; height:92px; object-fit:cover; display:block; }
    .thumb-cap { font-size:11px; padding:4px 6px; color:#334155; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .thumb-del { position:absolute; top:4px; right:4px; width:22px; height:22px; border-radius:50%; border:none; background:rgba(15,23,42,0.78); color:#fff; font-size:12px; cursor:pointer; }
    .security-note { background:#F8FAFC; border:1px solid #E2E8F0; border-left:3.5px solid #0F766E; border-radius:10px; padding:11px 14px; font-size:12.8px; color:#334155; }
    .btn-submit { width:100%; height:50px; border:none; border-radius:11px; background:linear-gradient(135deg,#0B2A24 0%,#0F766E 100%); color:#fff; font-size:15.5px; font-weight:800; cursor:pointer; box-shadow:0 8px 22px rgba(15,118,110,0.28); }
    .btn-submit:disabled { opacity:0.6; cursor:not-allowed; }
    .btn-mini { border:1px solid #99F6E4; background:#F0FDFA; color:#0F766E; border-radius:7px; padding:5px 10px; font-size:12px; font-weight:700; cursor:pointer; }
    .done-banner { background:#ECFDF5; border:2px solid #10B981; border-radius:14px; padding:26px 22px; text-align:center; color:#065F46; }
    .gsites-frame { width:100%; height:760px; border:1px solid #CBD5E1; border-radius:12px; background:#fff; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="topbar">
      <div class="brand">
        <div class="logo"><img src="./ops/assets/logo.webp" alt="Simple Marketing US" onerror="this.style.display='none'" /></div>
        <div>
          <div style="font-size:11px;font-weight:800;letter-spacing:.06em;color:#0F766E;text-transform:uppercase;">Simple Marketing US • <?php echo $isEn ? 'Client Onboarding Portal' : 'Cổng Nộp Hồ Sơ Setup Tiệm'; ?></div>
          <div style="font-size:19px;font-weight:800;color:#0B2A24;"><?php echo oEsc($vSalon ?: ($isEn ? 'Welcome New Partner' : 'Chào Mừng Đối Tác Mới')); ?></div>
        </div>
      </div>
      <a class="lang-btn" href="<?php echo oEsc($switchUrl); ?>"><?php echo $isEn ? '🇻🇳 Tiếng Việt' : '🇺🇸 English'; ?></a>
    </div>

    <div class="hero">
      <div class="pill">✓ <?php echo $isEn ? 'Takes 5–10 Minutes • Strictly Confidential • No Passwords Ever Required' : 'Chỉ mất 5–10 phút • Bảo mật tuyệt đối • Không bao giờ hỏi mật khẩu'; ?></div>
      <div style="font-size:21px;font-weight:800;"><?php echo $isEn ? 'Salon Setup & Onboarding Information' : 'Phiếu Thông Tin Triển Khai & Setup Tiệm Nail'; ?></div>
      <div style="font-size:13.5px;color:#CCFBF1;margin-top:5px;">
        <?php if (!empty($onb['packageName'])): ?>
          <?php echo $isEn ? 'Package:' : 'Gói dịch vụ:'; ?> <strong><?php echo oEsc($onb['packageName']); ?></strong>
        <?php endif; ?>
        <?php if (!empty($onb['salesRep'])): ?>
          <?php echo (!empty($onb['packageName']) ? ' • ' : '') . ($isEn ? 'Dedicated Advisor:' : 'Chuyên viên phụ trách:'); ?> <strong><?php echo oEsc($onb['salesRep']); ?></strong>
        <?php endif; ?>
      </div>
      <?php if (!empty($onb['customNote'])): ?>
        <div style="margin-top:10px;padding:9px 12px;border-radius:8px;background:rgba(255,255,255,0.12);font-size:13px;color:#ECFDF5;">
          <strong><?php echo $isEn ? 'Note from our team:' : 'Ghi chú từ đội ngũ triển khai:'; ?></strong> <?php echo oEsc($onb['customNote']); ?>
        </div>
      <?php endif; ?>
    </div>

    <!-- Chuyển đổi 1 chạm giữa Biểu mẫu trực tiếp trên simplemarketingus.com & Form Google Sites tích hợp -->
    <div class="mode-switch">
      <button type="button" class="mode-tab active" id="tabNativeForm">⚡ <?php echo $isEn ? 'Quick Setup Form (Direct Sync)' : 'Điền Form Nhanh 1-Chạm (Đồng bộ trực tiếp)'; ?></button>
      <button type="button" class="mode-tab" id="tabGsitesForm">🌐 <?php echo $isEn ? 'Google Sites Form Portal' : 'Mở Biểu Mẫu Google Sites Tích Hợp'; ?></button>
    </div>

    <!-- CHẾ ĐỘ 1: BIỂU MẪU NATIVE TRÊN SIMPLEMARKETINGUS.COM -->
    <div id="nativePane">
      <?php if ($isSubmitted): ?>
        <div class="done-banner">
          <div style="font-size:40px;">🎉</div>
          <h2 style="margin:6px 0;color:#065F46;justify-content:center;font-size:20px;"><?php echo $isEn ? 'Thank You! Your Onboarding Form Has Been Received.' : 'Cảm Ơn Anh/Chị! Chúng Tôi Đã Nhận Đủ Thông Tin Setup.'; ?></h2>
          <p style="margin:6px auto 12px;max-width:600px;font-size:14px;color:#047857;">
            <?php echo $isEn
              ? 'Our onboarding team has received your details and synced them directly to your salon workspace. Your dedicated Account Manager will reach out within 1 business day to confirm your launch timeline.'
              : 'Đội ngũ Setup của Simple Marketing US đã nhận đầy đủ thông tin và đồng bộ thẳng vào hồ sơ tiệm. Account Manager sẽ liên hệ xác nhận lộ trình triển khai trong vòng 1 ngày làm việc.'; ?>
          </p>
          <div style="font-size:12.5px;color:#065F46;margin-bottom:14px;">
            <?php echo $isEn ? 'Submitted at:' : 'Thời điểm gửi:'; ?> <strong><?php echo oEsc(substr((string)($onb['submittedAt'] ?? ''), 0, 16)); ?> UTC</strong>
            <?php if (!empty($uploaded)) echo ' • ' . count($uploaded) . ($isEn ? ' file(s) uploaded' : ' tệp ảnh đã tải lên'); ?>
          </div>
          <a href="<?php echo oEsc($editUrl); ?>" class="btn-mini" style="text-decoration:none;display:inline-block;padding:8px 14px;">✏️ <?php echo $isEn ? 'Update / Add More Information' : 'Chỉnh sửa / Bổ sung thêm thông tin'; ?></a>
        </div>
      <?php else: ?>
        <form id="onboardingForm" style="display:flex;flex-direction:column;gap:14px;">
          <!-- 1. SALON & CONTACT DETAILS -->
          <div class="card">
            <h2>1️⃣ <?php echo $isEn ? 'Salon & Contact Information' : 'Thông Tin Tiệm Nail & Liên Hệ'; ?></h2>
            <p class="card-sub"><?php echo $isEn ? 'Please confirm your exact business information as it should appear on Google Maps and marketing materials.' : 'Vui lòng điền chính xác thông tin tiệm để hiển thị chuẩn trên Google Maps & các ấn phẩm.'; ?></p>
            <div class="grid-2" style="margin-bottom:12px;">
              <label class="fld">
                <span><?php echo $isEn ? 'Salon Business Name (*)' : 'Tên tiệm Nail (*)'; ?></span>
                <input type="text" id="fSalonName" class="inp" required value="<?php echo oEsc($vSalon); ?>" placeholder="e.g. Luxury Nails & Spa" />
              </label>
              <label class="fld">
                <span><?php echo $isEn ? 'Owner / Manager Full Name (*)' : 'Tên Chủ tiệm / Quản lý (*)'; ?></span>
                <input type="text" id="fOwnerName" class="inp" required value="<?php echo oEsc($vOwner); ?>" placeholder="e.g. Lan Nguyen" />
              </label>
            </div>
            <div class="grid-3" style="margin-bottom:12px;">
              <label class="fld">
                <span><?php echo $isEn ? 'Owner Cell Phone (SMS/Zalo) (*)' : 'Số Di động Chủ tiệm (SMS) (*)'; ?></span>
                <input type="tel" id="fCellPhone" class="inp" required value="<?php echo oEsc($vCell); ?>" placeholder="(713) 000-0000" />
              </label>
              <label class="fld">
                <span><?php echo $isEn ? 'Salon Landline Phone' : 'Số bàn tại tiệm'; ?></span>
                <input type="tel" id="fSalonPhone" class="inp" value="<?php echo oEsc($vLand); ?>" placeholder="(713) 000-0000" />
              </label>
              <label class="fld">
                <span><?php echo $isEn ? 'Email Address' : 'Email nhận báo cáo'; ?></span>
                <input type="email" id="fEmail" class="inp" value="<?php echo oEsc($vEmail); ?>" placeholder="owner@salon.com" />
              </label>
            </div>
            <div class="grid-2" style="margin-bottom:12px;">
              <label class="fld">
                <span><?php echo $isEn ? 'Full Salon Street Address, City & ZIP (*)' : 'Địa chỉ đầy đủ của tiệm (Số nhà, Thành phố, ZIP) (*)'; ?></span>
                <input type="text" id="fAddress" class="inp" required value="<?php echo oEsc($vAddr); ?>" placeholder="e.g. 1234 Main St, Suite 105, Houston, TX 77072" />
              </label>
              <div class="grid-2">
                <label class="fld">
                  <span><?php echo $isEn ? 'State (2 letters)' : 'Tiểu bang (VD: TX, CA)'; ?></span>
                  <input type="text" id="fState" class="inp" maxlength="2" value="<?php echo oEsc($vState); ?>" placeholder="TX" />
                </label>
                <label class="fld">
                  <span><?php echo $isEn ? 'Preferred Language' : 'Ngôn ngữ ưu tiên'; ?></span>
                  <select id="fPrefLang" class="sel">
                    <option value="English" <?php echo ($vLangPref === 'English') ? 'selected' : ''; ?>>🇺🇸 English</option>
                    <option value="Tiếng Việt" <?php echo ($vLangPref !== 'English') ? 'selected' : ''; ?>>🇻🇳 Tiếng Việt</option>
                  </select>
                </label>
              </div>
            </div>
            <label class="fld">
              <span><?php echo $isEn ? 'Business Hours (Mon–Sun)' : 'Giờ mở cửa của tiệm (Thứ 2 – Chủ Nhật)'; ?></span>
              <input type="text" id="fHours" class="inp" value="<?php echo oEsc($vHours); ?>" placeholder="Mon–Sat: 9:30 AM – 7:00 PM | Sun: 11:00 AM – 5:00 PM" />
            </label>
          </div>

          <!-- 2. GOOGLE MAPS, WEBSITE & MARKETING BRIEF -->
          <div class="card">
            <h2>2️⃣ <?php echo $isEn ? 'Google Maps, Social & Marketing Brief' : 'Google Maps, Mạng Xã Hội & Định Hướng Marketing'; ?></h2>
            <p class="card-sub"><?php echo $isEn ? 'Share your links and highlight the services or offers you want us to promote first.' : 'Điền link hiện có và các dịch vụ/khuyến mãi mũi nhọn tiệm muốn đẩy mạnh.'; ?></p>
            <div class="grid-2" style="margin-bottom:12px;">
              <label class="fld">
                <span><?php echo $isEn ? 'Google Maps Link (if available)' : 'Link Google Maps của tiệm (nếu có)'; ?></span>
                <input type="url" id="fMapsUrl" class="inp" value="<?php echo oEsc($vMaps); ?>" placeholder="https://maps.google.com/..." />
              </label>
              <label class="fld">
                <span><?php echo $isEn ? 'Current Website (if any)' : 'Website hiện tại (nếu có)'; ?></span>
                <input type="text" id="fWebUrl" class="inp" value="<?php echo oEsc($vWeb); ?>" placeholder="https://yoursalon.com" />
              </label>
            </div>
            <div class="grid-2" style="margin-bottom:12px;">
              <label class="fld">
                <span><?php echo $isEn ? 'Facebook / Instagram / Booking Link' : 'Link Facebook / Instagram / Đặt lịch'; ?></span>
                <input type="text" id="fSocial" class="inp" value="<?php echo oEsc($vSocial); ?>" placeholder="Instagram @yoursalon, Facebook page..." />
              </label>
              <label class="fld">
                <span><?php echo $isEn ? 'Brand Colors / Aesthetic Preference' : 'Tông màu thương hiệu / Phong cách ưa thích'; ?></span>
                <input type="text" id="fBrand" class="inp" value="<?php echo oEsc($vBrand); ?>" placeholder="e.g. Luxury Gold & White, Minimalist Spa..." />
              </label>
            </div>
            <div class="grid-2" style="margin-bottom:12px;">
              <label class="fld">
                <span><?php echo $isEn ? 'Signature Services to Highlight' : 'Dịch vụ mũi nhọn muốn quảng bá mạnh'; ?></span>
                <textarea id="fCoreServices" class="ta" placeholder="<?php echo $isEn ? 'e.g. Gel-X, Dip Powder, Builder Gel, Deluxe Spa Pedicure, Waxing...' : 'VD: Gel-X, Dip Powder, Builder Gel, Spa Pedicure, Waxing...'; ?>"><?php echo oEsc($vCore); ?></textarea>
              </label>
              <label class="fld">
                <span><?php echo $isEn ? 'Current Promotions / Special Offers' : 'Chương trình khuyến mãi / Ưu đãi khách mới'; ?></span>
                <textarea id="fPromos" class="ta" placeholder="<?php echo $isEn ? 'e.g. 15% Off First Visit, $5 Off Deluxe Pedicure Mon–Wed...' : 'VD: Giảm 15% khách mới, Tặng Gift Card mùa lễ...'; ?>"><?php echo oEsc($vPromo); ?></textarea>
              </label>
            </div>
            <label class="fld">
              <span><?php echo $isEn ? 'Additional Notes for Our Setup & Marketing Team' : 'Ghi chú đặc biệt cho đội ngũ Setup & Marketing'; ?></span>
              <textarea id="fNotes" class="ta" placeholder="<?php echo $isEn ? 'Any special requests, target clientele, or upcoming grand opening dates...' : 'Yêu cầu riêng, đối tượng khách mục tiêu, lịch khai trương...'; ?>"><?php echo oEsc($vNotes); ?></textarea>
            </label>
          </div>

          <!-- 3. POS / HARDWARE DELIVERY (OPTIONAL) -->
          <div class="card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
              <h2 style="margin:0;">3️⃣ <?php echo $isEn ? 'POS / Equipment Shipping (If Included)' : 'Thông Tin Giao Máy POS / Ấn Phẩm (Nếu Gói Có Kèm)'; ?></h2>
              <label style="display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:700;color:#0F766E;cursor:pointer;">
                <input type="checkbox" id="chkNeedsPos" <?php echo $vHasPos ? 'checked' : ''; ?> style="width:16px;height:16px;accent-color:#0F766E;" />
                <span><?php echo $isEn ? 'My package includes POS / hardware delivery' : 'Gói của tôi có kèm máy POS / thiết bị gửi về tiệm'; ?></span>
              </label>
            </div>
            <div id="posFieldsWrap" style="<?php echo $vHasPos ? '' : 'display:none;'; ?>margin-top:10px;">
              <div style="margin-bottom:10px;display:flex;justify-content:flex-end;">
                <button type="button" class="btn-mini" id="btnCopySalonAddr">📋 <?php echo $isEn ? 'Same as Salon Address' : 'Dùng đúng địa chỉ tiệm ở trên'; ?></button>
              </div>
              <div class="grid-2" style="margin-bottom:10px;">
                <label class="fld">
                  <span><?php echo $isEn ? 'Shipping Address' : 'Địa chỉ nhận máy POS'; ?></span>
                  <input type="text" id="fShipAddr" class="inp" value="<?php echo oEsc($vShipAdr); ?>" placeholder="Street, Suite, City, State, ZIP" />
                </label>
                <label class="fld">
                  <span><?php echo $isEn ? 'Number of Manicure / Pedicure Stations' : 'Số bàn Nail & ghế Spa Pedicure tại tiệm'; ?></span>
                  <input type="text" id="fStations" class="inp" value="<?php echo oEsc($vTables); ?>" placeholder="e.g. 10 tables, 12 spa chairs" />
                </label>
              </div>
              <div class="grid-2">
                <label class="fld">
                  <span><?php echo $isEn ? 'On-Site Receiver Name' : 'Tên người nhận hàng tại tiệm'; ?></span>
                  <input type="text" id="fShipRcv" class="inp" value="<?php echo oEsc($vShipRcv); ?>" />
                </label>
                <label class="fld">
                  <span><?php echo $isEn ? 'Receiver Contact Phone' : 'SĐT người nhận hàng'; ?></span>
                  <input type="tel" id="fShipPhone" class="inp" value="<?php echo oEsc($vShipPh); ?>" />
                </label>
              </div>
            </div>
          </div>

          <!-- 4. UPLOAD MENU, LOGO & SALON PHOTOS -->
          <div class="card">
            <h2>4️⃣ <?php echo $isEn ? 'Upload Service Menu, Logo & Salon Photos (Optional)' : 'Tải Lên Bảng Giá Menu, Logo & Ảnh Tiệm (Tùy Chọn)'; ?></h2>
            <p class="card-sub"><?php echo $isEn ? 'Upload up to 6 clear photos straight from your phone (service menu, logo, interior, nail designs). Images are automatically optimized.' : 'Chụp hoặc chọn tối đa 6 ảnh rõ nét từ điện thoại (bảng giá menu, logo, không gian tiệm, mẫu nail). Ảnh tự động tối ưu dung lượng nhanh.'; ?></p>
            <div class="upload-zone" id="uploadDropZone">
              <div style="font-size:28px;">📸</div>
              <div style="font-weight:800;color:#0B2A24;font-size:14px;margin-top:4px;"><?php echo $isEn ? 'Tap to Choose or Take Photos (Menu, Logo, Salon)' : 'Bấm Để Chọn Hoặc Chụp Ảnh (Menu, Logo, Không Gian Tiệm)'; ?></div>
              <div style="font-size:12px;color:#64748B;margin-top:2px;"><?php echo $isEn ? 'Supports JPG, PNG, WEBP • Up to 6 images' : 'Hỗ trợ JPG, PNG, WEBP • Tối đa 6 ảnh'; ?></div>
              <input type="file" id="fPhotosInput" accept="image/*" multiple hidden />
            </div>
            <div id="photoThumbsGrid" class="thumb-grid"></div>
          </div>

          <div class="security-note">
            🔒 <?php echo $isEn
              ? '<strong>Privacy &amp; Security Guarantee:</strong> All information submitted is strictly confidential and used solely to configure your Simple Marketing US services. For Google Business Profile access, we will send an official Manager invite through Google — we will never ask for your passwords.'
              : '<strong>Cam kết bảo mật:</strong> Mọi thông tin chỉ dùng để triển khai dịch vụ cho tiệm của Anh/Chị. Với Google Business Profile, đội ngũ sẽ gửi yêu cầu cấp quyền Quản lý chính thức qua Google — tuyệt đối không bao giờ hỏi mật khẩu tài khoản.'; ?>
          </div>

          <div id="onbStatusMsg" style="font-size:13.8px;font-weight:700;color:#E11D48;min-height:20px;text-align:center;"></div>

          <button type="submit" class="btn-submit" id="btnSubmitOnb">
            ✅ <?php echo $isEn ? 'Submit Onboarding Form Now' : 'Gửi Thông Tin Setup Ngay'; ?>
          </button>
        </form>
      <?php endif; ?>
    </div>

    <!-- CHẾ ĐỘ 2: FORM GOOGLE SITES NHÚNG TRỰC TIẾP TRONG SIMPLEMARKETINGUS.COM -->
    <div id="gsitesPane" style="display:none;">
      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <div>
            <h2 style="margin:0;">🌐 <?php echo $isEn ? 'Simple Marketing US — Full Setup Form Portal' : 'Biểu Mẫu Setup Đầy Đủ (Google Sites Tích Hợp)'; ?></h2>
            <p class="card-sub" style="margin:2px 0 0;"><?php echo $isEn ? 'Embedded directly inside simplemarketingus.com for your convenience.' : 'Hiển thị trực tiếp ngay trên website simplemarketingus.com.'; ?></p>
          </div>
          <a href="<?php echo oEsc($gSitesUrl); ?>" target="_blank" rel="noopener" class="btn-mini" style="text-decoration:none;padding:7px 12px;">↗ <?php echo $isEn ? 'Open Full Screen' : 'Mở Toàn Màn Hình'; ?></a>
        </div>
        <iframe class="gsites-frame" id="gsitesEmbedIframe" data-src="<?php echo oEsc($gSitesUrl); ?>" src="about:blank" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Simple Marketing US Onboarding Form"></iframe>
      </div>
    </div>

    <div style="text-align:center;font-size:12.5px;color:#64748B;margin-top:6px;">
      Need assistance? Call <strong>713-972-6667</strong> or email <a href="mailto:info@simplemarketingus.com" style="color:#0F766E;font-weight:700;">info@simplemarketingus.com</a> • Simple Marketing US
    </div>
  </div>

  <script>
    (function () {
      var tabNative = document.getElementById("tabNativeForm");
      var tabGsites = document.getElementById("tabGsitesForm");
      var nativePane = document.getElementById("nativePane");
      var gsitesPane = document.getElementById("gsitesPane");
      var gsitesFrame = document.getElementById("gsitesEmbedIframe");

      function switchMode(mode) {
        var isG = (mode === "gsites");
        tabNative.classList.toggle("active", !isG);
        tabGsites.classList.toggle("active", isG);
        nativePane.style.display = isG ? "none" : "";
        gsitesPane.style.display = isG ? "" : "none";
        if (isG && gsitesFrame && gsitesFrame.src === "about:blank") {
          gsitesFrame.src = gsitesFrame.getAttribute("data-src");
        }
      }
      if (tabNative) tabNative.addEventListener("click", function () { switchMode("native"); });
      if (tabGsites) tabGsites.addEventListener("click", function () { switchMode("gsites"); });

      var chkPos = document.getElementById("chkNeedsPos");
      var posWrap = document.getElementById("posFieldsWrap");
      if (chkPos && posWrap) {
        chkPos.addEventListener("change", function () {
          posWrap.style.display = chkPos.checked ? "" : "none";
        });
      }
      var btnCopyAddr = document.getElementById("btnCopySalonAddr");
      if (btnCopyAddr) {
        btnCopyAddr.addEventListener("click", function () {
          var a = document.getElementById("fAddress");
          var s = document.getElementById("fShipAddr");
          if (a && s) s.value = a.value;
        });
      }

      var pendingUploads = [];
      var dropZone = document.getElementById("uploadDropZone");
      var fileInp = document.getElementById("fPhotosInput");
      var thumbsEl = document.getElementById("photoThumbsGrid");

      function renderThumbs() {
        if (!thumbsEl) return;
        thumbsEl.innerHTML = pendingUploads.map(function (it, idx) {
          return '<div class="thumb-item"><img src="' + it.dataUrl + '" alt="Upload" /><div class="thumb-cap">' + it.name.replace(/</g, "&lt;") + '</div><button type="button" class="thumb-del" data-rm="' + idx + '">✕</button></div>';
        }).join("");
      }
      if (thumbsEl) {
        thumbsEl.addEventListener("click", function (e) {
          var b = e.target.closest("[data-rm]");
          if (!b) return;
          pendingUploads.splice(parseInt(b.getAttribute("data-rm"), 10), 1);
          renderThumbs();
        });
      }

      function compressImageFile(file, cb) {
        var reader = new FileReader();
        reader.onload = function (ev) {
          var img = new Image();
          img.onload = function () {
            var maxSide = 1280;
            var w = img.width, h = img.height;
            if (w > maxSide || h > maxSide) {
              var ratio = Math.min(maxSide / w, maxSide / h);
              w = Math.round(w * ratio);
              h = Math.round(h * ratio);
            }
            var c = document.createElement("canvas");
            c.width = w; c.height = h;
            c.getContext("2d").drawImage(img, 0, 0, w, h);
            cb(c.toDataURL("image/jpeg", 0.8));
          };
          img.onerror = function () { cb(ev.target.result); };
          img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
      }

      if (dropZone && fileInp) {
        dropZone.addEventListener("click", function () { fileInp.click(); });
        fileInp.addEventListener("change", function () {
          var files = Array.prototype.slice.call(fileInp.files || []);
          files.forEach(function (f) {
            if (pendingUploads.length >= 6 || !f.type || f.type.indexOf("image/") !== 0) return;
            compressImageFile(f, function (dataUrl) {
              if (pendingUploads.length < 6) {
                pendingUploads.push({ name: f.name || "photo.jpg", dataUrl: dataUrl });
                renderThumbs();
              }
            });
          });
          fileInp.value = "";
        });
      }

      var form = document.getElementById("onboardingForm");
      if (form) {
        form.addEventListener("submit", async function (e) {
          e.preventDefault();
          var btn = document.getElementById("btnSubmitOnb");
          var msg = document.getElementById("onbStatusMsg");
          var salonName = (document.getElementById("fSalonName").value || "").trim();
          var ownerName = (document.getElementById("fOwnerName").value || "").trim();
          var cellPhone = (document.getElementById("fCellPhone").value || "").trim();
          if (!salonName || !ownerName || !cellPhone) {
            msg.style.color = "#E11D48";
            msg.textContent = <?php echo json_encode($isEn ? 'Please complete Salon Name, Owner Name, and Cell Phone.' : 'Vui lòng nhập đầy đủ Tên tiệm, Tên chủ tiệm và Số di động.'); ?>;
            return;
          }
          btn.disabled = true;
          msg.style.color = "#0F766E";
          msg.textContent = <?php echo json_encode($isEn ? 'Submitting and syncing to your setup team...' : 'Đang gửi thông tin & đồng bộ về đội ngũ Setup...'); ?>;
          try {
            var payload = {
              token: <?php echo json_encode($token); ?>,
              salonName: salonName,
              ownerName: ownerName,
              mobilePhone: cellPhone,
              salonPhone: (document.getElementById("fSalonPhone").value || "").trim(),
              email: (document.getElementById("fEmail").value || "").trim(),
              address: (document.getElementById("fAddress").value || "").trim(),
              stateCode: (document.getElementById("fState").value || "").trim().toUpperCase(),
              preferredLanguage: document.getElementById("fPrefLang").value,
              businessHours: (document.getElementById("fHours").value || "").trim(),
              googleMapsUrl: (document.getElementById("fMapsUrl").value || "").trim(),
              websiteUrl: (document.getElementById("fWebUrl").value || "").trim(),
              socialLinks: (document.getElementById("fSocial").value || "").trim(),
              brandColors: (document.getElementById("fBrand").value || "").trim(),
              coreServices: (document.getElementById("fCoreServices").value || "").trim(),
              keyPromotions: (document.getElementById("fPromos").value || "").trim(),
              specialNotes: (document.getElementById("fNotes").value || "").trim(),
              needsPosShipping: Boolean(document.getElementById("chkNeedsPos").checked),
              posShippingAddress: (document.getElementById("fShipAddr").value || "").trim(),
              posReceiverName: (document.getElementById("fShipRcv").value || "").trim(),
              posReceiverPhone: (document.getElementById("fShipPhone").value || "").trim(),
              stationCount: (document.getElementById("fStations").value || "").trim(),
              uploads: pendingUploads
            };
            var res = await fetch("api.php?action=submit_onboarding", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload)
            });
            var data = await res.json();
            if (res.ok && data && data.ok) {
              window.location.href = "?k=" + encodeURIComponent(<?php echo json_encode($token); ?>) + "&lang=" + encodeURIComponent(<?php echo json_encode($lang); ?>);
            } else {
              btn.disabled = false;
              msg.style.color = "#E11D48";
              msg.textContent = (data && data.error) || "Submission failed. Please try again.";
            }
          } catch (err) {
            btn.disabled = false;
            msg.style.color = "#E11D48";
            msg.textContent = "Connection error. Please try again or call 713-972-6667.";
          }
        });
      }
    })();
  </script>
</body>
</html>
