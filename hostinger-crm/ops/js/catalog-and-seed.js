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
