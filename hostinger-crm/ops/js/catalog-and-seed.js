// ==========================================================================
// Simple CRM Post-Sales & Client Success — Danh mục Gói, Múi Giờ Tiểu Bang Mỹ
// & Auto-Task / Deliverables Templates (100% Chế Độ Vận Hành Thực Tế — Không Data Mẫu)
// ==========================================================================

(function () {
  "use strict";

  const DAY_MS = 24 * 60 * 60 * 1000;

  // Bảng Tiểu Bang Mỹ -> Múi giờ địa phương chuẩn
  const US_STATES = [
    { code: "CA", name: "California", tz: "America/Los_Angeles", tzShort: "PT (Giờ Bờ Tây)" },
    { code: "TX", name: "Texas", tz: "America/Chicago", tzShort: "CT (Giờ Miền Trung)" },
    { code: "FL", name: "Florida", tz: "America/New_York", tzShort: "ET (Giờ Bờ Đông)" },
    { code: "GA", name: "Georgia", tz: "America/New_York", tzShort: "ET (Giờ Bờ Đông)" },
    { code: "VA", name: "Virginia", tz: "America/New_York", tzShort: "ET (Giờ Bờ Đông)" },
    { code: "WA", name: "Washington", tz: "America/Los_Angeles", tzShort: "PT (Giờ Bờ Tây)" },
    { code: "AZ", name: "Arizona", tz: "America/Phoenix", tzShort: "MT (Giờ Miền Núi)" },
    { code: "NJ", name: "New Jersey", tz: "America/New_York", tzShort: "ET (Giờ Bờ Đông)" },
    { code: "NY", name: "New York", tz: "America/New_York", tzShort: "ET (Giờ Bờ Đông)" },
    { code: "NC", name: "North Carolina", tz: "America/New_York", tzShort: "ET (Giờ Bờ Đông)" },
    { code: "IL", name: "Illinois", tz: "America/Chicago", tzShort: "CT (Giờ Miền Trung)" },
    { code: "PA", name: "Pennsylvania", tz: "America/New_York", tzShort: "ET (Giờ Bờ Đông)" },
    { code: "OH", name: "Ohio", tz: "America/New_York", tzShort: "ET (Giờ Bờ Đông)" },
    { code: "MI", name: "Michigan", tz: "America/New_York", tzShort: "ET (Giờ Bờ Đông)" },
    { code: "MA", name: "Massachusetts", tz: "America/New_York", tzShort: "ET (Giờ Bờ Đông)" },
    { code: "CO", name: "Colorado", tz: "America/Denver", tzShort: "MT (Giờ Miền Núi)" },
    { code: "NV", name: "Nevada", tz: "America/Los_Angeles", tzShort: "PT (Giờ Bờ Tây)" },
    { code: "OR", name: "Oregon", tz: "America/Los_Angeles", tzShort: "PT (Giờ Bờ Tây)" },
    { code: "MD", name: "Maryland", tz: "America/New_York", tzShort: "ET (Giờ Bờ Đông)" },
    { code: "TN", name: "Tennessee", tz: "America/Chicago", tzShort: "CT (Giờ Miền Trung)" },
    { code: "MO", name: "Missouri", tz: "America/Chicago", tzShort: "CT (Giờ Miền Trung)" },
    { code: "IN", name: "Indiana", tz: "America/Indiana/Indianapolis", tzShort: "ET (Giờ Bờ Đông)" },
    { code: "MN", name: "Minnesota", tz: "America/Chicago", tzShort: "CT (Giờ Miền Trung)" },
    { code: "SC", name: "South Carolina", tz: "America/New_York", tzShort: "ET (Giờ Bờ Đông)" },
    { code: "AL", name: "Alabama", tz: "America/Chicago", tzShort: "CT (Giờ Miền Trung)" },
    { code: "LA", name: "Louisiana", tz: "America/Chicago", tzShort: "CT (Giờ Miền Trung)" },
    { code: "OK", name: "Oklahoma", tz: "America/Chicago", tzShort: "CT (Giờ Miền Trung)" },
    { code: "CT", name: "Connecticut", tz: "America/New_York", tzShort: "ET (Giờ Bờ Đông)" },
    { code: "UT", name: "Utah", tz: "America/Denver", tzShort: "MT (Giờ Miền Núi)" }
  ];

  const STATE_MAP = {};
  for (const s of US_STATES) STATE_MAP[s.code] = s;

  const AREA_CODE_TO_STATE = {
    "714": "CA", "657": "CA", "408": "CA", "669": "CA", "213": "CA", "310": "CA", "626": "CA", "858": "CA", "619": "CA", "916": "CA", "510": "CA", "415": "CA",
    "713": "TX", "281": "TX", "832": "TX", "214": "TX", "469": "TX", "972": "TX", "512": "TX", "210": "TX", "817": "TX", "915": "TX",
    "407": "FL", "321": "FL", "305": "FL", "786": "FL", "954": "FL", "813": "FL", "727": "FL", "904": "FL",
    "404": "GA", "678": "GA", "770": "GA", "470": "GA",
    "703": "VA", "571": "VA", "804": "VA", "757": "VA",
    "206": "WA", "425": "WA", "253": "WA",
    "480": "AZ", "602": "AZ", "623": "AZ",
    "856": "NJ", "201": "NJ", "732": "NJ", "973": "NJ",
    "212": "NY", "718": "NY", "917": "NY", "646": "NY", "516": "NY",
    "704": "NC", "919": "NC", "980": "NC",
    "312": "IL", "773": "IL", "630": "IL",
    "215": "PA", "267": "PA", "412": "PA",
    "614": "OH", "216": "OH",
    "616": "MI", "313": "MI", "248": "MI",
    "617": "MA", "508": "MA",
    "303": "CO", "720": "CO",
    "702": "NV", "725": "NV",
    "503": "OR", "971": "OR",
    "301": "MD", "410": "MD"
  };

  const BILLING_CYCLES = [
    "Gói lẻ theo tiến độ",
    "3 tháng",
    "6 tháng",
    "12 tháng"
  ];

  const SUPPORT_CATEGORIES = [
    "Google Maps / Đánh giá xấu",
    "Website / Đổi giá Menu",
    "Máy POS / Máy in / Phần cứng",
    "Thanh toán thẻ / Merchant",
    "Hóa đơn / Gói cước",
    "Khác"
  ];

  const SHIPPING_STEPS = [
    "Chờ gửi",
    "Đang vận chuyển",
    "Tiệm đã nhận"
  ];

  const SERVICE_PACKAGES = [
    {
      id: "pkg_rev_30",
      name: "Gói Tăng 30 Google Maps Reviews 5★",
      trackType: "fast_track",
      billingCycle: "Gói lẻ theo tiến độ",
      durationDays: 30,
      defaultPrice: 199,
      hasHardware: false,
      defaultDeliverables: [
        { key: "google_reviews", label: "Google Reviews 5★ cam kết", completed: 0, target: 30, unit: "reviews" }
      ]
    },
    {
      id: "pkg_rev_50",
      name: "Gói Tăng 50 Google Maps Reviews 5★",
      trackType: "fast_track",
      billingCycle: "Gói lẻ theo tiến độ",
      durationDays: 35,
      defaultPrice: 149,
      hasHardware: false,
      defaultDeliverables: [
        { key: "google_reviews", label: "Google Reviews 5★ cam kết", completed: 0, target: 50, unit: "reviews" }
      ]
    },
    {
      id: "pkg_rev_100",
      name: "Gói Tăng 100 Google Maps Reviews 5★",
      trackType: "fast_track",
      billingCycle: "Gói lẻ theo tiến độ",
      durationDays: 45,
      defaultPrice: 279,
      hasHardware: false,
      defaultDeliverables: [
        { key: "google_reviews", label: "Google Reviews 5★ cam kết", completed: 0, target: 100, unit: "reviews" }
      ]
    },
    {
      id: "pkg_design_gift",
      name: "Website & Local SEO Setup",
      trackType: "fast_track",
      billingCycle: "Gói lẻ theo tiến độ",
      durationDays: 30,
      defaultPrice: 499,
      hasHardware: false,
      defaultDeliverables: [
        { key: "design_assets", label: "Thiết kế Website & Chuẩn hóa Local SEO", completed: 0, target: 1, unit: "hệ thống" }
      ]
    },
    {
      id: "pkg_mkt_3m",
      name: "Nail Salon Solution - 3 Months Package",
      trackType: "full_track",
      billingCycle: "3 tháng",
      durationDays: 90,
      defaultPrice: 397,
      hasHardware: false,
      defaultDeliverables: [
        { key: "google_reviews", label: "Google Reviews 5★ tăng trưởng", completed: 0, target: 45, unit: "reviews" },
        { key: "sms_campaigns", label: "Chiến dịch SMS & Social ưu đãi", completed: 0, target: 6, unit: "chiến dịch" },
        { key: "holiday_banners", label: "Thiết kế Banner / Menu lễ Mỹ", completed: 0, target: 3, unit: "bộ" }
      ]
    },
    {
      id: "pkg_combo_pos_6m",
      name: "Nail Salon Solution - 6 Months + Ello POS",
      trackType: "full_track",
      billingCycle: "6 tháng",
      durationDays: 180,
      defaultPrice: 749,
      hasHardware: true,
      defaultDeliverables: [
        { key: "pos_menu_setup", label: "Cài đặt Máy POS, Máy in & Menu giá", completed: 0, target: 1, unit: "hệ thống" },
        { key: "google_reviews", label: "Google Reviews 5★ tự động qua POS", completed: 0, target: 90, unit: "reviews" },
        { key: "sms_campaigns", label: "Chiến dịch SMS Check-in & Sinh nhật", completed: 0, target: 12, unit: "chiến dịch" }
      ]
    },
    {
      id: "pkg_combo_pos_12m",
      name: "Nail Salon Solution - 12 Months + Ello POS",
      trackType: "full_track",
      billingCycle: "12 tháng",
      durationDays: 365,
      defaultPrice: 1399,
      hasHardware: true,
      defaultDeliverables: [
        { key: "pos_merchant", label: "Triển khai POS, Merchant & Website SEO", completed: 0, target: 1, unit: "trọn gói" },
        { key: "google_reviews", label: "Google Reviews 5★ cam kết năm", completed: 0, target: 180, unit: "reviews" },
        { key: "sms_campaigns", label: "Chiến dịch SMS Remarketing lễ Mỹ", completed: 0, target: 24, unit: "chiến dịch" }
      ]
    }
  ];

  function normalizeUSPhone(raw) {
    const digits = String(raw || "").replace(/\D/g, "");
    if (digits.length === 11 && digits.startsWith("1")) return digits.slice(1);
    if (digits.length > 10) return digits.slice(-10);
    return digits;
  }

  function formatUSPhone(raw) {
    const d = normalizeUSPhone(raw);
    if (d.length === 10) {
      return "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6);
    }
    return String(raw || "").trim();
  }

  function getTimezoneByState(stateCode) {
    const code = String(stateCode || "").trim().toUpperCase();
    if (STATE_MAP[code]) return STATE_MAP[code];
    return { code: code || "CA", name: code || "US", tz: "America/New_York", tzShort: "ET (Giờ Mỹ)" };
  }

  function inferStateFromPhone(phoneRaw) {
    const d = normalizeUSPhone(phoneRaw);
    if (d.length === 10) {
      const area = d.slice(0, 3);
      if (AREA_CODE_TO_STATE[area]) return AREA_CODE_TO_STATE[area];
    }
    return "";
  }

  function calculateExpiryDateISO(startDateIso, billingCycle, fallbackDays) {
    const base = startDateIso ? new Date(startDateIso) : new Date();
    const start = Number.isNaN(base.getTime()) ? new Date() : new Date(base.getTime());
    const cycle = String(billingCycle || "").toLowerCase();

    if (cycle.includes("12")) {
      start.setMonth(start.getMonth() + 12);
      return start.toISOString();
    }
    if (cycle.includes("6")) {
      start.setMonth(start.getMonth() + 6);
      return start.toISOString();
    }
    if (cycle.includes("3")) {
      start.setMonth(start.getMonth() + 3);
      return start.toISOString();
    }
    const days = Number(fallbackDays) > 0 ? Number(fallbackDays) : 30;
    return new Date(start.getTime() + days * DAY_MS).toISOString();
  }

  function matchPackageAndTrack(pkgIdOrName, explicitCycle, explicitTrack, explicitHasHw, explicitPrice) {
    const key = String(pkgIdOrName || "").trim();
    const lower = key.toLowerCase();

    let found = SERVICE_PACKAGES.find((p) => p.id === key || p.name.toLowerCase() === lower);
    if (!found && lower) {
      if (lower.includes("100") && lower.includes("review")) found = SERVICE_PACKAGES[2];
      else if (lower.includes("30") && lower.includes("review")) found = SERVICE_PACKAGES[0];
      else if (lower.includes("review")) found = SERVICE_PACKAGES[1];
      else if (lower.includes("website") || lower.includes("seo")) found = SERVICE_PACKAGES[3];
      else if (lower.includes("12")) found = SERVICE_PACKAGES[6];
      else if (lower.includes("6")) found = SERVICE_PACKAGES[5];
      else if (lower.includes("3")) found = SERVICE_PACKAGES[4];
    }

    const cycle = explicitCycle || (found ? found.billingCycle : "3 tháng");
    const isShortSingle =
      explicitTrack === "fast_track" ||
      (!explicitTrack && found && found.trackType === "fast_track") ||
      (!explicitTrack && !found && cycle === "Gói lẻ theo tiến độ");

    const trackType = isShortSingle ? "fast_track" : "full_track";
    const hasHardware =
      explicitHasHw !== undefined
        ? Boolean(explicitHasHw)
        : Boolean((found && found.hasHardware) || /pos|ello|máy|merchant|hardware/i.test(lower));

    let durationDays = found ? found.durationDays : 90;
    if (cycle.includes("12")) durationDays = 365;
    else if (cycle.includes("6")) durationDays = 180;
    else if (cycle.includes("3")) durationDays = 90;
    else if (cycle.includes("lẻ")) durationDays = found ? found.durationDays : 30;

    const deliverables = found
      ? found.defaultDeliverables.map((d, i) => ({
          id: "deliv_" + d.key + "_" + i,
          key: d.key,
          label: d.label,
          completed: Number(d.completed) || 0,
          target: Number(d.target) || 1,
          unit: d.unit || "mục"
        }))
      : trackType === "fast_track"
      ? [{ id: "deliv_fast_0", key: "google_reviews", label: "Sản lượng Gói lẻ cam kết", completed: 0, target: 50, unit: "mục" }]
      : [
          { id: "deliv_full_0", key: "google_reviews", label: "Google Reviews 5★ tăng trưởng", completed: 0, target: 60, unit: "reviews" },
          { id: "deliv_full_1", key: "sms_campaigns", label: "Chiến dịch SMS / Bài đăng định kỳ", completed: 0, target: 8, unit: "chiến dịch" }
        ];

    return {
      packageId: found ? found.id : "pkg_custom",
      packageName: key || (found ? found.name : "Gói Marketing Tiệm Nail"),
      trackType,
      billingCycle: cycle,
      durationDays,
      defaultPrice: explicitPrice !== undefined && Number(explicitPrice) > 0 ? Number(explicitPrice) : (found ? found.defaultPrice : 397),
      hasHardware,
      defaultDeliverables: deliverables
    };
  }

  function buildTasksForPackage(packageId, trackType, hasHardware) {
    const nowIso = new Date().toISOString();
    const mk = (key, role, title, isWeekly) => ({
      id: "tsk_" + Math.random().toString(36).slice(2, 9),
      templateKey: key,
      role,
      title,
      done: false,
      isWeekly: Boolean(isWeekly),
      createdAt: nowIso
    });

    if (trackType === "fast_track") {
      return [
        mk("fast_verify_maps", "Setup", "Xác nhận thanh toán & kiểm tra đường link Google Maps của tiệm", false),
        mk("fast_baseline", "Setup", "Chụp chỉ số gốc (Baseline: Điểm sao & Tổng số Reviews ban đầu)", false),
        mk("fast_run_campaign", "Marketing", "Kích hoạt lịch tăng trưởng sản lượng đều đặn & tự nhiên mỗi tuần", true),
        mk("fast_am_upsell", "AM", "Gửi báo cáo nghiệm thu & tư vấn nâng cấp lên Gói Marketing 6-12 tháng", false)
      ];
    }

    const list = [
      mk("full_collect_docs", "Setup", "Thu thập ảnh không gian tiệm, bảng giá Menu & quyền quản trị Google Business Profile", false),
      mk("full_baseline_seo", "Setup", "Ghi nhận chỉ số gốc (Baseline) & chuẩn hóa danh mục Local SEO trên Google Maps", false)
    ];

    if (hasHardware) {
      list.push(
        mk("pos_config_ship", "Setup", "Cài đặt sẵn Menu dịch vụ vào máy POS, đóng gói máy in bill & cập nhật Mã vận đơn", false),
        mk("pos_remote_guide", "Setup", "Hướng dẫn chủ tiệm & lễ tân kết nối Wi-Fi, quẹt thẻ Merchant & in bill thử", false)
      );
    }

    list.push(
      mk("mkt_brand_brief", "Marketing", "Thống nhất Salon Marketing Brief (ưu đãi chủ lực, màu thương hiệu, dịch vụ mũi nhọn)", false),
      mk("mkt_periodic_work", "Marketing", "Tối ưu GBP/SEO, cập nhật banner lễ Mỹ & chăm sóc tăng trưởng Google Reviews hàng tuần", true),
      mk("am_periodic_report", "AM", "Gửi tin nhắn báo cáo kết quả Trước - Sau định kỳ (mỗi 2 tuần) cho chủ tiệm", false),
      mk("am_renewal_check", "AM", "Chăm sóc sức khỏe khách hàng & chốt tái ký / Upsell trước ngày hết hạn 14-30 ngày", false)
    );
    return list;
  }

  // ==========================================================================
  // KHO 10 MẪU TIN NHẮN CHĂM SÓC NHANH SONG NGỮ VIỆT / ANH (TỰ ĐIỀN THÔNG TIN TIỆM)
  // ==========================================================================
  const TEMPLATE_CATEGORIES = [
    { id: "all", label: "Tất cả mẫu" },
    { id: "onboarding", label: "1. Onboarding & Thu Hồ Sơ" },
    { id: "pos_shipping", label: "2. Vận Đơn POS & Kỹ Thuật" },
    { id: "marketing_report", label: "3. Báo Cáo & Duyệt Marketing" },
    { id: "renewal_upsell", label: "4. Nhắc Gia Hạn & Upsell" },
    { id: "support_review", label: "5. Xử Lý Review 1★ & Support" }
  ];

  const DEFAULT_MESSAGE_TEMPLATES = [
    {
      id: "tpl_onboard_welcome",
      category: "onboarding",
      title: "Chào mừng khách mới & Xin ảnh Menu + Quyền Google Maps",
      tags: ["Setup", "Zalo/SMS"],
      vi: "Dạ chào {{ownerName}}, em từ đội ngũ Triển khai Simple Marketing US ạ! Cảm ơn anh/chị đã tin tưởng đăng ký gói \"{{packageName}}\" cho tiệm {{salonName}}.\nĐể team em bắt tay cài đặt ngay hôm nay, anh/chị gửi giúp em:\n1️⃣ Hình chụp Bảng giá Menu hiện tại & 5-10 ảnh không gian/mẫu móng đẹp của tiệm.\n2️⃣ Chấp nhận lời mời cấp quyền Quản trị Google Maps (Google Business) tụi em vừa gửi qua email nhé ạ!\nLink điền thông tin nhanh (nếu cần): {{onboardingFormUrl}}",
      en: "Hi {{ownerName}}, welcome to Simple Marketing US! Thank you for choosing the \"{{packageName}}\" package for {{salonName}}.\nTo get your setup started right away today, could you please share:\n1️⃣ Photos of your current Service Menu & 5-10 salon/nail art photos.\n2️⃣ Accept the Google Business Profile manager invite sent to your email.\nQuick onboarding form (optional): {{onboardingFormUrl}}\nThank you — we're excited to grow with you!"
    },
    {
      id: "tpl_onboard_gbp_guide",
      category: "onboarding",
      title: "Hướng dẫn chủ tiệm bấm chấp nhận quyền Google Business 30 giây",
      tags: ["Setup", "Google Maps"],
      vi: "Dạ {{ownerName}} ơi, để cấp quyền Google Maps cho tiệm {{salonName}} chỉ mất 30 giây thôi ạ:\n• Bước 1: Anh/chị mở hộp thư Gmail quản lý Google Maps của tiệm.\n• Bước 2: Tìm email từ Google Business Profile có dòng nút màu xanh \"Accept / Chấp nhận\".\n• Bước 3: Bấm xác nhận là xong (Anh/chị vẫn giữ quyền Chủ sở hữu cao nhất 100%). Khi nào bấm xong nhắn em kiểm tra liền nha!",
      en: "Hi {{ownerName}}, granting manager access to {{salonName}}'s Google Business Profile only takes 30 seconds:\n• Step 1: Open the Gmail account linked to your salon's Google Maps.\n• Step 2: Open the email from Google Business Profile and tap the blue \"Accept\" button.\n• Step 3: Confirm — you remain 100% the Primary Owner. Let us know once accepted so we can begin optimizing right away!"
    },
    {
      id: "tpl_pos_tracking",
      category: "pos_shipping",
      title: "Báo Mã Vận Đơn (Tracking) kiện hàng Máy POS & Hẹn giờ cài đặt",
      tags: ["POS", "Tracking"],
      vi: "Dạ chào {{ownerName}}, bộ thiết bị hệ thống POS cho tiệm {{salonName}} đã được kỹ thuật bên em cài sẵn Menu và gửi đi rồi ạ!\n📦 Trạng thái: {{shippingStatus}}\n🚚 Mã vận đơn (Tracking Number): {{trackingNumber}}\nKhi kiện hàng giao tới tiệm, anh/chị nhắn em khung giờ tiệm vắng khách để kỹ thuật gọi Video Call hướng dẫn lễ tân cắm dây & in thử bill trong 15 phút là chạy mượt luôn ạ!",
      en: "Hi {{ownerName}}, great news! Your pre-configured POS hardware kit for {{salonName}} has shipped!\n📦 Status: {{shippingStatus}}\n🚚 Tracking Number: {{trackingNumber}}\nOnce the package arrives at your salon, please text us a quiet time window so our tech specialist can hop on a 15-minute video call to help your front desk plug it in and run a test receipt!"
    },
    {
      id: "tpl_pos_training",
      category: "pos_shipping",
      title: "Nhắc lịch gọi Video Call hướng dẫn quẹt thẻ Merchant & Chia turn thợ",
      tags: ["POS", "Training"],
      vi: "Dạ chào {{ownerName}}, kỹ thuật bên em đã sẵn sàng hỗ trợ kết nối máy POS & cổng quẹt thẻ cho tiệm {{salonName}} hôm nay ạ. Anh/chị chuẩn bị sẵn giúp em mật khẩu Wi-Fi tại quầy lễ tân nhé, khi nào anh/chị ở tiệm nhá máy em gọi hướng dẫn chi tiết cách tính tip & chia lương thợ luôn ạ!",
      en: "Hi {{ownerName}}, our technical specialist is ready for {{salonName}}'s live POS & card terminal walkthrough today! Please have your front-desk Wi-Fi password handy — text us whenever you're at the counter and we'll call right over to cover checkout, tips, and technician commission splits."
    },
    {
      id: "tpl_mkt_approval",
      category: "marketing_report",
      title: "Gửi duyệt mẫu Thiết kế Poster / Video TV Signage / SMS Khuyến mãi lễ Mỹ",
      tags: ["Marketing", "Duyệt bài"],
      vi: "Dạ chào {{ownerName}}, team Marketing gửi anh/chị mẫu thiết kế & nội dung chương trình ưu đãi mới cho tiệm {{salonName}} ạ.\nAnh/chị xem qua màu sắc và mức giá ưu đãi trên hình đã đúng ý mình chưa nhé. Nếu cần chỉnh giá món nào anh/chị nhắn em sửa liền, còn ưng ý rồi thì nhắn \"OK\" để em cho lên lịch chạy luôn ạ!",
      en: "Hi {{ownerName}}, our Marketing team just prepared the new promo design & campaign copy for {{salonName}}!\nPlease take a quick look at the pricing and offer details. Let us know if you'd like any tweaks, or reply \"OK\" and we'll publish & schedule it right away!"
    },
    {
      id: "tpl_mkt_biweekly_report",
      category: "marketing_report",
      title: "Báo cáo kết quả Tăng trưởng Google Maps định kỳ (2 tuần/lần)",
      tags: ["AM", "Báo cáo"],
      vi: "Dạ chào {{ownerName}}, em gửi anh/chị báo cáo kết quả tăng trưởng của tiệm {{salonName}} (Gói {{packageName}}):\n⭐ Điểm sao Google Maps: {{baselineRating}}★ → {{currentRating}}★\n📈 Tổng lượng đánh giá: {{currentReviews}} reviews (+{{reviewsGain}} đánh giá 5★ mới)\n🔗 Link Maps tiệm: {{googleMapsUrl}}\nTuần tới tiệm mình có muốn đẩy mạnh dịch vụ nào (Pedicure, Gel-X, Dip...) hay đổi ưu đãi mới không để team em tối ưu tiếp ạ?",
      en: "Hi {{ownerName}}, here is your latest growth snapshot for {{salonName}} ({{packageName}}):\n⭐ Google Maps Rating: {{baselineRating}}★ → {{currentRating}}★\n📈 Total Google Reviews: {{currentReviews}} reviews (+{{reviewsGain}} new 5★ reviews!)\n🔗 Maps Profile: {{googleMapsUrl}}\nWould you like to spotlight any special services or seasonal promos next week? Just reply here and we'll update everything for you!"
    },
    {
      id: "tpl_sup_1star_reply",
      category: "support_review",
      title: "Mẫu phản hồi Review 1-2 sao lịch sự chuẩn Mỹ trên Google Maps",
      tags: ["Support", "Xử lý khủng hoảng"],
      vi: "Dạ {{ownerName}} ơi, em soạn sẵn đoạn phản hồi tiếng Anh chuyên nghiệp, khéo léo để dán lên Google Maps trả lời đánh giá không tốt vừa rồi (giúp khách Mỹ khác đọc vào thấy tiệm {{salonName}} rất cầu thị và uy tín):\n\n\"Thank you for sharing your feedback with {{salonName}}. Providing clean, relaxing, and high-quality nail care is always our top priority, and we are truly sorry your recent visit fell short of expectations. Please reach out to our manager directly at the salon so we can personally look into this and make things right for you.\"",
      en: "Thank you for sharing your feedback with {{salonName}}. Providing clean, relaxing, and top-quality nail care is always our highest priority, and we are sorry to hear your experience did not meet our usual standards. Please contact our salon manager directly so we can personally review what happened and make it right for you."
    },
    {
      id: "tpl_sup_resolved",
      category: "support_review",
      title: "Thông báo đã xử lý xong yêu cầu kỹ thuật / đổi giá Menu cho tiệm",
      tags: ["Support", "Hoàn tất"],
      vi: "Dạ chào {{ownerName}}, yêu cầu hỗ trợ kỹ thuật / cập nhật thông tin của tiệm {{salonName}} đã được bên em xử lý hoàn tất 100% rồi ạ! Anh/chị kiểm tra lại giúp em xem đã mượt hết chưa nhé. Bất cứ lúc nào tại tiệm cần hỗ trợ gấp cứ nhắn tin hoặc gọi bên em liền ạ!",
      en: "Hi {{ownerName}}, the update / technical support request for {{salonName}} has been 100% completed and verified! Please take a quick look on your end when you have a moment, and reach out anytime if your team needs anything else."
    },
    {
      id: "tpl_renew_14d",
      category: "renewal_upsell",
      title: "Nhắc lịch gia hạn gói trước 14 ngày (Giữ mạch SEO & Review không gián đoạn)",
      tags: ["AM", "Gia hạn"],
      vi: "Dạ chào {{ownerName}}, em nhắn báo nhẹ là gói \"{{packageName}}\" của tiệm {{salonName}} sẽ đến kỳ hết hạn vào ngày {{expiryDate}} (còn khoảng {{daysLeft}} ngày nữa ạ).\nThời gian qua chỉ số Google Maps của tiệm đã lên mức {{currentRating}}★ ({{currentReviews}} reviews) rất đẹp. Để giữ nhịp hiển thị Top tìm kiếm khu vực không bị đứt quãng, em gửi anh/chị ưu đãi tái ký kỳ tiếp theo nhé ạ!",
      en: "Hi {{ownerName}}, friendly heads-up that {{salonName}}'s \"{{packageName}}\" plan is coming up for renewal on {{expiryDate}} (in {{daysLeft}} days).\nYour Google Maps profile has grown nicely to {{currentRating}}★ ({{currentReviews}} total reviews)! To keep your local search ranking and momentum running without interruption, let me know if you'd like me to send over your loyalty renewal option for the next term!"
    },
    {
      id: "tpl_upsell_combo",
      category: "renewal_upsell",
      title: "Đề xuất Upsell từ gói lẻ lên Gói Combo Marketing + Hệ thống POS 6-12 tháng",
      tags: ["AM", "Upsell"],
      vi: "Dạ chào {{ownerName}}, gói lẻ vừa rồi của tiệm {{salonName}} đạt hiệu quả tăng trưởng rất tốt ({{currentRating}}★ • {{currentReviews}} reviews)! Hiện bên em đang có chương trình ưu đãi đặc biệt dành riêng cho khách cũ nâng cấp lên Gói Combo Marketing Dài Hạn (6 - 12 tháng) kèm tự động thu SMS khách Check-in để giữ chân khách quay lại đều mỗi tháng và tiết kiệm hơn 30% chi phí. Anh/chị rảnh lúc nào em gửi bảng quyền lợi chi tiết anh/chị tham khảo nha!",
      en: "Hi {{ownerName}}, {{salonName}} has seen awesome momentum from your recent campaign (now at {{currentRating}}★ with {{currentReviews}} reviews)! Since you're an existing client, you qualify for our loyal-client upgrade discount on our 6- or 12-Month Full Marketing & Automated SMS Check-in System — saving over 30% while keeping clients returning every month. Would you like me to text over the upgrade details?"
    }
  ];

  function fmtDateShort(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
  }

  function interpolateMessageTemplate(rawTemplate, client, sig, lang = "vi") {
    const text = String(rawTemplate || "");
    if (!client) {
      const ph = lang === "en"
        ? {
            ownerName: "[Owner Name]",
            salonName: "[Salon Name]",
            packageName: "[Package Name]",
            dealValue: "[$ Amount]",
            startDate: "[Start Date]",
            expiryDate: "[Expiry Date]",
            daysLeft: "14",
            trackingNumber: "[Tracking #]",
            shippingStatus: "In Transit",
            baselineRating: "4.2",
            currentRating: "4.8",
            currentReviews: "120",
            reviewsGain: "35",
            onboardingFormUrl: "[Onboarding Form Link]",
            googleMapsUrl: "[Google Maps Link]",
            websiteUrl: "[Salon Website]"
          }
        : {
            ownerName: "[Tên Chủ Tiệm]",
            salonName: "[Tên Tiệm Nail]",
            packageName: "[Tên Gói Dịch Vụ]",
            dealValue: "[Giá Trị Gói]",
            startDate: "[Ngày Bắt Đầu]",
            expiryDate: "[Ngày Hết Hạn]",
            daysLeft: "14",
            trackingNumber: "[Mã Vận Đơn POS]",
            shippingStatus: "Đang vận chuyển",
            baselineRating: "4.2",
            currentRating: "4.8",
            currentReviews: "120",
            reviewsGain: "35",
            onboardingFormUrl: "[Link Form Onboarding]",
            googleMapsUrl: "[Link Google Maps]",
            websiteUrl: "[Link Website]"
          };
      return text.replace(/\{\{(\w+)\}\}/g, (_, k) => (ph[k] !== undefined ? ph[k] : "{{" + k + "}}"));
    }

    const bRating = (client.metrics && client.metrics.baselineRating) || (client.metrics && client.metrics.currentRating) || "4.5";
    const cRating = (client.metrics && client.metrics.currentRating) || bRating;
    const cReviews = (client.metrics && client.metrics.currentReviews) || 0;
    const gain = sig && typeof sig.reviewsGain === "number"
      ? sig.reviewsGain
      : Math.max(0, cReviews - ((client.metrics && client.metrics.baselineReviews) || 0));

    const vars = {
      ownerName: client.ownerName || (lang === "en" ? "there" : "Anh/Chị"),
      salonName: client.salonName || (lang === "en" ? "your salon" : "tiệm mình"),
      packageName: client.packageName || "Marketing Package",
      dealValue: "$" + (Number(client.dealValue) || 0).toLocaleString("en-US"),
      startDate: fmtDateShort(client.startDate) || "—",
      expiryDate: fmtDateShort(client.expiresAt) || "—",
      daysLeft: sig && sig.daysUntilExpiry !== null ? String(Math.max(0, sig.daysUntilExpiry)) : "14",
      trackingNumber: (client.vault && client.vault.trackingNumber) || (lang === "en" ? "[Pending Tracking #]" : "[Đang cập nhật mã vận đơn]"),
      shippingStatus: (client.vault && client.vault.shippingStatus) || "Đang vận chuyển",
      baselineRating: String(bRating),
      currentRating: String(cRating),
      currentReviews: String(cReviews),
      reviewsGain: String(gain),
      onboardingFormUrl: (client.vault && client.vault.onboardingFormUrl) || "https://simplemarketingus.com",
      googleMapsUrl: (client.vault && client.vault.googleMapsUrl) || "Google Maps",
      websiteUrl: (client.vault && client.vault.websiteUrl) || ""
    };

    return text.replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : "{{" + k + "}}"));
  }

  // ĐÃ TẮT HOÀN TOÀN 100% TÍNH NĂNG NẠP DATA MẪU / GIẢ LẬP — CHỈ LƯU KHÁCH HÀNG THẬT
  function buildMockColdCallWebhookPayload() {
    return null;
  }

  function getInitialSampleSalons() {
    return [];
  }

  window.FulfillmentCatalog = {
    DAY_MS,
    US_STATES,
    BILLING_CYCLES,
    SUPPORT_CATEGORIES,
    SHIPPING_STEPS,
    SERVICE_PACKAGES,
    TEMPLATE_CATEGORIES,
    DEFAULT_MESSAGE_TEMPLATES,
    interpolateMessageTemplate,
    normalizeUSPhone,
    formatUSPhone,
    getTimezoneByState,
    inferStateFromPhone,
    calculateExpiryDateISO,
    matchPackageAndTrack,
    buildTasksForPackage,
    buildMockColdCallWebhookPayload,
    getInitialSampleSalons
  };
})();
