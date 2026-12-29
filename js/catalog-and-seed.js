// ==========================================================================
// Simple CRM Post-Sales & Client Success — Danh mục Gói, Múi Giờ Tiểu Bang Mỹ,
// Auto-Task / Deliverables Templates & 8 Hồ Sơ Tiệm Nail Mẫu Thực Tế Tại Mỹ
// ==========================================================================

(function () {
  "use strict";

  const DAY_MS = 24 * 60 * 60 * 1000;

  // Bảng Tiểu Bang Mỹ -> Múi giờ địa phương chuẩn (hỗ trợ tự suy ra giờ hiện tại tại tiệm)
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
    "713": "TX", "281": "TX", "832": "TX", "214": "TX", "469": "TX", "972": "TX", "512": "TX", "210": "TX", "817": "TX",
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

  // Danh mục Gói Dịch Vụ Mẫu (Hỗ trợ cả chọn gói mẫu lẫn tự nhập tên gói/giá mới)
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
      defaultPrice: 299,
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
      defaultPrice: 549,
      hasHardware: false,
      defaultDeliverables: [
        { key: "google_reviews", label: "Google Reviews 5★ cam kết", completed: 0, target: 100, unit: "reviews" }
      ]
    },
    {
      id: "pkg_design_gift",
      name: "Thiết Kế Menu / Poster / Gift Card Lẻ",
      trackType: "fast_track",
      billingCycle: "Gói lẻ theo tiến độ",
      durationDays: 14,
      defaultPrice: 149,
      hasHardware: false,
      defaultDeliverables: [
        { key: "design_assets", label: "Ấn phẩm Menu / Gift Card hoàn thiện", completed: 0, target: 2, unit: "bộ" }
      ]
    },
    {
      id: "pkg_mkt_3m",
      name: "Gói Marketing Tổng Thể 3 Tháng",
      trackType: "full_track",
      billingCycle: "3 tháng",
      durationDays: 90,
      defaultPrice: 1190,
      hasHardware: false,
      defaultDeliverables: [
        { key: "google_reviews", label: "Google Reviews 5★ tăng trưởng", completed: 0, target: 45, unit: "reviews" },
        { key: "sms_campaigns", label: "Chiến dịch SMS & Social ưu đãi", completed: 0, target: 6, unit: "chiến dịch" },
        { key: "holiday_banners", label: "Thiết kế Banner / Menu lễ Mỹ", completed: 0, target: 3, unit: "bộ" }
      ]
    },
    {
      id: "pkg_mkt_6m",
      name: "Gói Marketing & Digital Signage 6 Tháng",
      trackType: "full_track",
      billingCycle: "6 tháng",
      durationDays: 180,
      defaultPrice: 2100,
      hasHardware: false,
      defaultDeliverables: [
        { key: "google_reviews", label: "Google Reviews 5★ tăng trưởng", completed: 0, target: 90, unit: "reviews" },
        { key: "sms_campaigns", label: "Chiến dịch SMS Khuyến mãi", completed: 0, target: 12, unit: "chiến dịch" },
        { key: "tv_signage", label: "Video Màn hình TV Digital Signage", completed: 0, target: 6, unit: "video" }
      ]
    },
    {
      id: "pkg_combo_pos_6m",
      name: "Combo Marketing + Hệ Thống Máy POS 6 Tháng",
      trackType: "full_track",
      billingCycle: "6 tháng",
      durationDays: 180,
      defaultPrice: 2690,
      hasHardware: true,
      defaultDeliverables: [
        { key: "pos_menu_setup", label: "Cài đặt Máy POS, Máy in & Menu giá", completed: 0, target: 1, unit: "hệ thống" },
        { key: "google_reviews", label: "Google Reviews 5★ tự động qua POS", completed: 0, target: 90, unit: "reviews" },
        { key: "sms_campaigns", label: "Chiến dịch SMS Check-in & Sinh nhật", completed: 0, target: 12, unit: "chiến dịch" }
      ]
    },
    {
      id: "pkg_combo_pos_12m",
      name: "Combo Marketing + Hệ Thống POS & Merchant 12 Tháng",
      trackType: "full_track",
      billingCycle: "12 tháng",
      durationDays: 365,
      defaultPrice: 4800,
      hasHardware: true,
      defaultDeliverables: [
        { key: "pos_merchant", label: " Triển khai POS, Merchant & Website SEO", completed: 0, target: 1, unit: "trọn gói" },
        { key: "google_reviews", label: "Google Reviews 5★ cam kết năm", completed: 0, target: 180, unit: "reviews" },
        { key: "sms_campaigns", label: "Chiến dịch SMS Remarketing lễ Mỹ", completed: 0, target: 24, unit: "chiến dịch" }
      ]
    },
    {
      id: "pkg_vip_all_12m",
      name: "VIP All-in-One: Website + Marketing + POS 12 Tháng",
      trackType: "full_track",
      billingCycle: "12 tháng",
      durationDays: 365,
      defaultPrice: 5400,
      hasHardware: true,
      defaultDeliverables: [
        { key: "web_pos_vip", label: "Website Booking + POS + Digital Signage", completed: 0, target: 1, unit: "hệ thống" },
        { key: "google_reviews", label: "Google Reviews 5★ tăng trưởng VIP", completed: 0, target: 200, unit: "reviews" },
        { key: "sms_campaigns", label: "Chiến dịch SMS VIP & Chăm sóc khách cũ", completed: 0, target: 26, unit: "chiến dịch" }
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

  // Tính Ngày hết hạn từ Ngày bắt đầu + Chu kỳ gói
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
      else if (lower.includes("gift") || lower.includes("poster") || lower.includes("thiết kế lẻ")) found = SERVICE_PACKAGES[3];
      else if (lower.includes("vip") && lower.includes("12")) found = SERVICE_PACKAGES[8];
      else if ((lower.includes("pos") || lower.includes("combo")) && lower.includes("12")) found = SERVICE_PACKAGES[7];
      else if ((lower.includes("pos") || lower.includes("combo")) && lower.includes("6")) found = SERVICE_PACKAGES[6];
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
        : Boolean((found && found.hasHardware) || /pos|máy|merchant|hardware/i.test(lower));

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
      defaultPrice: explicitPrice !== undefined && Number(explicitPrice) > 0 ? Number(explicitPrice) : (found ? found.defaultPrice : 299),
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

  // Tạo dữ liệu giả lập nhận Deal từ App Cold Call (Nút "⚡ Giả lập nhận Deal từ App Cold Call")
  let mockCounter = 0;
  function buildMockColdCallWebhookPayload() {
    const samples = [
      {
        salonName: "Beverly Glow Nails & Spa",
        ownerName: "Chị Thảo ( Tiffany )",
        mobilePhone: "(714) 862-3910",
        salonPhone: "(714) 862-3900",
        address: "9842 Bolsa Ave, Westminster",
        stateCode: "CA",
        preferredLanguage: "Tiếng Việt",
        packageName: "Gói Tăng 50 Google Maps Reviews 5★",
        dealValue: 299,
        billingCycle: "Gói lẻ theo tiến độ",
        paymentStatus: "Đã thanh toán",
        googleMapsUrl: "https://maps.google.com/?q=Beverly+Glow+Nails+Westminster+CA",
        salesRep: "Leon",
        salesHandoverNotes: "Chị Thảo vừa mở thêm khu Pedicure mới, muốn đẩy nhanh 50 reviews 5 sao trong tháng này. Nếu hiệu quả tốt chị hứa lên gói Combo 6 tháng."
      },
      {
        salonName: "Magnolia Uptown Nail Lounge",
        ownerName: "Anh Hùng ( Henry )",
        mobilePhone: "(832) 614-7725",
        salonPhone: "(832) 614-7700",
        address: "5120 Westheimer Rd, Houston",
        stateCode: "TX",
        preferredLanguage: "Tiếng Việt",
        packageName: "Combo Marketing + Hệ Thống Máy POS 6 Tháng",
        dealValue: 2690,
        billingCycle: "6 tháng",
        paymentStatus: "Đã thanh toán",
        googleMapsUrl: "https://maps.google.com/?q=Magnolia+Uptown+Nail+Lounge+Houston+TX",
        salesRep: "Sully",
        salesHandoverNotes: "Tiệm 16 bàn khách Mỹ trắng khu Galleria. Anh Hùng cần gửi gấp bộ máy POS + iPad Check-in trước thứ Sáu để kịp khai trương."
      },
      {
        salonName: "Palm Breeze Nail Boutique",
        ownerName: "Ms. Jenny Nguyễn",
        mobilePhone: "(407) 913-4482",
        salonPhone: "(407) 913-4400",
        address: "2415 E Colonial Dr, Orlando",
        stateCode: "FL",
        preferredLanguage: "Tiếng Anh",
        packageName: "Gói Marketing Tổng Thể 3 Tháng",
        dealValue: 1190,
        billingCycle: "3 tháng",
        paymentStatus: "Chờ thanh toán",
        googleMapsUrl: "https://maps.google.com/?q=Palm+Breeze+Nail+Boutique+Orlando+FL",
        salesRep: "Leon",
        salesHandoverNotes: "Jenny thích giao tiếp tin nhắn bằng Tiếng Anh ngắn gọn. Đã gửi Invoice qua email, chờ chị thanh toán chiều nay là thu Menu luôn."
      }
    ];
    const pick = samples[mockCounter % samples.length];
    mockCounter += 1;
    const rand4 = Math.floor(1000 + Math.random() * 8999);
    const areaPrefix = pick.mobilePhone.slice(0, 10);
    return {
      ...pick,
      external_lead_id: "CC-LIVE-" + rand4,
      mobilePhone: areaPrefix + rand4,
      phone: areaPrefix + rand4
    };
  }

  // ==========================================================================
  // 8 HỒ SƠ TIỆM NAIL THỰC TẾ TẠI MỸ (BAO PHỦ TRỌN VẸN MỌI KỊCH BẢN KIỂM THỬ)
  // ==========================================================================
  function getInitialSampleSalons() {
    const now = Date.now();
    const isoOffsetDays = (d) => new Date(now + d * DAY_MS).toISOString();

    return [
      // 1. CỘT 1 — Fast-Track 50 Reviews Đã Thanh Toán (Sẵn sàng bấm 1 chạm nhảy thẳng sang Cột 3)
      {
        id: "sample_salon_01",
        isSampleData: true,
        external_lead_id: "WON-2401",
        salonName: "Bella Luxe Nails & Spa",
        ownerName: "Chị Linh (Linda Trần)",
        phone: "(714) 558-2391",
        mobilePhone: "(714) 558-2391",
        salonPhone: "(714) 558-2300",
        normalizedPhone: "7145582391",
        email: "linda.bellaluxenails@gmail.com",
        tableCount: 14,
        address: "9618 Garden Grove Blvd, Garden Grove",
        stateCode: "CA",
        timezone: "America/Los_Angeles",
        timezoneShort: "PT (Giờ Bờ Tây)",
        preferredLanguage: "Tiếng Việt",
        salesRep: "Leon",
        salesHandoverNotes: "Tiệm nằm ngay khu đông khách Garden Grove. Chị Linh đã Zelle đủ $299 và gửi sẵn link Google Maps, muốn kích hoạt chạy tăng 50 Reviews ngay hôm nay.",
        packageId: "pkg_rev_50",
        packageName: "Gói Tăng 50 Google Maps Reviews 5★",
        trackType: "fast_track",
        billingCycle: "Gói lẻ theo tiến độ",
        dealValue: 299,
        lifetimeValue: 299,
        paymentStatus: "Đã thanh toán",
        hasHardware: false,
        stage: "onboarding",
        createdAt: isoOffsetDays(-1),
        stageEnteredAt: isoOffsetDays(-1),
        lastUpdatedAt: isoOffsetDays(-0.2),
        startDate: isoOffsetDays(0),
        expiresAt: isoOffsetDays(35),
        isPausedPackage: false,
        pausedAt: null,
        pausedRemainingDays: null,
        dateAdjustmentLogs: [],
        onboardingDocs: { photosAndMenu: true, gbpAccess: true, legalOrForm: false },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Bella+Luxe+Nails+Garden+Grove+CA",
          driveFolderUrl: "https://drive.google.com/drive/folders/bella-luxe-assets",
          onboardingFormUrl: "",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-2401.pdf",
          websiteUrl: "",
          trackingNumber: "",
          shippingStatus: "Chờ gửi"
        },
        metrics: {
          baselineRating: 4.3,
          baselineReviews: 64,
          baselineWebSeo: "Chưa có website, Maps đứng top 9 khu vực",
          currentRating: 4.3,
          currentReviews: 64,
          currentWebSeo: "Đang chuẩn bị kích hoạt chiến dịch Review"
        },
        deliverables: [
          { id: "d_01_1", key: "google_reviews", label: "Google Reviews 5★ cam kết", completed: 0, target: 50, unit: "reviews" }
        ],
        marketingBrief: {
          keyPromotions: "Giảm 15% Combo Gel-X & Deluxe Pedicure thứ Ba - thứ Năm",
          brandColors: "Hồng Pastel & Trắng kem sang trọng",
          coreServices: "Gel-X, Ombre Powder, Organic Spa Pedicure"
        },
        lastMarketingActivityAt: isoOffsetDays(-0.5),
        marketingLogs: [],
        supportTickets: [],
        healthScoreMode: "auto",
        manualHealthScore: "green",
        lastAmContactAt: isoOffsetDays(-1),
        lastReportSentAt: isoOffsetDays(-1),
        upsellPotential: true,
        subscriptionHistory: [],
        tasks: [
          { id: "t_101", templateKey: "fast_verify_maps", role: "Setup", title: "Xác nhận thanh toán & kiểm tra link Google Maps", done: true, isWeekly: false, createdAt: isoOffsetDays(-1) },
          { id: "t_102", templateKey: "fast_baseline", role: "Setup", title: "Chụp chỉ số gốc (Baseline: 4.3★ / 64 Reviews)", done: true, isWeekly: false, createdAt: isoOffsetDays(-1) },
          { id: "t_103", templateKey: "fast_run_campaign", role: "Marketing", title: "Kích hoạt lịch lên 50 Google Reviews tự nhiên", done: false, isWeekly: true, createdAt: isoOffsetDays(-1) }
        ],
        logs: [
          { id: "lg_101", at: isoOffsetDays(-0.2), author: "Setup", text: "✅ Đã xác nhận tiền về $299 & kiểm tra Link Maps hợp lệ. Sẵn sàng bấm Kích hoạt nhanh!" }
        ]
      },

      // 2. CỘT 1 — Full-Track Ngâm 4 Ngày Chưa Đủ Hồ Sơ (Cảnh báo Viền Vàng/Cam > 3 ngày)
      {
        id: "sample_salon_02",
        isSampleData: true,
        external_lead_id: "WON-2395",
        salonName: "Peachtree Buckhead Nail Bar",
        ownerName: "Anh Tuấn (Tony Phạm)",
        phone: "(404) 731-8842",
        mobilePhone: "(404) 731-8842",
        salonPhone: "(404) 731-8800",
        normalizedPhone: "4047318842",
        email: "tony.peachtreenails@gmail.com",
        tableCount: 18,
        address: "3340 Peachtree Rd NE, Atlanta",
        stateCode: "GA",
        timezone: "America/New_York",
        timezoneShort: "ET (Giờ Bờ Đông)",
        preferredLanguage: "Tiếng Việt",
        salesRep: "Sully",
        salesHandoverNotes: "Tiệm lớn ở khu tài chính Buckhead. Anh Tuấn bận quản lý 2 tiệm nên hay quên check tin nhắn buổi sáng, nên gọi nhắc anh cấp quyền Google Business sau 2h chiều giờ Atlanta.",
        packageId: "pkg_mkt_3m",
        packageName: "Gói Marketing Tổng Thể 3 Tháng",
        trackType: "full_track",
        billingCycle: "3 tháng",
        dealValue: 1190,
        lifetimeValue: 1190,
        paymentStatus: "Chờ thanh toán",
        hasHardware: false,
        stage: "onboarding",
        createdAt: isoOffsetDays(-5),
        stageEnteredAt: isoOffsetDays(-5),
        lastUpdatedAt: isoOffsetDays(-4.2),
        startDate: isoOffsetDays(2),
        expiresAt: isoOffsetDays(92),
        isPausedPackage: false,
        pausedAt: null,
        pausedRemainingDays: null,
        dateAdjustmentLogs: [],
        onboardingDocs: { photosAndMenu: true, gbpAccess: false, legalOrForm: false },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Peachtree+Buckhead+Nail+Bar+Atlanta+GA",
          driveFolderUrl: "https://drive.google.com/drive/folders/peachtree-buckhead",
          onboardingFormUrl: "https://forms.gle/onboarding-peachtree",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-2395.pdf",
          websiteUrl: "",
          trackingNumber: "",
          shippingStatus: "Chờ gửi"
        },
        metrics: {
          baselineRating: 4.1,
          baselineReviews: 88,
          baselineWebSeo: "Chưa tối ưu từ khóa Nail Bar Buckhead",
          currentRating: 4.1,
          currentReviews: 88,
          currentWebSeo: "Đang chờ cấp quyền quản trị GBP"
        },
        deliverables: [
          { id: "d_02_1", key: "google_reviews", label: "Google Reviews 5★ tăng trưởng", completed: 0, target: 45, unit: "reviews" },
          { id: "d_02_2", key: "sms_campaigns", label: "Chiến dịch SMS & Social ưu đãi", completed: 0, target: 6, unit: "chiến dịch" }
        ],
        marketingBrief: {
          keyPromotions: "Happy Hour Mon-Wed 10% OFF Champagne Pedicure",
          brandColors: "Xanh Emerald & Vàng Gold",
          coreServices: "Champagne Spa Pedicure, Acrylic Full Set, Bridal Nails"
        },
        lastMarketingActivityAt: isoOffsetDays(-4.2),
        marketingLogs: [],
        supportTickets: [],
        healthScoreMode: "auto",
        manualHealthScore: "yellow",
        lastAmContactAt: isoOffsetDays(-4),
        lastReportSentAt: null,
        upsellPotential: false,
        subscriptionHistory: [],
        tasks: [
          { id: "t_201", templateKey: "full_collect_docs", role: "Setup", title: "Nhắc anh Tuấn chấp nhận email mời quyền quản trị Google Business Profile", done: false, isWeekly: false, createdAt: isoOffsetDays(-5) },
          { id: "t_202", templateKey: "full_payment", role: "AM", title: "Xác nhận thanh toán Invoice $1,190", done: false, isWeekly: false, createdAt: isoOffsetDays(-5) }
        ],
        logs: [
          { id: "lg_201", at: isoOffsetDays(-4.2), author: "Setup", text: "⏳ Đã nhận ảnh bảng giá Menu nhưng chưa nhận được quyền GBP & thanh toán (Ngâm quá 3 ngày)." }
        ]
      },

      // 3. CỘT 2 — Đang Cài Đặt Combo POS 12 Tháng Đang Giao Máy + Có Log Lùi Ngày Bắt Đầu!
      {
        id: "sample_salon_03",
        isSampleData: true,
        external_lead_id: "WON-2388",
        salonName: "Royal Galleria Nails & Lounge",
        ownerName: "Chị Mai & Anh Khoa",
        phone: "(713) 892-6410",
        mobilePhone: "(713) 892-6410",
        salonPhone: "(713) 892-6400",
        normalizedPhone: "7138926410",
        email: "royalgallerianails.tx@gmail.com",
        tableCount: 22,
        address: "5085 Westheimer Rd, Houston",
        stateCode: "TX",
        timezone: "America/Chicago",
        timezoneShort: "CT (Giờ Miền Trung)",
        preferredLanguage: "Tiếng Việt",
        salesRep: "Leon",
        salesHandoverNotes: "Hợp đồng lớn 12 tháng kèm trọn bộ Máy POS chạm 2 màn hình, iPad Check-in khách và cổng Merchant. Cam kết tính ngày bắt đầu gói từ ngày tiệm nhận được thùng máy POS.",
        packageId: "pkg_combo_pos_12m",
        packageName: "Combo Marketing + Hệ Thống POS & Merchant 12 Tháng",
        trackType: "full_track",
        billingCycle: "12 tháng",
        dealValue: 4800,
        lifetimeValue: 4800,
        paymentStatus: "Đã thanh toán",
        hasHardware: true,
        stage: "setup",
        createdAt: isoOffsetDays(-6),
        stageEnteredAt: isoOffsetDays(-2),
        lastUpdatedAt: isoOffsetDays(-0.5),
        startDate: isoOffsetDays(3),
        expiresAt: isoOffsetDays(368),
        isPausedPackage: false,
        pausedAt: null,
        pausedRemainingDays: null,
        dateAdjustmentLogs: [
          {
            id: "dlog_301",
            at: isoOffsetDays(-1),
            oldStart: isoOffsetDays(-4),
            newStart: isoOffsetDays(3),
            oldExpiry: isoOffsetDays(361),
            newExpiry: isoOffsetDays(368),
            actor: "Setup Minh",
            reason: "Lùi ngày bắt đầu 7 ngày chờ UPS giao thùng máy POS & máy in nhiệt tới Houston TX theo đúng cam kết với chị Mai."
          }
        ],
        onboardingDocs: { photosAndMenu: true, gbpAccess: true, legalOrForm: true },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Royal+Galleria+Nails+Houston+TX",
          driveFolderUrl: "https://drive.google.com/drive/folders/royal-galleria-pos",
          onboardingFormUrl: "https://forms.gle/royal-galleria-done",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-2388.pdf",
          websiteUrl: "https://royalgallerianailstx.com",
          trackingNumber: "1Z999AA10123456784",
          shippingStatus: "Đang vận chuyển"
        },
        metrics: {
          baselineRating: 4.4,
          baselineReviews: 128,
          baselineWebSeo: "Website cũ không đặt lịch online được trên iPhone",
          currentRating: 4.4,
          currentReviews: 131,
          currentWebSeo: "Đã dựng xong bản Staging Website Booking mới"
        },
        deliverables: [
          { id: "d_03_1", key: "pos_merchant", label: "Cài đặt POS, Merchant & Website Booking", completed: 0, target: 1, unit: "hệ thống" },
          { id: "d_03_2", key: "google_reviews", label: "Google Reviews 5★ cam kết năm", completed: 3, target: 180, unit: "reviews" },
          { id: "d_03_3", key: "sms_campaigns", label: "Chiến dịch SMS Check-in tự động", completed: 0, target: 24, unit: "chiến dịch" }
        ],
        marketingBrief: {
          keyPromotions: "Tặng $10 Gift Voucher cho khách Check-in lần đầu trên iPad POS",
          brandColors: "Trắng Marble, Vàng Champagne & Đen sang trọng",
          coreServices: "Luxury Collagen Pedicure, Custom 3D Nail Art, Builder Gel"
        },
        lastMarketingActivityAt: isoOffsetDays(-1),
        marketingLogs: [
          { id: "ml_301", at: isoOffsetDays(-1), actor: "Marketing Lan", title: "Hoàn thành giao diện Website Booking & tích hợp form thu SMS từ iPad POS" }
        ],
        supportTickets: [],
        healthScoreMode: "auto",
        manualHealthScore: "green",
        lastAmContactAt: isoOffsetDays(-1),
        lastReportSentAt: isoOffsetDays(-1),
        upsellPotential: false,
        subscriptionHistory: [],
        tasks: [
          { id: "t_301", templateKey: "full_collect_docs", role: "Setup", title: "Thu đủ hồ sơ Voided Check đăng ký cổng Merchant & Menu 85 dịch vụ", done: true, isWeekly: false, createdAt: isoOffsetDays(-5) },
          { id: "t_302", templateKey: "pos_config_ship", role: "Setup", title: "Nhập sẵn 85 món Menu vào máy POS & gửi UPS (1Z999AA10123456784)", done: true, isWeekly: false, createdAt: isoOffsetDays(-2) },
          { id: "t_303", templateKey: "pos_remote_guide", role: "Setup", title: "Gọi Video hướng dẫn lễ tân cắm mạng LAN & quẹt thử thẻ $1 khi máy tới", done: false, isWeekly: false, createdAt: isoOffsetDays(-2) }
        ],
        logs: [
          { id: "lg_301", at: isoOffsetDays(-0.5), author: "Setup Minh", text: "📦 Kiện hàng máy POS đã tới trạm phân phối UPS Dallas, dự kiến giao tới tiệm trong 2 ngày tới." }
        ]
      },

      // 4. CỘT 3 ACTIVE — Fast-Track 50 Reviews Đạt 41/50 (Ứng viên sáng giá để AM Upsell lên gói 6-12 tháng!)
      {
        id: "sample_salon_04",
        isSampleData: true,
        external_lead_id: "WON-2340",
        salonName: "Sunshine Orlando Nails & Spa",
        ownerName: "Chị Hạnh (Hannah Vũ)",
        phone: "(407) 625-9183",
        mobilePhone: "(407) 625-9183",
        salonPhone: "(407) 625-9100",
        normalizedPhone: "4076259183",
        email: "hannah.sunshineorlando@gmail.com",
        tableCount: 12,
        address: "7645 International Dr, Orlando",
        stateCode: "FL",
        timezone: "America/New_York",
        timezoneShort: "ET (Giờ Bờ Đông)",
        preferredLanguage: "Tiếng Việt",
        salesRep: "Leon",
        salesHandoverNotes: "Tiệm gần khu du lịch Orlando, khách vãng lai tìm trên Google Maps rất nhiều. Chị Hạnh mua thử gói 50 Reviews trước để xem tốc độ khách gọi tăng ra sao.",
        packageId: "pkg_rev_50",
        packageName: "Gói Tăng 50 Google Maps Reviews 5★",
        trackType: "fast_track",
        billingCycle: "Gói lẻ theo tiến độ",
        dealValue: 299,
        lifetimeValue: 299,
        paymentStatus: "Đã thanh toán",
        hasHardware: false,
        stage: "active",
        createdAt: isoOffsetDays(-21),
        stageEnteredAt: isoOffsetDays(-20),
        lastUpdatedAt: isoOffsetDays(-1),
        startDate: isoOffsetDays(-20),
        expiresAt: isoOffsetDays(18),
        isPausedPackage: false,
        pausedAt: null,
        pausedRemainingDays: null,
        dateAdjustmentLogs: [],
        onboardingDocs: { photosAndMenu: true, gbpAccess: true, legalOrForm: true },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Sunshine+Orlando+Nails+Orlando+FL",
          driveFolderUrl: "https://drive.google.com/drive/folders/sunshine-orlando",
          onboardingFormUrl: "",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-2340.pdf",
          websiteUrl: "https://sunshineorlandonails.com",
          trackingNumber: "",
          shippingStatus: "Chờ gửi"
        },
        metrics: {
          baselineRating: 4.2,
          baselineReviews: 53,
          baselineWebSeo: "Hạng 8 từ khóa Nail Salon near International Dr",
          currentRating: 4.8,
          currentReviews: 94,
          currentWebSeo: "Lên Top 2 Google Maps khu vực, lượt chỉ đường tăng +68%"
        },
        deliverables: [
          { id: "d_04_1", key: "google_reviews", label: "Google Reviews 5★ cam kết", completed: 41, target: 50, unit: "reviews" }
        ],
        marketingBrief: {
          keyPromotions: "Walk-ins Welcome • Free Hot Stone Massage với gói Volcano Pedicure",
          brandColors: "Cam Coral & Xanh Biển Tropical",
          coreServices: "Volcano Spa Pedicure, Dipping Powder, Vacation Nail Art"
        },
        lastMarketingActivityAt: isoOffsetDays(-2),
        marketingLogs: [
          { id: "ml_401", at: isoOffsetDays(-2), actor: "Marketing Lan", title: "Hoàn thành đợt 4 (+11 Reviews 5★ có kèm hình ảnh bộ móng thật của khách du lịch)" },
          { id: "ml_402", at: isoOffsetDays(-9), actor: "Marketing Lan", title: "Tối ưu bộ ảnh bìa Google Maps & trả lời 25 đánh giá bằng từ khóa SEO địa phương" }
        ],
        supportTickets: [],
        healthScoreMode: "auto",
        manualHealthScore: "green",
        lastAmContactAt: isoOffsetDays(-5),
        lastReportSentAt: isoOffsetDays(-5),
        upsellPotential: true,
        subscriptionHistory: [],
        tasks: [
          { id: "t_401", templateKey: "fast_verify_maps", role: "Setup", title: "Xác nhận thanh toán & chụp Baseline 4.2★", done: true, isWeekly: false, createdAt: isoOffsetDays(-20) },
          { id: "t_402", templateKey: "fast_run_campaign", role: "Marketing", title: "Hoàn thành 9/50 Reviews cuối cùng trong tuần này", done: false, isWeekly: true, createdAt: isoOffsetDays(-20) },
          { id: "t_403", templateKey: "fast_am_upsell", role: "AM", title: "Chị Hạnh rất khen lượng khách tăng — Gọi đề xuất nâng cấp lên gói Marketing 6 tháng", done: false, isWeekly: false, createdAt: isoOffsetDays(-5) }
        ],
        logs: [
          { id: "lg_401", at: isoOffsetDays(-2), author: "Marketing Lan", text: "📈 Đã đạt 41/50 Reviews (82% cam kết), điểm sao tăng mạnh từ 4.2★ lên 4.8★!" }
        ]
      },

      // 5. CỘT 3 ACTIVE — Đang mở Phiếu Support KHẨN CẤP 🔴 Lỗi Máy In POS + Kèm 2 Phiếu Lịch Sử Đã Khắc Phục!
      {
        id: "sample_salon_05",
        isSampleData: true,
        external_lead_id: "WON-2290",
        salonName: "Venetian Scottsdale Nail Spa",
        ownerName: "Anh Dũng (David Lê)",
        phone: "(480) 719-3360",
        mobilePhone: "(480) 719-3360",
        salonPhone: "(480) 719-3300",
        normalizedPhone: "4807193360",
        email: "david.venetianscottsdale@gmail.com",
        tableCount: 20,
        address: "15210 N Scottsdale Rd, Scottsdale",
        stateCode: "AZ",
        timezone: "America/Phoenix",
        timezoneShort: "MT (Giờ Miền Núi)",
        preferredLanguage: "Tiếng Việt",
        salesRep: "Sully",
        salesHandoverNotes: "Tiệm khu cao cấp Scottsdale, giá trung bình mỗi bill $95-$140. Anh Dũng rất kỹ tính về tốc độ quẹt thẻ và in bill cho thợ tính tiền tip cuối ngày.",
        packageId: "pkg_combo_pos_6m",
        packageName: "Combo Marketing + Hệ Thống Máy POS 6 Tháng",
        trackType: "full_track",
        billingCycle: "6 tháng",
        dealValue: 2690,
        lifetimeValue: 2690,
        paymentStatus: "Đã thanh toán",
        hasHardware: true,
        stage: "active",
        createdAt: isoOffsetDays(-65),
        stageEnteredAt: isoOffsetDays(-58),
        lastUpdatedAt: isoOffsetDays(-0.15),
        startDate: isoOffsetDays(-58),
        expiresAt: isoOffsetDays(122),
        isPausedPackage: false,
        pausedAt: null,
        pausedRemainingDays: null,
        dateAdjustmentLogs: [],
        onboardingDocs: { photosAndMenu: true, gbpAccess: true, legalOrForm: true },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Venetian+Scottsdale+Nail+Spa+AZ",
          driveFolderUrl: "https://drive.google.com/drive/folders/venetian-scottsdale",
          onboardingFormUrl: "https://forms.gle/venetian-az",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-2290.pdf",
          websiteUrl: "https://venetianscottsdalenails.com",
          trackingNumber: "1Z8849200391827361",
          shippingStatus: "Tiệm đã nhận"
        },
        metrics: {
          baselineRating: 4.4,
          baselineReviews: 140,
          baselineWebSeo: "Website tải chậm, chưa có tính năng SMS tự động sau thanh toán",
          currentRating: 4.7,
          currentReviews: 186,
          currentWebSeo: "POS tự động gửi SMS xin review sau khi khách quẹt thẻ tip"
        },
        deliverables: [
          { id: "d_05_1", key: "pos_menu_setup", label: "Vận hành Máy POS, Máy in & Chia lương thợ", completed: 1, target: 1, unit: "hệ thống" },
          { id: "d_05_2", key: "google_reviews", label: "Google Reviews 5★ tự động qua POS", completed: 46, target: 90, unit: "reviews" },
          { id: "d_05_3", key: "sms_campaigns", label: "Chiến dịch SMS Check-in & Sinh nhật", completed: 5, target: 12, unit: "chiến dịch" }
        ],
        marketingBrief: {
          keyPromotions: "$15 OFF cho khách mới đặt lịch Online • Tích điểm VIP 10 lần tặng 1",
          brandColors: "Trắng Kem, Đồng Bronze & Nâu Espresso",
          coreServices: "Russian Manicure, Luxury CBD Pedicure, Eyelash Extensions"
        },
        lastMarketingActivityAt: isoOffsetDays(-3),
        marketingLogs: [
          { id: "ml_501", at: isoOffsetDays(-3), actor: "Marketing Lan", title: "Gửi chiến dịch SMS ưu đãi cuối tuần cho 640 khách VIP trong hệ thống POS" }
        ],
        supportTickets: [
          {
            id: "sup_503",
            code: "SUP-108",
            category: "Máy POS / Máy in / Phần cứng",
            priority: "urgent",
            status: "open",
            description: "Máy in bill nhiệt Epson tại quầy lễ tân bị kẹt dao cắt tự động & nhấp nháy đèn đỏ đúng giờ đông khách chiều thứ Sáu, thợ đang không in được phiếu chia turn!",
            progressNote: "",
            resolution: "",
            assignee: "Support Minh",
            createdAt: isoOffsetDays(-0.15),
            updatedAt: isoOffsetDays(-0.15),
            resolvedAt: null
          },
          {
            id: "sup_502",
            code: "SUP-094",
            category: "Website / Đổi giá Menu",
            priority: "normal",
            status: "resolved",
            description: "Anh Dũng nhờ tăng giá gói Russian Manicure từ $65 lên $72 trên cả màn hình POS và trang Booking Website.",
            progressNote: "Đã cập nhật bảng giá trên POS Cloud.",
            resolution: "Đã đồng bộ giá mới $72 trên POS + Website Booking và gửi ảnh chụp màn hình xác nhận qua Zalo cho anh Dũng.",
            assignee: "Support Minh",
            createdAt: isoOffsetDays(-19),
            updatedAt: isoOffsetDays(-19),
            resolvedAt: isoOffsetDays(-18.8)
          },
          {
            id: "sup_501",
            code: "SUP-081",
            category: "Google Maps / Đánh giá xấu",
            priority: "normal",
            status: "resolved",
            description: "Có 1 tài khoản lạ chưa từng làm tại tiệm vào đánh giá 1 sao nhầm tên tiệm khác ở Phoenix.",
            progressNote: "Đã lập hồ sơ Flag vi phạm chính sách Google.",
            resolution: "Đã soạn phản hồi chuyên nghiệp bằng Tiếng Anh bảo vệ uy tín tiệm & báo cáo Google gỡ thành công review nhầm lẫn sau 4 ngày.",
            assignee: "AM Thảo",
            createdAt: isoOffsetDays(-38),
            updatedAt: isoOffsetDays(-34),
            resolvedAt: isoOffsetDays(-34)
          }
        ],
        healthScoreMode: "auto",
        manualHealthScore: "red",
        lastAmContactAt: isoOffsetDays(-6),
        lastReportSentAt: isoOffsetDays(-12),
        upsellPotential: false,
        subscriptionHistory: [],
        tasks: [
          { id: "t_501", templateKey: "pos_config_ship", role: "Setup", title: "Cài đặt hệ thống POS & chia lương thợ theo %", done: true, isWeekly: false, createdAt: isoOffsetDays(-60) },
          { id: "t_502", templateKey: "mkt_periodic_work", role: "Marketing", title: "Chạy SMS định kỳ & theo dõi đánh giá Google Maps", done: false, isWeekly: true, createdAt: isoOffsetDays(-30) }
        ],
        logs: [
          { id: "lg_501", at: isoOffsetDays(-0.15), author: "Support Minh", text: "🔴 KHẨN CẤP [SUP-108]: Khách báo máy in nhiệt POS quầy lễ tân báo đèn đỏ kẹt giấy — Cần gọi hỗ trợ ngay!" }
        ]
      },

      // 6. CỘT 3 ACTIVE — Còn 9 Ngày Hết Hạn 🔴 Chờ AM Gia Hạn + Quá 9 Ngày Chưa Cập Nhật Marketing + Có 1 Kỳ Cũ (LTV $2,380)
      {
        id: "sample_salon_06",
        isSampleData: true,
        external_lead_id: "WON-2104",
        salonName: "Tysons Corner Signature Nails",
        ownerName: "Chị Phương (Michelle Đặng)",
        phone: "(703) 448-9021",
        mobilePhone: "(703) 448-9021",
        salonPhone: "(703) 448-9000",
        normalizedPhone: "7034489021",
        email: "michelle.tysonsnails@gmail.com",
        tableCount: 16,
        address: "8150 Leesburg Pike, Vienna",
        stateCode: "VA",
        timezone: "America/New_York",
        timezoneShort: "ET (Giờ Bờ Đông)",
        preferredLanguage: "Tiếng Việt",
        salesRep: "Leon",
        salesHandoverNotes: "Chị Phương đã dùng hết kỳ 3 tháng đầu tiên và từng gia hạn thêm kỳ 2. Tiệm rất thích mẫu thiết kế Poster lễ Mỹ, AM nhớ chăm sóc sớm để nâng lên gói 6 tháng.",
        packageId: "pkg_mkt_3m",
        packageName: "Gói Marketing Tổng Thể 3 Tháng",
        trackType: "full_track",
        billingCycle: "3 tháng",
        dealValue: 1190,
        lifetimeValue: 2380,
        paymentStatus: "Đã thanh toán",
        hasHardware: false,
        stage: "active",
        createdAt: isoOffsetDays(-171),
        stageEnteredAt: isoOffsetDays(-81),
        lastUpdatedAt: isoOffsetDays(-9),
        startDate: isoOffsetDays(-81),
        expiresAt: isoOffsetDays(9),
        isPausedPackage: false,
        pausedAt: null,
        pausedRemainingDays: null,
        dateAdjustmentLogs: [],
        onboardingDocs: { photosAndMenu: true, gbpAccess: true, legalOrForm: true },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Tysons+Corner+Signature+Nails+Vienna+VA",
          driveFolderUrl: "https://drive.google.com/drive/folders/tysons-signature",
          onboardingFormUrl: "https://forms.gle/tysons-va",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-2104-R2.pdf",
          websiteUrl: "https://tysonssignaturenails.com",
          trackingNumber: "",
          shippingStatus: "Chờ gửi"
        },
        metrics: {
          baselineRating: 4.0,
          baselineReviews: 76,
          baselineWebSeo: "Điểm sao thấp 4.0★ làm giảm khách văn phòng khu Tysons Corner",
          currentRating: 4.7,
          currentReviews: 162,
          currentWebSeo: "Điểm sao giữ vững 4.7★, Top 3 tìm kiếm Nail Spa Tysons"
        },
        deliverables: [
          { id: "d_06_1", key: "google_reviews", label: "Google Reviews 5★ kỳ hiện tại", completed: 42, target: 45, unit: "reviews" },
          { id: "d_06_2", key: "sms_campaigns", label: "Chiến dịch SMS & Social ưu đãi", completed: 5, target: 6, unit: "chiến dịch" },
          { id: "d_06_3", key: "holiday_banners", label: "Thiết kế Banner / Menu lễ Mỹ", completed: 3, target: 3, unit: "bộ" }
        ],
        marketingBrief: {
          keyPromotions: "Ưu đãi 15% cho nhân viên văn phòng Tysons Galleria khung giờ 11AM - 3PM",
          brandColors: "Tím Lavender Pastel & Bạc",
          coreServices: "Dip Powder mỏng tự nhiên, Express Lunch Manicure, Herbal Pedicure"
        },
        lastMarketingActivityAt: isoOffsetDays(-9),
        marketingLogs: [
          { id: "ml_601", at: isoOffsetDays(-9), actor: "Marketing Lan", title: "Đăng bộ ảnh mẫu móng mùa lễ & hoàn tất 42/45 Reviews cam kết" }
        ],
        supportTickets: [],
        healthScoreMode: "auto",
        manualHealthScore: "red",
        lastAmContactAt: isoOffsetDays(-15),
        lastReportSentAt: isoOffsetDays(-16),
        upsellPotential: true,
        subscriptionHistory: [
          {
            id: "sub_hist_601",
            cycleIndex: 1,
            packageName: "Gói Marketing Tổng Thể 3 Tháng (Kỳ 1)",
            billingCycle: "3 tháng",
            dealValue: 1190,
            startDate: isoOffsetDays(-171),
            endDate: isoOffsetDays(-81),
            renewedAt: isoOffsetDays(-81),
            actor: "AM Thảo",
            note: "Hoàn thành vượt cam kết kỳ 1 (+44 reviews), khách hài lòng tái ký kỳ 2."
          }
        ],
        tasks: [
          { id: "t_601", templateKey: "mkt_periodic_work", role: "Marketing", title: "Cập nhật nốt 3 Reviews cuối & bài đăng tuần này (Quá 9 ngày chưa log mới!)", done: false, isWeekly: true, createdAt: isoOffsetDays(-20) },
          { id: "t_602", templateKey: "am_renewal_check", role: "AM", title: "Gửi báo cáo tổng kết kỳ 2 & chốt gia hạn nâng lên Gói 6 tháng (Còn 9 ngày hết hạn!)", done: false, isWeekly: false, createdAt: isoOffsetDays(-10) }
        ],
        logs: [
          { id: "lg_601", at: isoOffsetDays(-9), author: "Hệ thống", text: "🔴 Cảnh báo: Gói dịch vụ chỉ còn 9 ngày nữa hết hạn — Cần AM Thảo gửi báo cáo & chốt gia hạn ngay." }
        ]
      },

      // 7. CỘT 3 ACTIVE — Khách VIP Ổn Định 🟢 (LTV $7,400 qua 2 kỳ, Đến lịch gửi báo cáo AM > 14 ngày, có Log tặng +15 ngày)
      {
        id: "sample_salon_07",
        isSampleData: true,
        external_lead_id: "WON-1980",
        salonName: "Bellevue Emerald Nails & Spa",
        ownerName: "Chị Trang (Rachel Ngô)",
        phone: "(425) 610-7845",
        mobilePhone: "(425) 610-7845",
        salonPhone: "(425) 610-7800",
        normalizedPhone: "4256107845",
        email: "rachel.bellevueemerald@gmail.com",
        tableCount: 24,
        address: "10455 NE 8th St, Bellevue",
        stateCode: "WA",
        timezone: "America/Los_Angeles",
        timezoneShort: "PT (Giờ Bờ Tây)",
        preferredLanguage: "Tiếng Anh",
        salesRep: "Sully",
        salesHandoverNotes: "Khách VIP lớn tại Bellevue (gần trụ sở Microsoft). Rachel thích nhận báo cáo số liệu ngắn gọn bằng Tiếng Anh mỗi 2 tuần để chia sẻ cho cổ đông tiệm.",
        packageId: "pkg_vip_all_12m",
        packageName: "VIP All-in-One: Website + Marketing + POS 12 Tháng",
        trackType: "full_track",
        billingCycle: "12 tháng",
        dealValue: 5400,
        lifetimeValue: 7500,
        paymentStatus: "Đã thanh toán",
        hasHardware: true,
        stage: "active",
        createdAt: isoOffsetDays(-290),
        stageEnteredAt: isoOffsetDays(-110),
        lastUpdatedAt: isoOffsetDays(-2),
        startDate: isoOffsetDays(-110),
        expiresAt: isoOffsetDays(270),
        isPausedPackage: false,
        pausedAt: null,
        pausedRemainingDays: null,
        dateAdjustmentLogs: [
          {
            id: "dlog_701",
            at: isoOffsetDays(-100),
            oldStart: isoOffsetDays(-110),
            newStart: isoOffsetDays(-110),
            oldExpiry: isoOffsetDays(255),
            newExpiry: isoOffsetDays(270),
            actor: "AM Thảo",
            reason: "Tặng thêm +15 ngày ưu đãi tri ân khách hàng VIP nâng cấp từ gói 6 tháng lên gói All-in-One 12 tháng."
          }
        ],
        onboardingDocs: { photosAndMenu: true, gbpAccess: true, legalOrForm: true },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Bellevue+Emerald+Nails+Bellevue+WA",
          driveFolderUrl: "https://drive.google.com/drive/folders/bellevue-emerald-vip",
          onboardingFormUrl: "https://forms.gle/bellevue-vip",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-1980-VIP.pdf",
          websiteUrl: "https://bellevueemeraldnails.com",
          trackingNumber: "1Z7721990182736455",
          shippingStatus: "Tiệm đã nhận"
        },
        metrics: {
          baselineRating: 4.3,
          baselineReviews: 195,
          baselineWebSeo: "Top 6 khu vực Downtown Bellevue",
          currentRating: 4.9,
          currentReviews: 312,
          currentWebSeo: "Top 1 Google Maps Downtown Bellevue • 240+ lịch đặt online/tháng"
        },
        deliverables: [
          { id: "d_07_1", key: "web_pos_vip", label: "Website Booking + POS + 3 Màn hình Signage", completed: 1, target: 1, unit: "hệ thống" },
          { id: "d_07_2", key: "google_reviews", label: "Google Reviews 5★ tăng trưởng VIP", completed: 78, target: 200, unit: "reviews" },
          { id: "d_07_3", key: "sms_campaigns", label: "Chiến dịch SMS VIP & Chăm sóc khách cũ", completed: 9, target: 26, unit: "chiến dịch" }
        ],
        marketingBrief: {
          keyPromotions: "Corporate Tech Badge 10% OFF • Complimentary Matcha/Prosecco",
          brandColors: "Xanh Ngọc Lục Bảo (Emerald) & Trắng Ngà",
          coreServices: "Japanese Builder Gel, Non-Toxic Organic Manicure, Spa Pedicure"
        },
        lastMarketingActivityAt: isoOffsetDays(-2),
        marketingLogs: [
          { id: "ml_701", at: isoOffsetDays(-2), actor: "Marketing Lan", title: "Cập nhật Video Lookbook mẫu móng mới lên 3 màn hình TV Digital Signage tại tiệm" }
        ],
        supportTickets: [],
        healthScoreMode: "auto",
        manualHealthScore: "green",
        lastAmContactAt: isoOffsetDays(-16),
        lastReportSentAt: isoOffsetDays(-17),
        upsellPotential: false,
        subscriptionHistory: [
          {
            id: "sub_hist_701",
            cycleIndex: 1,
            packageName: "Gói Marketing & Digital Signage 6 Tháng",
            billingCycle: "6 tháng",
            dealValue: 2100,
            startDate: isoOffsetDays(-290),
            endDate: isoOffsetDays(-110),
            renewedAt: isoOffsetDays(-110),
            actor: "AM Thảo",
            note: "Khách cực kỳ ưng ý, nâng cấp thẳng lên gói VIP All-in-One 12 tháng kèm hệ thống POS."
          }
        ],
        tasks: [
          { id: "t_701", templateKey: "mkt_periodic_work", role: "Marketing", title: "Chạy chiến dịch SMS tháng này & duy trì điểm Maps 4.9★", done: false, isWeekly: true, createdAt: isoOffsetDays(-30) },
          { id: "t_702", templateKey: "am_periodic_report", role: "AM", title: "Đến lịch gửi báo cáo kết quả định kỳ 2 tuần bằng Tiếng Anh cho Ms. Rachel", done: false, isWeekly: false, createdAt: isoOffsetDays(-17) }
        ],
        logs: [
          { id: "lg_701", at: isoOffsetDays(-2), author: "Marketing Lan", text: "✨ Đã đồng bộ video menu mới lên 3 màn hình TV tại tiệm Bellevue." }
        ]
      },

      // 8. CỘT 3 ACTIVE — Còn 24 Ngày Hết Hạn (Nhãn Vàng 🟡 < 30 ngày) + Đang Mở 1 Phiếu Support Thông Thường 🔵 Đổi Giá Menu
      {
        id: "sample_salon_08",
        isSampleData: true,
        external_lead_id: "WON-2175",
        salonName: "Cherry Hill Luxury Nails",
        ownerName: "Anh Khải & Chị Vân",
        phone: "(856) 492-5518",
        mobilePhone: "(856) 492-5518",
        salonPhone: "(856) 492-5500",
        normalizedPhone: "8564925518",
        email: "cherryhillluxurynails@gmail.com",
        tableCount: 15,
        address: "1990 Route 70 East, Cherry Hill",
        stateCode: "NJ",
        timezone: "America/New_York",
        timezoneShort: "ET (Giờ Bờ Đông)",
        preferredLanguage: "Tiếng Việt",
        salesRep: "Leon",
        salesHandoverNotes: "Vợ chồng anh Khải rất dễ thương, hay gửi hình mẫu móng mới qua Zalo vào tối Chủ Nhật để nhờ team đăng bài và cập nhật bảng giá theo mùa.",
        packageId: "pkg_mkt_6m",
        packageName: "Gói Marketing & Digital Signage 6 Tháng",
        trackType: "full_track",
        billingCycle: "6 tháng",
        dealValue: 2100,
        lifetimeValue: 2100,
        paymentStatus: "Đã thanh toán",
        hasHardware: false,
        stage: "active",
        createdAt: isoOffsetDays(-158),
        stageEnteredAt: isoOffsetDays(-156),
        lastUpdatedAt: isoOffsetDays(-1),
        startDate: isoOffsetDays(-156),
        expiresAt: isoOffsetDays(24),
        isPausedPackage: false,
        pausedAt: null,
        pausedRemainingDays: null,
        dateAdjustmentLogs: [],
        onboardingDocs: { photosAndMenu: true, gbpAccess: true, legalOrForm: true },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Cherry+Hill+Luxury+Nails+NJ",
          driveFolderUrl: "https://drive.google.com/drive/folders/cherry-hill-nj",
          onboardingFormUrl: "https://forms.gle/cherry-hill-nj",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-2175.pdf",
          websiteUrl: "https://cherryhillluxurynails.com",
          trackingNumber: "",
          shippingStatus: "Chờ gửi"
        },
        metrics: {
          baselineRating: 4.2,
          baselineReviews: 91,
          baselineWebSeo: "Chưa có menu giá online trên Google Maps",
          currentRating: 4.8,
          currentReviews: 174,
          currentWebSeo: "Menu dịch vụ hiển thị đầy đủ trên Google Maps & Website"
        },
        deliverables: [
          { id: "d_08_1", key: "google_reviews", label: "Google Reviews 5★ tăng trưởng", completed: 83, target: 90, unit: "reviews" },
          { id: "d_08_2", key: "sms_campaigns", label: "Chiến dịch SMS Khuyến mãi", completed: 11, target: 12, unit: "chiến dịch" },
          { id: "d_08_3", key: "tv_signage", label: "Video Màn hình TV Digital Signage", completed: 5, target: 6, unit: "video" }
        ],
        marketingBrief: {
          keyPromotions: "Combo Jelly Spa Pedicure + Gel Manicure giá ưu đãi $85",
          brandColors: "Hồng Rose Gold & Trắng Kem",
          coreServices: "Jelly Spa Pedicure, Chrome Gel Nails, Kid Manicure"
        },
        lastMarketingActivityAt: isoOffsetDays(-4),
        marketingLogs: [
          { id: "ml_801", at: isoOffsetDays(-4), actor: "Marketing Lan", title: "Thiết kế xong poster ưu đãi Jelly Spa Pedicure & lên lịch đăng tuần tới" }
        ],
        supportTickets: [
          {
            id: "sup_801",
            code: "SUP-112",
            category: "Website / Đổi giá Menu",
            priority: "normal",
            status: "in_progress",
            description: "Chị Vân nhờ cập nhật lại giá 4 gói Pedicure mới (+thêm $5 mỗi gói do nâng cấp nguyên liệu Collagen) trên Website & slide màn hình TV.",
            progressNote: "Đã sửa xong trên Website, đang render lại file Video 4K cho màn hình TV tại tiệm.",
            resolution: "",
            assignee: "Marketing Lan",
            createdAt: isoOffsetDays(-1.2),
            updatedAt: isoOffsetDays(-0.8),
            resolvedAt: null
          }
        ],
        healthScoreMode: "auto",
        manualHealthScore: "yellow",
        lastAmContactAt: isoOffsetDays(-8),
        lastReportSentAt: isoOffsetDays(-10),
        upsellPotential: true,
        subscriptionHistory: [],
        tasks: [
          { id: "t_801", templateKey: "mkt_periodic_work", role: "Marketing", title: "Gửi link tải Video TV Menu giá mới cho anh Khải", done: false, isWeekly: true, createdAt: isoOffsetDays(-2) },
          { id: "t_802", templateKey: "am_renewal_check", role: "AM", title: "Tư vấn tái ký 6 tháng tiếp theo hoặc nâng gói kèm máy POS (còn 24 ngày hết hạn)", done: false, isWeekly: false, createdAt: isoOffsetDays(-3) }
        ],
        logs: [
          { id: "lg_801", at: isoOffsetDays(-0.8), author: "Marketing Lan", text: "🔵 [SUP-112] Đã đổi xong bảng giá Pedicure trên Website, đang xuất video TV Signage mới." }
        ]
      }
    ];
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
