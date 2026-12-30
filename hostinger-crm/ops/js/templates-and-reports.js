// ==========================================================================
// Simple CRM Post-Sales & Client Success — Feature 4 & Feature 5 Modules:
//   1. QuickTemplatesModal: Kho Mẫu Tin Nhắn Nhanh Song Ngữ Việt/Anh (Tự điền Tên tiệm, Chủ, Tracking, Hạn gói + Thêm/Sửa mẫu)
//   2. RetentionAnalyticsView: Bảng Báo Cáo Doanh Thu Gia Hạn, LTV & Tỷ Lệ Giữ Chân (Retention Dashboard)
// ==========================================================================

window.CRMUI.runJSXModule(String.raw`
(function () {
  const { useState, useEffect, useMemo } = window.React;
  const { Icon, formatUSD, formatDateVN, copyTextToClipboard } = window.CRMUI;
  const Catalog = window.FulfillmentCatalog;
  const DataService = window.FulfillmentDataService;

  // ==================== 1. KHO MẪU TIN NHẮN NHANH SONG NGỮ VIỆT / ANH ====================
  function QuickTemplatesModal({ isOpen, onClose, clients, preselectedClientId, initialCategory, showToast }) {
    const [templates, setTemplates] = useState(() => DataService.getMessageTemplates());
    const [activeCat, setActiveCat] = useState(initialCategory || "all");
    const [searchText, setSearchText] = useState("");
    const [selectedTplId, setSelectedTplId] = useState("tpl_onboard_welcome");
    const [targetClientId, setTargetClientId] = useState(preselectedClientId || "");
    const [lang, setLang] = useState("vi"); // "vi" | "en"
    const [previewDraft, setPreviewDraft] = useState("");

    // Chế độ tạo / sửa mẫu gốc
    const [editMode, setEditMode] = useState(false);
    const [formTpl, setFormTpl] = useState({
      id: "",
      category: "onboarding",
      title: "",
      vi: "",
      en: ""
    });

    useEffect(() => {
      if (!isOpen) return;
      const fresh = DataService.getMessageTemplates();
      setTemplates(fresh);
      if (initialCategory) setActiveCat(initialCategory);
      const nextCid = preselectedClientId || "";
      setTargetClientId(nextCid);
      if (nextCid && Array.isArray(clients)) {
        const foundClient = clients.find((c) => c.id === nextCid);
        if (foundClient) {
          setLang(foundClient.preferredLanguage === "Tiếng Anh" ? "en" : "vi");
        }
      }
      setEditMode(false);
    }, [isOpen, preselectedClientId, initialCategory]);

    const filteredTemplates = useMemo(() => {
      const q = searchText.trim().toLowerCase();
      return templates.filter((t) => {
        if (activeCat !== "all" && t.category !== activeCat) return false;
        if (q) {
          const hay = (t.title + " " + t.vi + " " + t.en + " " + (t.tags || []).join(" ")).toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }, [templates, activeCat, searchText]);

    const activeTemplate = useMemo(() => {
      return (
        filteredTemplates.find((t) => t.id === selectedTplId) ||
        templates.find((t) => t.id === selectedTplId) ||
        filteredTemplates[0] ||
        templates[0] ||
        null
      );
    }, [filteredTemplates, templates, selectedTplId]);

    const selectedClient = useMemo(() => {
      if (!targetClientId || !Array.isArray(clients)) return null;
      return clients.find((c) => c.id === targetClientId) || null;
    }, [clients, targetClientId]);

    const selectedSignals = useMemo(() => {
      return selectedClient ? DataService.computeClientSignals(selectedClient) : null;
    }, [selectedClient]);

    useEffect(() => {
      if (!activeTemplate) {
        setPreviewDraft("");
        return;
      }
      const rawBody = lang === "en" ? activeTemplate.en || activeTemplate.vi : activeTemplate.vi || activeTemplate.en;
      const interpolated = Catalog.interpolateMessageTemplate(rawBody, selectedClient, selectedSignals, lang);
      setPreviewDraft(interpolated);
    }, [activeTemplate && activeTemplate.id, activeTemplate && activeTemplate.updatedAt, selectedClient, lang]);

    if (!isOpen) return null;

    const handleClientSelectChange = (cid) => {
      setTargetClientId(cid);
      if (cid && Array.isArray(clients)) {
        const hit = clients.find((c) => c.id === cid);
        if (hit) {
          setLang(hit.preferredLanguage === "Tiếng Anh" ? "en" : "vi");
        }
      }
    };

    const handleCopyOnly = async () => {
      if (!previewDraft.trim()) return;
      await copyTextToClipboard(previewDraft);
      showToast(
        "📋 Đã copy tin nhắn (" + (lang === "en" ? "Tiếng Anh" : "Tiếng Việt") + ") vào bộ nhớ tạm!",
        "success"
      );
    };

    const handleCopyAndLogToClient = async () => {
      if (!previewDraft.trim()) return;
      await copyTextToClipboard(previewDraft);
      if (selectedClient && activeTemplate) {
        await DataService.recordAmCareNote(selectedClient.id, {
          markReportSent: activeTemplate.id === "tpl_mkt_biweekly_report",
          actor: "CSKH / AM",
          note:
            "💬 Đã copy & gửi mẫu tin nhắn [" +
            activeTemplate.title +
            " • " +
            (lang === "en" ? "EN" : "VI") +
            "] cho " +
            selectedClient.ownerName +
            "."
        });
        showToast(
          "✅ Đã copy tin nhắn & ghi nhận vào Nhật ký chăm sóc tiệm " + selectedClient.salonName + "!",
          "success"
        );
      } else {
        showToast("📋 Đã copy tin nhắn!", "success");
      }
    };

    const openNewTemplateForm = () => {
      setFormTpl({
        id: "",
        category: activeCat === "all" ? "onboarding" : activeCat,
        title: "",
        vi: "Dạ chào {{ownerName}}, bên em cập nhật thông tin cho tiệm {{salonName}}...",
        en: "Hi {{ownerName}}, quick update regarding {{salonName}}..."
      });
      setEditMode(true);
    };

    const openEditTemplateForm = () => {
      if (!activeTemplate) return;
      setFormTpl({
        id: activeTemplate.id,
        category: activeTemplate.category || "onboarding",
        title: activeTemplate.title || "",
        vi: activeTemplate.vi || "",
        en: activeTemplate.en || ""
      });
      setEditMode(true);
    };

    const handleSaveTemplateForm = async (e) => {
      e.preventDefault();
      if (!formTpl.title.trim()) {
        showToast("Vui lòng nhập tiêu đề mẫu tin nhắn!", "warning");
        return;
      }
      const nextList = await DataService.saveMessageTemplate(formTpl);
      setTemplates(nextList);
      if (formTpl.id) {
        setSelectedTplId(formTpl.id);
      } else if (nextList[0]) {
        setSelectedTplId(nextList[0].id);
      }
      setEditMode(false);
      showToast("💾 Đã lưu mẫu tin nhắn vào Thư viện dùng chung của Team!", "success");
    };

    const handleDeleteTemplate = async () => {
      if (!activeTemplate) return;
      const nextList = await DataService.deleteMessageTemplate(activeTemplate.id);
      setTemplates(nextList);
      if (nextList[0]) setSelectedTplId(nextList[0].id);
      showToast("🗑️ Đã xóa mẫu tin nhắn.", "info");
    };

    return (
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-3 sm:p-5"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white w-full max-w-6xl max-h-[92vh] rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        >
          {/* Header Kho Mẫu */}
          <div className="px-6 py-4 bg-gradient-to-r from-sky-50 via-white to-emerald-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div>
              <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                <span>💬 Kho Mẫu Tin Nhắn Nhanh Song Ngữ Việt / Anh</span>
                <span className="text-[12.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200">
                  {templates.length} mẫu chuẩn Mỹ
                </span>
              </h2>
              <p className="text-[13.5px] text-slate-600 font-semibold">
                Tự động điền sẵn Tên tiệm, Chủ tiệm, Mã vận đơn POS, Điểm sao Google Maps & Ngày hết hạn gói chỉ với 1 chạm
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openNewTemplateForm}
                className="px-3.5 py-2 rounded-xl bg-brand-cobalt hover:bg-blue-800 text-white text-[13.5px] font-extrabold"
              >
                + Tạo Mẫu Mới
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                <Icon name="X" size={18} />
              </button>
            </div>
          </div>

          {/* Thanh lọc nhóm mẫu */}
          <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap gap-1.5">
              {(Catalog.TEMPLATE_CATEGORIES || []).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setActiveCat(cat.id);
                    setEditMode(false);
                  }}
                  className={
                    "px-3 py-1.5 rounded-xl text-[13px] font-extrabold border transition-all " +
                    (activeCat === cat.id
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-sky-50")
                  }
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="🔍 Tìm mẫu tin nhắn..."
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-[13.5px] font-semibold w-52"
            />
          </div>

          {/* Thân 2 cột ngang rộng */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
            {/* CỘT TRÁI (5/12): Danh sách mẫu */}
            <div className="lg:col-span-5 border-r border-slate-200 overflow-y-auto p-4 space-y-2 bg-slate-50/60">
              {filteredTemplates.map((tpl) => {
                const isSelected = activeTemplate && activeTemplate.id === tpl.id && !editMode;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setSelectedTplId(tpl.id);
                      setEditMode(false);
                    }}
                    className={
                      "w-full text-left p-3.5 rounded-2xl border transition-all space-y-1 " +
                      (isSelected
                        ? "bg-sky-50 border-2 border-brand-azure shadow-sm"
                        : "bg-white border-slate-200 hover:border-sky-300")
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-extrabold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {((Catalog.TEMPLATE_CATEGORIES || []).find((c) => c.id === tpl.category) || {}).label || tpl.category}
                      </span>
                      <span className="text-[11.5px] font-bold text-sky-700">VI • EN</span>
                    </div>
                    <div className="text-[14.5px] font-black text-slate-900 leading-snug">{tpl.title}</div>
                  </button>
                );
              })}

              {filteredTemplates.length === 0 && (
                <div className="p-6 text-center text-slate-400 font-semibold text-[14px]">
                  Không tìm thấy mẫu tin nhắn phù hợp.
                </div>
              )}
            </div>

            {/* CỘT PHẢI (7/12): Tự điền tiệm + Chuyển Việt/Anh + Copy 1 chạm hoặc Sửa mẫu */}
            <div className="lg:col-span-7 overflow-y-auto p-5 space-y-4 bg-white">
              {editMode ? (
                <form onSubmit={handleSaveTemplateForm} className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-black text-slate-900">
                      {formTpl.id ? "✏️ Chỉnh Sửa Mẫu Tin Nhắn Gốc" : "➕ Tạo Mẫu Tin Nhắn Song Ngữ Mới"}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditMode(false)}
                      className="text-[13px] font-bold text-slate-500 hover:text-slate-800"
                    >
                      ← Quay lại xem trước
                    </button>
                  </div>

                  <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-[12.5px] text-sky-900 font-semibold">
                    <strong>Biến tự động hỗ trợ:</strong>{" "}
                    <code>{"{{ownerName}}"}</code>, <code>{"{{salonName}}"}</code>, <code>{"{{packageName}}"}</code>,{" "}
                    <code>{"{{trackingNumber}}"}</code>, <code>{"{{expiryDate}}"}</code>, <code>{"{{daysLeft}}"}</code>,{" "}
                    <code>{"{{currentRating}}"}</code>, <code>{"{{currentReviews}}"}</code>, <code>{"{{reviewsGain}}"}</code>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[14px]">
                    <label className="font-bold text-slate-700">
                      Nhóm nghiệp vụ
                      <select
                        value={formTpl.category}
                        onChange={(e) => setFormTpl({ ...formTpl, category: e.target.value })}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                      >
                        {(Catalog.TEMPLATE_CATEGORIES || [])
                          .filter((c) => c.id !== "all")
                          .map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.label}
                            </option>
                          ))}
                      </select>
                    </label>

                    <label className="font-bold text-slate-700 sm:col-span-2">
                      Tiêu đề mẫu tin nhắn *
                      <input
                        required
                        value={formTpl.title}
                        onChange={(e) => setFormTpl({ ...formTpl, title: e.target.value })}
                        placeholder="VD: Xin xác nhận lịch cài đặt Menu POS..."
                        className="mt-1 w-full px-3.5 py-2 rounded-xl border border-slate-300 font-bold"
                      />
                    </label>
                  </div>

                  <label className="block text-[14px] font-bold text-slate-700">
                    🇻🇳 Nội dung bản Tiếng Việt
                    <textarea
                      rows={5}
                      value={formTpl.vi}
                      onChange={(e) => setFormTpl({ ...formTpl, vi: e.target.value })}
                      className="mt-1 w-full p-3 rounded-xl border border-slate-300 text-[14px] leading-relaxed"
                    />
                  </label>

                  <label className="block text-[14px] font-bold text-slate-700">
                    🇺🇸 Nội dung bản Tiếng Anh (English)
                    <textarea
                      rows={5}
                      value={formTpl.en}
                      onChange={(e) => setFormTpl({ ...formTpl, en: e.target.value })}
                      className="mt-1 w-full p-3 rounded-xl border border-slate-300 text-[14px] leading-relaxed"
                    />
                  </label>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditMode(false)}
                      className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-extrabold text-[14px]"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-brand-cobalt hover:bg-blue-800 text-white font-black text-[14px]"
                    >
                      💾 Lưu Mẫu Dùng Chung
                    </button>
                  </div>
                </form>
              ) : activeTemplate ? (
                <div className="space-y-4">
                  {/* Chọn tiệm để tự điền + Đổi ngôn ngữ Việt / Anh */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex-1 min-w-[220px]">
                      <div className="text-[12px] font-extrabold text-slate-500 uppercase mb-1">
                        Chọn tiệm Nail để tự điền thông tin thật:
                      </div>
                      <select
                        value={targetClientId}
                        onChange={(e) => handleClientSelectChange(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-[14px] font-extrabold text-slate-900"
                      >
                        <option value="">— Xem khung mẫu chung (Chưa chọn tiệm) —</option>
                        {(clients || []).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.salonName} ({c.stateCode} • {c.ownerName})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div className="text-[12px] font-extrabold text-slate-500 uppercase mb-1">
                        Ngôn ngữ gửi khách:
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setLang("vi")}
                          className={
                            "px-3.5 py-2 rounded-xl text-[13.5px] font-extrabold border " +
                            (lang === "vi"
                              ? "bg-sky-600 text-white border-sky-600 shadow-sm"
                              : "bg-white text-slate-700 border-slate-300")
                          }
                        >
                          🇻🇳 Tiếng Việt
                        </button>
                        <button
                          type="button"
                          onClick={() => setLang("en")}
                          className={
                            "px-3.5 py-2 rounded-xl text-[13.5px] font-extrabold border " +
                            (lang === "en"
                              ? "bg-sky-600 text-white border-sky-600 shadow-sm"
                              : "bg-white text-slate-700 border-slate-300")
                          }
                        >
                          🇺🇸 Tiếng Anh
                        </button>
                      </div>
                    </div>
                  </div>

                  {selectedClient && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-[13px] font-bold text-emerald-900">
                      <span>✓ Đã điền tự động cho: <strong>{selectedClient.salonName}</strong></span>
                      <span>📱 SMS: <strong>{selectedClient.mobilePhone || selectedClient.phone || "—"}</strong></span>
                      {selectedClient.vault && selectedClient.vault.trackingNumber && (
                        <span>🚚 Tracking: <strong>{selectedClient.vault.trackingNumber}</strong></span>
                      )}
                      {selectedClient.expiresAt && (
                        <span>⏳ Hạn: <strong>{formatDateVN(selectedClient.expiresAt)}</strong></span>
                      )}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[14.5px] font-black text-slate-900">{activeTemplate.title}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={openEditTemplateForm}
                          className="text-[12.5px] font-extrabold text-sky-700 hover:underline"
                        >
                          ✏️ Sửa mẫu gốc
                        </button>
                        <button
                          type="button"
                          onClick={handleDeleteTemplate}
                          className="text-[12.5px] font-bold text-rose-600 hover:underline"
                        >
                          Xóa
                        </button>
                      </div>
                    </div>

                    <textarea
                      rows={9}
                      value={previewDraft}
                      onChange={(e) => setPreviewDraft(e.target.value)}
                      className="w-full p-4 rounded-2xl border-2 border-sky-200 focus:border-brand-azure bg-sky-50/30 text-[15px] text-slate-900 font-medium leading-relaxed outline-none"
                    />
                    <div className="text-[12.5px] text-slate-500 font-semibold">
                      * Bạn có thể gõ chỉnh sửa thêm trực tiếp trong ô trên trước khi bấm Copy gửi SMS / Zalo.
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={async () => {
                        const restored = await DataService.resetDefaultMessageTemplates();
                        setTemplates(restored);
                        showToast("Đã khôi phục bộ 10 mẫu chuẩn mặc định!", "info");
                      }}
                      className="text-[12.5px] font-bold text-slate-500 hover:text-slate-800"
                    >
                      ↺ Khôi phục mẫu mặc định
                    </button>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleCopyOnly}
                        className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[14px] font-extrabold shadow-sm"
                      >
                        📋 Copy Tin Nhắn
                      </button>

                      {selectedClient && (
                        <button
                          type="button"
                          onClick={handleCopyAndLogToClient}
                          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[14px] font-black shadow-sm"
                        >
                          ✅ Copy & Ghi Nhật Ký Tiệm
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== 2. BẢNG BÁO CÁO DOANH THU GIA HẠN & TỶ LỆ GIỮ CHÂN (VIEW 5) ====================
  function RetentionAnalyticsView({ clients, onOpenDrawer, showToast }) {
    const [period, setPeriod] = useState("all"); // "this_month" | "last_month" | "90d" | "this_year" | "all"

    const stats = useMemo(() => {
      return DataService.computeRetentionAnalytics(period);
    }, [clients, period]);

    const maxMonthValue = useMemo(() => {
      let m = 100;
      for (const b of stats.monthBuckets || []) {
        const tot = Math.max(b.newRevenue || 0, b.renewalUpsellRevenue || 0);
        if (tot > m) m = tot;
      }
      return m;
    }, [stats.monthBuckets]);

    return (
      <div className="space-y-5">
        {/* Thanh tiêu đề & Bộ lọc kỳ báo cáo */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-slate-900">
              📊 Báo Cáo Doanh Thu Gia Hạn, LTV & Tỷ Lệ Giữ Chân (Retention Dashboard)
            </h2>
            <p className="text-[14px] text-slate-600 font-semibold">
              Theo dõi hiệu quả tái ký của Account Manager, tỷ lệ giữ chân khách hàng tiệm Nail & SLA xử lý Support
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "this_month", label: "Tháng này" },
              { id: "last_month", label: "Tháng trước" },
              { id: "90d", label: "90 ngày qua" },
              { id: "this_year", label: "Năm nay" },
              { id: "all", label: "Toàn thời gian" }
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={
                  "px-3.5 py-1.5 rounded-xl text-[13.5px] font-extrabold border transition-all " +
                  (period === p.id
                    ? "bg-brand-cobalt text-white border-brand-cobalt shadow-sm"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-white")
                }
              >
                {p.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                DataService.exportRetentionReportCSV(period);
                showToast("📥 Đã xuất báo cáo Doanh thu Gia hạn & Giữ chân ra file CSV (Excel)!", "success");
              }}
              className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[13.5px] font-extrabold shadow-sm"
            >
              📥 Xuất Báo Cáo Excel
            </button>
          </div>
        </div>

        {/* 4 Thẻ Chỉ Số Quản Trị Cốt Lõi */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border-2 border-emerald-200 p-5 shadow-card space-y-1.5">
            <div className="text-[12.5px] font-black text-emerald-800 uppercase">
              💰 Doanh Thu Gia Hạn & Upsell
            </div>
            <div className="text-2xl font-black text-emerald-700">
              {formatUSD(stats.totalExpansionRevenueInPeriod)}
            </div>
            <div className="text-[13px] text-slate-600 font-bold">
              Tái ký: <strong className="text-slate-900">{formatUSD(stats.renewalRevenueInPeriod)}</strong> • Upsell:{" "}
              <strong className="text-indigo-700">{formatUSD(stats.upsellRevenueInPeriod)}</strong> ({stats.renewalTransactionsCount} lượt)
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-sky-200 p-5 shadow-card space-y-1.5">
            <div className="text-[12.5px] font-black text-sky-800 uppercase">
              🛡️ Tỷ Lệ Giữ Chân (Retention Rate)
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-black text-slate-900">{stats.retentionRatePct}%</span>
              <span className="text-[13px] font-extrabold text-rose-600">
                (Ngừng DV: {stats.churnRatePct}%)
              </span>
            </div>
            <div className="text-[13px] text-slate-600 font-bold">
              Đang Active: <strong>{stats.activeCount}</strong> • Khách gắn bó ≥2 kỳ:{" "}
              <strong className="text-sky-800">{stats.multiCycleClientsCount} tiệm ({stats.repeatCycleRatePct}%)</strong>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-indigo-200 p-5 shadow-card space-y-1.5">
            <div className="text-[12.5px] font-black text-indigo-800 uppercase">
              💎 Tổng Giá Trị Tích Lũy (LTV)
            </div>
            <div className="text-2xl font-black text-indigo-900">{formatUSD(stats.totalLtvAllTime)}</div>
            <div className="text-[13px] text-slate-600 font-bold">
              TB: <strong>{formatUSD(stats.avgLtv)}/tiệm</strong> • Đáo hạn ≤30d:{" "}
              <strong className="text-amber-800">
                {stats.upcoming30dCount} tiệm ({formatUSD(stats.upcoming30dRenewalPipeline)})
              </strong>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-rose-200 p-5 shadow-card space-y-1.5">
            <div className="text-[12.5px] font-black text-rose-800 uppercase">
              🎧 Tốc Độ Giải Quyết Support
            </div>
            <div className="text-2xl font-black text-slate-900">
              {stats.supportResolutionRatePct}%{" "}
              <span className="text-sm font-extrabold text-slate-500">
                ({stats.resolvedTicketsInPeriod}/{stats.totalTicketsInPeriod} phiếu)
              </span>
            </div>
            <div className="text-[13px] text-slate-600 font-bold">
              Xử lý TB:{" "}
              <strong>{stats.avgResolutionHours > 0 ? stats.avgResolutionHours + " giờ" : "Tức thì"}</strong> • Khẩn cấp mở:{" "}
              <strong className={stats.urgentOpenNow > 0 ? "text-rose-600" : "text-emerald-700"}>
                {stats.urgentOpenNow}
              </strong>
            </div>
          </div>
        </div>

        {/* Biểu đồ Doanh thu 6 tháng & Cơ cấu dòng gói / Sức khỏe khách hàng */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Biểu đồ cột đôi 6 tháng */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  📈 Xu Hướng Doanh Thu 6 Tháng Gần Nhất (Đơn Mới vs. Gia Hạn / Upsell)
                </h3>
                <p className="text-[13px] text-slate-500 font-semibold">
                  So sánh doanh thu nhận bàn giao từ Sale và doanh thu tái ký do đội AM mang về
                </p>
              </div>
              <div className="flex items-center gap-3 text-[12.5px] font-extrabold">
                <span className="inline-flex items-center gap-1.5 text-sky-700">
                  <span className="w-3 h-3 rounded bg-sky-500 inline-block" /> Đơn mới từ Sale
                </span>
                <span className="inline-flex items-center gap-1.5 text-emerald-700">
                  <span className="w-3 h-3 rounded bg-emerald-500 inline-block" /> Gia hạn & Upsell
                </span>
              </div>
            </div>

            <div className="grid grid-cols-6 gap-3 pt-4 pb-1 items-end h-52 border-b border-slate-200">
              {(stats.monthBuckets || []).map((m) => {
                const hNew = m.newRevenue > 0 ? Math.max(10, Math.round((m.newRevenue / maxMonthValue) * 135)) : 4;
                const hRen =
                  m.renewalUpsellRevenue > 0
                    ? Math.max(10, Math.round((m.renewalUpsellRevenue / maxMonthValue) * 135))
                    : 4;
                return (
                  <div key={m.ym} className="flex flex-col items-center justify-end h-full gap-1.5">
                    <div className="text-[11px] font-extrabold text-emerald-700 text-center leading-tight">
                      {m.renewalUpsellRevenue > 0 ? formatUSD(m.renewalUpsellRevenue) : ""}
                    </div>
                    <div className="flex items-end justify-center gap-1.5 w-full">
                      <div
                        title={"Đơn mới " + m.label + ": " + formatUSD(m.newRevenue)}
                        style={{ height: hNew + "px" }}
                        className={
                          "w-4 sm:w-5 rounded-t-lg transition-all " +
                          (m.newRevenue > 0 ? "bg-sky-500" : "bg-slate-200")
                        }
                      />
                      <div
                        title={"Gia hạn & Upsell " + m.label + ": " + formatUSD(m.renewalUpsellRevenue)}
                        style={{ height: hRen + "px" }}
                        className={
                          "w-4 sm:w-5 rounded-t-lg transition-all " +
                          (m.renewalUpsellRevenue > 0 ? "bg-emerald-500" : "bg-slate-200")
                        }
                      />
                    </div>
                    <div className="text-[12.5px] font-black text-slate-600 pt-1">{m.label}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Cơ cấu LTV theo nhóm gói & Phân bổ Đèn Sức Khỏe */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-4">
            <h3 className="text-base font-black text-slate-900">
              🧩 Cơ Cấu LTV Theo Nhóm Gói & Đèn Sức Khỏe
            </h3>

            <div className="space-y-3">
              {(stats.trackBuckets || []).map((b, idx) => {
                const pct =
                  stats.totalLtvAllTime > 0 ? Math.round((b.revenue / stats.totalLtvAllTime) * 100) : 0;
                const barColors = ["bg-amber-500", "bg-sky-600", "bg-indigo-600"];
                return (
                  <div key={idx} className="space-y-1">
                    <div className="flex justify-between text-[13.5px] font-bold">
                      <span className="text-slate-700">
                        {b.label} ({b.count} tiệm)
                      </span>
                      <span className="font-black text-slate-900">
                        {formatUSD(b.revenue)} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={"h-full rounded-full " + (barColors[idx] || "bg-emerald-500")}
                        style={{ width: pct + "%" }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-[12.5px] font-black text-slate-500 uppercase">
                Tình trạng sức khỏe tiệm đang chạy
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-lg font-black text-emerald-800">{stats.healthGreen}</div>
                  <div className="text-[12px] font-extrabold text-emerald-700">🟢 Ổn định</div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-lg font-black text-amber-900">{stats.healthYellow}</div>
                  <div className="text-[12px] font-extrabold text-amber-800">🟡 Cần chăm sóc</div>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-lg font-black text-rose-800">{stats.healthRed}</div>
                  <div className="text-[12px] font-extrabold text-rose-700">🔴 Nguy cơ rời</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Hiệu suất nhân sự & Sổ chi tiết giao dịch Gia hạn / Upsell */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Bảng hiệu suất nhân sự */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
            <h3 className="text-base font-black text-slate-900">
              🏆 Đóng Góp Theo Nhân Sự Hậu Mãi
            </h3>
            {stats.staffLeaderboard.length === 0 ? (
              <div className="p-6 text-center text-slate-400 font-semibold text-[14px]">
                Chưa phát sinh giao dịch gia hạn, đóng phiếu Support hoặc nhật ký Marketing trong kỳ này.
              </div>
            ) : (
              <div className="space-y-2">
                {stats.staffLeaderboard.map((st) => (
                  <div
                    key={st.name}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-[13.5px]"
                  >
                    <div>
                      <div className="font-black text-slate-900">👤 {st.name}</div>
                      <div className="text-[12.5px] text-slate-600 font-semibold">
                        Tái ký: <strong>{st.renewalsCount}</strong> • Support xong:{" "}
                        <strong>{st.ticketsResolved}</strong> • Log MKT: <strong>{st.marketingActivities}</strong>
                      </div>
                    </div>
                    {st.renewalRevenue > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-black">
                        +{formatUSD(st.renewalRevenue)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sổ nhật ký giao dịch Gia hạn & Upsell */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">
                🧾 Sổ Nhật Ký Giao Dịch Gia Hạn & Nâng Cấp Gói ({stats.renewalEvents.length})
              </h3>
              <span className="text-[12.5px] font-bold text-slate-500">
                Dùng để đối soát hoa hồng KPI cho Account Manager
              </span>
            </div>

            {stats.renewalEvents.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-slate-500 font-semibold text-[14.5px]">
                Chưa có giao dịch Gia hạn hoặc Nâng cấp gói nào trong kỳ được chọn. Khi AM bấm{" "}
                <strong>🔄 Gia hạn / Đổi gói</strong> trong Tab 4 của tiệm, doanh thu sẽ tự động ghi nhận tại đây.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13.5px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase text-[12px]">
                      <th className="py-2 pr-3 font-extrabold">Ngày</th>
                      <th className="py-2 pr-3 font-extrabold">Tiệm Nail</th>
                      <th className="py-2 pr-3 font-extrabold">Loại / Kỳ</th>
                      <th className="py-2 pr-3 font-extrabold">Gói kỳ mới</th>
                      <th className="py-2 pr-3 font-extrabold">Doanh thu</th>
                      <th className="py-2 font-extrabold">AM chốt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stats.renewalEvents.map((ev) => (
                      <tr key={ev.id} className="hover:bg-sky-50/50">
                        <td className="py-2.5 pr-3 font-semibold text-slate-600 whitespace-nowrap">
                          {formatDateVN(ev.at)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <button
                            type="button"
                            onClick={() => onOpenDrawer(ev.clientId, "am")}
                            className="font-black text-brand-cobalt hover:underline text-left"
                          >
                            {ev.salonName} ({ev.stateCode}) ↗
                          </button>
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          <span
                            className={
                              "px-2 py-0.5 rounded-full text-[12px] font-extrabold " +
                              (ev.type === "upsell"
                                ? "bg-indigo-100 text-indigo-800"
                                : "bg-emerald-100 text-emerald-800")
                            }
                          >
                            {ev.type === "upsell" ? "🚀 Upsell" : "🔄 Tái ký"} • Kỳ #{ev.cycleNumber}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-slate-800">{ev.newPackage}</td>
                        <td className="py-2.5 pr-3 font-black text-emerald-700 whitespace-nowrap">
                          +{formatUSD(ev.amount)}
                        </td>
                        <td className="py-2.5 font-bold text-slate-700 whitespace-nowrap">{ev.actor}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  window.CRMUI.components.QuickTemplatesModal = QuickTemplatesModal;
  window.CRMUI.components.RetentionAnalyticsView = RetentionAnalyticsView;
})();
`, "templates-and-reports.jsx");
