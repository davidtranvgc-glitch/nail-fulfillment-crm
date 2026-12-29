// ==========================================================================
// Simple CRM — Main Post-Sales & Fulfillment Kanban Application (React 18 JSX)
// - Đã gỡ sạch toàn bộ data mẫu (Khởi chạy sạch 100% cho vận hành thực tế)
// - Hiển thị trực tiếp trạng thái Auto-Save 10 giây/lần trên Header
// - Cỡ chữ +30% rõ nét & Đồng bộ 2 chiều với CRM Sale Cold Call
// ==========================================================================

window.CRMUI.runJSXModule(String.raw`
(function () {
  const { useState, useEffect, useMemo } = window.React;
  const ReactDOM = window.ReactDOM;
  const { Icon, formatUSD } = window.CRMUI;
  const { IntakeDealModal, DataBridgeModal, ClientSlideOverDrawer } = window.CRMUI.components;
  const DataService = window.FulfillmentDataService;

  function useUSClocks() {
    const compute = () => {
      const now = new Date();
      const fmt = (tz) =>
        now.toLocaleTimeString("en-US", {
          timeZone: tz,
          hour: "2-digit",
          minute: "2-digit",
          hour12: true
        });
      return {
        et: fmt("America/New_York"),
        ct: fmt("America/Chicago"),
        pt: fmt("America/Los_Angeles")
      };
    };
    const [clocks, setClocks] = useState(compute);
    useEffect(() => {
      const t = setInterval(() => setClocks(compute()), 20000);
      return () => clearInterval(t);
    }, []);
    return clocks;
  }

  // -------------------- THẺ TIỆM NAIL TRÊN KANBAN (+30% TYPOGRAPHY) --------------------
  function KanbanSalonCard({
    client,
    sig,
    isJustArrived,
    onOpenDrawer,
    onDragStartCard,
    onDragEndCard,
    showToast
  }) {
    const pendingRoles = useMemo(() => {
      const set = new Set();
      (client.tasks || []).forEach((t) => {
        if (!t.done && t.role) set.add(t.role);
      });
      return Array.from(set);
    }, [client.tasks]);

    const handleQuickPaymentToggle = async (e) => {
      e.stopPropagation();
      const next = client.paymentStatus === "Đã thanh toán" ? "Chờ thanh toán" : "Đã thanh toán";
      await DataService.updateClient(
        client.id,
        { paymentStatus: next },
        { author: "Setup", text: "💳 Đổi nhanh trạng thái thanh toán: " + next }
      );
      showToast(client.salonName + ": " + next, "success");
    };

    const handleFastTrackJump = async (e) => {
      e.stopPropagation();
      await DataService.moveClientStage(client.id, "active", { fastTrackSkip: true });
      showToast("⚡ Đã kích hoạt nhanh " + client.salonName + " sang Cột 3 Đang Vận Hành!", "success");
    };

    const handleMoveStageBtn = async (e, targetStage, msg) => {
      e.stopPropagation();
      await DataService.moveClientStage(client.id, targetStage);
      showToast(msg, "info");
    };

    const handleCycleShipping = async (e) => {
      e.stopPropagation();
      const order = ["Đang chuẩn bị", "Đang giao", "Tiệm đã nhận máy"];
      const idx = order.indexOf(client.vault.shippingStatus || "Đang chuẩn bị");
      const nextStatus = order[(idx + 1) % order.length];
      await DataService.updateClient(
        client.id,
        (c) => ({
          ...c,
          vault: { ...c.vault, shippingStatus: nextStatus }
        }),
        { author: "Setup", text: "📦 Cập nhật trạng thái giao máy POS: " + nextStatus }
      );
      showToast("📦 " + client.salonName + ": " + nextStatus, "info");
    };

    return (
      <article
        draggable
        onDragStart={(e) => onDragStartCard(e, client)}
        onDragEnd={onDragEndCard}
        onClick={() => onOpenDrawer(client.id)}
        className={[
          "group bg-white rounded-2xl p-4 border border-slate-200/90 shadow-card hover:shadow-card-hover hover:-translate-y-0.5 transition-all cursor-pointer select-none space-y-3",
          sig.isStagnantOrange ? "card-stagnant-orange" : "",
          sig.isExpiringRed ? "card-expiring-red" : "",
          isJustArrived ? "card-just-arrived" : ""
        ].join(" ")}
      >
        {sig.isStagnantOrange && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-orange-100/90 border border-orange-300 text-[14.5px] font-extrabold text-orange-900">
            <span className="flex items-center gap-1.5">
              <Icon name="AlertTriangle" size={13} className="text-orange-600 shrink-0" />
              <span>Ngâm {sig.daysSinceUpdate} ngày chưa cập nhật!</span>
            </span>
            <span className="text-[13px] uppercase tracking-wider bg-orange-500 text-white px-2 py-0.5 rounded">
              Nghẽn
            </span>
          </div>
        )}

        {sig.isExpiringRed && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-rose-100 border border-rose-300 text-[14.5px] font-extrabold text-rose-800">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 dot-live-pulse shrink-0" />
              <span>
                {sig.daysUntilExpiry < 0
                  ? "Đã quá hạn " + Math.abs(sig.daysUntilExpiry) + " ngày!"
                  : "Sắp hết hạn: còn " + sig.daysUntilExpiry + " ngày!"}
              </span>
            </span>
            <span className="text-[13px] bg-rose-600 text-white px-2 py-0.5 rounded">Gia hạn gấp</span>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {client.trackType === "fast_track" ? (
              <span className="inline-flex items-center gap-1 text-[14.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                ⚡ Fast-Track
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[14.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                🛠️ Full-Track
              </span>
            )}

            {client.stateCode && (
              <span className="text-[13px] font-extrabold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                {client.stateCode} • {client.tableCount}b
              </span>
            )}
          </div>

          <div className="text-right">
            <span className="text-xs font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
              {formatUSD(client.dealValue)}
            </span>
          </div>
        </div>

        <div>
          <div className="flex items-start justify-between gap-2">
            <h4 className="text-[19.5px] font-black text-slate-900 group-hover:text-brand-cobalt leading-snug transition">
              {client.salonName}
            </h4>
            {client.vault.googleMapsUrl && (
              <a
                href={client.vault.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                title="Mở nhanh Google Maps tiệm"
                className="p-1.5 rounded-lg bg-slate-50 hover:bg-emerald-50 text-slate-400 hover:text-emerald-600 border border-slate-200/80 shrink-0 transition"
              >
                <Icon name="MapPin" size={14} />
              </a>
            )}
          </div>
          <div className="text-xs text-slate-500 font-semibold flex flex-wrap items-center gap-x-2 mt-0.5">
            <span className="text-slate-700 font-bold">{client.ownerName}</span>
            <span>•</span>
            <span>{client.phone}</span>
          </div>
          <div className="text-[14.5px] font-bold text-sky-800 bg-sky-50/70 border border-sky-100 rounded-lg px-2.5 py-1.5 mt-2 truncate">
            📦 {client.packageName} ({client.billingCycle})
          </div>
        </div>

        {client.stage === "onboarding" && (
          <div className="space-y-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleQuickPaymentToggle}
                title="Bấm để đổi nhanh trạng thái thanh toán"
                className={[
                  "text-[14.5px] font-extrabold px-2.5 py-1 rounded-lg border transition flex items-center gap-1.5",
                  sig.isPaid
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                    : "bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100"
                ].join(" ")}
              >
                <Icon name={sig.isPaid ? "CheckCircle2" : "AlertCircle"} size={12} />
                <span>{client.paymentStatus}</span>
              </button>

              {sig.docsComplete ? (
                <span className="text-[14.5px] font-extrabold px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 flex items-center gap-1.5">
                  <Icon name="FolderCheck" size={12} /> Đủ đầu vào
                </span>
              ) : (
                <span className="text-[14.5px] font-extrabold px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1.5">
                  <Icon name="FileWarning" size={12} /> Thiếu hồ sơ
                </span>
              )}
            </div>

            {sig.canFastTrackSkip && (
              <button
                type="button"
                onClick={handleFastTrackJump}
                className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-500 hover:brightness-105 text-white text-[15px] font-black shadow-sm flex items-center justify-center gap-1.5 transition"
              >
                <Icon name="Zap" size={14} />
                <span>⚡ Kích hoạt nhanh → Đang Vận Hành</span>
              </button>
            )}

            {client.trackType === "full_track" && sig.isPaid && sig.docsComplete && (
              <button
                type="button"
                onClick={(e) => handleMoveStageBtn(e, "setup", "➡️ Đã chuyển sang Cột 2: Đang Cài Đặt")}
                className="w-full py-2 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[14.5px] font-extrabold flex items-center justify-center gap-1.5 transition"
              >
                <span>Đủ hồ sơ → Chuyển sang Đang Cài Đặt</span>
                <Icon name="ArrowRight" size={13} />
              </button>
            )}
          </div>
        )}

        {client.stage === "setup" && (
          <div className="space-y-2 pt-0.5">
            <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2 text-[14.5px] flex items-center justify-between gap-2">
              <span className="text-slate-500 font-bold">Baseline gốc:</span>
              {client.metrics.baselineRating > 0 ? (
                <span className="font-extrabold text-slate-800">
                  ⭐ {client.metrics.baselineRating} ({client.metrics.baselineReviews} reviews)
                </span>
              ) : (
                <span className="font-extrabold text-amber-700">⚠️ Chưa lưu Baseline</span>
              )}
            </div>

            {(client.hasHardware || client.vault.trackingNumber) && (
              <div
                onClick={handleCycleShipping}
                title="Bấm để chuyển nhanh bước giao hàng POS"
                className="bg-amber-50/80 hover:bg-amber-100/80 border border-amber-200 rounded-xl px-3 py-2 text-[14.5px] flex items-center justify-between gap-2 transition"
              >
                <span className="font-extrabold text-amber-900 flex items-center gap-1.5">
                  <Icon name="Truck" size={13} className="text-amber-600 shrink-0" />
                  <span>POS: {client.vault.shippingStatus || "Đang chuẩn bị"}</span>
                </span>
                {client.vault.trackingNumber && (
                  <span className="font-mono text-[13px] text-amber-700 truncate max-w-[140px]">
                    #{client.vault.trackingNumber}
                  </span>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={(e) => handleMoveStageBtn(e, "active", "🚀 Đã hoàn tất Setup & đưa sang Cột 3: Đang Vận Hành!")}
              className="w-full py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[14.5px] font-extrabold flex items-center justify-center gap-1.5 transition"
            >
              <Icon name="CheckCircle2" size={13} />
              <span>Hoàn tất Setup → Sang Đang Vận Hành</span>
            </button>
          </div>
        )}

        {client.stage === "active" && (
          <div className="space-y-2 pt-0.5">
            {client.metrics.baselineRating > 0 && (
              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl px-3 py-2 text-[14.5px] flex items-center justify-between gap-2">
                <span className="font-bold text-slate-600">
                  ⭐ {client.metrics.baselineRating} → <strong className="text-emerald-800">{client.metrics.currentRating}</strong>
                </span>
                <span className="font-extrabold text-teal-700">
                  +{sig.reviewsGain} reviews ({client.metrics.currentReviews})
                </span>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {sig.hasWeeklyMarketingTask && (
                <span className="text-[13.5px] font-extrabold px-2.5 py-0.5 rounded-md bg-violet-50 text-violet-700 border border-violet-200">
                  📅 Việc tuần này
                </span>
              )}
              {sig.isReportDue && (
                <span className="text-[13.5px] font-extrabold px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                  📊 Đến lịch báo cáo
                </span>
              )}
              {!sig.isExpiringRed && sig.isExpiring30 && (
                <span className="text-[13.5px] font-extrabold px-2.5 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200">
                  ⏰ Còn {sig.daysUntilExpiry} ngày
                </span>
              )}
              {client.upsellPotential && (
                <span className="text-[13.5px] font-extrabold px-2.5 py-0.5 rounded-md bg-sky-50 text-brand-cobalt border border-sky-200">
                  🔥 Upsell
                </span>
              )}
            </div>
          </div>
        )}

        <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
          <div className="flex-1 flex items-center gap-2">
            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={[
                  "h-full rounded-full transition-all",
                  sig.progressPct === 100 ? "bg-emerald-500" : "bg-brand-azure"
                ].join(" ")}
                style={{ width: sig.progressPct + "%" }}
              />
            </div>
            <span className="text-[14.5px] font-extrabold text-slate-600 shrink-0">
              {sig.completedTasks}/{sig.totalTasks} việc
            </span>
          </div>

          <div className="flex items-center gap-1">
            {pendingRoles.map((r) => (
              <span
                key={r}
                className={[
                  "text-[12.5px] font-extrabold px-1.5 py-0.5 rounded",
                  r === "Setup"
                    ? "bg-sky-100 text-sky-800"
                    : r === "Marketing"
                    ? "bg-violet-100 text-violet-800"
                    : "bg-amber-100 text-amber-800"
                ].join(" ")}
              >
                {r}
              </span>
            ))}
          </div>
        </div>
      </article>
    );
  }

  // -------------------- MAIN APP COMPONENT --------------------
  function FulfillmentCRMApp() {
    const [clients, setClients] = useState([]);
    const [loading, setLoading] = useState(true);
    const [bridgeStatus, setBridgeStatus] = useState(() => DataService.getBridgeStatus());
    const [autoSaveState, setAutoSaveState] = useState(() => DataService.getAutoSaveState());
    const [justAutoSavedPulse, setJustAutoSavedPulse] = useState(false);

    const [roleFilter, setRoleFilter] = useState("ALL");
    const [trackFilter, setTrackFilter] = useState("ALL");
    const [searchQuery, setSearchQuery] = useState("");
    const [col3SmartFilter, setCol3SmartFilter] = useState("all");
    const [showPausedShelf, setShowPausedShelf] = useState(false);

    const [activeDrawerId, setActiveDrawerId] = useState(null);
    const [intakeOpen, setIntakeOpen] = useState(false);
    const [bridgeModalOpen, setBridgeModalOpen] = useState(false);
    const [bridgeModalTab, setBridgeModalTab] = useState("bridge");

    const [draggingId, setDraggingId] = useState(null);
    const [dragOverCol, setDragOverCol] = useState(null);
    const [justArrivedId, setJustArrivedId] = useState(null);
    const [toasts, setToasts] = useState([]);

    const clocks = useUSClocks();

    const showToast = (message, variant = "info") => {
      const id = "tst_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5);
      setToasts((prev) => [...prev, { id, message, variant }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    };

    const flashArrivedCard = (clientId) => {
      setJustArrivedId(clientId);
      setTimeout(() => {
        setJustArrivedId((cur) => (cur === clientId ? null : cur));
      }, 4000);
    };

    useEffect(() => {
      let mounted = true;
      const unsub = DataService.subscribe((nextClients, meta) => {
        if (!mounted) return;
        setClients(nextClients);
        setBridgeStatus(DataService.getBridgeStatus());
        setAutoSaveState(DataService.getAutoSaveState());

        if (meta && meta.type === "autosave_completed") {
          setJustAutoSavedPulse(true);
          setTimeout(() => {
            if (mounted) setJustAutoSavedPulse(false);
          }, 1600);
        }

        if (meta && (meta.type === "deal_created" || meta.type === "deal_merged") && meta.clientId) {
          flashArrivedCard(meta.clientId);
          if (meta.source === "http_webhook" || meta.source === "broadcast_bridge") {
            showToast("⚡ Tự động nhận 1 khách Closed Won mới từ CRM Sale Cold Call!", "success");
          }
        } else if (meta && meta.type === "coldcall_bulk_synced" && meta.created > 0) {
          showToast("🔄 Đã tự động đồng bộ " + meta.created + " khách Đã Chốt từ CRM Sale Cold Call!", "success");
        } else if (meta && meta.type === "remote_online_synced" && meta.total > 0) {
          showToast("🌐 Đã tải & đồng bộ trực tuyến " + meta.total + " hồ sơ tiệm từ Server!", "success");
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
          const targetId = decodeURIComponent(hash.replace("#client=", "").trim());
          const byIdOrExt = initial.find((c) => c.id === targetId || c.external_lead_id === targetId || c.normalizedPhone === targetId);
          if (byIdOrExt) {
            setActiveDrawerId(byIdOrExt.id);
          }
        }
      });

      const onHashChange = () => {
        const h = window.location.hash || "";
        if (h.startsWith("#client=")) {
          const target = decodeURIComponent(h.replace("#client=", "").trim());
          const all = DataService.getClients();
          const hit = all.find((c) => c.id === target || c.external_lead_id === target || c.normalizedPhone === target);
          if (hit) setActiveDrawerId(hit.id);
        }
      };
      window.addEventListener("hashchange", onHashChange);

      return () => {
        mounted = false;
        unsub();
        window.removeEventListener("hashchange", onHashChange);
      };
    }, []);

    const enrichedClients = useMemo(() => {
      const nowMs = Date.now();
      return clients.map((c) => ({
        client: c,
        sig: DataService.computeClientSignals(c, nowMs)
      }));
    }, [clients]);

    const kpiStats = useMemo(() => {
      let activeCount = 0;
      let activeFast = 0;
      let activeFull = 0;
      let onboardingAndSetup = 0;
      let stagnantOrangeCount = 0;
      let expiring30Count = 0;
      let expiring14RedCount = 0;
      let totalPipelineRevenue = 0;

      let roleSetupCount = 0;
      let roleMktCount = 0;
      let roleAmCount = 0;

      let c3All = 0;
      let c3Weekly = 0;
      let c3Report = 0;
      let c3Expiring = 0;
      let c3Upsell = 0;

      for (const { client, sig } of enrichedClients) {
        if (client.stage !== "paused") {
          totalPipelineRevenue += Number(client.dealValue) || 0;
          if (sig.needsSetup) roleSetupCount++;
          if (sig.needsMarketing) roleMktCount++;
          if (sig.needsAM) roleAmCount++;
        }

        if (client.stage === "onboarding" || client.stage === "setup") {
          onboardingAndSetup++;
          if (sig.isStagnantOrange) stagnantOrangeCount++;
        }

        if (client.stage === "active") {
          activeCount++;
          if (client.trackType === "fast_track") activeFast++;
          else activeFull++;

          c3All++;
          if (sig.hasWeeklyMarketingTask) c3Weekly++;
          if (sig.isReportDue) c3Report++;
          if (sig.isExpiring30) {
            expiring30Count++;
            c3Expiring++;
          }
          if (sig.isExpiringRed) expiring14RedCount++;
          if (sig.isUpsellCandidate) c3Upsell++;
        }
      }

      return {
        activeCount,
        activeFast,
        activeFull,
        onboardingAndSetup,
        stagnantOrangeCount,
        expiring30Count,
        expiring14RedCount,
        totalPipelineRevenue,
        roleSetupCount,
        roleMktCount,
        roleAmCount,
        c3Counts: {
          all: c3All,
          weekly: c3Weekly,
          report_due: c3Report,
          expiring: c3Expiring,
          upsell: c3Upsell
        }
      };
    }, [enrichedClients]);

    const globallyFiltered = useMemo(() => {
      const q = searchQuery.trim().toLowerCase();
      return enrichedClients.filter(({ client, sig }) => {
        if (trackFilter !== "ALL" && client.trackType !== trackFilter) return false;

        if (client.stage !== "paused") {
          if (roleFilter === "Setup" && !sig.needsSetup) return false;
          if (roleFilter === "Marketing" && !sig.needsMarketing) return false;
          if (roleFilter === "AM" && !sig.needsAM) return false;
        }

        if (q) {
          const hay = [
            client.salonName,
            client.ownerName,
            client.phone,
            client.normalizedPhone,
            client.email,
            client.address,
            client.stateCode,
            client.packageName,
            client.external_lead_id,
            client.vault.trackingNumber
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }, [enrichedClients, roleFilter, trackFilter, searchQuery]);

    const col1List = useMemo(
      () => globallyFiltered.filter(({ client }) => client.stage === "onboarding"),
      [globallyFiltered]
    );

    const col2List = useMemo(
      () => globallyFiltered.filter(({ client }) => client.stage === "setup"),
      [globallyFiltered]
    );

    const col3List = useMemo(() => {
      return globallyFiltered.filter(({ client, sig }) => {
        if (client.stage !== "active") return false;
        if (col3SmartFilter === "weekly") return sig.hasWeeklyMarketingTask;
        if (col3SmartFilter === "report_due") return sig.isReportDue;
        if (col3SmartFilter === "expiring") return sig.isExpiring30;
        if (col3SmartFilter === "upsell") return sig.isUpsellCandidate;
        return true;
      });
    }, [globallyFiltered, col3SmartFilter]);

    const pausedList = useMemo(
      () => enrichedClients.filter(({ client }) => client.stage === "paused"),
      [enrichedClients]
    );

    const activeDrawerClient = useMemo(
      () => clients.find((c) => c.id === activeDrawerId) || null,
      [clients, activeDrawerId]
    );

    const handleDragStartCard = (e, client) => {
      setDraggingId(client.id);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", client.id);
    };

    const handleDragEndCard = () => {
      setDraggingId(null);
      setDragOverCol(null);
    };

    const handleDropOnColumn = async (e, targetStage) => {
      e.preventDefault();
      const droppedId = e.dataTransfer.getData("text/plain") || draggingId;
      setDraggingId(null);
      setDragOverCol(null);
      if (!droppedId) return;

      const targetClient = clients.find((c) => c.id === droppedId);
      if (!targetClient || targetClient.stage === targetStage) return;

      const colTitleMap = {
        onboarding: "Cột 1: Chờ Kích Hoạt",
        setup: "Cột 2: Đang Cài Đặt",
        active: "Cột 3: Đang Vận Hành",
        paused: "Ngăn Tạm Dừng / Ngừng Dịch Vụ"
      };

      const isFastJump =
        targetClient.stage === "onboarding" &&
        targetStage === "active" &&
        targetClient.trackType === "fast_track";

      await DataService.moveClientStage(droppedId, targetStage, { fastTrackSkip: isFastJump });
      showToast(
        "Đã kéo " + targetClient.salonName + " sang " + (colTitleMap[targetStage] || targetStage),
        "success"
      );
    };

    const handleSyncFromColdCallManual = async () => {
      showToast("🔄 Đang kết nối Server Online & đồng bộ dữ liệu 2 chiều...", "info");
      await DataService.discoverAndSyncOnlineServer(true);
      const res = await DataService.syncClosedWonFromColdCall({ silent: false });
      const st = DataService.getBridgeStatus();

      if (!res.onlineConnected && !st.firebaseConnected) {
        showToast(
          "⚠️ Chưa dò thấy Server Online — Hãy bật Tao-Link-Online-Chia-Se.bat trên máy chủ hoặc gắn Firebase URL!",
          "warning"
        );
        return;
      }

      if (res.created > 0 || res.merged > 0) {
        showToast(
          "✨ Đồng bộ Online hoàn tất: +" +
            res.created +
            " đơn mới từ Sale, tổng " +
            res.totalClients +
            " tiệm trên bảng!",
          "success"
        );
      } else {
        showToast(
          "✅ Đã đồng bộ Online mới nhất (" +
            res.totalClients +
            " hồ sơ tiệm trên bảng khớp 100% giữa các máy)!",
          "success"
        );
      }
    };

    const handleManualSaveClick = async () => {
      await DataService.runAutoSaveNow("manual_click");
      showToast("💾 Đã lưu toàn bộ dữ liệu ngay tức thì! (Auto-save vẫn chạy đều 10s/lần)", "success");
    };

    const handleOpenDrawer = (id) => {
      setActiveDrawerId(id);
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, "", "#client=" + id);
      }
    };

    const handleCloseDrawer = () => {
      setActiveDrawerId(null);
      if (window.location.hash.startsWith("#client=") && window.history && window.history.replaceState) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      }
    };

    if (loading) {
      return null;
    }

    const lastSavedTimeText = autoSaveState.lastAutoSavedAt
      ? new Date(autoSaveState.lastAutoSavedAt).toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit"
        })
      : "--:--:--";

    return (
      <div className="min-h-screen flex flex-col">
        {/* ================= TOAST NOTIFICATIONS ================= */}
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-lg pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={[
                "pointer-events-auto modal-pop-in px-4 py-3 rounded-2xl shadow-lg border text-xs font-extrabold flex items-center gap-2.5",
                t.variant === "success"
                  ? "bg-emerald-600 text-white border-emerald-500"
                  : t.variant === "warning"
                  ? "bg-amber-500 text-white border-amber-400"
                  : t.variant === "error"
                  ? "bg-rose-600 text-white border-rose-500"
                  : "bg-slate-900 text-white border-slate-700"
              ].join(" ")}
            >
              <span>{t.message}</span>
            </div>
          ))}
        </div>

        {/* ================= TOP HEADER BAR ================= */}
        <header className="sticky top-0 z-30 bg-white/94 backdrop-blur-md border-b border-sky-100 shadow-2xs">
          <div className="max-w-[1880px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            {/* Brand + Auto-Save 10s Status */}
            <div className="flex items-center gap-3.5">
              <div className="brand-logo-box" style={{ width: "50px", height: "50px" }}>
                <img
                  src="assets/logo.webp"
                  alt="Simple CRM"
                  className="brand-logo-img"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                    e.currentTarget.parentElement.innerHTML = "<span style='font-size:26px'>💅</span>";
                  }}
                />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-900">
                    Simple CRM <span className="text-brand-cobalt">Fulfillment</span>
                  </h1>

                  {/* Huy hiệu Auto-Save 10 giây/lần trực tiếp */}
                  <button
                    type="button"
                    onClick={handleManualSaveClick}
                    title="Hệ thống tự động lưu định kỳ mỗi 10 giây/lần. Bấm để lưu ngay tức thì!"
                    className={[
                      "inline-flex items-center gap-1.5 text-[14.5px] font-extrabold px-3 py-0.5 rounded-full border transition",
                      justAutoSavedPulse
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                        : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200"
                    ].join(" ")}
                  >
                    <Icon name={autoSaveState.isAutoSaving ? "Loader" : "CheckCircle2"} size={12} />
                    <span>
                      {autoSaveState.isAutoSaving
                        ? "Đang tự lưu..."
                        : "Auto-save 10s • " + lastSavedTimeText}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setBridgeModalTab("bridge");
                      setBridgeModalOpen(true);
                    }}
                    title="Bấm để xem trạng thái kết nối Server Online & lấy Link chia sẻ cho Team"
                    className={[
                      "inline-flex items-center gap-1.5 text-[14.5px] font-extrabold px-3 py-0.5 rounded-full border transition",
                      bridgeStatus.onlineSyncState === "online" || bridgeStatus.firebaseConnected
                        ? "bg-teal-50 hover:bg-teal-100 text-teal-800 border-teal-200"
                        : bridgeStatus.onlineSyncState === "connecting"
                        ? "bg-amber-50 text-amber-800 border-amber-200"
                        : "bg-orange-50 hover:bg-orange-100 text-orange-800 border-orange-300"
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "w-2.5 h-2.5 rounded-full dot-live-pulse",
                        bridgeStatus.onlineSyncState === "online" || bridgeStatus.firebaseConnected
                          ? "bg-teal-500"
                          : bridgeStatus.onlineSyncState === "connecting"
                          ? "bg-amber-500"
                          : "bg-orange-500"
                      ].join(" ")}
                    />
                    <span>
                      {bridgeStatus.onlineSyncLabel || "Đồng bộ Online"}
                    </span>
                  </button>
                </div>
                <p className="text-xs text-slate-500 font-semibold hidden sm:block">
                  Quản lý Triển khai Hồ sơ, Marketing &amp; Chăm sóc Chủ Tiệm Nail sau chốt đơn
                </p>
              </div>
            </div>

            {/* Đồng hồ Giờ Mỹ trực tiếp */}
            <div className="hidden 2xl:flex items-center gap-2.5 bg-sky-50/70 border border-sky-200/80 px-3.5 py-2 rounded-2xl text-xs">
              <span className="font-extrabold text-brand-cobalt bg-white px-2.5 py-0.5 rounded-lg border border-sky-200 text-[13.5px]">
                🇺🇸 GIỜ MỸ
              </span>
              <div className="flex items-center gap-3 font-semibold text-slate-600">
                <span>
                  NY/FL: <strong className="text-slate-900">{clocks.et}</strong>
                </span>
                <span className="text-slate-300">|</span>
                <span>
                  TX: <strong className="text-slate-900">{clocks.ct}</strong>
                </span>
                <span className="text-slate-300">|</span>
                <span>
                  Cali: <strong className="text-slate-900">{clocks.pt}</strong>
                </span>
              </div>
            </div>

            {/* Cụm nút hành động chính (Gọn sạch, không có nút tạo data mẫu) */}
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={bridgeStatus.coldCallAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Mở ứng dụng Simple CRM Sale Cold Call (Tự giữ chung phòng đồng bộ)"
                className="px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-brand-cobalt border border-sky-200 text-xs font-extrabold flex items-center gap-1.5 transition"
              >
                <Icon name="PhoneOutgoing" size={14} />
                <span>CRM Sale Cold Call</span>
              </a>

              <button
                type="button"
                onClick={handleSyncFromColdCallManual}
                title="Kết nối Server Online, tải dữ liệu về máy mới & kéo toàn bộ khách Chốt Thành Công từ CRM Sale"
                className="px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-300 text-xs font-extrabold flex items-center gap-1.5 transition shadow-2xs"
              >
                <Icon name="RefreshCw" size={14} className="text-teal-600" />
                <span>Đồng bộ Online ngay</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setBridgeModalTab("bridge");
                  setBridgeModalOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-sky-50 text-slate-700 border border-slate-200 text-xs font-extrabold flex items-center gap-1.5 transition"
              >
                <Icon name="Globe" size={14} className="text-sky-600" />
                <span>Link Online &amp; IO</span>
              </button>

              <button
                type="button"
                onClick={() => setIntakeOpen(true)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-brand-cobalt to-brand-azure hover:opacity-95 text-white text-xs sm:text-sm font-black shadow-md flex items-center gap-1.5 transition"
              >
                <Icon name="Plus" size={16} />
                <span>Tiếp Nhận Deal Mới</span>
              </button>
            </div>
          </div>
        </header>

        {/* ================= MAIN WORKSPACE ================= */}
        <main className="flex-1 max-w-[1880px] w-full mx-auto px-4 sm:px-6 py-4 space-y-4">
          {/* 1. MINI KPI HEADER */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white border border-emerald-200/80 rounded-2xl p-4 shadow-soft flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-500">Tổng tiệm đang Active</div>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-2xl font-black text-emerald-700">{kpiStats.activeCount}</span>
                  <span className="text-xs font-bold text-slate-400">tiệm đang chạy</span>
                </div>
                <div className="text-[14.5px] font-bold text-slate-500 mt-1">
                  ⚡ {kpiStats.activeFast} Fast-Track • 🛠️ {kpiStats.activeFull} Full-Track
                </div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Icon name="Sparkles" size={20} />
              </div>
            </div>

            <div className="bg-white border border-sky-200/90 rounded-2xl p-4 shadow-soft flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-500">Chờ Hồ sơ / Đang Cài đặt</div>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-2xl font-black text-sky-700">{kpiStats.onboardingAndSetup}</span>
                  <span className="text-xs font-bold text-slate-400">tiệm ở Cột 1 &amp; 2</span>
                </div>
                <div className="mt-1">
                  {kpiStats.stagnantOrangeCount > 0 ? (
                    <span className="inline-flex items-center gap-1 text-[14.5px] font-extrabold text-orange-700 bg-orange-100 px-2.5 py-0.5 rounded-full">
                      🟠 {kpiStats.stagnantOrangeCount} tiệm ngâm &gt; 3 ngày
                    </span>
                  ) : (
                    <span className="text-[14.5px] font-bold text-emerald-600">✓ Không có hồ sơ bị ngâm</span>
                  )}
                </div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                <Icon name="Wrench" size={20} />
              </div>
            </div>

            <div
              onClick={() => setCol3SmartFilter(col3SmartFilter === "expiring" ? "all" : "expiring")}
              title="Bấm để lọc ngay các tiệm sắp hết hạn ở Cột 3"
              className="bg-white border border-rose-200/90 hover:border-rose-400 rounded-2xl p-4 shadow-soft flex items-center justify-between cursor-pointer transition"
            >
              <div>
                <div className="text-xs font-bold text-slate-500">Cần chăm sóc gia hạn (≤30d)</div>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-2xl font-black text-rose-600">{kpiStats.expiring30Count}</span>
                  <span className="text-xs font-bold text-slate-400">tiệm sắp đáo hạn</span>
                </div>
                <div className="mt-1">
                  {kpiStats.expiring14RedCount > 0 ? (
                    <span className="inline-flex items-center gap-1 text-[14.5px] font-extrabold text-rose-700 bg-rose-100 px-2.5 py-0.5 rounded-full">
                      🔴 {kpiStats.expiring14RedCount} tiệm báo đỏ &lt; 14 ngày
                    </span>
                  ) : (
                    <span className="text-[14.5px] font-bold text-slate-500">Bấm để lọc danh sách gia hạn</span>
                  )}
                </div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Icon name="BellRing" size={20} />
              </div>
            </div>

            <div className="bg-white border border-indigo-200/80 rounded-2xl p-4 shadow-soft flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-500">Tổng giá trị gói đang vận hành</div>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-2xl font-black text-brand-cobalt">
                    {formatUSD(kpiStats.totalPipelineRevenue)}
                  </span>
                </div>
                <div className="text-[14.5px] font-bold text-slate-500 mt-1">
                  Trung bình:{" "}
                  {kpiStats.activeCount + kpiStats.onboardingAndSetup > 0
                    ? formatUSD(
                        Math.round(
                          kpiStats.totalPipelineRevenue /
                            (kpiStats.activeCount + kpiStats.onboardingAndSetup)
                        )
                      )
                    : "$0"}{" "}
                  / tiệm
                </div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-brand-cobalt flex items-center justify-center shrink-0">
                <Icon name="DollarSign" size={20} />
              </div>
            </div>
          </section>

          {/* 2. THANH BỘ LỌC CÁ NHÂN 1 CHẠM CHO TEAM DƯỚI 5 NGƯỜI + TÌM KIẾM */}
          <section className="bg-white/90 border border-sky-100 rounded-2xl p-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-slate-500 px-2 flex items-center gap-1.5">
                <Icon name="Users" size={14} className="text-brand-cobalt" />
                <span>Góc việc của tôi:</span>
              </span>

              {[
                { id: "ALL", label: "Tất cả", count: clients.filter((c) => c.stage !== "paused").length, color: "bg-slate-900 text-white" },
                { id: "Setup", label: "🗂️ Setup Hồ sơ", count: kpiStats.roleSetupCount, color: "bg-sky-600 text-white" },
                { id: "Marketing", label: "📣 Marketing", count: kpiStats.roleMktCount, color: "bg-violet-600 text-white" },
                { id: "AM", label: "🤝 Account Manager", count: kpiStats.roleAmCount, color: "bg-amber-600 text-white" }
              ].map((r) => {
                const active = roleFilter === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRoleFilter(r.id)}
                    className={[
                      "text-xs font-extrabold px-3.5 py-2 rounded-xl transition flex items-center gap-2",
                      active
                        ? r.color + " shadow-xs"
                        : "bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80"
                    ].join(" ")}
                  >
                    <span>{r.label}</span>
                    <span
                      className={[
                        "text-[13.5px] px-2 py-0.5 rounded-full font-black",
                        active ? "bg-white/25 text-white" : "bg-white text-slate-600 border border-slate-200"
                      ].join(" ")}
                    >
                      {r.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 flex-1 sm:flex-initial justify-end">
              <div className="relative min-w-[240px] sm:w-72">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <Icon name="Search" size={14} />
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm tiệm, chủ, SĐT, bang, vận đơn..."
                  className="w-full pl-9 pr-8 py-2 text-xs font-semibold rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-sky-400 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                  >
                    ✕
                  </button>
                )}
              </div>

              <select
                value={trackFilter}
                onChange={(e) => setTrackFilter(e.target.value)}
                className="text-xs font-extrabold px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-700"
              >
                <option value="ALL">Mọi luồng gói</option>
                <option value="fast_track">⚡ Chỉ Fast-Track</option>
                <option value="full_track">🛠️ Chỉ Full-Track</option>
              </select>

              <button
                type="button"
                onClick={() => setShowPausedShelf(!showPausedShelf)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol("paused");
                }}
                onDragLeave={() => setDragOverCol(null)}
                onDrop={(e) => handleDropOnColumn(e, "paused")}
                title="Bấm để mở ngăn lưu trữ khách cũ hoặc kéo thẻ thả vào đây để Tạm dừng"
                className={[
                  "text-xs font-extrabold px-3.5 py-2 rounded-xl border transition flex items-center gap-1.5",
                  dragOverCol === "paused"
                    ? "bg-amber-100 border-amber-400 text-amber-900 scale-105"
                    : showPausedShelf
                    ? "bg-slate-800 text-white border-slate-800"
                    : "bg-slate-100 hover:bg-slate-200/80 text-slate-600 border-slate-200"
                ].join(" ")}
              >
                <Icon name="Archive" size={14} />
                <span>Tạm dừng / Ngừng DV ({pausedList.length})</span>
              </button>
            </div>
          </section>

          {/* NGĂN PHỤ THU GỌN: TẠM DỪNG / NGỪNG DỊCH VỤ */}
          {showPausedShelf && (
            <section
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverCol("paused");
              }}
              onDragLeave={() => setDragOverCol(null)}
              onDrop={(e) => handleDropOnColumn(e, "paused")}
              className="modal-pop-in bg-slate-100/90 border border-slate-300 rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <Icon name="Archive" size={16} className="text-slate-600" />
                  <h3 className="text-sm font-black text-slate-800">
                    Ngăn Lưu Trữ: Tạm Dừng / Ngừng Dịch Vụ ({pausedList.length})
                  </h3>
                  <span className="text-xs text-slate-500 font-medium">
                    — Kéo thẻ tiệm Nail thả vào đây khi khách tạm nghỉ hoặc hết hợp đồng chưa gia hạn
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPausedShelf(false)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  Thu gọn ✕
                </button>
              </div>

              {pausedList.length === 0 ? (
                <div className="text-xs text-slate-500 font-semibold py-5 text-center border border-dashed border-slate-300 rounded-xl bg-white/60">
                  Hiện chưa có khách nào trong ngăn Tạm dừng / Ngừng dịch vụ.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {pausedList.map(({ client }) => (
                    <div
                      key={client.id}
                      onClick={() => handleOpenDrawer(client.id)}
                      className="bg-white rounded-xl p-3.5 border border-slate-200 flex items-center justify-between gap-2 cursor-pointer hover:border-sky-300"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-black text-slate-800 truncate">{client.salonName}</div>
                        <div className="text-[14.5px] text-slate-500 truncate">
                          {client.ownerName} • {client.phone}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          DataService.moveClientStage(client.id, "active", { reason: "Kích hoạt quay lại" });
                          showToast("🔄 Đã khôi phục " + client.salonName + " sang Cột 3 Đang Vận Hành!", "success");
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[14.5px] font-extrabold shrink-0"
                      >
                        Kích hoạt lại
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 3. BẢNG KANBAN VẬN HÀNH 3 CỘT SIÊU TINH GỌN */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start pb-8">
            {/* ==================== CỘT 1: CHỜ KÍCH HOẠT ==================== */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverCol("onboarding");
              }}
              onDragLeave={() => setDragOverCol(null)}
              onDrop={(e) => handleDropOnColumn(e, "onboarding")}
              className={[
                "lg:col-span-4 rounded-3xl bg-sky-50/75 border border-sky-200/90 p-4 flex flex-col min-h-[560px] transition",
                dragOverCol === "onboarding" ? "kanban-col-drop-active" : ""
              ].join(" ")}
            >
              <div className="px-1 pb-3 mb-2.5 border-b border-sky-200/70 flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-sky-600 text-white text-xs font-black flex items-center justify-center shadow-2xs">
                      1
                    </span>
                    <h2 className="text-sm font-black uppercase tracking-wide text-sky-950">
                      Chờ Kích Hoạt
                    </h2>
                    <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-sky-200/80 text-sky-900">
                      {col1List.length}
                    </span>
                  </div>
                  <p className="text-[15px] text-sky-800/80 font-semibold mt-1">
                    Onboarding: Kiểm tra thanh toán &amp; thu hồ sơ đầu vào
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIntakeOpen(true)}
                  title="Tiếp nhận nhanh khách mới vào Cột 1"
                  className="w-8 h-8 rounded-xl bg-white hover:bg-sky-100 text-sky-700 border border-sky-200 flex items-center justify-center shrink-0 transition"
                >
                  <Icon name="Plus" size={15} />
                </button>
              </div>

              <div className="space-y-3.5 flex-1">
                {col1List.length === 0 ? (
                  <div className="py-12 px-5 text-center border-2 border-dashed border-sky-200 rounded-2xl bg-white/60 space-y-3">
                    <div className="text-xs text-slate-500 font-semibold leading-relaxed">
                      Chưa có đơn mới chờ kích hoạt. Khách chốt thành công bên <strong>CRM Sale</strong> sẽ tự động đổ về đây, hoặc bạn có thể thêm trực tiếp:
                    </div>
                    <button
                      type="button"
                      onClick={() => setIntakeOpen(true)}
                      className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-2xs transition"
                    >
                      <Icon name="Plus" size={14} /> Tiếp Nhận Deal Mới
                    </button>
                  </div>
                ) : (
                  col1List.map(({ client, sig }) => (
                    <KanbanSalonCard
                      key={client.id}
                      client={client}
                      sig={sig}
                      isJustArrived={justArrivedId === client.id}
                      onOpenDrawer={handleOpenDrawer}
                      onDragStartCard={handleDragStartCard}
                      onDragEndCard={handleDragEndCard}
                      showToast={showToast}
                    />
                  ))
                )}
              </div>
            </div>

            {/* ==================== CỘT 2: ĐANG CÀI ĐẶT ==================== */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverCol("setup");
              }}
              onDragLeave={() => setDragOverCol(null)}
              onDrop={(e) => handleDropOnColumn(e, "setup")}
              className={[
                "lg:col-span-4 rounded-3xl bg-indigo-50/70 border border-indigo-200/90 p-4 flex flex-col min-h-[560px] transition",
                dragOverCol === "setup" ? "kanban-col-drop-active" : ""
              ].join(" ")}
            >
              <div className="px-1 pb-3 mb-2.5 border-b border-indigo-200/70 flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white text-xs font-black flex items-center justify-center shadow-2xs">
                      2
                    </span>
                    <h2 className="text-sm font-black uppercase tracking-wide text-indigo-950">
                      Đang Cài Đặt
                    </h2>
                    <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-indigo-200/80 text-indigo-900">
                      {col2List.length}
                    </span>
                  </div>
                  <p className="text-[15px] text-indigo-800/80 font-semibold mt-1">
                    Full-Track: Lưu Baseline gốc, làm Web/SEO &amp; gửi máy POS
                  </p>
                </div>
                <span className="text-[13.5px] font-extrabold px-2.5 py-0.5 rounded-lg bg-white/80 text-indigo-700 border border-indigo-200 shrink-0">
                  Technical &amp; POS
                </span>
              </div>

              <div className="space-y-3.5 flex-1">
                {col2List.length === 0 ? (
                  <div className="py-12 px-5 text-center border-2 border-dashed border-indigo-200 rounded-2xl bg-white/60 text-xs text-slate-500 font-semibold leading-relaxed">
                    Chưa có tiệm Full-Track nào đang ở bước cài đặt kỹ thuật &amp; gửi máy POS.
                  </div>
                ) : (
                  col2List.map(({ client, sig }) => (
                    <KanbanSalonCard
                      key={client.id}
                      client={client}
                      sig={sig}
                      isJustArrived={justArrivedId === client.id}
                      onOpenDrawer={handleOpenDrawer}
                      onDragStartCard={handleDragStartCard}
                      onDragEndCard={handleDragEndCard}
                      showToast={showToast}
                    />
                  ))
                )}
              </div>
            </div>

            {/* ==================== CỘT 3: ĐANG VẬN HÀNH ==================== */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverCol("active");
              }}
              onDragLeave={() => setDragOverCol(null)}
              onDrop={(e) => handleDropOnColumn(e, "active")}
              className={[
                "lg:col-span-4 rounded-3xl bg-emerald-50/75 border border-emerald-200/90 p-4 flex flex-col min-h-[560px] transition",
                dragOverCol === "active" ? "kanban-col-drop-active" : ""
              ].join(" ")}
            >
              <div className="px-1 pb-3 mb-2.5 border-b border-emerald-200/70 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white text-xs font-black flex items-center justify-center shadow-2xs">
                        3
                      </span>
                      <h2 className="text-sm font-black uppercase tracking-wide text-emerald-950">
                        Đang Vận Hành
                      </h2>
                      <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-emerald-200/80 text-emerald-900">
                        {col3List.length}
                      </span>
                    </div>
                    <p className="text-[15px] text-emerald-800/85 font-semibold mt-1">
                      Active Clients: Marketing định kỳ, Báo cáo kết quả &amp; Gia hạn
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: "all", label: "Tất cả đang chạy", count: kpiStats.c3Counts.all },
                    { id: "weekly", label: "📅 Việc định kỳ tuần này", count: kpiStats.c3Counts.weekly },
                    { id: "report_due", label: "📊 Đến lịch gửi báo cáo", count: kpiStats.c3Counts.report_due },
                    { id: "expiring", label: "⏰ Sắp hết hạn (<30d)", count: kpiStats.c3Counts.expiring },
                    { id: "upsell", label: "🔥 Tiềm năng Upsell", count: kpiStats.c3Counts.upsell }
                  ].map((pill) => {
                    const active = col3SmartFilter === pill.id;
                    const isAlertPill = pill.id === "expiring" && kpiStats.expiring14RedCount > 0;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setCol3SmartFilter(pill.id)}
                        className={[
                          "text-[14.5px] font-extrabold px-3 py-1 rounded-full border transition flex items-center gap-1.5",
                          active
                            ? "bg-emerald-700 text-white border-emerald-700 shadow-2xs"
                            : isAlertPill
                            ? "bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-300"
                            : "bg-white/90 hover:bg-white text-emerald-900 border-emerald-200"
                        ].join(" ")}
                      >
                        <span>{pill.label}</span>
                        <span
                          className={[
                            "text-[13px] px-1.5 rounded-full font-black",
                            active ? "bg-white/25 text-white" : "bg-emerald-100/80 text-emerald-800"
                          ].join(" ")}
                        >
                          {pill.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3.5 flex-1">
                {col3List.length === 0 ? (
                  <div className="py-12 px-5 text-center border-2 border-dashed border-emerald-200 rounded-2xl bg-white/60 text-xs text-slate-500 font-semibold space-y-2.5 leading-relaxed">
                    <div>
                      {col3SmartFilter === "all"
                        ? "Chưa có tiệm nào đang vận hành ở Cột 3."
                        : "Không có tiệm nào khớp nhãn lọc này trên Cột 3."}
                    </div>
                    {col3SmartFilter !== "all" && (
                      <button
                        type="button"
                        onClick={() => setCol3SmartFilter("all")}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white font-extrabold text-xs"
                      >
                        Xem tất cả tiệm đang chạy
                      </button>
                    )}
                  </div>
                ) : (
                  col3List.map(({ client, sig }) => (
                    <KanbanSalonCard
                      key={client.id}
                      client={client}
                      sig={sig}
                      isJustArrived={justArrivedId === client.id}
                      onOpenDrawer={handleOpenDrawer}
                      onDragStartCard={handleDragStartCard}
                      onDragEndCard={handleDragEndCard}
                      showToast={showToast}
                    />
                  ))
                )}
              </div>
            </div>
          </section>
        </main>

        {/* ================= MODALS & SLIDE-OVER CLIENT DRAWER ================= */}
        <IntakeDealModal
          isOpen={intakeOpen}
          onClose={() => setIntakeOpen(false)}
          onCreated={(client) => flashArrivedCard(client.id)}
          showToast={showToast}
        />

        <DataBridgeModal
          isOpen={bridgeModalOpen}
          onClose={() => setBridgeModalOpen(false)}
          initialTab={bridgeModalTab}
          onSyncColdCallNow={handleSyncFromColdCallManual}
          showToast={showToast}
        />

        <ClientSlideOverDrawer
          client={activeDrawerClient}
          onClose={handleCloseDrawer}
          showToast={showToast}
        />
      </div>
    );
  }

  const rootEl = document.getElementById("root");
  if (rootEl) {
    const root = ReactDOM.createRoot(rootEl);
    root.render(<FulfillmentCRMApp />);
  }
})();
`, "app.jsx");
