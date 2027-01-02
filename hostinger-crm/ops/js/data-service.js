// ==========================================================================
// Simple CRM Post-Sales & Client Success — DataService Layer (V2 Unified)
// Tách biệt hoàn toàn tầng dữ liệu khỏi giao diện React:
//   - Lưu bền vững IndexedDB + LocalStorage + Auto-Save 10 giây/lần
//   - Đầy đủ hàm chuẩn: getClients, receiveClosedDeal, updatePackageDates,
//     togglePauseSubscription, addMarketingLog, updateDeliverable,
//     createSupportTicket, updateSupportTicket, renewSubscription
//   - Sẵn sàng chạy trực tiếp với Hostinger PHP (api.php), Local Server & Firebase
// ==========================================================================

(function () {
  "use strict";

  const Catalog = window.FulfillmentCatalog;
  const IDB_NAME = "NailFulfillmentCRM_DB_v1";
  const IDB_VERSION = 1;
  const STORE_CLIENTS = "clients";

  const COLDCALL_IDB_NAMES = ["NailSalesCRM_Online_v1", "NailSalesCRM_Online_v2"];
  const LS_MIRROR_KEY = "simple_crm_fulfillment_clients_v2";
  const LS_BRIDGE_CFG_KEY = "simple_crm_fulfillment_bridge_cfg_v1";
  const LS_V2_SAMPLE_SEEDED = "simple_crm_v2_8salons_seeded_v1";
  const LS_V2_SAMPLE_PURGED = "simple_crm_v2_8salons_purged_v1";
  const LS_LAST_AUTOSAVE_KEY = "simple_crm_last_autosave_at_v1";
  const LS_PENDING_DELTA_KEY = "simple_crm_fulfillment_pending_delta_v1";
  const LS_DISMISSED_EXT_KEY = "simple_crm_fulfillment_dismissed_leads_v1";

  const LS_SHARED_CLOUD_URL = "nailflow_cloud_db_url";
  const LS_SHARED_CLOUD_ROOM = "nailflow_cloud_room";
  const LS_SHARED_RELAY_URL = "simplecrm_mail_relay_url";
  const LS_WON_OUTBOX_KEY = "simple_crm_won_outbox_v1";
  const LS_FULFILLMENT_STATUS_MAP = "simple_crm_fulfillment_status_map_v1";

  const GH_LIVE_RELAY_API = "https://api.github.com/repos/davidtranvgc-glitch/nailflow-crm/contents/live-relay.json";
  const GH_LIVE_RELAY_RAW = "https://davidtranvgc-glitch.github.io/nailflow-crm/live-relay.json";

  const AUTOSAVE_INTERVAL_MS = 10000;
  const ONLINE_POLL_INTERVAL_MS = 2800;

  let dbPromise = null;
  let memoryClients = [];
  const subscribers = new Set();
  const draftFlushCallbacks = new Set();

  let syncChannel = null;
  let bridgeChannel = null;

  let activeServerBase = "";
  let hasActiveServer = false;
  let activeApiType = "none"; // "php" | "ps" | "none"
  let onlineSyncState = "connecting";
  let onlineSyncLabel = "Đang kết nối đồng bộ...";
  let lastKnownFulfillRev = 0;
  let lastKnownSalesRev = 0;
  let consecutiveSyncFailures = 0;
  let isPullingOrPushing = false;
  let onlinePollTimer = null;

  let pendingDelta = loadPendingDelta();
  let dismissedExternalIds = loadDismissedExtIds();

  let autoSaveTimer = null;
  let isAutoSaving = false;
  let hasUnsavedChanges = false;
  let lastAutoSavedAt = localStorage.getItem(LS_LAST_AUTOSAVE_KEY) || new Date().toISOString();
  let autoSaveCount = 0;

  let fbApp = null;
  let fbDb = null;
  let fbRoomRef = null;
  let fbAttached = false;
  let isApplyingRemote = false;

  let bridgeConfig = loadBridgeConfig();

  function loadPendingDelta() {
    try {
      const raw = localStorage.getItem(LS_PENDING_DELTA_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          upserts: (parsed && parsed.upserts) || {},
          deletedIds: (parsed && parsed.deletedIds) || {},
          clearAllRequested: Boolean(parsed && parsed.clearAllRequested)
        };
      }
    } catch (_) {}
    return { upserts: {}, deletedIds: {}, clearAllRequested: false };
  }

  function savePendingDelta() {
    try {
      localStorage.setItem(LS_PENDING_DELTA_KEY, JSON.stringify(pendingDelta));
    } catch (_) {}
  }

  function queueClientUpsertDelta(client) {
    if (!client || !client.id) return;
    pendingDelta.upserts[client.id] = client;
    delete pendingDelta.deletedIds[client.id];
    savePendingDelta();
  }

  function queueClientDeleteDelta(clientId) {
    if (!clientId) return;
    pendingDelta.deletedIds[clientId] = new Date().toISOString();
    delete pendingDelta.upserts[clientId];
    savePendingDelta();
  }

  function loadDismissedExtIds() {
    try {
      const raw = localStorage.getItem(LS_DISMISSED_EXT_KEY);
      if (raw) return new Set(JSON.parse(raw) || []);
    } catch (_) {}
    return new Set();
  }

  function markExternalLeadDismissed(extId, normPhone) {
    if (extId) dismissedExternalIds.add("id:" + extId);
    if (normPhone) dismissedExternalIds.add("phone:" + normPhone);
    try {
      localStorage.setItem(LS_DISMISSED_EXT_KEY, JSON.stringify(Array.from(dismissedExternalIds)));
    } catch (_) {}
  }

  function isExternalLeadDismissed(extId, normPhone) {
    if (extId && dismissedExternalIds.has("id:" + extId)) return true;
    if (normPhone && dismissedExternalIds.has("phone:" + normPhone)) return true;
    return false;
  }

  function isOldV1DemoRecord(c) {
    if (!c) return false;
    if (c.isSampleData || c.isDemo) return true;
    const id = String(c.id || "");
    const ext = String(c.external_lead_id || "");
    const salon = String(c.salonName || "");
    const phone = Catalog.normalizeUSPhone(c.normalizedPhone || c.mobilePhone || c.phone || "");
    if (
      id.startsWith("client_seed_") ||
      id.startsWith("sample_salon_") ||
      id.startsWith("DEMO_") ||
      ext.startsWith("DEMO_") ||
      ext.startsWith("CC-WON-") ||
      ext.startsWith("CC-WEBHOOK-") ||
      ext.startsWith("CC-LIVE-")
    ) {
      return true;
    }
    if (/\[MẪU\]/i.test(salon) || /Sync Test/i.test(salon)) return true;
    if (/^\d{3}55501\d{2}$/.test(phone)) return true;
    const bannedExt = new Set([
      "WON-2401", "WON-2395", "WON-2388", "WON-2340",
      "WON-2290", "WON-2104", "WON-1980", "WON-2175"
    ]);
    const bannedSamplePhones = new Set([
      "7145582391", "4047318842", "7138926410", "4076259183",
      "4807193360", "7034489021", "4256107845", "8564925518"
    ]);
    return bannedExt.has(ext) || bannedSamplePhones.has(phone);
  }

  function parseUrlSyncParams() {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlCloud = (params.get("cloud") || "").trim().replace(/\/+$/, "");
      const urlRoom = (params.get("room") || "").trim();
      const urlRelay = (params.get("relay") || "").trim().replace(/\/+$/, "");
      if (urlCloud && /^https:\/\//i.test(urlCloud)) {
        localStorage.setItem(LS_SHARED_CLOUD_URL, urlCloud);
      }
      if (urlRoom) {
        localStorage.setItem(LS_SHARED_CLOUD_ROOM, urlRoom);
      }
      if (urlRelay && /^https?:\/\//i.test(urlRelay)) {
        localStorage.setItem(LS_SHARED_RELAY_URL, urlRelay);
      }
    } catch (_) {}
  }

  function loadBridgeConfig() {
    parseUrlSyncParams();
    const sharedDbUrl =
      (localStorage.getItem(LS_SHARED_CLOUD_URL) || "").trim() ||
      ((window.NAILFLOW_FIREBASE_DEFAULT && window.NAILFLOW_FIREBASE_DEFAULT.databaseURL) || "").trim();
    const sharedRoom =
      (localStorage.getItem(LS_SHARED_CLOUD_ROOM) || "").trim() ||
      ((window.NAILFLOW_FIREBASE_DEFAULT && window.NAILFLOW_FIREBASE_DEFAULT.room) || "nailflow-7445-main");
    const savedRelay = (localStorage.getItem(LS_SHARED_RELAY_URL) || "").trim().replace(/\/+$/, "");

    let saved = {};
    try {
      const raw = localStorage.getItem(LS_BRIDGE_CFG_KEY);
      if (raw) saved = JSON.parse(raw) || {};
    } catch (_) {}

    return {
      provider: sharedDbUrl ? "firebase" : (saved.provider || "online_relay"),
      firebaseDbUrl: sharedDbUrl || saved.firebaseDbUrl || "",
      firebaseRoom: sharedRoom || saved.firebaseRoom || "nailflow-7445-main",
      relayServerUrl: savedRelay || saved.relayServerUrl || "",
      coldCallLocalUrl: saved.coldCallLocalUrl || "http://127.0.0.1:8895",
      autoAcceptColdCallBroadcast: saved.autoAcceptColdCallBroadcast !== false,
      autoReverseSyncToSale: saved.autoReverseSyncToSale !== false
    };
  }

  function saveBridgeConfig(nextCfg) {
    bridgeConfig = { ...bridgeConfig, ...nextCfg };
    if (bridgeConfig.firebaseDbUrl) {
      bridgeConfig.firebaseDbUrl = bridgeConfig.firebaseDbUrl.trim().replace(/\/+$/, "");
      try { localStorage.setItem(LS_SHARED_CLOUD_URL, bridgeConfig.firebaseDbUrl); } catch (_) {}
    } else {
      try { localStorage.removeItem(LS_SHARED_CLOUD_URL); } catch (_) {}
    }
    if (bridgeConfig.firebaseRoom) {
      bridgeConfig.firebaseRoom = bridgeConfig.firebaseRoom.trim() || "nailflow-7445-main";
      try { localStorage.setItem(LS_SHARED_CLOUD_ROOM, bridgeConfig.firebaseRoom); } catch (_) {}
    }
    if (bridgeConfig.relayServerUrl !== undefined) {
      bridgeConfig.relayServerUrl = String(bridgeConfig.relayServerUrl || "").trim().replace(/\/+$/, "");
      try {
        if (bridgeConfig.relayServerUrl) localStorage.setItem(LS_SHARED_RELAY_URL, bridgeConfig.relayServerUrl);
      } catch (_) {}
    }
    try { localStorage.setItem(LS_BRIDGE_CFG_KEY, JSON.stringify(bridgeConfig)); } catch (_) {}

    if (bridgeConfig.firebaseDbUrl) connectFirebaseRealtimeRoom();
    else detachFirebaseRealtimeRoom();

    discoverAndSyncOnlineServer(true);
    notifySubscribers({ type: "bridge_config_updated" });
    return bridgeConfig;
  }

  function getColdCallAppUrl(leadId) {
    let base = "http://127.0.0.1:8895/";
    const host = window.location.hostname || "";
    const path = window.location.pathname || "";
    if (path.includes("/ops/") || path.endsWith("/ops") || activeApiType === "php") {
      base = "../sale/";
    } else if (host.endsWith("github.io")) {
      base = window.location.origin + "/nailflow-crm/";
    } else if (window.location.protocol === "file:") {
      base = "../nail-sales-crm/index.html";
    } else if (host && host !== "127.0.0.1" && host !== "localhost") {
      base = "../sale/";
    }
    const qs = new URLSearchParams();
    if (bridgeConfig.firebaseDbUrl && activeApiType !== "php") {
      qs.set("cloud", bridgeConfig.firebaseDbUrl);
      qs.set("room", bridgeConfig.firebaseRoom || "nailflow-7445-main");
    } else if (activeServerBase && /^https:\/\//i.test(activeServerBase) && activeApiType !== "php") {
      qs.set("relay", activeServerBase);
    }
    const queryStr = qs.toString() ? "?" + qs.toString() : "";
    const hashStr = leadId ? "#lead=" + encodeURIComponent(leadId) : "";
    return base + queryStr + hashStr;
  }

  function getShareableOnlineUrl() {
    let base = "https://davidtranvgc-glitch.github.io/nail-fulfillment-crm/";
    if (
      window.location.protocol.startsWith("http") &&
      window.location.hostname !== "127.0.0.1" &&
      window.location.hostname !== "localhost"
    ) {
      base = window.location.origin + window.location.pathname;
    }
    const qs = new URLSearchParams();
    if (bridgeConfig.firebaseDbUrl && activeApiType !== "php") {
      qs.set("cloud", bridgeConfig.firebaseDbUrl);
      qs.set("room", bridgeConfig.firebaseRoom || "nailflow-7445-main");
    } else if (activeServerBase && /^https:\/\//i.test(activeServerBase) && activeApiType !== "php") {
      qs.set("relay", activeServerBase);
    }
    return qs.toString() ? base + "?" + qs.toString() : base;
  }

  // -------------------- CHUẨN HÓA BẢN GHI KHÁCH HÀNG (SCHEMA V2 ĐẦY ĐỦ) --------------------
  function sanitizeClientRecord(raw) {
    const nowIso = new Date().toISOString();
    const mobileRaw = raw.mobilePhone || raw.phone || "";
    const normPhone = Catalog.normalizeUSPhone(raw.normalizedPhone || mobileRaw || raw.salonPhone);
    const inferredState = raw.stateCode || Catalog.inferStateFromPhone(normPhone) || "CA";
    const tzInfo = Catalog.getTimezoneByState(inferredState);

    const pkgInfo = Catalog.matchPackageAndTrack(
      raw.packageId || raw.packageName,
      raw.billingCycle,
      raw.trackType,
      raw.hasHardware,
      raw.dealValue
    );

    const createdAt = raw.createdAt || nowIso;
    const startDate = raw.startDate || raw.activatedAt || createdAt;
    const expiresAt =
      raw.expiresAt !== undefined && raw.expiresAt !== null && raw.expiresAt !== ""
        ? raw.expiresAt
        : Catalog.calculateExpiryDateISO(startDate, pkgInfo.billingCycle, pkgInfo.durationDays);

    const rawShipping = (raw.vault && raw.vault.shippingStatus) || "Chờ gửi";
    const normalizedShipping =
      rawShipping === "Đang chuẩn bị"
        ? "Chờ gửi"
        : rawShipping === "Đang giao"
        ? "Đang vận chuyển"
        : rawShipping === "Tiệm đã nhận máy"
        ? "Tiệm đã nhận"
        : Catalog.SHIPPING_STEPS.includes(rawShipping)
        ? rawShipping
        : "Chờ gửi";

    const dealVal = Number(raw.dealValue) >= 0 ? Number(raw.dealValue) : pkgInfo.defaultPrice;
    const subHistory = Array.isArray(raw.subscriptionHistory) ? raw.subscriptionHistory : [];
    const histSum = subHistory.reduce((acc, h) => acc + (Number(h && h.dealValue) || 0), 0);
    const computedLtv = Math.max(Number(raw.lifetimeValue) || 0, dealVal + histSum);

    const deliverables =
      Array.isArray(raw.deliverables) && raw.deliverables.length > 0
        ? raw.deliverables.map((d, idx) => ({
            id: d.id || "deliv_" + idx + "_" + Date.now(),
            key: d.key || "custom",
            label: String(d.label || "Hạng mục cam kết"),
            completed: Math.max(0, Number(d.completed) || 0),
            target: Math.max(1, Number(d.target) || 1),
            unit: String(d.unit || "mục")
          }))
        : pkgInfo.defaultDeliverables;

    const supportTickets = Array.isArray(raw.supportTickets)
      ? raw.supportTickets.map((tk, idx) => ({
          id: tk.id || "sup_" + idx + "_" + Date.now(),
          code: tk.code || "SUP-" + (100 + idx),
          category: tk.category || "Khác",
          priority: tk.priority === "urgent" ? "urgent" : "normal",
          status: ["open", "in_progress", "resolved"].includes(tk.status) ? tk.status : "open",
          description: String(tk.description || ""),
          progressNote: String(tk.progressNote || ""),
          resolution: String(tk.resolution || ""),
          assignee: String(tk.assignee || "Support Team"),
          createdAt: tk.createdAt || nowIso,
          updatedAt: tk.updatedAt || tk.createdAt || nowIso,
          resolvedAt: tk.resolvedAt || null
        }))
      : [];

    return {
      id: raw.id || "client_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      reportToken: String(raw.reportToken || "").trim() || generateClientReportToken(),
      row_version: Math.max(1, Number(raw.row_version) || 1),
      isSampleData: Boolean(raw.isSampleData),
      external_lead_id: String(raw.external_lead_id || "").trim(),
      salonName: String(raw.salonName || "Tiệm Nail Mới").trim(),
      ownerName: String(raw.ownerName || "Chủ tiệm").trim(),
      phone: Catalog.formatUSPhone(mobileRaw || normPhone),
      mobilePhone: Catalog.formatUSPhone(mobileRaw || normPhone),
      salonPhone: raw.salonPhone ? Catalog.formatUSPhone(raw.salonPhone) : "",
      normalizedPhone: normPhone,
      email: String(raw.email || "").trim(),
      tableCount: Math.max(1, Number(raw.tableCount) || 12),
      address: String(raw.address || "").trim(),
      stateCode: String(inferredState).toUpperCase(),
      timezone: raw.timezone || tzInfo.tz,
      timezoneShort: raw.timezoneShort || tzInfo.tzShort,
      preferredLanguage: raw.preferredLanguage === "Tiếng Anh" ? "Tiếng Anh" : "Tiếng Việt",
      salesRep: String(raw.salesRep || "Sale Team").trim(),
      salesHandoverNotes: String(raw.salesHandoverNotes || "Khách chốt đơn từ bộ phận Sale bàn giao sang.").trim(),

      packageId: raw.packageId || pkgInfo.packageId,
      packageName: String(raw.packageName || pkgInfo.packageName).trim(),
      trackType: raw.trackType === "fast_track" || raw.trackType === "full_track" ? raw.trackType : pkgInfo.trackType,
      billingCycle: raw.billingCycle || pkgInfo.billingCycle,
      dealValue: dealVal,
      lifetimeValue: computedLtv,
      paymentStatus: raw.paymentStatus === "Đã thanh toán" ? "Đã thanh toán" : "Chờ thanh toán",
      hasHardware: raw.hasHardware !== undefined ? Boolean(raw.hasHardware) : pkgInfo.hasHardware,

      stage: ["onboarding", "setup", "active", "paused"].includes(raw.stage) ? raw.stage : "onboarding",
      createdAt,
      stageEnteredAt: raw.stageEnteredAt || createdAt,
      lastUpdatedAt: raw.lastUpdatedAt || nowIso,

      // Quản lý Ngày Bắt Đầu & Ngày Hết Hạn Linh Hoạt + Nhật ký Audit
      startDate,
      activatedAt: raw.activatedAt || startDate,
      expiresAt,
      isPausedPackage: Boolean(raw.isPausedPackage),
      pausedAt: raw.pausedAt || null,
      pausedRemainingDays: raw.pausedRemainingDays !== undefined ? raw.pausedRemainingDays : null,
      dateAdjustmentLogs: Array.isArray(raw.dateAdjustmentLogs) ? raw.dateAdjustmentLogs : [],

      // Tab 1: Onboarding & Client Vault
      onboardingToken: String(raw.onboardingToken || "").trim(),
      onboardingSubmittedAt: raw.onboardingSubmittedAt || null,
      onboardingSubmission: raw.onboardingSubmission && typeof raw.onboardingSubmission === "object" ? raw.onboardingSubmission : null,
      onboardingDocs: {
        photosAndMenu: Boolean(raw.onboardingDocs && raw.onboardingDocs.photosAndMenu),
        gbpAccess: Boolean(raw.onboardingDocs && raw.onboardingDocs.gbpAccess),
        legalOrForm: Boolean(raw.onboardingDocs && raw.onboardingDocs.legalOrForm)
      },
      vault: {
        googleMapsUrl: String((raw.vault && raw.vault.googleMapsUrl) || raw.googleMapsUrl || "").trim(),
        driveFolderUrl: String((raw.vault && raw.vault.driveFolderUrl) || "").trim(),
        onboardingFormUrl: String((raw.vault && raw.vault.onboardingFormUrl) || "").trim(),
        onboardingUploads: Array.isArray(raw.vault && raw.vault.onboardingUploads) ? raw.vault.onboardingUploads : [],
        invoicePdfUrl: String((raw.vault && raw.vault.invoicePdfUrl) || "").trim(),
        websiteUrl: String((raw.vault && raw.vault.websiteUrl) || "").trim(),
        trackingNumber: String((raw.vault && raw.vault.trackingNumber) || "").trim(),
        shippingStatus: normalizedShipping
      },

      // Tab 2: CRM Marketing
      metrics: {
        baselineRating: Number((raw.metrics && raw.metrics.baselineRating) || 0),
        baselineReviews: Number((raw.metrics && raw.metrics.baselineReviews) || 0),
        baselineWebSeo: String((raw.metrics && raw.metrics.baselineWebSeo) || ""),
        currentRating: Number((raw.metrics && raw.metrics.currentRating) || 0),
        currentReviews: Number((raw.metrics && raw.metrics.currentReviews) || 0),
        currentWebSeo: String((raw.metrics && raw.metrics.currentWebSeo) || "")
      },
      deliverables,
      marketingBrief: {
        keyPromotions: String((raw.marketingBrief && raw.marketingBrief.keyPromotions) || ""),
        brandColors: String((raw.marketingBrief && raw.marketingBrief.brandColors) || ""),
        coreServices: String((raw.marketingBrief && raw.marketingBrief.coreServices) || "")
      },
      lastMarketingActivityAt: raw.lastMarketingActivityAt || raw.lastUpdatedAt || createdAt,
      marketingLogs: Array.isArray(raw.marketingLogs) ? raw.marketingLogs : [],

      // Tab 3: CRM Customer Support
      supportTickets,

      // Tab 4: CRM Account Manager
      healthScoreMode: raw.healthScoreMode === "manual" ? "manual" : "auto",
      manualHealthScore: ["green", "yellow", "red"].includes(raw.manualHealthScore) ? raw.manualHealthScore : "green",
      lastAmContactAt: raw.lastAmContactAt || createdAt,
      lastReportSentAt: raw.lastReportSentAt || null,
      upsellPotential: Boolean(raw.upsellPotential),
      subscriptionHistory: subHistory,

      tasks:
        Array.isArray(raw.tasks) && raw.tasks.length > 0
          ? raw.tasks
          : Catalog.buildTasksForPackage(pkgInfo.packageId, pkgInfo.trackType, pkgInfo.hasHardware),

      logs:
        Array.isArray(raw.logs) && raw.logs.length > 0
          ? raw.logs
          : [{ id: "lg_" + Date.now(), at: nowIso, author: "Hệ thống", text: "📥 Tiếp nhận hồ sơ tiệm Nail vào hệ thống Hậu mãi." }]
    };
  }

  // -------------------- TÍNH TOÁN TÍN HIỆU THÔNG MINH CHO 4 GÓC NHÌN --------------------
  function computeClientSignals(client, nowMs = Date.now()) {
    const DAY = Catalog.DAY_MS;
    const lastUpdMs = Date.parse(client.lastUpdatedAt || client.stageEnteredAt || client.createdAt) || nowMs;
    const stageEntMs = Date.parse(client.stageEnteredAt || client.createdAt) || nowMs;
    const daysSinceUpdate = Math.max(0, Math.floor((nowMs - lastUpdMs) / DAY));
    const daysInStage = Math.max(0, Math.floor((nowMs - stageEntMs) / DAY));

    const isStagnantOrange =
      (client.stage === "onboarding" || client.stage === "setup") && daysSinceUpdate > 3;

    let daysUntilExpiry = null;
    if (client.isPausedPackage && client.pausedRemainingDays !== null && client.pausedRemainingDays !== undefined) {
      daysUntilExpiry = Number(client.pausedRemainingDays);
    } else if (client.expiresAt) {
      const expMs = Date.parse(client.expiresAt);
      if (!Number.isNaN(expMs)) {
        daysUntilExpiry = Math.ceil((expMs - nowMs) / DAY);
      }
    }

    let expiryLevel = "green";
    if (client.isPausedPackage || client.stage === "paused") {
      expiryLevel = "paused";
    } else if (daysUntilExpiry !== null && daysUntilExpiry <= 14) {
      expiryLevel = "red";
    } else if (daysUntilExpiry !== null && daysUntilExpiry <= 30) {
      expiryLevel = "yellow";
    }

    const isExpiringRed =
      !client.isPausedPackage && client.stage === "active" && daysUntilExpiry !== null && daysUntilExpiry <= 14;
    const isExpiring30 =
      !client.isPausedPackage && client.stage === "active" && daysUntilExpiry !== null && daysUntilExpiry <= 30;

    // Support Ticket Signals
    const allTickets = Array.isArray(client.supportTickets) ? client.supportTickets : [];
    const openTickets = allTickets.filter((tk) => tk.status !== "resolved");
    const urgentOpenTickets = openTickets.filter((tk) => tk.priority === "urgent");
    const newOpenTickets = openTickets.filter((tk) => tk.status === "open");
    const hasSupportAlertRed = urgentOpenTickets.length > 0 || newOpenTickets.length > 0;

    // Marketing Signals
    const mktRefMs = Date.parse(client.lastMarketingActivityAt || client.stageEnteredAt || client.createdAt) || nowMs;
    const daysSinceMarketingUpdate = Math.max(0, Math.floor((nowMs - mktRefMs) / DAY));
    const isMarketingStale7d = client.stage === "active" && daysSinceMarketingUpdate > 7;

    const deliverables = Array.isArray(client.deliverables) ? client.deliverables : [];
    let delivTotalPct = 0;
    if (deliverables.length > 0) {
      const sumPct = deliverables.reduce(
        (acc, d) => acc + Math.min(100, Math.round(((Number(d.completed) || 0) / Math.max(1, Number(d.target) || 1)) * 100)),
        0
      );
      delivTotalPct = Math.round(sumPct / deliverables.length);
    }

    const isPaid = client.paymentStatus === "Đã thanh toán";
    const hasMapsLink = Boolean(client.vault && client.vault.googleMapsUrl);
    const docsObj = client.onboardingDocs || {};
    const docsCount = [docsObj.photosAndMenu, docsObj.gbpAccess, docsObj.legalOrForm].filter(Boolean).length;
    const canFastTrackSkip =
      client.stage === "onboarding" && client.trackType === "fast_track" && isPaid;

    const tasks = Array.isArray(client.tasks) ? client.tasks : [];
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) => t.done).length;
    const progressPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    const hasWeeklyMarketingTask = tasks.some((t) => !t.done && (t.isWeekly || t.role === "Marketing"));

    // AM Signals & Health Score (Xanh / Vàng / Đỏ)
    const amRefMs = Date.parse(client.lastAmContactAt || client.createdAt) || nowMs;
    const daysSinceAmContact = Math.max(0, Math.floor((nowMs - amRefMs) / DAY));

    const repRefDate = client.lastReportSentAt || client.startDate || client.createdAt;
    const repMs = Date.parse(repRefDate) || nowMs;
    const daysSinceLastReport = Math.max(0, Math.floor((nowMs - repMs) / DAY));
    const hasPendingReportTask = tasks.some(
      (t) => !t.done && t.role === "AM" && /báo cáo/i.test(t.title || "")
    );
    const isReportDue = client.stage === "active" && (daysSinceLastReport >= 14 || hasPendingReportTask);

    const isUpsellCandidate =
      Boolean(client.upsellPotential) ||
      (client.stage === "active" && (client.trackType === "fast_track" || client.billingCycle === "3 tháng"));

    let autoHealth = "green";
    const healthReasons = [];

    if (urgentOpenTickets.length > 0) {
      autoHealth = "red";
      healthReasons.push("Có " + urgentOpenTickets.length + " phiếu Support Khẩn cấp chưa đóng");
    }
    if (isExpiringRed) {
      autoHealth = "red";
      healthReasons.push(
        daysUntilExpiry < 0
          ? "Đã quá hạn gói " + Math.abs(daysUntilExpiry) + " ngày"
          : "Còn " + daysUntilExpiry + " ngày hết hạn chưa tái ký"
      );
    }

    if (autoHealth !== "red") {
      if (isExpiring30) {
        autoHealth = "yellow";
        healthReasons.push("Còn " + daysUntilExpiry + " ngày hết hạn gói (<30 ngày)");
      }
      if (daysSinceAmContact >= 14 && client.stage === "active") {
        autoHealth = "yellow";
        healthReasons.push("Quá " + daysSinceAmContact + " ngày AM chưa hỏi thăm");
      }
      if (openTickets.length > 0) {
        autoHealth = "yellow";
        healthReasons.push("Đang có " + openTickets.length + " phiếu Support chờ xử lý");
      }
      if (isMarketingStale7d) {
        autoHealth = "yellow";
        healthReasons.push("Quá " + daysSinceMarketingUpdate + " ngày chưa cập nhật Marketing");
      }
      if (isStagnantOrange) {
        autoHealth = "yellow";
        healthReasons.push("Hồ sơ/Setup ngâm " + daysSinceUpdate + " ngày");
      }
    }

    if (healthReasons.length === 0) {
      healthReasons.push("Tiến độ Marketing ổn định, không có sự cố tồn đọng");
    }

    const effectiveHealth =
      client.healthScoreMode === "manual" && ["green", "yellow", "red"].includes(client.manualHealthScore)
        ? client.manualHealthScore
        : autoHealth;

    const ratingGain =
      client.metrics && client.metrics.baselineRating > 0 && client.metrics.currentRating > 0
        ? Number((client.metrics.currentRating - client.metrics.baselineRating).toFixed(1))
        : 0;
    const reviewsGain = client.metrics
      ? Math.max(0, (Number(client.metrics.currentReviews) || 0) - (Number(client.metrics.baselineReviews) || 0))
      : 0;

    return {
      daysSinceUpdate,
      daysInStage,
      isStagnantOrange,
      daysUntilExpiry,
      expiryLevel,
      isExpiringRed,
      isExpiring30,
      openTickets,
      urgentOpenTickets,
      newOpenTickets,
      openTicketsCount: openTickets.length,
      urgentOpenCount: urgentOpenTickets.length,
      hasSupportAlertRed,
      daysSinceMarketingUpdate,
      isMarketingStale7d,
      deliverablesPct: delivTotalPct,
      isPaid,
      hasMapsLink,
      docsCount,
      canFastTrackSkip,
      totalTasks,
      completedTasks,
      progressPct,
      hasWeeklyMarketingTask,
      daysSinceAmContact,
      daysSinceLastReport,
      isReportDue,
      isUpsellCandidate,
      autoHealth,
      effectiveHealth,
      healthReasons,
      ratingGain,
      reviewsGain
    };
  }

  // -------------------- INDEXEDDB + LOCALSTORAGE ENGINE --------------------
  function openIndexedDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error("INDEXEDDB_UNSUPPORTED"));
        return;
      }
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_CLIENTS)) {
          const store = db.createObjectStore(STORE_CLIENTS, { keyPath: "id" });
          store.createIndex("normalizedPhone", "normalizedPhone", { unique: false });
          store.createIndex("external_lead_id", "external_lead_id", { unique: false });
          store.createIndex("stage", "stage", { unique: false });
        }
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = (e) => reject(e.target.error || new Error("IDB_OPEN_FAILED"));
    });
    return dbPromise;
  }

  async function readAllFromStorage() {
    try {
      const db = await openIndexedDB();
      const rows = await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_CLIENTS, "readonly");
        const req = tx.objectStore(STORE_CLIENTS).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
      if (Array.isArray(rows) && rows.length > 0) return rows;
    } catch (_) {}

    try {
      const mirror = localStorage.getItem(LS_MIRROR_KEY);
      if (mirror !== null) {
        const parsed = JSON.parse(mirror);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
    return [];
  }

  function stampAutoSaveNow() {
    lastAutoSavedAt = new Date().toISOString();
    autoSaveCount += 1;
    hasUnsavedChanges = false;
    try { localStorage.setItem(LS_LAST_AUTOSAVE_KEY, lastAutoSavedAt); } catch (_) {}
  }

  async function writeLocalOnly(clientsList) {
    memoryClients = clientsList;
    try { localStorage.setItem(LS_MIRROR_KEY, JSON.stringify(clientsList)); } catch (_) {}
    try {
      const db = await openIndexedDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_CLIENTS, "readwrite");
        const store = tx.objectStore(STORE_CLIENTS);
        store.clear();
        for (const c of clientsList) store.put(c);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (_) {}

    publishReverseStatusMapToSharedStorage(clientsList);
    stampAutoSaveNow();
  }

  async function saveSingleClientEverywhere(client, skipRemotePush = false) {
    const clean = sanitizeClientRecord(client);
    const idx = memoryClients.findIndex((c) => c.id === clean.id);
    if (idx >= 0) {
      memoryClients = [...memoryClients.slice(0, idx), clean, ...memoryClients.slice(idx + 1)];
    } else {
      memoryClients = [clean, ...memoryClients];
    }

    try { localStorage.setItem(LS_MIRROR_KEY, JSON.stringify(memoryClients)); } catch (_) {}
    try {
      const db = await openIndexedDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_CLIENTS, "readwrite");
        tx.objectStore(STORE_CLIENTS).put(clean);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (_) {}

    publishReverseStatusMapToSharedStorage(memoryClients);
    stampAutoSaveNow();

    if (!skipRemotePush) {
      broadcastSyncEvent({ type: "client_upserted", clientId: clean.id });
      queueClientUpsertDelta(clean);
      flushPendingDeltaToServer();
      pushSingleClientToFirebase(clean);
      pushReverseStatusToColdCall(clean);
    }
    return clean;
  }

  // -------------------- KẾT NỐI HOSTINGER PHP (api.php) & ONLINE RELAY --------------------
  function getFulfillmentSyncEndpoint(queryStr) {
    if (activeApiType === "php") {
      const basePhp = activeServerBase ? activeServerBase + "/api.php?action=fulfillment_sync" : "api.php?action=fulfillment_sync";
      return queryStr ? basePhp + "&" + queryStr : basePhp;
    }
    const basePs = (activeServerBase || "") + "/api/fulfillment-sync";
    return queryStr ? basePs + "?" + queryStr : basePs;
  }

  function getFulfillmentReverseEndpoint() {
    if (activeApiType === "php") {
      return activeServerBase ? activeServerBase + "/api.php?action=fulfillment_reverse" : "api.php?action=fulfillment_reverse";
    }
    return (activeServerBase || "") + "/api/fulfillment-reverse";
  }

  function getSalesSyncEndpoint() {
    if (activeApiType === "php") {
      return activeServerBase ? activeServerBase + "/api.php?action=sync&since=0" : "api.php?action=sync&since=0";
    }
    return (activeServerBase || "") + "/api/online-sync?since=0";
  }

  async function fetchLiveRelayUrlsFromGithub() {
    const found = [];
    try {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const t = ctrl ? setTimeout(() => ctrl.abort(), 3200) : null;
      const res = await fetch(GH_LIVE_RELAY_API, { cache: "no-store", signal: ctrl ? ctrl.signal : undefined });
      if (t) clearTimeout(t);
      if (res.ok) {
        const meta = await res.json();
        if (meta && meta.content) {
          const decoded = JSON.parse(atob(String(meta.content).replace(/\s/g, "")));
          if (decoded && decoded.relayUrl && /^https?:\/\//i.test(decoded.relayUrl)) {
            found.push(decoded.relayUrl.trim().replace(/\/+$/, ""));
          }
        }
      }
    } catch (_) {}

    try {
      const ctrl2 = typeof AbortController !== "undefined" ? new AbortController() : null;
      const t2 = ctrl2 ? setTimeout(() => ctrl2.abort(), 2500) : null;
      const r2 = await fetch(GH_LIVE_RELAY_RAW + "?t=" + Date.now(), { cache: "no-store", signal: ctrl2 ? ctrl2.signal : undefined });
      if (t2) clearTimeout(t2);
      if (r2.ok) {
        const d2 = await r2.json();
        if (d2 && d2.relayUrl && /^https?:\/\//i.test(d2.relayUrl)) {
          found.push(d2.relayUrl.trim().replace(/\/+$/, ""));
        }
      }
    } catch (_) {}
    return found;
  }

  async function tryFetchPingJson(pingUrl, timeoutMs) {
    try {
      if (window.SimpleCRMPinGate && typeof window.SimpleCRMPinGate.waitUntilUnlocked === "function") {
        await window.SimpleCRMPinGate.waitUntilUnlocked();
      }
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || 3500) : null;
      const res = await fetch(pingUrl, { cache: "no-store", signal: ctrl ? ctrl.signal : undefined });
      if (timer) clearTimeout(timer);
      if (res.ok && (res.headers.get("content-type") || "").includes("application/json")) {
        const info = await res.json();
        if (info && info.ok) return info;
      }
    } catch (_) {}
    return null;
  }

  async function probeFulfillmentEndpoint(baseCandidate, timeoutMs) {
    const clean = String(baseCandidate || "").trim().replace(/\/+$/, "");
    const isLocalOrTunnel =
      clean.includes("127.0.0.1") ||
      clean.includes("localhost") ||
      clean.includes(".trycloudflare.com");

    if (!isLocalOrTunnel) {
      const phpUrl = clean ? clean + "/api.php?action=ping" : "api.php?action=ping";
      const phpInfo = await tryFetchPingJson(phpUrl, timeoutMs || 3500);
      if (phpInfo) return { base: clean, apiType: "php", info: phpInfo };
    }

    const psUrl = clean ? clean + "/api/ping" : "/api/ping";
    const psInfo = await tryFetchPingJson(psUrl, timeoutMs || 3500);
    if (psInfo) return { base: clean, apiType: psInfo.mode === "server_php" ? "php" : "ps", info: psInfo };
    return null;
  }

  function updateOnlineSyncBadge(stateStr, labelStr) {
    onlineSyncState = stateStr;
    onlineSyncLabel = labelStr;
    notifySubscribers({ type: "sync_status_changed", state: stateStr, label: labelStr });
  }

  async function discoverAndSyncOnlineServer(forceReprobe = false) {
    if (!forceReprobe && hasActiveServer) {
      await syncWithOnlineServer(false);
      return activeServerBase;
    }

    updateOnlineSyncBadge(
      fbAttached ? "online" : "connecting",
      fbAttached ? "Firebase Cloud Live" : "Đang kết nối Server Online..."
    );

    const isGithubPages = (window.location.hostname || "").endsWith("github.io");
    const isHttpSameOrigin = window.location.protocol.startsWith("http") && !isGithubPages;

    let connected = null;
    if (isHttpSameOrigin) {
      connected = await probeFulfillmentEndpoint("", 3500);
    }

    if (!connected) {
      const urlParams = new URLSearchParams(window.location.search);
      const paramRelay = (urlParams.get("relay") || "").trim().replace(/\/+$/, "");
      const savedRelay = (localStorage.getItem(LS_SHARED_RELAY_URL) || bridgeConfig.relayServerUrl || "").trim().replace(/\/+$/, "");
      const ghRelays = await fetchLiveRelayUrlsFromGithub();

      const candidates = [];
      if (paramRelay) candidates.push(paramRelay);
      if (!window.location.protocol.startsWith("https:")) candidates.push("http://127.0.0.1:8895");
      if (savedRelay && !candidates.includes(savedRelay)) candidates.push(savedRelay);
      for (const gr of ghRelays) {
        if (!candidates.includes(gr)) candidates.push(gr);
      }
      if (!window.location.protocol.startsWith("https:")) candidates.push("http://127.0.0.1:8896");

      for (const cand of candidates) {
        if (cand !== "" && !/^https?:\/\//i.test(cand)) continue;
        const isLocalLoopback = cand.includes("127.0.0.1") || cand.includes("localhost");
        const hit = await probeFulfillmentEndpoint(cand, isLocalLoopback ? 1300 : 4000);
        if (hit) {
          connected = hit;
          break;
        }
      }
    }

    if (connected) {
      activeServerBase = connected.base;
      hasActiveServer = true;
      activeApiType = connected.apiType || "ps";
      consecutiveSyncFailures = 0;

      const isTunnel = activeServerBase.startsWith("https://");
      updateOnlineSyncBadge(
        "online",
        activeApiType === "php"
          ? "Hostinger Realtime 24/7"
          : fbAttached
          ? "Cloud + Server Realtime"
          : isTunnel
          ? "Online Realtime Live"
          : "Server Đồng Bộ Live"
      );

      await syncWithOnlineServer(true);
      pullMessageTemplatesFromServer();
      startOnlinePollingLoop();
      return activeServerBase;
    }

    activeServerBase = "";
    hasActiveServer = false;
    activeApiType = "none";
    updateOnlineSyncBadge(fbAttached ? "online" : "local", fbAttached ? "Firebase Cloud Live" : "Lưu cục bộ (IndexedDB)");
    startOnlinePollingLoop();
    return "";
  }

  function mergeTwoClientRecords(localC, remoteC) {
    if (!localC) return sanitizeClientRecord(remoteC);
    if (!remoteC) return sanitizeClientRecord(localC);

    const lTime = localC.lastUpdatedAt || "";
    const rTime = remoteC.lastUpdatedAt || "";
    const newer = rTime >= lTime ? remoteC : localC;
    const older = rTime >= lTime ? localC : remoteC;

    const mergeById = (arrA, arrB) => {
      const map = new Map();
      for (const it of [...(arrA || []), ...(arrB || [])]) {
        if (it && it.id && !map.has(it.id)) map.set(it.id, it);
      }
      return Array.from(map.values()).sort((a, b) =>
        String(b.at || b.createdAt || "").localeCompare(String(a.at || a.createdAt || ""))
      );
    };

    return sanitizeClientRecord({
      ...older,
      ...newer,
      logs: mergeById(newer.logs, older.logs),
      dateAdjustmentLogs: mergeById(newer.dateAdjustmentLogs, older.dateAdjustmentLogs),
      marketingLogs: mergeById(newer.marketingLogs, older.marketingLogs),
      supportTickets: mergeById(newer.supportTickets, older.supportTickets),
      subscriptionHistory: mergeById(newer.subscriptionHistory, older.subscriptionHistory)
    });
  }

  async function flushPendingDeltaToServer() {
    if (!hasActiveServer) return false;
    const syncUrl = getFulfillmentSyncEndpoint("");
    const upsertList = Object.values(pendingDelta.upserts || {});
    const deletedList = Object.keys(pendingDelta.deletedIds || {});
    const wantClear = Boolean(pendingDelta.clearAllRequested);

    if (!wantClear && upsertList.length === 0 && deletedList.length === 0) return true;

    try {
      const bodyPayload = wantClear
        ? { action: "clear_all" }
        : { action: "push", upserts: upsertList, deletedIds: deletedList };

      const res = await fetch(syncUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload)
      });

      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) {
          if (wantClear) {
            pendingDelta = { upserts: {}, deletedIds: {}, clearAllRequested: false };
          } else {
            for (const item of upsertList) {
              const cur = pendingDelta.upserts[item.id];
              if (cur && cur.lastUpdatedAt === item.lastUpdatedAt) delete pendingDelta.upserts[item.id];
            }
            for (const did of deletedList) delete pendingDelta.deletedIds[did];
          }
          savePendingDelta();
          if (typeof data.revision === "number") lastKnownFulfillRev = Math.max(lastKnownFulfillRev, data.revision);
          consecutiveSyncFailures = 0;
          return true;
        }
      }
    } catch (_) {
      consecutiveSyncFailures += 1;
    }
    return false;
  }

  async function syncWithOnlineServer(forceFullPull = false) {
    if (isPullingOrPushing || !hasActiveServer) return { synced: false };

    isPullingOrPushing = true;
    try {
      await flushPendingDeltaToServer();

      const sinceRev = forceFullPull ? 0 : lastKnownFulfillRev;
      const salesSince = forceFullPull ? 0 : lastKnownSalesRev;
      const deltaPart = !forceFullPull && sinceRev > 0 ? "&delta=1" : "";
      const url = getFulfillmentSyncEndpoint("since=" + sinceRev + "&salesSince=" + salesSince + deltaPart + "&t=" + Date.now());

      if (window.SimpleCRMPinGate && typeof window.SimpleCRMPinGate.waitUntilUnlocked === "function") {
        await window.SimpleCRMPinGate.waitUntilUnlocked();
      }
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 5500) : null;
      const res = await fetch(url, { cache: "no-store", signal: ctrl ? ctrl.signal : undefined });
      if (timer) clearTimeout(timer);

      if (!res.ok) {
        consecutiveSyncFailures += 1;
        if (consecutiveSyncFailures >= 2) {
          activeServerBase = "";
          hasActiveServer = false;
          updateOnlineSyncBadge("connecting", "Đang kết nối lại...");
        }
        return { synced: false };
      }

      consecutiveSyncFailures = 0;
      const payload = await res.json();
      if (!payload || !payload.ok) return { synced: false };

      if (typeof payload.revision === "number") lastKnownFulfillRev = payload.revision;
      if (typeof payload.salesRevision === "number") lastKnownSalesRev = payload.salesRevision;
      if (payload.upToDate && !forceFullPull) return { synced: true, upToDate: true };

      const remoteClientsObj = payload.clients || {};
      const remoteDeletedObj = payload.deletedIds || {};
      const remoteWonLeads = Array.isArray(payload.wonLeads) ? payload.wonLeads : [];
      const samplePurged = Boolean(localStorage.getItem(LS_V2_SAMPLE_PURGED));

      const localMap = new Map(memoryClients.map((c) => [c.id, c]));
      let localChanged = false;
      const localOnlyToUpload = [];

      for (const delId of Object.keys(remoteDeletedObj)) {
        if (localMap.has(delId)) {
          const localItem = localMap.get(delId);
          const delTime = remoteDeletedObj[delId] || "";
          if (!delTime || (localItem.lastUpdatedAt || "") <= delTime) {
            localMap.delete(delId);
            localChanged = true;
          }
        }
      }

      for (const cid of Object.keys(remoteClientsObj)) {
        if (remoteDeletedObj[cid]) continue;
        const rRaw = remoteClientsObj[cid];
        if (!rRaw || !rRaw.id || isOldV1DemoRecord(rRaw)) continue;
        if (samplePurged && rRaw.isSampleData) continue;
        if (pendingDelta.deletedIds[cid]) continue;

        const existingLocal = localMap.get(cid);
        if (!existingLocal) {
          localMap.set(cid, sanitizeClientRecord(rRaw));
          localChanged = true;
        } else if ((rRaw.lastUpdatedAt || "") > (existingLocal.lastUpdatedAt || "")) {
          localMap.set(cid, mergeTwoClientRecords(existingLocal, rRaw));
          localChanged = true;
        }
      }

      if (!payload.isDelta) {
        for (const [lid, lClient] of localMap.entries()) {
          if (!remoteClientsObj[lid] && !remoteDeletedObj[lid] && !isOldV1DemoRecord(lClient)) {
            localOnlyToUpload.push(lClient);
          }
        }
      }

      if (localChanged) await writeLocalOnly(Array.from(localMap.values()));

      if (localOnlyToUpload.length > 0) {
        for (const item of localOnlyToUpload) queueClientUpsertDelta(item);
        await flushPendingDeltaToServer();
      }

      let importedWonCount = 0;
      for (const wLead of remoteWonLeads) {
        if (!wLead || wLead.isDemo || isOldV1DemoRecord(wLead)) continue;
        const normP = Catalog.normalizeUSPhone(wLead.phone);
        const extId = String(wLead.id || "").trim();
        if (isExternalLeadDismissed(extId, normP)) continue;

        const existsInBoard = memoryClients.some(
          (c) => (extId && c.external_lead_id === extId) || (normP && normP.length === 10 && c.normalizedPhone === normP)
        );
        if (!existsInBoard) {
          const r = await receiveClosedDeal(convertColdCallLeadToPayload(wLead), {
            source: "broadcast_bridge",
            silent: true
          });
          if (r.action === "created") importedWonCount += 1;
        }
      }

      if (localChanged || importedWonCount > 0) {
        notifySubscribers({
          type: "remote_online_synced",
          total: memoryClients.length,
          importedWonCount
        });
      }

      if (activeApiType === "ps" && (activeServerBase.includes("8896") || (!activeServerBase && window.location.port === "8896"))) {
        await pullWebhookQueueFromLocal8896();
      }

      return { synced: true, totalClients: memoryClients.length, importedWonCount };
    } catch (_) {
      return { synced: false };
    } finally {
      isPullingOrPushing = false;
    }
  }

  function startOnlinePollingLoop() {
    if (onlinePollTimer) clearInterval(onlinePollTimer);
    onlinePollTimer = setInterval(async () => {
      if (hasActiveServer) await syncWithOnlineServer(false);
      else await discoverAndSyncOnlineServer(true);
    }, ONLINE_POLL_INTERVAL_MS);
  }

  async function pullWebhookQueueFromLocal8896() {
    try {
      const base = activeServerBase.includes("8896") ? activeServerBase : "";
      const res = await fetch(base + "/api/webhook/consume", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data && Array.isArray(data.deals) && data.deals.length > 0) {
        for (const dealPayload of data.deals) {
          await receiveClosedDeal(dealPayload, { source: "http_webhook" });
        }
      }
    } catch (_) {}
  }

  // -------------------- AUTO-SAVE 10 GIÂY / LẦN --------------------
  function registerDraftAutoSave(fn) {
    draftFlushCallbacks.add(fn);
    return () => draftFlushCallbacks.delete(fn);
  }

  function markDirty() {
    hasUnsavedChanges = true;
  }

  async function runAutoSaveNow(reason = "interval_10s") {
    if (isAutoSaving) return getAutoSaveState();
    isAutoSaving = true;
    notifySubscribers({ type: "autosave_started", reason });
    try {
      for (const flushFn of draftFlushCallbacks) {
        try { await flushFn(reason); } catch (_) {}
      }
      await writeLocalOnly(memoryClients);
      if (hasActiveServer) await syncWithOnlineServer(reason === "manual_click");
      else await discoverAndSyncOnlineServer(true);
      if (fbAttached && fbRoomRef && !isApplyingRemote && memoryClients.length > 0) {
        await pushAllClientsToFirebase(memoryClients);
      }
      await syncClosedWonFromColdCall({ silent: true });
      stampAutoSaveNow();
    } finally {
      isAutoSaving = false;
      notifySubscribers({
        type: "autosave_completed",
        reason,
        savedAt: lastAutoSavedAt,
        count: autoSaveCount
      });
    }
    return getAutoSaveState();
  }

  function startAutoSaveLoop() {
    if (autoSaveTimer) clearInterval(autoSaveTimer);
    autoSaveTimer = setInterval(() => { runAutoSaveNow("interval_10s"); }, AUTOSAVE_INTERVAL_MS);

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        try {
          for (const flushFn of draftFlushCallbacks) flushFn("visibility_hidden");
          localStorage.setItem(LS_MIRROR_KEY, JSON.stringify(memoryClients));
          flushPendingDeltaToServer();
          stampAutoSaveNow();
        } catch (_) {}
      } else if (document.visibilityState === "visible") {
        syncWithOnlineServer(false);
      }
    });

    window.addEventListener("beforeunload", () => {
      try {
        for (const flushFn of draftFlushCallbacks) flushFn("before_unload");
        localStorage.setItem(LS_MIRROR_KEY, JSON.stringify(memoryClients));
      } catch (_) {}
    });
  }

  function getAutoSaveState() {
    return {
      intervalSeconds: AUTOSAVE_INTERVAL_MS / 1000,
      isAutoSaving,
      hasUnsavedChanges,
      lastAutoSavedAt,
      autoSaveCount
    };
  }

  // -------------------- ĐỒNG BỘ NGƯỢC VỀ CRM SALE COLD CALL --------------------
  function buildReverseSnapshot(client) {
    const sig = computeClientSignals(client);
    const stageLabels = {
      onboarding: "1. Chờ kích hoạt",
      setup: "2. Đang cài đặt",
      active: "3. Đang vận hành",
      paused: "Tạm dừng / Ngừng DV"
    };
    return {
      fulfillmentId: client.id,
      external_lead_id: client.external_lead_id || "",
      normalizedPhone: client.normalizedPhone || "",
      salonName: client.salonName,
      ownerName: client.ownerName,
      email: client.email || "",
      address: client.address || "",
      stateCode: client.stateCode || "",
      dealPackage: client.packageName,
      dealValue: client.dealValue,
      lifetimeValue: client.lifetimeValue || client.dealValue,
      billingCycle: client.billingCycle,
      paymentStatus: client.paymentStatus,
      trackType: client.trackType,
      stage: client.stage,
      stageLabel: stageLabels[client.stage] || client.stage,
      completedTasks: sig.completedTasks,
      totalTasks: sig.totalTasks,
      progressPct: sig.progressPct,
      currentRating: client.metrics.currentRating || 0,
      currentReviews: client.metrics.currentReviews || 0,
      shippingStatus: client.hasHardware ? (client.vault.shippingStatus || "Chờ gửi") : "",
      trackingNumber: client.vault.trackingNumber || "",
      daysUntilExpiry: sig.daysUntilExpiry,
      isStagnantOrange: sig.isStagnantOrange,
      isExpiringRed: sig.isExpiringRed,
      openTicketsCount: sig.openTicketsCount,
      urgentOpenCount: sig.urgentOpenCount,
      healthScore: sig.effectiveHealth,
      updatedAt: client.lastUpdatedAt || new Date().toISOString()
    };
  }

  function publishReverseStatusMapToSharedStorage(clientsList) {
    try {
      const map = {};
      for (const c of clientsList) {
        if (c.isSampleData) continue;
        const snap = buildReverseSnapshot(c);
        if (c.normalizedPhone) map["phone:" + c.normalizedPhone] = snap;
        if (c.external_lead_id) map["id:" + c.external_lead_id] = snap;
      }
      localStorage.setItem(LS_FULFILLMENT_STATUS_MAP, JSON.stringify(map));
    } catch (_) {}
  }

  async function pushReverseStatusToColdCall(client) {
    if (!bridgeConfig.autoReverseSyncToSale || isApplyingRemote || client.isSampleData) return;
    const snap = buildReverseSnapshot(client);

    if (bridgeChannel) {
      try { bridgeChannel.postMessage({ type: "FULFILLMENT_STATUS_UPDATED", snapshot: snap }); } catch (_) {}
    }

    if (hasActiveServer && client.external_lead_id) {
      try {
        await fetch(getFulfillmentReverseEndpoint(), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(snap)
        });
      } catch (_) {}
    }
  }

  // -------------------- ĐỒNG BỘ XUÔI TỪ CRM SALE COLD CALL --------------------
  function convertColdCallLeadToPayload(lead) {
    const tagsText = Array.isArray(lead.tags) && lead.tags.length > 0
      ? "Đặc điểm khách: " + lead.tags.join(", ") + "."
      : "";
    const recentLogs = Array.isArray(lead.callLogs)
      ? lead.callLogs.slice(0, 3).map((lg) => (lg.by ? "[" + lg.by + "] " : "") + (lg.note || "")).filter(Boolean).join("\n")
      : "";
    const combinedNotes = [lead.handoverNote || "", tagsText, recentLogs].filter((s) => String(s || "").trim() !== "").join("\n");

    return {
      external_lead_id: lead.id || lead.leadId || "",
      salonName: lead.salonName || ("Tiệm Nail " + (lead.phone || "")),
      ownerName: lead.ownerName || "Chủ tiệm",
      mobilePhone: lead.phone || lead.formattedPhone || "",
      phone: lead.phone || lead.formattedPhone || "",
      salonPhone: lead.salonPhone || "",
      email: lead.email || "",
      tableCount: Number(lead.tableCount) || 12,
      address: lead.address || lead.region || "",
      stateCode: lead.stateCode || "",
      preferredLanguage: lead.preferredLanguage || "Tiếng Việt",
      salesRep: lead.assignedTo || lead.updatedBy || "Leon",
      salesHandoverNotes: combinedNotes || "Khách chốt đơn từ CRM Sale Cold Call chuyển sang.",
      packageName: lead.dealPackage || "Gói Tăng 50 Google Maps Reviews 5★",
      dealValue: Number(lead.dealValue) || 299,
      billingCycle: lead.billingCycle || "",
      paymentStatus: lead.paymentStatus || "Đã thanh toán",
      googleMapsUrl: lead.googleMapsUrl || ""
    };
  }

  async function syncClosedWonFromColdCall(options = {}) {
    const silent = Boolean(options.silent);
    if (!silent) {
      if (hasActiveServer) await syncWithOnlineServer(true);
      else await discoverAndSyncOnlineServer(true);
    }

    const collectedWonLeads = new Map();

    try {
      const rawOutbox = localStorage.getItem(LS_WON_OUTBOX_KEY);
      if (rawOutbox) {
        const parsed = JSON.parse(rawOutbox);
        const list = Array.isArray(parsed) ? parsed : Object.values(parsed || {});
        for (const item of list) {
          if (item && (item.phone || item.mobilePhone || item.salonName)) {
            const key = item.id || item.external_lead_id || Catalog.normalizeUSPhone(item.mobilePhone || item.phone);
            if (key) collectedWonLeads.set(key, item);
          }
        }
      }
    } catch (_) {}

    if (window.indexedDB) {
      for (const dbName of COLDCALL_IDB_NAMES) {
        try {
          const dbs = window.indexedDB.databases ? await window.indexedDB.databases() : [{ name: dbName }];
          if (!dbs.some((d) => d && d.name === dbName)) continue;
          const db = await new Promise((resolve, reject) => {
            const req = window.indexedDB.open(dbName);
            req.onsuccess = (e) => resolve(e.target.result);
            req.onerror = () => reject(req.error);
          });
          if (db.objectStoreNames.contains("leads")) {
            const wonRows = await new Promise((resolve) => {
              const tx = db.transaction("leads", "readonly");
              const store = tx.objectStore("leads");
              const allReq = store.getAll();
              allReq.onsuccess = () => resolve((allReq.result || []).filter((r) => r && r.status === "won"));
              allReq.onerror = () => resolve([]);
            });
            for (const w of wonRows) {
              if (w && !w.isDemo) collectedWonLeads.set(w.id || Catalog.normalizeUSPhone(w.phone), w);
            }
          }
          db.close();
        } catch (_) {}
      }
    }

    if (hasActiveServer) {
      try {
        const res = await fetch(getSalesSyncEndpoint(), { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          const leadsObj = (data && data.leads) || {};
          for (const k of Object.keys(leadsObj)) {
            const l = leadsObj[k];
            if (l && l.status === "won" && !l.isDemo) collectedWonLeads.set(l.id || k, l);
          }
        }
      } catch (_) {}
    }

    let created = 0;
    let merged = 0;

    for (const rawLead of collectedWonLeads.values()) {
      if (isOldV1DemoRecord(rawLead)) continue;
      const payload = rawLead.packageName && rawLead.salesHandoverNotes ? rawLead : convertColdCallLeadToPayload(rawLead);
      const normPhone = Catalog.normalizeUSPhone(payload.mobilePhone || payload.phone);
      const extId = String(payload.external_lead_id || "").trim();
      if (silent && isExternalLeadDismissed(extId, normPhone)) continue;

      const alreadyExists = memoryClients.some(
        (c) => (extId && c.external_lead_id === extId) || (normPhone && normPhone.length === 10 && c.normalizedPhone === normPhone)
      );

      if (!alreadyExists) {
        const r = await receiveClosedDeal(payload, { source: "broadcast_bridge", silent: true });
        if (r.action === "created") created++;
      } else if (!silent) {
        const r = await receiveClosedDeal(payload, { source: "broadcast_bridge", duplicateStrategy: "merge", silent: true });
        if (r.action === "merged") merged++;
      }
    }

    if (created > 0 || merged > 0) notifySubscribers({ type: "coldcall_bulk_synced", created, merged });
    return {
      foundWon: collectedWonLeads.size,
      totalClients: memoryClients.length,
      created,
      merged,
      onlineConnected: Boolean(hasActiveServer || fbAttached)
    };
  }

  // -------------------- FIREBASE REALTIME WEBSOCKET --------------------
  function detachFirebaseRealtimeRoom() {
    if (fbRoomRef && fbAttached) {
      try {
        fbRoomRef.child("fulfillment_clients").off();
        fbRoomRef.child("fulfillment_deleted").off();
      } catch (_) {}
    }
    fbAttached = false;
  }

  function connectFirebaseRealtimeRoom() {
    if (!window.firebase || !window.firebase.database || !bridgeConfig.firebaseDbUrl) return false;
    try {
      detachFirebaseRealtimeRoom();
      const cleanUrl = bridgeConfig.firebaseDbUrl.trim().replace(/\/+$/, "");
      const room = (bridgeConfig.firebaseRoom || "nailflow-7445-main").trim();
      const appName = "fulfillment_" + btoa(cleanUrl).replace(/[^a-zA-Z0-9]/g, "").slice(0, 14);
      const existingApp = window.firebase.apps.find((a) => a.name === appName);
      fbApp = existingApp || window.firebase.initializeApp({ databaseURL: cleanUrl }, appName);
      fbDb = fbApp.database();
      fbRoomRef = fbDb.ref("nailflow_rooms/" + room);

      fbRoomRef.child("fulfillment_clients").on("value", async (snap) => {
        const val = snap.val();
        if (!val) return;
        const samplePurged = Boolean(localStorage.getItem(LS_V2_SAMPLE_PURGED));
        const remoteList = Object.values(val)
          .filter((x) => x && x.id && !isOldV1DemoRecord(x) && !(samplePurged && x.isSampleData))
          .map(sanitizeClientRecord);

        const localMap = new Map(memoryClients.map((c) => [c.id, c]));
        let changed = false;
        for (const rClient of remoteList) {
          if (pendingDelta.deletedIds[rClient.id]) continue;
          const lClient = localMap.get(rClient.id);
          if (!lClient || (rClient.lastUpdatedAt || "") > (lClient.lastUpdatedAt || "")) {
            localMap.set(rClient.id, mergeTwoClientRecords(lClient, rClient));
            changed = true;
          }
        }
        if (changed) {
          isApplyingRemote = true;
          await writeLocalOnly(Array.from(localMap.values()));
          isApplyingRemote = false;
          notifySubscribers({ type: "firebase_realtime_sync" });
        }
      });

      fbAttached = true;
      return true;
    } catch (_) {
      fbAttached = false;
      return false;
    }
  }

  async function pushSingleClientToFirebase(client) {
    if (!fbAttached || !fbRoomRef || isApplyingRemote || !client) return;
    try { await fbRoomRef.child("fulfillment_clients").child(client.id).set(client); } catch (_) {}
  }

  async function pushAllClientsToFirebase(clientsList) {
    if (!fbAttached || !fbRoomRef || isApplyingRemote) return;
    try {
      const mapObj = {};
      for (const c of clientsList) mapObj[c.id] = c;
      await fbRoomRef.child("fulfillment_clients").update(mapObj);
    } catch (_) {}
  }

  function setupRealtimeChannels() {
    if (typeof window.BroadcastChannel === "function") {
      syncChannel = new BroadcastChannel("nail_fulfillment_crm_sync_v2");
      syncChannel.onmessage = async () => {
        const fresh = await readAllFromStorage();
        memoryClients = fresh.map(sanitizeClientRecord);
        notifySubscribers({ type: "cross_tab_sync" });
      };

      bridgeChannel = new BroadcastChannel("simple_crm_bridge_v1");
      bridgeChannel.onmessage = async (event) => {
        if (!bridgeConfig.autoAcceptColdCallBroadcast) return;
        const msg = event.data;
        if (!msg) return;
        if ((msg.type === "CLOSED_WON_DEAL" || msg.type === "NAIL_CRM_CLOSED_DEAL") && msg.payload) {
          await receiveClosedDeal(msg.payload, { source: "broadcast_bridge" });
        }
      };
    }

    window.addEventListener("message", async (event) => {
      const data = event.data;
      if (data && data.type === "NAIL_CRM_CLOSED_DEAL" && data.payload) {
        await receiveClosedDeal(data.payload, { source: "postmessage_bridge" });
      }
    });

    if (bridgeConfig.firebaseDbUrl) connectFirebaseRealtimeRoom();
    discoverAndSyncOnlineServer(true);
    syncClosedWonFromColdCall({ silent: true });
    startAutoSaveLoop();
  }

  function broadcastSyncEvent(meta) {
    if (syncChannel) {
      try { syncChannel.postMessage(meta); } catch (_) {}
    }
  }

  function notifySubscribers(meta = {}) {
    const snapshot = [...memoryClients];
    for (const fn of subscribers) {
      try { fn(snapshot, meta); } catch (e) { console.error(e); }
    }
  }

  // ==========================================================================
  // CÁC HÀM NGHIỆP VỤ CHUẨN (PUBLIC DATASERVICE API LAYER)
  // ==========================================================================

  // 1. TIẾP NHẬN DEAL MỚI (Hàm cổng chờ chuẩn receiveClosedDeal)
  async function receiveClosedDeal(payload, options = {}) {
    if (!payload || typeof payload !== "object") {
      throw new Error("Payload tiếp nhận không hợp lệ.");
    }
    const sourceKey = options.source || "manual_intake";
    if (sourceKey !== "manual_intake" && isOldV1DemoRecord(payload)) {
      return { action: "skipped", client: null };
    }

    const sourceLabelMap = {
      manual_intake: "Nhập nhanh Deal mới",
      mock_webhook: "Giả lập App Cold Call",
      http_webhook: "Webhook Cold Call",
      broadcast_bridge: "Đồng bộ từ CRM Sale",
      postmessage_bridge: "Bridge App Cold Call",
      import_file: "Import File dữ liệu"
    };
    const sourceLabel = sourceLabelMap[sourceKey] || "Cổng tiếp nhận";
    const duplicateStrategy = options.duplicateStrategy || "merge";
    const silent = Boolean(options.silent);

    const rawExtId = String(
      payload.external_lead_id ||
      payload.leadId ||
      payload.externalId ||
      (sourceKey !== "manual_intake" && payload.id && !String(payload.id).startsWith("client_") ? payload.id : "") ||
      ""
    ).trim();

    const rawMobile =
      payload.mobilePhone ||
      payload.phone ||
      payload.normalizedPhone ||
      payload["Số Di động"] ||
      payload["Số điện thoại"] ||
      "";
    const rawLandline = payload.salonPhone || payload["Số Bàn tiệm"] || "";
    const normPhone = Catalog.normalizeUSPhone(rawMobile || rawLandline);

    const existingIdx = memoryClients.findIndex((c) => {
      if (rawExtId && c.external_lead_id && c.external_lead_id.toLowerCase() === rawExtId.toLowerCase()) return true;
      if (normPhone && normPhone.length === 10 && c.normalizedPhone === normPhone) return true;
      return false;
    });

    const pkgInfo = Catalog.matchPackageAndTrack(
      payload.packageId || payload.packageName || payload.dealPackage,
      payload.billingCycle,
      payload.trackType,
      payload.hasHardware,
      payload.dealValue
    );

    const dealVal =
      payload.dealValue !== undefined && payload.dealValue !== ""
        ? Math.max(0, Number(String(payload.dealValue).replace(/[^0-9.-]/g, "")) || 0)
        : pkgInfo.defaultPrice;

    const nowIso = new Date().toISOString();

    if (existingIdx >= 0) {
      const existing = memoryClients[existingIdx];
      if (duplicateStrategy === "skip") {
        return { action: "skipped", client: existing };
      }

      const merged = sanitizeClientRecord({
        ...existing,
        external_lead_id: rawExtId || existing.external_lead_id,
        salonName: payload.salonName || existing.salonName,
        ownerName: payload.ownerName || existing.ownerName,
        mobilePhone: rawMobile ? Catalog.formatUSPhone(rawMobile) : existing.mobilePhone,
        phone: rawMobile ? Catalog.formatUSPhone(rawMobile) : existing.phone,
        salonPhone: rawLandline ? Catalog.formatUSPhone(rawLandline) : existing.salonPhone,
        email: payload.email || existing.email,
        address: payload.address || existing.address,
        stateCode: payload.stateCode || existing.stateCode,
        paymentStatus: payload.paymentStatus === "Đã thanh toán" ? "Đã thanh toán" : existing.paymentStatus,
        vault: {
          ...existing.vault,
          googleMapsUrl: payload.googleMapsUrl || (payload.vault && payload.vault.googleMapsUrl) || existing.vault.googleMapsUrl
        },
        lastUpdatedAt: nowIso,
        logs: [
          {
            id: "lg_" + Date.now(),
            at: nowIso,
            author: sourceLabel,
            text: "🔄 Đồng bộ gộp thông tin từ " + sourceLabel + " (Chống trùng SĐT / Mã Lead): Gói \"" + pkgInfo.packageName + "\" ($" + dealVal.toLocaleString("en-US") + ")."
          },
          ...(existing.logs || [])
        ]
      });

      await saveSingleClientEverywhere(merged);
      if (!silent) notifySubscribers({ type: "deal_merged", clientId: merged.id, source: sourceKey });
      return { action: "merged", client: merged };
    }

    const stateCode = (payload.stateCode || Catalog.inferStateFromPhone(normPhone) || "CA").toUpperCase();
    const tzInfo = Catalog.getTimezoneByState(stateCode);
    const startDate = payload.startDate || nowIso;
    const expiresAt =
      payload.expiresAt ||
      Catalog.calculateExpiryDateISO(startDate, pkgInfo.billingCycle, pkgInfo.durationDays);

    const newClient = sanitizeClientRecord({
      id: "client_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      isSampleData: false,
      external_lead_id: rawExtId,
      salonName: payload.salonName || ("Tiệm Nail " + Catalog.formatUSPhone(normPhone)),
      ownerName: payload.ownerName || "Chủ tiệm",
      mobilePhone: Catalog.formatUSPhone(rawMobile || normPhone),
      phone: Catalog.formatUSPhone(rawMobile || normPhone),
      salonPhone: rawLandline ? Catalog.formatUSPhone(rawLandline) : "",
      normalizedPhone: normPhone,
      email: payload.email || "",
      tableCount: Number(payload.tableCount) || 12,
      address: payload.address || "",
      stateCode,
      timezone: tzInfo.tz,
      timezoneShort: tzInfo.tzShort,
      preferredLanguage: payload.preferredLanguage || "Tiếng Việt",
      salesRep: payload.salesRep || "Sale Team",
      salesHandoverNotes: payload.salesHandoverNotes || "Khách chốt thành công chuyển sang triển khai.",
      packageId: pkgInfo.packageId,
      packageName: payload.customPackageName || payload.packageName || pkgInfo.packageName,
      trackType: pkgInfo.trackType,
      billingCycle: pkgInfo.billingCycle,
      dealValue: dealVal,
      lifetimeValue: dealVal,
      paymentStatus: payload.paymentStatus === "Đã thanh toán" ? "Đã thanh toán" : "Chờ thanh toán",
      hasHardware: pkgInfo.hasHardware,
      stage: payload.stage || "onboarding",
      createdAt: nowIso,
      stageEnteredAt: nowIso,
      lastUpdatedAt: nowIso,
      startDate,
      expiresAt,
      deliverables: payload.deliverables || pkgInfo.defaultDeliverables,
      vault: {
        googleMapsUrl: payload.googleMapsUrl || (payload.vault && payload.vault.googleMapsUrl) || "",
        driveFolderUrl: "",
        onboardingFormUrl: "",
        invoicePdfUrl: "",
        websiteUrl: "",
        trackingNumber: "",
        shippingStatus: "Chờ gửi"
      },
      tasks: Catalog.buildTasksForPackage(pkgInfo.packageId, pkgInfo.trackType, pkgInfo.hasHardware),
      logs: [
        {
          id: "lg_" + Date.now(),
          at: nowIso,
          author: sourceLabel,
          text:
            "🎉 Tiếp nhận Deal mới từ " +
            (payload.salesRep || sourceLabel) +
            ": Gói \"" +
            (payload.customPackageName || payload.packageName || pkgInfo.packageName) +
            "\" ($" +
            dealVal.toLocaleString("en-US") +
            " • " +
            (payload.paymentStatus === "Đã thanh toán" ? "Đã thanh toán" : "Chờ thanh toán") +
            "). Phân luồng: " +
            (pkgInfo.trackType === "fast_track" ? "⚡ Fast-Track" : "🛠️ Full-Track") +
            "."
        }
      ]
    });

    await saveSingleClientEverywhere(newClient);
    if (!silent) notifySubscribers({ type: "deal_created", clientId: newClient.id, source: sourceKey });
    return { action: "created", client: newClient };
  }

  async function simulateColdCallDeal() {
    const mockPayload = Catalog.buildMockColdCallWebhookPayload();
    return receiveClosedDeal(mockPayload, { source: "mock_webhook" });
  }

  // 2. CẬP NHẬT CHUNG HỒ SƠ TIỆM
  async function updateClient(clientId, updaterOrPatch, logEntry = null) {
    const existing = memoryClients.find((c) => c.id === clientId);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    const rawUpdated =
      typeof updaterOrPatch === "function"
        ? updaterOrPatch(existing)
        : { ...existing, ...updaterOrPatch };

    if (rawUpdated.stateCode && rawUpdated.stateCode !== existing.stateCode) {
      const tzInfo = Catalog.getTimezoneByState(rawUpdated.stateCode);
      rawUpdated.timezone = tzInfo.tz;
      rawUpdated.timezoneShort = tzInfo.tzShort;
    }

    const nextLogs = logEntry
      ? [
          {
            id: "lg_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
            at: nowIso,
            author: logEntry.author || "Team",
            text: logEntry.text
          },
          ...(rawUpdated.logs || existing.logs || [])
        ]
      : rawUpdated.logs || existing.logs;

    const nextClient = sanitizeClientRecord({
      ...rawUpdated,
      id: clientId,
      lastUpdatedAt: nowIso,
      logs: nextLogs
    });

    await saveSingleClientEverywhere(nextClient);
    notifySubscribers({ type: "client_updated", clientId });
    return nextClient;
  }

  // 3. QUẢN LÝ NGÀY BẮT ĐẦU & NGÀY HẾT HẠN LINH HOẠT + AUDIT LOG LỊCH SỬ
  async function updatePackageDates(clientId, dateChanges = {}, reason = "", actor = "AM / Vận hành") {
    const existing = memoryClients.find((c) => c.id === clientId);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    const oldStart = existing.startDate;
    const oldExpiry = existing.expiresAt;

    let nextCycle = dateChanges.billingCycle || existing.billingCycle;
    let nextStart = dateChanges.startDate || existing.startDate || nowIso;
    let nextExpiry = dateChanges.expiresAt !== undefined ? dateChanges.expiresAt : existing.expiresAt;

    // Nếu đổi Chu kỳ gói hoặc yêu cầu tự tính lại Ngày hết hạn từ Ngày bắt đầu
    if (dateChanges.autoRecalcExpiry) {
      nextExpiry = Catalog.calculateExpiryDateISO(nextStart, nextCycle);
    }

    // Các nút cộng nhanh thời gian (+7 ngày, +15 ngày, +1 tháng)
    if (Number(dateChanges.quickAddDays) !== 0 && !Number.isNaN(Number(dateChanges.quickAddDays)) && dateChanges.quickAddDays !== undefined) {
      const baseMs = Date.parse(nextExpiry || nowIso) || Date.now();
      nextExpiry = new Date(baseMs + Number(dateChanges.quickAddDays) * Catalog.DAY_MS).toISOString();
    }
    if (Number(dateChanges.quickAddMonths) > 0) {
      const d = new Date(Date.parse(nextExpiry || nowIso) || Date.now());
      d.setMonth(d.getMonth() + Number(dateChanges.quickAddMonths));
      nextExpiry = d.toISOString();
    }

    const cleanReason = String(reason || "Điều chỉnh mốc thời hạn sử dụng gói").trim();
    const auditRecord = {
      id: "dlog_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      at: nowIso,
      oldStart,
      newStart: nextStart,
      oldExpiry,
      newExpiry: nextExpiry,
      actor: actor || "AM / Vận hành",
      reason: cleanReason
    };

    const fmtD = (iso) => (iso ? new Date(iso).toLocaleDateString("vi-VN") : "—");
    const logText =
      "📅 Điều chỉnh thời hạn gói: Bắt đầu [" +
      fmtD(oldStart) +
      " → " +
      fmtD(nextStart) +
      "] • Hết hạn [" +
      fmtD(oldExpiry) +
      " → " +
      fmtD(nextExpiry) +
      "]. Lý do: " +
      cleanReason;

    return updateClient(
      clientId,
      {
        billingCycle: nextCycle,
        startDate: nextStart,
        expiresAt: nextExpiry,
        dateAdjustmentLogs: [auditRecord, ...(existing.dateAdjustmentLogs || [])]
      },
      { author: actor || "AM / Vận hành", text: logText }
    );
  }

  // Tạm bảo lưu gói (Pause) / Mở lại gói (Resume) có bù ngày tự động + lưu Audit Log
  async function togglePauseSubscription(clientId, reason = "", actor = "AM") {
    const existing = memoryClients.find((c) => c.id === clientId);
    if (!existing) return null;

    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const fmtD = (iso) => (iso ? new Date(iso).toLocaleDateString("vi-VN") : "—");

    if (!existing.isPausedPackage) {
      const expMs = existing.expiresAt ? Date.parse(existing.expiresAt) : now + 30 * Catalog.DAY_MS;
      const remDays = Math.max(0, Math.ceil((expMs - now) / Catalog.DAY_MS));
      const cleanReason = String(reason || "Khách xin tạm bảo lưu gói dịch vụ").trim();

      const auditRecord = {
        id: "dlog_" + Date.now(),
        at: nowIso,
        oldStart: existing.startDate,
        newStart: existing.startDate,
        oldExpiry: existing.expiresAt,
        newExpiry: existing.expiresAt,
        actor,
        reason: "⏸️ TẠM BẢO LƯU GÓI (Đóng băng " + remDays + " ngày còn lại) — " + cleanReason
      };

      return updateClient(
        clientId,
        {
          isPausedPackage: true,
          pausedAt: nowIso,
          pausedRemainingDays: remDays,
          stage: "paused",
          dateAdjustmentLogs: [auditRecord, ...(existing.dateAdjustmentLogs || [])]
        },
        { author: actor, text: "⏸️ Đã tạm bảo lưu gói (" + remDays + " ngày còn lại được đóng băng). Lý do: " + cleanReason }
      );
    } else {
      const remDays = Number(existing.pausedRemainingDays) >= 0 ? Number(existing.pausedRemainingDays) : 30;
      const resumedExpiry = new Date(now + remDays * Catalog.DAY_MS).toISOString();
      const cleanReason = String(reason || "Kích hoạt chạy lại gói sau bảo lưu").trim();

      const auditRecord = {
        id: "dlog_" + Date.now(),
        at: nowIso,
        oldStart: existing.startDate,
        newStart: existing.startDate,
        oldExpiry: existing.expiresAt,
        newExpiry: resumedExpiry,
        actor,
        reason: "▶️ MỞ LẠI GÓI SAU BẢO LƯU (Cộng bù đủ " + remDays + " ngày) — " + cleanReason
      };

      return updateClient(
        clientId,
        {
          isPausedPackage: false,
          pausedAt: null,
          pausedRemainingDays: null,
          expiresAt: resumedExpiry,
          stage: "active",
          dateAdjustmentLogs: [auditRecord, ...(existing.dateAdjustmentLogs || [])]
        },
        { author: actor, text: "▶️ Mở lại gói sau bảo lưu: Ngày hết hạn mới là " + fmtD(resumedExpiry) + " (bù " + remDays + " ngày)." }
      );
    }
  }

  // 4. CHUYỂN CỘT KANBAN (Hỗ trợ Fast-Track 1 chạm nhảy thẳng sang Cột 3)
  async function moveClientStage(clientId, targetStage, options = {}) {
    const existing = memoryClients.find((c) => c.id === clientId);
    if (!existing) return null;

    const stageNames = {
      onboarding: "Cột 1: Chờ Kích Hoạt",
      setup: "Cột 2: Đang Cài Đặt",
      active: "Cột 3: Đang Vận Hành",
      paused: "Ngăn Tạm Dừng / Ngừng Dịch Vụ"
    };

    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const pkgMatch = Catalog.matchPackageAndTrack(existing.packageId || existing.packageName, existing.billingCycle);

    let startDate = existing.startDate || nowIso;
    let expiresAt = existing.expiresAt;
    if (targetStage === "active" && !expiresAt) {
      startDate = nowIso;
      expiresAt = Catalog.calculateExpiryDateISO(startDate, existing.billingCycle, pkgMatch.durationDays);
    }

    const logText = options.fastTrackSkip
      ? "⚡ KÍCH HOẠT NHANH (Fast-Track): Bỏ qua Cột 2, chuyển thẳng sang Đang Vận Hành."
      : "➡️ Chuyển trạng thái sang " + (stageNames[targetStage] || targetStage) + ".";

    return updateClient(
      clientId,
      {
        stage: targetStage,
        stageEnteredAt: nowIso,
        isPausedPackage: targetStage === "paused" ? existing.isPausedPackage : false,
        startDate,
        expiresAt
      },
      { author: options.actor || "Vận hành", text: logText }
    );
  }

  // 5. NGHIỆP VỤ TAB 2 — CRM MARKETING (Deliverables + Marketing Activity Log)
  async function updateDeliverable(clientId, deliverableId, deltaOrPatch, actor = "Marketing") {
    const existing = memoryClients.find((c) => c.id === clientId);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    let changedLabel = "";
    const nextDeliverables = (existing.deliverables || []).map((d) => {
      if (d.id !== deliverableId) return d;
      let nextCompleted = d.completed;
      let nextTarget = d.target;
      let nextLabel = d.label;

      if (typeof deltaOrPatch === "number") {
        nextCompleted = Math.max(0, Number(d.completed || 0) + deltaOrPatch);
      } else if (deltaOrPatch && typeof deltaOrPatch === "object") {
        if (deltaOrPatch.completed !== undefined) nextCompleted = Math.max(0, Number(deltaOrPatch.completed) || 0);
        if (deltaOrPatch.target !== undefined) nextTarget = Math.max(1, Number(deltaOrPatch.target) || 1);
        if (deltaOrPatch.label !== undefined) nextLabel = String(deltaOrPatch.label);
      }
      changedLabel = nextLabel + ": " + nextCompleted + "/" + nextTarget;
      return { ...d, label: nextLabel, completed: nextCompleted, target: nextTarget };
    });

    // Nếu cập nhật hạng mục google_reviews, tự động cộng tương ứng sang currentReviews nếu cao hơn
    let nextMetrics = { ...existing.metrics };
    const revDeliv = nextDeliverables.find((d) => d.key === "google_reviews");
    if (revDeliv && existing.metrics.baselineReviews > 0) {
      const projected = existing.metrics.baselineReviews + revDeliv.completed;
      if (projected > (existing.metrics.currentReviews || 0)) {
        nextMetrics.currentReviews = projected;
      }
    }

    return updateClient(
      clientId,
      {
        deliverables: nextDeliverables,
        metrics: nextMetrics,
        lastMarketingActivityAt: nowIso
      },
      changedLabel ? { author: actor, text: "📈 Cập nhật sản lượng Marketing — " + changedLabel } : null
    );
  }

  async function addDeliverableItem(clientId, item, actor = "Marketing") {
    const existing = memoryClients.find((c) => c.id === clientId);
    if (!existing) return null;
    const newItem = {
      id: "deliv_" + Date.now(),
      key: "custom",
      label: String(item.label || "Hạng mục Marketing mới").trim(),
      completed: Math.max(0, Number(item.completed) || 0),
      target: Math.max(1, Number(item.target) || 10),
      unit: String(item.unit || "mục").trim()
    };
    return updateClient(
      clientId,
      {
        deliverables: [...(existing.deliverables || []), newItem],
        lastMarketingActivityAt: new Date().toISOString()
      },
      { author: actor, text: "➕ Thêm chỉ tiêu cam kết Marketing: " + newItem.label + " (Mục tiêu: " + newItem.target + ")" }
    );
  }

  async function addMarketingLog(clientId, entry = {}) {
    const existing = memoryClients.find((c) => c.id === clientId);
    if (!existing) return null;
    const title = String(entry.title || "").trim();
    if (!title) return existing;

    const nowIso = new Date().toISOString();
    const actor = String(entry.actor || "Marketing").trim();
    const logItem = {
      id: "ml_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
      at: nowIso,
      actor,
      title
    };

    return updateClient(
      clientId,
      {
        lastMarketingActivityAt: nowIso,
        marketingLogs: [logItem, ...(existing.marketingLogs || [])]
      },
      { author: actor, text: "📣 Hoạt động Marketing: " + title }
    );
  }

  // 6. NGHIỆP VỤ TAB 3 — CRM CUSTOMER SUPPORT (Tạo phiếu 10s + Luồng xử lý + Lịch sử vĩnh viễn)
  function generateNextTicketCode() {
    let maxNum = 112;
    for (const c of memoryClients) {
      for (const tk of c.supportTickets || []) {
        const m = String(tk.code || "").match(/SUP-(\d+)/i);
        if (m && Number(m[1]) > maxNum) maxNum = Number(m[1]);
      }
    }
    return "SUP-" + (maxNum + 1);
  }

  async function createSupportTicket(clientId, ticketInput = {}) {
    const existing = memoryClients.find((c) => c.id === clientId);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    const code = generateNextTicketCode();
    const priority = ticketInput.priority === "urgent" ? "urgent" : "normal";
    const category = ticketInput.category || "Khác";
    const description = String(ticketInput.description || "").trim();
    const assignee = String(ticketInput.assignee || "Support Team").trim();

    const newTicket = {
      id: "sup_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      code,
      category,
      priority,
      status: "open",
      description,
      progressNote: "",
      resolution: "",
      assignee,
      createdAt: nowIso,
      updatedAt: nowIso,
      resolvedAt: null
    };

    const badge = priority === "urgent" ? "🔴 KHẨN CẤP" : "🔵 Thông thường";
    return updateClient(
      clientId,
      {
        supportTickets: [newTicket, ...(existing.supportTickets || [])]
      },
      {
        author: assignee,
        text: "🎧 Tạo phiếu Support [" + code + " • " + badge + "] (" + category + "): " + description
      }
    );
  }

  async function updateSupportTicket(clientId, ticketId, patch = {}, actor = "Support") {
    const existing = memoryClients.find((c) => c.id === clientId);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    let targetCode = "";
    let statusLabel = "";

    const statusNames = {
      open: "Mới tiếp nhận",
      in_progress: "Đang xử lý",
      resolved: "Đã khắc phục"
    };

    const nextTickets = (existing.supportTickets || []).map((tk) => {
      if (tk.id !== ticketId) return tk;
      targetCode = tk.code;
      const nextStatus = patch.status || tk.status;
      statusLabel = statusNames[nextStatus] || nextStatus;
      const isCompleting = nextStatus === "resolved" && tk.status !== "resolved";
      return {
        ...tk,
        status: nextStatus,
        progressNote: patch.progressNote !== undefined ? String(patch.progressNote) : tk.progressNote,
        resolution: patch.resolution !== undefined ? String(patch.resolution) : tk.resolution,
        assignee: patch.assignee !== undefined ? String(patch.assignee) : tk.assignee,
        updatedAt: nowIso,
        resolvedAt: nextStatus === "resolved" ? (tk.resolvedAt || (isCompleting ? nowIso : nowIso)) : null
      };
    });

    const detailMsg =
      patch.status === "resolved" && patch.resolution
        ? " — Kết quả xử lý: " + patch.resolution
        : patch.progressNote
        ? " — Ghi chú: " + patch.progressNote
        : "";

    return updateClient(
      clientId,
      { supportTickets: nextTickets },
      {
        author: actor,
        text: "🛠️ Cập nhật phiếu [" + targetCode + "] → " + statusLabel + detailMsg
      }
    );
  }

  // 7. NGHIỆP VỤ TAB 4 — CRM ACCOUNT MANAGER (Health Score, Báo cáo nhanh, Renew/Upsell & Lịch sử LTV)
  async function setClientHealthOverride(clientId, mode, manualColor = "green", actor = "AM") {
    const colorLabels = { green: "🟢 Ổn định", yellow: "🟡 Cần chăm sóc", red: "🔴 Nguy cơ rời bỏ" };
    return updateClient(
      clientId,
      {
        healthScoreMode: mode === "manual" ? "manual" : "auto",
        manualHealthScore: manualColor
      },
      {
        author: actor,
        text:
          mode === "manual"
            ? "🤝 AM cập nhật đèn sức khỏe khách hàng: " + (colorLabels[manualColor] || manualColor)
            : "🤝 Chuyển đèn sức khỏe khách hàng về chế độ Tự động theo hệ thống."
      }
    );
  }

  async function recordAmCareNote(clientId, { note = "", markReportSent = false, actor = "AM" } = {}) {
    const nowIso = new Date().toISOString();
    const patch = { lastAmContactAt: nowIso };
    if (markReportSent) patch.lastReportSentAt = nowIso;

    const cleanNote = String(note || (markReportSent ? "Đã gửi tin nhắn báo cáo kết quả định kỳ cho chủ tiệm." : "Đã liên hệ hỏi thăm & chăm sóc chủ tiệm.")).trim();
    return updateClient(clientId, patch, { author: actor, text: "🤝 [Chăm sóc AM] " + cleanNote });
  }

  async function renewSubscription(clientId, params = {}) {
    const existing = memoryClients.find((c) => c.id === clientId);
    if (!existing) return null;

    const {
      mode = "renew",
      packageId,
      packageName,
      billingCycle,
      addedValue,
      dealValue,
      startDate,
      expiresAt,
      note = "",
      actor = "AM"
    } = params;

    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const pkgInfo = Catalog.matchPackageAndTrack(
      packageId || packageName || existing.packageId,
      billingCycle || existing.billingCycle,
      params.trackType,
      params.hasHardware,
      dealValue !== undefined ? dealValue : addedValue
    );

    const newCyclePrice = Math.max(
      0,
      Number(dealValue !== undefined ? dealValue : addedValue) || pkgInfo.defaultPrice
    );

    // 1. Đẩy kỳ gói hiện tại xuống Bảng Lịch Sử Các Kỳ Sử Dụng
    const prevHistory = Array.isArray(existing.subscriptionHistory) ? existing.subscriptionHistory : [];
    const archivedCycle = {
      id: "sub_hist_" + Date.now(),
      cycleIndex: prevHistory.length + 1,
      packageName: existing.packageName,
      billingCycle: existing.billingCycle,
      dealValue: existing.dealValue,
      startDate: existing.startDate || existing.createdAt,
      endDate: existing.expiresAt || nowIso,
      renewedAt: nowIso,
      actor,
      note: note || (mode === "upsell" ? "Khách nâng cấp gói mới" : "Hoàn tất kỳ & gia hạn tiếp")
    };

    // 2. Cộng dồn Tổng doanh thu tích lũy trọn đời (LTV)
    const prevLtv = Math.max(Number(existing.lifetimeValue) || 0, Number(existing.dealValue) || 0);
    const nextLtv = prevLtv + newCyclePrice;

    // 3. Thiết lập mốc Ngày bắt đầu & Ngày hết hạn của kỳ mới
    const currentExpMs = existing.expiresAt ? Date.parse(existing.expiresAt) : now;
    const defaultNewStartIso =
      mode === "renew" && !Number.isNaN(currentExpMs) && currentExpMs > now
        ? new Date(currentExpMs).toISOString()
        : nowIso;
    const nextStartIso = startDate || defaultNewStartIso;
    const nextExpiryIso =
      expiresAt || Catalog.calculateExpiryDateISO(nextStartIso, pkgInfo.billingCycle, pkgInfo.durationDays);

    const nextPkgName = packageName || pkgInfo.packageName;
    const auditRecord = {
      id: "dlog_" + Date.now(),
      at: nowIso,
      oldStart: existing.startDate,
      newStart: nextStartIso,
      oldExpiry: existing.expiresAt,
      newExpiry: nextExpiryIso,
      actor,
      reason:
        (mode === "upsell" ? "🚀 Nâng cấp gói mới: " : "🔄 Gia hạn kỳ mới: ") +
        nextPkgName +
        " ($" +
        newCyclePrice.toLocaleString("en-US") +
        ")" +
        (note ? " — " + note : "")
    };

    const actionTitle =
      mode === "upsell"
        ? "🚀 NÂNG CẤP GÓI (UPSELL) lên \"" + nextPkgName + "\" ($" + newCyclePrice.toLocaleString("en-US") + ")"
        : "🔄 GIA HẠN KỲ MỚI \"" + nextPkgName + "\" (+$" + newCyclePrice.toLocaleString("en-US") + ")";

    return updateClient(
      clientId,
      {
        packageId: pkgInfo.packageId,
        packageName: nextPkgName,
        billingCycle: pkgInfo.billingCycle,
        trackType: pkgInfo.trackType,
        hasHardware: existing.hasHardware || pkgInfo.hasHardware,
        dealValue: newCyclePrice,
        lifetimeValue: nextLtv,
        paymentStatus: "Đã thanh toán",
        stage: existing.stage === "paused" ? "active" : existing.stage,
        isPausedPackage: false,
        pausedAt: null,
        pausedRemainingDays: null,
        startDate: nextStartIso,
        expiresAt: nextExpiryIso,
        lastAmContactAt: nowIso,
        upsellPotential: mode === "upsell" ? false : existing.upsellPotential,
        deliverables: pkgInfo.defaultDeliverables,
        subscriptionHistory: [archivedCycle, ...prevHistory],
        dateAdjustmentLogs: [auditRecord, ...(existing.dateAdjustmentLogs || [])]
      },
      {
        author: actor,
        text:
          actionTitle +
          " • Tổng LTV tích lũy: $" +
          nextLtv.toLocaleString("en-US") +
          " • Hạn mới đến " +
          new Date(nextExpiryIso).toLocaleDateString("vi-VN") +
          "."
      }
    );
  }

  // -------------------- RBAC PHÂN QUYỀN ĐỒNG BỘ TỪ PIN GATE --------------------
  function getCurrentAuthUser() {
    if (window.SimpleCRMPinGate && typeof window.SimpleCRMPinGate.getCurrentUser === "function") {
      const u = window.SimpleCRMPinGate.getCurrentUser();
      if (u && u.role) return u;
    }
    if (window.SimpleCRMAuthUser && window.SimpleCRMAuthUser.role) {
      return window.SimpleCRMAuthUser;
    }
    try {
      const raw = localStorage.getItem("simple_crm_auth_user_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.role) return parsed;
      }
    } catch (_) {}
    return { id: "usr_admin_leon", name: "Leon", role: "admin", isAdmin: true };
  }

  function isCurrentUserAdmin() {
    const u = getCurrentAuthUser();
    return Boolean(u && (u.isAdmin || u.role === "admin"));
  }

  // 8. XÓA KHÁCH HÀNG / QUẢN LÝ 8 DATA MẪU KIỂM THỬ
  async function deleteClient(clientId) {
    if (!isCurrentUserAdmin()) {
      alert("🔒 Chỉ tài khoản Admin mới có quyền xóa hồ sơ khách hàng!");
      return false;
    }
    const target = memoryClients.find((c) => c.id === clientId);
    if (target && !target.isSampleData) {
      markExternalLeadDismissed(target.external_lead_id, target.normalizedPhone);
    }
    memoryClients = memoryClients.filter((c) => c.id !== clientId);
    await writeLocalOnly(memoryClients);
    queueClientDeleteDelta(clientId);
    flushPendingDeltaToServer();
    broadcastSyncEvent({ type: "client_deleted", clientId });
    notifySubscribers({ type: "client_deleted", clientId });
    return true;
  }

  async function clearSampleDataOnly() {
    const sampleIds = memoryClients.filter((c) => isOldV1DemoRecord(c)).map((c) => c.id);
    memoryClients = memoryClients.filter((c) => !isOldV1DemoRecord(c));
    await writeLocalOnly(memoryClients);
    for (const sid of sampleIds) queueClientDeleteDelta(sid);
    await flushPendingDeltaToServer();
    broadcastSyncEvent({ type: "sample_cleared" });
    notifySubscribers({ type: "sample_cleared", removedCount: sampleIds.length });
    return memoryClients;
  }

  async function restoreSampleSalons() {
    // Đã tắt vĩnh viễn tính năng tự nạp data mẫu theo yêu cầu vận hành 100% data thật
    return clearSampleDataOnly();
  }

  async function clearAllClients() {
    if (!isCurrentUserAdmin()) {
      alert("🔒 Chỉ tài khoản Admin mới có quyền xóa toàn bộ kho khách hàng!");
      return memoryClients;
    }
    try { localStorage.setItem(LS_V2_SAMPLE_PURGED, "1"); } catch (_) {}
    for (const c of memoryClients) {
      if (!c.isSampleData) markExternalLeadDismissed(c.external_lead_id, c.normalizedPhone);
    }
    memoryClients = [];
    await writeLocalOnly([]);
    pendingDelta = { upserts: {}, deletedIds: {}, clearAllRequested: true };
    savePendingDelta();
    await flushPendingDeltaToServer();
    broadcastSyncEvent({ type: "clients_replaced" });
    notifySubscribers({ type: "all_cleared" });
    return [];
  }

  // -------------------- IMPORT / EXPORT JSON & CSV --------------------
  function parseCSVText(csvText) {
    const clean = String(csvText || "").replace(/^\uFEFF/, "");
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const next = clean[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') { field += '"'; i++; }
        else if (ch === '"') inQuotes = false;
        else field += ch;
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === ",") { row.push(field); field = ""; }
        else if (ch === "\n" || (ch === "\r" && next === "\n")) {
          if (ch === "\r") i++;
          row.push(field);
          if (row.some((cell) => String(cell).trim() !== "")) rows.push(row);
          row = [];
          field = "";
        } else if (ch !== "\r") field += ch;
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      if (row.some((cell) => String(cell).trim() !== "")) rows.push(row);
    }
    if (rows.length < 2) return [];
    const headers = rows[0].map((h) => String(h || "").trim());
    return rows.slice(1).map((cells) => {
      const obj = {};
      headers.forEach((h, idx) => { if (h) obj[h] = cells[idx] !== undefined ? String(cells[idx]).trim() : ""; });
      return obj;
    });
  }

  async function importFromText(rawText, fileName = "", options = {}) {
    const trimmed = String(rawText || "").trim();
    if (!trimmed) throw new Error("File rỗng hoặc không có nội dung.");

    const onlyClosedWonFromColdCall = options.onlyClosedWon !== false;
    const duplicateStrategy = options.duplicateStrategy || "merge";
    let records = [];
    const isJson = fileName.toLowerCase().endsWith(".json") || trimmed.startsWith("[") || trimmed.startsWith("{");

    if (isJson) {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) records = parsed;
      else if (Array.isArray(parsed.clients)) records = parsed.clients;
      else if (Array.isArray(parsed.leads)) records = parsed.leads;
      else if (parsed.leads && typeof parsed.leads === "object") records = Object.values(parsed.leads);
      else records = [parsed];
    } else {
      records = parseCSVText(trimmed);
    }

    let created = 0;
    let merged = 0;
    let skipped = 0;

    for (const item of records) {
      const coldCallStage = String(item.status || item["Mức độ tiềm năng"] || "").toLowerCase();
      if (
        onlyClosedWonFromColdCall &&
        coldCallStage &&
        !["won", "close_won", "closed won", "chốt thành công", "onboarding", "setup", "active", "paused"].some((k) => coldCallStage.includes(k))
      ) {
        skipped++;
        continue;
      }

      const mappedPayload = {
        ...item,
        external_lead_id: item.external_lead_id || item["Mã tham chiếu"] || item["Mã Lead Cold Call"] || item.id || "",
        salonName: item.salonName || item["Tên tiệm Nail"] || "",
        ownerName: item.ownerName || item["Tên chủ tiệm"] || "",
        mobilePhone: item.mobilePhone || item.phone || item["Số Di động"] || item["Số điện thoại"] || "",
        salonPhone: item.salonPhone || item["Số Bàn tiệm"] || "",
        email: item.email || item["Email khách hàng"] || "",
        address: item.address || item["Địa chỉ"] || item.region || "",
        stateCode: item.stateCode || item["Tiểu bang"] || "",
        preferredLanguage: item.preferredLanguage || item["Ngôn ngữ"] || "Tiếng Việt",
        salesRep: item.salesRep || item["Sale bàn giao"] || "Sale Team",
        salesHandoverNotes: item.salesHandoverNotes || item["Ghi chú bàn giao Sale"] || "",
        packageName: item.packageName || item.dealPackage || item["Gói dịch vụ"] || "",
        dealValue: item.dealValue !== undefined ? item.dealValue : (item["Giá trị gói ($)"] || item["Giá trị đơn ($)"] || 0),
        billingCycle: item.billingCycle || item["Chu kỳ gói"] || "",
        paymentStatus: item.paymentStatus || item["Trạng thái thanh toán"] || "Đã thanh toán",
        googleMapsUrl: (item.vault && item.vault.googleMapsUrl) || item.googleMapsUrl || item["Link Google Maps"] || ""
      };

      const res = await receiveClosedDeal(mappedPayload, {
        source: "import_file",
        duplicateStrategy,
        silent: true
      });
      if (res.action === "created") created++;
      else if (res.action === "merged") merged++;
      else skipped++;
    }

    await flushPendingDeltaToServer();
    notifySubscribers({ type: "import_completed", created, merged, skipped });
    return { totalRead: records.length, created, merged, skipped };
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 150);
  }

  function exportToJSON() {
    if (!isCurrentUserAdmin()) {
      alert("🔒 Chỉ tài khoản Admin mới có quyền Export danh sách khách hàng!");
      return;
    }
    const payload = {
      app: "Simple CRM — Post-Sales & Client Success V2",
      exportedAt: new Date().toISOString(),
      totalClients: memoryClients.length,
      clients: memoryClients
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    triggerDownload(blob, "SimpleCRM_PostSales_Backup_" + new Date().toISOString().slice(0, 10) + ".json");
  }

  function exportToCSV() {
    if (!isCurrentUserAdmin()) {
      alert("🔒 Chỉ tài khoản Admin mới có quyền Export danh sách khách hàng!");
      return;
    }
    if (memoryClients.length === 0) return;
    const stageMap = {
      onboarding: "Cột 1 - Chờ kích hoạt",
      setup: "Cột 2 - Đang cài đặt",
      active: "Cột 3 - Đang vận hành",
      paused: "Tạm dừng / Bảo lưu"
    };
    const healthMap = { green: "Ổn định (Xanh)", yellow: "Cần chăm sóc (Vàng)", red: "Nguy cơ rời bỏ (Đỏ)" };

    const rows = memoryClients.map((c) => {
      const sig = computeClientSignals(c);
      return {
        "Mã tham chiếu": c.external_lead_id || "",
        "Tên tiệm Nail": c.salonName,
        "Tên chủ tiệm": c.ownerName,
        "Số Di động (SMS)": c.mobilePhone || c.phone,
        "Số Bàn tiệm": c.salonPhone || "",
        "Tiểu bang": c.stateCode,
        "Múi giờ": c.timezoneShort,
        "Ngôn ngữ": c.preferredLanguage,
        "Luồng xử lý": c.trackType === "fast_track" ? "Fast-Track" : "Full-Track",
        "Trạng thái cột": stageMap[c.stage] || c.stage,
        "Sức khỏe KH": healthMap[sig.effectiveHealth] || sig.effectiveHealth,
        "Gói dịch vụ": c.packageName,
        "Chu kỳ gói": c.billingCycle,
        "Giá trị kỳ hiện tại ($)": c.dealValue,
        "Tổng LTV tích lũy ($)": c.lifetimeValue,
        "Trạng thái thanh toán": c.paymentStatus,
        "Ngày bắt đầu": c.startDate ? new Date(c.startDate).toLocaleDateString("vi-VN") : "",
        "Ngày hết hạn": c.expiresAt ? new Date(c.expiresAt).toLocaleDateString("vi-VN") : "",
        "Số ngày còn lại": sig.daysUntilExpiry !== null ? sig.daysUntilExpiry : "",
        "Phiếu Support đang mở": sig.openTicketsCount,
        "Sao Maps Gốc": c.metrics.baselineRating || "",
        "Sao Maps Hiện Tại": c.metrics.currentRating || "",
        "Review Hiện Tại": c.metrics.currentReviews || 0,
        "Mã vận đơn POS": c.vault.trackingNumber || "",
        "Trạng thái giao máy": c.hasHardware ? c.vault.shippingStatus : "Không kèm POS"
      };
    });

    const headers = Object.keys(rows[0]);
    const lines = [headers.join(",")];
    for (const r of rows) {
      lines.push(headers.map((h) => '"' + String(r[h] !== undefined ? r[h] : "").replace(/"/g, '""') + '"').join(","));
    }
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    triggerDownload(blob, "SimpleCRM_PostSales_Clients_" + new Date().toISOString().slice(0, 10) + ".csv");
  }

  // -------------------- KHỞI TẠO HỆ THỐNG (100% SẠCH DATA MẪU — TỰ QUÉT & XÓA TRIỆT ĐỂ) --------------------
  async function init() {
    try { localStorage.setItem(LS_V2_SAMPLE_PURGED, "1"); } catch (_) {}
    let existing = await readAllFromStorage();
    const rawList = Array.isArray(existing) ? existing : [];

    // Nếu trình duyệt hoặc Server cũ còn sót bất kỳ bản ghi mẫu nào -> tự động xóa vĩnh viễn & bắn lệnh xóa lên Server
    const demoJunkIds = rawList.filter((c) => isOldV1DemoRecord(c)).map((c) => c && c.id).filter(Boolean);
    const cleaned = rawList.filter((c) => !isOldV1DemoRecord(c)).map(sanitizeClientRecord);

    await writeLocalOnly(cleaned);
    if (demoJunkIds.length > 0) {
      for (const jid of demoJunkIds) queueClientDeleteDelta(jid);
    }

    setupRealtimeChannels();
    notifySubscribers({ type: "initialized" });
    return memoryClients;
  }

  function subscribe(fn) {
    subscribers.add(fn);
    return () => subscribers.delete(fn);
  }

  function getClients() {
    return [...memoryClients];
  }

  function getBridgeStatus() {
    const sampleCount = memoryClients.filter((c) => c.isSampleData).length;
    return {
      config: { ...bridgeConfig },
      activeServerBase: hasActiveServer ? (activeServerBase || window.location.origin) : "",
      activeApiType,
      onlineSyncState,
      onlineSyncLabel,
      firebaseConnected: fbAttached,
      pendingChangesCount: Object.keys(pendingDelta.upserts || {}).length,
      sampleCount,
      coldCallAppUrl: getColdCallAppUrl(),
      shareableOnlineUrl: getShareableOnlineUrl()
    };
  }

  // ==========================================================================
  // QUẢN LÝ KHO MẪU TIN NHẮN SONG NGỮ & BÁO CÁO GIA HẠN / TỶ LỆ GIỮ CHÂN
  // ==========================================================================
  const LS_CUSTOM_TEMPLATES_KEY = "simple_crm_msg_templates_v1";

  function loadStoredCustomTemplates() {
    try {
      const raw = localStorage.getItem(LS_CUSTOM_TEMPLATES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
    return null;
  }

  let customTemplatesCache = loadStoredCustomTemplates();

  function getMessageTemplates() {
    const defaults = Catalog.DEFAULT_MESSAGE_TEMPLATES || [];
    if (!Array.isArray(customTemplatesCache) || customTemplatesCache.length === 0) {
      return defaults.map((t) => ({ ...t }));
    }
    const map = new Map();
    for (const d of defaults) map.set(d.id, { ...d });
    for (const c of customTemplatesCache) {
      if (!c || !c.id) continue;
      if (c._deleted) {
        map.delete(c.id);
      } else {
        map.set(c.id, { ...(map.get(c.id) || {}), ...c });
      }
    }
    return Array.from(map.values());
  }

  async function pullMessageTemplatesFromServer() {
    if (!hasActiveServer || activeApiType !== "php") return getMessageTemplates();
    try {
      const url = activeServerBase
        ? activeServerBase + "/api.php?action=message_templates"
        : "api.php?action=message_templates";
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok && Array.isArray(data.templates) && data.templates.length > 0) {
          customTemplatesCache = data.templates;
          try {
            localStorage.setItem(LS_CUSTOM_TEMPLATES_KEY, JSON.stringify(customTemplatesCache));
          } catch (_) {}
          notifySubscribers({ type: "templates_synced" });
        }
      }
    } catch (_) {}
    return getMessageTemplates();
  }

  async function pushMessageTemplatesToServer() {
    if (!hasActiveServer || activeApiType !== "php") return;
    try {
      const url = activeServerBase
        ? activeServerBase + "/api.php?action=message_templates"
        : "api.php?action=message_templates";
      await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templates: customTemplatesCache || [] })
      });
    } catch (_) {}
  }

  async function saveMessageTemplate(tplInput) {
    const id = tplInput.id || "tpl_custom_" + Date.now();
    const cleanTpl = {
      id,
      category: tplInput.category || "marketing_report",
      title: String(tplInput.title || "Mẫu tin nhắn mới").trim(),
      tags: Array.isArray(tplInput.tags) && tplInput.tags.length > 0 ? tplInput.tags : ["Tùy chỉnh"],
      vi: String(tplInput.vi || "").trim(),
      en: String(tplInput.en || "").trim(),
      isCustom: !id.startsWith("tpl_onboard_") && !id.startsWith("tpl_pos_") && !id.startsWith("tpl_mkt_") && !id.startsWith("tpl_sup_") && !id.startsWith("tpl_renew_") && !id.startsWith("tpl_upsell_"),
      updatedAt: new Date().toISOString()
    };

    const currentList = Array.isArray(customTemplatesCache) ? [...customTemplatesCache] : [];
    const idx = currentList.findIndex((x) => x && x.id === id);
    if (idx >= 0) currentList[idx] = cleanTpl;
    else currentList.unshift(cleanTpl);

    customTemplatesCache = currentList;
    try {
      localStorage.setItem(LS_CUSTOM_TEMPLATES_KEY, JSON.stringify(customTemplatesCache));
    } catch (_) {}
    await pushMessageTemplatesToServer();
    notifySubscribers({ type: "template_saved", templateId: id });
    return getMessageTemplates();
  }

  async function deleteMessageTemplate(templateId) {
    const currentList = Array.isArray(customTemplatesCache) ? [...customTemplatesCache] : [];
    const isBuiltIn = (Catalog.DEFAULT_MESSAGE_TEMPLATES || []).some((d) => d.id === templateId);
    let nextList;
    if (isBuiltIn) {
      const idx = currentList.findIndex((x) => x && x.id === templateId);
      const tombstone = { id: templateId, _deleted: true, updatedAt: new Date().toISOString() };
      if (idx >= 0) {
        currentList[idx] = tombstone;
        nextList = currentList;
      } else {
        nextList = [...currentList, tombstone];
      }
    } else {
      nextList = currentList.filter((x) => x && x.id !== templateId);
    }
    customTemplatesCache = nextList;
    try {
      localStorage.setItem(LS_CUSTOM_TEMPLATES_KEY, JSON.stringify(customTemplatesCache));
    } catch (_) {}
    await pushMessageTemplatesToServer();
    notifySubscribers({ type: "template_deleted", templateId });
    return getMessageTemplates();
  }

  async function resetDefaultMessageTemplates() {
    customTemplatesCache = [];
    try {
      localStorage.removeItem(LS_CUSTOM_TEMPLATES_KEY);
    } catch (_) {}
    await pushMessageTemplatesToServer();
    notifySubscribers({ type: "templates_reset" });
    return getMessageTemplates();
  }

  // Tính toán toàn bộ số liệu Báo Cáo Doanh Thu Gia Hạn & Tỷ Lệ Giữ Chân (Retention Dashboard)
  function computeRetentionAnalytics(periodKey = "all") {
    const now = new Date();
    const nowMs = now.getTime();
    let startBoundMs = 0;
    let endBoundMs = Infinity;

    if (periodKey === "this_month") {
      startBoundMs = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    } else if (periodKey === "last_month") {
      startBoundMs = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
      endBoundMs = new Date(now.getFullYear(), now.getMonth(), 1).getTime() - 1;
    } else if (periodKey === "90d") {
      startBoundMs = nowMs - 90 * Catalog.DAY_MS;
    } else if (periodKey === "this_year") {
      startBoundMs = new Date(now.getFullYear(), 0, 1).getTime();
    }

    const inPeriod = (iso) => {
      if (periodKey === "all") return true;
      if (!iso) return false;
      const ms = Date.parse(iso);
      if (Number.isNaN(ms)) return false;
      return ms >= startBoundMs && ms <= endBoundMs;
    };

    let totalClients = memoryClients.length;
    let activeCount = 0;
    let onboardingSetupCount = 0;
    let pausedChurnedCount = 0;
    let multiCycleClientsCount = 0;

    let totalLtvAllTime = 0;
    let activeMrrOrContractSum = 0;
    let upcoming30dRenewalPipeline = 0;
    let upcoming30dCount = 0;

    let renewalRevenueInPeriod = 0;
    let upsellRevenueInPeriod = 0;
    let newIntakeRevenueInPeriod = 0;
    let renewalTransactionsCount = 0;

    let healthGreen = 0;
    let healthYellow = 0;
    let healthRed = 0;

    let totalTicketsInPeriod = 0;
    let resolvedTicketsInPeriod = 0;
    let urgentOpenNow = 0;
    let resolutionHoursSum = 0;
    let resolutionSampleCount = 0;

    // Thống kê theo gói
    const trackBuckets = {
      fast_track: { label: "⚡ Gói lẻ Fast-Track (Reviews / Thiết kế)", count: 0, revenue: 0 },
      mkt_recurring: { label: "📈 Gói Marketing Định kỳ (3 - 6 tháng)", count: 0, revenue: 0 },
      pos_combo: { label: "🖥️ Gói Combo Marketing + Hệ thống POS", count: 0, revenue: 0 }
    };

    // Biểu đồ 6 tháng gần nhất
    const monthBuckets = [];
    const monthMap = new Map();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
      const label = "T" + (d.getMonth() + 1) + "/" + String(d.getFullYear()).slice(-2);
      const obj = { ym, label, newRevenue: 0, renewalUpsellRevenue: 0, renewalCount: 0 };
      monthBuckets.push(obj);
      monthMap.set(ym, obj);
    }

    const toYm = (iso) => {
      if (!iso) return "";
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return "";
      return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    };

    const renewalEvents = [];
    const staffStatsMap = new Map();
    const ensureStaff = (name) => {
      const clean = String(name || "Team").trim() || "Team";
      if (!staffStatsMap.has(clean)) {
        staffStatsMap.set(clean, {
          name: clean,
          renewalsCount: 0,
          renewalRevenue: 0,
          ticketsResolved: 0,
          marketingActivities: 0
        });
      }
      return staffStatsMap.get(clean);
    };

    for (const c of memoryClients) {
      const sig = computeClientSignals(c, nowMs);
      const hist = Array.isArray(c.subscriptionHistory) ? c.subscriptionHistory : [];
      const ltv = Math.max(Number(c.lifetimeValue) || 0, Number(c.dealValue) || 0);
      totalLtvAllTime += ltv;

      if (c.stage === "active") {
        activeCount++;
        activeMrrOrContractSum += Number(c.dealValue) || 0;
      } else if (c.stage === "onboarding" || c.stage === "setup") {
        onboardingSetupCount++;
      } else if (c.stage === "paused") {
        pausedChurnedCount++;
      }

      if (c.stage !== "paused") {
        if (sig.effectiveHealth === "red") healthRed++;
        else if (sig.effectiveHealth === "yellow") healthYellow++;
        else healthGreen++;
      }

      if (sig.isExpiring30) {
        upcoming30dCount++;
        upcoming30dRenewalPipeline += Number(c.dealValue) || 0;
      }

      // Phân nhóm gói
      if (c.hasHardware) {
        trackBuckets.pos_combo.count++;
        trackBuckets.pos_combo.revenue += ltv;
      } else if (c.trackType === "fast_track") {
        trackBuckets.fast_track.count++;
        trackBuckets.fast_track.revenue += ltv;
      } else {
        trackBuckets.mkt_recurring.count++;
        trackBuckets.mkt_recurring.revenue += ltv;
      }

      // Nếu khách đã từng Gia hạn / Upsell (hist.length > 0):
      // Kỳ đầu tiên là hist[hist.length - 1], còn kỳ hiện tại (c.dealValue) chính là lần Gia hạn / Upsell mới nhất!
      if (hist.length > 0) {
        multiCycleClientsCount++;

        // Các giao dịch tái ký: mỗi phần tử h[i] có renewedAt là thời điểm khách đóng tiền lên kỳ kế tiếp!
        const sortedChrono = [...hist].sort((a, b) =>
          String(a.startDate || a.renewedAt || "").localeCompare(String(b.startDate || b.renewedAt || ""))
        );

        // Kỳ gốc lúc mới chốt từ Sale:
        const firstCycle = sortedChrono[0];
        if (inPeriod(firstCycle.startDate || c.createdAt)) {
          newIntakeRevenueInPeriod += Number(firstCycle.dealValue) || 0;
        }
        const firstYm = toYm(firstCycle.startDate || c.createdAt);
        if (monthMap.has(firstYm)) {
          monthMap.get(firstYm).newRevenue += Number(firstCycle.dealValue) || 0;
        }

        // Các lần chuyển kỳ (từ kỳ 1 -> kỳ 2, ..., và từ kỳ cuối trong hist -> kỳ hiện tại c)
        for (let idx = 0; idx < sortedChrono.length; idx++) {
          const prevCycle = sortedChrono[idx];
          const nextCycle =
            idx + 1 < sortedChrono.length
              ? sortedChrono[idx + 1]
              : {
                  packageName: c.packageName,
                  billingCycle: c.billingCycle,
                  dealValue: c.dealValue,
                  startDate: c.startDate
                };
          const eventAt = prevCycle.renewedAt || nextCycle.startDate || c.lastUpdatedAt;
          const amount = Number(nextCycle.dealValue) || 0;
          const isUpsell =
            amount > (Number(prevCycle.dealValue) || 0) ||
            /nâng cấp|upsell/i.test(String(prevCycle.note || ""));
          const actorName = prevCycle.actor || "AM";

          const ym = toYm(eventAt);
          if (monthMap.has(ym)) {
            monthMap.get(ym).renewalUpsellRevenue += amount;
            monthMap.get(ym).renewalCount += 1;
          }

          if (inPeriod(eventAt)) {
            renewalTransactionsCount += 1;
            if (isUpsell) upsellRevenueInPeriod += amount;
            else renewalRevenueInPeriod += amount;

            const st = ensureStaff(actorName);
            st.renewalsCount += 1;
            st.renewalRevenue += amount;

            renewalEvents.push({
              id: prevCycle.id + "_ev",
              clientId: c.id,
              salonName: c.salonName,
              ownerName: c.ownerName,
              stateCode: c.stateCode,
              at: eventAt,
              type: isUpsell ? "upsell" : "renew",
              cycleNumber: idx + 2,
              prevPackage: prevCycle.packageName,
              newPackage: nextCycle.packageName,
              billingCycle: nextCycle.billingCycle,
              amount,
              actor: actorName,
              note: prevCycle.note || ""
            });
          }
        }
      } else {
        // Khách kỳ 1 mới nhận từ Sale
        if (inPeriod(c.createdAt || c.startDate)) {
          newIntakeRevenueInPeriod += Number(c.dealValue) || 0;
        }
        const ym = toYm(c.createdAt || c.startDate);
        if (monthMap.has(ym)) {
          monthMap.get(ym).newRevenue += Number(c.dealValue) || 0;
        }
      }

      // Thống kê Customer Support SLA
      for (const tk of c.supportTickets || []) {
        if (tk.status !== "resolved" && tk.priority === "urgent") {
          urgentOpenNow++;
        }
        if (inPeriod(tk.createdAt || tk.updatedAt)) {
          totalTicketsInPeriod++;
          if (tk.status === "resolved") {
            resolvedTicketsInPeriod++;
            ensureStaff(tk.assignee || "Support").ticketsResolved += 1;
            if (tk.createdAt && tk.resolvedAt) {
              const diffH = Math.max(0.1, (Date.parse(tk.resolvedAt) - Date.parse(tk.createdAt)) / 3600000);
              if (!Number.isNaN(diffH) && diffH < 720) {
                resolutionHoursSum += diffH;
                resolutionSampleCount++;
              }
            }
          }
        }
      }

      // Thống kê hoạt động Marketing
      for (const ml of c.marketingLogs || []) {
        if (inPeriod(ml.at)) {
          ensureStaff(ml.actor || "Marketing").marketingActivities += 1;
        }
      }
    }

    // Tỷ lệ Giữ chân (Retention Rate) = Số tiệm Active / (Số tiệm Active + Số tiệm Ngừng/Tạm dừng)
    const retentionDenominator = activeCount + pausedChurnedCount;
    const retentionRatePct =
      retentionDenominator > 0 ? Math.round((activeCount / retentionDenominator) * 1000) / 10 : 100;
    const churnRatePct =
      retentionDenominator > 0 ? Math.round((pausedChurnedCount / retentionDenominator) * 1000) / 10 : 0;
    const repeatCycleRatePct =
      totalClients > 0 ? Math.round((multiCycleClientsCount / totalClients) * 1000) / 10 : 0;

    const avgLtv = totalClients > 0 ? Math.round(totalLtvAllTime / totalClients) : 0;
    const avgResolutionHours =
      resolutionSampleCount > 0 ? Math.round((resolutionHoursSum / resolutionSampleCount) * 10) / 10 : 0;
    const supportResolutionRatePct =
      totalTicketsInPeriod > 0 ? Math.round((resolvedTicketsInPeriod / totalTicketsInPeriod) * 100) : 100;

    renewalEvents.sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
    const staffLeaderboard = Array.from(staffStatsMap.values()).sort(
      (a, b) => b.renewalRevenue - a.renewalRevenue || b.ticketsResolved - a.ticketsResolved || b.marketingActivities - a.marketingActivities
    );

    return {
      periodKey,
      totalClients,
      activeCount,
      onboardingSetupCount,
      pausedChurnedCount,
      multiCycleClientsCount,
      retentionRatePct,
      churnRatePct,
      repeatCycleRatePct,
      totalLtvAllTime,
      avgLtv,
      activeMrrOrContractSum,
      upcoming30dCount,
      upcoming30dRenewalPipeline,
      newIntakeRevenueInPeriod,
      renewalRevenueInPeriod,
      upsellRevenueInPeriod,
      totalExpansionRevenueInPeriod: renewalRevenueInPeriod + upsellRevenueInPeriod,
      renewalTransactionsCount,
      healthGreen,
      healthYellow,
      healthRed,
      totalTicketsInPeriod,
      resolvedTicketsInPeriod,
      supportResolutionRatePct,
      avgResolutionHours,
      urgentOpenNow,
      trackBuckets: Object.values(trackBuckets),
      monthBuckets,
      renewalEvents,
      staffLeaderboard
    };
  }

  function exportRetentionReportCSV(periodKey = "all") {
    const stats = computeRetentionAnalytics(periodKey);
    const lines = [];
    lines.push("CHỈ SỐ TỔNG HỢP HẬU MÃI & GIA HẠN,GIÁ TRỊ");
    lines.push('"Tổng số tiệm trong hệ thống",' + stats.totalClients);
    lines.push('"Số tiệm đang Active",' + stats.activeCount);
    lines.push('"Số tiệm Tạm dừng / Ngừng DV",' + stats.pausedChurnedCount);
    lines.push('"Tỷ lệ Giữ chân khách hàng (Retention Rate %)","' + stats.retentionRatePct + '%"');
    lines.push('"Tỷ lệ Khách tái ký từ Kỳ 2+ (%)","' + stats.repeatCycleRatePct + '%"');
    lines.push('"Doanh thu Gia hạn & Upsell trong kỳ ($)",' + stats.totalExpansionRevenueInPeriod);
    lines.push('"  - Trong đó Doanh thu Gia hạn ($)",' + stats.renewalRevenueInPeriod);
    lines.push('"  - Trong đó Doanh thu Upsell ($)",' + stats.upsellRevenueInPeriod);
    lines.push('"Tổng giá trị vòng đời tích lũy LTV ($)",' + stats.totalLtvAllTime);
    lines.push('"Dự kiến doanh thu đáo hạn 30 ngày tới ($)",' + stats.upcoming30dRenewalPipeline);
    lines.push('"Tỷ lệ giải quyết phiếu Support (%)","' + stats.supportResolutionRatePct + '%"');
    lines.push("");
    lines.push("CHI TIẾT GIAO DỊCH GIA HẠN & UPSELL");
    lines.push("Ngày thực hiện,Tên tiệm Nail,Tiểu bang,Loại giao dịch,Kỳ thứ,Gói mới,Chu kỳ,Số tiền ($),AM phụ trách,Ghi chú");
    for (const ev of stats.renewalEvents) {
      const row = [
        ev.at ? new Date(ev.at).toLocaleDateString("vi-VN") : "",
        ev.salonName,
        ev.stateCode,
        ev.type === "upsell" ? "Nâng cấp (Upsell)" : "Tái ký (Gia hạn)",
        "Kỳ #" + ev.cycleNumber,
        ev.newPackage,
        ev.billingCycle,
        ev.amount,
        ev.actor,
        ev.note
      ];
      lines.push(row.map((v) => '"' + String(v !== undefined ? v : "").replace(/"/g, '""') + '"').join(","));
    }
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    triggerDownload(blob, "SimpleCRM_BaoCao_GiaHan_Retention_" + new Date().toISOString().slice(0, 10) + ".csv");
  }

  function generateClientReportToken() {
    try {
      if (window.crypto && window.crypto.getRandomValues) {
        const bytes = new Uint8Array(12);
        window.crypto.getRandomValues(bytes);
        return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
      }
    } catch (_) {}
    return (
      "rpt" +
      Date.now().toString(36) +
      Math.random().toString(36).slice(2, 10) +
      Math.random().toString(36).slice(2, 8)
    ).slice(0, 24);
  }

  function buildClientReportUrl(client, lang = "vi") {
    if (!client) return "";
    const tok = String(client.reportToken || "").trim() || generateClientReportToken();
    const cleanLang = lang === "en" ? "en" : "vi";
    const path = window.location.pathname || "";
    const origin = window.location.protocol.startsWith("http") ? window.location.origin : "";
    if (origin && (path.includes("/ops/") || path.endsWith("/ops"))) {
      const baseCrm = path.replace(/\/ops(?:\/.*)?$/, "");
      return origin + baseCrm + "/report.php?k=" + encodeURIComponent(tok) + "&lang=" + cleanLang;
    }
    if (activeServerBase && /^https?:\/\//i.test(activeServerBase)) {
      const cleanBase = activeServerBase.replace(/\/(ops|sale)\/?$/i, "").replace(/\/+$/, "");
      return cleanBase + "/report.php?k=" + encodeURIComponent(tok) + "&lang=" + cleanLang;
    }
    return "../report.php?k=" + encodeURIComponent(tok) + "&lang=" + cleanLang;
  }

  async function ensureClientReportToken(clientId, forceRegenerate = false) {
    const existing = memoryClients.find((c) => c.id === clientId);
    if (!existing) return "";
    if (!forceRegenerate && existing.reportToken && existing.reportToken.length >= 12) {
      return existing.reportToken;
    }
    const nextToken = generateClientReportToken();
    await updateClient(
      clientId,
      { reportToken: nextToken },
      {
        author: "AM System",
        text: forceRegenerate
          ? "🔄 Đã tạo mới mã bảo mật Link Báo Cáo Trực Tiếp cho chủ tiệm (link cũ đã vô hiệu hóa)."
          : "🔗 Đã kích hoạt Link Báo Cáo Tiến Độ Trực Tiếp cho chủ tiệm."
      }
    );
    return nextToken;
  }

  function openClientReportPreview(client, lang = "vi") {
    if (!client) return;
    const isHostingerPhp =
      window.location.protocol.startsWith("http") &&
      window.location.hostname !== "127.0.0.1" &&
      window.location.hostname !== "localhost" &&
      (window.location.pathname.includes("/ops/") || activeApiType === "php");
    if (isHostingerPhp) {
      window.open(buildClientReportUrl(client, lang), "_blank", "noopener");
      return;
    }
    // Chế độ xem trước trực tiếp (Offline / Localhost) hiển thị đúng giao diện report.php chuẩn thương hiệu
    const isEn = lang === "en";
    const escHtml = (s) =>
      String(s == null ? "" : s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    const m = client.metrics || {};
    const baseR = Number(m.baselineRating || 0).toFixed(1);
    const curR = Number(m.currentRating || m.baselineRating || 0).toFixed(1);
    const deltaR = (Number(curR) - Number(baseR)).toFixed(1);
    const baseRev = Number(m.baselineReviews || 0);
    const curRev = Number(m.currentReviews || baseRev);
    const deltaRev = curRev - baseRev;
    const delivs = (client.deliverables || [])
      .map((d) => {
        const c = Number(d.completed || 0);
        const t = Math.max(1, Number(d.target || 1));
        const pct = Math.min(100, Math.round((c / t) * 100));
        return `<div style="margin-bottom:10px;"><div style="display:flex;justify-content:space-between;font-size:13.5px;font-weight:700;margin-bottom:4px;"><span>${escHtml(d.label)}</span><span style="color:#0F766E;">${c} / ${t} ${escHtml(d.unit || "")} (${pct}%)</span></div><div style="height:8px;border-radius:99px;background:#E2E8F0;overflow:hidden;"><div style="height:100%;width:${pct}%;background:linear-gradient(90deg,#0F766E,#14B8A6);"></div></div></div>`;
      })
      .join("");
    const tasksHtml = (client.tasks || [])
      .map((tk) => `<div style="display:flex;justify-content:space-between;padding:9px 12px;border-radius:8px;border:1px solid ${tk.done ? "#CCFBF1" : "#E2E8F0"};background:${tk.done ? "#F0FDFA" : "#FAFCFC"};font-size:13px;margin-bottom:6px;"><span>${tk.done ? "✅" : "⏳"} ${escHtml(tk.title)}</span><strong style="color:${tk.done ? "#0F766E" : "#64748B"};">${tk.done ? (isEn ? "Completed" : "Hoàn thành") : (isEn ? "In Progress" : "Đang triển khai")}</strong></div>`)
      .join("");
    const html = `<!DOCTYPE html><html lang="${isEn ? "en" : "vi"}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escHtml(client.salonName)} — Live Report Preview</title><style>body{margin:0;background:#F6F8F8;color:#0F172A;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Inter',sans-serif;padding:20px 14px 40px;}.w{max-width:820px;margin:0 auto;display:flex;flex-direction:column;gap:14px;}.c{background:#fff;border:1px solid #E2E8F0;border-radius:14px;padding:18px 20px;}.hero{background:#0B2A24;color:#fff;border-radius:14px;padding:18px 20px;display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;}.kgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;}.kbox{background:#FAFDFC;border:1px solid #E2E8F0;border-top:2.5px solid #0F766E;border-radius:10px;padding:13px 15px;}</style></head><body><div class="w"><div class="c" style="border-top:3px solid #0B2A24;"><div style="font-size:11px;font-weight:800;letter-spacing:.06em;color:#0F766E;">SIMPLE MARKETING US • ${isEn ? "LIVE PERFORMANCE REPORT" : "BÁO CÁO HIỆU QUẢ TRỰC TIẾP"}</div><h1 style="margin:4px 0 0;font-size:21px;color:#0B2A24;">${escHtml(client.salonName)}</h1></div><div class="hero"><div><div style="font-size:11px;color:#99F6E4;font-weight:700;">${isEn ? "CLIENT" : "CHỦ TIỆM"}</div><div style="font-weight:700;margin-top:3px;">${escHtml(client.ownerName)} • ${escHtml(client.stateCode || "")}</div></div><div><div style="font-size:11px;color:#99F6E4;font-weight:700;">${isEn ? "ACTIVE PLAN" : "GÓI DỊCH VỤ"}</div><div style="font-weight:700;margin-top:3px;">${escHtml(client.packageName)} (${escHtml(client.billingCycle)})</div></div><div><div style="font-size:11px;color:#99F6E4;font-weight:700;">${isEn ? "PERIOD" : "THỜI HẠN"}</div><div style="font-weight:700;margin-top:3px;">${escHtml((client.startDate || "").slice(0, 10))} → ${escHtml((client.expiresAt || "").slice(0, 10))}</div></div></div><div class="c"><h2 style="margin:0 0 12px;font-size:15px;color:#0B2A24;">📈 ${isEn ? "Before → After Growth" : "Tăng Trưởng Trước → Sau"}</h2><div class="kgrid"><div class="kbox"><div style="font-size:12px;color:#64748B;">Google Maps Rating</div><div style="font-size:24px;font-weight:800;color:#0B2A24;margin:4px 0;">${curR} ★ ${Number(deltaR) > 0 ? `<span style="font-size:12px;background:#CCFBF1;color:#0F766E;padding:2px 7px;border-radius:6px;">+${deltaR} ★</span>` : ""}</div><div style="font-size:12px;color:#64748B;">${isEn ? "Initial" : "Ban đầu"}: ${baseR} ★</div></div><div class="kbox"><div style="font-size:12px;color:#64748B;">Google Reviews</div><div style="font-size:24px;font-weight:800;color:#0B2A24;margin:4px 0;">${curRev} ${deltaRev > 0 ? `<span style="font-size:12px;background:#CCFBF1;color:#0F766E;padding:2px 7px;border-radius:6px;">+${deltaRev}</span>` : ""}</div><div style="font-size:12px;color:#64748B;">${isEn ? "Initial" : "Ban đầu"}: ${baseRev}</div></div><div class="kbox"><div style="font-size:12px;color:#64748B;">Website &amp; SEO</div><div style="font-size:15px;font-weight:700;color:#0B2A24;margin:6px 0;">${escHtml(m.currentWebSeo || m.baselineWebSeo || "—")}</div></div></div></div><div class="c"><h2 style="margin:0 0 12px;font-size:15px;color:#0B2A24;">🎯 ${isEn ? "Deliverables Progress" : "Tiến Độ Sản Lượng Cam Kết"}</h2>${delivs || "—"}</div><div class="c"><h2 style="margin:0 0 12px;font-size:15px;color:#0B2A24;">✅ ${isEn ? "Milestones" : "Hạng Mục Triển Khai"}</h2>${tasksHtml || "—"}</div></div></body></html>`;
    const win = window.open("", "_blank", "width=920,height=820");
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    }
  }

  async function createClientOnboardingLink(clientId, lang = "en") {
    const client = memoryClients.find((c) => c.id === clientId);
    if (!client) return null;
    const cleanLang = lang === "vi" ? "vi" : "en";
    const tok = String(client.onboardingToken || "").trim() || generateClientReportToken();
    const gSitesDefault = "https://sites.google.com/view/simplemarketing-cngngknailsalo/full-page-embed";

    let onboardingUrl = "";
    const path = window.location.pathname || "";
    const origin = window.location.protocol.startsWith("http") ? window.location.origin : "";
    if (origin && (path.includes("/ops/") || path.endsWith("/ops"))) {
      const baseCrm = path.replace(/\/ops(?:\/.*)?$/, "");
      onboardingUrl = origin + baseCrm + "/onboarding.php?k=" + encodeURIComponent(tok) + "&lang=" + cleanLang;
    } else if (activeServerBase && /^https?:\/\//i.test(activeServerBase) && activeApiType === "php") {
      const cleanBase = activeServerBase.replace(/\/(ops|sale)\/?$/i, "").replace(/\/+$/, "");
      onboardingUrl = cleanBase + "/onboarding.php?k=" + encodeURIComponent(tok) + "&lang=" + cleanLang;
    } else {
      onboardingUrl = "https://simplemarketingus.com/crm/onboarding.php?k=" + encodeURIComponent(tok) + "&lang=" + cleanLang;
    }

    if (activeApiType === "php" || path.includes("/ops")) {
      try {
        const res = await fetch("api.php?action=salon_onboarding", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: tok,
            opsClientId: client.id,
            leadId: client.external_lead_id || "",
            salonName: client.salonName || "",
            ownerName: client.ownerName || "",
            phone: client.mobilePhone || client.phone || "",
            salonPhone: client.salonPhone || "",
            email: client.email || "",
            address: client.address || "",
            stateCode: client.stateCode || "CA",
            googleMapsUrl: (client.vault && client.vault.googleMapsUrl) || "",
            packageName: client.packageName || "",
            includesPos: Boolean(client.hasHardware),
            defaultLang: cleanLang,
            googleSitesUrl: gSitesDefault,
            salesRep: client.salesRep || "Setup Team"
          })
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.ok && data.onboardingUrl) onboardingUrl = data.onboardingUrl;
        }
      } catch (_) {}
    }

    const nextVault = Object.assign({}, client.vault || {}, { onboardingFormUrl: onboardingUrl });
    await updateClient(
      client.id,
      { onboardingToken: tok, vault: nextVault },
      { author: "Setup", text: "📋 Đã tạo Link Form Setup 1-Chạm (simplemarketingus.com): " + onboardingUrl }
    );
    return { token: tok, url: onboardingUrl };
  }

  window.FulfillmentDataService = {
    init,
    subscribe,
    getClients,
    computeClientSignals,
    receiveClosedDeal,
    simulateColdCallDeal,
    syncClosedWonFromColdCall,
    discoverAndSyncOnlineServer,
    syncWithOnlineServer,
    updateClient,
    updatePackageDates,
    togglePauseSubscription,
    moveClientStage,
    updateDeliverable,
    addDeliverableItem,
    addMarketingLog,
    createSupportTicket,
    updateSupportTicket,
    setClientHealthOverride,
    recordAmCareNote,
    renewSubscription,
    renewOrUpsellClient: renewSubscription,
    deleteClient,
    clearSampleDataOnly,
    restoreSampleSalons,
    clearAllClients,
    importFromText,
    exportToJSON,
    exportToCSV,
    getMessageTemplates,
    pullMessageTemplatesFromServer,
    saveMessageTemplate,
    deleteMessageTemplate,
    resetDefaultMessageTemplates,
    computeRetentionAnalytics,
    exportRetentionReportCSV,
    getBridgeStatus,
    saveBridgeConfig,
    getColdCallAppUrl,
    getShareableOnlineUrl,
    getCurrentAuthUser,
    isCurrentUserAdmin,
    buildClientReportUrl,
    ensureClientReportToken,
    openClientReportPreview,
    createClientOnboardingLink,
    runAutoSaveNow,
    getAutoSaveState,
    registerDraftAutoSave,
    markDirty
  };
})();
