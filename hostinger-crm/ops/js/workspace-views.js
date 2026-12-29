// ==========================================================================
// Simple CRM Post-Sales & Client Success — 3 Góc Nhìn Chuyên Biệt Theo Vai Trò:
//   - View 2: 📈 GÓC NHÌN MARKETING (Deliverables + Trước/Sau + Cảnh báo >7 ngày)
//   - View 3: 🎧 HÀNG ĐỢI CUSTOMER SUPPORT (Ưu tiên Khẩn cấp 🔴 lên đầu + Xử lý nhanh)
//   - View 4: 🤝 RADAR ACCOUNT MANAGER (Đèn sức khỏe Xanh/Vàng/Đỏ + Gia hạn + Báo cáo SMS + LTV)
// ==========================================================================

window.CRMUI.runJSXModule(String.raw`
(function () {
  const { useState, useMemo } = window.React;
  const {
    Icon,
    formatUSD,
    formatDateVN,
    formatDateTimeVN,
    formatSalonLocalClock,
    copyTextToClipboard
  } = window.CRMUI;
  const Catalog = window.FulfillmentCatalog;
  const DataService = window.FulfillmentDataService;

  // ==================== VIEW 2: 📈 GÓC NHÌN MARKETING ====================
  function MarketingWorkspaceView({ enrichedClients, onOpenDrawer, showToast }) {
    const [subFilter, setSubFilter] = useState("all"); // "all" | "stale7d" | "fast_track" | "full_track"
    const [quickLogDrafts, setQuickLogDrafts] = useState({});

    const activeMktList = useMemo(() => {
      return enrichedClients
        .filter(({ client }) => client.stage === "active" || client.stage === "setup")
        .filter(({ client, sig }) => {
          if (subFilter === "stale7d") return sig.isMarketingStale7d;
          if (subFilter === "fast_track") return client.trackType === "fast_track";
          if (subFilter === "full_track") return client.trackType === "full_track";
          return true;
        })
        .sort((a, b) => {
          if (a.sig.isMarketingStale7d !== b.sig.isMarketingStale7d) {
            return a.sig.isMarketingStale7d ? -1 : 1;
          }
          return b.sig.daysSinceMarketingUpdate - a.sig.daysSinceMarketingUpdate;
        });
    }, [enrichedClients, subFilter]);

    const staleCount = useMemo(
      () => enrichedClients.filter(({ sig }) => sig.isMarketingStale7d).length,
      [enrichedClients]
    );

    const handleQuickMktLog = async (clientId) => {
      const txt = (quickLogDrafts[clientId] || "").trim();
      if (!txt) {
        showToast("Nhập ngắn gọn công việc Marketing vừa làm để lưu nhật ký!", "warning");
        return;
      }
      await DataService.addMarketingLog(clientId, { title: txt, actor: "Marketing" });
      setQuickLogDrafts((prev) => ({ ...prev, [clientId]: "" }));
      showToast("📣 Đã cập nhật tiến độ Marketing mới cho tiệm!", "success");
    };

    return (
      <div className="space-y-4">
        {/* Thanh lọc nhanh cho bộ phận Marketing */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-slate-900">
              📈 Bảng Điều Phối Sản Lượng & Tăng Trưởng Marketing
            </h2>
            <p className="text-[14px] text-slate-600 font-semibold">
              Theo dõi cam kết Google Reviews, SMS, Digital Signage & cảnh báo tiệm quá 7 ngày chưa có cập nhật
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: "all", label: "Tất cả tiệm đang chạy (" + enrichedClients.filter(({ client }) => client.stage === "active" || client.stage === "setup").length + ")" },
              {
                id: "stale7d",
                label: "⚠️ Quá 7 ngày chưa cập nhật (" + staleCount + ")",
                warn: staleCount > 0
              },
              { id: "fast_track", label: "⚡ Gói lẻ Fast-Track" },
              { id: "full_track", label: "🛠️ Gói định kỳ Full-Track" }
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSubFilter(f.id)}
                className={
                  "px-3.5 py-1.5 rounded-xl text-[14px] font-extrabold border transition-all " +
                  (subFilter === f.id
                    ? "bg-emerald-700 text-white border-emerald-700 shadow-sm"
                    : f.warn
                    ? "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-white")
                }
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {activeMktList.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-400 font-bold text-base">
            Không có tiệm Nail nào khớp với bộ lọc Marketing hiện tại.
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {activeMktList.map(({ client, sig }) => (
              <div
                key={client.id}
                className={
                  "bg-white rounded-2xl p-5 border shadow-card space-y-3.5 " +
                  (sig.isMarketingStale7d ? "border-2 border-amber-400 bg-amber-50/20" : "border-slate-200")
                }
              >
                {sig.isMarketingStale7d && (
                  <div className="px-3 py-1.5 rounded-xl bg-amber-100 border border-amber-300 text-amber-950 text-[13.5px] font-extrabold flex items-center justify-between">
                    <span>⚠️ Quá {sig.daysSinceMarketingUpdate} ngày chưa cập nhật công việc Marketing mới!</span>
                    <span className="px-2 py-0.5 rounded bg-amber-600 text-white text-[12px]">Cần xử lý</span>
                  </div>
                )}

                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        onClick={() => onOpenDrawer(client.id, "marketing")}
                        className="text-lg font-black text-slate-900 hover:text-brand-cobalt cursor-pointer"
                      >
                        {client.salonName}
                      </h3>
                      <span className="text-[12.5px] font-extrabold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                        {client.stateCode}
                      </span>
                      <span
                        className={
                          "text-[12.5px] font-extrabold px-2.5 py-0.5 rounded-full " +
                          (client.trackType === "fast_track" ? "bg-amber-100 text-amber-800" : "bg-indigo-100 text-indigo-800")
                        }
                      >
                        {client.packageName}
                      </span>
                    </div>
                    <div className="text-[13.5px] text-slate-500 font-semibold mt-0.5">
                      Cập nhật Marketing gần nhất: <strong>{sig.daysSinceMarketingUpdate === 0 ? "Hôm nay" : sig.daysSinceMarketingUpdate + " ngày trước"}</strong> • Hạn gói: {formatDateVN(client.expiresAt)}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenDrawer(client.id, "marketing")}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[13.5px] font-extrabold shrink-0"
                  >
                    Chi tiết Tab 2 ↗
                  </button>
                </div>

                {/* Chỉ số Tăng trưởng Trước - Sau */}
                <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-[14px]">
                  <div>
                    <div className="text-[12.5px] font-bold text-slate-500 uppercase">Điểm Google Maps</div>
                    <div className="font-black text-slate-900 mt-0.5">
                      {client.metrics.baselineRating || "—"}★ →{" "}
                      <span className="text-emerald-700">{client.metrics.currentRating || "—"}★</span>
                      {sig.ratingGain > 0 && (
                        <span className="ml-1.5 text-[12.5px] text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                          +{sig.ratingGain}★
                        </span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[12.5px] font-bold text-slate-500 uppercase">Tổng số lượng Reviews</div>
                    <div className="font-black text-slate-900 mt-0.5">
                      {client.metrics.baselineReviews || 0} →{" "}
                      <span className="text-emerald-700">{client.metrics.currentReviews || 0}</span>
                      {sig.reviewsGain > 0 && (
                        <span className="ml-1.5 text-[12.5px] text-white bg-emerald-600 px-1.5 py-0.5 rounded">
                          +{sig.reviewsGain} mới
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Thanh tiến độ sản lượng cam kết (Cho bấm +1 / +5 trực tiếp) */}
                <div className="space-y-2">
                  {(client.deliverables || []).map((d) => {
                    const pct = Math.min(100, Math.round(((d.completed || 0) / Math.max(1, d.target || 1)) * 100));
                    return (
                      <div key={d.id} className="space-y-1">
                        <div className="flex items-center justify-between text-[13.5px]">
                          <span className="font-bold text-slate-700">{d.label}</span>
                          <div className="flex items-center gap-1.5">
                            <strong className="text-emerald-800">{d.completed} / {d.target}</strong>
                            <button
                              type="button"
                              onClick={() => DataService.updateDeliverable(client.id, d.id, -1, "Marketing")}
                              className="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 font-black text-slate-700 text-[13px]"
                            >
                              -
                            </button>
                            <button
                              type="button"
                              onClick={() => DataService.updateDeliverable(client.id, d.id, 1, "Marketing")}
                              className="px-2 h-6 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[12.5px]"
                            >
                              +1
                            </button>
                          </div>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500"
                            style={{ width: pct + "%" }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Ô ghi nhanh công việc Marketing hôm nay */}
                <div className="flex gap-2 pt-1">
                  <input
                    value={quickLogDrafts[client.id] || ""}
                    onChange={(e) => setQuickLogDrafts({ ...quickLogDrafts, [client.id]: e.target.value })}
                    onKeyDown={(e) => e.key === "Enter" && handleQuickMktLog(client.id)}
                    placeholder="Ghi nhanh đầu việc Marketing vừa làm hôm nay..."
                    className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 text-[13.5px]"
                  />
                  <button
                    type="button"
                    onClick={() => handleQuickMktLog(client.id)}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[13px] font-extrabold whitespace-nowrap"
                  >
                    + Ghi việc
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ==================== VIEW 3: 🎧 HÀNG ĐỢI CUSTOMER SUPPORT ====================
  function SupportQueueWorkspaceView({ enrichedClients, onOpenDrawer, showToast }) {
    const [queueFilter, setQueueFilter] = useState("open"); // "open" | "urgent" | "resolved"
    const [resolutionDrafts, setResolutionDrafts] = useState({});
    const [quickClientId, setQuickClientId] = useState("");
    const [quickCategory, setQuickCategory] = useState(Catalog.SUPPORT_CATEGORIES[2]);
    const [quickPriority, setQuickPriority] = useState("urgent");
    const [quickDesc, setQuickDesc] = useState("");
    const [showQuickCreate, setShowQuickCreate] = useState(false);

    // Gom toàn bộ phiếu Support của tất cả tiệm, ưu tiên xếp "Khẩn cấp 🔴" lên đầu!
    const allQueueItems = useMemo(() => {
      const flat = [];
      for (const { client, sig } of enrichedClients) {
        for (const tk of client.supportTickets || []) {
          flat.push({ client, sig, ticket: tk });
        }
      }
      return flat.sort((a, b) => {
        const aOpen = a.ticket.status !== "resolved" ? 0 : 1;
        const bOpen = b.ticket.status !== "resolved" ? 0 : 1;
        if (aOpen !== bOpen) return aOpen - bOpen;

        const aUrg = a.ticket.priority === "urgent" ? 0 : 1;
        const bUrg = b.ticket.priority === "urgent" ? 0 : 1;
        if (aUrg !== bUrg) return aUrg - bUrg;

        return String(b.ticket.createdAt || "").localeCompare(String(a.ticket.createdAt || ""));
      });
    }, [enrichedClients]);

    const visibleItems = useMemo(() => {
      return allQueueItems.filter(({ ticket }) => {
        if (queueFilter === "open") return ticket.status !== "resolved";
        if (queueFilter === "urgent") return ticket.status !== "resolved" && ticket.priority === "urgent";
        if (queueFilter === "resolved") return ticket.status === "resolved";
        return true;
      });
    }, [allQueueItems, queueFilter]);

    const openTotal = allQueueItems.filter((x) => x.ticket.status !== "resolved").length;
    const urgentOpenTotal = allQueueItems.filter(
      (x) => x.ticket.status !== "resolved" && x.ticket.priority === "urgent"
    ).length;
    const resolvedTotal = allQueueItems.filter((x) => x.ticket.status === "resolved").length;

    const handleQuickTicketSubmit = async (e) => {
      e.preventDefault();
      const targetId = quickClientId || (enrichedClients[0] && enrichedClients[0].client.id);
      if (!targetId || !quickDesc.trim()) {
        showToast("Vui lòng chọn tiệm Nail và nhập mô tả sự cố!", "warning");
        return;
      }
      await DataService.createSupportTicket(targetId, {
        category: quickCategory,
        priority: quickPriority,
        description: quickDesc.trim(),
        assignee: "Support Team"
      });
      setQuickDesc("");
      setShowQuickCreate(false);
      setQueueFilter("open");
      showToast("🎧 Đã tạo phiếu Support mới vào đầu hàng đợi!", "success");
    };

    const handleQueueAction = async (client, ticket, nextStatus) => {
      const note = (resolutionDrafts[ticket.id] || "").trim();
      if (nextStatus === "resolved" && !note && !ticket.resolution) {
        showToast("Vui lòng nhập phương án đã xử lý trước khi đóng phiếu!", "warning");
        return;
      }
      await DataService.updateSupportTicket(
        client.id,
        ticket.id,
        {
          status: nextStatus,
          progressNote: nextStatus === "in_progress" ? note || "Đang kiểm tra xử lý cho tiệm" : ticket.progressNote,
          resolution: nextStatus === "resolved" ? note || ticket.resolution : ticket.resolution
        },
        "Support Team"
      );
      setResolutionDrafts((prev) => ({ ...prev, [ticket.id]: "" }));
      showToast(
        nextStatus === "resolved"
          ? "✅ Đã khắc phục xong phiếu " + ticket.code + "!"
          : "🔧 Đã nhận xử lý phiếu " + ticket.code + "!",
        "success"
      );
    };

    return (
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-slate-900">
              🎧 Hàng Đợi Customer Support Trung Tâm (Ưu Tiên Khẩn Cấp 🔴 Lên Đầu)
            </h2>
            <p className="text-[14px] text-slate-600 font-semibold">
              Gom toàn bộ sự cố khách báo đang mở để xử lý tức thì mà không cần bấm tìm từng tiệm
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setQueueFilter("open")}
              className={
                "px-3.5 py-1.5 rounded-xl text-[14px] font-extrabold border " +
                (queueFilter === "open" ? "bg-slate-900 text-white border-slate-900" : "bg-slate-50 text-slate-700 border-slate-200")
              }
            >
              Đang mở ({openTotal})
            </button>
            <button
              type="button"
              onClick={() => setQueueFilter("urgent")}
              className={
                "px-3.5 py-1.5 rounded-xl text-[14px] font-extrabold border " +
                (queueFilter === "urgent"
                  ? "bg-rose-600 text-white border-rose-600"
                  : "bg-rose-50 text-rose-800 border-rose-300")
              }
            >
              🔴 Khẩn cấp ({urgentOpenTotal})
            </button>
            <button
              type="button"
              onClick={() => setQueueFilter("resolved")}
              className={
                "px-3.5 py-1.5 rounded-xl text-[14px] font-extrabold border " +
                (queueFilter === "resolved" ? "bg-emerald-700 text-white border-emerald-700" : "bg-slate-50 text-slate-700 border-slate-200")
              }
            >
              ✓ Lịch sử đã khắc phục ({resolvedTotal})
            </button>
            <button
              type="button"
              onClick={() => setShowQuickCreate(!showQuickCreate)}
              className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[14px] font-extrabold shadow-sm"
            >
              + Ghi nhận sự cố mới
            </button>
          </div>
        </div>

        {showQuickCreate && (
          <form onSubmit={handleQuickTicketSubmit} className="bg-white rounded-2xl border-2 border-rose-300 p-4 space-y-3 shadow-card">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[14px]">
              <label className="font-bold text-slate-700">
                Chọn tiệm Nail báo sự cố
                <select
                  value={quickClientId || (enrichedClients[0] && enrichedClients[0].client.id) || ""}
                  onChange={(e) => setQuickClientId(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                >
                  {enrichedClients.map(({ client }) => (
                    <option key={client.id} value={client.id}>
                      {client.salonName} ({client.stateCode} • {client.ownerName})
                    </option>
                  ))}
                </select>
              </label>

              <label className="font-bold text-slate-700">
                Loại vấn đề
                <select
                  value={quickCategory}
                  onChange={(e) => setQuickCategory(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                >
                  {Catalog.SUPPORT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="font-bold text-slate-700">
                Mức độ ưu tiên
                <select
                  value={quickPriority}
                  onChange={(e) => setQuickPriority(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-rose-300 bg-rose-50 text-rose-900 font-extrabold"
                >
                  <option value="urgent">Khẩn cấp 🔴</option>
                  <option value="normal">Thông thường 🔵</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                value={quickDesc}
                onChange={(e) => setQuickDesc(e.target.value)}
                placeholder="Nhập chi tiết vấn đề chủ tiệm vừa báo..."
                className="flex-1 min-w-[240px] px-3.5 py-2 rounded-xl border border-slate-300 text-[14.5px]"
              />
              <button type="submit" className="px-5 py-2 rounded-xl bg-rose-600 text-white font-extrabold text-[14px]">
                Tạo Phiếu Ngay
              </button>
            </div>
          </form>
        )}

        {visibleItems.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-emerald-700 font-extrabold text-base">
            🎉 Tuyệt vời! Không còn phiếu sự cố nào đang tồn đọng trong mục này.
          </div>
        ) : (
          <div className="space-y-3">
            {visibleItems.map(({ client, ticket }) => {
              const isUrgent = ticket.priority === "urgent";
              const isResolved = ticket.status === "resolved";
              return (
                <div
                  key={ticket.id}
                  className={
                    "bg-white rounded-2xl p-5 border shadow-card space-y-3 " +
                    (!isResolved && isUrgent
                      ? "border-2 border-rose-500 bg-rose-50/20"
                      : "border-slate-200")
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13.5px] font-black px-2.5 py-0.5 rounded-lg bg-slate-900 text-white">
                        {ticket.code}
                      </span>
                      <span
                        className={
                          "text-[13px] font-extrabold px-2.5 py-0.5 rounded-full " +
                          (isUrgent ? "bg-rose-600 text-white" : "bg-sky-100 text-sky-800")
                        }
                      >
                        {isUrgent ? "Khẩn cấp 🔴" : "Thông thường 🔵"}
                      </span>
                      <span className="text-[14px] font-extrabold text-slate-700">{ticket.category}</span>
                      <span className="text-slate-300">•</span>
                      <button
                        type="button"
                        onClick={() => onOpenDrawer(client.id, "support")}
                        className="text-base font-black text-brand-cobalt hover:underline"
                      >
                        {client.salonName} ({client.stateCode}) ↗
                      </button>
                    </div>

                    <div className="flex items-center gap-2 text-[13.5px]">
                      <span className="font-semibold text-slate-600">
                        👤 {client.ownerName} • 📱 <strong>{client.mobilePhone || client.phone}</strong> • Giờ tiệm: {formatSalonLocalClock(client.timezone)}
                      </span>
                    </div>
                  </div>

                  <div className="text-[15.5px] font-bold text-slate-900">{ticket.description}</div>

                  {ticket.progressNote && (
                    <div className="text-[14px] bg-amber-50 border border-amber-200 text-amber-900 px-3 py-1.5 rounded-xl">
                      <strong>Tiến trình đang xử lý:</strong> {ticket.progressNote}
                    </div>
                  )}

                  {ticket.resolution && (
                    <div className="text-[14px] bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-1.5 rounded-xl">
                      <strong>Kết quả đã khắc phục ({formatDateTimeVN(ticket.resolvedAt)}):</strong> {ticket.resolution}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="text-[13px] text-slate-500 font-semibold">
                      🕒 Báo lúc: {formatDateTimeVN(ticket.createdAt)} • Phụ trách: <strong>{ticket.assignee}</strong>
                    </div>

                    {!isResolved && (
                      <div className="flex flex-wrap gap-2 flex-1 max-w-xl justify-end">
                        <input
                          value={resolutionDrafts[ticket.id] || ""}
                          onChange={(e) =>
                            setResolutionDrafts({ ...resolutionDrafts, [ticket.id]: e.target.value })
                          }
                          placeholder="Nhập tiến trình hoặc cách giải quyết thực tế..."
                          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border border-slate-300 text-[13.5px]"
                        />
                        {ticket.status === "open" && (
                          <button
                            type="button"
                            onClick={() => handleQueueAction(client, ticket, "in_progress")}
                            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[13px] font-extrabold"
                          >
                            🔧 Đang xử lý
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleQueueAction(client, ticket, "resolved")}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[13px] font-extrabold"
                        >
                          ✅ Đã khắc phục
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ==================== VIEW 4: 🤝 RADAR ACCOUNT MANAGER (AM) ====================
  function AmRadarWorkspaceView({ enrichedClients, onOpenDrawer, showToast }) {
    const [amFilter, setAmFilter] = useState("all"); // "all" | "at_risk" | "expiring30" | "report_due" | "upsell"

    const counts = useMemo(() => {
      let atRisk = 0;
      let exp30 = 0;
      let reportDue = 0;
      let upsell = 0;
      for (const { client, sig } of enrichedClients) {
        if (client.stage === "paused") continue;
        if (sig.effectiveHealth === "red") atRisk++;
        if (sig.isExpiring30) exp30++;
        if (sig.isReportDue) reportDue++;
        if (sig.isUpsellCandidate) upsell++;
      }
      return { atRisk, exp30, reportDue, upsell };
    }, [enrichedClients]);

    const filteredAmList = useMemo(() => {
      const rankHealth = { red: 0, yellow: 1, green: 2 };
      return enrichedClients
        .filter(({ client }) => client.stage !== "paused")
        .filter(({ sig }) => {
          if (amFilter === "at_risk") return sig.effectiveHealth === "red";
          if (amFilter === "expiring30") return sig.isExpiring30;
          if (amFilter === "report_due") return sig.isReportDue;
          if (amFilter === "upsell") return sig.isUpsellCandidate;
          return true;
        })
        .sort((a, b) => {
          const rA = rankHealth[a.sig.effectiveHealth] ?? 2;
          const rB = rankHealth[b.sig.effectiveHealth] ?? 2;
          if (rA !== rB) return rA - rB;
          return (a.sig.daysUntilExpiry ?? 999) - (b.sig.daysUntilExpiry ?? 999);
        });
    }, [enrichedClients, amFilter]);

    const handleQuickCopyReport = async (client, sig) => {
      const gain = sig.reviewsGain;
      const isEn = client.preferredLanguage === "Tiếng Anh";
      const msg = isEn
        ? "Hi " +
          client.ownerName +
          ", quick update for " +
          client.salonName +
          ": Google Maps is now " +
          (client.metrics.currentRating || "—") +
          "★ with " +
          (client.metrics.currentReviews || 0) +
          " reviews" +
          (gain > 0 ? " (+" + gain + " new reviews!)" : "") +
          ". Let us know if you need any updates this week!"
        : "Dạ chào " +
          client.ownerName +
          ", em gửi báo cáo nhanh tiệm " +
          client.salonName +
          ": Google Maps hiện đạt " +
          (client.metrics.currentRating || "—") +
          "★ (" +
          (client.metrics.currentReviews || 0) +
          " reviews" +
          (gain > 0 ? ", tăng +" + gain + " reviews mới" : "") +
          "). Tiệm mình cần đổi ưu đãi gì tuần này nhắn em nha!";

      await copyTextToClipboard(msg);
      await DataService.recordAmCareNote(client.id, {
        markReportSent: true,
        actor: "AM",
        note: "Đã copy & gửi tin nhắn báo cáo nhanh từ Radar AM."
      });
      showToast("📋 Đã copy tin nhắn báo cáo (" + client.preferredLanguage + ") & cập nhật lịch báo cáo!", "success");
    };

    return (
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-slate-900">
              🤝 Radar Account Manager — Sức Khỏe Khách Hàng, Gia Hạn & Upsell
            </h2>
            <p className="text-[14px] text-slate-600 font-semibold">
              Giám sát đèn sức khỏe Xanh/Vàng/Đỏ, tiệm sắp hết hạn gói, lịch gửi báo cáo 2 tuần & tổng LTV tích lũy
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: "all", label: "Tất cả tiệm đang quản lý" },
              { id: "at_risk", label: "🔴 Nguy cơ / Gấp (" + counts.atRisk + ")", alert: counts.atRisk > 0 },
              { id: "expiring30", label: "⏳ Sắp hết hạn <30d (" + counts.exp30 + ")" },
              { id: "report_due", label: "📨 Đến lịch gửi báo cáo (" + counts.reportDue + ")" },
              { id: "upsell", label: "🚀 Tiềm năng Upsell (" + counts.upsell + ")" }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAmFilter(tab.id)}
                className={
                  "px-3.5 py-1.5 rounded-xl text-[13.5px] font-extrabold border " +
                  (amFilter === tab.id
                    ? "bg-brand-cobalt text-white border-brand-cobalt shadow-sm"
                    : tab.alert
                    ? "bg-rose-50 text-rose-800 border-rose-300"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-white")
                }
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredAmList.map(({ client, sig }) => {
            const hBadge =
              sig.effectiveHealth === "red"
                ? { bg: "bg-rose-100 text-rose-800 border-rose-300", text: "🔴 Nguy cơ rời bỏ" }
                : sig.effectiveHealth === "yellow"
                ? { bg: "bg-amber-100 text-amber-900 border-amber-300", text: "🟡 Cần chăm sóc" }
                : { bg: "bg-emerald-100 text-emerald-800 border-emerald-300", text: "🟢 Ổn định" };

            return (
              <div
                key={client.id}
                className={
                  "bg-white rounded-2xl p-5 border shadow-card space-y-3 " +
                  (sig.effectiveHealth === "red" ? "border-2 border-rose-300" : "border-slate-200")
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={"text-[13px] font-extrabold px-2.5 py-0.5 rounded-full border " + hBadge.bg}>
                        {hBadge.text}
                      </span>
                      <h3
                        onClick={() => onOpenDrawer(client.id, "am")}
                        className="text-lg font-black text-slate-900 hover:text-brand-cobalt cursor-pointer"
                      >
                        {client.salonName}
                      </h3>
                      <span className="text-[12.5px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                        {client.stateCode}
                      </span>
                    </div>
                    <div className="text-[14px] text-slate-600 font-semibold mt-0.5">
                      👤 {client.ownerName} ({client.preferredLanguage}) • 📱 <strong>{client.mobilePhone || client.phone}</strong>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[12.5px] font-bold text-slate-500">Tổng LTV tích lũy</div>
                    <div className="text-lg font-black text-emerald-700">
                      {formatUSD(client.lifetimeValue)}{" "}
                      <span className="text-[12.5px] text-slate-500">
                        ({(client.subscriptionHistory || []).length + 1} kỳ)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Thời hạn & Lý do sức khỏe */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-[13.5px]">
                  <div className="flex flex-wrap justify-between gap-2 font-bold">
                    <span className="text-slate-800">📦 {client.packageName}</span>
                    <span
                      className={
                        sig.expiryLevel === "red"
                          ? "text-rose-700 font-black"
                          : sig.expiryLevel === "yellow"
                          ? "text-amber-800 font-black"
                          : "text-emerald-700"
                      }
                    >
                      Hạn: {formatDateVN(client.expiresAt)} (
                      {sig.daysUntilExpiry !== null
                        ? sig.daysUntilExpiry < 0
                          ? "Quá hạn " + Math.abs(sig.daysUntilExpiry) + "d"
                          : "Còn " + sig.daysUntilExpiry + " ngày"
                        : "Gói lẻ"}
                      )
                    </span>
                  </div>
                  <div className="text-slate-600 font-medium">
                    • {sig.healthReasons.join(" • ")}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleQuickCopyReport(client, sig)}
                      className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-[13px] font-extrabold"
                    >
                      📋 Copy Báo Cáo SMS ({client.preferredLanguage === "Tiếng Anh" ? "EN" : "VI"})
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await DataService.recordAmCareNote(client.id, {
                          actor: "AM",
                          note: "Đã liên hệ hỏi thăm chủ tiệm định kỳ."
                        });
                        showToast("🤝 Đã cập nhật mốc liên hệ chăm sóc hôm nay!", "success");
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[13px] font-extrabold"
                    >
                      ✓ Đã hỏi thăm
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenDrawer(client.id, "am")}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[13.5px] font-extrabold"
                  >
                    🔄 Gia hạn / Upsell →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  window.CRMUI.components.MarketingWorkspaceView = MarketingWorkspaceView;
  window.CRMUI.components.SupportQueueWorkspaceView = SupportQueueWorkspaceView;
  window.CRMUI.components.AmRadarWorkspaceView = AmRadarWorkspaceView;
})();
`, "workspace-views.jsx");
