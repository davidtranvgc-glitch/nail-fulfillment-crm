// ==========================================================================
// Simple CRM — Multi-Device Online Sync & 10-Second Auto-Save Data Service
// Khắc phục triệt để lỗi mở trang Web mới / trình duyệt mới không đồng bộ dữ liệu:
//   1. Tự động dò cổng HTTPS Relay Tunnel trực tiếp từ GitHub (live-relay.json) + Local 8895/8896
//   2. Cơ chế PULL-FIRST khi vừa mở trang mới: Tải toàn bộ thẻ Kanban & đơn Closed Won từ Server về ngay
//   3. Đồng bộ Delta 2 chiều (Upsert + Tombstone Delete + Hàng đợi cứu dữ liệu Offline) mỗi 3.5s & Auto-save 10s
//   4. Hỗ trợ song song Firebase Realtime Database Room (Online 24/7 kể cả khi tắt máy chủ)
// ==========================================================================

(function () {
  "use strict";

  const Catalog = window.FulfillmentCatalog;
  const IDB_NAME = "NailFulfillmentCRM_DB_v1";
  const IDB_VERSION = 1;
  const STORE_CLIENTS = "clients";

  const COLDCALL_IDB_NAMES = ["NailSalesCRM_Online_v1", "NailSalesCRM_Online_v2"];
  const LS_MIRROR_KEY = "simple_crm_fulfillment_clients_v1";
  const LS_BRIDGE_CFG_KEY = "simple_crm_fulfillment_bridge_cfg_v1";
  const LS_DEMO_PURGED_FLAG = "simple_crm_purged_demo_seeds_v2";
  const LS_LAST_AUTOSAVE_KEY = "simple_crm_last_autosave_at_v1";
  const LS_PENDING_DELTA_KEY = "simple_crm_fulfillment_pending_delta_v1";
  const LS_DISMISSED_EXT_KEY = "simple_crm_fulfillment_dismissed_leads_v1";

  // Khóa dùng chung 100% với Simple CRM Cold Call
  const LS_SHARED_CLOUD_URL = "nailflow_cloud_db_url";
  const LS_SHARED_CLOUD_ROOM = "nailflow_cloud_room";
  const LS_SHARED_RELAY_URL = "simplecrm_mail_relay_url";
  const LS_WON_OUTBOX_KEY = "simple_crm_won_outbox_v1";
  const LS_FULFILLMENT_STATUS_MAP = "simple_crm_fulfillment_status_map_v1";

  // API GitHub Contents (Zero CDN cache) để lấy link HTTPS Tunnel mới nhất từ máy chủ chính
  const GH_LIVE_RELAY_API = "https://api.github.com/repos/davidtranvgc-glitch/nailflow-crm/contents/live-relay.json";
  const GH_LIVE_RELAY_RAW = "https://davidtranvgc-glitch.github.io/nailflow-crm/live-relay.json";

  const AUTOSAVE_INTERVAL_MS = 10000; // Tự lưu định kỳ 10 giây/lần
  const ONLINE_POLL_INTERVAL_MS = 3500; // Đồng bộ realtime đa trình duyệt mỗi 3.5 giây

  let dbPromise = null;
  let memoryClients = [];
  const subscribers = new Set();
  const draftFlushCallbacks = new Set();

  let syncChannel = null;
  let bridgeChannel = null;

  // Trạng thái kết nối Server Online / Hostinger PHP / Tunnel / Cloud
  let activeServerBase = ""; // "" (cùng origin Hostinger PHP) hoặc "http://127.0.0.1:8895" / "https://..."
  let hasActiveServer = false;
  let activeApiType = "none"; // "php" | "ps" | "none"
  let onlineSyncState = "connecting"; // "connecting" | "online" | "local"
  let onlineSyncLabel = "Đang kết nối đồng bộ...";
  let lastKnownFulfillRev = 0;
  let lastKnownSalesRev = 0;
  let consecutiveSyncFailures = 0;
  let isPullingOrPushing = false;
  let onlinePollTimer = null;

  // Hàng đợi thay đổi chưa đẩy lên Server (bảo vệ 100% khi rớt mạng tạm thời)
  let pendingDelta = loadPendingDelta();
  let dismissedExternalIds = loadDismissedExtIds();

  // Trạng thái Auto-Save 10s/lần
  let autoSaveTimer = null;
  let isAutoSaving = false;
  let hasUnsavedChanges = false;
  let lastAutoSavedAt = localStorage.getItem(LS_LAST_AUTOSAVE_KEY) || new Date().toISOString();
  let autoSaveCount = 0;

  // Firebase Realtime Database instances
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

  function isLegacySeedClient(c) {
    if (!c) return false;
    const id = String(c.id || "");
    const ext = String(c.external_lead_id || "");
    const salon = String(c.salonName || "");
    const phone = String(c.normalizedPhone || c.phone || "").replace(/\D/g, "");
    if (c.isDemo) return true;
    if (id.startsWith("client_seed_") || id.startsWith("DEMO_")) return true;
    if (ext.startsWith("CC-WEBHOOK-") || ext.startsWith("DEMO_")) return true;
    if (/\[MẪU\]/i.test(salon) || /Sync Test/i.test(salon)) return true;
    if (/^\d{3}55501\d{2}$/.test(phone.slice(-10))) return true;
    const seedExtIds = new Set([
      "CC-WON-1041", "CC-WON-1035", "CC-WON-1049",
      "CC-WON-1028", "CC-WON-1022", "CC-WON-0912",
      "CC-WON-0804", "CC-WON-0988", "CC-WON-0945"
    ]);
    return seedExtIds.has(ext);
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
      try {
        localStorage.setItem(LS_SHARED_CLOUD_URL, bridgeConfig.firebaseDbUrl);
      } catch (_) {}
    } else {
      try {
        localStorage.removeItem(LS_SHARED_CLOUD_URL);
      } catch (_) {}
    }

    if (bridgeConfig.firebaseRoom) {
      bridgeConfig.firebaseRoom = bridgeConfig.firebaseRoom.trim() || "nailflow-7445-main";
      try {
        localStorage.setItem(LS_SHARED_CLOUD_ROOM, bridgeConfig.firebaseRoom);
      } catch (_) {}
    }

    if (bridgeConfig.relayServerUrl !== undefined) {
      bridgeConfig.relayServerUrl = String(bridgeConfig.relayServerUrl || "").trim().replace(/\/+$/, "");
      try {
        if (bridgeConfig.relayServerUrl) {
          localStorage.setItem(LS_SHARED_RELAY_URL, bridgeConfig.relayServerUrl);
        }
      } catch (_) {}
    }

    try {
      localStorage.setItem(LS_BRIDGE_CFG_KEY, JSON.stringify(bridgeConfig));
    } catch (_) {}

    if (bridgeConfig.firebaseDbUrl) {
      connectFirebaseRealtimeRoom();
    } else {
      detachFirebaseRealtimeRoom();
    }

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
    if (bridgeConfig.firebaseDbUrl) {
      qs.set("cloud", bridgeConfig.firebaseDbUrl);
      qs.set("room", bridgeConfig.firebaseRoom || "nailflow-7445-main");
    } else if (activeServerBase && /^https:\/\//i.test(activeServerBase)) {
      qs.set("relay", activeServerBase);
    } else if (bridgeConfig.relayServerUrl && /^https:\/\//i.test(bridgeConfig.relayServerUrl)) {
      qs.set("relay", bridgeConfig.relayServerUrl);
    }
    return qs.toString() ? base + "?" + qs.toString() : base;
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
        const store = tx.objectStore(STORE_CLIENTS);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
      if (Array.isArray(rows)) {
        if (rows.length > 0) return rows;
        const mirrorRaw = localStorage.getItem(LS_MIRROR_KEY);
        if (mirrorRaw !== null) {
          const parsedMirror = JSON.parse(mirrorRaw);
          if (Array.isArray(parsedMirror)) return parsedMirror;
        }
        return [];
      }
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
    try {
      localStorage.setItem(LS_LAST_AUTOSAVE_KEY, lastAutoSavedAt);
    } catch (_) {}
  }

  async function writeLocalOnly(clientsList) {
    memoryClients = clientsList;
    try {
      localStorage.setItem(LS_MIRROR_KEY, JSON.stringify(clientsList));
    } catch (_) {}

    try {
      const db = await openIndexedDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_CLIENTS, "readwrite");
        const store = tx.objectStore(STORE_CLIENTS);
        store.clear();
        for (const c of clientsList) {
          store.put(c);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (_) {}

    publishReverseStatusMapToSharedStorage(clientsList);
    stampAutoSaveNow();
  }

  async function saveSingleClientEverywhere(client, skipRemotePush = false) {
    const idx = memoryClients.findIndex((c) => c.id === client.id);
    if (idx >= 0) {
      memoryClients = [
        ...memoryClients.slice(0, idx),
        client,
        ...memoryClients.slice(idx + 1)
      ];
    } else {
      memoryClients = [client, ...memoryClients];
    }

    try {
      localStorage.setItem(LS_MIRROR_KEY, JSON.stringify(memoryClients));
    } catch (_) {}

    try {
      const db = await openIndexedDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_CLIENTS, "readwrite");
        tx.objectStore(STORE_CLIENTS).put(client);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (_) {}

    publishReverseStatusMapToSharedStorage(memoryClients);
    stampAutoSaveNow();

    if (!skipRemotePush) {
      broadcastSyncEvent({ type: "client_upserted", clientId: client.id });
      queueClientUpsertDelta(client);
      flushPendingDeltaToServer();
      pushSingleClientToFirebase(client);
      pushReverseStatusToColdCall(client);
    }
  }

  // ==========================================================================
  // DÒ TÌM CỔNG ĐỒNG BỘ ONLINE TỰ ĐỘNG & ĐỒNG BỘ PULL-FIRST ĐA TRÌNH DUYỆT
  // Khi mở trang web trên bất kỳ trình duyệt mới / máy tính mới / điện thoại nào:
  //   1. Tự lấy địa chỉ HTTPS Cloudflare Tunnel mới nhất từ GitHub (live-relay.json)
  //   2. Kết nối tới /api/fulfillment-sync trên Server trung tâm
  //   3. Tải toàn bộ danh sách khách đang vận hành + khách Closed Won về ngay lập tức!
  // ==========================================================================
  async function fetchLiveRelayUrlsFromGithub() {
    const found = [];
    // Nguồn 1: GitHub Contents API (Zero CDN cache — luôn lấy đúng link Tunnel vừa bật!)
    try {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const t = ctrl ? setTimeout(() => ctrl.abort(), 3500) : null;
      const res = await fetch(GH_LIVE_RELAY_API, {
        cache: "no-store",
        signal: ctrl ? ctrl.signal : undefined
      });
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

    // Nguồn 2: GitHub Pages raw file fallback
    try {
      const ctrl2 = typeof AbortController !== "undefined" ? new AbortController() : null;
      const t2 = ctrl2 ? setTimeout(() => ctrl2.abort(), 2800) : null;
      const r2 = await fetch(GH_LIVE_RELAY_RAW + "?t=" + Date.now(), {
        cache: "no-store",
        signal: ctrl2 ? ctrl2.signal : undefined
      });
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

  async function tryFetchPingJson(pingUrl, timeoutMs) {
    try {
      if (window.SimpleCRMPinGate && typeof window.SimpleCRMPinGate.waitUntilUnlocked === "function") {
        await window.SimpleCRMPinGate.waitUntilUnlocked();
      }
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || 3500) : null;
      const res = await fetch(pingUrl, {
        cache: "no-store",
        signal: ctrl ? ctrl.signal : undefined
      });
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

    // 1. Ưu tiên dò Hostinger PHP (api.php?action=ping) khi chạy trên Hosting hoặc domain riêng
    if (!isLocalOrTunnel) {
      const phpUrl = clean ? clean + "/api.php?action=ping" : "api.php?action=ping";
      const phpInfo = await tryFetchPingJson(phpUrl, timeoutMs || 3500);
      if (phpInfo) {
        return { base: clean, apiType: "php", info: phpInfo };
      }
    }

    // 2. Dò cổng PowerShell / Node (/api/ping)
    const psUrl = clean ? clean + "/api/ping" : "/api/ping";
    const psInfo = await tryFetchPingJson(psUrl, timeoutMs || 3500);
    if (psInfo) {
      return { base: clean, apiType: psInfo.mode === "server_php" ? "php" : "ps", info: psInfo };
    }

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
    const isLocalLoopbackHost =
      window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost";
    const isHttpSameOrigin = window.location.protocol.startsWith("http") && !isGithubPages;

    let connected = null;

    // Nếu chạy cục bộ trên cổng 8896 -> kết nối trực tiếp vào cổng trung tâm 8895 trước để dùng chung 100% Database với bản Online!
    if (isLocalLoopbackHost && window.location.port !== "8895") {
      connected = await probeFulfillmentEndpoint("http://127.0.0.1:8895", 1500);
    }

    // ƯU TIÊN SỐ 1 TRÊN HOSTING: Nếu đang chạy trực tiếp trên Hostinger (/crm/ops/) -> Kết nối api.php ngay lập tức (< 50ms)!
    if (!connected && isHttpSameOrigin) {
      connected = await probeFulfillmentEndpoint("", 3500);
    }

    if (!connected) {
      const urlParams = new URLSearchParams(window.location.search);
      const paramRelay = (urlParams.get("relay") || "").trim().replace(/\/+$/, "");
      const savedRelay = (localStorage.getItem(LS_SHARED_RELAY_URL) || bridgeConfig.relayServerUrl || "").trim().replace(/\/+$/, "");
      const ghRelays = await fetchLiveRelayUrlsFromGithub();

      const candidates = [];
      if (paramRelay) candidates.push(paramRelay);
      if (!window.location.protocol.startsWith("https:")) {
        candidates.push("http://127.0.0.1:8895");
      }
      if (savedRelay && !candidates.includes(savedRelay)) candidates.push(savedRelay);
      for (const gr of ghRelays) {
        if (!candidates.includes(gr)) candidates.push(gr);
      }
      if (!window.location.protocol.startsWith("https:")) {
        candidates.push("http://127.0.0.1:8896");
      }

      for (const cand of candidates) {
        if (cand !== "" && !/^https?:\/\//i.test(cand)) continue;
        const isLocalLoopback = cand.includes("127.0.0.1") || cand.includes("localhost");
        const hit = await probeFulfillmentEndpoint(cand, isLocalLoopback ? 1300 : 4200);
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

      const discoveredHttps =
        (connected.base && /^https:\/\//i.test(connected.base) ? connected.base : "") ||
        (connected.info && connected.info.publicUrl && /^https:\/\//i.test(connected.info.publicUrl)
          ? connected.info.publicUrl.trim().replace(/\/+$/, "")
          : "");
      if (discoveredHttps && activeApiType !== "php") {
        try {
          localStorage.setItem(LS_SHARED_RELAY_URL, discoveredHttps);
          bridgeConfig.relayServerUrl = discoveredHttps;
        } catch (_) {}
      }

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

      // QUAN TRỌNG: Ngay khi vừa kết nối từ trình duyệt mới -> PULL toàn bộ dữ liệu từ Server về trước!
      await syncWithOnlineServer(true);
      startOnlinePollingLoop();
      return activeServerBase;
    }

    activeServerBase = "";
    hasActiveServer = false;
    activeApiType = "none";
    if (fbAttached) {
      updateOnlineSyncBadge("online", "Firebase Cloud Live");
    } else {
      updateOnlineSyncBadge("local", "Lưu cục bộ (Chờ kết nối Server)");
    }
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

    // Hợp nhất danh sách nhật ký (logs) không làm mất bất kỳ dòng lịch sử nào
    const logMap = new Map();
    for (const lg of [...(newer.logs || []), ...(older.logs || [])]) {
      if (lg && lg.id && !logMap.has(lg.id)) {
        logMap.set(lg.id, lg);
      }
    }
    const mergedLogs = Array.from(logMap.values()).sort((a, b) =>
      String(b.at || "").localeCompare(String(a.at || ""))
    );

    return sanitizeClientRecord({
      ...older,
      ...newer,
      logs: mergedLogs
    });
  }

  async function flushPendingDeltaToServer() {
    if (!hasActiveServer) return false;
    const syncUrl = getFulfillmentSyncEndpoint("");

    const upsertList = Object.values(pendingDelta.upserts || {});
    const deletedList = Object.keys(pendingDelta.deletedIds || {});
    const wantClear = Boolean(pendingDelta.clearAllRequested);

    if (!wantClear && upsertList.length === 0 && deletedList.length === 0) {
      return true;
    }

    try {
      const bodyPayload = wantClear
        ? { action: "clear_all" }
        : {
            action: "push",
            upserts: upsertList,
            deletedIds: deletedList
          };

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
              if (cur && cur.lastUpdatedAt === item.lastUpdatedAt) {
                delete pendingDelta.upserts[item.id];
              }
            }
            for (const did of deletedList) {
              delete pendingDelta.deletedIds[did];
            }
          }
          savePendingDelta();
          if (typeof data.revision === "number") {
            lastKnownFulfillRev = Math.max(lastKnownFulfillRev, data.revision);
          }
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
    if (isPullingOrPushing) return { synced: false };
    if (!hasActiveServer) {
      return { synced: false };
    }

    isPullingOrPushing = true;
    try {
      // 1. Nếu có thao tác xóa/sửa đang nằm trong hàng đợi của chính máy này -> đẩy lên trước
      await flushPendingDeltaToServer();

      // 2. Kéo dữ liệu mới từ Server trung tâm về (Pull-First cho máy mới đăng nhập!)
      const sinceRev = forceFullPull ? 0 : lastKnownFulfillRev;
      const salesSince = forceFullPull ? 0 : lastKnownSalesRev;
      const url = getFulfillmentSyncEndpoint(
        "since=" + sinceRev + "&salesSince=" + salesSince + "&t=" + Date.now()
      );

      if (window.SimpleCRMPinGate && typeof window.SimpleCRMPinGate.waitUntilUnlocked === "function") {
        await window.SimpleCRMPinGate.waitUntilUnlocked();
      }
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
      const res = await fetch(url, {
        cache: "no-store",
        signal: ctrl ? ctrl.signal : undefined
      });
      if (timer) clearTimeout(timer);

      if (!res.ok) {
        consecutiveSyncFailures += 1;
        if (consecutiveSyncFailures >= 2) {
          activeServerBase = "";
          hasActiveServer = false;
          updateOnlineSyncBadge("connecting", "Đang dò lại cổng Online...");
        }
        return { synced: false };
      }

      consecutiveSyncFailures = 0;
      const payload = await res.json();
      if (!payload || !payload.ok) return { synced: false };

      if (typeof payload.revision === "number") {
        lastKnownFulfillRev = payload.revision;
      }
      if (typeof payload.salesRevision === "number") {
        lastKnownSalesRev = payload.salesRevision;
      }

      if (payload.upToDate && !forceFullPull) {
        return { synced: true, upToDate: true };
      }

      const remoteClientsObj = payload.clients || {};
      const remoteDeletedObj = payload.deletedIds || {};
      const remoteWonLeads = Array.isArray(payload.wonLeads) ? payload.wonLeads : [];
      const hasActiveWonSnapshot = Array.isArray(payload.activeWonLeadIds);
      const activeWonIdSet = new Set(hasActiveWonSnapshot ? payload.activeWonLeadIds : []);
      const activeWonPhoneSet = new Set(Array.isArray(payload.activeWonPhones) ? payload.activeWonPhones : []);

      const localMap = new Map(memoryClients.map((c) => [c.id, c]));
      let localChanged = false;
      const revokedClientIds = [];
      const activeRemoteWonKeys = new Set();
      for (const wl of remoteWonLeads) {
        if (!wl || wl.isDemo || isLegacySeedClient(wl)) continue;
        if (wl.id) activeRemoteWonKeys.add("id:" + String(wl.id).trim());
        const wp = Catalog.normalizeUSPhone(wl.phone);
        if (wp && wp.length === 10) activeRemoteWonKeys.add("phone:" + wp);
      }

      // Dọn ngay mọi bản ghi mẫu / ảo hoặc các hồ sơ mà bên CRM Sale đã đổi khỏi trạng thái Chốt Thành Công / đã xóa ticket!
      for (const [cid, cItem] of localMap.entries()) {
        if (isLegacySeedClient(cItem)) {
          localMap.delete(cid);
          revokedClientIds.push(cid);
          localChanged = true;
          continue;
        }
        if (hasActiveWonSnapshot && cItem.external_lead_id && String(cItem.external_lead_id).startsWith("L_")) {
          const stillWonById = activeWonIdSet.has(cItem.external_lead_id);
          const stillWonByPhone = cItem.normalizedPhone && activeWonPhoneSet.has(cItem.normalizedPhone);
          if (!stillWonById && !stillWonByPhone) {
            localMap.delete(cid);
            revokedClientIds.push(cid);
            localChanged = true;
            continue;
          }
        }
        // Nếu Server đã đồng bộ xong mà bản ghi cục bộ không tồn tại trên Server & cũng không nằm trong hàng đợi pendingDelta -> xóa bản ghi cũ tồn đọng (tránh tự nạp lại data cũ)
        const hasPendingUpsert = Boolean(pendingDelta.upserts && pendingDelta.upserts[cid]);
        const matchesActiveWon =
          (cItem.external_lead_id && activeRemoteWonKeys.has("id:" + cItem.external_lead_id)) ||
          (cItem.normalizedPhone && activeRemoteWonKeys.has("phone:" + cItem.normalizedPhone));
        if (!remoteClientsObj[cid] && !hasPendingUpsert && !matchesActiveWon) {
          localMap.delete(cid);
          localChanged = true;
        }
      }

      // Áp dụng các thẻ đã bị xóa trên máy khác
      for (const delId of Object.keys(remoteDeletedObj)) {
        if (localMap.has(delId)) {
          localMap.delete(delId);
          localChanged = true;
        }
      }

      // Hợp nhất toàn bộ thẻ từ Server về trình duyệt hiện tại (kể cả trình duyệt mới tinh!)
      for (const cid of Object.keys(remoteClientsObj)) {
        if (remoteDeletedObj[cid]) continue;
        const rRaw = remoteClientsObj[cid];
        if (!rRaw || !rRaw.id || isLegacySeedClient(rRaw)) continue;
        if (pendingDelta.deletedIds[cid]) continue;
        if (
          hasActiveWonSnapshot &&
          rRaw.external_lead_id &&
          String(rRaw.external_lead_id).startsWith("L_") &&
          !activeWonIdSet.has(rRaw.external_lead_id)
        ) {
          revokedClientIds.push(cid);
          continue;
        }

        const existingLocal = localMap.get(cid);
        if (!existingLocal) {
          localMap.set(cid, sanitizeClientRecord(rRaw));
          localChanged = true;
        } else if ((rRaw.lastUpdatedAt || "") > (existingLocal.lastUpdatedAt || "")) {
          localMap.set(cid, mergeTwoClientRecords(existingLocal, rRaw));
          localChanged = true;
        }
      }

      if (localChanged) {
        await writeLocalOnly(Array.from(localMap.values()));
      }

      if (revokedClientIds.length > 0) {
        for (const rcid of revokedClientIds) {
          queueClientDeleteDelta(rcid);
        }
        await flushPendingDeltaToServer();
      }

      // Tự động tiếp nhận các khách Closed Won từ CRM Sale trên Server mà bảng Vận Hành chưa có
      let importedWonCount = 0;
      for (const wLead of remoteWonLeads) {
        if (!wLead || wLead.isDemo || isLegacySeedClient(wLead)) continue;
        const normP = Catalog.normalizeUSPhone(wLead.phone);
        const extId = String(wLead.id || "").trim();
        if (isExternalLeadDismissed(extId, normP)) continue;

        const existsInBoard = memoryClients.some(
          (c) =>
            (extId && c.external_lead_id === extId) ||
            (normP && normP.length === 10 && c.normalizedPhone === normP)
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

      // Kiểm tra thêm hàng đợi Webhook cục bộ nếu đang kết nối cổng 8896
      if (activeApiType === "ps" && (activeServerBase.includes("8896") || (!activeServerBase && window.location.port === "8896"))) {
        await pullWebhookQueueFromLocal8896();
      }

      return {
        synced: true,
        totalClients: memoryClients.length,
        importedWonCount
      };
    } catch (_) {
      return { synced: false };
    } finally {
      isPullingOrPushing = false;
    }
  }

  function startOnlinePollingLoop() {
    if (onlinePollTimer) clearInterval(onlinePollTimer);
    onlinePollTimer = setInterval(async () => {
      if (hasActiveServer) {
        await syncWithOnlineServer(false);
      } else {
        await discoverAndSyncOnlineServer(true);
      }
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

  // ==========================================================================
  // BỘ TỰ ĐỘNG LƯU ĐỊNH KỲ 10 GIÂY / LẦN (10-SECOND AUTO-SAVE ENGINE)
  // ==========================================================================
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
        try {
          await flushFn(reason);
        } catch (_) {}
      }

      await writeLocalOnly(memoryClients);

      // Đẩy mọi thay đổi tồn đọng & đồng bộ hai chiều với Server Online / Cloud
      if (hasActiveServer) {
        await syncWithOnlineServer(reason === "manual_click");
      } else {
        await discoverAndSyncOnlineServer(true);
      }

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
    autoSaveTimer = setInterval(() => {
      runAutoSaveNow("interval_10s");
    }, AUTOSAVE_INTERVAL_MS);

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

  // ==========================================================================
  // ĐỒNG BỘ NGƯỢC (REVERSE SYNC): CRM VẬN HÀNH -> CRM SALE COLD CALL
  // ==========================================================================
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
      shippingStatus: client.hasHardware ? (client.vault.shippingStatus || "Đang chuẩn bị") : "",
      trackingNumber: client.vault.trackingNumber || "",
      daysUntilExpiry: sig.daysUntilExpiry,
      isStagnantOrange: sig.isStagnantOrange,
      isExpiringRed: sig.isExpiringRed,
      updatedAt: client.lastUpdatedAt || new Date().toISOString()
    };
  }

  function publishReverseStatusMapToSharedStorage(clientsList) {
    try {
      const map = {};
      for (const c of clientsList) {
        const snap = buildReverseSnapshot(c);
        if (c.normalizedPhone) map["phone:" + c.normalizedPhone] = snap;
        if (c.external_lead_id) map["id:" + c.external_lead_id] = snap;
      }
      localStorage.setItem(LS_FULFILLMENT_STATUS_MAP, JSON.stringify(map));
    } catch (_) {}
  }

  async function pushReverseStatusToColdCall(client) {
    if (!bridgeConfig.autoReverseSyncToSale || isApplyingRemote) return;
    const snap = buildReverseSnapshot(client);

    if (bridgeChannel) {
      try {
        bridgeChannel.postMessage({
          type: "FULFILLMENT_STATUS_UPDATED",
          snapshot: snap
        });
      } catch (_) {}
    }

    updateSameOriginColdCallIDB(snap).catch(() => {});

    if (fbAttached && fbRoomRef && client.external_lead_id && !client.external_lead_id.startsWith("CC-")) {
      try {
        await fbRoomRef.child("leads").child(client.external_lead_id).update({
          salonName: client.salonName,
          ownerName: client.ownerName,
          email: client.email || "",
          dealPackage: client.packageName,
          dealValue: client.dealValue,
          fulfillment: snap,
          updatedAt: new Date().toISOString()
        });
      } catch (_) {}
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

  async function updateSameOriginColdCallIDB(snap) {
    if (!window.indexedDB) return;
    for (const dbName of COLDCALL_IDB_NAMES) {
      try {
        const dbs = window.indexedDB.databases ? await window.indexedDB.databases() : [{ name: dbName }];
        if (!dbs.some((d) => d && d.name === dbName)) continue;

        const db = await new Promise((resolve, reject) => {
          const req = window.indexedDB.open(dbName);
          req.onsuccess = (e) => resolve(e.target.result);
          req.onerror = () => reject(req.error);
        });

        if (!db.objectStoreNames.contains("leads")) {
          db.close();
          continue;
        }

        await new Promise((resolve) => {
          const tx = db.transaction("leads", "readwrite");
          const store = tx.objectStore("leads");

          const applyToRecord = (lead) => {
            if (!lead) return;
            lead.salonName = snap.salonName || lead.salonName;
            lead.ownerName = snap.ownerName || lead.ownerName;
            if (snap.email) lead.email = snap.email;
            lead.dealPackage = snap.dealPackage || lead.dealPackage;
            lead.dealValue = snap.dealValue || lead.dealValue;
            lead.fulfillment = snap;
            store.put(lead);
          };

          if (snap.external_lead_id) {
            const gReq = store.get(snap.external_lead_id);
            gReq.onsuccess = () => {
              if (gReq.result) {
                applyToRecord(gReq.result);
              } else if (snap.normalizedPhone && store.indexNames.contains("phone")) {
                const idxReq = store.index("phone").get(snap.normalizedPhone);
                idxReq.onsuccess = () => applyToRecord(idxReq.result);
              }
            };
          } else if (snap.normalizedPhone && store.indexNames.contains("phone")) {
            const idxReq = store.index("phone").get(snap.normalizedPhone);
            idxReq.onsuccess = () => applyToRecord(idxReq.result);
          }

          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            db.close();
            resolve();
          };
        });
        break;
      } catch (_) {}
    }
  }

  // ==========================================================================
  // ĐỒNG BỘ XUÔI: KÉO ĐƠN CLOSED WON TỪ CRM SALE COLD CALL
  // ==========================================================================
  function convertColdCallLeadToPayload(lead) {
    const tagsText = Array.isArray(lead.tags) && lead.tags.length > 0
      ? "Đặc điểm khách: " + lead.tags.join(", ") + "."
      : "";
    const recentLogs = Array.isArray(lead.callLogs)
      ? lead.callLogs
          .slice(0, 3)
          .map((lg) => (lg.by ? "[" + lg.by + "] " : "") + (lg.note || ""))
          .filter(Boolean)
          .join("\n")
      : "";

    const combinedNotes = [lead.handoverNote || "", tagsText, recentLogs]
      .filter((s) => String(s || "").trim() !== "")
      .join("\n");

    return {
      external_lead_id: lead.id || lead.leadId || "",
      salonName: lead.salonName || ("Tiệm Nail " + (lead.phone || "")),
      ownerName: lead.ownerName || "Chủ tiệm",
      phone: lead.phone || lead.formattedPhone || "",
      email: lead.email || "",
      tableCount: Number(lead.tableCount) || 12,
      address: lead.address || lead.region || "",
      stateCode: lead.stateCode || "",
      preferredLanguage: lead.preferredLanguage || "Tiếng Việt",
      salesRep: lead.assignedTo || lead.updatedBy || "Leon",
      salesHandoverNotes: combinedNotes || "Khách chốt đơn từ CRM Sale Cold Call chuyển sang.",
      packageName: lead.dealPackage || "Google Maps Review Lẻ - 50 Reviews",
      dealValue: Number(lead.dealValue) || 149,
      billingCycle: lead.billingCycle || "",
      paymentStatus: lead.paymentStatus || "Đã thanh toán",
      googleMapsUrl: lead.googleMapsUrl || ""
    };
  }

  async function syncClosedWonFromColdCall(options = {}) {
    const silent = Boolean(options.silent);

    // Nếu người dùng bấm đồng bộ thủ công -> ép kết nối & kéo toàn bộ dữ liệu từ Server Online về trước!
    if (!silent) {
      if (hasActiveServer) {
        await syncWithOnlineServer(true);
      } else {
        await discoverAndSyncOnlineServer(true);
      }
    }

    const collectedWonLeads = new Map();

    try {
      const rawOutbox = localStorage.getItem(LS_WON_OUTBOX_KEY);
      if (rawOutbox) {
        const parsed = JSON.parse(rawOutbox);
        const list = Array.isArray(parsed) ? parsed : Object.values(parsed || {});
        for (const item of list) {
          if (item && (item.phone || item.salonName)) {
            const key = item.id || item.external_lead_id || Catalog.normalizeUSPhone(item.phone);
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
              if (store.indexNames.contains("status")) {
                const idxReq = store.index("status").getAll("won");
                idxReq.onsuccess = () => resolve(idxReq.result || []);
                idxReq.onerror = () => resolve([]);
              } else {
                const allReq = store.getAll();
                allReq.onsuccess = () =>
                  resolve((allReq.result || []).filter((r) => r && r.status === "won"));
                allReq.onerror = () => resolve([]);
              }
            });
            for (const w of wonRows) {
              if (w && !w.isDemo) {
                collectedWonLeads.set(w.id || Catalog.normalizeUSPhone(w.phone), w);
              }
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
            if (l && l.status === "won" && !l.isDemo) {
              collectedWonLeads.set(l.id || k, l);
            }
          }
        }
      } catch (_) {}
    }

    if (bridgeConfig.firebaseDbUrl) {
      try {
        const fbBase =
          bridgeConfig.firebaseDbUrl.replace(/\/+$/, "") +
          "/nailflow_rooms/" +
          encodeURIComponent(bridgeConfig.firebaseRoom || "nailflow-7445-main");
        const res = await fetch(
          fbBase + '/leads.json?orderBy=%22status%22&equalTo=%22won%22',
          { cache: "no-store" }
        );
        if (res.ok) {
          const wonMap = (await res.json()) || {};
          for (const id of Object.keys(wonMap)) {
            const l = wonMap[id];
            if (l && !l.isDemo) {
              collectedWonLeads.set(l.id || id, l);
            }
          }
        }
      } catch (_) {}
    }

    let created = 0;
    let merged = 0;

    for (const rawLead of collectedWonLeads.values()) {
      if (isLegacySeedClient(rawLead)) continue;
      const payload = rawLead.packageName && rawLead.salesHandoverNotes
        ? rawLead
        : convertColdCallLeadToPayload(rawLead);

      const normPhone = Catalog.normalizeUSPhone(payload.phone);
      const extId = String(payload.external_lead_id || "").trim();
      if (silent && isExternalLeadDismissed(extId, normPhone)) continue;

      const alreadyExists = memoryClients.some(
        (c) =>
          (extId && c.external_lead_id === extId) ||
          (normPhone && normPhone.length === 10 && c.normalizedPhone === normPhone)
      );

      if (!alreadyExists) {
        const r = await receiveClosedDeal(payload, {
          source: "broadcast_bridge",
          silent: true
        });
        if (r.action === "created") created++;
      } else if (!silent) {
        const r = await receiveClosedDeal(payload, {
          source: "broadcast_bridge",
          duplicateStrategy: "merge",
          silent: true
        });
        if (r.action === "merged") merged++;
      }
    }

    if (created > 0 || merged > 0) {
      notifySubscribers({
        type: "coldcall_bulk_synced",
        created,
        merged
      });
    }

    return {
      foundWon: collectedWonLeads.size,
      totalClients: memoryClients.length,
      created,
      merged,
      onlineConnected: Boolean(hasActiveServer || fbAttached)
    };
  }

  // ==========================================================================
  // FIREBASE REALTIME DATABASE WEBSOCKET (< 150ms MULTI-USER ONLINE SYNC)
  // ==========================================================================
  function detachFirebaseRealtimeRoom() {
    if (fbRoomRef && fbAttached) {
      try {
        fbRoomRef.child("fulfillment_clients").off();
        fbRoomRef.child("fulfillment_deleted").off();
        fbRoomRef.child("leads").off();
      } catch (_) {}
    }
    fbAttached = false;
  }

  function connectFirebaseRealtimeRoom() {
    if (!window.firebase || !window.firebase.database || !bridgeConfig.firebaseDbUrl) {
      return false;
    }
    try {
      detachFirebaseRealtimeRoom();
      const cleanUrl = bridgeConfig.firebaseDbUrl.trim().replace(/\/+$/, "");
      const room = (bridgeConfig.firebaseRoom || "nailflow-7445-main").trim();
      const appName = "fulfillment_" + btoa(cleanUrl).replace(/[^a-zA-Z0-9]/g, "").slice(0, 14);
      const existingApp = window.firebase.apps.find((a) => a.name === appName);
      fbApp = existingApp || window.firebase.initializeApp({ databaseURL: cleanUrl }, appName);
      fbDb = fbApp.database();
      fbRoomRef = fbDb.ref("nailflow_rooms/" + room);

      const clientsRef = fbRoomRef.child("fulfillment_clients");
      clientsRef.on("value", async (snap) => {
        const val = snap.val();
        if (!val) {
          if (memoryClients.length > 0) {
            pushAllClientsToFirebase(memoryClients);
          }
          return;
        }
        const remoteList = Object.values(val)
          .filter((x) => x && x.id && !isLegacySeedClient(x))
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

      fbRoomRef.child("fulfillment_deleted").on("child_added", async (snap) => {
        const delId = snap.key;
        if (delId && memoryClients.some((c) => c.id === delId)) {
          isApplyingRemote = true;
          await writeLocalOnly(memoryClients.filter((c) => c.id !== delId));
          isApplyingRemote = false;
          notifySubscribers({ type: "firebase_client_deleted", clientId: delId });
        }
      });

      const activeLeadsQuery = fbRoomRef.child("leads").orderByChild("updatedAt").startAt("2000-01-01");
      const handleRemoteLead = async (snap) => {
        const lead = snap.val();
        if (!lead || lead.status !== "won" || lead.isDemo) return;
        const normPhone = Catalog.normalizeUSPhone(lead.phone);
        if (isExternalLeadDismissed(lead.id, normPhone)) return;
        const already = memoryClients.some(
          (c) =>
            (lead.id && c.external_lead_id === lead.id) ||
            (normPhone && normPhone.length === 10 && c.normalizedPhone === normPhone)
        );
        if (!already) {
          await receiveClosedDeal(convertColdCallLeadToPayload(lead), {
            source: "broadcast_bridge"
          });
        }
      };
      activeLeadsQuery.on("child_added", handleRemoteLead);
      activeLeadsQuery.on("child_changed", handleRemoteLead);

      fbAttached = true;
      updateOnlineSyncBadge("online", activeServerBase ? "Cloud + Server Realtime" : "Firebase Cloud Live");
      notifySubscribers({ type: "firebase_connected" });
      return true;
    } catch (err) {
      console.warn("Firebase Realtime connect warning:", err);
      fbAttached = false;
      return false;
    }
  }

  async function pushSingleClientToFirebase(client) {
    if (!fbAttached || !fbRoomRef || isApplyingRemote || !client) return;
    try {
      await fbRoomRef.child("fulfillment_clients").child(client.id).set(client);
      await fbRoomRef.child("fulfillment_deleted").child(client.id).remove();
    } catch (_) {}
  }

  async function pushAllClientsToFirebase(clientsList) {
    if (!fbAttached || !fbRoomRef || isApplyingRemote) return;
    try {
      const map = {};
      for (const c of clientsList) {
        map[c.id] = c;
      }
      await fbRoomRef.child("fulfillment_clients").set(map);
    } catch (_) {}
  }

  // -------------------- REALTIME CHANNELS & BOOTSTRAP --------------------
  function setupRealtimeChannels() {
    if (typeof window.BroadcastChannel === "function") {
      syncChannel = new BroadcastChannel("simple_crm_fulfillment_sync_v1");
      syncChannel.onmessage = async () => {
        const latest = await readAllFromStorage();
        if (Array.isArray(latest)) {
          memoryClients = latest;
          notifySubscribers({ type: "cross_tab_sync" });
        }
      };

      bridgeChannel = new BroadcastChannel("simple_crm_bridge_v1");
      bridgeChannel.onmessage = async (event) => {
        if (!bridgeConfig.autoAcceptColdCallBroadcast) return;
        const msg = event.data;
        if (!msg) return;
        if (msg.type === "CLOSED_WON_DEAL" && msg.payload) {
          if (isLegacySeedClient(msg.payload)) return;
          const normP = Catalog.normalizeUSPhone(msg.payload.phone || "");
          const extId = String(msg.payload.external_lead_id || "").trim();
          // Nếu khách được chốt lại lần nữa sau khi từng đổi ý -> bỏ khỏi danh sách dismissed để nhận lại bình thường
          if (extId) dismissedExternalIds.delete("id:" + extId);
          if (normP) dismissedExternalIds.delete("phone:" + normP);
          const payload = msg.payload.packageName
            ? msg.payload
            : convertColdCallLeadToPayload(msg.payload);
          await receiveClosedDeal(payload, { source: "broadcast_bridge" });
        } else if (msg.type === "REVOKE_CLOSED_WON_DEAL") {
          const revExtId = String(msg.external_lead_id || "").trim();
          const revPhone = Catalog.normalizeUSPhone(msg.phone || "");
          const toRemove = memoryClients.filter((c) =>
            (revExtId && c.external_lead_id === revExtId) ||
            (revPhone && revPhone.length === 10 && c.normalizedPhone === revPhone)
          );
          for (const targetC of toRemove) {
            await deleteClient(targetC.id, { fromColdCallRevoke: true });
          }
        } else if (msg.type === "REQUEST_FULFILLMENT_STATUS_MAP") {
          publishReverseStatusMapToSharedStorage(memoryClients);
          bridgeChannel.postMessage({
            type: "FULFILLMENT_STATUS_FULL_SYNC",
            count: memoryClients.length
          });
        }
      };
    }

    window.addEventListener("storage", (e) => {
      if (e.key === LS_WON_OUTBOX_KEY && bridgeConfig.autoAcceptColdCallBroadcast) {
        syncClosedWonFromColdCall({ silent: true });
      }
    });

    window.addEventListener("message", async (event) => {
      const data = event.data;
      if (data && data.type === "SIMPLE_CRM_CLOSED_DEAL" && data.payload) {
        await receiveClosedDeal(data.payload, { source: "postmessage_bridge" });
      }
    });

    if (bridgeConfig.firebaseDbUrl) {
      connectFirebaseRealtimeRoom();
    }

    // Dò tìm Server Online / Tunnel từ GitHub và PULL dữ liệu về ngay khi mở trang mới!
    discoverAndSyncOnlineServer(true);

    startAutoSaveLoop();

    window.addEventListener("focus", () => {
      if (activeServerBase) {
        syncWithOnlineServer(false);
      } else {
        discoverAndSyncOnlineServer(true);
      }
    });
  }

  function broadcastSyncEvent(payload) {
    if (syncChannel) {
      try {
        syncChannel.postMessage(payload);
      } catch (_) {}
    }
  }

  function notifySubscribers(meta = {}) {
    const snapshot = [...memoryClients];
    subscribers.forEach((fn) => {
      try {
        fn(snapshot, meta);
      } catch (err) {
        console.error("Subscriber error:", err);
      }
    });
  }

  // -------------------- CHUẨN HÓA DỮ LIỆU & TÍNH TÍN HIỆU ĐÈN GIAO THÔNG --------------------
  function sanitizeClientRecord(raw) {
    const nowIso = new Date().toISOString();
    const normPhone = Catalog.normalizeUSPhone(raw.normalizedPhone || raw.phone || "");
    const formattedPhone = Catalog.formatUSPhone(normPhone || raw.phone || "");
    const pkgMatch = Catalog.matchPackageAndTrack(raw.packageId || raw.packageName, raw.billingCycle);

    const stage = ["onboarding", "setup", "active", "paused"].includes(raw.stage)
      ? raw.stage
      : "onboarding";

    const trackType = raw.trackType === "fast_track" || raw.trackType === "full_track"
      ? raw.trackType
      : pkgMatch.trackType;

    const hasHardware = typeof raw.hasHardware === "boolean" ? raw.hasHardware : pkgMatch.hasHardware;

    const tasks = Array.isArray(raw.tasks) && raw.tasks.length > 0
      ? raw.tasks
      : Catalog.buildTasksForPackage(pkgMatch.packageId, trackType, hasHardware);

    return {
      id: raw.id || ("client_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7)),
      external_lead_id: String(raw.external_lead_id || raw.leadId || "").trim(),
      salonName: String(raw.salonName || "Tiệm Nail Mới").trim(),
      ownerName: String(raw.ownerName || "Chủ tiệm").trim(),
      phone: formattedPhone,
      normalizedPhone: normPhone,
      email: String(raw.email || "").trim(),
      tableCount: Number(raw.tableCount) > 0 ? Number(raw.tableCount) : 10,
      address: String(raw.address || "").trim(),
      stateCode: String(raw.stateCode || Catalog.inferStateFromPhone(normPhone) || "").toUpperCase().trim(),
      preferredLanguage: raw.preferredLanguage || "Tiếng Việt",
      salesRep: String(raw.salesRep || "Sale Team").trim(),
      salesHandoverNotes: String(raw.salesHandoverNotes || "Chưa có ghi chú bàn giao riêng từ Sale.").trim(),
      packageId: raw.packageId || pkgMatch.packageId,
      packageName: String(raw.packageName || pkgMatch.packageName).trim(),
      dealValue: Math.max(0, Number(raw.dealValue) || pkgMatch.defaultPrice || 0),
      billingCycle: raw.billingCycle || pkgMatch.billingCycle,
      paymentStatus: raw.paymentStatus === "Đã thanh toán" ? "Đã thanh toán" : "Chờ thanh toán",
      trackType,
      hasHardware,
      stage,
      onboardingDocs: {
        photosAndMenu: Boolean(raw.onboardingDocs && raw.onboardingDocs.photosAndMenu),
        gbpAccess: Boolean(raw.onboardingDocs && raw.onboardingDocs.gbpAccess),
        legalOrForm: Boolean(raw.onboardingDocs && raw.onboardingDocs.legalOrForm)
      },
      vault: {
        googleMapsUrl: String((raw.vault && raw.vault.googleMapsUrl) || raw.googleMapsUrl || "").trim(),
        driveFolderUrl: String((raw.vault && raw.vault.driveFolderUrl) || raw.driveFolderUrl || "").trim(),
        onboardingFormUrl: String((raw.vault && raw.vault.onboardingFormUrl) || raw.onboardingFormUrl || "").trim(),
        invoicePdfUrl: String((raw.vault && raw.vault.invoicePdfUrl) || raw.invoicePdfUrl || "").trim(),
        websiteUrl: String((raw.vault && raw.vault.websiteUrl) || raw.websiteUrl || "").trim(),
        trackingNumber: String((raw.vault && raw.vault.trackingNumber) || raw.trackingNumber || "").trim(),
        shippingStatus: (raw.vault && raw.vault.shippingStatus) || "Đang chuẩn bị"
      },
      metrics: {
        baselineRating: Number(raw.metrics && raw.metrics.baselineRating) || 0,
        baselineReviews: Number(raw.metrics && raw.metrics.baselineReviews) || 0,
        baselineWebSeo: String((raw.metrics && raw.metrics.baselineWebSeo) || "").trim(),
        currentRating: Number(raw.metrics && raw.metrics.currentRating) || Number(raw.metrics && raw.metrics.baselineRating) || 0,
        currentReviews: Number(raw.metrics && raw.metrics.currentReviews) || Number(raw.metrics && raw.metrics.baselineReviews) || 0,
        currentWebSeo: String((raw.metrics && raw.metrics.currentWebSeo) || "").trim()
      },
      upsellPotential: Boolean(raw.upsellPotential),
      createdAt: raw.createdAt || nowIso,
      stageEnteredAt: raw.stageEnteredAt || raw.createdAt || nowIso,
      lastUpdatedAt: raw.lastUpdatedAt || nowIso,
      activatedAt: raw.activatedAt || null,
      expiresAt: raw.expiresAt || null,
      lastReportSentAt: raw.lastReportSentAt || null,
      tasks,
      logs: Array.isArray(raw.logs) && raw.logs.length > 0
        ? raw.logs
        : [{ id: "lg_" + Date.now(), at: nowIso, author: "Hệ thống", text: "📥 Hồ sơ khách hàng được khởi tạo trong hệ thống." }]
    };
  }

  function computeClientSignals(client, nowMs = Date.now()) {
    const DAY = Catalog.DAY_MS;
    const lastUpdMs = Date.parse(client.lastUpdatedAt || client.stageEnteredAt || client.createdAt) || nowMs;
    const stageEntMs = Date.parse(client.stageEnteredAt || client.createdAt) || nowMs;
    const daysSinceUpdate = Math.max(0, Math.floor((nowMs - lastUpdMs) / DAY));
    const daysInStage = Math.max(0, Math.floor((nowMs - stageEntMs) / DAY));

    const isStagnantOrange =
      (client.stage === "onboarding" || client.stage === "setup") && daysSinceUpdate > 3;

    let daysUntilExpiry = null;
    if (client.expiresAt) {
      const expMs = Date.parse(client.expiresAt);
      if (!Number.isNaN(expMs)) {
        daysUntilExpiry = Math.ceil((expMs - nowMs) / DAY);
      }
    }

    const isExpiringRed =
      client.stage === "active" && daysUntilExpiry !== null && daysUntilExpiry <= 14;
    const isExpiring30 =
      client.stage === "active" && daysUntilExpiry !== null && daysUntilExpiry <= 30;

    const hasMapsLink = Boolean(client.vault && client.vault.googleMapsUrl);
    const docsObj = client.onboardingDocs || {};
    const docsCount = [docsObj.photosAndMenu, docsObj.gbpAccess, docsObj.legalOrForm].filter(Boolean).length;
    const docsComplete = client.trackType === "fast_track"
      ? hasMapsLink
      : Boolean(docsObj.photosAndMenu && docsObj.gbpAccess && (!client.hasHardware || docsObj.legalOrForm));

    const isPaid = client.paymentStatus === "Đã thanh toán";
    const canFastTrackSkip =
      client.stage === "onboarding" && client.trackType === "fast_track" && isPaid;

    const tasks = Array.isArray(client.tasks) ? client.tasks : [];
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) => t.done).length;
    const progressPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    const hasWeeklyMarketingTask = tasks.some(
      (t) => !t.done && (t.isWeekly || t.role === "Marketing")
    );

    let daysSinceLastReport = 0;
    const refReportDate = client.lastReportSentAt || client.activatedAt;
    if (refReportDate) {
      const rMs = Date.parse(refReportDate);
      if (!Number.isNaN(rMs)) {
        daysSinceLastReport = Math.max(0, Math.floor((nowMs - rMs) / DAY));
      }
    }
    const hasPendingReportTask = tasks.some(
      (t) => !t.done && t.role === "AM" && (t.templateKey === "am_biweekly_report" || /báo cáo/i.test(t.title))
    );
    const isReportDue =
      client.stage === "active" && (daysSinceLastReport >= 14 || hasPendingReportTask);

    const isUpsellCandidate =
      Boolean(client.upsellPotential) ||
      (client.stage === "active" && (client.trackType === "fast_track" || client.billingCycle === "3 tháng"));

    const hasPendingSetupTask = tasks.some((t) => !t.done && t.role === "Setup");
    const hasPendingMktTask = tasks.some((t) => !t.done && t.role === "Marketing");
    const hasPendingAmTask = tasks.some((t) => !t.done && t.role === "AM");

    const needsSetup =
      client.stage === "onboarding" ||
      client.stage === "setup" ||
      hasPendingSetupTask;

    const needsMarketing =
      hasPendingMktTask ||
      (client.stage === "active" && hasWeeklyMarketingTask);

    const needsAM =
      hasPendingAmTask ||
      (client.stage === "active" && (isReportDue || isExpiring30 || Boolean(client.upsellPotential)));

    const ratingGain =
      client.metrics && client.metrics.baselineRating > 0 && client.metrics.currentRating > 0
        ? Number((client.metrics.currentRating - client.metrics.baselineRating).toFixed(1))
        : 0;
    const reviewsGain =
      client.metrics
        ? Math.max(0, (Number(client.metrics.currentReviews) || 0) - (Number(client.metrics.baselineReviews) || 0))
        : 0;

    return {
      daysSinceUpdate,
      daysInStage,
      isStagnantOrange,
      daysUntilExpiry,
      isExpiringRed,
      isExpiring30,
      isPaid,
      hasMapsLink,
      docsCount,
      docsComplete,
      canFastTrackSkip,
      totalTasks,
      completedTasks,
      progressPct,
      hasWeeklyMarketingTask,
      daysSinceLastReport,
      isReportDue,
      isUpsellCandidate,
      needsSetup,
      needsMarketing,
      needsAM,
      ratingGain,
      reviewsGain
    };
  }

  // ==========================================================================
  // HÀM CHUẨN BRIDGE-READY: receiveClosedDeal(payload, options)
  // ==========================================================================
  async function receiveClosedDeal(payload, options = {}) {
    if (!payload || typeof payload !== "object") {
      throw new Error("Payload tiếp nhận không hợp lệ.");
    }

    const sourceLabelMap = {
      manual_intake: "Nhập nhanh 15s",
      http_webhook: "HTTP Webhook Cold Call",
      broadcast_bridge: "Đồng bộ tự động từ CRM Sale",
      postmessage_bridge: "Bridge App Cold Call",
      import_file: "Import File dữ liệu"
    };
    const sourceKey = options.source || "manual_intake";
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

    const rawPhone =
      payload.phone ||
      payload.normalizedPhone ||
      payload["Số điện thoại"] ||
      payload["Định dạng Mỹ"] ||
      payload.mobile ||
      "";
    const normPhone = Catalog.normalizeUSPhone(rawPhone);

    // Nếu người dùng tự nhập lại tiệm từng xóa trước đó, gỡ khỏi danh sách ẩn
    if (sourceKey === "manual_intake" || sourceKey === "import_file") {
      if (rawExtId) dismissedExternalIds.delete("id:" + rawExtId);
      if (normPhone) dismissedExternalIds.delete("phone:" + normPhone);
    }

    const salonName = String(
      payload.salonName || payload["Tên tiệm Nail"] || payload.salon || "Tiệm Nail Chưa Đặt Tên"
    ).trim();

    const ownerName = String(
      payload.ownerName || payload["Tên chủ tiệm"] || payload.owner || "Chủ tiệm"
    ).trim();

    const email = String(
      payload.email || payload["Email khách hàng"] || ""
    ).trim();

    const rawPkg =
      payload.packageId ||
      payload.packageName ||
      payload.dealPackage ||
      payload["Gói dịch vụ chốt"] ||
      "Google Maps Review Lẻ - 50 Reviews";

    const pkgMatch = Catalog.matchPackageAndTrack(rawPkg, payload.billingCycle);

    const rawDealVal =
      payload.dealValue !== undefined
        ? payload.dealValue
        : (payload["Giá trị HĐ ($)"] !== undefined ? payload["Giá trị HĐ ($)"] : pkgMatch.defaultPrice);
    const cleanDealVal = Number(String(rawDealVal).replace(/[^0-9.]/g, "")) || pkgMatch.defaultPrice;

    const handoverNote = String(
      payload.salesHandoverNotes ||
      payload.handoverNote ||
      payload["Ghi chú gần nhất"] ||
      payload.note ||
      ""
    ).trim();

    const salesRep = String(
      payload.salesRep || payload.assignedTo || payload["Sale Take Care"] || "Team Sale"
    ).trim();

    const address = String(
      payload.address || payload.region || payload["Khu vực / Tiểu bang"] || ""
    ).trim();

    const stateCode = String(
      payload.stateCode || payload["Mã Bang"] || Catalog.inferStateFromPhone(normPhone) || ""
    ).toUpperCase().trim();

    const mapsUrl = String(
      (payload.vault && payload.vault.googleMapsUrl) || payload.googleMapsUrl || ""
    ).trim();

    const existing = memoryClients.find((c) => {
      if (rawExtId && c.external_lead_id && c.external_lead_id === rawExtId) return true;
      if (normPhone && normPhone.length === 10 && c.normalizedPhone === normPhone) return true;
      return false;
    });

    const nowIso = new Date().toISOString();

    if (existing) {
      if (duplicateStrategy === "skip") {
        return { action: "skipped", client: existing };
      }

      const hasNewHandover = handoverNote && !existing.salesHandoverNotes.includes(handoverNote);
      const hasNewEmail = email && !existing.email;
      const hasNewMaps = mapsUrl && !existing.vault.googleMapsUrl;

      if (!hasNewHandover && !hasNewEmail && !hasNewMaps && silent) {
        return { action: "skipped", client: existing };
      }

      const mergedHandover = hasNewHandover
        ? existing.salesHandoverNotes + "\n---\n[Bổ sung từ " + sourceLabel + "]: " + handoverNote
        : existing.salesHandoverNotes;

      const updated = {
        ...existing,
        external_lead_id: existing.external_lead_id || rawExtId,
        salonName: existing.salonName.startsWith("Tiệm Nail") && salonName ? salonName : existing.salonName,
        ownerName: existing.ownerName === "Chủ tiệm" && ownerName ? ownerName : existing.ownerName,
        email: existing.email || email,
        address: existing.address || address,
        stateCode: existing.stateCode || stateCode,
        paymentStatus: payload.paymentStatus === "Đã thanh toán" ? "Đã thanh toán" : existing.paymentStatus,
        salesHandoverNotes: mergedHandover,
        vault: {
          ...existing.vault,
          googleMapsUrl: existing.vault.googleMapsUrl || mapsUrl
        },
        lastUpdatedAt: nowIso,
        logs: [
          {
            id: "lg_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
            at: nowIso,
            author: sourceLabel,
            text:
              "🔄 Đồng bộ gộp dữ liệu mới từ " +
              salesRep +
              " (" +
              pkgMatch.packageName +
              " • $" +
              cleanDealVal.toLocaleString("en-US") +
              ") — Không cần nhập lại!"
          },
          ...existing.logs
        ]
      };

      await saveSingleClientEverywhere(updated);
      if (!silent) {
        notifySubscribers({ type: "deal_merged", clientId: updated.id, source: sourceKey });
      }
      return { action: "merged", client: updated };
    }

    const displayPkgName = payload.packageName
      ? String(payload.packageName).trim()
      : pkgMatch.packageName;

    // Tạo ID định danh ổn định dựa trên SĐT hoặc external_lead_id để 2 trình duyệt không bao giờ sinh 2 thẻ trùng nhau cho cùng 1 tiệm!
    const deterministicSuffix =
      (normPhone && normPhone.length === 10 ? "p" + normPhone : "") ||
      (rawExtId ? "e" + rawExtId.replace(/[^a-zA-Z0-9]/g, "") : "");
    const stableId =
      payload.id && String(payload.id).startsWith("client_")
        ? payload.id
        : deterministicSuffix
        ? "client_" + deterministicSuffix
        : "client_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);

    const newRecord = sanitizeClientRecord({
      ...payload,
      id: stableId,
      external_lead_id: rawExtId || ("CC-" + Date.now().toString().slice(-5)),
      salonName,
      ownerName,
      phone: normPhone || rawPhone,
      normalizedPhone: normPhone,
      email,
      tableCount: Number(payload.tableCount) > 0 ? Number(payload.tableCount) : 12,
      address,
      stateCode,
      preferredLanguage: payload.preferredLanguage || "Tiếng Việt",
      salesRep,
      salesHandoverNotes:
        handoverNote ||
        "Khách chốt đơn từ bộ phận Sale chuyển sang — toàn bộ thông tin liên hệ & gói mua đã được điền tự động.",
      packageId: pkgMatch.packageId,
      packageName: displayPkgName,
      dealValue: cleanDealVal,
      billingCycle: payload.billingCycle || pkgMatch.billingCycle,
      paymentStatus: payload.paymentStatus === "Đã thanh toán" ? "Đã thanh toán" : "Chờ thanh toán",
      trackType: pkgMatch.trackType,
      hasHardware: pkgMatch.hasHardware,
      stage: payload.stage && ["onboarding", "setup", "active", "paused"].includes(payload.stage)
        ? payload.stage
        : "onboarding",
      onboardingDocs: payload.onboardingDocs || {
        photosAndMenu: Boolean(pkgMatch.trackType === "fast_track" && mapsUrl),
        gbpAccess: Boolean(pkgMatch.trackType === "fast_track" && mapsUrl),
        legalOrForm: false
      },
      vault: {
        ...(payload.vault || {}),
        googleMapsUrl: mapsUrl
      },
      createdAt: payload.createdAt || nowIso,
      stageEnteredAt: payload.stageEnteredAt || nowIso,
      lastUpdatedAt: nowIso,
      logs: Array.isArray(payload.logs) && payload.logs.length > 0
        ? payload.logs
        : [
            {
              id: "lg_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
              at: nowIso,
              author: sourceLabel,
              text:
                "🎉 Tự động tiếp nhận khách Closed Won từ " +
                salesRep +
                ": Gói \"" +
                displayPkgName +
                "\" ($" +
                cleanDealVal.toLocaleString("en-US") +
                " • " +
                (payload.paymentStatus === "Đã thanh toán" ? "Đã thanh toán" : "Chờ thanh toán") +
                "). Phân luồng: " +
                (pkgMatch.trackType === "fast_track" ? "⚡ Fast-Track" : "🛠️ Full-Track") +
                "."
            }
          ]
    });

    await saveSingleClientEverywhere(newRecord);
    if (!silent) {
      notifySubscribers({ type: "deal_created", clientId: newRecord.id, source: sourceKey });
    }
    return { action: "created", client: newRecord };
  }

  // -------------------- CÁC THAO TÁC NGHIỆP VỤ KANBAN & DRAWER --------------------
  async function updateClient(clientId, patchOrUpdater, logEntry = null) {
    const existing = memoryClients.find((c) => c.id === clientId);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    const nextBase = typeof patchOrUpdater === "function"
      ? patchOrUpdater(existing)
      : { ...existing, ...patchOrUpdater };

    const nextLogs = logEntry
      ? [
          {
            id: "lg_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
            at: nowIso,
            author: logEntry.author || "Vận hành",
            text: logEntry.text
          },
          ...(nextBase.logs || existing.logs || [])
        ]
      : (nextBase.logs || existing.logs || []);

    const updated = {
      ...nextBase,
      lastUpdatedAt: nowIso,
      logs: nextLogs
    };

    await saveSingleClientEverywhere(updated);
    notifySubscribers({ type: "client_updated", clientId });
    return updated;
  }

  async function moveClientStage(clientId, targetStage, options = {}) {
    const existing = memoryClients.find((c) => c.id === clientId);
    if (!existing) return null;
    if (existing.stage === targetStage && !options.force) return existing;

    const stageNames = {
      onboarding: "Cột 1: Chờ Kích Hoạt",
      setup: "Cột 2: Đang Cài Đặt",
      active: "Cột 3: Đang Vận Hành",
      paused: "Ngăn Tạm Dừng / Ngừng Dịch Vụ"
    };

    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const pkgMatch = Catalog.matchPackageAndTrack(existing.packageId || existing.packageName, existing.billingCycle);

    let activatedAt = existing.activatedAt;
    let expiresAt = existing.expiresAt;
    let lastReportSentAt = existing.lastReportSentAt;

    if (targetStage === "active" && !expiresAt) {
      activatedAt = nowIso;
      expiresAt = new Date(now + pkgMatch.durationDays * Catalog.DAY_MS).toISOString();
      lastReportSentAt = nowIso;
    }

    const logText = options.fastTrackSkip
      ? "⚡ KÍCH HOẠT NHANH (Fast-Track): Bỏ qua Cột 2, chuyển thẳng sang Đang Vận Hành (" + pkgMatch.durationDays + " ngày)."
      : "➡️ Chuyển trạng thái sang " + (stageNames[targetStage] || targetStage) + (options.reason ? " — " + options.reason : "") + ".";

    return updateClient(
      clientId,
      {
        stage: targetStage,
        stageEnteredAt: nowIso,
        activatedAt,
        expiresAt,
        lastReportSentAt
      },
      { author: options.actor || "Vận hành", text: logText }
    );
  }

  async function renewOrUpsellClient(clientId, params) {
    const existing = memoryClients.find((c) => c.id === clientId);
    if (!existing) return null;

    const {
      mode = "renew",
      packageId,
      packageName,
      billingCycle,
      addedValue = 0,
      note = "",
      actor = "AM"
    } = params;

    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const pkgInfo = Catalog.matchPackageAndTrack(packageId || packageName || existing.packageId, billingCycle || existing.billingCycle);

    const currentExpMs = existing.expiresAt ? Date.parse(existing.expiresAt) : now;
    const baseExpMs = !Number.isNaN(currentExpMs) && currentExpMs > now ? currentExpMs : now;
    const nextExpiresAt = new Date(baseExpMs + pkgInfo.durationDays * Catalog.DAY_MS).toISOString();

    let mergedTasks = [...(existing.tasks || [])];
    if (mode === "upsell") {
      const newPkgTasks = Catalog.buildTasksForPackage(pkgInfo.packageId, pkgInfo.trackType, pkgInfo.hasHardware);
      const existingKeys = new Set(mergedTasks.map((t) => t.templateKey).filter(Boolean));
      for (const nt of newPkgTasks) {
        if (!existingKeys.has(nt.templateKey)) {
          mergedTasks.push(nt);
        }
      }
    }

    const cleanAddVal = Math.max(0, Number(addedValue) || pkgInfo.defaultPrice);
    const nextDealValue = mode === "upsell" ? cleanAddVal : (existing.dealValue + cleanAddVal);
    const nextPackageName = packageName || pkgInfo.packageName;

    const actionTitle = mode === "upsell"
      ? "🚀 NÂNG CẤP GÓI (UPSELL) lên \"" + nextPackageName + "\" (" + pkgInfo.billingCycle + " • $" + cleanAddVal.toLocaleString("en-US") + ")"
      : "🔄 GIA HẠN THÀNH CÔNG thêm chu kỳ " + pkgInfo.billingCycle + " (+$" + cleanAddVal.toLocaleString("en-US") + ")";

    return updateClient(
      clientId,
      {
        packageId: pkgInfo.packageId,
        packageName: nextPackageName,
        billingCycle: pkgInfo.billingCycle,
        trackType: pkgInfo.trackType,
        hasHardware: existing.hasHardware || pkgInfo.hasHardware,
        dealValue: nextDealValue,
        paymentStatus: "Đã thanh toán",
        stage: existing.stage === "paused" ? "active" : existing.stage,
        activatedAt: existing.activatedAt || nowIso,
        expiresAt: nextExpiresAt,
        upsellPotential: mode === "upsell" ? false : existing.upsellPotential,
        tasks: mergedTasks
      },
      {
        author: actor,
        text: actionTitle + ". Hạn mới đến " + new Date(nextExpiresAt).toLocaleDateString("vi-VN") + " (Đã đồng bộ ngược doanh số về CRM Sale)." + (note ? " Ghi chú: " + note : "")
      }
    );
  }

  async function deleteClient(clientId, options = {}) {
    const target = memoryClients.find((c) => c.id === clientId);
    if (target && !options.fromColdCallRevoke) {
      markExternalLeadDismissed(target.external_lead_id, target.normalizedPhone);
    }
    memoryClients = memoryClients.filter((c) => c.id !== clientId);
    await writeLocalOnly(memoryClients);
    queueClientDeleteDelta(clientId);
    flushPendingDeltaToServer();
    broadcastSyncEvent({ type: "client_deleted", clientId });

    if (fbAttached && fbRoomRef) {
      try {
        await fbRoomRef.child("fulfillment_clients").child(clientId).remove();
        await fbRoomRef.child("fulfillment_deleted").child(clientId).set(new Date().toISOString());
      } catch (_) {}
    }
    notifySubscribers({ type: "client_deleted", clientId });
  }

  async function clearAllClients() {
    for (const c of memoryClients) {
      markExternalLeadDismissed(c.external_lead_id, c.normalizedPhone);
    }
    memoryClients = [];
    await writeLocalOnly([]);
    pendingDelta = { upserts: {}, deletedIds: {}, clearAllRequested: true };
    savePendingDelta();
    await flushPendingDeltaToServer();
    broadcastSyncEvent({ type: "clients_replaced" });

    if (fbAttached && fbRoomRef) {
      try {
        await fbRoomRef.child("fulfillment_clients").remove();
      } catch (_) {}
    }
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
        if (ch === '"' && next === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ",") {
          row.push(field);
          field = "";
        } else if (ch === "\n" || (ch === "\r" && next === "\n")) {
          if (ch === "\r") i++;
          row.push(field);
          if (row.some((cell) => String(cell).trim() !== "")) {
            rows.push(row);
          }
          row = [];
          field = "";
        } else if (ch !== "\r") {
          field += ch;
        }
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      if (row.some((cell) => String(cell).trim() !== "")) {
        rows.push(row);
      }
    }

    if (rows.length < 2) return [];
    const headers = rows[0].map((h) => String(h || "").trim());
    return rows.slice(1).map((cells) => {
      const obj = {};
      headers.forEach((h, idx) => {
        if (h) obj[h] = cells[idx] !== undefined ? String(cells[idx]).trim() : "";
      });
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
      if (Array.isArray(parsed)) {
        records = parsed;
      } else if (Array.isArray(parsed.clients)) {
        records = parsed.clients;
      } else if (Array.isArray(parsed.leads)) {
        records = parsed.leads;
      } else if (parsed.leads && typeof parsed.leads === "object") {
        records = Object.values(parsed.leads);
      } else {
        records = [parsed];
      }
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
        external_lead_id: item.external_lead_id || item["Mã Lead Cold Call"] || item.id || item["STT"] || "",
        salonName: item.salonName || item["Tên tiệm Nail"] || item["Salon Name"] || "",
        ownerName: item.ownerName || item["Tên chủ tiệm"] || item["Owner"] || "",
        phone: item.phone || item["Số điện thoại"] || item["Định dạng Mỹ"] || item["Phone"] || "",
        email: item.email || item["Email khách hàng"] || "",
        tableCount: item.tableCount || item["Số bàn"] || 12,
        address: item.address || item["Địa chỉ"] || item["Khu vực / Tiểu bang"] || item.region || "",
        stateCode: item.stateCode || item["Mã Bang"] || item["Tiểu bang"] || "",
        preferredLanguage: item.preferredLanguage || item["Ngôn ngữ"] || "Tiếng Việt",
        salesRep: item.salesRep || item["Sale Take Care"] || item["Sale bàn giao"] || "Sale Team",
        salesHandoverNotes: item.salesHandoverNotes || item["Ghi chú bàn giao Sale"] || item["Ghi chú gần nhất"] || "",
        packageName: item.packageName || item.dealPackage || item["Gói dịch vụ"] || item["Gói dịch vụ chốt"] || "",
        dealValue: item.dealValue !== undefined ? item.dealValue : (item["Giá trị đơn ($)"] || item["Giá trị HĐ ($)"] || 0),
        billingCycle: item.billingCycle || item["Chu kỳ gói"] || "",
        paymentStatus: item.paymentStatus || item["Trạng thái thanh toán"] || (coldCallStage.includes("chốt") || coldCallStage === "won" ? "Đã thanh toán" : "Chờ thanh toán"),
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
    const payload = {
      app: "Simple CRM — Post-Sales & Fulfillment",
      exportedAt: new Date().toISOString(),
      totalClients: memoryClients.length,
      clients: memoryClients
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, "SimpleCRM_Fulfillment_Backup_" + dateStr + ".json");
  }

  function exportToCSV() {
    const stageMap = {
      onboarding: "Cột 1 - Chờ kích hoạt",
      setup: "Cột 2 - Đang cài đặt",
      active: "Cột 3 - Đang vận hành",
      paused: "Tạm dừng / Ngừng dịch vụ"
    };

    const rows = memoryClients.map((c) => {
      const sig = computeClientSignals(c);
      return {
        "Mã Lead Cold Call": c.external_lead_id || "",
        "Tên tiệm Nail": c.salonName,
        "Tên chủ tiệm": c.ownerName,
        "Số điện thoại": c.phone,
        "Email khách hàng": c.email || "",
        "Số bàn": c.tableCount,
        "Địa chỉ": c.address,
        "Tiểu bang": c.stateCode,
        "Ngôn ngữ": c.preferredLanguage,
        "Luồng xử lý": c.trackType === "fast_track" ? "Fast-Track" : "Full-Track",
        "Trạng thái cột": stageMap[c.stage] || c.stage,
        "Gói dịch vụ": c.packageName,
        "Chu kỳ gói": c.billingCycle,
        "Giá trị đơn ($)": c.dealValue,
        "Trạng thái thanh toán": c.paymentStatus,
        "Tiến độ Checklist": sig.completedTasks + "/" + sig.totalTasks,
        "Sao Maps Gốc": c.metrics.baselineRating || "",
        "Sao Maps Hiện Tại": c.metrics.currentRating || "",
        "Review Gốc": c.metrics.baselineReviews || 0,
        "Review Hiện Tại": c.metrics.currentReviews || 0,
        "Mã vận đơn POS": c.vault.trackingNumber || "",
        "Trạng thái giao máy": c.hasHardware ? c.vault.shippingStatus : "Không kèm phần cứng",
        "Ngày hết hạn": c.expiresAt ? new Date(c.expiresAt).toLocaleDateString("vi-VN") : "",
        "Link Google Maps": c.vault.googleMapsUrl || "",
        "Sale bàn giao": c.salesRep || "",
        "Ghi chú bàn giao Sale": c.salesHandoverNotes || ""
      };
    });

    if (rows.length === 0) return;
    const headers = Object.keys(rows[0]);
    const lines = [headers.join(",")];
    for (const r of rows) {
      lines.push(
        headers
          .map((h) => '"' + String(r[h] !== undefined ? r[h] : "").replace(/"/g, '""') + '"')
          .join(",")
      );
    }
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, "SimpleCRM_Fulfillment_Clients_" + dateStr + ".csv");
  }

  async function init() {
    let existing = await readAllFromStorage();
    let cleaned = Array.isArray(existing) ? existing.map(sanitizeClientRecord) : [];

    const hadDemoSeeds = cleaned.some(isLegacySeedClient);
    if (hadDemoSeeds || !localStorage.getItem("simple_crm_purged_demo_seeds_v3")) {
      cleaned = cleaned.filter((c) => !isLegacySeedClient(c));
      try {
        localStorage.setItem("simple_crm_purged_demo_seeds_v3", "1");
        localStorage.removeItem(LS_WON_OUTBOX_KEY);
      } catch (_) {}
      await writeLocalOnly(cleaned);
    } else {
      memoryClients = cleaned;
      publishReverseStatusMapToSharedStorage(cleaned);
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
    return {
      config: { ...bridgeConfig },
      activeServerBase: hasActiveServer ? (activeServerBase || window.location.origin) : "",
      activeApiType,
      onlineSyncState,
      onlineSyncLabel,
      firebaseConnected: fbAttached,
      pendingChangesCount: Object.keys(pendingDelta.upserts || {}).length,
      coldCallAppUrl: getColdCallAppUrl(),
      shareableOnlineUrl: getShareableOnlineUrl()
    };
  }

  window.FulfillmentDataService = {
    init,
    subscribe,
    getClients,
    computeClientSignals,
    receiveClosedDeal,
    syncClosedWonFromColdCall,
    discoverAndSyncOnlineServer,
    syncWithOnlineServer,
    updateClient,
    moveClientStage,
    renewOrUpsellClient,
    deleteClient,
    clearAllClients,
    importFromText,
    exportToJSON,
    exportToCSV,
    getBridgeStatus,
    saveBridgeConfig,
    getColdCallAppUrl,
    getShareableOnlineUrl,
    runAutoSaveNow,
    getAutoSaveState,
    registerDraftAutoSave,
    markDirty
  };
})();
