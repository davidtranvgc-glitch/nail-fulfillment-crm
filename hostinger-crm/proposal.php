<?php
/**
 * Simple Marketing US — Interactive Mobile Proposal & 1-Tap Digital Acceptance (/crm/proposal.php?k=TOKEN)
 * Chủ tiệm mở trên điện thoại -> Xem gói dịch vụ + Cam kết không ràng buộc hợp đồng + Ký tên bằng ngón tay + QR Zelle/Link thanh toán
 * Khi khách bấm "✅ Xác Nhận Triển Khai": Tự động chuyển Closed Won ở Sale CRM + Tạo hồ sơ ở Ops CRM + Bắn Push/Slack Webhook!
 */

header('Content-Type: text/html; charset=utf-8');
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-cache, no-store, must-revalidate');

require_once __DIR__ . DIRECTORY_SEPARATOR . 'shared' . DIRECTORY_SEPARATOR . 'enterprise-backend.php';

$dataDir  = __DIR__ . DIRECTORY_SEPARATOR . 'data';
$token    = isset($_GET['k']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$_GET['k']) : '';
$langReq  = isset($_GET['lang']) ? strtolower(trim((string)$_GET['lang'])) : '';
$proposal = simplecrmFindProposalByToken($dataDir, $token);

function pEsc($s) {
    return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
}

if (!$proposal) {
    http_response_code(404);
    ?>
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Simple Marketing US — Service Proposal</title>
  <style>
    body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px; background:#F6F8F8; color:#0F172A; font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Inter',sans-serif; }
    .card { max-width:460px; width:100%; background:#fff; border:1px solid #E2E8F0; border-top:3px solid #0B2A24; border-radius:14px; padding:30px; text-align:center; }
  </style>
</head>
<body>
  <div class="card">
    <div style="font-size:36px;">📄</div>
    <h1 style="font-size:20px;color:#0B2A24;">Link báo giá không tồn tại hoặc đã hết hạn</h1>
    <p style="font-size:14px;color:#64748B;">Please contact your representative at <strong>Simple Marketing US</strong> for an updated proposal link.</p>
  </div>
</body>
</html>
    <?php
    exit;
}

$lang = ($langReq === 'en') ? 'en' : 'vi';
$isEn = ($lang === 'en');
$isAccepted = (($proposal['status'] ?? '') === 'accepted');
$switchUrl  = '?k=' . rawurlencode($token) . '&lang=' . ($isEn ? 'vi' : 'en');
$priceVal   = (float)($proposal['dealValue'] ?? 0);
$delivs     = is_array($proposal['deliverables'] ?? null) ? $proposal['deliverables'] : [];
?>
<!DOCTYPE html>
<html lang="<?php echo pEsc($lang); ?>">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title><?php echo pEsc(($proposal['salonName'] ?? 'Nail Salon') . ' — ' . ($isEn ? 'Service Proposal & Acceptance' : 'Báo Giá & Xác Nhận Triển Khai')); ?></title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    :root { --bg:#F6F8F8; --surface:#fff; --border:#E2E8F0; --ink:#0F172A; --muted:#64748B; --brand-dark:#0B2A24; --brand:#0F766E; --accent:#14B8A6; --tint:#F0FDFA; }
    * { box-sizing:border-box; }
    body { margin:0; background:var(--bg); color:var(--ink); font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Inter',system-ui,sans-serif; padding:18px 14px 52px; }
    .wrap { max-width:780px; margin:0 auto; display:flex; flex-direction:column; gap:15px; }
    .topbar { background:var(--surface); border:1px solid var(--border); border-top:3px solid var(--brand-dark); border-radius:14px; padding:15px 18px; display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; }
    .brand { display:flex; align-items:center; gap:11px; }
    .logo { width:40px; height:40px; border-radius:9px; border:1px solid var(--border); display:flex; align-items:center; justify-content:center; overflow:hidden; background:#fff; }
    .logo img { width:100%; height:100%; object-fit:contain; transform:scale(1.65); }
    .lang-btn { text-decoration:none; font-size:12.5px; font-weight:700; color:var(--brand-dark); background:var(--tint); border:1px solid #99F6E4; padding:6px 12px; border-radius:8px; }
    .offer-hero { background:var(--brand-dark); color:#fff; border-radius:14px; padding:22px; box-shadow:0 10px 26px rgba(11,42,36,0.18); }
    .guarantee-pill { display:inline-block; padding:4px 10px; border-radius:7px; background:rgba(20,184,166,0.22); color:#CCFBF1; font-size:12px; font-weight:800; margin-bottom:8px; }
    .price-row { display:flex; align-items:baseline; gap:10px; flex-wrap:wrap; margin-top:10px; }
    .price-big { font-size:38px; font-weight:800; color:#CCFBF1; letter-spacing:-0.02em; }
    .card { background:var(--surface); border:1px solid var(--border); border-radius:14px; padding:18px 20px; }
    .card h2 { margin:0 0 12px; font-size:15.5px; font-weight:800; color:var(--brand-dark); }
    .deliv-item { display:flex; align-items:flex-start; gap:9px; padding:8px 10px; border-radius:8px; background:#F8FAFC; border:1px solid #EEF2F6; margin-bottom:7px; font-size:13.8px; }
    .pay-box { background:var(--tint); border:1px solid #99F6E4; border-radius:11px; padding:14px 16px; display:flex; gap:16px; align-items:center; flex-wrap:wrap; }
    .qr-img { width:136px; height:136px; border-radius:10px; border:1px solid #99F6E4; background:#fff; object-fit:contain; padding:4px; }
    .sig-pad-wrap { border:1.5px dashed #94A3B8; border-radius:10px; background:#FAFCFC; overflow:hidden; position:relative; touch-action:none; }
    #sigCanvas { width:100%; height:150px; display:block; cursor:crosshair; }
    .sig-hint { position:absolute; bottom:6px; right:10px; font-size:11px; color:#94A3B8; pointer-events:none; }
    .inp { width:100%; height:40px; padding:0 12px; border-radius:8px; border:1px solid #CBD5E1; font-size:14px; background:#fff; color:var(--ink); }
    .btn-accept { width:100%; height:48px; border:none; border-radius:10px; background:linear-gradient(135deg,#0B2A24 0%,#0F766E 100%); color:#fff; font-size:15.5px; font-weight:800; cursor:pointer; box-shadow:0 8px 20px rgba(15,118,110,0.28); }
    .btn-accept:disabled { opacity:0.6; cursor:not-allowed; }
    .accepted-banner { background:#ECFDF5; border:2px solid #10B981; border-radius:14px; padding:22px; text-align:center; color:#065F46; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="topbar">
      <div class="brand">
        <div class="logo"><img src="./ops/assets/logo.webp" alt="Simple Marketing US" onerror="this.style.display='none'" /></div>
        <div>
          <div style="font-size:11px;font-weight:800;letter-spacing:.06em;color:#0F766E;text-transform:uppercase;">Simple Marketing US • <?php echo $isEn ? 'Service Proposal' : 'Đề Xuất Triển Khai Dịch Vụ'; ?></div>
          <div style="font-size:19px;font-weight:800;color:#0B2A24;"><?php echo pEsc($proposal['salonName'] ?? 'Nail Salon'); ?></div>
        </div>
      </div>
      <a class="lang-btn" href="<?php echo pEsc($switchUrl); ?>"><?php echo $isEn ? '🇻🇳 Tiếng Việt' : '🇺🇸 English'; ?></a>
    </div>

    <div class="offer-hero">
      <div class="guarantee-pill">✓ <?php echo $isEn ? 'No Long-Term Contract • Transparent Growth Reporting' : 'Cam Kết Không Ràng Buộc Hợp Đồng • Báo Cáo Tiến Độ Minh Bạch'; ?></div>
      <div style="font-size:21px;font-weight:800;"><?php echo pEsc($proposal['packageName'] ?? 'Marketing & Growth Package'); ?></div>
      <div style="font-size:13.5px;color:#CCFBF1;margin-top:4px;">
        <?php echo $isEn ? 'Prepared for: ' : 'Dành riêng cho: '; ?><strong><?php echo pEsc($proposal['ownerName'] ?: ($proposal['salonName'] ?? '')); ?></strong>
        <?php if (!empty($proposal['salesRep'])) echo ' • ' . ($isEn ? 'Advisor: ' : 'Chuyên viên: ') . pEsc($proposal['salesRep']); ?>
      </div>
      <div class="price-row">
        <span class="price-big">$<?php echo number_format($priceVal, 0); ?></span>
        <span style="font-size:14px;color:#99F6E4;font-weight:700;">/ <?php echo pEsc($proposal['billingCycle'] ?? 'Gói triển khai'); ?></span>
      </div>
    </div>

    <div class="card">
      <h2>✅ <?php echo $isEn ? 'Included Service Deliverables' : 'Hạng Mục Cam Kết Trong Gói'; ?></h2>
      <?php foreach ($delivs as $d): ?>
        <div class="deliv-item"><span>✔</span><span><?php echo pEsc($d); ?></span></div>
      <?php endforeach; ?>
      <?php if (!empty($proposal['customNote'])): ?>
        <div style="margin-top:10px;padding:10px 12px;border-radius:8px;background:#FFFBEB;border:1px solid #FDE68A;font-size:13.2px;color:#92400E;">
          <strong><?php echo $isEn ? 'Special Commitment:' : 'Ưu đãi & Cam kết riêng:'; ?></strong> <?php echo pEsc($proposal['customNote']); ?>
        </div>
      <?php endif; ?>
    </div>

    <?php if (!empty($proposal['zelleInfo']) || !empty($proposal['paymentLink']) || !empty($proposal['qrImageDataUrl'])): ?>
      <div class="card">
        <h2>💳 <?php echo $isEn ? 'Payment Information (Zelle / Card)' : 'Thông Tin Thanh Toán (Zelle / Thẻ)'; ?></h2>
        <div class="pay-box">
          <?php if (!empty($proposal['qrImageDataUrl'])): ?>
            <img class="qr-img" src="<?php echo pEsc($proposal['qrImageDataUrl']); ?>" alt="Payment QR" />
          <?php endif; ?>
          <div style="flex:1;min-width:210px;font-size:13.8px;line-height:1.6;">
            <?php if (!empty($proposal['zelleInfo'])): ?>
              <div><strong>Zelle:</strong> <span style="color:#0F766E;font-weight:800;"><?php echo pEsc($proposal['zelleInfo']); ?></span></div>
            <?php endif; ?>
            <div style="color:#475569;font-size:12.8px;"><?php echo $isEn ? 'Memo / Note: Your Salon Name' : 'Nội dung chuyển khoản: Tên tiệm Nail của anh/chị'; ?></div>
            <?php if (!empty($proposal['paymentLink'])): ?>
              <div style="margin-top:8px;">
                <a href="<?php echo pEsc($proposal['paymentLink']); ?>" target="_blank" rel="noopener" style="display:inline-block;padding:8px 14px;border-radius:8px;background:#0B2A24;color:#fff;text-decoration:none;font-weight:700;font-size:13px;">
                  💳 <?php echo $isEn ? 'Pay Online by Card / Stripe →' : 'Thanh toán Online bằng Thẻ →'; ?>
                </a>
              </div>
            <?php endif; ?>
          </div>
        </div>
      </div>
    <?php endif; ?>

    <?php if ($isAccepted): ?>
      <div class="accepted-banner">
        <div style="font-size:38px;">🎉</div>
        <h2 style="margin:6px 0;color:#065F46;"><?php echo $isEn ? 'Service Confirmed & Onboarding Activated!' : 'Đã Xác Nhận Triển Khai & Kích Hoạt Hồ Sơ!'; ?></h2>
        <p style="margin:0;font-size:14px;">
          <?php echo $isEn ? 'Signed by:' : 'Người xác nhận:'; ?> <strong><?php echo pEsc($proposal['signatureName'] ?? ''); ?></strong>
          • <?php echo pEsc(substr((string)($proposal['acceptedAt'] ?? ''), 0, 16)); ?> UTC
        </p>
        <?php if (!empty($proposal['signatureDataUrl'])): ?>
          <div style="margin-top:12px;"><img src="<?php echo pEsc($proposal['signatureDataUrl']); ?>" alt="Signature" style="max-height:90px;background:#fff;border:1px solid #A7F3D0;border-radius:8px;padding:4px;" /></div>
        <?php endif; ?>
        <?php if (!empty($proposal['onboardingToken'])): ?>
          <div style="margin-top:16px;">
            <a href="./onboarding.php?k=<?php echo pEsc(rawurlencode((string)$proposal['onboardingToken'])); ?>&amp;lang=<?php echo pEsc($lang); ?>" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#0B2A24;color:#fff;text-decoration:none;font-weight:800;font-size:14.5px;box-shadow:0 6px 16px rgba(11,42,36,0.22);">
              📋 <?php echo $isEn ? 'Next Step: Complete Your Setup Form (5 mins) →' : 'Bước tiếp theo: Điền Phiếu Thông Tin Setup (5 phút) →'; ?>
            </a>
          </div>
        <?php endif; ?>
      </div>
    <?php else: ?>
      <div class="card" id="acceptFormCard">
        <h2>✍️ <?php echo $isEn ? '1-Tap Digital Confirmation' : 'Xác Nhận Đồng Ý Triển Khai (Ký Tay Trực Tiếp)'; ?></h2>
        <div style="display:flex;flex-direction:column;gap:12px;">
          <label style="font-size:13px;font-weight:700;color:#334155;">
            <?php echo $isEn ? 'Owner / Manager Full Name (*)' : 'Họ tên Chủ tiệm / Quản lý xác nhận (*)'; ?>
            <input type="text" id="signerNameInput" class="inp" style="margin-top:5px;" value="<?php echo pEsc($proposal['ownerName'] ?? ''); ?>" placeholder="VD: Chi Lan / John Nguyen" />
          </label>

          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
              <span style="font-size:13px;font-weight:700;color:#334155;"><?php echo $isEn ? 'Sign with finger or mouse below:' : 'Ký tên trực tiếp bằng ngón tay hoặc chuột bên dưới:'; ?></span>
              <button type="button" id="btnClearSig" style="border:1px solid #CBD5E1;background:#fff;border-radius:6px;padding:3px 9px;font-size:12px;font-weight:700;cursor:pointer;"><?php echo $isEn ? 'Clear' : 'Xóa ký lại'; ?></button>
            </div>
            <div class="sig-pad-wrap">
              <canvas id="sigCanvas" width="700" height="150"></canvas>
              <span class="sig-hint"><?php echo $isEn ? 'Sign here' : 'Ký tại đây'; ?></span>
            </div>
          </div>

          <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:#334155;cursor:pointer;">
            <input type="checkbox" id="chkPaidZelle" style="width:16px;height:16px;accent-color:#0F766E;" />
            <span><?php echo $isEn ? 'I have already sent payment via Zelle / Card' : 'Tôi đã chuyển khoản thanh toán (Zelle / Thẻ) cho gói này'; ?></span>
          </label>

          <div id="propStatusMsg" style="font-size:13.5px;font-weight:700;color:#E11D48;min-height:18px;"></div>

          <button type="button" class="btn-accept" id="btnConfirmAccept">
            ✅ <?php echo $isEn ? 'Confirm & Activate Service Now' : 'Xác Nhận Đồng Ý & Kích Hoạt Dịch Vụ Ngay'; ?>
          </button>
        </div>
      </div>

      <script>
        (function () {
          var canvas = document.getElementById("sigCanvas");
          var ctx = canvas.getContext("2d");
          var drawing = false;
          var hasDrawn = false;
          ctx.strokeStyle = "#0B2A24";
          ctx.lineWidth = 2.6;
          ctx.lineCap = "round";

          function getPos(e) {
            var rect = canvas.getBoundingClientRect();
            var pt = e.touches ? e.touches[0] : e;
            return {
              x: (pt.clientX - rect.left) * (canvas.width / rect.width),
              y: (pt.clientY - rect.top) * (canvas.height / rect.height)
            };
          }
          function startDraw(e) {
            drawing = true;
            hasDrawn = true;
            var p = getPos(e);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            if (e.cancelable) e.preventDefault();
          }
          function moveDraw(e) {
            if (!drawing) return;
            var p = getPos(e);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
            if (e.cancelable) e.preventDefault();
          }
          function endDraw() { drawing = false; }

          canvas.addEventListener("mousedown", startDraw);
          canvas.addEventListener("mousemove", moveDraw);
          window.addEventListener("mouseup", endDraw);
          canvas.addEventListener("touchstart", startDraw, { passive: false });
          canvas.addEventListener("touchmove", moveDraw, { passive: false });
          window.addEventListener("touchend", endDraw);

          document.getElementById("btnClearSig").addEventListener("click", function () {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            hasDrawn = false;
          });

          document.getElementById("btnConfirmAccept").addEventListener("click", async function () {
            var btn = this;
            var msgEl = document.getElementById("propStatusMsg");
            var signer = (document.getElementById("signerNameInput").value || "").trim();
            if (!signer) {
              msgEl.textContent = <?php echo json_encode($isEn ? 'Please enter your name before confirming.' : 'Vui lòng nhập họ tên người xác nhận.'); ?>;
              return;
            }
            btn.disabled = true;
            msgEl.style.color = "#0F766E";
            msgEl.textContent = <?php echo json_encode($isEn ? 'Activating your service package...' : 'Đang xác nhận & kích hoạt hồ sơ dịch vụ...'); ?>;
            try {
              var res = await fetch("api.php?action=accept_proposal", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  token: <?php echo json_encode($token); ?>,
                  signatureName: signer,
                  signatureDataUrl: hasDrawn ? canvas.toDataURL("image/png") : "",
                  paidAlready: Boolean(document.getElementById("chkPaidZelle").checked)
                })
              });
              var data = await res.json();
              if (res.ok && data && data.ok) {
                window.location.reload();
              } else {
                btn.disabled = false;
                msgEl.style.color = "#E11D48";
                msgEl.textContent = (data && data.error) || "Error confirming proposal.";
              }
            } catch (err) {
              btn.disabled = false;
              msgEl.style.color = "#E11D48";
              msgEl.textContent = "Connection error. Please try again.";
            }
          });
        })();
      </script>
    <?php endif; ?>
  </div>
</body>
</html>
