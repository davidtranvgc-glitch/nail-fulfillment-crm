// ==========================================================================
// Simple CRM Post-Sales & Client Success — Slide-Over Client Profile Drawer (4 Tabs)
// Header cố định (Thông tin tiệm, Giờ Mỹ, Đèn sức khỏe, Thanh chỉnh Ngày Bắt đầu - Hết hạn có Audit Log)
// + 4 Tab nghiệp vụ: [1] Hồ sơ & Tài nguyên | [2] CRM Marketing | [3] CRM Support | [4] Account Manager
// ==========================================================================

window.CRMUI.runJSXModule(String.raw`
(function () {
  const { useState, useEffect, useMemo } = window.React;
  const {
    Icon,
    formatUSD,
    formatDateVN,
    formatDateTimeVN,
    toDateInputValue,
    fromDateInputValue,
    formatSalonLocalClock,
    copyTextToClipboard
  } = window.CRMUI;
  const Catalog = window.FulfillmentCatalog;
  const DataService = window.FulfillmentDataService;

  function ClientSlideOverDrawer({ client, initialTab, onClose, onOpenTemplatesModal, showToast }) {
    const [activeTab, setActiveTab] = useState(initialTab || "vault");

    // Chỉnh sửa nhanh thông tin liên hệ tiệm
    const [editingProfile, setEditingProfile] = useState(false);
    const [profileForm, setProfileForm] = useState({});

    // Điều khiển Thời hạn gói + Khung nhập Lý do điều chỉnh (Audit Log)
    const [startInput, setStartInput] = useState("");
    const [expiryInput, setExpiryInput] = useState("");
    const [cycleInput, setCycleInput] = useState("");
    const [pendingDateAction, setPendingDateAction] = useState(null);
    const [dateReason, setDateReason] = useState("");
    const [dateActor, setDateActor] = useState("AM Thảo");
    const [showDateAuditLogs, setShowDateAuditLogs] = useState(false);

    // Tab 1: Vault & Setup Tasks
    const [editingVault, setEditingVault] = useState(false);
    const [vaultForm, setVaultForm] = useState({});
    const [trackingDraft, setTrackingDraft] = useState("");
    const [newTaskTitle, setNewTaskTitle] = useState("");
    const [newTaskRole, setNewTaskRole] = useState("Setup");

    // Tab 2: CRM Marketing
    const [briefForm, setBriefForm] = useState({ keyPromotions: "", brandColors: "", coreServices: "" });
    const [metricsForm, setMetricsForm] = useState({
      baselineRating: 0,
      baselineReviews: 0,
      baselineWebSeo: "",
      currentRating: 0,
      currentReviews: 0,
      currentWebSeo: ""
    });
    const [mktLogInput, setMktLogInput] = useState("");
    const [mktActor, setMktActor] = useState("Marketing Lan");
    const [newDelivLabel, setNewDelivLabel] = useState("");
    const [newDelivTarget, setNewDelivTarget] = useState(20);
    const [showAddDeliv, setShowAddDeliv] = useState(false);

    // Tab 3: CRM Customer Support
    const [ticketFilter, setTicketFilter] = useState("all"); // "open" | "all"
    const [supCategory, setSupCategory] = useState(Catalog.SUPPORT_CATEGORIES[2]);
    const [supPriority, setSupPriority] = useState("urgent");
    const [supDesc, setSupDesc] = useState("");
    const [supAssignee, setSupAssignee] = useState("Support Minh");
    const [ticketNoteDrafts, setTicketNoteDrafts] = useState({});

    // Tab 4: CRM Account Manager
    const [reportLang, setReportLang] = useState("vi");
    const [includeLiveLinkInSms, setIncludeLiveLinkInSms] = useState(true);
    const [amCareInput, setAmCareInput] = useState("");
    const [amActor, setAmActor] = useState("AM Thảo");
    const [showRenewBox, setShowRenewBox] = useState(false);
    const [renewMode, setRenewMode] = useState("renew"); // "renew" | "upsell"
    const [renewPkgId, setRenewPkgId] = useState("pkg_mkt_6m");
    const [renewCustomName, setRenewCustomName] = useState("");
    const [renewCycle, setRenewCycle] = useState("6 tháng");
    const [renewPrice, setRenewPrice] = useState(2100);
    const [renewStart, setRenewStart] = useState("");
    const [renewExpiry, setRenewExpiry] = useState("");
    const [renewNote, setRenewNote] = useState("");

    const [confirmDelete, setConfirmDelete] = useState(false);

    useEffect(() => {
      if (initialTab) setActiveTab(initialTab);
    }, [initialTab, client && client.id]);

    useEffect(() => {
      if (!client) return;
      setStartInput(toDateInputValue(client.startDate));
      setExpiryInput(toDateInputValue(client.expiresAt));
      setCycleInput(client.billingCycle || "3 tháng");
      setPendingDateAction(null);
      setDateReason("");

      setProfileForm({
        salonName: client.salonName || "",
        ownerName: client.ownerName || "",
        mobilePhone: client.mobilePhone || client.phone || "",
        salonPhone: client.salonPhone || "",
        address: client.address || "",
        stateCode: client.stateCode || "CA",
        tableCount: client.tableCount || 12,
        preferredLanguage: client.preferredLanguage || "Tiếng Việt",
        salesHandoverNotes: client.salesHandoverNotes || ""
      });

      setVaultForm({ ...(client.vault || {}) });
      setTrackingDraft((client.vault && client.vault.trackingNumber) || "");
      setBriefForm({
        keyPromotions: (client.marketingBrief && client.marketingBrief.keyPromotions) || "",
        brandColors: (client.marketingBrief && client.marketingBrief.brandColors) || "",
        coreServices: (client.marketingBrief && client.marketingBrief.coreServices) || ""
      });
      setMetricsForm({ ...(client.metrics || {}) });
      setReportLang(client.preferredLanguage === "Tiếng Anh" ? "en" : "vi");

      // Mặc định form Gia hạn / Upsell
      const nextDefaultPkg =
        client.trackType === "fast_track" ? "pkg_mkt_6m" : client.packageId || "pkg_mkt_6m";
      const pkgObj =
        Catalog.SERVICE_PACKAGES.find((p) => p.id === nextDefaultPkg) || Catalog.SERVICE_PACKAGES[5];
      setRenewMode(client.trackType === "fast_track" ? "upsell" : "renew");
      setRenewPkgId(pkgObj.id);
      setRenewCustomName(pkgObj.name);
      setRenewCycle(pkgObj.billingCycle);
      setRenewPrice(pkgObj.defaultPrice);

      const baseStartIso =
        client.expiresAt && Date.parse(client.expiresAt) > Date.now()
          ? client.expiresAt
          : new Date().toISOString();
      setRenewStart(toDateInputValue(baseStartIso));
      setRenewExpiry(
        toDateInputValue(
          Catalog.calculateExpiryDateISO(baseStartIso, pkgObj.billingCycle, pkgObj.durationDays)
        )
      );
      setConfirmDelete(false);
    }, [client && client.id, client && client.startDate, client && client.expiresAt]);

    if (!client) return null;

    const sig = DataService.computeClientSignals(client);
    const localClock = formatSalonLocalClock(client.timezone);

    // -------------------- XỬ LÝ THỜI HẠN GÓI CÓ AUDIT LOG --------------------
    const handleStartOrCycleChange = (newStartYmd, newCycle) => {
      setStartInput(newStartYmd);
      setCycleInput(newCycle);
      const startIso = fromDateInputValue(newStartYmd) || new Date().toISOString();
      const autoExpIso = Catalog.calculateExpiryDateISO(startIso, newCycle);
      const autoExpYmd = toDateInputValue(autoExpIso);
      setExpiryInput(autoExpYmd);
      setPendingDateAction({
        type: "manual_dates",
        label: "Đổi Ngày bắt đầu / Chu kỳ gói (tự tính hạn mới)",
        startDate: startIso,
        expiresAt: autoExpIso,
        billingCycle: newCycle
      });
    };

    const handleManualExpiryChange = (newExpYmd) => {
      setExpiryInput(newExpYmd);
      const startIso = fromDateInputValue(startInput) || client.startDate;
      const expIso = fromDateInputValue(newExpYmd);
      if (expIso) {
        setPendingDateAction({
          type: "manual_dates",
          label: "Chỉnh tay Ngày hết hạn thực tế",
          startDate: startIso,
          expiresAt: expIso,
          billingCycle: cycleInput
        });
      }
    };

    const triggerQuickTimeButton = (actionSpec, defaultReason) => {
      setPendingDateAction(actionSpec);
      setDateReason(defaultReason);
    };

    const confirmDateAdjustment = async () => {
      if (!pendingDateAction) return;
      const reason = dateReason.trim() || pendingDateAction.label;
      if (pendingDateAction.type === "pause_toggle") {
        await DataService.togglePauseSubscription(client.id, reason, dateActor);
        showToast(
          client.isPausedPackage
            ? "▶️ Đã mở lại gói & cộng bù ngày bảo lưu!"
            : "⏸️ Đã tạm bảo lưu gói & lưu Nhật ký thời hạn!",
          "success"
        );
      } else {
        await DataService.updatePackageDates(client.id, pendingDateAction, reason, dateActor);
        showToast("📅 Đã cập nhật thời hạn gói & ghi vào Nhật ký lịch sử!", "success");
      }
      setPendingDateAction(null);
      setDateReason("");
      setShowDateAuditLogs(true);
    };

    // -------------------- XỬ LÝ HỒ SƠ & VAULT (TAB 1) --------------------
    const handleSaveProfile = async () => {
      await DataService.updateClient(
        client.id,
        {
          salonName: profileForm.salonName,
          ownerName: profileForm.ownerName,
          mobilePhone: profileForm.mobilePhone,
          phone: profileForm.mobilePhone,
          salonPhone: profileForm.salonPhone,
          address: profileForm.address,
          stateCode: profileForm.stateCode,
          tableCount: Number(profileForm.tableCount) || 12,
          preferredLanguage: profileForm.preferredLanguage,
          salesHandoverNotes: profileForm.salesHandoverNotes
        },
        { author: "Vận hành", text: "✏️ Cập nhật thông tin liên hệ & ghi chú tiệm." }
      );
      setEditingProfile(false);
      showToast("Đã lưu thông tin tiệm!", "success");
    };

    const handleSaveVault = async () => {
      await DataService.updateClient(
        client.id,
        { vault: { ...client.vault, ...vaultForm, trackingNumber: trackingDraft } },
        { author: "Setup", text: "🔗 Cập nhật đường link tài nguyên Client Vault." }
      );
      setEditingVault(false);
      showToast("Đã lưu các liên kết Client Vault!", "success");
    };

    const handleToggleDoc = async (docKey, label) => {
      const nextVal = !(client.onboardingDocs && client.onboardingDocs[docKey]);
      await DataService.updateClient(
        client.id,
        { onboardingDocs: { ...(client.onboardingDocs || {}), [docKey]: nextVal } },
        { author: "Setup", text: (nextVal ? "✅ Đã thu đủ: " : "⏳ Đánh dấu thiếu: ") + label }
      );
    };

    const handleShippingUpdate = async (nextStep) => {
      await DataService.updateClient(
        client.id,
        {
          hasHardware: true,
          vault: { ...client.vault, trackingNumber: trackingDraft, shippingStatus: nextStep }
        },
        {
          author: "Setup",
          text:
            "📦 Cập nhật vận chuyển POS: " +
            nextStep +
            (trackingDraft ? " (Tracking: " + trackingDraft + ")" : "")
        }
      );
      showToast("📦 Đã cập nhật vận chuyển: " + nextStep, "info");
    };

    const handleToggleTask = async (taskId) => {
      const nextTasks = (client.tasks || []).map((t) =>
        t.id === taskId ? { ...t, done: !t.done } : t
      );
      await DataService.updateClient(client.id, { tasks: nextTasks });
    };

    const handleAddTask = async (e) => {
      e.preventDefault();
      if (!newTaskTitle.trim()) return;
      const item = {
        id: "tsk_" + Date.now(),
        role: newTaskRole,
        title: newTaskTitle.trim(),
        done: false,
        isWeekly: newTaskRole === "Marketing",
        createdAt: new Date().toISOString()
      };
      await DataService.updateClient(
        client.id,
        { tasks: [...(client.tasks || []), item] },
        { author: newTaskRole, text: "➕ Thêm đầu việc [" + newTaskRole + "]: " + item.title }
      );
      setNewTaskTitle("");
    };

    // -------------------- XỬ LÝ MARKETING (TAB 2) --------------------
    const handleSaveBriefAndMetrics = async () => {
      await DataService.updateClient(
        client.id,
        {
          marketingBrief: { ...briefForm },
          metrics: {
            baselineRating: Number(metricsForm.baselineRating) || 0,
            baselineReviews: Number(metricsForm.baselineReviews) || 0,
            baselineWebSeo: String(metricsForm.baselineWebSeo || ""),
            currentRating: Number(metricsForm.currentRating) || 0,
            currentReviews: Number(metricsForm.currentReviews) || 0,
            currentWebSeo: String(metricsForm.currentWebSeo || "")
          },
          lastMarketingActivityAt: new Date().toISOString()
        },
        { author: mktActor, text: "📊 Cập nhật Salon Marketing Brief & chỉ số hiệu quả Trước - Sau." }
      );
      showToast("Đã lưu Brief & Chỉ số tăng trưởng Marketing!", "success");
    };

    const handleAddMktActivity = async (textOverride) => {
      const txt = (textOverride || mktLogInput || "").trim();
      if (!txt) return;
      await DataService.addMarketingLog(client.id, { title: txt, actor: mktActor });
      if (!textOverride) setMktLogInput("");
      showToast("📣 Đã ghi nhật ký hoạt động Marketing!", "success");
    };

    const handleCreateDeliverable = async (e) => {
      e.preventDefault();
      if (!newDelivLabel.trim()) return;
      await DataService.addDeliverableItem(
        client.id,
        { label: newDelivLabel.trim(), target: Number(newDelivTarget) || 10 },
        mktActor
      );
      setNewDelivLabel("");
      setShowAddDeliv(false);
    };

    // -------------------- XỬ LÝ CUSTOMER SUPPORT (TAB 3) --------------------
    const handleCreateTicket = async (e) => {
      e.preventDefault();
      if (!supDesc.trim()) {
        showToast("Vui lòng nhập mô tả vấn đề khách báo!", "warning");
        return;
      }
      await DataService.createSupportTicket(client.id, {
        category: supCategory,
        priority: supPriority,
        description: supDesc.trim(),
        assignee: supAssignee
      });
      setSupDesc("");
      showToast("🎧 Đã tạo phiếu Support mới & đồng bộ cảnh báo toàn hệ thống!", "success");
    };

    const handleAdvanceTicket = async (ticket, nextStatus) => {
      const draft = (ticketNoteDrafts[ticket.id] || "").trim();
      if (nextStatus === "resolved" && !draft && !ticket.resolution) {
        showToast("Vui lòng nhập phương án đã xử lý vào ô kết quả trước khi đóng phiếu!", "warning");
        return;
      }
      const patch = { status: nextStatus };
      if (nextStatus === "in_progress") {
        patch.progressNote = draft || ticket.progressNote || "Đang kiểm tra & xử lý cho tiệm.";
      } else if (nextStatus === "resolved") {
        patch.resolution = draft || ticket.resolution || "Đã khắc phục hoàn tất & xác nhận với chủ tiệm.";
      }
      await DataService.updateSupportTicket(client.id, ticket.id, patch, supAssignee);
      setTicketNoteDrafts((prev) => ({ ...prev, [ticket.id]: "" }));
      showToast(
        nextStatus === "resolved"
          ? "✅ Đã đóng phiếu " + ticket.code + " & lưu vào Bản ghi lịch sử sự cố!"
          : "🔧 Đã chuyển phiếu " + ticket.code + " sang Đang xử lý!",
        "success"
      );
    };

    // -------------------- XỬ LÝ ACCOUNT MANAGER (TAB 4) --------------------
    const liveReportUrlVi = DataService.buildClientReportUrl ? DataService.buildClientReportUrl(client, "vi") : "";
    const liveReportUrlEn = DataService.buildClientReportUrl ? DataService.buildClientReportUrl(client, "en") : "";
    const activeLiveReportUrl = reportLang === "en" ? liveReportUrlEn : liveReportUrlVi;

    const handleCopyClientReportLink = async (langCode) => {
      await DataService.ensureClientReportToken(client.id, false);
      const url = DataService.buildClientReportUrl(client, langCode);
      await copyTextToClipboard(url);
      showToast(
        langCode === "en"
          ? "🇺🇸 Đã copy Link Báo Cáo Trực Tiếp (English) để gửi cho chủ tiệm!"
          : "🇻🇳 Đã copy Link Báo Cáo Trực Tiếp (Tiếng Việt) để gửi SMS/Zalo!",
        "success"
      );
    };

    const handleCreateOnboardingLink = async () => {
      if (!DataService.createClientOnboardingLink) return;
      const res = await DataService.createClientOnboardingLink(client.id, client.preferredLanguage === "Tiếng Việt" ? "vi" : "en");
      if (res && res.url) {
        await copyTextToClipboard(res.url);
        showToast("📋 Đã tạo & copy Link Form Setup 1-Chạm (simplemarketingus.com) vào Vault!", "success");
      }
    };

    const handleRegenerateClientReportLink = async () => {
      await DataService.ensureClientReportToken(client.id, true);
      showToast("🔄 Đã tạo mã Link Báo Cáo mới (Link cũ đã tự động vô hiệu hóa)!", "info");
    };

    const reportSmsText = (() => {
      const m = client.metrics || {};
      const bR = Number(m.baselineRating || 0);
      const cR = Number(m.currentRating || bR);
      const bRev = Number(m.baselineReviews || 0);
      const cRev = Number(m.currentReviews || bRev);
      const gainRev = Math.max(0, cRev - bRev);
      const delivSummary = (client.deliverables || [])
        .map((d) => d.label + ": " + d.completed + "/" + d.target + (d.unit ? " " + d.unit : ""))
        .join(" | ");
      const liveLinkLineEn = includeLiveLinkInSms && liveReportUrlEn ? "\n🔗 Live Progress Report: " + liveReportUrlEn : "";
      const liveLinkLineVi = includeLiveLinkInSms && liveReportUrlVi ? "\n🔗 Xem báo cáo trực tiếp tại đây: " + liveReportUrlVi : "";

      if (reportLang === "en") {
        return (
          "Hi " +
          client.ownerName +
          ", here is your latest marketing update from Simple Marketing US for " +
          client.salonName +
          " (" +
          client.packageName +
          "):\n" +
          "⭐ Google Maps Rating: " +
          (bR > 0 ? bR + "★ -> " + cR + "★" : cR + "★") +
          "\n📈 Total Reviews: " +
          cRev +
          (gainRev > 0 ? " (+" + gainRev + " new 5★ reviews!)" : "") +
          (delivSummary ? "\n✅ Deliverables: " + delivSummary : "") +
          (client.metrics.currentWebSeo ? "\n🌐 Local SEO: " + client.metrics.currentWebSeo : "") +
          liveLinkLineEn +
          "\nLet us know if you need any menu or promo updates for this week!"
        );
      }

      return (
        "Dạ chào " +
        client.ownerName +
        ", team Simple Marketing gửi anh/chị báo cáo kết quả của tiệm " +
        client.salonName +
        " (" +
        client.packageName +
        "):\n" +
        "⭐ Điểm Google Maps: " +
        (bR > 0 ? "từ " + bR + "★ tăng lên " + cR + "★" : cR + "★") +
        "\n📈 Tổng số đánh giá: " +
        cRev +
        " reviews" +
        (gainRev > 0 ? " (tăng thêm +" + gainRev + " reviews 5★ mới!)" : "") +
        (delivSummary ? "\n✅ Tiến độ hạng mục: " + delivSummary : "") +
        (client.metrics.currentWebSeo ? "\n🌐 Ghi nhận SEO/Web: " + client.metrics.currentWebSeo : "") +
        liveLinkLineVi +
        "\nTuần này tiệm mình có muốn đổi ưu đãi hay bảng giá mùa lễ nào không để tụi em cập nhật liền ạ?"
      );
    })();

    const handleSelectRenewPkg = (pkgId) => {
      setRenewPkgId(pkgId);
      if (pkgId === "pkg_custom") return;
      const found = Catalog.SERVICE_PACKAGES.find((p) => p.id === pkgId);
      if (found) {
        setRenewCustomName(found.name);
        setRenewCycle(found.billingCycle);
        setRenewPrice(found.defaultPrice);
        const sIso = fromDateInputValue(renewStart) || new Date().toISOString();
        setRenewExpiry(
          toDateInputValue(Catalog.calculateExpiryDateISO(sIso, found.billingCycle, found.durationDays))
        );
      }
    };

    const handleSubmitRenew = async (e) => {
      e.preventDefault();
      await DataService.renewSubscription(client.id, {
        mode: renewMode,
        packageId: renewPkgId,
        packageName: renewCustomName,
        billingCycle: renewCycle,
        dealValue: Number(renewPrice) || 0,
        startDate: fromDateInputValue(renewStart) || new Date().toISOString(),
        expiresAt: fromDateInputValue(renewExpiry),
        note: renewNote,
        actor: amActor
      });
      setShowRenewBox(false);
      setRenewNote("");
      showToast("🎉 Đã hoàn tất Gia hạn / Đổi gói & lưu kỳ cũ vào Lịch sử LTV!", "success");
    };

    const healthBadgeConfig = {
      green: {
        bg: "bg-emerald-100 text-emerald-800 border-emerald-300",
        label: "🟢 Ổn định"
      },
      yellow: {
        bg: "bg-amber-100 text-amber-900 border-amber-300",
        label: "🟡 Cần chăm sóc"
      },
      red: {
        bg: "bg-rose-100 text-rose-800 border-rose-300",
        label: "🔴 Nguy cơ rời bỏ"
      }
    }[sig.effectiveHealth || "green"];

    const expiryBadgeStyle =
      sig.expiryLevel === "paused"
        ? "bg-slate-200 text-slate-800 border-slate-300"
        : sig.expiryLevel === "red"
        ? "bg-rose-600 text-white border-rose-700 shadow-sm"
        : sig.expiryLevel === "yellow"
        ? "bg-amber-100 text-amber-900 border-amber-300"
        : "bg-emerald-100 text-emerald-800 border-emerald-300";

    const filteredTickets = (client.supportTickets || []).filter((tk) =>
      ticketFilter === "open" ? tk.status !== "resolved" : true
    );

    return (
      <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose}>
        <aside
          onClick={(e) => e.stopPropagation()}
          className="drawer-slide-in w-full max-w-4xl bg-slate-50 h-full shadow-drawer flex flex-col border-l border-slate-200 overflow-hidden"
        >
          {/* ==================== PHẦN ĐẦU CỐ ĐỊNH (STICKY HEADER + THỜI HẠN GÓI) ==================== */}
          <div className="bg-white border-b border-slate-200 px-6 pt-4 pb-3 shrink-0 space-y-3">
            {/* Dòng 1: Định danh tiệm + Đèn sức khỏe + Nút đóng */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span
                    className={
                      "text-[13.5px] font-extrabold px-2.5 py-0.5 rounded-full border " +
                      (client.trackType === "fast_track"
                        ? "bg-amber-100 text-amber-800 border-amber-300"
                        : "bg-indigo-100 text-indigo-800 border-indigo-200")
                    }
                  >
                    {client.trackType === "fast_track" ? "⚡ Fast-Track" : "🛠️ Full-Track"}
                  </span>

                  <span className={"text-[13.5px] font-extrabold px-2.5 py-0.5 rounded-full border " + healthBadgeConfig.bg}>
                    {healthBadgeConfig.label}
                  </span>

                  <span className="text-[13.5px] font-bold px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                    📍 {client.stateCode} • {localClock} ({client.timezoneShort})
                  </span>

                  {client.external_lead_id && (
                    <span className="text-[13px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      #{client.external_lead_id}
                    </span>
                  )}

                  {sig.urgentOpenCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("support")}
                      className="text-[13px] font-extrabold px-2.5 py-0.5 rounded-full bg-rose-600 text-white animate-pulse"
                    >
                      🔴 {sig.urgentOpenCount} Phiếu Khẩn Cấp!
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-black text-slate-900 truncate">{client.salonName}</h2>
                  <button
                    type="button"
                    onClick={() => setEditingProfile(!editingProfile)}
                    className="text-[13px] font-bold text-sky-700 hover:text-sky-900 bg-sky-50 hover:bg-sky-100 px-2.5 py-0.5 rounded-lg border border-sky-200"
                  >
                    {editingProfile ? "Đóng sửa" : "✏️ Sửa tiệm"}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-slate-600 font-semibold mt-0.5">
                  <span>👤 {client.ownerName} ({client.preferredLanguage})</span>
                  <span>📱 SMS: <strong className="text-slate-800">{client.mobilePhone || client.phone || "—"}</strong></span>
                  {client.salonPhone && (
                    <span>☎️ Bàn: <strong className="text-slate-800">{client.salonPhone}</strong></span>
                  )}
                  <span>💰 Kỳ này: <strong className="text-emerald-700">{formatUSD(client.dealValue)}</strong> (LTV: {formatUSD(client.lifetimeValue)})</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onOpenTemplatesModal && (
                  <button
                    type="button"
                    onClick={() => onOpenTemplatesModal(client.id, "all")}
                    className="text-[13.5px] font-extrabold px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white shadow-sm"
                    title="Mở Kho Mẫu Tin Nhắn Song Ngữ Việt/Anh (tự điền thông tin tiệm này)"
                  >
                    💬 Mẫu Tin Nhắn
                  </button>
                )}

                <select
                  value={client.stage}
                  onChange={(e) => DataService.moveClientStage(client.id, e.target.value)}
                  className="text-[14px] font-extrabold rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-slate-800"
                >
                  <option value="onboarding">1. Chờ Kích Hoạt</option>
                  <option value="setup">2. Đang Cài Đặt</option>
                  <option value="active">3. Đang Vận Hành</option>
                  <option value="paused">⏸️ Tạm Dừng / Bảo Lưu</option>
                </select>

                <button
                  type="button"
                  onClick={() =>
                    DataService.updateClient(
                      client.id,
                      {
                        paymentStatus:
                          client.paymentStatus === "Đã thanh toán" ? "Chờ thanh toán" : "Đã thanh toán"
                      },
                      { author: "AM", text: "💳 Cập nhật trạng thái thanh toán." }
                    )
                  }
                  className={
                    "text-[13.5px] font-extrabold px-3 py-1.5 rounded-xl border " +
                    (client.paymentStatus === "Đã thanh toán"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                      : "bg-amber-50 text-amber-800 border-amber-300")
                  }
                >
                  {client.paymentStatus === "Đã thanh toán" ? "✓ Đã TT" : "⏳ Chờ TT"}
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
                  title="Đóng ngăn chi tiết"
                >
                  <Icon name="X" size={18} />
                </button>
              </div>
            </div>

            {/* Form sửa nhanh thông tin liên hệ (nếu mở) */}
            {editingProfile && (
              <div className="p-3.5 rounded-2xl bg-sky-50/80 border border-sky-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[14.5px]">
                <input
                  value={profileForm.salonName || ""}
                  onChange={(e) => setProfileForm({ ...profileForm, salonName: e.target.value })}
                  placeholder="Tên tiệm Nail"
                  className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-bold"
                />
                <input
                  value={profileForm.ownerName || ""}
                  onChange={(e) => setProfileForm({ ...profileForm, ownerName: e.target.value })}
                  placeholder="Tên chủ tiệm"
                  className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                />
                <input
                  value={profileForm.mobilePhone || ""}
                  onChange={(e) => setProfileForm({ ...profileForm, mobilePhone: e.target.value })}
                  placeholder="Số Di động chủ (SMS)"
                  className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                />
                <input
                  value={profileForm.salonPhone || ""}
                  onChange={(e) => setProfileForm({ ...profileForm, salonPhone: e.target.value })}
                  placeholder="Số ĐT Bàn tiệm"
                  className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                />
                <input
                  value={profileForm.address || ""}
                  onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                  placeholder="Địa chỉ tiệm"
                  className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                />
                <div className="flex gap-2">
                  <select
                    value={profileForm.stateCode || "CA"}
                    onChange={(e) => setProfileForm({ ...profileForm, stateCode: e.target.value })}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white font-bold flex-1"
                  >
                    {Catalog.US_STATES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} - {s.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold"
                  >
                    Lưu
                  </button>
                </div>
              </div>
            )}

            {/* CỤM ĐIỀU KHIỂN THỜI HẠN GÓI SỬ DỤNG LINH HOẠT + QUICK CONTROLS + AUDIT LOG */}
            <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[14px] font-black text-slate-800">
                    📦 {client.packageName}
                  </span>
                  <span className={"text-[13.5px] font-extrabold px-2.5 py-0.5 rounded-full border " + expiryBadgeStyle}>
                    {client.isPausedPackage
                      ? "⏸️ Đang bảo lưu (" + (sig.daysUntilExpiry !== null ? sig.daysUntilExpiry : 0) + " ngày đóng băng)"
                      : sig.daysUntilExpiry === null
                      ? "Theo tiến độ gói lẻ"
                      : sig.daysUntilExpiry < 0
                      ? "🔴 Đã quá hạn " + Math.abs(sig.daysUntilExpiry) + " ngày!"
                      : "⏳ Còn " + sig.daysUntilExpiry + " ngày"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      triggerQuickTimeButton(
                        { type: "quick_add", quickAddDays: 7, label: "Cộng nhanh +7 ngày hạn gói" },
                        "Tặng thêm +7 ngày hỗ trợ / ưu đãi khách hàng"
                      )
                    }
                    className="text-[13px] font-extrabold px-2.5 py-1 rounded-lg bg-white hover:bg-sky-50 text-sky-700 border border-sky-200"
                  >
                    +7 ngày
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerQuickTimeButton(
                        { type: "quick_add", quickAddDays: 15, label: "Cộng nhanh +15 ngày hạn gói" },
                        "Tặng thêm +15 ngày ưu đãi chăm sóc khách"
                      )
                    }
                    className="text-[13px] font-extrabold px-2.5 py-1 rounded-lg bg-white hover:bg-sky-50 text-sky-700 border border-sky-200"
                  >
                    +15 ngày
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerQuickTimeButton(
                        { type: "quick_add", quickAddMonths: 1, label: "Cộng nhanh +1 tháng hạn gói" },
                        "Cộng thêm +1 tháng ưu đãi cam kết"
                      )
                    }
                    className="text-[13px] font-extrabold px-2.5 py-1 rounded-lg bg-white hover:bg-sky-50 text-sky-700 border border-sky-200"
                  >
                    +1 tháng
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerQuickTimeButton(
                        {
                          type: "pause_toggle",
                          label: client.isPausedPackage ? "Mở lại gói sau bảo lưu" : "Tạm bảo lưu gói sử dụng"
                        },
                        client.isPausedPackage
                          ? "Chủ tiệm hoạt động lại, bù ngày bảo lưu"
                          : "Chủ tiệm xin tạm bảo lưu gói (sửa tiệm / nghỉ phép)"
                      )
                    }
                    className={
                      "text-[13px] font-extrabold px-2.5 py-1 rounded-lg border " +
                      (client.isPausedPackage
                        ? "bg-emerald-600 text-white border-emerald-700"
                        : "bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300")
                    }
                  >
                    {client.isPausedPackage ? "▶️ Mở lại gói" : "⏸️ Tạm bảo lưu"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDateAuditLogs(!showDateAuditLogs)}
                    className="text-[13px] font-bold px-2.5 py-1 rounded-lg bg-slate-200/70 hover:bg-slate-200 text-slate-700"
                  >
                    📜 Log hạn ({(client.dateAdjustmentLogs || []).length})
                  </button>
                </div>
              </div>

              {/* 2 Ô Lịch Mở Khóa 2 Chiều: Ngày bắt đầu & Ngày hết hạn + Chu kỳ */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
                <label className="flex items-center justify-between gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200 text-[14px]">
                  <span className="font-bold text-slate-500 whitespace-nowrap">Chu kỳ:</span>
                  <select
                    value={cycleInput}
                    onChange={(e) => handleStartOrCycleChange(startInput, e.target.value)}
                    className="font-extrabold text-slate-800 bg-transparent outline-none text-right"
                  >
                    {Catalog.BILLING_CYCLES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center justify-between gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200 text-[14px]">
                  <span className="font-bold text-slate-500 whitespace-nowrap">Bắt đầu:</span>
                  <input
                    type="date"
                    value={startInput}
                    onChange={(e) => handleStartOrCycleChange(e.target.value, cycleInput)}
                    className="font-extrabold text-slate-800 bg-transparent outline-none"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 bg-white px-3 py-1.5 rounded-xl border border-sky-200 text-[14px]">
                  <span className="font-bold text-sky-700 whitespace-nowrap">Hết hạn:</span>
                  <input
                    type="date"
                    value={expiryInput}
                    onChange={(e) => handleManualExpiryChange(e.target.value)}
                    className="font-extrabold text-sky-900 bg-transparent outline-none"
                  />
                </label>
              </div>

              {/* Ô Nhỏ Nhập Nhanh Lý Do Điều Chỉnh Khi Có Thay Đổi Thời Hạn */}
              {pendingDateAction && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13.5px] font-extrabold text-amber-900">
                    <span>📝 Xác nhận: {pendingDateAction.label}</span>
                    <div className="flex flex-wrap gap-1">
                      {["Chờ tiệm nhận máy POS", "Tặng thêm ngày ưu đãi", "Bù ngày bảo trì kỹ thuật"].map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setDateReason(chip)}
                          className="text-[12px] px-2 py-0.5 rounded bg-white border border-amber-300 text-amber-800 hover:bg-amber-100"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      value={dateActor}
                      onChange={(e) => setDateActor(e.target.value)}
                      placeholder="Người sửa"
                      className="w-32 px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-[14px] font-bold"
                    />
                    <input
                      value={dateReason}
                      onChange={(e) => setDateReason(e.target.value)}
                      placeholder="Nhập lý do điều chỉnh thời hạn để lưu vào Audit Log..."
                      className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-[14px]"
                    />
                    <button
                      type="button"
                      onClick={confirmDateAdjustment}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[14px] font-extrabold"
                    >
                      Lưu & Ghi Log
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingDateAction(null);
                        setStartInput(toDateInputValue(client.startDate));
                        setExpiryInput(toDateInputValue(client.expiresAt));
                        setCycleInput(client.billingCycle);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-600 text-[13.5px] font-bold"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              )}

              {/* Danh sách Nhật ký chỉnh sửa thời hạn (Date Adjustment Audit Log) */}
              {showDateAuditLogs && (
                <div className="bg-white rounded-xl border border-slate-200 p-2.5 max-h-40 overflow-y-auto space-y-1.5">
                  <div className="text-[13px] font-extrabold text-slate-500 uppercase tracking-wider">
                    Nhật ký điều chỉnh thời hạn gói (Audit Log cố định)
                  </div>
                  {(client.dateAdjustmentLogs || []).length === 0 ? (
                    <div className="text-[14px] text-slate-400 italic">Chưa có lần điều chỉnh ngày nào.</div>
                  ) : (
                    (client.dateAdjustmentLogs || []).map((dl) => (
                      <div key={dl.id} className="text-[13.5px] p-2 rounded-lg bg-slate-50 border border-slate-200/80">
                        <div className="flex flex-wrap justify-between gap-2 font-bold text-slate-700">
                          <span>
                            🕒 {formatDateTimeVN(dl.at)} • bởi <span className="text-sky-700">{dl.actor}</span>
                          </span>
                          <span className="text-slate-600">
                            Hạn: {formatDateVN(dl.oldExpiry)} → <strong className="text-emerald-700">{formatDateVN(dl.newExpiry)}</strong>
                          </span>
                        </div>
                        <div className="text-slate-600 mt-0.5">Lý do: {dl.reason}</div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* THANH 4 TAB NGHIỆP VỤ */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {[
                { id: "vault", label: "1. Hồ sơ & Vault", badge: sig.completedTasks + "/" + sig.totalTasks },
                { id: "marketing", label: "2. CRM Marketing", badge: sig.deliverablesPct + "%" },
                {
                  id: "support",
                  label: "3. CRM Support",
                  badge: sig.openTicketsCount > 0 ? sig.openTicketsCount + " mở" : "0",
                  alert: sig.hasSupportAlertRed
                },
                { id: "am", label: "4. Account Manager", badge: (client.subscriptionHistory || []).length + 1 + " kỳ" }
              ].map((tb) => {
                const active = activeTab === tb.id;
                return (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => setActiveTab(tb.id)}
                    className={
                      "flex items-center justify-between gap-1.5 px-3 py-2 rounded-xl text-[14px] font-extrabold border transition-all " +
                      (active
                        ? "bg-brand-cobalt text-white border-brand-cobalt shadow-sm"
                        : tb.alert
                        ? "bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100"
                        : "bg-slate-100/80 text-slate-700 border-slate-200 hover:bg-white")
                    }
                  >
                    <span className="truncate">{tb.label}</span>
                    <span
                      className={
                        "text-[12px] px-1.5 py-0.5 rounded-md " +
                        (active
                          ? "bg-white/20 text-white"
                          : tb.alert
                          ? "bg-rose-600 text-white"
                          : "bg-white text-slate-600")
                      }
                    >
                      {tb.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ==================== NỘI DUNG CHI TIẾT TỪNG TAB ==================== */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {/* -------------------- TAB 1: HỒ SƠ & TÀI NGUYÊN (ONBOARDING & CLIENT VAULT) -------------------- */}
            {activeTab === "vault" && (
              <div className="space-y-5">
                {/* Khung ghim Ghi chú bàn giao gốc từ Sale */}
                <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200 space-y-1">
                  <div className="flex items-center justify-between text-[13.5px] font-black text-amber-900 uppercase">
                    <span>📌 Ghi chú bàn giao gốc từ Sale ({client.salesRep})</span>
                    {client.stage === "onboarding" && sig.canFastTrackSkip && (
                      <button
                        type="button"
                        onClick={() => {
                          DataService.moveClientStage(client.id, "active", { fastTrackSkip: true });
                          showToast("⚡ Đã kích hoạt nhanh chuyển thẳng sang Đang Vận Hành!", "success");
                        }}
                        className="px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[13px] font-extrabold"
                      >
                        ⚡ Kích hoạt nhanh → Cột 3
                      </button>
                    )}
                  </div>
                  <p className="text-[15.5px] text-amber-950 whitespace-pre-line leading-relaxed font-medium">
                    {client.salesHandoverNotes}
                  </p>
                </div>

                {/* Ngăn liên kết 1 chạm (Client Vault) */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h3 className="text-base font-black text-slate-900">🔐 Ngăn Liên Kết 1 Chạm (Client Vault)</h3>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={handleCreateOnboardingLink}
                        className="text-[13px] font-extrabold px-3 py-1 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200"
                        title="Tạo & copy Link Form Setup 1-Chạm trên simplemarketingus.com (tự đồng bộ ngược vào hồ sơ tiệm khi khách điền xong)"
                      >
                        ✨ Tạo &amp; Copy Link Form Setup
                      </button>
                      <button
                        type="button"
                        onClick={() => (editingVault ? handleSaveVault() : setEditingVault(true))}
                        className="text-[13.5px] font-extrabold px-3 py-1 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200"
                      >
                        {editingVault ? "💾 Lưu liên kết" : "✏️ Gắn / Sửa Link"}
                      </button>
                    </div>
                  </div>

                  {editingVault ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[14.5px]">
                      {[
                        { k: "googleMapsUrl", label: "📍 Link Google Maps tiệm" },
                        { k: "driveFolderUrl", label: "📁 Link Google Drive (Ảnh, Menu, Giấy phép)" },
                        { k: "onboardingFormUrl", label: "📋 Link Form Onboarding" },
                        { k: "invoicePdfUrl", label: "🧾 Link File Invoice PDF" },
                        { k: "websiteUrl", label: "🌐 Link Website tiệm" }
                      ].map((item) => (
                        <label key={item.k} className="block space-y-1">
                          <span className="text-[13px] font-bold text-slate-600">{item.label}</span>
                          <input
                            value={vaultForm[item.k] || ""}
                            onChange={(e) => setVaultForm({ ...vaultForm, [item.k]: e.target.value })}
                            placeholder="https://..."
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-300"
                          />
                        </label>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[
                        { k: "googleMapsUrl", label: "Google Maps", icon: "📍" },
                        { k: "driveFolderUrl", label: "Thư mục Drive", icon: "📁" },
                        { k: "onboardingFormUrl", label: "Form Onboarding", icon: "📋" },
                        { k: "invoicePdfUrl", label: "Invoice PDF", icon: "🧾" },
                        { k: "websiteUrl", label: "Website Tiệm", icon: "🌐" }
                      ].map((v) => {
                        const url = client.vault && client.vault[v.k];
                        return url ? (
                          <a
                            key={v.k}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-sky-50/70 hover:bg-sky-100 border border-sky-200 text-[14.5px] font-extrabold text-sky-900"
                          >
                            <span>{v.icon} {v.label}</span>
                            <span className="text-sky-600">Mở ↗</span>
                          </a>
                        ) : (
                          <button
                            key={v.k}
                            type="button"
                            onClick={() => setEditingVault(true)}
                            className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 text-[14px] font-bold text-slate-400"
                          >
                            <span>{v.icon} {v.label}</span>
                            <span>+ Gắn link</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Thông tin & Ảnh chủ tiệm đã tự điền qua Form Setup Online */}
                  {(client.onboardingSubmittedAt || (client.vault && Array.isArray(client.vault.onboardingUploads) && client.vault.onboardingUploads.length > 0)) && (
                    <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[13.5px] font-extrabold text-emerald-900">
                          📋✅ Chủ tiệm đã nộp Form Setup Online
                        </span>
                        {client.onboardingSubmittedAt && (
                          <span className="text-[12px] font-bold text-emerald-700">
                            {formatDateTimeVN(client.onboardingSubmittedAt)}
                          </span>
                        )}
                      </div>
                      {client.onboardingSubmission && (
                        <div className="text-[13px] text-emerald-950 space-y-1">
                          {client.onboardingSubmission.businessHours && (
                            <div>🕒 <strong>Giờ mở cửa:</strong> {client.onboardingSubmission.businessHours}</div>
                          )}
                          {client.onboardingSubmission.socialLinks && (
                            <div>📱 <strong>Social / Booking:</strong> {client.onboardingSubmission.socialLinks}</div>
                          )}
                          {client.onboardingSubmission.needsPosShipping && client.onboardingSubmission.posShippingAddress && (
                            <div>📦 <strong>Địa chỉ giao POS:</strong> {client.onboardingSubmission.posShippingAddress} {client.onboardingSubmission.stationCount ? ("(" + client.onboardingSubmission.stationCount + ")") : ""}</div>
                          )}
                          {client.onboardingSubmission.specialNotes && (
                            <div>📝 <strong>Ghi chú của chủ tiệm:</strong> {client.onboardingSubmission.specialNotes}</div>
                          )}
                        </div>
                      )}
                      {client.vault && Array.isArray(client.vault.onboardingUploads) && client.vault.onboardingUploads.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {client.vault.onboardingUploads.map((up, idx) => (
                            <a
                              key={idx}
                              href={up.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-100 border border-emerald-300 text-[12.5px] font-bold text-emerald-900"
                            >
                              🖼️ {up.name || ("Ảnh #" + (idx + 1))} ↗
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tư liệu đầu vào */}
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                    {[
                      { k: "photosAndMenu", label: "Ảnh tiệm & Bảng giá Menu" },
                      { k: "gbpAccess", label: "Quyền Google Business Profile" },
                      { k: "legalOrForm", label: "Form Onboarding / Hồ sơ Merchant" }
                    ].map((d) => {
                      const checked = Boolean(client.onboardingDocs && client.onboardingDocs[d.k]);
                      return (
                        <button
                          key={d.k}
                          type="button"
                          onClick={() => handleToggleDoc(d.k, d.label)}
                          className={
                            "text-[13.5px] font-extrabold px-3 py-1.5 rounded-xl border " +
                            (checked
                              ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                              : "bg-white text-slate-600 border-slate-300")
                          }
                        >
                          {checked ? "✅ " : "⬜ "} {d.label}
                        </button>
                      );
                    })}

                    {onOpenTemplatesModal && (
                      <button
                        type="button"
                        onClick={() => onOpenTemplatesModal(client.id, "onboarding")}
                        className="text-[13.5px] font-extrabold px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 ml-auto"
                      >
                        💬 Mẫu xin Hồ sơ / Quyền GBP
                      </button>
                    )}
                  </div>
                </div>

                {/* Theo dõi vận chuyển thiết bị POS / Ấn phẩm */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-black text-slate-900">
                      📦 Theo Dõi Vận Chuyển Hệ Thống POS / Ấn Phẩm
                    </h3>
                    <label className="inline-flex items-center gap-2 text-[13.5px] font-bold text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(client.hasHardware)}
                        onChange={(e) =>
                          DataService.updateClient(client.id, { hasHardware: e.target.checked })
                        }
                        className="w-4 h-4 accent-indigo-600"
                      />
                      <span>Gói có giao phần cứng POS / Ấn phẩm</span>
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <input
                      value={trackingDraft}
                      onChange={(e) => setTrackingDraft(e.target.value)}
                      placeholder="Nhập Mã vận đơn UPS / FedEx / USPS (VD: 1Z999AA101...)"
                      className="flex-1 min-w-[220px] px-3.5 py-2 rounded-xl border border-slate-300 text-[14.5px] font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => handleShippingUpdate(client.vault.shippingStatus || "Chờ gửi")}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[14px] font-extrabold"
                    >
                      Lưu vận đơn
                    </button>
                    {onOpenTemplatesModal && (
                      <button
                        type="button"
                        onClick={() => onOpenTemplatesModal(client.id, "pos_shipping")}
                        className="px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[13.5px] font-extrabold"
                      >
                        💬 Mẫu báo Tracking POS
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {Catalog.SHIPPING_STEPS.map((step, i) => {
                      const active = (client.vault.shippingStatus || "Chờ gửi") === step;
                      return (
                        <button
                          key={step}
                          type="button"
                          onClick={() => handleShippingUpdate(step)}
                          className={
                            "py-2 px-3 rounded-xl text-[14px] font-extrabold border transition-all " +
                            (active
                              ? "bg-indigo-600 text-white border-indigo-700 shadow-sm"
                              : "bg-slate-50 hover:bg-indigo-50 text-slate-700 border-slate-200")
                          }
                        >
                          {i + 1}. {step}
                        </button>
                      );
                    })}

                    {onOpenTemplatesModal && (
                      <button
                        type="button"
                        onClick={() => onOpenTemplatesModal(client.id, "onboarding")}
                        className="text-[13.5px] font-extrabold px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 ml-auto"
                      >
                        💬 Mẫu xin Hồ sơ / Quyền GBP
                      </button>
                    )}
                  </div>
                </div>

                {/* Checklist cài đặt ban đầu & công việc theo gói */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-black text-slate-900">
                      ✅ Checklist Công Việc Tự Động Theo Gói ({sig.completedTasks}/{sig.totalTasks})
                    </h3>
                    <span className="text-[13.5px] font-extrabold text-emerald-700">
                      Hoàn thành {sig.progressPct}%
                    </span>
                  </div>

                  <div className="space-y-2">
                    {(client.tasks || []).map((t) => (
                      <label
                        key={t.id}
                        className={
                          "flex items-start gap-3 p-2.5 rounded-xl border cursor-pointer " +
                          (t.done ? "bg-slate-50 border-slate-200 opacity-75" : "bg-white border-slate-200 hover:border-sky-300")
                        }
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(t.done)}
                          onChange={() => handleToggleTask(t.id)}
                          className="mt-1 w-4 h-4 accent-emerald-600 shrink-0"
                        />
                        <div className="flex-1 text-[15px]">
                          <span
                            className={
                              "inline-block text-[12px] font-extrabold px-2 py-0.5 rounded mr-2 " +
                              (t.role === "Setup"
                                ? "bg-indigo-100 text-indigo-800"
                                : t.role === "Marketing"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-sky-100 text-sky-800")
                            }
                          >
                            [{t.role}]
                          </span>
                          <span className={t.done ? "line-through text-slate-400" : "font-semibold text-slate-800"}>
                            {t.title}
                          </span>
                        </div>
                      </label>
                    ))}
                  </div>

                  <form onSubmit={handleAddTask} className="flex flex-wrap gap-2 pt-1">
                    <select
                      value={newTaskRole}
                      onChange={(e) => setNewTaskRole(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-[14px] font-extrabold"
                    >
                      <option value="Setup">[Setup]</option>
                      <option value="Marketing">[Marketing]</option>
                      <option value="AM">[AM]</option>
                    </select>
                    <input
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="Thêm đầu việc cài đặt / phát sinh mới..."
                      className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-slate-300 text-[14.5px]"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-brand-cobalt text-white text-[14px] font-extrabold"
                    >
                      + Thêm việc
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* -------------------- TAB 2: CRM MARKETING (CAM KẾT & TĂNG TRƯỞNG) -------------------- */}
            {activeTab === "marketing" && (
              <div className="space-y-5">
                {sig.isMarketingStale7d && (
                  <div className="p-3.5 rounded-2xl bg-amber-100 border border-amber-300 text-[14.5px] font-extrabold text-amber-950 flex items-center justify-between">
                    <span>⚠️ Cảnh báo: Đã {sig.daysSinceMarketingUpdate} ngày chưa có cập nhật hoạt động Marketing mới cho tiệm này!</span>
                  </div>
                )}

                {/* Thanh theo dõi sản lượng & đầu việc định kỳ (Deliverables Tracker) */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5 shadow-card">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-black text-slate-900">
                      🎯 Tiến Độ Sản Lượng Cam Kết (Deliverables Tracker)
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowAddDeliv(!showAddDeliv)}
                      className="text-[13.5px] font-extrabold px-3 py-1 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200"
                    >
                      + Thêm chỉ tiêu
                    </button>
                  </div>

                  {showAddDeliv && (
                    <form onSubmit={handleCreateDeliverable} className="flex flex-wrap gap-2 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
                      <input
                        value={newDelivLabel}
                        onChange={(e) => setNewDelivLabel(e.target.value)}
                        placeholder="Tên hạng mục cam kết (VD: Thiết kế Poster Mùa Lễ)"
                        className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-[14px]"
                      />
                      <input
                        type="number"
                        min="1"
                        value={newDelivTarget}
                        onChange={(e) => setNewDelivTarget(e.target.value)}
                        className="w-24 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-[14px] font-bold"
                      />
                      <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[14px] font-extrabold">
                        Lưu
                      </button>
                    </form>
                  )}

                  <div className="space-y-3">
                    {(client.deliverables || []).map((d) => {
                      const pct = Math.min(100, Math.round(((d.completed || 0) / Math.max(1, d.target || 1)) * 100));
                      return (
                        <div key={d.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[15px] font-extrabold text-slate-800">{d.label}</span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => DataService.updateDeliverable(client.id, d.id, -1, mktActor)}
                                className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-black text-slate-700 hover:bg-slate-100"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min="0"
                                value={d.completed}
                                onChange={(e) =>
                                  DataService.updateDeliverable(
                                    client.id,
                                    d.id,
                                    { completed: Number(e.target.value) || 0 },
                                    mktActor
                                  )
                                }
                                className="w-16 text-center px-2 py-1 rounded-lg border border-slate-300 bg-white font-black text-emerald-700 text-[15px]"
                              />
                              <span className="font-bold text-slate-400">/</span>
                              <input
                                type="number"
                                min="1"
                                value={d.target}
                                onChange={(e) =>
                                  DataService.updateDeliverable(
                                    client.id,
                                    d.id,
                                    { target: Number(e.target.value) || 1 },
                                    mktActor
                                  )
                                }
                                className="w-16 text-center px-2 py-1 rounded-lg border border-slate-200 bg-white font-bold text-slate-700 text-[14.5px]"
                              />
                              <button
                                type="button"
                                onClick={() => DataService.updateDeliverable(client.id, d.id, 1, mktActor)}
                                className="px-2.5 h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[13.5px]"
                              >
                                +1
                              </button>
                              <button
                                type="button"
                                onClick={() => DataService.updateDeliverable(client.id, d.id, 5, mktActor)}
                                className="px-2.5 h-8 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-extrabold text-[13.5px]"
                              >
                                +5
                              </button>
                            </div>
                          </div>
                          <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all"
                              style={{ width: pct + "%" }}
                            />
                          </div>
                        </div>
                      );
                    })}

                    {onOpenTemplatesModal && (
                      <button
                        type="button"
                        onClick={() => onOpenTemplatesModal(client.id, "onboarding")}
                        className="text-[13.5px] font-extrabold px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 ml-auto"
                      >
                        💬 Mẫu xin Hồ sơ / Quyền GBP
                      </button>
                    )}
                  </div>
                </div>

                {/* Bảng đối chiếu Hiệu quả Trước - Sau (Baseline vs. Current) */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-black text-slate-900">
                      📊 Đối Chiếu Hiệu Quả Trước - Sau (Baseline vs. Hiện Tại)
                    </h3>
                    <button
                      type="button"
                      onClick={handleSaveBriefAndMetrics}
                      className="px-3.5 py-1.5 rounded-xl bg-brand-cobalt hover:bg-blue-800 text-white text-[13.5px] font-extrabold"
                    >
                      💾 Lưu Chỉ Số & Brief
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="text-[13.5px] font-black text-slate-500 uppercase">
                        1. Lúc Mới Nhận Tiệm (Baseline)
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[13.5px] font-bold text-slate-600">
                          Điểm sao Maps gốc
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="5"
                            value={metricsForm.baselineRating}
                            onChange={(e) => setMetricsForm({ ...metricsForm, baselineRating: e.target.value })}
                            className="mt-1 w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-black"
                          />
                        </label>
                        <label className="text-[13.5px] font-bold text-slate-600">
                          Số Reviews gốc
                          <input
                            type="number"
                            min="0"
                            value={metricsForm.baselineReviews}
                            onChange={(e) => setMetricsForm({ ...metricsForm, baselineReviews: e.target.value })}
                            className="mt-1 w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-black"
                          />
                        </label>
                      </div>
                      <label className="block text-[13.5px] font-bold text-slate-600">
                        Tình trạng Website / SEO ban đầu
                        <input
                          value={metricsForm.baselineWebSeo || ""}
                          onChange={(e) => setMetricsForm({ ...metricsForm, baselineWebSeo: e.target.value })}
                          placeholder="VD: Hạng 9 Google Maps, chưa có web..."
                          className="mt-1 w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                        />
                      </label>
                    </div>

                    <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                      <div className="flex items-center justify-between text-[13.5px] font-black text-emerald-800 uppercase">
                        <span>2. Kết Quả Hiện Tại (Current)</span>
                        {sig.reviewsGain > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[12px]">
                            +{sig.reviewsGain} Reviews mới!
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[13.5px] font-bold text-emerald-900">
                          Điểm sao hiện tại
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="5"
                            value={metricsForm.currentRating}
                            onChange={(e) => setMetricsForm({ ...metricsForm, currentRating: e.target.value })}
                            className="mt-1 w-full px-3 py-1.5 rounded-lg border border-emerald-300 bg-white font-black text-emerald-800"
                          />
                        </label>
                        <label className="text-[13.5px] font-bold text-emerald-900">
                          Tổng Reviews hiện tại
                          <input
                            type="number"
                            min="0"
                            value={metricsForm.currentReviews}
                            onChange={(e) => setMetricsForm({ ...metricsForm, currentReviews: e.target.value })}
                            className="mt-1 w-full px-3 py-1.5 rounded-lg border border-emerald-300 bg-white font-black text-emerald-800"
                          />
                        </label>
                      </div>
                      <label className="block text-[13.5px] font-bold text-emerald-900">
                        Hiệu quả Website / Thứ hạng SEO hiện tại
                        <input
                          value={metricsForm.currentWebSeo || ""}
                          onChange={(e) => setMetricsForm({ ...metricsForm, currentWebSeo: e.target.value })}
                          placeholder="VD: Lên Top 2 khu vực, +60% khách gọi..."
                          className="mt-1 w-full px-3 py-1.5 rounded-lg border border-emerald-300 bg-white"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Salon Marketing Brief */}
                  <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="text-[13.5px] font-bold text-slate-700">
                      🎁 Ưu đãi chủ lực của tiệm
                      <input
                        value={briefForm.keyPromotions}
                        onChange={(e) => setBriefForm({ ...briefForm, keyPromotions: e.target.value })}
                        placeholder="VD: 15% OFF Mon-Wed..."
                        className="mt-1 w-full px-3 py-1.5 rounded-xl border border-slate-300 font-normal"
                      />
                    </label>
                    <label className="text-[13.5px] font-bold text-slate-700">
                      🎨 Tông màu thương hiệu
                      <input
                        value={briefForm.brandColors}
                        onChange={(e) => setBriefForm({ ...briefForm, brandColors: e.target.value })}
                        placeholder="VD: Hồng Pastel & Vàng Gold..."
                        className="mt-1 w-full px-3 py-1.5 rounded-xl border border-slate-300 font-normal"
                      />
                    </label>
                    <label className="text-[13.5px] font-bold text-slate-700">
                      💅 Dịch vụ mũi nhọn
                      <input
                        value={briefForm.coreServices}
                        onChange={(e) => setBriefForm({ ...briefForm, coreServices: e.target.value })}
                        placeholder="VD: Gel-X, Organic Pedicure..."
                        className="mt-1 w-full px-3 py-1.5 rounded-xl border border-slate-300 font-normal"
                      />
                    </label>
                  </div>
                </div>

                {/* Nhật ký hoạt động Marketing định kỳ */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
                  <h3 className="text-base font-black text-slate-900">
                    📣 Nhật Ký Hoạt Động Marketing Định Kỳ
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "Tối ưu GBP/SEO & đăng ảnh mẫu móng mới lên Google Maps",
                      "Cập nhật video khuyến mãi lên màn hình TV Digital Signage",
                      "Thiết kế & gửi duyệt Banner ưu đãi dịp lễ Mỹ",
                      "Gửi chiến dịch SMS chăm sóc khách cũ quay lại tiệm"
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleAddMktActivity(preset)}
                        className="text-[13px] font-bold px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200"
                      >
                        + {preset}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      value={mktActor}
                      onChange={(e) => setMktActor(e.target.value)}
                      className="w-36 px-3 py-2 rounded-xl border border-slate-300 text-[14px] font-bold"
                    />
                    <input
                      value={mktLogInput}
                      onChange={(e) => setMktLogInput(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddMktActivity()}
                      placeholder="Ghi nhận đầu việc Marketing vừa thực hiện cho tiệm..."
                      className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-slate-300 text-[14.5px]"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddMktActivity()}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[14px] font-extrabold"
                    >
                      Ghi Nhật Ký
                    </button>
                  </div>

                  <div className="space-y-2 max-h-56 overflow-y-auto pt-1">
                    {(client.marketingLogs || []).length === 0 ? (
                      <div className="text-[14px] text-slate-400 italic">Chưa có nhật ký Marketing định kỳ.</div>
                    ) : (
                      (client.marketingLogs || []).map((ml) => (
                        <div key={ml.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[14px] flex justify-between gap-3">
                          <div>
                            <span className="font-extrabold text-emerald-700">[{ml.actor}]</span>{" "}
                            <span className="text-slate-800 font-medium">{ml.title}</span>
                          </div>
                          <span className="text-[13px] text-slate-400 whitespace-nowrap">{formatDateTimeVN(ml.at)}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* -------------------- TAB 3: CRM CUSTOMER SUPPORT (10s TICKET & LỊCH SỬ VĨNH VIỄN) -------------------- */}
            {activeTab === "support" && (
              <div className="space-y-5">
                {/* Khung tạo nhanh phiếu vấn đề trong 10 giây */}
                <form
                  onSubmit={handleCreateTicket}
                  className="bg-white rounded-2xl border-2 border-rose-200 p-4 space-y-3 shadow-card"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-black text-slate-900">
                      ➕ Ghi Nhận Vấn Đề Mới (10-Second Support Ticket)
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      {onOpenTemplatesModal && (
                        <button
                          type="button"
                          onClick={() => onOpenTemplatesModal(client.id, "support_review")}
                          className="text-[13px] font-extrabold px-3 py-1 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200"
                        >
                          💬 Mẫu xử lý Review 1 sao & Báo xong lỗi
                        </button>
                      )}
                      <span className="text-[13px] font-bold text-slate-500">
                        Tự động bật cảnh báo trên Kanban & Hàng đợi Support
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="text-[13.5px] font-bold text-slate-700">
                      Phân loại sự cố
                      <select
                        value={supCategory}
                        onChange={(e) => setSupCategory(e.target.value)}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 font-bold"
                      >
                        {Catalog.SUPPORT_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="text-[13.5px] font-bold text-slate-700">
                      Mức độ ưu tiên
                      <select
                        value={supPriority}
                        onChange={(e) => setSupPriority(e.target.value)}
                        className={
                          "mt-1 w-full px-3 py-2 rounded-xl border font-extrabold " +
                          (supPriority === "urgent"
                            ? "bg-rose-50 border-rose-300 text-rose-800"
                            : "bg-sky-50 border-sky-300 text-sky-800")
                        }
                      >
                        <option value="urgent">Khẩn cấp 🔴 (Ảnh hưởng tại tiệm)</option>
                        <option value="normal">Thông thường 🔵</option>
                      </select>
                    </label>

                    <label className="text-[13.5px] font-bold text-slate-700">
                      Người tiếp nhận
                      <input
                        value={supAssignee}
                        onChange={(e) => setSupAssignee(e.target.value)}
                        placeholder="VD: Support Minh"
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <input
                      value={supDesc}
                      onChange={(e) => setSupDesc(e.target.value)}
                      placeholder="Mô tả chi tiết yêu cầu / sự cố chủ tiệm báo (VD: Máy in POS kẹt giấy, đổi giá Pedicure...)"
                      className="flex-1 min-w-[240px] px-3.5 py-2 rounded-xl border border-slate-300 text-[15px]"
                    />
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[14.5px] font-extrabold"
                    >
                      + Tạo Phiếu Ngay
                    </button>
                  </div>
                </form>

                {/* Bản ghi lịch sử sự cố xuyên suốt (Support Issue History Log) */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5 shadow-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-black text-slate-900">
                      🗂️ Bản Ghi Lịch Sử Sự Cố Xuyên Suốt ({(client.supportTickets || []).length} phiếu)
                    </h3>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setTicketFilter("open")}
                        className={
                          "px-3 py-1 rounded-xl text-[13.5px] font-extrabold border " +
                          (ticketFilter === "open"
                            ? "bg-rose-600 text-white border-rose-600"
                            : "bg-slate-100 text-slate-700 border-slate-200")
                        }
                      >
                        Đang mở ({sig.openTicketsCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setTicketFilter("all")}
                        className={
                          "px-3 py-1 rounded-xl text-[13.5px] font-extrabold border " +
                          (ticketFilter === "all"
                            ? "bg-slate-800 text-white border-slate-800"
                            : "bg-slate-100 text-slate-700 border-slate-200")
                        }
                      >
                        Tất cả lịch sử ({(client.supportTickets || []).length})
                      </button>
                    </div>
                  </div>

                  {filteredTickets.length === 0 ? (
                    <div className="p-6 text-center text-slate-400 font-semibold text-[15px]">
                      Không có phiếu sự cố nào trong mục này.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredTickets.map((tk) => {
                        const isResolved = tk.status === "resolved";
                        const isUrgent = tk.priority === "urgent";
                        return (
                          <div
                            key={tk.id}
                            className={
                              "p-4 rounded-2xl border space-y-2.5 " +
                              (isResolved
                                ? "bg-slate-50 border-slate-200"
                                : isUrgent
                                ? "bg-rose-50/70 border-rose-300"
                                : "bg-sky-50/50 border-sky-200")
                            }
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[13.5px] font-black px-2.5 py-0.5 rounded-lg bg-slate-900 text-white">
                                  {tk.code}
                                </span>
                                <span
                                  className={
                                    "text-[13px] font-extrabold px-2.5 py-0.5 rounded-full " +
                                    (isUrgent ? "bg-rose-600 text-white" : "bg-sky-100 text-sky-800")
                                  }
                                >
                                  {isUrgent ? "Khẩn cấp 🔴" : "Thông thường 🔵"}
                                </span>
                                <span className="text-[13.5px] font-extrabold text-slate-700">
                                  {tk.category}
                                </span>
                              </div>

                              <span
                                className={
                                  "text-[13px] font-extrabold px-2.5 py-0.5 rounded-full border " +
                                  (tk.status === "open"
                                    ? "bg-rose-100 text-rose-800 border-rose-300"
                                    : tk.status === "in_progress"
                                    ? "bg-amber-100 text-amber-900 border-amber-300"
                                    : "bg-emerald-100 text-emerald-800 border-emerald-300")
                                }
                              >
                                {tk.status === "open"
                                  ? "1. Mới tiếp nhận"
                                  : tk.status === "in_progress"
                                  ? "2. Đang xử lý"
                                  : "✓ 3. Đã khắc phục"}
                              </span>
                            </div>

                            <div className="text-[15.5px] font-bold text-slate-900">{tk.description}</div>

                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] text-slate-500 font-semibold">
                              <span>🕒 Khách báo: {formatDateTimeVN(tk.createdAt)}</span>
                              <span>👤 Phụ trách: <strong className="text-slate-700">{tk.assignee}</strong></span>
                              {tk.resolvedAt && (
                                <span className="text-emerald-700 font-bold">
                                  ✅ Hoàn tất: {formatDateTimeVN(tk.resolvedAt)}
                                </span>
                              )}
                            </div>

                            {tk.progressNote && (
                              <div className="text-[14px] text-amber-900 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl">
                                <strong>Tiến trình:</strong> {tk.progressNote}
                              </div>
                            )}

                            {tk.resolution && (
                              <div className="text-[14.5px] text-emerald-900 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
                                <strong>Phương án đã xử lý:</strong> {tk.resolution}
                              </div>
                            )}

                            {!isResolved && (
                              <div className="flex flex-wrap gap-2 pt-1">
                                <input
                                  value={ticketNoteDrafts[tk.id] || ""}
                                  onChange={(e) =>
                                    setTicketNoteDrafts({ ...ticketNoteDrafts, [tk.id]: e.target.value })
                                  }
                                  placeholder={
                                    tk.status === "open"
                                      ? "Nhập ghi chú tiến trình hoặc cách giải quyết thực tế..."
                                      : "Nhập phương án đã xử lý hoàn tất để đóng phiếu..."
                                  }
                                  className="flex-1 min-w-[220px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-[14px]"
                                />
                                {tk.status === "open" && (
                                  <button
                                    type="button"
                                    onClick={() => handleAdvanceTicket(tk, "in_progress")}
                                    className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[13.5px] font-extrabold"
                                  >
                                    🔧 Chuyển Đang xử lý
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleAdvanceTicket(tk, "resolved")}
                                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[13.5px] font-extrabold"
                                >
                                  ✅ Đã khắc phục xong
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* -------------------- TAB 4: CRM ACCOUNT MANAGER (HEALTH, SMS REPORT, RENEW & LTV) -------------------- */}
            {activeTab === "am" && (
              <div className="space-y-5">
                {/* Đèn tín hiệu Sức khỏe Khách hàng */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-black text-slate-900">
                      🚦 Đèn Tín Hiệu Sức Khỏe Khách Hàng (Client Health Score)
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => DataService.setClientHealthOverride(client.id, "auto", "green", amActor)}
                        className={
                          "text-[13px] font-extrabold px-2.5 py-1 rounded-lg border " +
                          (client.healthScoreMode !== "manual"
                            ? "bg-slate-800 text-white border-slate-800"
                            : "bg-slate-100 text-slate-600 border-slate-200")
                        }
                      >
                        Tự động ({sig.autoHealth.toUpperCase()})
                      </button>
                      {[
                        { c: "green", label: "🟢 Ổn định" },
                        { c: "yellow", label: "🟡 Cần chăm sóc" },
                        { c: "red", label: "🔴 Nguy cơ rời bỏ" }
                      ].map((opt) => (
                        <button
                          key={opt.c}
                          type="button"
                          onClick={() => DataService.setClientHealthOverride(client.id, "manual", opt.c, amActor)}
                          className={
                            "text-[13px] font-extrabold px-2.5 py-1 rounded-lg border " +
                            (client.healthScoreMode === "manual" && client.manualHealthScore === opt.c
                              ? "bg-brand-cobalt text-white border-brand-cobalt"
                              : "bg-white text-slate-700 border-slate-300")
                          }
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[14.5px] space-y-1">
                    {sig.healthReasons.map((r, i) => (
                      <div key={i} className="font-semibold text-slate-700">• {r}</div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <label className="inline-flex items-center gap-2 text-[14.5px] font-extrabold text-indigo-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(client.upsellPotential)}
                        onChange={(e) =>
                          DataService.updateClient(
                            client.id,
                            { upsellPotential: e.target.checked },
                            { author: amActor, text: "✨ Đánh dấu cơ hội tiềm năng Upsell lên gói dài hạn." }
                          )
                        }
                        className="w-4 h-4 accent-indigo-600"
                      />
                      <span>🚀 Đánh dấu Tiệm tiềm năng cao Upsell lên gói Combo 6 - 12 tháng</span>
                    </label>
                    <span className="text-[13.5px] text-slate-500 font-semibold">
                      Liên hệ gần nhất: {formatDateVN(client.lastAmContactAt)} • Báo cáo gần nhất: {formatDateVN(client.lastReportSentAt)}
                    </span>
                  </div>
                </div>

                {/* Link Báo Cáo Tiến Độ Trực Tiếp Cho Chủ Tiệm (Read-Only Live Client Report Link) */}
                <div className="bg-white rounded-2xl border border-teal-200 p-4 space-y-3 shadow-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-black text-slate-900">
                        🔗 Link Báo Cáo Tiến Độ Trực Tiếp Cho Chủ Tiệm (Không cần đăng nhập)
                      </h3>
                      <p className="text-[13px] text-slate-500 font-medium">
                        Trang báo cáo riêng chuẩn thương hiệu Mỹ hiển thị Điểm sao &amp; Review Trước → Sau, tiến độ sản lượng và mốc gia hạn (tự ẩn ghi chú nội bộ).
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 text-[12px] font-extrabold">
                      Read-Only • Song ngữ VI/EN
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2">
                    <code className="flex-1 text-[12.5px] text-teal-800 font-semibold truncate">
                      {activeLiveReportUrl || "Đang tạo đường link..."}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopyClientReportLink(reportLang)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-teal-700 text-white text-[12.5px] font-bold shrink-0"
                    >
                      📋 Copy Link
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyClientReportLink("vi")}
                      className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[13px] font-bold"
                    >
                      🇻🇳 Copy Link (Tiếng Việt)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyClientReportLink("en")}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-[13px] font-bold"
                    >
                      🇺🇸 Copy Link (English)
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await DataService.ensureClientReportToken(client.id, false);
                        DataService.openClientReportPreview(client, reportLang);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 text-[13px] font-bold"
                    >
                      👁️ Xem trước trang báo cáo
                    </button>
                    <button
                      type="button"
                      onClick={handleRegenerateClientReportLink}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 text-[12.5px] font-bold"
                      title="Đổi mã bảo mật mới nếu cần vô hiệu hóa link cũ"
                    >
                      🔄 Đổi mã link
                    </button>
                    <label className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-slate-700 ml-auto cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeLiveLinkInSms}
                        onChange={(e) => setIncludeLiveLinkInSms(e.target.checked)}
                        className="w-4 h-4 accent-teal-700"
                      />
                      <span>Đính kèm link vào mẫu SMS bên dưới</span>
                    </label>
                  </div>
                </div>

                {/* Tạo Tin Nhắn Báo Cáo Nhanh (Việt / Anh) */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-black text-slate-900">
                      💬 Tạo Tin Nhắn Báo Cáo Kết Quả Nhanh (Ghép Tự Động Từ Tab Marketing)
                    </h3>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setReportLang("vi")}
                        className={
                          "px-3 py-1 rounded-xl text-[13.5px] font-extrabold border " +
                          (reportLang === "vi" ? "bg-sky-600 text-white border-sky-600" : "bg-slate-100 text-slate-700 border-slate-200")
                        }
                      >
                        🇻🇳 Mẫu Tiếng Việt
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportLang("en")}
                        className={
                          "px-3 py-1 rounded-xl text-[13.5px] font-extrabold border " +
                          (reportLang === "en" ? "bg-sky-600 text-white border-sky-600" : "bg-slate-100 text-slate-700 border-slate-200")
                        }
                      >
                        🇺🇸 Mẫu Tiếng Anh
                      </button>
                    </div>
                  </div>

                  <textarea
                    readOnly
                    rows={5}
                    value={reportSmsText}
                    className="w-full p-3.5 rounded-xl bg-sky-50/60 border border-sky-200 text-[14.5px] text-slate-800 font-medium leading-relaxed"
                  />

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await copyTextToClipboard(reportSmsText);
                        showToast("📋 Đã copy mẫu tin nhắn báo cáo để gửi SMS / Zalo cho chủ tiệm!", "success");
                      }}
                      className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[14px] font-extrabold"
                    >
                      📋 Copy Tin Nhắn Báo Cáo
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await DataService.recordAmCareNote(client.id, {
                          markReportSent: true,
                          actor: amActor,
                          note: "Đã gửi tin nhắn báo cáo kết quả định kỳ (" + (reportLang === "en" ? "Tiếng Anh" : "Tiếng Việt") + ") cho chủ tiệm."
                        });
                        showToast("✅ Đã ghi nhận lịch sử gửi báo cáo định kỳ hôm nay!", "success");
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[14px] font-extrabold"
                    >
                      ✅ Đánh dấu đã gửi báo cáo hôm nay
                    </button>
                    {onOpenTemplatesModal && (
                      <button
                        type="button"
                        onClick={() => onOpenTemplatesModal(client.id, "renewal_upsell")}
                        className="px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-[14px] font-extrabold"
                      >
                        📚 Kho Mẫu Nhắc Gia Hạn / Upsell POS
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                    <input
                      value={amActor}
                      onChange={(e) => setAmActor(e.target.value)}
                      className="w-32 px-3 py-1.5 rounded-xl border border-slate-300 text-[14px] font-bold"
                    />
                    <input
                      value={amCareInput}
                      onChange={(e) => setAmCareInput(e.target.value)}
                      placeholder="Ghi chú nhanh nội dung vừa gọi / nhắn hỏi thăm chủ tiệm..."
                      className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border border-slate-300 text-[14.5px]"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!amCareInput.trim()) return;
                        await DataService.recordAmCareNote(client.id, { note: amCareInput, actor: amActor });
                        setAmCareInput("");
                        showToast("Đã lưu nhật ký chăm sóc AM!", "success");
                      }}
                      className="px-4 py-1.5 rounded-xl bg-slate-800 text-white text-[14px] font-extrabold"
                    >
                      Lưu chăm sóc
                    </button>
                  </div>
                </div>

                {/* Gia hạn / Nâng cấp gói (Renew & Upsell) + Bảng Lịch Sử Các Kỳ Gói & Tổng LTV */}
                <div className="bg-white rounded-2xl border-2 border-emerald-200 p-4 space-y-3.5 shadow-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-black text-slate-900">
                        🔄 Nghiệp Vụ Gia Hạn / Nâng Cấp Gói & Lịch Sử LTV
                      </h3>
                      <p className="text-[14px] text-slate-600 font-semibold">
                        Tổng doanh thu tích lũy (LTV):{" "}
                        <strong className="text-emerald-700 text-base">{formatUSD(client.lifetimeValue)}</strong> qua{" "}
                        <strong>{(client.subscriptionHistory || []).length + 1} kỳ</strong> sử dụng
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowRenewBox(!showRenewBox)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[14.5px] font-extrabold shadow-sm"
                    >
                      {showRenewBox ? "Đóng khung Gia hạn" : "🔄 Gia hạn / Đổi gói mới"}
                    </button>
                  </div>

                  {showRenewBox && (
                    <form onSubmit={handleSubmitRenew} className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-300 space-y-3">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setRenewMode("renew")}
                          className={
                            "flex-1 py-2 rounded-xl text-[14px] font-extrabold border " +
                            (renewMode === "renew" ? "bg-emerald-700 text-white border-emerald-700" : "bg-white text-slate-700 border-slate-300")
                          }
                        >
                          🔄 Tái ký / Gia hạn tiếp
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenewMode("upsell")}
                          className={
                            "flex-1 py-2 rounded-xl text-[14px] font-extrabold border " +
                            (renewMode === "upsell" ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-700 border-slate-300")
                          }
                        >
                          🚀 Nâng cấp gói (Upsell)
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[14px]">
                        <label className="font-bold text-slate-700">
                          Chọn gói kỳ mới
                          <select
                            value={renewPkgId}
                            onChange={(e) => handleSelectRenewPkg(e.target.value)}
                            className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                          >
                            {Catalog.SERVICE_PACKAGES.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({formatUSD(p.defaultPrice)})
                              </option>
                            ))}
                            <option value="pkg_custom">✏️ Tự nhập tên gói tùy chỉnh...</option>
                          </select>
                        </label>

                        <label className="font-bold text-slate-700">
                          Tên gói hiển thị trên hợp đồng
                          <input
                            value={renewCustomName}
                            onChange={(e) => setRenewCustomName(e.target.value)}
                            className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                          />
                        </label>

                        <label className="font-bold text-slate-700">
                          Chu kỳ gói mới
                          <select
                            value={renewCycle}
                            onChange={(e) => {
                              const cyc = e.target.value;
                              setRenewCycle(cyc);
                              const sIso = fromDateInputValue(renewStart) || new Date().toISOString();
                              setRenewExpiry(toDateInputValue(Catalog.calculateExpiryDateISO(sIso, cyc)));
                            }}
                            className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                          >
                            {Catalog.BILLING_CYCLES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="font-bold text-slate-700">
                          Giá thu kỳ mới (USD - cộng dồn vào LTV)
                          <input
                            type="number"
                            min="0"
                            value={renewPrice}
                            onChange={(e) => setRenewPrice(e.target.value)}
                            className="mt-1 w-full px-3 py-2 rounded-xl border border-emerald-400 bg-white font-black text-emerald-800"
                          />
                        </label>

                        <label className="font-bold text-slate-700">
                          Ngày bắt đầu kỳ mới
                          <input
                            type="date"
                            value={renewStart}
                            onChange={(e) => {
                              setRenewStart(e.target.value);
                              const sIso = fromDateInputValue(e.target.value) || new Date().toISOString();
                              setRenewExpiry(toDateInputValue(Catalog.calculateExpiryDateISO(sIso, renewCycle)));
                            }}
                            className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                          />
                        </label>

                        <label className="font-bold text-slate-700">
                          Ngày hết hạn kỳ mới
                          <input
                            type="date"
                            value={renewExpiry}
                            onChange={(e) => setRenewExpiry(e.target.value)}
                            className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                          />
                        </label>
                      </div>

                      <input
                        value={renewNote}
                        onChange={(e) => setRenewNote(e.target.value)}
                        placeholder="Ghi chú tái ký / cam kết ưu đãi kỳ mới..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-[14.5px]"
                      />

                      <button
                        type="submit"
                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[15px] font-black shadow-sm"
                      >
                        ✅ Xác Nhận Lưu Kỳ Mới & Cộng Dồn LTV (+{formatUSD(renewPrice)})
                      </button>
                    </form>
                  )}

                  {/* Bảng Lịch Sử Các Kỳ Sử Dụng */}
                  <div className="space-y-2">
                    <div className="text-[13.5px] font-extrabold text-slate-500 uppercase">
                      Bảng lịch sử các kỳ gói của tiệm
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 flex flex-wrap justify-between gap-2 text-[14px]">
                      <div>
                        <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-extrabold text-[12px] mr-2">
                          KỲ HIỆN TẠI (#{(client.subscriptionHistory || []).length + 1})
                        </span>
                        <strong className="text-slate-900">{client.packageName}</strong> ({client.billingCycle})
                      </div>
                      <div className="font-bold text-slate-700">
                        {formatDateVN(client.startDate)} → {formatDateVN(client.expiresAt)} •{" "}
                        <strong className="text-emerald-700">{formatUSD(client.dealValue)}</strong>
                      </div>
                    </div>

                    {(client.subscriptionHistory || []).map((h) => (
                      <div
                        key={h.id}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-[13.5px]"
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <div>
                            <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-extrabold text-[12px] mr-2">
                              Kỳ #{h.cycleIndex}
                            </span>
                            <strong className="text-slate-800">{h.packageName}</strong> ({h.billingCycle})
                          </div>
                          <span className="font-bold text-slate-700">
                            {formatDateVN(h.startDate)} → {formatDateVN(h.endDate)} •{" "}
                            <strong className="text-slate-900">{formatUSD(h.dealValue)}</strong>
                          </span>
                        </div>
                        {h.note && <div className="text-slate-500">Ghi chú ({h.actor}): {h.note}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* DÒNG THỜI GIAN NHẬT KÝ CHUNG TOÀN ĐỘI & NÚT XÓA HỒ SƠ */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-[14px] font-black text-slate-600 uppercase">
                  🕒 Nhật Ký Phối Hợp Toàn Team ({(client.logs || []).length})
                </h4>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const summary =
                        "📌 [" +
                        client.salonName +
                        " - " +
                        client.stateCode +
                        "] " +
                        client.ownerName +
                        " | SMS: " +
                        (client.mobilePhone || client.phone) +
                        " | Gói: " +
                        client.packageName +
                        " | Hạn: " +
                        formatDateVN(client.expiresAt) +
                        "\nLink thẻ: " +
                        window.location.origin +
                        window.location.pathname +
                        "#client=" +
                        client.id;
                      await copyTextToClipboard(summary);
                      showToast("📋 Đã copy tóm tắt & Link thẻ để dán vào nhóm chat nội bộ!", "success");
                    }}
                    className="text-[13px] font-extrabold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                  >
                    📋 Copy tóm tắt & Link thẻ
                  </button>

                  {DataService.isCurrentUserAdmin && !DataService.isCurrentUserAdmin() ? (
                    <span className="text-[12.5px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-400" title="Chỉ tài khoản Admin mới có quyền xóa hồ sơ khách hàng">
                      🔒 Xóa (Chỉ Admin)
                    </span>
                  ) : !confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="text-[13px] font-bold px-2.5 py-1 rounded-lg text-rose-600 hover:bg-rose-50"
                    >
                      🗑️ Xóa hồ sơ
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await DataService.deleteClient(client.id);
                        if (ok !== false) {
                          onClose();
                          showToast("Đã xóa hồ sơ tiệm.", "info");
                        }
                      }}
                      className="text-[13px] font-extrabold px-2.5 py-1 rounded-lg bg-rose-600 text-white"
                    >
                      Xác nhận xóa vĩnh viễn
                    </button>
                  )}
                </div>
              </div>

              <div className="max-h-44 overflow-y-auto space-y-1.5 text-[13.5px]">
                {(client.logs || []).slice(0, 25).map((lg) => (
                  <div key={lg.id} className="p-2 rounded-lg bg-slate-50 border border-slate-100 flex justify-between gap-2">
                    <div>
                      <strong className="text-sky-800">[{lg.author}]</strong>{" "}
                      <span className="text-slate-700">{lg.text}</span>
                    </div>
                    <span className="text-[12.5px] text-slate-400 whitespace-nowrap">{formatDateTimeVN(lg.at)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </aside>
      </div>
    );
  }

  window.CRMUI.components.ClientSlideOverDrawer = ClientSlideOverDrawer;
})();
`, "client-drawer.jsx");
