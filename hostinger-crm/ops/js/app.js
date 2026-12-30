// ==========================================================================
// Simple CRM Post-Sales & Client Success — Main Application Shell (React 18 JSX)
//   - Header: Thương hiệu + Auto-Save 10s + Hostinger Sync + 4 Mini KPIs + Tìm kiếm tức thì + 3 Nút Thao tác
//   - Thanh chuyển 4 Góc nhìn công việc 1 chạm:
//     [1] 📋 Bảng Kanban Tổng | [2] 📈 Góc nhìn Marketing | [3] 🎧 Hàng đợi Customer Support | [4] 🤝 Radar AM
// ==========================================================================

window.CRMUI.runJSXModule(String.raw`
(function () {
  const { useState, useEffect, useMemo } = window.React;
  const ReactDOM = window.ReactDOM;
  const { Icon, formatUSD, formatDateVN, formatSalonLocalClock } = window.CRMUI;
  const {
    IntakeDealModal,
    DataBridgeModal,
    ClientSlideOverDrawer,
    MarketingWorkspaceView,
    SupportQueueWorkspaceView,
    AmRadarWorkspaceView,
    QuickTemplatesModal,
    RetentionAnalyticsView
  } = window.CRMUI.components;
  const DataService = window.FulfillmentDataService;

  // -------------------- THẺ TIỆM NAIL TRÊN KANBAN (HIỂN THỊ RÕ HẠN GÓI & HUY HIỆU SUPPORT ĐỎ) --------------------
  function KanbanSalonCard({
    client,
    sig,
    isJustArrived,
    onOpenDrawer,
    onDragStartCard,
    onDragEndCard,
    showToast
  }) {
    const handleFastTrackJump = async (e) => {
      e.stopPropagation();
      await DataService.moveClientStage(client.id, "active", { fastTrackSkip: true });
      showToast("⚡ Đã kích hoạt nhanh " + client.salonName + " sang Cột 3 Đang Vận Hành!", "success");
    };

    const handleQuickPayToggle = async (e) => {
      e.stopPropagation();
      const next = client.paymentStatus === "Đã thanh toán" ? "Chờ thanh toán" : "Đã thanh toán";
      await DataService.updateClient(
        client.id,
        { paymentStatus: next },
        { author: "Setup", text: "💳 Đổi trạng thái thanh toán: " + next }
      );
      showToast(client.salonName + ": " + next, "success");
    };

    const expiryChipClass =
      sig.expiryLevel === "paused"
        ? "bg-slate-200 text-slate-700 border-slate-300"
        : sig.expiryLevel === "red"
        ? "bg-rose-600 text-white border-rose-700"
        : sig.expiryLevel === "yellow"
        ? "bg-amber-100 text-amber-900 border-amber-300"
        : "bg-emerald-50 text-emerald-800 border-emerald-200";

    const healthDot =
      sig.effectiveHealth === "red" ? "🔴" : sig.effectiveHealth === "yellow" ? "🟡" : "🟢";

    return (
      <article
        draggable
        onDragStart={(e) => onDragStartCard(e, client)}
        onDragEnd={onDragEndCard}
        onClick={() => onOpenDrawer(client.id, "vault")}
        className={[
          "group bg-white rounded-2xl p-4 border border-slate-200/90 shadow-card hover:shadow-card-hover hover:-translate-y-0.5 transition-all cursor-pointer select-none space-y-2.5",
          sig.urgentOpenCount > 0
            ? "card-urgent-support"
            : sig.isStagnantOrange
            ? "card-stagnant-orange"
            : sig.isExpiringRed
            ? "card-expiring-red"
            : "",
          isJustArrived ? "card-just-arrived" : ""
        ].join(" ")}
      >
        {/* Cảnh báo Đỏ nổi bật khi tiệm có phiếu Support Mới tiếp nhận / Khẩn cấp chưa đóng */}
        {sig.hasSupportAlertRed && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              onOpenDrawer(client.id, "support");
            }}
            className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-rose-600 text-white text-[13.5px] font-extrabold shadow-sm hover:bg-rose-700"
          >
            <span className="truncate">
              {sig.urgentOpenCount > 0
                ? "🔴 KHẨN CẤP: " + sig.urgentOpenTickets[0].code + " — " + sig.urgentOpenTickets[0].category
                : "🎧 Phiếu Support mới (" + sig.openTicketsCount + " phiếu đang mở)"}
            </span>
            <span className="text-[12px] bg-white/20 px-2 py-0.5 rounded whitespace-nowrap">Xử lý ↗</span>
          </div>
        )}

        {/* Cảnh báo Vàng/Cam khi ngâm hồ sơ / cài đặt quá 3 ngày */}
        {sig.isStagnantOrange && (
          <div className="flex items-center justify-between gap-2 px-3 py-1 rounded-xl bg-amber-100 border border-amber-300 text-[13px] font-extrabold text-amber-950">
            <span>⚠️ Ngâm {sig.daysSinceUpdate} ngày chưa cập nhật!</span>
            <span className="text-[11.5px] bg-amber-600 text-white px-2 py-0.5 rounded">Nghẽn</span>
          </div>
        )}

        {/* Dòng nhãn luồng + Tiểu bang + Giá trị */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={
                "text-[13px] font-extrabold px-2.5 py-0.5 rounded-full border " +
                (client.trackType === "fast_track"
                  ? "bg-amber-100 text-amber-800 border-amber-300"
                  : "bg-indigo-100 text-indigo-800 border-indigo-200")
              }
            >
              {client.trackType === "fast_track" ? "⚡ Fast-Track" : "🛠️ Full-Track"}
            </span>

            <span className="text-[12.5px] font-extrabold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
              {client.stateCode} • {formatSalonLocalClock(client.timezone)}
            </span>
          </div>

          <span className="text-[13.5px] font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
            {formatUSD(client.dealValue)}
          </span>
        </div>

        {/* Tên tiệm & Chủ tiệm */}
        <div>
          <div className="flex items-center justify-between gap-1.5">
            <h4 className="text-base font-black text-slate-900 leading-snug group-hover:text-brand-cobalt">
              {healthDot} {client.salonName}
            </h4>
          </div>
          <div className="text-[13.5px] text-slate-600 font-semibold mt-0.5">
            👤 {client.ownerName} • 📱 {client.mobilePhone || client.phone || "—"}
          </div>
          <div className="text-[13px] font-bold text-slate-700 mt-1 truncate">
            📦 {client.packageName}
          </div>
        </div>

        {/* Cụm "Thời Hạn Gói Sử Dụng" nổi bật ngay trên thẻ Kanban */}
        <div
          onClick={(e) => {
            e.stopPropagation();
            onOpenDrawer(client.id, "am");
          }}
          className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/90 flex flex-wrap items-center justify-between gap-1.5 text-[12.5px]"
        >
          <span className="font-bold text-slate-600">
            📅 {formatDateVN(client.startDate)} → <strong className="text-slate-800">{formatDateVN(client.expiresAt)}</strong>
          </span>
          <span className={"font-extrabold px-2 py-0.5 rounded-full border " + expiryChipClass}>
            {client.isPausedPackage
              ? "⏸️ Bảo lưu (" + (sig.daysUntilExpiry ?? 0) + "d)"
              : sig.daysUntilExpiry === null
              ? "Theo tiến độ"
              : sig.daysUntilExpiry < 0
              ? "Quá hạn " + Math.abs(sig.daysUntilExpiry) + "d!"
              : "Còn " + sig.daysUntilExpiry + " ngày"}
          </span>
        </div>

        {/* Thông tin theo từng cột (Thanh toán / Vận đơn POS / Tiến độ) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[13px]">
          <button
            type="button"
            onClick={handleQuickPayToggle}
            className={
              "font-extrabold px-2.5 py-0.5 rounded-lg border " +
              (sig.isPaid
                ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                : "bg-amber-50 text-amber-800 border-amber-300")
            }
          >
            {sig.isPaid ? "✓ Đã thanh toán" : "⏳ Chờ thanh toán"}
          </button>

          {client.hasHardware && (
            <span className="font-extrabold px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200">
              📦 POS: {client.vault.shippingStatus}
            </span>
          )}

          <span className="font-bold text-slate-500 ml-auto">
            {client.stage === "active"
              ? "Cam kết: " + sig.deliverablesPct + "%"
              : sig.completedTasks + "/" + sig.totalTasks + " việc"}
          </span>
        </div>

        {/* Nút đi tắt 1 chạm cho đơn Fast-Track ở Cột 1 */}
        {sig.canFastTrackSkip && (
          <button
            type="button"
            onClick={handleFastTrackJump}
            className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-700 hover:to-teal-600 text-white text-[13.5px] font-black shadow-sm"
          >
            ⚡ Kích hoạt nhanh → Sang thẳng Đang Vận Hành
          </button>
        )}
      </article>
    );
  }

  // -------------------- MAIN APP SHELL --------------------
  function PostSalesCRMApp() {
    const [clients, setClients] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeView, setActiveView] = useState("kanban"); // "kanban" | "marketing" | "support" | "am"
    const [searchQuery, setSearchQuery] = useState("");
    const [col3SmartFilter, setCol3SmartFilter] = useState("all");
    const [showPausedShelf, setShowPausedShelf] = useState(false);

    const [drawerState, setDrawerState] = useState({ clientId: null, tab: "vault" });
    const [intakeOpen, setIntakeOpen] = useState(false);
    const [bridgeOpen, setBridgeOpen] = useState(false);
    const [templatesModal, setTemplatesModal] = useState({ open: false, clientId: "", category: "all" });

    const [draggingId, setDraggingId] = useState(null);
    const [dragOverCol, setDragOverCol] = useState(null);
    const [justArrivedIds, setJustArrivedIds] = useState({});

    const [bridgeStatus, setBridgeStatus] = useState(() => DataService.getBridgeStatus());
    const [autoSaveState, setAutoSaveState] = useState(() => DataService.getAutoSaveState());
    const [toast, setToast] = useState(null);

    const showToast = (msg, tone = "info") => {
      setToast({ msg, tone, id: Date.now() });
      setTimeout(() => {
        setToast((cur) => (cur && Date.now() - cur.id >= 3600 ? null : cur));
      }, 3800);
    };

    const flashCard = (clientId) => {
      if (!clientId) return;
      setJustArrivedIds((p) => ({ ...p, [clientId]: true }));
      setTimeout(() => {
        setJustArrivedIds((p) => {
          const copy = { ...p };
          delete copy[clientId];
          return copy;
        });
      }, 3800);
    };

    const openClientDrawer = (clientId, tab = "vault") => {
      setDrawerState({ clientId, tab });
    };

    const openTemplatesModal = (clientId = "", category = "all") => {
      setTemplatesModal({
        open: true,
        clientId: clientId || "",
        category: category || "all"
      });
    };

    useEffect(() => {
      let mounted = true;
      const unsub = DataService.subscribe((nextClients, meta) => {
        if (!mounted) return;
        setClients(nextClients);
        setBridgeStatus(DataService.getBridgeStatus());
        setAutoSaveState(DataService.getAutoSaveState());

        if (meta && (meta.type === "deal_created" || meta.type === "deal_merged") && meta.clientId) {
          flashCard(meta.clientId);
          if (meta.source === "mock_webhook" || meta.source === "http_webhook" || meta.source === "broadcast_bridge") {
            showToast("⚡ Đã tiếp nhận tự động 1 Deal mới vào Cột 1 (Chờ Kích Hoạt)!", "success");
          }
        }
      });

      DataService.init().then((initial) => {
        if (!mounted) return;
        setClients(initial);
        setBridgeStatus(DataService.getBridgeStatus());
        setAutoSaveState(DataService.getAutoSaveState());
        setLoading(false);

        const hash = window.location.hash || "";
        if (hash.startsWith("#client=")) {
          const target = decodeURIComponent(hash.replace("#client=", "").trim());
          const hit = initial.find(
            (c) => c.id === target || c.external_lead_id === target || c.normalizedPhone === target
          );
          if (hit) openClientDrawer(hit.id, "vault");
        }
      });

      return () => {
        mounted = false;
        unsub();
      };
    }, []);

    const enrichedClients = useMemo(() => {
      const nowMs = Date.now();
      return clients.map((c) => ({
        client: c,
        sig: DataService.computeClientSignals(c, nowMs)
      }));
    }, [clients]);

    // 4 Mini KPIs trên Header theo đúng đặc tả
    const kpiStats = useMemo(() => {
      let activeCount = 0;
      let setupCount = 0; // Onboarding + Setup
      let stagnantCount = 0;
      let openSupportTickets = 0;
      let urgentSupportTickets = 0;
      let expiring30Count = 0;
      let expiring14Count = 0;
      let staleMktCount = 0;
      let atRiskAmCount = 0;
      let sampleSalonsCount = 0;
      let totalLtv = 0;

      for (const { client, sig } of enrichedClients) {
        if (client.isSampleData) sampleSalonsCount++;
        totalLtv += Number(client.lifetimeValue) || Number(client.dealValue) || 0;
        openSupportTickets += sig.openTicketsCount;
        urgentSupportTickets += sig.urgentOpenCount;

        if (client.stage === "onboarding" || client.stage === "setup") {
          setupCount++;
          if (sig.isStagnantOrange) stagnantCount++;
        }
        if (client.stage === "active") {
          activeCount++;
          if (sig.isExpiring30) expiring30Count++;
          if (sig.isExpiringRed) expiring14Count++;
          if (sig.isMarketingStale7d) staleMktCount++;
        }
        if (client.stage !== "paused" && sig.effectiveHealth === "red") {
          atRiskAmCount++;
        }
      }

      return {
        activeCount,
        setupCount,
        stagnantCount,
        openSupportTickets,
        urgentSupportTickets,
        expiring30Count,
        expiring14Count,
        staleMktCount,
        atRiskAmCount,
        sampleSalonsCount,
        totalLtv
      };
    }, [enrichedClients]);

    // Bộ lọc tìm kiếm tức thì (Tên tiệm, Tên chủ, SĐT di động/bàn, Tiểu bang, Mã tham chiếu)
    const searchedClients = useMemo(() => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return enrichedClients;
      const qDigits = q.replace(/\D/g, "");
      return enrichedClients.filter(({ client }) => {
        const hay = [
          client.salonName,
          client.ownerName,
          client.mobilePhone,
          client.phone,
          client.salonPhone,
          client.address,
          client.stateCode,
          client.packageName,
          client.external_lead_id,
          client.vault && client.vault.trackingNumber
        ]
          .join(" ")
          .toLowerCase();
        if (hay.includes(q)) return true;
        if (qDigits.length >= 3) {
          const allDigits = (String(client.mobilePhone || "") + String(client.salonPhone || "")).replace(/\D/g, "");
          if (allDigits.includes(qDigits)) return true;
        }
        return false;
      });
    }, [enrichedClients, searchQuery]);

    const col1List = useMemo(
      () => searchedClients.filter(({ client }) => client.stage === "onboarding"),
      [searchedClients]
    );
    const col2List = useMemo(
      () => searchedClients.filter(({ client }) => client.stage === "setup"),
      [searchedClients]
    );
    const col3List = useMemo(() => {
      return searchedClients.filter(({ client, sig }) => {
        if (client.stage !== "active") return false;
        if (col3SmartFilter === "support") return sig.openTicketsCount > 0;
        if (col3SmartFilter === "expiring") return sig.isExpiring30;
        if (col3SmartFilter === "report_due") return sig.isReportDue;
        if (col3SmartFilter === "upsell") return sig.isUpsellCandidate;
        return true;
      });
    }, [searchedClients, col3SmartFilter]);

    const pausedList = useMemo(
      () => searchedClients.filter(({ client }) => client.stage === "paused"),
      [searchedClients]
    );

    const activeDrawerClient = useMemo(
      () => clients.find((c) => c.id === drawerState.clientId) || null,
      [clients, drawerState.clientId]
    );

    const handleDropOnColumn = async (e, targetStage) => {
      e.preventDefault();
      const droppedId = e.dataTransfer.getData("text/plain") || draggingId;
      setDraggingId(null);
      setDragOverCol(null);
      if (!droppedId) return;
      const targetClient = clients.find((c) => c.id === droppedId);
      if (!targetClient || targetClient.stage === targetStage) return;

      const isFastJump =
        targetClient.stage === "onboarding" &&
        targetStage === "active" &&
        targetClient.trackType === "fast_track";

      await DataService.moveClientStage(droppedId, targetStage, { fastTrackSkip: isFastJump });
      showToast("Đã chuyển " + targetClient.salonName + " sang cột mới!", "success");
    };

    const handleSyncRealDealsNow = async () => {
      showToast("🔄 Đang đồng bộ các khách hàng Đã Chốt (Closed Won) thật từ CRM Sale...", "info");
      await DataService.discoverAndSyncOnlineServer(true);
      const res = await DataService.syncClosedWonFromColdCall({ silent: false });
      if (res && res.created > 0) {
        showToast("✅ Đã đồng bộ " + res.created + " khách Closed Won mới từ CRM Sale!", "success");
      } else {
        showToast("✓ Dữ liệu đã đồng bộ mới nhất (" + clients.length + " tiệm đang quản lý).", "success");
      }
    };

    const lastSavedTimeStr = useMemo(() => {
      try {
        return new Date(autoSaveState.lastAutoSavedAt).toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit"
        });
      } catch (_) {
        return "";
      }
    }, [autoSaveState.lastAutoSavedAt]);

    if (loading) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="bg-white rounded-3xl p-8 border border-sky-200 shadow-soft text-center space-y-2">
            <div className="text-xl font-black text-slate-900">Đang nạp Simple CRM Hậu Mãi...</div>
            <div className="text-sm text-slate-500">Khởi tạo 4 Góc nhìn công việc & đồng bộ trực tuyến</div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen flex flex-col">
        {/* ==================== HEADER TRÊN CÙNG + MINI KPIs + TÌM KIẾM & NÚT THAO TÁC ==================== */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-sm">
          <div className="max-w-[1680px] mx-auto px-4 sm:px-6 py-3 space-y-3">
            {/* Hàng 1: Thương hiệu + Trạng thái Auto-Save/Online + Ô tìm kiếm + 3 Nút thao tác */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="brand-logo-box">
                  <img src="assets/logo.webp" alt="Simple CRM" className="brand-logo-img" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                      Simple CRM <span className="text-brand-cobalt">Client Success</span>
                    </h1>

                    <button
                      type="button"
                      onClick={() => DataService.runAutoSaveNow("manual_click")}
                      className="inline-flex items-center gap-1.5 text-[12.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200"
                      title="Tự động lưu 10 giây/lần — Nhấp để lưu ngay"
                    >
                      <span>✓ Auto-save 10s • {lastSavedTimeStr}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => DataService.discoverAndSyncOnlineServer(true)}
                      className={
                        "inline-flex items-center gap-1.5 text-[12.5px] font-extrabold px-2.5 py-0.5 rounded-full border " +
                        (bridgeStatus.onlineSyncState === "online"
                          ? "bg-teal-50 text-teal-800 border-teal-300"
                          : "bg-slate-100 text-slate-600 border-slate-200")
                      }
                    >
                      <span
                        className={
                          "w-2 h-2 rounded-full " +
                          (bridgeStatus.onlineSyncState === "online" ? "bg-emerald-500 dot-live-pulse" : "bg-slate-400")
                        }
                      />
                      <span>{bridgeStatus.onlineSyncLabel}</span>
                    </button>

                    <a
                      href={bridgeStatus.coldCallAppUrl}
                      className="inline-flex items-center gap-1 text-[12.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200"
                    >
                      <span>📞 CRM Sale Cold Call ↗</span>
                    </a>
                  </div>
                  <p className="text-[13.5px] text-slate-500 font-semibold hidden sm:block">
                    Quản lý Hậu mãi Marketing & Hệ thống POS Tiệm Nail Mỹ (Onboarding → Marketing → Support → AM)
                  </p>
                </div>
              </div>

              {/* Ô Tìm kiếm tức thì + Cụm nút thao tác */}
              <div className="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-[300px]">
                <div className="relative flex-1 max-w-xs min-w-[210px]">
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="🔍 Tìm tiệm, chủ, SĐT bàn/SMS, bang..."
                    className="w-full pl-3.5 pr-8 py-2 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-[14px] font-semibold outline-none focus:border-brand-azure"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 font-black"
                    >
                      ×
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openTemplatesModal("", "all")}
                  className="px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-300 text-[13.5px] font-extrabold whitespace-nowrap"
                  title="Kho mẫu tin nhắn SMS / Zalo song ngữ Việt - Anh cho tiệm Nail"
                >
                  💬 Kho Mẫu Tin Nhắn
                </button>

                <button
                  type="button"
                  onClick={handleSyncRealDealsNow}
                  className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-[13.5px] font-extrabold whitespace-nowrap"
                  title="Kéo toàn bộ đơn Closed Won thật từ CRM Sale Cold Call về bảng"
                >
                  🔄 Đồng bộ Deal từ CRM Sale
                </button>

                <button
                  type="button"
                  onClick={() => setBridgeOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-[13.5px] font-extrabold whitespace-nowrap"
                >
                  Import/Export (JSON/CSV)
                </button>

                <button
                  type="button"
                  onClick={() => setIntakeOpen(true)}
                  className="px-4 py-2 rounded-xl bg-brand-cobalt hover:bg-blue-800 text-white text-[14px] font-black shadow-sm whitespace-nowrap"
                >
                  + Tiếp Nhận Deal Mới
                </button>
              </div>
            </div>

            {/* Hàng 2: Cụm 4 Mini KPIs trực quan */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div
                onClick={() => setActiveView("kanban")}
                className="cursor-pointer rounded-2xl bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-200 px-4 py-2.5 flex items-center justify-between"
              >
                <div>
                  <div className="text-[12.5px] font-extrabold text-emerald-800 uppercase">Tổng tiệm đang Active</div>
                  <div className="text-xl font-black text-emerald-950">{kpiStats.activeCount} tiệm</div>
                </div>
                <span className="text-2xl">✨</span>
              </div>

              <div
                onClick={() => setActiveView("kanban")}
                className="cursor-pointer rounded-2xl bg-indigo-50/70 hover:bg-indigo-50 border border-indigo-200 px-4 py-2.5 flex items-center justify-between"
              >
                <div>
                  <div className="text-[12.5px] font-extrabold text-indigo-800 uppercase">Tiệm đang cài đặt (Setup)</div>
                  <div className="flex items-center gap-2">
                    <span className="text-xl font-black text-indigo-950">{kpiStats.setupCount} tiệm</span>
                    {kpiStats.stagnantCount > 0 && (
                      <span className="text-[12px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500 text-white">
                        {kpiStats.stagnantCount} ngâm &gt;3d
                      </span>
                    )}
                  </div>
                </div>
                <span className="text-2xl">🛠️</span>
              </div>

              <div
                onClick={() => setActiveView("support")}
                className={
                  "cursor-pointer rounded-2xl border px-4 py-2.5 flex items-center justify-between " +
                  (kpiStats.urgentSupportTickets > 0
                    ? "bg-rose-50 hover:bg-rose-100/80 border-rose-300"
                    : "bg-sky-50/70 hover:bg-sky-50 border-sky-200")
                }
              >
                <div>
                  <div className="text-[12.5px] font-extrabold text-rose-900 uppercase">Phiếu Support chưa xử lý</div>
                  <div className="flex items-center gap-2">
                    <span className="text-xl font-black text-slate-900">{kpiStats.openSupportTickets} phiếu</span>
                    {kpiStats.urgentSupportTickets > 0 && (
                      <span className="text-[12px] font-extrabold px-2 py-0.5 rounded-full bg-rose-600 text-white animate-pulse">
                        {kpiStats.urgentSupportTickets} Khẩn cấp 🔴
                      </span>
                    )}
                  </div>
                </div>
                <span className="text-2xl">🎧</span>
              </div>

              <div
                onClick={() => setActiveView("am")}
                className="cursor-pointer rounded-2xl bg-amber-50/80 hover:bg-amber-100/70 border border-amber-200 px-4 py-2.5 flex items-center justify-between"
              >
                <div>
                  <div className="text-[12.5px] font-extrabold text-amber-900 uppercase">Sắp hết hạn (&lt; 30 ngày)</div>
                  <div className="flex items-center gap-2">
                    <span className="text-xl font-black text-amber-950">{kpiStats.expiring30Count} tiệm</span>
                    {kpiStats.expiring14Count > 0 && (
                      <span className="text-[12px] font-extrabold px-2 py-0.5 rounded-full bg-rose-600 text-white">
                        {kpiStats.expiring14Count} tiệm ≤14d
                      </span>
                    )}
                  </div>
                </div>
                <span className="text-2xl">⏳</span>
              </div>
            </div>

            {/* Hàng 3: Thanh Chuyển 4 Góc Nhìn Công Việc (1 Chạm) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <nav className="flex flex-wrap gap-2">
                {[
                  {
                    id: "kanban",
                    label: "📋 1. Bảng Kanban Tổng",
                    badge: clients.filter((c) => c.stage !== "paused").length
                  },
                  {
                    id: "marketing",
                    label: "📈 2. Góc nhìn Marketing",
                    badge: kpiStats.staleMktCount > 0 ? kpiStats.staleMktCount + " cần log" : kpiStats.activeCount,
                    warn: kpiStats.staleMktCount > 0
                  },
                  {
                    id: "support",
                    label: "🎧 3. Hàng đợi Customer Support",
                    badge: kpiStats.openSupportTickets,
                    alert: kpiStats.urgentSupportTickets > 0
                  },
                  {
                    id: "am",
                    label: "🤝 4. Radar Account Manager",
                    badge: kpiStats.atRiskAmCount > 0 ? kpiStats.atRiskAmCount + " đỏ" : kpiStats.expiring30Count,
                    alert: kpiStats.atRiskAmCount > 0
                  },
                  {
                    id: "analytics",
                    label: "📊 5. Báo cáo Gia hạn & Giữ chân",
                    badge: formatUSD(kpiStats.totalLtv)
                  }
                ].map((v) => {
                  const isCurrent = activeView === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setActiveView(v.id)}
                      className={
                        "inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[14px] font-black border transition-all " +
                        (isCurrent
                          ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                          : v.alert
                          ? "bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100"
                          : v.warn
                          ? "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100"
                          : "bg-slate-100/90 text-slate-700 border-slate-200 hover:bg-white")
                      }
                    >
                      <span>{v.label}</span>
                      <span
                        className={
                          "text-[12px] px-2 py-0.5 rounded-full " +
                          (isCurrent
                            ? "bg-white/20 text-white"
                            : v.alert
                            ? "bg-rose-600 text-white"
                            : v.warn
                            ? "bg-amber-600 text-white"
                            : "bg-white text-slate-700")
                        }
                      >
                        {v.badge}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        </header>

        {/* ==================== VÙNG NỘI DUNG THEO GÓC NHÌN ĐANG CHỌN ==================== */}
        <main className="flex-1 max-w-[1680px] w-full mx-auto px-4 sm:px-6 py-5">
          {/* GÓC NHÌN 1: 📋 BẢNG KANBAN TỔNG 3 CỘT TINH GỌN */}
          {activeView === "kanban" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
                {/* CỘT 1: CHỜ KÍCH HOẠT / THU HỒ SƠ */}
                <section
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverCol("onboarding");
                  }}
                  onDragLeave={() => setDragOverCol(null)}
                  onDrop={(e) => handleDropOnColumn(e, "onboarding")}
                  className={
                    "rounded-3xl bg-sky-50/75 border border-sky-200/90 p-4 space-y-3.5 min-h-[540px] " +
                    (dragOverCol === "onboarding" ? "kanban-col-drop-active" : "")
                  }
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-sky-600 text-white font-black text-sm flex items-center justify-center">
                          1
                        </span>
                        <h2 className="text-base font-black text-sky-950 uppercase">
                          Chờ Kích Hoạt ({col1List.length})
                        </h2>
                      </div>
                      <p className="text-[13px] text-sky-800/80 font-semibold mt-0.5">
                        Kiểm tra thanh toán, thu Menu/GBP & phân luồng
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIntakeOpen(true)}
                      className="w-8 h-8 rounded-xl bg-white hover:bg-sky-100 text-sky-700 border border-sky-200 font-black"
                      title="Thêm Deal mới"
                    >
                      +
                    </button>
                  </div>

                  <div className="space-y-3">
                    {col1List.length === 0 ? (
                      <div className="rounded-2xl border-2 border-dashed border-sky-200 bg-white/70 p-6 text-center text-[14px] text-slate-500 font-semibold">
                        Chưa có tiệm chờ kích hoạt. Nhấn <strong>+ Tiếp Nhận Deal Mới</strong> hoặc chờ đơn từ CRM Sale đổ về.
                      </div>
                    ) : (
                      col1List.map(({ client, sig }) => (
                        <KanbanSalonCard
                          key={client.id}
                          client={client}
                          sig={sig}
                          isJustArrived={Boolean(justArrivedIds[client.id])}
                          onOpenDrawer={openClientDrawer}
                          onDragStartCard={(e, c) => {
                            setDraggingId(c.id);
                            e.dataTransfer.setData("text/plain", c.id);
                          }}
                          onDragEndCard={() => {
                            setDraggingId(null);
                            setDragOverCol(null);
                          }}
                          showToast={showToast}
                        />
                      ))
                    )}
                  </div>
                </section>

                {/* CỘT 2: ĐANG CÀI ĐẶT KỸ THUẬT */}
                <section
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverCol("setup");
                  }}
                  onDragLeave={() => setDragOverCol(null)}
                  onDrop={(e) => handleDropOnColumn(e, "setup")}
                  className={
                    "rounded-3xl bg-indigo-50/70 border border-indigo-200/90 p-4 space-y-3.5 min-h-[540px] " +
                    (dragOverCol === "setup" ? "kanban-col-drop-active" : "")
                  }
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-xl bg-indigo-600 text-white font-black text-sm flex items-center justify-center">
                        2
                      </span>
                      <h2 className="text-base font-black text-indigo-950 uppercase">
                        Đang Cài Đặt Kỹ Thuật ({col2List.length})
                      </h2>
                    </div>
                    <p className="text-[13px] text-indigo-800/80 font-semibold mt-0.5">
                      Dựng Website/SEO, đóng gói gửi máy POS & hướng dẫn tiệm
                    </p>
                  </div>

                  <div className="space-y-3">
                    {col2List.length === 0 ? (
                      <div className="rounded-2xl border-2 border-dashed border-indigo-200 bg-white/70 p-6 text-center text-[14px] text-slate-500 font-semibold">
                        Không có tiệm Full-Track nào đang nghẽn ở khâu cài đặt kỹ thuật.
                      </div>
                    ) : (
                      col2List.map(({ client, sig }) => (
                        <KanbanSalonCard
                          key={client.id}
                          client={client}
                          sig={sig}
                          isJustArrived={Boolean(justArrivedIds[client.id])}
                          onOpenDrawer={openClientDrawer}
                          onDragStartCard={(e, c) => {
                            setDraggingId(c.id);
                            e.dataTransfer.setData("text/plain", c.id);
                          }}
                          onDragEndCard={() => {
                            setDraggingId(null);
                            setDragOverCol(null);
                          }}
                          showToast={showToast}
                        />
                      ))
                    )}
                  </div>
                </section>

                {/* CỘT 3: ĐANG VẬN HÀNH / ACTIVE */}
                <section
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverCol("active");
                  }}
                  onDragLeave={() => setDragOverCol(null)}
                  onDrop={(e) => handleDropOnColumn(e, "active")}
                  className={
                    "rounded-3xl bg-emerald-50/70 border border-emerald-200/90 p-4 space-y-3.5 min-h-[540px] " +
                    (dragOverCol === "active" ? "kanban-col-drop-active" : "")
                  }
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-xl bg-emerald-600 text-white font-black text-sm flex items-center justify-center">
                        3
                      </span>
                      <h2 className="text-base font-black text-emerald-950 uppercase">
                        Đang Vận Hành / Active ({col3List.length})
                      </h2>
                    </div>
                    <p className="text-[13px] text-emerald-800/80 font-semibold mt-0.5">
                      Marketing định kỳ, xử lý Support, chăm sóc gia hạn & Upsell
                    </p>
                  </div>

                  {/* Smart Filter Pills đầu Cột 3 */}
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: "all", label: "Tất cả" },
                      { id: "support", label: "🎧 Có Support mở" },
                      { id: "expiring", label: "⏳ Sắp hết hạn <30d" },
                      { id: "report_due", label: "📨 Đến lịch báo cáo" },
                      { id: "upsell", label: "🚀 Tiềm năng Upsell" }
                    ].map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setCol3SmartFilter(pill.id)}
                        className={
                          "text-[12.5px] font-extrabold px-2.5 py-1 rounded-full border " +
                          (col3SmartFilter === pill.id
                            ? "bg-emerald-700 text-white border-emerald-700"
                            : "bg-white text-emerald-900 border-emerald-200 hover:bg-emerald-100")
                        }
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-3">
                    {col3List.length === 0 ? (
                      <div className="rounded-2xl border-2 border-dashed border-emerald-200 bg-white/70 p-6 text-center text-[14px] text-slate-500 font-semibold">
                        Không có tiệm nào khớp với nhãn lọc Cột 3 hiện tại.
                      </div>
                    ) : (
                      col3List.map(({ client, sig }) => (
                        <KanbanSalonCard
                          key={client.id}
                          client={client}
                          sig={sig}
                          isJustArrived={Boolean(justArrivedIds[client.id])}
                          onOpenDrawer={openClientDrawer}
                          onDragStartCard={(e, c) => {
                            setDraggingId(c.id);
                            e.dataTransfer.setData("text/plain", c.id);
                          }}
                          onDragEndCard={() => {
                            setDraggingId(null);
                            setDragOverCol(null);
                          }}
                          showToast={showToast}
                        />
                      ))
                    )}
                  </div>
                </section>
              </div>

              {/* NGĂN PHỤ THU GỌN: TẠM DỪNG / BẢO LƯU / NGỪNG DỊCH VỤ */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol("paused");
                }}
                onDragLeave={() => setDragOverCol(null)}
                onDrop={(e) => handleDropOnColumn(e, "paused")}
                className={
                  "rounded-2xl bg-white border border-slate-200 p-4 " +
                  (dragOverCol === "paused" ? "kanban-col-drop-active" : "")
                }
              >
                <button
                  type="button"
                  onClick={() => setShowPausedShelf(!showPausedShelf)}
                  className="w-full flex items-center justify-between text-left"
                >
                  <span className="text-[14.5px] font-black text-slate-700">
                    ⏸️ Ngăn lưu trữ: Tạm bảo lưu / Ngừng dịch vụ ({pausedList.length} tiệm)
                  </span>
                  <span className="text-[13.5px] font-bold text-sky-700">
                    {showPausedShelf ? "Thu gọn ▲" : "Mở xem / Kéo thả thẻ vào đây ▼"}
                  </span>
                </button>

                {showPausedShelf && pausedList.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3 pt-3 border-t border-slate-100">
                    {pausedList.map(({ client, sig }) => (
                      <KanbanSalonCard
                        key={client.id}
                        client={client}
                        sig={sig}
                        isJustArrived={false}
                        onOpenDrawer={openClientDrawer}
                        onDragStartCard={(e, c) => {
                          setDraggingId(c.id);
                          e.dataTransfer.setData("text/plain", c.id);
                        }}
                        onDragEndCard={() => {
                          setDraggingId(null);
                          setDragOverCol(null);
                        }}
                        showToast={showToast}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* GÓC NHÌN 2: 📈 GÓC NHÌN MARKETING */}
          {activeView === "marketing" && (
            <MarketingWorkspaceView
              enrichedClients={searchedClients}
              onOpenDrawer={openClientDrawer}
              showToast={showToast}
            />
          )}

          {/* GÓC NHÌN 3: 🎧 HÀNG ĐỢI CUSTOMER SUPPORT */}
          {activeView === "support" && (
            <SupportQueueWorkspaceView
              enrichedClients={searchedClients}
              onOpenDrawer={openClientDrawer}
              showToast={showToast}
            />
          )}

          {/* GÓC NHÌN 4: 🤝 RADAR ACCOUNT MANAGER */}
          {activeView === "am" && (
            <AmRadarWorkspaceView
              enrichedClients={searchedClients}
              onOpenDrawer={openClientDrawer}
              showToast={showToast}
            />
          )}

          {/* GÓC NHÌN 5: 📊 BÁO CÁO DOANH THU GIA HẠN & TỶ LỆ GIỮ CHÂN */}
          {activeView === "analytics" && (
            <RetentionAnalyticsView
              clients={clients}
              onOpenDrawer={openClientDrawer}
              showToast={showToast}
            />
          )}
        </main>

        {/* NGĂN TRƯỢT CHI TIẾT KHÁCH HÀNG 4 TAB */}
        <ClientSlideOverDrawer
          client={activeDrawerClient}
          initialTab={drawerState.tab}
          onClose={() => setDrawerState({ clientId: null, tab: "vault" })}
          onOpenTemplatesModal={openTemplatesModal}
          showToast={showToast}
        />

        {/* KHO MẪU TIN NHẮN NHANH SONG NGỮ VIỆT / ANH */}
        <QuickTemplatesModal
          isOpen={templatesModal.open}
          onClose={() => setTemplatesModal((prev) => ({ ...prev, open: false }))}
          clients={clients}
          preselectedClientId={templatesModal.clientId}
          initialCategory={templatesModal.category}
          showToast={showToast}
        />

        {/* MODAL TIẾP NHẬN DEAL MỚI & IMPORT/EXPORT */}
        <IntakeDealModal
          isOpen={intakeOpen}
          onClose={() => setIntakeOpen(false)}
          showToast={showToast}
        />
        <DataBridgeModal
          isOpen={bridgeOpen}
          onClose={() => setBridgeOpen(false)}
          showToast={showToast}
        />

        {/* TOAST THÔNG BÁO */}
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-2xl shadow-xl border bg-slate-900 text-white border-slate-700 text-[14.5px] font-bold flex items-center gap-2.5">
            <span>{toast.msg}</span>
          </div>
        )}
      </div>
    );
  }

  const root = ReactDOM.createRoot(document.getElementById("root"));
  root.render(<PostSalesCRMApp />);
})();
`, "app.jsx");
