// ==========================================================================
// Simple CRM — Slide-Over Client Drawer (React 18 JSX • +30% Typography • 10s Auto-Save)
// Tự động lưu mọi chỉnh sửa đang gõ dở mỗi 10 giây/lần + Đồng bộ ngược về CRM Sale
// ==========================================================================

window.CRMUI.runJSXModule(String.raw`
(function () {
  const { useState, useEffect, useRef } = window.React;
  const { Icon, formatUSD, formatDateVN, formatDateTimeVN, copyTextToClipboard } = window.CRMUI;
  const Catalog = window.FulfillmentCatalog;
  const DataService = window.FulfillmentDataService;

  const ROLE_BADGE_STYLES = {
    Setup: "bg-sky-100 text-sky-800 border-sky-200",
    Marketing: "bg-violet-100 text-violet-800 border-violet-200",
    AM: "bg-amber-100 text-amber-800 border-amber-200"
  };

  function ClientSlideOverDrawer({ client, onClose, showToast }) {
    const [editingVault, setEditingVault] = useState(false);
    const [vaultDraft, setVaultDraft] = useState({});
    const [vaultDirty, setVaultDirty] = useState(false);

    const [editingInfo, setEditingInfo] = useState(false);
    const [infoDraft, setInfoDraft] = useState({});
    const [infoDirty, setInfoDirty] = useState(false);

    const [taskRoleFilter, setTaskRoleFilter] = useState("ALL");
    const [newTaskRole, setNewTaskRole] = useState("Marketing");
    const [newTaskTitle, setNewTaskTitle] = useState("");
    const [newTaskWeekly, setNewTaskWeekly] = useState(false);

    const [editingMetrics, setEditingMetrics] = useState(false);
    const [metricsDraft, setMetricsDraft] = useState({});
    const [metricsDirty, setMetricsDirty] = useState(false);

    const [showRenewPanel, setShowRenewPanel] = useState(false);
    const [renewMode, setRenewMode] = useState("renew");
    const [renewPkgId, setRenewPkgId] = useState("");
    const [renewCycle, setRenewCycle] = useState("6 tháng");
    const [renewPrice, setRenewPrice] = useState("");
    const [renewNote, setRenewNote] = useState("");

    const [editingHandover, setEditingHandover] = useState(false);
    const [handoverDraft, setHandoverDraft] = useState("");
    const [handoverDirty, setHandoverDirty] = useState(false);

    const [logAuthor, setLogAuthor] = useState("AM");
    const [logText, setLogText] = useState("");
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [drawerAutoSavedTime, setDrawerAutoSavedTime] = useState("");

    useEffect(() => {
      if (!client) return;
      setVaultDraft({ ...(client.vault || {}) });
      setMetricsDraft({ ...(client.metrics || {}) });
      setHandoverDraft(client.salesHandoverNotes || "");
      setInfoDraft({
        salonName: client.salonName,
        ownerName: client.ownerName,
        phone: client.phone,
        email: client.email || "",
        tableCount: client.tableCount,
        address: client.address,
        stateCode: client.stateCode,
        preferredLanguage: client.preferredLanguage
      });
      setVaultDirty(false);
      setInfoDirty(false);
      setMetricsDirty(false);
      setHandoverDirty(false);
      setEditingVault(false);
      setEditingMetrics(false);
      setEditingInfo(false);
      setShowRenewPanel(false);
      setEditingHandover(false);
      setConfirmDelete(false);
      setDrawerAutoSavedTime("");
    }, [client && client.id]);

    // Giữ tham chiếu mới nhất để bộ Auto-Save 10s tự động lưu các ô đang sửa dở trong Drawer
    const liveRef = useRef({});
    liveRef.current = {
      client,
      vaultDraft,
      vaultDirty,
      infoDraft,
      infoDirty,
      metricsDraft,
      metricsDirty,
      handoverDraft,
      handoverDirty
    };

    useEffect(() => {
      if (!client) return;
      const flushDrawerEdits = async () => {
        const cur = liveRef.current;
        if (!cur.client) return;
        if (!cur.vaultDirty && !cur.infoDirty && !cur.metricsDirty && !cur.handoverDirty) return;

        await DataService.updateClient(cur.client.id, (c) => {
          const next = { ...c };
          if (cur.infoDirty) {
            next.salonName = (cur.infoDraft.salonName || "").trim() || c.salonName;
            next.ownerName = (cur.infoDraft.ownerName || "").trim() || c.ownerName;
            next.phone = Catalog.formatUSPhone(cur.infoDraft.phone || c.phone);
            next.normalizedPhone = Catalog.normalizeUSPhone(cur.infoDraft.phone || c.phone);
            next.email = (cur.infoDraft.email || "").trim();
            next.tableCount = Number(cur.infoDraft.tableCount) || c.tableCount;
            next.address = (cur.infoDraft.address || "").trim();
            next.stateCode = (cur.infoDraft.stateCode || "").trim().toUpperCase();
            next.preferredLanguage = cur.infoDraft.preferredLanguage || c.preferredLanguage;
          }
          if (cur.vaultDirty) {
            next.vault = { ...c.vault, ...cur.vaultDraft };
          }
          if (cur.metricsDirty) {
            next.metrics = {
              baselineRating: Number(cur.metricsDraft.baselineRating) || 0,
              baselineReviews: Number(cur.metricsDraft.baselineReviews) || 0,
              baselineWebSeo: String(cur.metricsDraft.baselineWebSeo || "").trim(),
              currentRating: Number(cur.metricsDraft.currentRating) || 0,
              currentReviews: Number(cur.metricsDraft.currentReviews) || 0,
              currentWebSeo: String(cur.metricsDraft.currentWebSeo || "").trim()
            };
          }
          if (cur.handoverDirty) {
            next.salesHandoverNotes = (cur.handoverDraft || "").trim();
          }
          return next;
        });

        setVaultDirty(false);
        setInfoDirty(false);
        setMetricsDirty(false);
        setHandoverDirty(false);
        setDrawerAutoSavedTime(
          new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
        );
      };

      const unreg = DataService.registerDraftAutoSave(flushDrawerEdits);
      const onKey = (e) => {
        if (e.key === "Escape") {
          flushDrawerEdits();
          onClose();
        }
      };
      window.addEventListener("keydown", onKey);
      return () => {
        flushDrawerEdits();
        unreg();
        window.removeEventListener("keydown", onKey);
      };
    }, [client && client.id, onClose]);

    if (!client) return null;

    const sig = DataService.computeClientSignals(client);

    const handleTogglePayment = async () => {
      const nextStatus = client.paymentStatus === "Đã thanh toán" ? "Chờ thanh toán" : "Đã thanh toán";
      await DataService.updateClient(
        client.id,
        { paymentStatus: nextStatus },
        { author: "Setup", text: "💳 Cập nhật trạng thái thanh toán: " + nextStatus }
      );
      showToast("Đã chuyển trạng thái thành: " + nextStatus + " (Đã đồng bộ về CRM Sale)", "success");
    };

    const handleToggleDoc = async (docKey, label) => {
      const currentVal = Boolean(client.onboardingDocs && client.onboardingDocs[docKey]);
      await DataService.updateClient(
        client.id,
        (c) => ({
          ...c,
          onboardingDocs: {
            ...(c.onboardingDocs || {}),
            [docKey]: !currentVal
          }
        }),
        {
          author: "Setup",
          text: (!currentVal ? "✅ Đã thu đủ tư liệu: " : "⏳ Đánh dấu còn thiếu: ") + label
        }
      );
    };

    const handleSaveVault = async (e) => {
      e.preventDefault();
      await DataService.updateClient(
        client.id,
        (c) => ({
          ...c,
          vault: {
            ...c.vault,
            ...vaultDraft
          }
        }),
        { author: "Setup", text: "🔗 Đã cập nhật liên kết trong Ngăn Tài Nguyên (Client Vault)." }
      );
      setVaultDirty(false);
      setEditingVault(false);
      showToast("✅ Đã lưu các liên kết tài nguyên của tiệm!", "success");
    };

    const handleShippingStatusChange = async (nextShipStatus) => {
      await DataService.updateClient(
        client.id,
        (c) => ({
          ...c,
          vault: {
            ...c.vault,
            shippingStatus: nextShipStatus
          }
        }),
        { author: "Setup", text: "📦 Cập nhật giao vận thiết bị POS/Ấn phẩm: " + nextShipStatus }
      );
      showToast("📦 Trạng thái giao thiết bị: " + nextShipStatus, "info");
    };

    const handleTrackingBlurSave = async (val) => {
      const clean = val.trim();
      if (clean === (client.vault.trackingNumber || "")) return;
      await DataService.updateClient(
        client.id,
        (c) => ({
          ...c,
          hasHardware: true,
          vault: {
            ...c.vault,
            trackingNumber: clean,
            shippingStatus: clean && c.vault.shippingStatus === "Đang chuẩn bị" ? "Đang giao" : c.vault.shippingStatus
          }
        }),
        { author: "Setup", text: "🚚 Cập nhật Mã vận đơn thiết bị: " + (clean || "(Đã xóa)") }
      );
      showToast("🚚 Đã lưu mã vận đơn Tracking!", "success");
    };

    const handleToggleTask = async (taskId) => {
      const target = (client.tasks || []).find((t) => t.id === taskId);
      if (!target) return;
      const nextDone = !target.done;
      await DataService.updateClient(
        client.id,
        (c) => ({
          ...c,
          tasks: c.tasks.map((t) => (t.id === taskId ? { ...t, done: nextDone } : t))
        }),
        nextDone
          ? { author: target.role, text: "☑️ Hoàn thành [" + target.role + "]: " + target.title }
          : null
      );
    };

    const handleAddTask = async (e) => {
      e.preventDefault();
      if (!newTaskTitle.trim()) return;
      const createdTask = {
        id: "tsk_" + Date.now().toString(36),
        templateKey: "",
        role: newTaskRole,
        title: newTaskTitle.trim(),
        done: false,
        isWeekly: newTaskWeekly,
        createdAt: new Date().toISOString()
      };
      await DataService.updateClient(
        client.id,
        (c) => ({
          ...c,
          tasks: [...(c.tasks || []), createdTask]
        }),
        { author: newTaskRole, text: "➕ Thêm đầu việc phát sinh [" + newTaskRole + "]: " + createdTask.title }
      );
      setNewTaskTitle("");
      setNewTaskWeekly(false);
      showToast("➕ Đã thêm đầu việc mới cho [" + newTaskRole + "]!", "success");
    };

    const handleDeleteTask = async (taskId) => {
      await DataService.updateClient(client.id, (c) => ({
        ...c,
        tasks: c.tasks.filter((t) => t.id !== taskId)
      }));
    };

    const handleSaveMetrics = async (e) => {
      e.preventDefault();
      await DataService.updateClient(
        client.id,
        {
          metrics: {
            baselineRating: Number(metricsDraft.baselineRating) || 0,
            baselineReviews: Number(metricsDraft.baselineReviews) || 0,
            baselineWebSeo: String(metricsDraft.baselineWebSeo || "").trim(),
            currentRating: Number(metricsDraft.currentRating) || 0,
            currentReviews: Number(metricsDraft.currentReviews) || 0,
            currentWebSeo: String(metricsDraft.currentWebSeo || "").trim()
          }
        },
        {
          author: "AM",
          text:
            "📊 Cập nhật chỉ số hiệu quả: Gốc " +
            (metricsDraft.baselineRating || 0) +
            "⭐ (" +
            (metricsDraft.baselineReviews || 0) +
            " rev) → Hiện tại " +
            (metricsDraft.currentRating || 0) +
            "⭐ (" +
            (metricsDraft.currentReviews || 0) +
            " rev)."
        }
      );
      setMetricsDirty(false);
      setEditingMetrics(false);
      showToast("📊 Đã cập nhật bảng đối chiếu chỉ số!", "success");
    };

    const handleMarkReportSent = async () => {
      const nowIso = new Date().toISOString();
      await DataService.updateClient(
        client.id,
        (c) => ({
          ...c,
          lastReportSentAt: nowIso,
          tasks: (c.tasks || []).map((t) =>
            t.templateKey === "am_biweekly_report" ? { ...t, done: true } : t
          )
        }),
        { author: "AM", text: "📤 Đã gửi báo cáo kết quả tăng trưởng định kỳ cho chủ tiệm " + client.ownerName + "." }
      );
      showToast("📤 Đã ghi nhận lịch gửi báo cáo kết quả hôm nay!", "success");
    };

    const handleCopyClientReportMsg = async () => {
      const isEn = client.preferredLanguage === "Tiếng Anh";
      const baseR = client.metrics.baselineRating || 0;
      const curR = client.metrics.currentRating || 0;
      const baseRev = client.metrics.baselineReviews || 0;
      const curRev = client.metrics.currentReviews || 0;
      const diffRev = Math.max(0, curRev - baseRev);

      const msg = isEn
        ? "Hi " +
          client.ownerName +
          "! Quick growth update for " +
          client.salonName +
          " from Simple Marketing US:\n" +
          "• Google Maps Rating: " +
          baseR +
          "★ -> " +
          curR +
          "★\n" +
          "• Total Reviews: " +
          baseRev +
          " -> " +
          curRev +
          " (+" +
          diffRev +
          " new reviews)\n" +
          "• Checklist Progress: " +
          sig.completedTasks +
          "/" +
          sig.totalTasks +
          " items completed (" +
          (client.metrics.currentWebSeo || "Active & growing") +
          ").\nLet us know if you need any menu or promo updates this week!"
        : "Dạ em chào " +
          client.ownerName +
          ", team Simple Marketing gửi anh/chị báo cáo kết quả của tiệm " +
          client.salonName +
          " ạ:\n" +
          "⭐ Điểm Google Maps: Tăng từ " +
          baseR +
          " sao → " +
          curR +
          " sao\n" +
          "💬 Tổng lượng đánh giá: " +
          baseRev +
          " → " +
          curRev +
          " reviews (Tăng thêm +" +
          diffRev +
          " reviews mới)\n" +
          "✅ Hạng mục triển khai: Hoàn tất " +
          sig.completedTasks +
          "/" +
          sig.totalTasks +
          " đầu việc (" +
          (client.metrics.currentWebSeo || "Đang vận hành ổn định") +
          ").\nTuần này tiệm mình có chương trình ưu đãi hay đổi giá menu gì mới nhắn em cập nhật ngay nhé ạ!";

      await copyTextToClipboard(msg);
      showToast("📋 Đã copy mẫu tin nhắn báo cáo (" + client.preferredLanguage + ") để gửi chủ tiệm!", "success");
    };

    const openRenewOrUpsellBox = (defaultMode) => {
      setRenewMode(defaultMode);
      if (defaultMode === "upsell") {
        const upgradePkg =
          Catalog.SERVICE_PACKAGES.find((p) => p.id === "pkg_combo_pos_6m") || Catalog.SERVICE_PACKAGES[7];
        setRenewPkgId(upgradePkg.id);
        setRenewCycle(upgradePkg.billingCycle);
        setRenewPrice(String(upgradePkg.defaultPrice));
      } else {
        setRenewPkgId(client.packageId);
        const cyc = client.billingCycle === "Gói lẻ" ? "3 tháng" : client.billingCycle;
        setRenewCycle(cyc);
        setRenewPrice(String(client.dealValue || 397));
      }
      setRenewNote("");
      setShowRenewPanel(true);
    };

    const handleExecuteRenewUpsell = async (e) => {
      e.preventDefault();
      const chosenPkg = Catalog.SERVICE_PACKAGES.find((p) => p.id === renewPkgId);
      await DataService.renewOrUpsellClient(client.id, {
        mode: renewMode,
        packageId: renewPkgId,
        packageName: chosenPkg ? chosenPkg.name : client.packageName,
        billingCycle: renewCycle,
        addedValue: Number(renewPrice) || 0,
        note: renewNote.trim(),
        actor: "AM"
      });
      setShowRenewPanel(false);
      showToast(
        renewMode === "upsell"
          ? "🚀 Đã nâng cấp gói (Upsell) & tự động đồng bộ doanh số mới về CRM Sale!"
          : "🔄 Đã gia hạn thêm chu kỳ mới & đồng bộ về CRM Sale!",
        "success"
      );
    };

    const handleCopyTeamCardSummary = async () => {
      const baseUrl = window.location.href.split("#")[0];
      const deepLink = baseUrl + "#client=" + client.id;
      const stageMap = {
        onboarding: "Cột 1 - Chờ Kích Hoạt",
        setup: "Cột 2 - Đang Cài Đặt",
        active: "Cột 3 - Đang Vận Hành",
        paused: "Tạm dừng / Ngừng DV"
      };
      const alertLine = sig.isStagnantOrange
        ? "🟠 CẢNH BÁO: Đang ngâm " + sig.daysSinceUpdate + " ngày chưa cập nhật!"
        : sig.isExpiringRed
        ? "🔴 KHẨN: Sắp hết hạn gói (còn " + sig.daysUntilExpiry + " ngày)!"
        : "🟢 Tiến độ ổn định";

      const summary =
        "📌 [PHỐI HỢP VẬN HÀNH] " +
        client.salonName +
        " (" +
        (client.stateCode || "US") +
        ")\n" +
        "• Chủ tiệm: " +
        client.ownerName +
        " — SĐT: " +
        client.phone +
        "\n" +
        "• Gói: " +
        client.packageName +
        " (" +
        formatUSD(client.dealValue) +
        " • " +
        client.paymentStatus +
        ")\n" +
        "• Vị trí: " +
        (stageMap[client.stage] || client.stage) +
        " | Checklist: " +
        sig.completedTasks +
        "/" +
        sig.totalTasks +
        " việc\n" +
        "• Trạng thái: " +
        alertLine +
        "\n" +
        "🔗 Mở thẳng thẻ: " +
        deepLink;

      await copyTextToClipboard(summary);
      showToast("🔗 Đã copy tóm tắt & Link mở thẻ để dán vào nhóm chat nội bộ!", "success");
    };

    const handleAddLog = async (e) => {
      e.preventDefault();
      if (!logText.trim()) return;
      await DataService.updateClient(
        client.id,
        {},
        { author: logAuthor, text: logText.trim() }
      );
      setLogText("");
      showToast("📝 Đã ghi vào Nhật ký vận hành chung!", "success");
    };

    const handleSaveClientInfo = async (e) => {
      e.preventDefault();
      await DataService.updateClient(
        client.id,
        {
          salonName: infoDraft.salonName.trim() || client.salonName,
          ownerName: infoDraft.ownerName.trim() || client.ownerName,
          phone: Catalog.formatUSPhone(infoDraft.phone),
          normalizedPhone: Catalog.normalizeUSPhone(infoDraft.phone),
          email: (infoDraft.email || "").trim(),
          tableCount: Number(infoDraft.tableCount) || client.tableCount,
          address: infoDraft.address.trim(),
          stateCode: infoDraft.stateCode.trim().toUpperCase(),
          preferredLanguage: infoDraft.preferredLanguage
        },
        { author: "Admin", text: "✏️ Cập nhật thông tin liên hệ của tiệm (Đã đồng bộ 2 chiều)." }
      );
      setInfoDirty(false);
      setEditingInfo(false);
      showToast("✅ Đã lưu & đồng bộ ngược thông tin tiệm về CRM Sale!", "success");
    };

    const filteredTasks = (client.tasks || []).filter(
      (t) => taskRoleFilter === "ALL" || t.role === taskRoleFilter
    );

    const vaultItems = [
      {
        key: "googleMapsUrl",
        label: "Google Maps",
        icon: "MapPin",
        url: client.vault.googleMapsUrl,
        color: "text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100"
      },
      {
        key: "driveFolderUrl",
        label: "Thư mục Drive",
        icon: "FolderOpen",
        url: client.vault.driveFolderUrl,
        color: "text-sky-700 bg-sky-50 border-sky-200 hover:bg-sky-100"
      },
      {
        key: "onboardingFormUrl",
        label: "Form Onboarding",
        icon: "ClipboardList",
        url: client.vault.onboardingFormUrl,
        color: "text-violet-700 bg-violet-50 border-violet-200 hover:bg-violet-100"
      },
      {
        key: "invoicePdfUrl",
        label: "File Invoice PDF",
        icon: "FileText",
        url: client.vault.invoicePdfUrl,
        color: "text-amber-800 bg-amber-50 border-amber-200 hover:bg-amber-100"
      },
      {
        key: "websiteUrl",
        label: "Website Tiệm",
        icon: "Globe",
        url: client.vault.websiteUrl,
        color: "text-indigo-700 bg-indigo-50 border-indigo-200 hover:bg-indigo-100"
      }
    ];

    return (
      <div
        className="fixed inset-0 z-40 flex justify-end bg-slate-900/35 backdrop-blur-[2px]"
        onClick={onClose}
      >
        <aside
          className="drawer-slide-in w-full max-w-3xl bg-white h-full shadow-drawer border-l border-sky-100 flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* ================= HEADER CỐ ĐỊNH ================= */}
          <div className="px-6 py-4 bg-gradient-to-r from-sky-50/90 via-white to-emerald-50/60 border-b border-slate-200 shrink-0 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {client.trackType === "fast_track" ? (
                    <span className="inline-flex items-center gap-1 text-[14.5px] font-extrabold px-3 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                      ⚡ Fast-Track
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[14.5px] font-extrabold px-3 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-300">
                      🛠️ Full-Track
                    </span>
                  )}
                  <span className="text-[14.5px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                    {client.preferredLanguage}
                  </span>
                  {client.external_lead_id && (
                    <a
                      href={DataService.getColdCallAppUrl(client.external_lead_id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Mở hồ sơ gốc bên CRM Sale Cold Call"
                      className="text-[14.5px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 flex items-center gap-1"
                    >
                      <span>#{client.external_lead_id}</span>
                      <Icon name="ExternalLink" size={11} />
                    </a>
                  )}
                  {drawerAutoSavedTime && (
                    <span className="text-[13.5px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                      💾 Tự lưu lúc {drawerAutoSavedTime}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-black text-slate-900 truncate">{client.salonName}</h2>
                  <button
                    type="button"
                    onClick={() => setEditingInfo(!editingInfo)}
                    title="Sửa thông tin tiệm (tự lưu 10s & đồng bộ ngược về CRM Sale)"
                    className="text-slate-400 hover:text-brand-cobalt p-1.5 rounded-lg hover:bg-sky-50"
                  >
                    <Icon name="Pencil" size={15} />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600 font-semibold">
                  <span className="flex items-center gap-1 text-slate-800 font-bold">
                    <Icon name="User" size={14} className="text-sky-600" /> {client.ownerName}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await copyTextToClipboard(client.phone);
                      showToast("📋 Đã copy SĐT: " + client.phone, "info");
                    }}
                    className="flex items-center gap-1 text-brand-cobalt font-extrabold hover:underline"
                    title="Bấm để copy SĐT"
                  >
                    <Icon name="Phone" size={14} /> {client.phone}
                  </button>
                  <a
                    href={"sms:+1" + client.normalizedPhone}
                    className="px-2.5 py-0.5 rounded-md bg-sky-100 hover:bg-sky-200 text-sky-800 text-[14.5px] font-extrabold"
                  >
                    💬 SMS
                  </a>
                  {client.email && (
                    <button
                      type="button"
                      onClick={async () => {
                        await copyTextToClipboard(client.email);
                        showToast("📋 Đã copy Email: " + client.email, "info");
                      }}
                      className="flex items-center gap-1 text-teal-700 font-bold hover:underline"
                      title="Bấm để copy Email"
                    >
                      <Icon name="Mail" size={13} /> {client.email}
                    </button>
                  )}
                  <span>• {client.tableCount} bàn</span>
                  {(client.address || client.stateCode) && (
                    <span className="text-slate-500">
                      • 📍 {client.address || client.stateCode}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-10 h-10 rounded-xl bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 flex items-center justify-center shrink-0 transition"
              >
                <Icon name="X" size={18} />
              </button>
            </div>

            {editingInfo && (
              <form onSubmit={handleSaveClientInfo} className="bg-white p-3.5 rounded-2xl border border-sky-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <input
                  type="text"
                  value={infoDraft.salonName || ""}
                  onChange={(e) => {
                    setInfoDraft({ ...infoDraft, salonName: e.target.value });
                    setInfoDirty(true);
                    DataService.markDirty();
                  }}
                  placeholder="Tên tiệm"
                  className="px-3 py-2 rounded-lg border border-slate-200 font-bold"
                />
                <input
                  type="text"
                  value={infoDraft.ownerName || ""}
                  onChange={(e) => {
                    setInfoDraft({ ...infoDraft, ownerName: e.target.value });
                    setInfoDirty(true);
                    DataService.markDirty();
                  }}
                  placeholder="Chủ tiệm"
                  className="px-3 py-2 rounded-lg border border-slate-200 font-semibold"
                />
                <input
                  type="text"
                  value={infoDraft.phone || ""}
                  onChange={(e) => {
                    setInfoDraft({ ...infoDraft, phone: e.target.value });
                    setInfoDirty(true);
                    DataService.markDirty();
                  }}
                  placeholder="Số điện thoại"
                  className="px-3 py-2 rounded-lg border border-slate-200 font-bold"
                />
                <input
                  type="email"
                  value={infoDraft.email || ""}
                  onChange={(e) => {
                    setInfoDraft({ ...infoDraft, email: e.target.value });
                    setInfoDirty(true);
                    DataService.markDirty();
                  }}
                  placeholder="Email chủ tiệm"
                  className="px-3 py-2 rounded-lg border border-slate-200"
                />
                <input
                  type="text"
                  value={infoDraft.address || ""}
                  onChange={(e) => {
                    setInfoDraft({ ...infoDraft, address: e.target.value });
                    setInfoDirty(true);
                    DataService.markDirty();
                  }}
                  placeholder="Địa chỉ"
                  className="px-3 py-2 rounded-lg border border-slate-200"
                />
                <div className="flex gap-1.5">
                  <button type="submit" className="flex-1 bg-brand-cobalt text-white font-bold rounded-lg py-2">
                    Lưu ngay
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingInfo(false)}
                    className="px-3 bg-slate-100 text-slate-600 font-bold rounded-lg py-2"
                  >
                    Đóng
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl">
                {[
                  { id: "onboarding", label: "1. Chờ kích hoạt", activeCls: "bg-sky-600 text-white" },
                  { id: "setup", label: "2. Đang cài đặt", activeCls: "bg-indigo-600 text-white" },
                  { id: "active", label: "3. Đang vận hành", activeCls: "bg-emerald-600 text-white" },
                  { id: "paused", label: "Tạm dừng", activeCls: "bg-slate-700 text-white" }
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      DataService.moveClientStage(client.id, st.id);
                      showToast("Đã chuyển sang: " + st.label, "info");
                    }}
                    className={[
                      "text-xs font-extrabold px-3 py-1.5 rounded-lg transition",
                      client.stage === st.id ? st.activeCls + " shadow-2xs" : "text-slate-600 hover:bg-white"
                    ].join(" ")}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleTogglePayment}
                className={[
                  "text-xs font-extrabold px-3.5 py-1.5 rounded-xl border transition flex items-center gap-1.5",
                  sig.isPaid
                    ? "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100"
                    : "bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200"
                ].join(" ")}
                title="Bấm để đổi trạng thái thanh toán"
              >
                <Icon name={sig.isPaid ? "CheckCircle2" : "Clock"} size={14} />
                <span>{client.paymentStatus}</span>
              </button>
            </div>

            {sig.canFastTrackSkip && (
              <button
                type="button"
                onClick={() => {
                  DataService.moveClientStage(client.id, "active", { fastTrackSkip: true });
                  showToast("⚡ Đã kích hoạt nhanh " + client.salonName + " sang Đang Vận Hành!", "success");
                }}
                className="w-full py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-500 hover:opacity-95 text-white font-extrabold text-xs shadow-md flex items-center justify-center gap-2 transition"
              >
                <Icon name="Zap" size={15} />
                <span>⚡ Kích hoạt nhanh → Chuyển thẳng sang Đang Vận Hành (Bỏ qua Cột 2)</span>
              </button>
            )}
          </div>

          {/* ================= NỘI DUNG 4 KHỐI CỐT LÕI ================= */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/50">
            {/* KHỐI 1: NGĂN TÀI NGUYÊN TẬP TRUNG */}
            <section className="bg-white border border-sky-100 rounded-2xl p-4 shadow-card space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center text-xs font-black">
                    1
                  </span>
                  <span>Ngăn Tài Nguyên Tập Trung (Client Vault)</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingVault(!editingVault)}
                  className="text-xs font-bold text-sky-600 hover:text-sky-800 flex items-center gap-1.5 px-3 py-1 rounded-lg hover:bg-sky-50"
                >
                  <Icon name="Link" size={13} />
                  <span>{editingVault ? "Đóng sửa link" : "Gắn / Sửa link"}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {vaultItems.map((item) => {
                  const hasUrl = Boolean(item.url);
                  return hasUrl ? (
                    <a
                      key={item.key}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={[
                        "p-3 rounded-xl border text-xs font-extrabold flex flex-col items-start gap-1.5 transition",
                        item.color
                      ].join(" ")}
                    >
                      <div className="flex items-center justify-between w-full">
                        <Icon name={item.icon} size={15} />
                        <Icon name="ExternalLink" size={11} className="opacity-70" />
                      </div>
                      <span className="truncate w-full">{item.label}</span>
                    </a>
                  ) : (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setEditingVault(true)}
                      className="p-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-400 hover:text-slate-600 text-xs font-bold flex flex-col items-start gap-1.5 transition"
                    >
                      <div className="flex items-center justify-between w-full">
                        <Icon name={item.icon} size={15} />
                        <span className="text-[13px]">+ Gắn</span>
                      </div>
                      <span className="truncate w-full">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {editingVault && (
                <form onSubmit={handleSaveVault} className="bg-sky-50/60 border border-sky-200 rounded-xl p-3.5 space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">📍 Link Google Maps tiệm</label>
                      <input
                        type="text"
                        value={vaultDraft.googleMapsUrl || ""}
                        onChange={(e) => {
                          setVaultDraft({ ...vaultDraft, googleMapsUrl: e.target.value });
                          setVaultDirty(true);
                          DataService.markDirty();
                        }}
                        placeholder="https://maps.google.com/..."
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">📁 Link Google Drive (Ảnh/Menu/Hồ sơ)</label>
                      <input
                        type="text"
                        value={vaultDraft.driveFolderUrl || ""}
                        onChange={(e) => {
                          setVaultDraft({ ...vaultDraft, driveFolderUrl: e.target.value });
                          setVaultDirty(true);
                          DataService.markDirty();
                        }}
                        placeholder="https://drive.google.com/..."
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">📋 Link Form Onboarding gửi khách</label>
                      <input
                        type="text"
                        value={vaultDraft.onboardingFormUrl || ""}
                        onChange={(e) => {
                          setVaultDraft({ ...vaultDraft, onboardingFormUrl: e.target.value });
                          setVaultDirty(true);
                          DataService.markDirty();
                        }}
                        placeholder="https://forms.gle/..."
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">🧾 Link File Invoice PDF</label>
                      <input
                        type="text"
                        value={vaultDraft.invoicePdfUrl || ""}
                        onChange={(e) => {
                          setVaultDraft({ ...vaultDraft, invoicePdfUrl: e.target.value });
                          setVaultDirty(true);
                          DataService.markDirty();
                        }}
                        placeholder="https://.../invoice.pdf"
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="font-bold text-slate-700 block mb-1">🌐 Link Website tiệm Nail</label>
                      <input
                        type="text"
                        value={vaultDraft.websiteUrl || ""}
                        onChange={(e) => {
                          setVaultDraft({ ...vaultDraft, websiteUrl: e.target.value });
                          setVaultDirty(true);
                          DataService.markDirty();
                        }}
                        placeholder="https://..."
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[13.5px] text-sky-700 font-semibold">
                      💾 Tự động lưu mỗi 10 giây khi đang nhập
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingVault(false)}
                        className="px-3.5 py-2 rounded-lg bg-white text-slate-600 font-bold border border-slate-200"
                      >
                        Đóng
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-brand-cobalt text-white font-extrabold"
                      >
                        Lưu ngay
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-600 flex items-center gap-1.5">
                  <Icon name="FolderCheck" size={14} className="text-sky-600" />
                  Tư liệu đầu vào:
                </span>
                <div className="flex flex-wrap gap-2">
                  {[
                    { key: "photosAndMenu", label: "Ảnh tiệm & Menu" },
                    { key: "gbpAccess", label: "Quyền Google Maps" },
                    { key: "legalOrForm", label: "Form / Giấy tờ POS" }
                  ].map((d) => {
                    const checked = Boolean(client.onboardingDocs && client.onboardingDocs[d.key]);
                    return (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() => handleToggleDoc(d.key, d.label)}
                        className={[
                          "text-[14.5px] font-extrabold px-3 py-1 rounded-lg border transition flex items-center gap-1.5",
                          checked
                            ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                            : "bg-white text-slate-500 border-slate-200 hover:border-amber-300"
                        ].join(" ")}
                      >
                        <Icon name={checked ? "CheckSquare" : "Square"} size={13} />
                        <span>{d.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {(client.hasHardware || client.vault.trackingNumber) && (
                <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-amber-900 flex items-center gap-1.5">
                      <Icon name="Truck" size={14} className="text-amber-600" />
                      Giao vận Máy POS / Ấn phẩm tiệm
                    </span>
                    <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-lg border border-amber-200">
                      {["Đang chuẩn bị", "Đang giao", "Tiệm đã nhận máy"].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => handleShippingStatusChange(st)}
                          className={[
                            "text-[14.5px] font-extrabold px-2.5 py-1 rounded-md transition",
                            client.vault.shippingStatus === st
                              ? "bg-amber-500 text-white shadow-2xs"
                              : "text-slate-600 hover:bg-amber-50"
                          ].join(" ")}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      defaultValue={client.vault.trackingNumber || ""}
                      key={client.id + "_" + (client.vault.trackingNumber || "")}
                      onBlur={(e) => handleTrackingBlurSave(e.target.value)}
                      placeholder="Nhập Mã vận đơn UPS / USPS / FedEx (VD: 1Z999AA101...)"
                      className="flex-1 text-xs font-mono font-bold px-3 py-2 rounded-lg bg-white border border-amber-200 focus:border-amber-500 focus:outline-none"
                    />
                    {client.vault.trackingNumber && (
                      <a
                        href={"https://www.google.com/search?q=" + encodeURIComponent(client.vault.trackingNumber)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-extrabold flex items-center gap-1.5"
                      >
                        <Icon name="Search" size={13} /> Tra vận đơn
                      </a>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* KHỐI 2: CHECKLIST CÔNG VIỆC THEO GÓI */}
            <section className="bg-white border border-indigo-100 rounded-2xl p-4 shadow-card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-black">
                    2
                  </span>
                  <span>Checklist Công Việc Theo Gói</span>
                  <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                    {sig.completedTasks}/{sig.totalTasks} việc ({sig.progressPct}%)
                  </span>
                </h3>

                <div className="flex items-center gap-1.5">
                  {["ALL", "Setup", "Marketing", "AM"].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setTaskRoleFilter(r)}
                      className={[
                        "text-[14.5px] font-extrabold px-2.5 py-0.5 rounded-lg border transition",
                        taskRoleFilter === r
                          ? "bg-slate-800 text-white border-slate-800"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                      ].join(" ")}
                    >
                      {r === "ALL" ? "Tất cả" : "[" + r + "]"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-brand-azure to-emerald-500 rounded-full transition-all duration-300"
                  style={{ width: sig.progressPct + "%" }}
                />
              </div>

              <div className="space-y-2">
                {filteredTasks.map((task) => (
                  <div
                    key={task.id}
                    className={[
                      "group flex items-start gap-3 p-3 rounded-xl border transition",
                      task.done
                        ? "bg-slate-50/80 border-slate-100 text-slate-400"
                        : "bg-white border-slate-200/90 hover:border-sky-300"
                    ].join(" ")}
                  >
                    <input
                      type="checkbox"
                      checked={task.done}
                      onChange={() => handleToggleTask(task.id)}
                      className="mt-1 w-5 h-5 rounded text-emerald-600 cursor-pointer shrink-0"
                    />
                    <div className="flex-1 min-w-0 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={[
                            "text-[13px] font-extrabold px-2 py-0.5 rounded border",
                            ROLE_BADGE_STYLES[task.role] || "bg-slate-100 text-slate-700 border-slate-200"
                          ].join(" ")}
                        >
                          [{task.role}]
                        </span>
                        {task.isWeekly && (
                          <span className="text-[13px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            🔁 Định kỳ tuần
                          </span>
                        )}
                        <span
                          onClick={() => handleToggleTask(task.id)}
                          className={[
                            "font-bold cursor-pointer leading-snug",
                            task.done ? "line-through text-slate-400" : "text-slate-800"
                          ].join(" ")}
                        >
                          {task.title}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(task.id)}
                      title="Xóa đầu việc này"
                      className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-rose-500 transition p-1"
                    >
                      <Icon name="Trash2" size={14} />
                    </button>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddTask} className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-1">
                <select
                  value={newTaskRole}
                  onChange={(e) => setNewTaskRole(e.target.value)}
                  className="text-xs font-extrabold px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700"
                >
                  <option value="Setup">[Setup]</option>
                  <option value="Marketing">[Marketing]</option>
                  <option value="AM">[AM]</option>
                </select>
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Thêm việc phát sinh (VD: Chủ tiệm nhờ đổi giá menu mùa lễ)..."
                  className="flex-1 min-w-[200px] text-xs font-semibold px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-sky-400 focus:outline-none"
                />
                <label className="flex items-center gap-1.5 text-[14.5px] font-bold text-slate-600 cursor-pointer px-1">
                  <input
                    type="checkbox"
                    checked={newTaskWeekly}
                    onChange={(e) => setNewTaskWeekly(e.target.checked)}
                    className="w-4 h-4"
                  />
                  <span>Việc tuần</span>
                </label>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-brand-cobalt hover:opacity-95 text-white text-xs font-extrabold flex items-center gap-1 shrink-0"
                >
                  <Icon name="Plus" size={14} /> Thêm
                </button>
              </form>
            </section>

            {/* KHỐI 3: SO SÁNH HIỆU QUẢ & GIA HẠN */}
            <section className="bg-white border border-emerald-200/80 rounded-2xl p-4 shadow-card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs font-black">
                    3
                  </span>
                  <span>So Sánh Hiệu Quả &amp; Chăm Sóc Gia Hạn</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingMetrics(!editingMetrics)}
                  className="text-xs font-bold text-emerald-700 hover:text-emerald-900 px-3 py-1 rounded-lg hover:bg-emerald-50 flex items-center gap-1.5"
                >
                  <Icon name="SlidersHorizontal" size={13} />
                  <span>{editingMetrics ? "Đóng nhập số liệu" : "Cập nhật chỉ số"}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-4 space-y-2.5">
                  <div className="text-[14.5px] font-extrabold uppercase tracking-wider text-slate-500">
                    📌 Lúc mới nhận (Baseline)
                  </div>
                  <div className="flex items-baseline gap-5">
                    <div>
                      <div className="text-xl font-black text-slate-700">
                        {client.metrics.baselineRating > 0 ? client.metrics.baselineRating + " ⭐" : "Chưa lưu"}
                      </div>
                      <div className="text-[14.5px] text-slate-500 font-semibold">Điểm Google Maps gốc</div>
                    </div>
                    <div>
                      <div className="text-xl font-black text-slate-700">
                        {client.metrics.baselineReviews || 0}
                      </div>
                      <div className="text-[14.5px] text-slate-500 font-semibold">Tổng Review ban đầu</div>
                    </div>
                  </div>
                  <div className="text-xs text-slate-600 bg-white px-3 py-2 rounded-lg border border-slate-200/70">
                    {client.metrics.baselineWebSeo || "Chưa ghi chú trạng thái Web/SEO gốc"}
                  </div>
                </div>

                <div className="bg-gradient-to-br from-emerald-50/90 to-teal-50/60 border border-emerald-200 rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[14.5px] font-extrabold uppercase tracking-wider text-emerald-800">
                      🚀 Kết quả hiện tại
                    </span>
                    <span className="text-[14.5px] font-extrabold text-emerald-700">
                      {sig.completedTasks}/{sig.totalTasks} hạng mục xong
                    </span>
                  </div>
                  <div className="flex items-baseline gap-5">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xl font-black text-emerald-800">
                          {client.metrics.currentRating > 0 ? client.metrics.currentRating + " ⭐" : "—"}
                        </span>
                        {sig.ratingGain > 0 && (
                          <span className="text-[14.5px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-600 text-white">
                            +{sig.ratingGain}
                          </span>
                        )}
                      </div>
                      <div className="text-[14.5px] text-emerald-700 font-semibold">Sao Maps hiện tại</div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xl font-black text-emerald-800">
                          {client.metrics.currentReviews || 0}
                        </span>
                        {sig.reviewsGain > 0 && (
                          <span className="text-[14.5px] font-extrabold px-2 py-0.5 rounded-md bg-teal-600 text-white">
                            +{sig.reviewsGain} mới
                          </span>
                        )}
                      </div>
                      <div className="text-[14.5px] text-emerald-700 font-semibold">Tổng Review hiện tại</div>
                    </div>
                  </div>
                  <div className="text-xs text-emerald-900 font-semibold bg-white/90 px-3 py-2 rounded-lg border border-emerald-200/80">
                    {client.metrics.currentWebSeo || "Đang triển khai theo tiến độ gói"}
                  </div>
                </div>
              </div>

              {editingMetrics && (
                <form onSubmit={handleSaveMetrics} className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-3.5 space-y-3 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Sao Maps Gốc</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="5"
                        value={metricsDraft.baselineRating || ""}
                        onChange={(e) => {
                          setMetricsDraft({ ...metricsDraft, baselineRating: e.target.value });
                          setMetricsDirty(true);
                          DataService.markDirty();
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 font-bold"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Số Review Gốc</label>
                      <input
                        type="number"
                        min="0"
                        value={metricsDraft.baselineReviews || ""}
                        onChange={(e) => {
                          setMetricsDraft({ ...metricsDraft, baselineReviews: e.target.value });
                          setMetricsDirty(true);
                          DataService.markDirty();
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 font-bold"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-emerald-800 block mb-1">Sao Hiện Tại</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="5"
                        value={metricsDraft.currentRating || ""}
                        onChange={(e) => {
                          setMetricsDraft({ ...metricsDraft, currentRating: e.target.value });
                          setMetricsDirty(true);
                          DataService.markDirty();
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-emerald-300 font-bold text-emerald-800"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-emerald-800 block mb-1">Review Hiện Tại</label>
                      <input
                        type="number"
                        min="0"
                        value={metricsDraft.currentReviews || ""}
                        onChange={(e) => {
                          setMetricsDraft({ ...metricsDraft, currentReviews: e.target.value });
                          setMetricsDirty(true);
                          DataService.markDirty();
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-emerald-300 font-bold text-emerald-800"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Web/SEO lúc mới nhận</label>
                      <input
                        type="text"
                        value={metricsDraft.baselineWebSeo || ""}
                        onChange={(e) => {
                          setMetricsDraft({ ...metricsDraft, baselineWebSeo: e.target.value });
                          setMetricsDirty(true);
                          DataService.markDirty();
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-emerald-800 block mb-1">Web/SEO hiện tại</label>
                      <input
                        type="text"
                        value={metricsDraft.currentWebSeo || ""}
                        onChange={(e) => {
                          setMetricsDraft({ ...metricsDraft, currentWebSeo: e.target.value });
                          setMetricsDirty(true);
                          DataService.markDirty();
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-emerald-300"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[13.5px] text-emerald-800 font-semibold">
                      💾 Tự động lưu mỗi 10 giây khi đang nhập
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingMetrics(false)}
                        className="px-3.5 py-2 rounded-lg bg-white text-slate-600 font-bold border border-slate-200"
                      >
                        Đóng
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-extrabold"
                      >
                        Lưu ngay
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200/80 text-xs">
                <span className="text-slate-600 font-semibold">
                  Báo cáo gần nhất:{" "}
                  <strong>{client.lastReportSentAt ? formatDateVN(client.lastReportSentAt) : "Chưa gửi lần nào"}</strong>
                  {sig.isReportDue && (
                    <span className="ml-1.5 text-amber-700 font-extrabold">(Đến lịch gửi báo cáo!)</span>
                  )}
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCopyClientReportMsg}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-sky-50 text-sky-700 border border-sky-200 font-extrabold flex items-center gap-1.5"
                  >
                    <Icon name="Copy" size={12} /> Copy tin báo cáo ({client.preferredLanguage === "Tiếng Anh" ? "EN" : "VI"})
                  </button>
                  <button
                    type="button"
                    onClick={handleMarkReportSent}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold flex items-center gap-1.5"
                  >
                    <Icon name="Send" size={12} /> Đã gửi báo cáo hôm nay
                  </button>
                </div>
              </div>

              <div
                className={[
                  "rounded-2xl p-4 border space-y-3",
                  sig.isExpiringRed
                    ? "bg-rose-50/80 border-rose-300"
                    : sig.isExpiring30
                    ? "bg-amber-50/70 border-amber-200"
                    : "bg-sky-50/50 border-sky-200/80"
                ].join(" ")}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-slate-800">
                      📦 {client.packageName} • <span className="text-emerald-700">{formatUSD(client.dealValue)}</span> ({client.billingCycle})
                    </div>
                    <div className="text-[14.5px] text-slate-500 font-semibold mt-0.5">
                      {client.expiresAt
                        ? "Kích hoạt: " + formatDateVN(client.activatedAt) + " → Hết hạn: " + formatDateVN(client.expiresAt)
                        : "Chưa tính đếm ngược (Tự động bắt đầu tính hạn khi sang Cột 3 Đang Vận Hành)"}
                    </div>
                  </div>

                  {sig.daysUntilExpiry !== null && (
                    <div
                      className={[
                        "px-3.5 py-1.5 rounded-xl font-black text-xs flex items-center gap-1.5 border",
                        sig.daysUntilExpiry <= 14
                          ? "bg-rose-600 text-white border-rose-600 shadow-xs"
                          : sig.daysUntilExpiry <= 30
                          ? "bg-amber-100 text-amber-900 border-amber-300"
                          : "bg-white text-emerald-700 border-emerald-200"
                      ].join(" ")}
                    >
                      <Icon name="Timer" size={14} />
                      <span>
                        {sig.daysUntilExpiry < 0
                          ? "Quá hạn " + Math.abs(sig.daysUntilExpiry) + " ngày"
                          : "Còn " + sig.daysUntilExpiry + " ngày"}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/60">
                  <label className="flex items-center gap-2 text-xs font-extrabold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(client.upsellPotential)}
                      onChange={(e) =>
                        DataService.updateClient(
                          client.id,
                          { upsellPotential: e.target.checked },
                          {
                            author: "AM",
                            text: e.target.checked
                              ? "🔥 Đánh dấu tiệm có Tiềm năng Upsell lên gói dài hạn."
                              : "Bỏ nhãn Tiềm năng Upsell."
                          }
                        )
                      }
                      className="w-4 h-4 rounded text-orange-500"
                    />
                    <span>🔥 Đánh dấu Tiềm năng Upsell gói dài hạn</span>
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openRenewOrUpsellBox("renew")}
                      className="px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-extrabold flex items-center gap-1.5 transition"
                    >
                      <Icon name="RefreshCw" size={13} /> Gia hạn gói
                    </button>
                    <button
                      type="button"
                      onClick={() => openRenewOrUpsellBox("upsell")}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-brand-cobalt to-brand-aqua hover:opacity-95 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition"
                    >
                      <Icon name="TrendingUp" size={13} /> Nâng cấp gói (Upsell)
                    </button>
                  </div>
                </div>

                {showRenewPanel && (
                  <form onSubmit={handleExecuteRenewUpsell} className="bg-white border border-sky-200 rounded-xl p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => openRenewOrUpsellBox("renew")}
                          className={[
                            "px-3 py-1.5 rounded-lg font-extrabold",
                            renewMode === "renew" ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"
                          ].join(" ")}
                        >
                          🔄 Gia hạn thêm chu kỳ
                        </button>
                        <button
                          type="button"
                          onClick={() => openRenewOrUpsellBox("upsell")}
                          className={[
                            "px-3 py-1.5 rounded-lg font-extrabold",
                            renewMode === "upsell" ? "bg-brand-cobalt text-white" : "bg-slate-100 text-slate-600"
                          ].join(" ")}
                        >
                          🚀 Upsell nâng lên gói lớn
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowRenewPanel(false)}
                        className="text-slate-400 hover:text-slate-600 px-2"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {renewMode === "upsell" && (
                        <div className="sm:col-span-3">
                          <label className="font-bold text-slate-700 block mb-1">Chọn gói nâng cấp lên:</label>
                          <select
                            value={renewPkgId}
                            onChange={(e) => {
                              const p = Catalog.SERVICE_PACKAGES.find((x) => x.id === e.target.value);
                              setRenewPkgId(e.target.value);
                              if (p) {
                                setRenewCycle(p.billingCycle);
                                setRenewPrice(String(p.defaultPrice));
                              }
                            }}
                            className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                          >
                            {Catalog.SERVICE_PACKAGES.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({formatUSD(p.defaultPrice)} • {p.billingCycle})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Chu kỳ cộng thêm</label>
                        <select
                          value={renewCycle}
                          onChange={(e) => setRenewCycle(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                        >
                          {Catalog.BILLING_CYCLES.map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Giá trị thanh toán ($)</label>
                        <input
                          type="number"
                          min="0"
                          value={renewPrice}
                          onChange={(e) => setRenewPrice(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 font-extrabold text-emerald-700"
                        />
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Ghi chú gia hạn</label>
                        <input
                          type="text"
                          value={renewNote}
                          onChange={(e) => setRenewNote(e.target.value)}
                          placeholder="VD: Đã thanh toán Zelle..."
                          className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold"
                      >
                        {renewMode === "upsell" ? "Xác nhận Nâng Cấp & Đồng bộ về CRM Sale" : "Xác nhận Cộng Thêm Chu Kỳ"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </section>

            {/* KHỐI 4: ĐÈN GIAO THÔNG, GHI CHÚ SALE GHIM & NHẬT KÝ VẬN HÀNH */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center text-xs font-black">
                    4
                  </span>
                  <span>Cảnh Báo Đèn Giao Thông &amp; Nhật Ký Chung</span>
                </h3>

                <button
                  type="button"
                  onClick={handleCopyTeamCardSummary}
                  className="px-3.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-brand-cobalt border border-sky-200 text-xs font-extrabold flex items-center gap-1.5 transition"
                >
                  <Icon name="Share2" size={13} />
                  <span>Copy tóm tắt &amp; Link thẻ</span>
                </button>
              </div>

              {sig.isStagnantOrange ? (
                <div className="bg-orange-50 border border-orange-300 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-orange-900 font-bold">
                    <span className="w-3.5 h-3.5 rounded-full bg-orange-500 shrink-0" />
                    <span>
                      ĐÈN CAM: Thẻ đã nằm ở {client.stage === "onboarding" ? "Cột 1" : "Cột 2"} quá{" "}
                      <strong>{sig.daysSinceUpdate} ngày</strong> mà chưa có cập nhật mới!
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      DataService.updateClient(
                        client.id,
                        {},
                        { author: "Setup", text: "👋 Đã liên hệ nhắc chủ tiệm & rà soát lại tiến độ hồ sơ/cài đặt." }
                      );
                      showToast("✅ Đã ghi nhận cập nhật mới & tắt cảnh báo viền cam!", "success");
                    }}
                    className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-extrabold"
                  >
                    Đã rà soát hôm nay
                  </button>
                </div>
              ) : sig.isExpiringRed ? (
                <div className="bg-rose-50 border border-rose-300 rounded-xl p-3.5 flex items-center gap-2 text-xs text-rose-900 font-bold">
                  <span className="w-3.5 h-3.5 rounded-full bg-rose-600 shrink-0 dot-live-pulse" />
                  <span>
                    ĐÈN ĐỎ: Gói dịch vụ chỉ còn <strong>{sig.daysUntilExpiry} ngày</strong> là hết hạn — Account Manager cần gửi báo cáo tổng kết &amp; chốt gia hạn ngay!
                  </span>
                </div>
              ) : (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-3.5 py-2.5 flex items-center gap-2 text-xs text-emerald-800 font-bold">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 shrink-0" />
                  <span>ĐÈN XANH: Tiến độ cập nhật tốt (Cập nhật gần nhất: {formatDateTimeVN(client.lastUpdatedAt)}).</span>
                </div>
              )}

              <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-amber-900 flex items-center gap-1.5">
                    <Icon name="Pin" size={13} className="text-amber-600" />
                    Ghi chú bàn giao gốc từ Sale ({client.salesRep || "Team Sale"})
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingHandover(!editingHandover)}
                    className="text-[14.5px] font-bold text-amber-700 hover:underline"
                  >
                    {editingHandover ? "Đóng" : "Sửa / Bổ sung"}
                  </button>
                </div>

                {editingHandover ? (
                  <div className="space-y-2 pt-1">
                    <textarea
                      rows={3}
                      value={handoverDraft}
                      onChange={(e) => {
                        setHandoverDraft(e.target.value);
                        setHandoverDirty(true);
                        DataService.markDirty();
                      }}
                      className="w-full text-xs p-3 rounded-xl bg-white border border-amber-300"
                    />
                    <div className="flex items-center justify-between">
                      <span className="text-[13.5px] text-amber-800 font-semibold">
                        💾 Tự lưu 10 giây/lần khi đang gõ
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await DataService.updateClient(
                            client.id,
                            { salesHandoverNotes: handoverDraft.trim() },
                            { author: "Admin", text: "📌 Cập nhật nội dung Ghi chú bàn giao từ Sale." }
                          );
                          setHandoverDirty(false);
                          setEditingHandover(false);
                          showToast("📌 Đã lưu ghi chú bàn giao!", "success");
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-extrabold"
                      >
                        Lưu ngay
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-amber-950/90 leading-relaxed whitespace-pre-line font-medium">
                    {client.salesHandoverNotes}
                  </p>
                )}
              </div>

              <form onSubmit={handleAddLog} className="flex flex-wrap sm:flex-nowrap gap-2">
                <select
                  value={logAuthor}
                  onChange={(e) => setLogAuthor(e.target.value)}
                  className="text-xs font-extrabold px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700"
                >
                  <option value="Setup">Setup</option>
                  <option value="Marketing">Marketing</option>
                  <option value="AM">AM</option>
                  <option value="Admin">Admin</option>
                </select>
                <input
                  type="text"
                  value={logText}
                  onChange={(e) => setLogText(e.target.value)}
                  placeholder="Ghi nhật ký phối hợp chung (VD: Đã gọi hướng dẫn chị chủ duyệt bài mùa lễ)..."
                  className="flex-1 min-w-[200px] text-xs font-semibold px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-extrabold shrink-0"
                >
                  Lưu nhật ký
                </button>
              </form>

              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {(client.logs || []).map((lg) => (
                  <div
                    key={lg.id}
                    className="flex items-start gap-2.5 text-xs border-l-2 border-sky-200 pl-3.5 py-0.5"
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-2 text-[14.5px] text-slate-400 font-bold">
                        <span className="text-slate-700 font-extrabold">{lg.author}</span>
                        <span>•</span>
                        <span>{formatDateTimeVN(lg.at)}</span>
                      </div>
                      <div className="text-slate-700 font-medium mt-0.5 leading-relaxed">{lg.text}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Xóa hồ sơ tiệm (nếu cần) */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="text-[14.5px] font-bold text-slate-400 hover:text-rose-600 flex items-center gap-1 transition"
                  >
                    <Icon name="Trash2" size={13} /> Xóa hồ sơ tiệm này
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-rose-600">Xác nhận xóa vĩnh viễn hồ sơ này?</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await DataService.deleteClient(client.id);
                        showToast("🗑️ Đã xóa hồ sơ " + client.salonName, "info");
                        onClose();
                      }}
                      className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-extrabold"
                    >
                      Xóa ngay
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold"
                    >
                      Hủy
                    </button>
                  </div>
                )}
              </div>
            </section>
          </div>
        </aside>
      </div>
    );
  }

  window.CRMUI.components.ClientSlideOverDrawer = ClientSlideOverDrawer;
})();
`, "client-drawer.jsx");
