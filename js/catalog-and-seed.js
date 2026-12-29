// ==========================================================================
// Simple CRM — Post-Sales & Fulfillment Catalog, Auto-Routing & 9 US Salon Seeds
// Phân luồng tự động Fast-Track vs. Full-Track, Auto-Task Templates [Setup]/[Marketing]/[AM]
// ==========================================================================

(function () {
  "use strict";

  const DAY_MS = 24 * 60 * 60 * 1000;
  const HOUR_MS = 60 * 60 * 1000;

  // Danh mục gói dịch vụ chuẩn Simple Marketing US
  const SERVICE_PACKAGES = [
    {
      id: "pkg_rev_30",
      name: "Google Maps Review Lẻ - 30 Reviews",
      shortName: "30 Google Reviews",
      defaultPrice: 99,
      billingCycle: "Gói lẻ",
      durationDays: 30,
      trackType: "fast_track",
      hasHardware: false,
      description: "Tăng 30 đánh giá 5 sao tự nhiên kèm từ khóa Nail địa phương"
    },
    {
      id: "pkg_rev_50",
      name: "Google Maps Review Lẻ - 50 Reviews",
      shortName: "50 Google Reviews",
      defaultPrice: 149,
      billingCycle: "Gói lẻ",
      durationDays: 45,
      trackType: "fast_track",
      hasHardware: false,
      description: "Tăng 50 đánh giá 5 sao tự nhiên, kéo điểm trung bình Google Maps"
    },
    {
      id: "pkg_rev_100",
      name: "Google Maps Review Lẻ - 100 Reviews",
      shortName: "100 Google Reviews",
      defaultPrice: 279,
      billingCycle: "Gói lẻ",
      durationDays: 60,
      trackType: "fast_track",
      hasHardware: false,
      description: "Gói đẩy mạnh 100 đánh giá Google Maps + tối ưu từ khóa tìm kiếm"
    },
    {
      id: "pkg_design_single",
      name: "Thiết Kế Poster / Menu / Gift Card Lẻ",
      shortName: "Thiết kế Ấn phẩm lẻ",
      defaultPrice: 129,
      billingCycle: "Gói lẻ",
      durationDays: 30,
      trackType: "fast_track",
      hasHardware: false,
      description: "Thiết kế Menu bảng giá mới, Poster mùa lễ hoặc Gift Card tiệm Nail"
    },
    {
      id: "pkg_mkt_3m",
      name: "Marketing Tổng Thể - Gói 3 Tháng",
      shortName: "Marketing 3 Tháng",
      defaultPrice: 397,
      billingCycle: "3 tháng",
      durationDays: 90,
      trackType: "full_track",
      hasHardware: false,
      description: "Quản trị Facebook/IG/Google Business Profile, đăng bài tuần & tăng Review"
    },
    {
      id: "pkg_web_seo",
      name: "Thiết Kế Website Chuẩn Mỹ & Local SEO",
      shortName: "Website & Local SEO",
      defaultPrice: 499,
      billingCycle: "3 tháng",
      durationDays: 90,
      trackType: "full_track",
      hasHardware: false,
      description: "Thiết kế Website đặt lịch Online chuẩn thẩm mỹ Mỹ + tối ưu Top Maps"
    },
    {
      id: "pkg_combo_web_6m",
      name: "Combo Marketing + Website SEO - 6 Tháng",
      shortName: "Combo Web & MKT 6T",
      defaultPrice: 649,
      billingCycle: "6 tháng",
      durationDays: 180,
      trackType: "full_track",
      hasHardware: false,
      description: "Trọn gói làm Website đặt lịch + Chăm sóc Marketing đa kênh 6 tháng"
    },
    {
      id: "pkg_combo_pos_6m",
      name: "Combo Marketing + Máy Ello POS - 6 Tháng",
      shortName: "Combo 6T + Máy POS",
      defaultPrice: 749,
      billingCycle: "6 tháng",
      durationDays: 180,
      trackType: "full_track",
      hasHardware: true,
      description: "Marketing tổng thể 6 tháng + Tặng/Cài đặt hệ thống máy POS & cổng Merchant"
    },
    {
      id: "pkg_combo_pos_12m",
      name: "Combo Toàn Diện + Máy POS & Website - 12 Tháng",
      shortName: "VIP 12T + POS & Web",
      defaultPrice: 1399,
      billingCycle: "12 tháng",
      durationDays: 365,
      trackType: "full_track",
      hasHardware: true,
      description: "Gói VIP 1 năm: Website đặt lịch + Marketing toàn diện + Hệ thống máy Ello POS"
    }
  ];

  const BILLING_CYCLES = [
    { value: "Gói lẻ", label: "Gói lẻ (Ngắn hạn)", days: 45 },
    { value: "3 tháng", label: "3 tháng (90 ngày)", days: 90 },
    { value: "6 tháng", label: "6 tháng (180 ngày)", days: 180 },
    { value: "12 tháng", label: "12 tháng (365 ngày)", days: 365 }
  ];

  const AREA_CODE_STATE_MAP = {
    "713": "TX", "281": "TX", "832": "TX", "214": "TX", "972": "TX", "469": "TX", "512": "TX", "210": "TX",
    "714": "CA", "657": "CA", "408": "CA", "669": "CA", "626": "CA", "858": "CA", "619": "CA", "916": "CA", "310": "CA",
    "407": "FL", "321": "FL", "813": "FL", "305": "FL", "954": "FL", "904": "FL",
    "404": "GA", "678": "GA", "770": "GA",
    "480": "AZ", "602": "AZ", "623": "AZ",
    "704": "NC", "919": "NC", "336": "NC",
    "206": "WA", "425": "WA", "253": "WA",
    "703": "VA", "571": "VA", "804": "VA",
    "702": "NV", "312": "IL", "617": "MA", "215": "PA", "303": "CO", "503": "OR"
  };

  function normalizeUSPhone(raw) {
    const digits = String(raw || "").replace(/\D/g, "");
    if (digits.length === 11 && digits.startsWith("1")) {
      return digits.slice(1);
    }
    if (digits.length > 10) {
      return digits.slice(-10);
    }
    return digits;
  }

  function formatUSPhone(raw) {
    const d = normalizeUSPhone(raw);
    if (d.length === 10) {
      return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
    }
    return String(raw || "").trim() || "Chưa có SĐT";
  }

  function inferStateFromPhone(raw) {
    const d = normalizeUSPhone(raw);
    if (d.length >= 3 && AREA_CODE_STATE_MAP[d.slice(0, 3)]) {
      return AREA_CODE_STATE_MAP[d.slice(0, 3)];
    }
    return "";
  }

  // Tự động nhận diện gói & phân luồng Fast-Track vs Full-Track (kể cả khi đổ sang từ Cold Call CRM)
  function matchPackageAndTrack(packageNameOrId, billingCycleInput) {
    const rawText = String(packageNameOrId || "").trim();
    const lower = rawText.toLowerCase();

    // 1. Khớp theo ID trực tiếp
    let matched = SERVICE_PACKAGES.find((p) => p.id === rawText || p.name.toLowerCase() === lower);

    // 2. Khớp thông minh từ chuỗi gói bên Simple CRM Cold Call
    if (!matched) {
      if (lower.includes("12 month") || lower.includes("12 tháng")) {
        matched = SERVICE_PACKAGES.find((p) => p.id === "pkg_combo_pos_12m");
      } else if ((lower.includes("6 month") || lower.includes("6 tháng")) && (lower.includes("pos") || lower.includes("ello") || lower.includes("solution"))) {
        matched = SERVICE_PACKAGES.find((p) => p.id === "pkg_combo_pos_6m");
      } else if (lower.includes("6 month") || lower.includes("6 tháng")) {
        matched = SERVICE_PACKAGES.find((p) => p.id === "pkg_combo_web_6m");
      } else if (lower.includes("3 month") || lower.includes("3 tháng")) {
        matched = SERVICE_PACKAGES.find((p) => p.id === "pkg_mkt_3m");
      } else if (lower.includes("website") || lower.includes("seo")) {
        matched = SERVICE_PACKAGES.find((p) => p.id === "pkg_web_seo");
      } else if (lower.includes("100") && lower.includes("review")) {
        matched = SERVICE_PACKAGES.find((p) => p.id === "pkg_rev_100");
      } else if (lower.includes("30") && lower.includes("review")) {
        matched = SERVICE_PACKAGES.find((p) => p.id === "pkg_rev_30");
      } else if (lower.includes("review")) {
        matched = SERVICE_PACKAGES.find((p) => p.id === "pkg_rev_50");
      } else if (lower.includes("poster") || lower.includes("gift") || lower.includes("menu") || lower.includes("thiết kế")) {
        matched = SERVICE_PACKAGES.find((p) => p.id === "pkg_design_single");
      }
    }

    const cycle = billingCycleInput || (matched ? matched.billingCycle : "Gói lẻ");
    const hasPosKeyword = lower.includes("pos") || lower.includes("ello") || lower.includes("máy");
    const hasFullKeyword =
      lower.includes("website") ||
      lower.includes("seo") ||
      lower.includes("combo") ||
      lower.includes("marketing") ||
      hasPosKeyword ||
      cycle === "3 tháng" ||
      cycle === "6 tháng" ||
      cycle === "12 tháng";

    const trackType = matched
      ? (cycle !== "Gói lẻ" ? "full_track" : matched.trackType)
      : (hasFullKeyword ? "full_track" : "fast_track");

    const hasHardware = matched ? (matched.hasHardware || hasPosKeyword) : hasPosKeyword;
    const cycleObj = BILLING_CYCLES.find((c) => c.value === cycle);
    const durationDays = matched && matched.billingCycle === cycle
      ? matched.durationDays
      : (cycleObj ? cycleObj.days : 45);

    return {
      packageId: matched ? matched.id : "pkg_custom",
      packageName: rawText || (matched ? matched.name : "Gói Dịch Vụ Tiệm Nail"),
      defaultPrice: matched ? matched.defaultPrice : 299,
      billingCycle: cycle,
      durationDays,
      trackType,
      hasHardware
    };
  }

  // Tự động sinh Checklist công việc chuẩn theo Gói dịch vụ ([Setup], [Marketing], [AM])
  function buildTasksForPackage(packageId, trackType, hasHardware) {
    const uid = () => "tsk_" + Math.random().toString(36).slice(2, 9);
    const templates = [];

    if (trackType === "fast_track") {
      if (packageId === "pkg_design_single") {
        templates.push(
          { key: "ft_pay_brief", role: "Setup", title: "Xác nhận thanh toán & gom nội dung ưu đãi / logo tiệm Nail", isWeekly: false },
          { key: "ft_design_draft", role: "Marketing", title: "Thiết kế bản nháp Poster / Menu / Gift Card chuẩn phong cách Mỹ", isWeekly: false },
          { key: "ft_am_approve", role: "AM", title: "Gửi chủ tiệm duyệt mẫu qua SMS/Zalo & chỉnh sửa chi tiết", isWeekly: false },
          { key: "ft_am_deliver", role: "AM", title: "Bàn giao file in chuẩn PDF chất lượng cao & gợi ý gói Marketing tháng", isWeekly: false }
        );
      } else {
        // Gói Google Maps Reviews lẻ (30/50/100)
        templates.push(
          { key: "ft_verify_maps", role: "Setup", title: "Xác nhận thanh toán & kiểm tra Link Google Maps tiệm hoạt động tốt", isWeekly: false },
          { key: "ft_snap_base", role: "Setup", title: "Chụp lại chỉ số điểm sao & số lượng Review gốc trước khi kích hoạt", isWeekly: false },
          { key: "ft_drip_reviews", role: "Marketing", title: "Lên lịch rải Review 5 sao tự nhiên kèm từ khóa Nail/Pedicure khu vực", isWeekly: true },
          { key: "ft_weekly_audit", role: "Marketing", title: "Kiểm tra tiến độ hiển thị Review tuần này & bù ngay nếu thiếu", isWeekly: true },
          { key: "ft_am_upsell", role: "AM", title: "Gửi ảnh kết quả tăng sao cho chủ tiệm & tư vấn nâng lên gói 3-6 tháng", isWeekly: false }
        );
      }
    } else {
      // Full-Track (3M / 6M / 12M / Website / POS)
      templates.push(
        { key: "full_collect_docs", role: "Setup", title: "Thu thập ảnh không gian tiệm, bảng giá Menu & quyền quản trị Google Business Profile", isWeekly: false },
        { key: "full_baseline_seo", role: "Setup", title: "Ghi nhận chỉ số gốc (Baseline) & chuẩn hóa thông tin SEO Local trên Google Maps", isWeekly: false }
      );

      if (hasHardware) {
        templates.push(
          { key: "pos_merchant", role: "Setup", title: "Hồ sơ pháp lý (EIN/Voided Check) & đăng ký cổng thanh toán Merchant Account", isWeekly: false },
          { key: "pos_menu_ship", role: "Setup", title: "Cài sẵn Menu dịch vụ Nail vào máy Ello POS, đóng gói & cập nhật Mã vận đơn", isWeekly: false },
          { key: "pos_onboard_call", role: "Setup", title: "Video call hướng dẫn chủ tiệm & lễ tân thao tác thanh toán máy POS khi nhận hàng", isWeekly: false }
        );
      }

      if (packageId === "pkg_web_seo" || packageId === "pkg_combo_web_6m" || packageId === "pkg_combo_pos_12m") {
        templates.push(
          { key: "web_design_live", role: "Setup", title: "Thiết kế giao diện Website đặt lịch Nail Online & kết nối tên miền chuẩn SSL", isWeekly: false }
        );
      }

      templates.push(
        { key: "mkt_brand_plan", role: "Marketing", title: "Thiết kế bộ nhận diện bài đăng & lịch nội dung ưu đãi theo mùa lễ Mỹ", isWeekly: false },
        { key: "mkt_weekly_posts", role: "Marketing", title: "Đăng bài định kỳ hàng tuần (FB/IG/Google Business) & chăm sóc tăng Review 5 sao", isWeekly: true },
        { key: "am_biweekly_report", role: "AM", title: "Gửi báo cáo hiệu quả định kỳ (mỗi 2-4 tuần: Sao Maps, Review mới, Lượt gọi)", isWeekly: false },
        { key: "am_renewal_care", role: "AM", title: "Thăm hỏi chủ tiệm & tư vấn gia hạn / Upsell gói dài hạn trước hạn 14 ngày", isWeekly: false }
      );
    }

    return templates.map((t) => ({
      id: uid(),
      templateKey: t.key,
      role: t.role,
      title: t.title,
      done: false,
      isWeekly: Boolean(t.isWeekly),
      createdAt: new Date().toISOString()
    }));
  }

  // Đã tắt hoàn toàn tự động khởi tạo Data Mẫu Demo — chỉ hiển thị khách hàng thực tế từ CRM Sale
  function buildInitialSeedClients() {
    return [];
    const now = Date.now();
    const isoOffset = (daysDelta, hoursDelta = 0) =>
      new Date(now + daysDelta * DAY_MS + hoursDelta * HOUR_MS).toISOString();

    return [
      // ===================== CỘT 1: CHỜ KÍCH HOẠT (3 TIỆM) =====================
      {
        id: "client_seed_01",
        external_lead_id: "CC-WON-1041",
        salonName: "Bellagio Nails & Spa",
        ownerName: "Chị Thảo Nguyễn",
        phone: "(713) 555-0148",
        normalizedPhone: "7135550148",
        tableCount: 14,
        address: "11240 Westheimer Rd, Houston, TX",
        stateCode: "TX",
        preferredLanguage: "Tiếng Việt",
        salesRep: "Leon",
        salesHandoverNotes: "Chị Thảo rất dứt khoát, vừa chuyển Zelle đủ $149 ngay sau cuộc gọi. Tiệm đông khách khu Houston nhưng gần đây bị đối thủ chơi xấu 2 review 1 sao nên chị cần kéo điểm sao lên gấp trong tuần này. Làm tốt chị hứa chốt luôn gói Marketing 6 tháng!",
        packageId: "pkg_rev_50",
        packageName: "Google Maps Review Lẻ - 50 Reviews",
        dealValue: 149,
        billingCycle: "Gói lẻ",
        paymentStatus: "Đã thanh toán",
        trackType: "fast_track",
        hasHardware: false,
        stage: "onboarding",
        onboardingDocs: {
          photosAndMenu: true,
          gbpAccess: true,
          legalOrForm: true
        },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Bellagio+Nails+Spa+Houston+TX",
          driveFolderUrl: "https://drive.google.com/drive/folders/bellagio-nails-tx",
          onboardingFormUrl: "https://forms.gle/bellagio-onboarding",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-2026-1041.pdf",
          websiteUrl: "",
          trackingNumber: "",
          shippingStatus: "Đang chuẩn bị"
        },
        metrics: {
          baselineRating: 4.1,
          baselineReviews: 47,
          baselineWebSeo: "Chưa có Website • Đang đứng Top 9 khu Westheimer",
          currentRating: 4.1,
          currentReviews: 47,
          currentWebSeo: "Đã sẵn sàng chạy chiến dịch 50 Reviews"
        },
        upsellPotential: true,
        createdAt: isoOffset(-1, -2),
        stageEnteredAt: isoOffset(-1, -2),
        lastUpdatedAt: isoOffset(0, -3),
        activatedAt: null,
        expiresAt: null,
        lastReportSentAt: null,
        tasks: [
          { id: "t_101", templateKey: "ft_verify_maps", role: "Setup", title: "Xác nhận thanh toán & kiểm tra Link Google Maps tiệm hoạt động tốt", done: true, isWeekly: false },
          { id: "t_102", templateKey: "ft_snap_base", role: "Setup", title: "Chụp lại chỉ số điểm sao & số lượng Review gốc trước khi kích hoạt", done: true, isWeekly: false },
          { id: "t_103", templateKey: "ft_drip_reviews", role: "Marketing", title: "Lên lịch rải Review 5 sao tự nhiên kèm từ khóa Nail/Pedicure khu vực", done: false, isWeekly: true },
          { id: "t_104", templateKey: "ft_weekly_audit", role: "Marketing", title: "Kiểm tra tiến độ hiển thị Review tuần này & bù ngay nếu thiếu", done: false, isWeekly: true },
          { id: "t_105", templateKey: "ft_am_upsell", role: "AM", title: "Gửi ảnh kết quả tăng sao cho chủ tiệm & tư vấn nâng lên gói 3-6 tháng", done: false, isWeekly: false }
        ],
        logs: [
          { id: "lg_101", at: isoOffset(0, -3), author: "Setup", text: "✅ Đã xác nhận tiền Zelle $149 về tài khoản & kiểm tra Link Google Maps hợp lệ. Sẵn sàng Kích hoạt nhanh!" },
          { id: "lg_100", at: isoOffset(-1, -2), author: "Sale Leon", text: "🎉 Bàn giao deal Closed Won từ Simple CRM Cold Call (Mã: CC-WON-1041)." }
        ]
      },

      {
        id: "client_seed_02",
        external_lead_id: "CC-WON-1035",
        salonName: "Venetian Nail Lounge",
        ownerName: "Anh Hùng Trần",
        phone: "(714) 555-0192",
        normalizedPhone: "7145550192",
        tableCount: 18,
        address: "9450 Bolsa Ave, Westminster, CA",
        stateCode: "CA",
        preferredLanguage: "Tiếng Việt",
        salesRep: "Sully",
        salesHandoverNotes: "Anh Hùng chủ tiệm lớn 18 bàn ở Bolsa Cali, rất kỹ tính nhưng chịu chi. Cam kết với anh gửi máy Ello POS cài sẵn bảng giá menu tiếng Anh + làm bộ nhận diện sang trọng. Lưu ý gọi/nhắn anh sau 11h trưa giờ Cali.",
        packageId: "pkg_combo_pos_6m",
        packageName: "Combo Marketing + Máy Ello POS - 6 Tháng",
        dealValue: 749,
        billingCycle: "6 tháng",
        paymentStatus: "Đã thanh toán",
        trackType: "full_track",
        hasHardware: true,
        stage: "onboarding",
        onboardingDocs: {
          photosAndMenu: true,
          gbpAccess: false,
          legalOrForm: false
        },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Venetian+Nail+Lounge+Westminster+CA",
          driveFolderUrl: "https://drive.google.com/drive/folders/venetian-bolsa-ca",
          onboardingFormUrl: "https://forms.gle/venetian-pos-form",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-2026-1035.pdf",
          websiteUrl: "",
          trackingNumber: "",
          shippingStatus: "Đang chuẩn bị"
        },
        metrics: {
          baselineRating: 4.3,
          baselineReviews: 92,
          baselineWebSeo: "Chưa nhận quyền quản trị GBP",
          currentRating: 4.3,
          currentReviews: 92,
          currentWebSeo: "Đang chờ chủ tiệm gửi Voided Check & duyệt quyền GBP"
        },
        upsellPotential: false,
        // CỐ TÌNH NGÂM 5 NGÀY CHƯA CẬP NHẬT ĐỂ BẬT VIỀN CAM ĐÈN GIAO THÔNG
        createdAt: isoOffset(-5, -4),
        stageEnteredAt: isoOffset(-5, -4),
        lastUpdatedAt: isoOffset(-5, -1),
        activatedAt: null,
        expiresAt: null,
        lastReportSentAt: null,
        tasks: [
          { id: "t_201", templateKey: "full_collect_docs", role: "Setup", title: "Thu thập ảnh không gian tiệm, bảng giá Menu & quyền quản trị Google Business Profile", done: false, isWeekly: false },
          { id: "t_202", templateKey: "pos_merchant", role: "Setup", title: "Hồ sơ pháp lý (EIN/Voided Check) & đăng ký cổng thanh toán Merchant Account", done: false, isWeekly: false },
          { id: "t_203", templateKey: "full_baseline_seo", role: "Setup", title: "Ghi nhận chỉ số gốc (Baseline) & chuẩn hóa thông tin SEO Local trên Google Maps", done: false, isWeekly: false },
          { id: "t_204", templateKey: "pos_menu_ship", role: "Setup", title: "Cài sẵn Menu dịch vụ Nail vào máy Ello POS, đóng gói & cập nhật Mã vận đơn", done: false, isWeekly: false },
          { id: "t_205", templateKey: "mkt_weekly_posts", role: "Marketing", title: "Đăng bài định kỳ hàng tuần (FB/IG/Google Business) & chăm sóc tăng Review 5 sao", done: false, isWeekly: true },
          { id: "t_206", templateKey: "am_biweekly_report", role: "AM", title: "Gửi báo cáo hiệu quả định kỳ (mỗi 2-4 tuần: Sao Maps, Review mới, Lượt gọi)", done: false, isWeekly: false }
        ],
        logs: [
          { id: "lg_202", at: isoOffset(-5, -1), author: "Setup", text: "📩 Đã gửi link Form Onboarding & hướng dẫn cấp quyền Google Maps qua SMS nhưng anh Hùng báo cuối tuần tiệm đông chưa kịp mở mail." },
          { id: "lg_201", at: isoOffset(-5, -4), author: "Sale Sully", text: "🎉 Chốt thành công gói Combo 6 Tháng + Ello POS ($749 - Đã thanh toán thẻ)." }
        ]
      },

      {
        id: "client_seed_03",
        external_lead_id: "CC-WON-1049",
        salonName: "Posh Polish Nail Bar",
        ownerName: "Ms. Tiffany Lê",
        phone: "(407) 555-0165",
        normalizedPhone: "4075550165",
        tableCount: 10,
        address: "4210 Conroy Rd, Orlando, FL",
        stateCode: "FL",
        preferredLanguage: "Song ngữ Việt-Anh",
        salesRep: "Leon",
        salesHandoverNotes: "Tiffany trẻ, thích phong cách hiện đại pastel kiểu Mỹ (nhắn SMS tiếng Anh hoặc song ngữ đều được). Đã gửi Invoice $397, Tiffany hẹn tối nay đóng tiệm xong sẽ thanh toán và gửi folder ảnh tiệm mới remodel.",
        packageId: "pkg_mkt_3m",
        packageName: "Marketing Tổng Thể - Gói 3 Tháng",
        dealValue: 397,
        billingCycle: "3 tháng",
        paymentStatus: "Chờ thanh toán",
        trackType: "full_track",
        hasHardware: false,
        stage: "onboarding",
        onboardingDocs: {
          photosAndMenu: false,
          gbpAccess: false,
          legalOrForm: false
        },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Posh+Polish+Nail+Bar+Orlando+FL",
          driveFolderUrl: "",
          onboardingFormUrl: "https://forms.gle/posh-polish-fl",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-2026-1049.pdf",
          websiteUrl: "",
          trackingNumber: "",
          shippingStatus: "Đang chuẩn bị"
        },
        metrics: {
          baselineRating: 4.5,
          baselineReviews: 61,
          baselineWebSeo: "Instagram đẹp nhưng GBP bỏ trống 6 tháng",
          currentRating: 4.5,
          currentReviews: 61,
          currentWebSeo: "Chờ thanh toán Invoice để bắt đầu thu hồ sơ"
        },
        upsellPotential: true,
        createdAt: isoOffset(0, -5),
        stageEnteredAt: isoOffset(0, -5),
        lastUpdatedAt: isoOffset(0, -4),
        activatedAt: null,
        expiresAt: null,
        lastReportSentAt: null,
        tasks: [
          { id: "t_301", templateKey: "full_collect_docs", role: "Setup", title: "Thu thập ảnh không gian tiệm, bảng giá Menu & quyền quản trị Google Business Profile", done: false, isWeekly: false },
          { id: "t_302", templateKey: "full_baseline_seo", role: "Setup", title: "Ghi nhận chỉ số gốc (Baseline) & chuẩn hóa thông tin SEO Local trên Google Maps", done: false, isWeekly: false },
          { id: "t_303", templateKey: "mkt_brand_plan", role: "Marketing", title: "Thiết kế bộ nhận diện bài đăng & lịch nội dung ưu đãi theo mùa lễ Mỹ", done: false, isWeekly: false },
          { id: "t_304", templateKey: "mkt_weekly_posts", role: "Marketing", title: "Đăng bài định kỳ hàng tuần (FB/IG/Google Business) & chăm sóc tăng Review 5 sao", done: false, isWeekly: true },
          { id: "t_305", templateKey: "am_biweekly_report", role: "AM", title: "Gửi báo cáo hiệu quả định kỳ (mỗi 2-4 tuần: Sao Maps, Review mới, Lượt gọi)", done: false, isWeekly: false }
        ],
        logs: [
          { id: "lg_301", at: isoOffset(0, -5), author: "Sale Leon", text: "📥 Tiếp nhận deal mới chốt từ Cold Call. Đã gửi link thanh toán Invoice $397 qua SMS cho Ms. Tiffany." }
        ]
      },

      // ===================== CỘT 2: ĐANG CÀI ĐẶT (2 TIỆM) =====================
      {
        id: "client_seed_04",
        external_lead_id: "CC-WON-1028",
        salonName: "Lush Nails & Lash Studio",
        ownerName: "Chị Hương Phạm",
        phone: "(404) 555-0183",
        normalizedPhone: "4045550183",
        tableCount: 16,
        address: "3393 Peachtree Rd NE, Atlanta, GA",
        stateCode: "GA",
        preferredLanguage: "Tiếng Việt",
        salesRep: "Leon",
        salesHandoverNotes: "Khách VIP gói 1 năm $1,399 khu Buckhead Atlanta! Chị Hương muốn tích hợp cả menu Nail + Eyelash vào máy POS và làm Website có nút Book Appointment nổi bật màu vàng hồng. Cam kết tặng thêm 2 bảng QR Standee để quầy lễ tân.",
        packageId: "pkg_combo_pos_12m",
        packageName: "Combo Toàn Diện + Máy POS & Website - 12 Tháng",
        dealValue: 1399,
        billingCycle: "12 tháng",
        paymentStatus: "Đã thanh toán",
        trackType: "full_track",
        hasHardware: true,
        stage: "setup",
        onboardingDocs: {
          photosAndMenu: true,
          gbpAccess: true,
          legalOrForm: true
        },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Lush+Nails+Lash+Studio+Atlanta+GA",
          driveFolderUrl: "https://drive.google.com/drive/folders/lush-atlanta-ga",
          onboardingFormUrl: "https://forms.gle/lush-onboarding-done",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-2026-1028.pdf",
          websiteUrl: "https://staging.lushnailsatlanta.com",
          trackingNumber: "1Z999AA10123456784",
          shippingStatus: "Đang giao"
        },
        metrics: {
          baselineRating: 4.2,
          baselineReviews: 64,
          baselineWebSeo: "Web Wix cũ lỗi giao diện điện thoại • Top 12 Maps",
          currentRating: 4.3,
          currentReviews: 68,
          currentWebSeo: "Đã lên bản nháp Web mới (staging) & đang ship máy Ello POS"
        },
        upsellPotential: false,
        createdAt: isoOffset(-6, 0),
        stageEnteredAt: isoOffset(-2, -3),
        lastUpdatedAt: isoOffset(0, -6),
        activatedAt: null,
        expiresAt: null,
        lastReportSentAt: null,
        tasks: [
          { id: "t_401", templateKey: "full_collect_docs", role: "Setup", title: "Thu thập ảnh không gian tiệm, bảng giá Menu & quyền quản trị Google Business Profile", done: true, isWeekly: false },
          { id: "t_402", templateKey: "full_baseline_seo", role: "Setup", title: "Ghi nhận chỉ số gốc (Baseline) & chuẩn hóa thông tin SEO Local trên Google Maps", done: true, isWeekly: false },
          { id: "t_403", templateKey: "pos_merchant", role: "Setup", title: "Hồ sơ pháp lý (EIN/Voided Check) & đăng ký cổng thanh toán Merchant Account", done: true, isWeekly: false },
          { id: "t_404", templateKey: "pos_menu_ship", role: "Setup", title: "Cài sẵn Menu dịch vụ Nail vào máy Ello POS, đóng gói & cập nhật Mã vận đơn", done: true, isWeekly: false },
          { id: "t_405", templateKey: "pos_onboard_call", role: "Setup", title: "Video call hướng dẫn chủ tiệm & lễ tân thao tác thanh toán máy POS khi nhận hàng", done: false, isWeekly: false },
          { id: "t_406", templateKey: "web_design_live", role: "Setup", title: "Thiết kế giao diện Website đặt lịch Nail Online & kết nối tên miền chuẩn SSL", done: false, isWeekly: false },
          { id: "t_407", templateKey: "mkt_weekly_posts", role: "Marketing", title: "Đăng bài định kỳ hàng tuần (FB/IG/Google Business) & chăm sóc tăng Review 5 sao", done: false, isWeekly: true },
          { id: "t_408", templateKey: "am_biweekly_report", role: "AM", title: "Gửi báo cáo hiệu quả định kỳ (mỗi 2-4 tuần: Sao Maps, Review mới, Lượt gọi)", done: false, isWeekly: false }
        ],
        logs: [
          { id: "lg_403", at: isoOffset(0, -6), author: "Setup", text: "🚚 Đã gửi kiện hàng Máy Ello POS + 2 Standee QR tặng kèm qua UPS (Tracking: 1Z999AA10123456784). Dự kiến thứ 5 tới Atlanta." },
          { id: "lg_402", at: isoOffset(-2, -3), author: "Setup", text: "✅ Đã duyệt xong Merchant Account & lưu chỉ số Baseline (4.2 sao / 64 reviews). Chuyển sang Cột 2 Đang Cài Đặt." }
        ]
      },

      {
        id: "client_seed_05",
        external_lead_id: "CC-WON-1022",
        salonName: "Beverly Hills Nail Design",
        ownerName: "Anh Kevin Võ",
        phone: "(480) 555-0127",
        normalizedPhone: "4805550127",
        tableCount: 12,
        address: "7014 E Camelback Rd, Scottsdale, AZ",
        stateCode: "AZ",
        preferredLanguage: "Tiếng Anh",
        salesRep: "Sully",
        salesHandoverNotes: "Kevin sinh lớn lên ở Mỹ nên thích trao đổi ngắn gọn bằng tiếng Anh qua SMS. Khu Scottsdale khách Mỹ trắng cao cấp nhiều, Kevin rất coi trọng giao diện Website sang và điểm SEO Google Maps.",
        packageId: "pkg_combo_web_6m",
        packageName: "Combo Marketing + Website SEO - 6 Tháng",
        dealValue: 649,
        billingCycle: "6 tháng",
        paymentStatus: "Đã thanh toán",
        trackType: "full_track",
        hasHardware: false,
        stage: "setup",
        onboardingDocs: {
          photosAndMenu: true,
          gbpAccess: true,
          legalOrForm: true
        },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Beverly+Hills+Nail+Design+Scottsdale+AZ",
          driveFolderUrl: "https://drive.google.com/drive/folders/beverly-scottsdale-az",
          onboardingFormUrl: "https://forms.gle/beverly-az-done",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-2026-1022.pdf",
          websiteUrl: "https://beverlyhillsnailsaz.com",
          trackingNumber: "",
          shippingStatus: "Đang chuẩn bị"
        },
        metrics: {
          baselineRating: 3.9,
          baselineReviews: 38,
          baselineWebSeo: "Chưa có Website • Hạng 16 Local Pack Scottsdale",
          currentRating: 4.0,
          currentReviews: 41,
          currentWebSeo: "Web đã code xong 100%, chờ mã DNS GoDaddy để trỏ domain chính thức"
        },
        upsellPotential: true,
        // CỐ TÌNH NGÂM Ở CỘT 2 QUÁ 4 NGÀY CHƯA CẬP NHẬT ĐỂ BẬT VIỀN CAM
        createdAt: isoOffset(-8, 0),
        stageEnteredAt: isoOffset(-5, 0),
        lastUpdatedAt: isoOffset(-4, -5),
        activatedAt: null,
        expiresAt: null,
        lastReportSentAt: null,
        tasks: [
          { id: "t_501", templateKey: "full_collect_docs", role: "Setup", title: "Thu thập ảnh không gian tiệm, bảng giá Menu & quyền quản trị Google Business Profile", done: true, isWeekly: false },
          { id: "t_502", templateKey: "full_baseline_seo", role: "Setup", title: "Ghi nhận chỉ số gốc (Baseline) & chuẩn hóa thông tin SEO Local trên Google Maps", done: true, isWeekly: false },
          { id: "t_503", templateKey: "web_design_live", role: "Setup", title: "Thiết kế giao diện Website đặt lịch Nail Online & kết nối tên miền chuẩn SSL", done: false, isWeekly: false },
          { id: "t_504", templateKey: "mkt_brand_plan", role: "Marketing", title: "Thiết kế bộ nhận diện bài đăng & lịch nội dung ưu đãi theo mùa lễ Mỹ", done: true, isWeekly: false },
          { id: "t_505", templateKey: "mkt_weekly_posts", role: "Marketing", title: "Đăng bài định kỳ hàng tuần (FB/IG/Google Business) & chăm sóc tăng Review 5 sao", done: false, isWeekly: true },
          { id: "t_506", templateKey: "am_biweekly_report", role: "AM", title: "Gửi báo cáo hiệu quả định kỳ (mỗi 2-4 tuần: Sao Maps, Review mới, Lượt gọi)", done: false, isWeekly: false }
        ],
        logs: [
          { id: "lg_502", at: isoOffset(-4, -5), author: "Setup", text: "⏳ Đã hoàn thành giao diện Website, đang chờ Kevin gửi mã OTP GoDaddy để trỏ tên miền beverlyhillsnailsaz.com." },
          { id: "lg_501", at: isoOffset(-5, 0), author: "Setup", text: "📊 Đã lưu Baseline: 3.9 sao (38 reviews). Tối ưu xong danh mục dịch vụ Gel-X & Organic Pedicure trên GBP." }
        ]
      },

      // ===================== CỘT 3: ĐANG VẬN HÀNH (4 TIỆM) =====================
      {
        id: "client_seed_06",
        external_lead_id: "CC-WON-0912",
        salonName: "Golden Star Nails & Spa",
        ownerName: "Chị Mai Đặng",
        phone: "(214) 555-0174",
        normalizedPhone: "2145550174",
        tableCount: 15,
        address: "5320 Belt Line Rd, Dallas, TX",
        stateCode: "TX",
        preferredLanguage: "Tiếng Việt",
        salesRep: "Leon",
        salesHandoverNotes: "Chị Mai dễ thương, lần đầu thử gói 3 tháng để xem hiệu quả thật không. Chị nói nếu lượng khách vãng lai từ Google Maps tăng đều thì hết 3 tháng chị ký luôn gói 12 tháng kèm lấy máy Ello POS thay máy cũ ở tiệm.",
        packageId: "pkg_mkt_3m",
        packageName: "Marketing Tổng Thể - Gói 3 Tháng",
        dealValue: 397,
        billingCycle: "3 tháng",
        paymentStatus: "Đã thanh toán",
        trackType: "full_track",
        hasHardware: false,
        stage: "active",
        onboardingDocs: {
          photosAndMenu: true,
          gbpAccess: true,
          legalOrForm: true
        },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Golden+Star+Nails+Spa+Dallas+TX",
          driveFolderUrl: "https://drive.google.com/drive/folders/golden-star-dallas",
          onboardingFormUrl: "https://forms.gle/golden-star-done",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-2026-0912.pdf",
          websiteUrl: "https://goldenstarnailsdallas.com",
          trackingNumber: "",
          shippingStatus: "Đang chuẩn bị"
        },
        metrics: {
          baselineRating: 4.1,
          baselineReviews: 52,
          baselineWebSeo: "Top 11 Maps khu Addison/Dallas • ~85 cuộc gọi/tháng",
          currentRating: 4.7,
          currentReviews: 118,
          currentWebSeo: "Top 3 Google Maps • Tăng lên 230+ cuộc gọi & chỉ đường/tháng"
        },
        upsellPotential: true,
        // CÒN ĐÚNG 10 NGÀY HẾT HẠN (< 14 NGÀY) -> BẬT NHÃN MÀU ĐỎ CẢNH BÁO GIA HẠN!
        createdAt: isoOffset(-82, 0),
        stageEnteredAt: isoOffset(-80, 0),
        lastUpdatedAt: isoOffset(-2, 0),
        activatedAt: isoOffset(-80, 0),
        expiresAt: isoOffset(10, 0),
        lastReportSentAt: isoOffset(-21, 0),
        tasks: [
          { id: "t_601", templateKey: "full_collect_docs", role: "Setup", title: "Thu thập ảnh không gian tiệm, bảng giá Menu & quyền quản trị Google Business Profile", done: true, isWeekly: false },
          { id: "t_602", templateKey: "full_baseline_seo", role: "Setup", title: "Ghi nhận chỉ số gốc (Baseline) & chuẩn hóa thông tin SEO Local trên Google Maps", done: true, isWeekly: false },
          { id: "t_603", templateKey: "mkt_brand_plan", role: "Marketing", title: "Thiết kế bộ nhận diện bài đăng & lịch nội dung ưu đãi theo mùa lễ Mỹ", done: true, isWeekly: false },
          { id: "t_604", templateKey: "mkt_weekly_posts", role: "Marketing", title: "Đăng bài định kỳ hàng tuần (FB/IG/Google Business) & chăm sóc tăng Review 5 sao", done: true, isWeekly: true },
          { id: "t_605", templateKey: "am_biweekly_report", role: "AM", title: "Gửi báo cáo tổng kết 80 ngày tăng trưởng (+66 reviews, lên 4.7 sao)", done: false, isWeekly: false },
          { id: "t_606", templateKey: "am_renewal_care", role: "AM", title: "Gọi chăm sóc chị Mai chốt Gia hạn & Upsell lên gói Combo 12 tháng + Máy POS", done: false, isWeekly: false }
        ],
        logs: [
          { id: "lg_603", at: isoOffset(-2, 0), author: "Marketing", text: "📈 Điểm Maps của tiệm vừa cán mốc 4.7 sao (118 reviews)! Chị Mai nhắn khoe tuần rồi khách Mỹ mới ghé làm Pedicure tăng rõ." },
          { id: "lg_602", at: isoOffset(-21, 0), author: "AM", text: "📊 Đã gửi báo cáo tháng thứ 2 qua Zalo cho chị Mai." }
        ]
      },

      {
        id: "client_seed_07",
        external_lead_id: "CC-WON-0804",
        salonName: "Serenity Nails & Organic Spa",
        ownerName: "Chị Lan Vũ",
        phone: "(408) 555-0159",
        normalizedPhone: "4085550159",
        tableCount: 20,
        address: "2855 Stevens Creek Blvd, San Jose, CA",
        stateCode: "CA",
        preferredLanguage: "Tiếng Việt",
        salesRep: "Sully",
        salesHandoverNotes: "Tiệm 20 bàn ngay gần Valley Fair San Jose. Chị Lan rất chu đáo, hàng tháng thích nhận báo cáo ngắn gọn có hình chụp tăng trưởng rõ ràng và hay nhờ cập nhật khuyến mãi theo mùa lễ.",
        packageId: "pkg_combo_pos_12m",
        packageName: "Combo Toàn Diện + Máy POS & Website - 12 Tháng",
        dealValue: 1399,
        billingCycle: "12 tháng",
        paymentStatus: "Đã thanh toán",
        trackType: "full_track",
        hasHardware: true,
        stage: "active",
        onboardingDocs: {
          photosAndMenu: true,
          gbpAccess: true,
          legalOrForm: true
        },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Serenity+Nails+Organic+Spa+San+Jose+CA",
          driveFolderUrl: "https://drive.google.com/drive/folders/serenity-sanjose",
          onboardingFormUrl: "https://forms.gle/serenity-done",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-2026-0804.pdf",
          websiteUrl: "https://serenitynailssanjose.com",
          trackingNumber: "1Z999AA10987654321",
          shippingStatus: "Tiệm đã nhận máy"
        },
        metrics: {
          baselineRating: 4.4,
          baselineReviews: 120,
          baselineWebSeo: "Web cũ tải chậm • Chưa có đặt lịch Online",
          currentRating: 4.9,
          currentReviews: 265,
          currentWebSeo: "Web mới tốc độ cao • Top 2 Organic Nails San Jose • POS chạy mượt"
        },
        upsellPotential: false,
        createdAt: isoOffset(-135, 0),
        stageEnteredAt: isoOffset(-130, 0),
        lastUpdatedAt: isoOffset(-1, 0),
        activatedAt: isoOffset(-130, 0),
        expiresAt: isoOffset(235, 0),
        // 18 NGÀY CHƯA GỬI BÁO CÁO -> ĐẾN LỊCH GỬI BÁO CÁO KẾT QUẢ CHO AM!
        lastReportSentAt: isoOffset(-18, 0),
        tasks: [
          { id: "t_701", templateKey: "full_collect_docs", role: "Setup", title: "Thu thập ảnh không gian tiệm, bảng giá Menu & quyền quản trị Google Business Profile", done: true, isWeekly: false },
          { id: "t_702", templateKey: "pos_menu_ship", role: "Setup", title: "Bàn giao hệ thống máy Ello POS & hướng dẫn lễ tân vận hành", done: true, isWeekly: false },
          { id: "t_703", templateKey: "web_design_live", role: "Setup", title: "Hoàn thiện Website đặt lịch Online serenitynailssanjose.com", done: true, isWeekly: false },
          { id: "t_704", templateKey: "mkt_weekly_posts", role: "Marketing", title: "Đăng 3 bài Bộ sưu tập Nail tuần này & đẩy chiến dịch Review khách thân thiết", done: false, isWeekly: true },
          { id: "t_705", templateKey: "custom_holiday", role: "Marketing", title: "Chị Lan nhờ cập nhật Banner combo Organic Spa giảm 15% đầu tháng trên Website", done: false, isWeekly: true },
          { id: "t_706", templateKey: "am_biweekly_report", role: "AM", title: "Gửi báo cáo định kỳ kết quả 2 tuần qua cho chị Lan (+19 reviews mới)", done: false, isWeekly: false }
        ],
        logs: [
          { id: "lg_702", at: isoOffset(-1, 0), author: "AM", text: "💬 Chị Lan nhắn nhờ team Marketing đổi thêm banner ưu đãi Organic Spa 15% lên đầu trang chủ Website trong tuần này." },
          { id: "lg_701", at: isoOffset(-18, 0), author: "AM", text: "📤 Đã gửi báo cáo tăng trưởng định kỳ kỳ trước cho chị Lan." }
        ]
      },

      {
        id: "client_seed_08",
        external_lead_id: "CC-WON-0988",
        salonName: "Diamond Nails & Pedi Lounge",
        ownerName: "Anh Phúc Ngô",
        phone: "(704) 555-0136",
        normalizedPhone: "7045550136",
        tableCount: 10,
        address: "8124 Providence Rd, Charlotte, NC",
        stateCode: "NC",
        preferredLanguage: "Tiếng Việt",
        salesRep: "Leon",
        salesHandoverNotes: "Anh Phúc mua thử gói lẻ 100 Google Reviews ($279) trước để kéo tiệm từ 3.8 sao lên trên 4.5 sao. Anh đang rất quan tâm làm Website mới + gói Marketing 6 tháng nếu đợt review này lên đều đẹp.",
        packageId: "pkg_rev_100",
        packageName: "Google Maps Review Lẻ - 100 Reviews",
        dealValue: 279,
        billingCycle: "Gói lẻ",
        paymentStatus: "Đã thanh toán",
        trackType: "fast_track",
        hasHardware: false,
        stage: "active",
        onboardingDocs: {
          photosAndMenu: true,
          gbpAccess: true,
          legalOrForm: true
        },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Diamond+Nails+Pedi+Lounge+Charlotte+NC",
          driveFolderUrl: "https://drive.google.com/drive/folders/diamond-charlotte-nc",
          onboardingFormUrl: "",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-2026-0988.pdf",
          websiteUrl: "",
          trackingNumber: "",
          shippingStatus: "Đang chuẩn bị"
        },
        metrics: {
          baselineRating: 3.8,
          baselineReviews: 29,
          baselineWebSeo: "Điểm Maps thấp 3.8 sao làm mất khách mới tìm kiếm",
          currentRating: 4.6,
          currentReviews: 119,
          currentWebSeo: "Đã hoàn thành 90/100 reviews • Tăng vọt từ 3.8 lên 4.6 sao!"
        },
        // TIỀM NĂNG UPSELL CAO + CÒN 22 NGÀY (< 30 NGÀY)
        upsellPotential: true,
        createdAt: isoOffset(-38, 0),
        stageEnteredAt: isoOffset(-38, 0),
        lastUpdatedAt: isoOffset(-1, -4),
        activatedAt: isoOffset(-38, 0),
        expiresAt: isoOffset(22, 0),
        lastReportSentAt: isoOffset(-7, 0),
        tasks: [
          { id: "t_801", templateKey: "ft_verify_maps", role: "Setup", title: "Xác nhận thanh toán & kiểm tra Link Google Maps tiệm hoạt động tốt", done: true, isWeekly: false },
          { id: "t_802", templateKey: "ft_snap_base", role: "Setup", title: "Chụp lại chỉ số điểm sao & số lượng Review gốc trước khi kích hoạt", done: true, isWeekly: false },
          { id: "t_803", templateKey: "ft_drip_reviews", role: "Marketing", title: "Rải nốt 10 đánh giá cuối cùng (90/100 đã lên hiển thị đẹp)", done: false, isWeekly: true },
          { id: "t_804", templateKey: "ft_am_upsell", role: "AM", title: "Tư vấn Upsell anh Phúc nâng cấp từ gói lẻ lên Combo Website + Marketing 6 tháng", done: false, isWeekly: false }
        ],
        logs: [
          { id: "lg_802", at: isoOffset(-1, -4), author: "AM", text: "🔥 Anh Phúc rất vui vì tiệm đã vượt 4.6 sao! Anh hẹn tuần này gửi báo giá ưu đãi nâng cấp lên gói Combo 6 tháng làm luôn Website." },
          { id: "lg_801", at: isoOffset(-38, 0), author: "Setup", text: "⚡ Kích hoạt nhanh gói 100 Google Reviews chuyển thẳng sang Đang Vận Hành." }
        ]
      },

      {
        id: "client_seed_09",
        external_lead_id: "CC-WON-0945",
        salonName: "Aria Nail Boutique",
        ownerName: "Chị Trang Bùi",
        phone: "(206) 555-0118",
        normalizedPhone: "2065550118",
        tableCount: 12,
        address: "4520 California Ave SW, Seattle, WA",
        stateCode: "WA",
        preferredLanguage: "Song ngữ Việt-Anh",
        salesRep: "Sully",
        salesHandoverNotes: "Tiệm boutique chuyên Nail Art trẻ trung ở West Seattle. Chị Trang thích hình đăng Facebook/IG gu Hàn - Mỹ tối giản, không thích màu quá chói. Máy POS đã nhận và dùng rất ổn định.",
        packageId: "pkg_combo_pos_6m",
        packageName: "Combo Marketing + Máy Ello POS - 6 Tháng",
        dealValue: 749,
        billingCycle: "6 tháng",
        paymentStatus: "Đã thanh toán",
        trackType: "full_track",
        hasHardware: true,
        stage: "active",
        onboardingDocs: {
          photosAndMenu: true,
          gbpAccess: true,
          legalOrForm: true
        },
        vault: {
          googleMapsUrl: "https://maps.google.com/?q=Aria+Nail+Boutique+Seattle+WA",
          driveFolderUrl: "https://drive.google.com/drive/folders/aria-seattle-wa",
          onboardingFormUrl: "https://forms.gle/aria-wa-done",
          invoicePdfUrl: "https://simplemarketingus.com/invoices/INV-2026-0945.pdf",
          websiteUrl: "https://arianailboutique.com",
          trackingNumber: "9405511899223847123019",
          shippingStatus: "Tiệm đã nhận máy"
        },
        metrics: {
          baselineRating: 4.3,
          baselineReviews: 85,
          baselineWebSeo: "Top 8 West Seattle • Ít bài đăng hình mẫu Nail mới",
          currentRating: 4.8,
          currentReviews: 162,
          currentWebSeo: "Top 1 'Nail Art West Seattle' • Lịch book cuối tuần kín 90%"
        },
        upsellPotential: true,
        createdAt: isoOffset(-66, 0),
        stageEnteredAt: isoOffset(-62, 0),
        lastUpdatedAt: isoOffset(-3, 0),
        activatedAt: isoOffset(-62, 0),
        expiresAt: isoOffset(118, 0),
        lastReportSentAt: isoOffset(-5, 0),
        tasks: [
          { id: "t_901", templateKey: "full_collect_docs", role: "Setup", title: "Thu thập ảnh không gian tiệm, bảng giá Menu & quyền quản trị Google Business Profile", done: true, isWeekly: false },
          { id: "t_902", templateKey: "pos_menu_ship", role: "Setup", title: "Cài đặt máy Ello POS & hướng dẫn quầy thu ngân", done: true, isWeekly: false },
          { id: "t_903", templateKey: "mkt_brand_plan", role: "Marketing", title: "Xây dựng tone màu Minimalist Pastel cho Fanpage & Instagram tiệm", done: true, isWeekly: false },
          { id: "t_904", templateKey: "mkt_weekly_posts", role: "Marketing", title: "Thiết kế & lên lịch 3 bài mẫu Chrome Gel-X tuần này trên IG & Google Business", done: false, isWeekly: true },
          { id: "t_905", templateKey: "am_biweekly_report", role: "AM", title: "Theo dõi phản hồi sau báo cáo tháng thứ 2 (đã gửi 5 ngày trước)", done: true, isWeekly: false }
        ],
        logs: [
          { id: "lg_902", at: isoOffset(-5, 0), author: "AM", text: "📊 Đã gửi báo cáo định kỳ: Tiệm tăng thêm 77 reviews 5 sao, từ khóa Nail Art West Seattle giữ vững Top 1." },
          { id: "lg_901", at: isoOffset(-55, 0), author: "Setup", text: "✅ Tiệm đã nhận máy Ello POS và hoàn tất buổi hướng dẫn sử dụng 1-1." }
        ]
      }
    ];
  }

  // Đã tắt hoàn toàn dữ liệu mẫu giả lập Webhook
  const MOCK_COLD_CALL_WEBHOOKS = [];
  const _DISABLED_MOCK_COLD_CALL_WEBHOOKS = [
    {
      external_lead_id: "CC-WEBHOOK-2081",
      salonName: "Milano Nail Spa & Lounge",
      ownerName: "Chị Thủy Lê",
      phone: "(832) 555-0199",
      tableCount: 16,
      address: "6815 Hwy 6 N, Houston, TX",
      stateCode: "TX",
      preferredLanguage: "Tiếng Việt",
      salesRep: "Leon",
      salesHandoverNotes: "[Webhook từ Cold Call CRM] Chị Thủy chốt nóng gói 50 Google Reviews ($149 - Đã chuyển Zelle). Chị cần kích hoạt chạy ngay chiều nay để kịp đón khách dịp cuối tuần!",
      packageName: "Google Business Review Growth - 50 Reviews",
      dealValue: 149,
      billingCycle: "Gói lẻ",
      paymentStatus: "Đã thanh toán",
      googleMapsUrl: "https://maps.google.com/?q=Milano+Nail+Spa+Houston+TX"
    },
    {
      external_lead_id: "CC-WEBHOOK-2082",
      salonName: "Glamour Nails & Organic Pedi",
      ownerName: "Anh Tuấn Hoàng",
      phone: "(657) 555-0144",
      tableCount: 14,
      address: "15420 Brookhurst St, Westminster, CA",
      stateCode: "CA",
      preferredLanguage: "Tiếng Việt",
      salesRep: "Sully",
      salesHandoverNotes: "[Webhook từ Cold Call CRM] Anh Tuấn chốt gói Combo 6 Tháng + Máy Ello POS ($749). Đã thanh toán thẻ Visa, hẹn bộ phận Setup gọi anh lúc 10h30 sáng giờ Cali để lấy bảng giá Menu cài máy POS.",
      packageName: "Nail Salon Solution - 6 Months Package",
      dealValue: 749,
      billingCycle: "6 tháng",
      paymentStatus: "Đã thanh toán",
      googleMapsUrl: "https://maps.google.com/?q=Glamour+Nails+Brookhurst+Westminster+CA"
    },
    {
      external_lead_id: "CC-WEBHOOK-2083",
      salonName: "Polished Salon & Spa",
      ownerName: "Ms. Cindy Nguyễn",
      phone: "(703) 555-0171",
      tableCount: 12,
      address: "8100 Boone Blvd, Vienna, VA",
      stateCode: "VA",
      preferredLanguage: "Song ngữ Việt-Anh",
      salesRep: "Leon",
      salesHandoverNotes: "[Webhook từ Cold Call CRM] Tiệm khu khách công sở thu nhập cao ở Northern Virginia. Cindy chốt gói Marketing 3 Tháng ($397), chờ kế toán tiệm thanh toán link Invoice trong hôm nay.",
      packageName: "Nail Salon Solution - 3 Months Package",
      dealValue: 397,
      billingCycle: "3 tháng",
      paymentStatus: "Chờ thanh toán",
      googleMapsUrl: "https://maps.google.com/?q=Polished+Salon+Spa+Vienna+VA"
    },
    {
      external_lead_id: "CC-WEBHOOK-2084",
      salonName: "Luxe Nail Bar & Beauty",
      ownerName: "Anh Nam Phan",
      phone: "(813) 555-0162",
      tableCount: 22,
      address: "2223 N Westshore Blvd, Tampa, FL",
      stateCode: "FL",
      preferredLanguage: "Tiếng Việt",
      salesRep: "Sully",
      salesHandoverNotes: "[Webhook từ Cold Call CRM] Tiệm mới khai trương rộng 22 bàn tại Tampa! Anh Nam chốt trọn gói VIP 12 Tháng + Máy POS & Website đặt lịch ($1,399 - Đã thanh toán). Ưu tiên ship máy POS sớm trước ngày Grand Opening.",
      packageName: "Nail Salon Solution - 12 Months Package",
      dealValue: 1399,
      billingCycle: "12 tháng",
      paymentStatus: "Đã thanh toán",
      googleMapsUrl: "https://maps.google.com/?q=Luxe+Nail+Bar+Tampa+FL"
    }
  ];

  window.FulfillmentCatalog = {
    DAY_MS,
    HOUR_MS,
    SERVICE_PACKAGES,
    BILLING_CYCLES,
    MOCK_COLD_CALL_WEBHOOKS,
    normalizeUSPhone,
    formatUSPhone,
    inferStateFromPhone,
    matchPackageAndTrack,
    buildTasksForPackage,
    buildInitialSeedClients
  };
})();
