// ==========================================================================
// Simple CRM Post-Sales & Client Success — Modals:
//   1. IntakeDealModal ("+ Tiếp Nhận Deal Mới" + Tự suy Múi giờ + Gói mẫu/Tùy chỉnh + Mở khóa Ngày Bắt đầu/Hết hạn)
//   2. DataBridgeModal ("Import/Export JSON & CSV" + Quản lý 8 Data Mẫu + Đồng bộ Hostinger Online)
// ==========================================================================

window.CRMUI.runJSXModule(String.raw`
(function () {
  const { useState, useEffect, useRef } = window.React;
  const {
    Icon,
    formatUSD,
    toDateInputValue,
    fromDateInputValue,
    formatSalonLocalClock,
    copyTextToClipboard
  } = window.CRMUI;
  const Catalog = window.FulfillmentCatalog;
  const DataService = window.FulfillmentDataService;

  const LS_INTAKE_DRAFT_KEY = "simple_crm_intake_draft_v2";

  // ==================== 1. MODAL "+ TIẾP NHẬN DEAL MỚI" ====================
  function IntakeDealModal({ isOpen, onClose, showToast, onCreated }) {
    const todayYmd = toDateInputValue(new Date().toISOString());
    const defaultPkg = Catalog.SERVICE_PACKAGES[1]; // 50 Reviews Fast-Track

    const buildBlankForm = () => ({
      external_lead_id: "",
      salonName: "",
      ownerName: "",
      mobilePhone: "",
      salonPhone: "",
      tableCount: 14,
      address: "",
      stateCode: "CA",
      preferredLanguage: "Tiếng Việt",
      googleMapsUrl: "",
      salesRep: "Leon",
      salesHandoverNotes: "",
      packageMode: "preset", // "preset" | "custom"
      packageId: defaultPkg.id,
      customPackageName: "",
      trackType: defaultPkg.trackType,
      billingCycle: defaultPkg.billingCycle,
      dealValue: defaultPkg.defaultPrice,
      hasHardware: false,
      paymentStatus: "Đã thanh toán",
      startDateYmd: todayYmd,
      expiresAtYmd: toDateInputValue(
        Catalog.calculateExpiryDateISO(new Date().toISOString(), defaultPkg.billingCycle, defaultPkg.durationDays)
      )
    });

    const [form, setForm] = useState(buildBlankForm);
    const [submitting, setSubmitting] = useState(false);
    const formRef = useRef(form);
    formRef.current = form;

    useEffect(() => {
      if (!isOpen) return;
      try {
        const saved = localStorage.getItem(LS_INTAKE_DRAFT_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && (parsed.salonName || parsed.mobilePhone)) {
            setForm({ ...buildBlankForm(), ...parsed });
          }
        }
      } catch (_) {}

      const unreg = DataService.registerDraftAutoSave(() => {
        try {
          if (formRef.current && (formRef.current.salonName || formRef.current.mobilePhone)) {
            localStorage.setItem(LS_INTAKE_DRAFT_KEY, JSON.stringify(formRef.current));
          }
        } catch (_) {}
      });
      return unreg;
    }, [isOpen]);

    if (!isOpen) return null;

    const tzInfo = Catalog.getTimezoneByState(form.stateCode);
    const localTimeStr = formatSalonLocalClock(tzInfo.tz);

    const handlePhoneBlur = () => {
      const inferred = Catalog.inferStateFromPhone(form.mobilePhone || form.salonPhone);
      if (inferred && (!form.stateCode || form.stateCode === "CA")) {
        setForm((prev) => ({ ...prev, stateCode: inferred }));
      }
    };

    const handleSelectPresetPkg = (pkgId) => {
      if (pkgId === "pkg_custom") {
        setForm((prev) => ({
          ...prev,
          packageMode: "custom",
          packageId: "pkg_custom"
        }));
        return;
      }
      const found = Catalog.SERVICE_PACKAGES.find((p) => p.id === pkgId) || defaultPkg;
      const startIso = fromDateInputValue(form.startDateYmd) || new Date().toISOString();
      const expYmd = toDateInputValue(
        Catalog.calculateExpiryDateISO(startIso, found.billingCycle, found.durationDays)
      );
      setForm((prev) => ({
        ...prev,
        packageMode: "preset",
        packageId: found.id,
        trackType: found.trackType,
        billingCycle: found.billingCycle,
        dealValue: found.defaultPrice,
        hasHardware: found.hasHardware,
        expiresAtYmd: expYmd
      }));
    };

    const handleCycleOrStartChange = (nextStartYmd, nextCycle) => {
      const sIso = fromDateInputValue(nextStartYmd) || new Date().toISOString();
      const nextTrack =
        form.packageMode === "custom"
          ? nextCycle === "Gói lẻ theo tiến độ"
            ? "fast_track"
            : "full_track"
          : form.trackType;
      const expYmd = toDateInputValue(Catalog.calculateExpiryDateISO(sIso, nextCycle));
      setForm((prev) => ({
        ...prev,
        startDateYmd: nextStartYmd,
        billingCycle: nextCycle,
        trackType: nextTrack,
        expiresAtYmd: expYmd
      }));
    };

    const handleSubmit = async (e) => {
      e.preventDefault();
      if (!form.salonName.trim()) {
        showToast("Vui lòng nhập Tên tiệm Nail!", "warning");
        return;
      }
      setSubmitting(true);
      try {
        const chosenPreset = Catalog.SERVICE_PACKAGES.find((p) => p.id === form.packageId);
        const finalPkgName =
          form.packageMode === "custom"
            ? form.customPackageName.trim() || "Gói Dịch Vụ Tùy Chỉnh"
            : chosenPreset
            ? chosenPreset.name
            : "Gói Dịch Vụ";

        const res = await DataService.receiveClosedDeal(
          {
            external_lead_id: form.external_lead_id.trim(),
            salonName: form.salonName.trim(),
            ownerName: form.ownerName.trim() || "Chủ tiệm",
            mobilePhone: form.mobilePhone.trim(),
            phone: form.mobilePhone.trim(),
            salonPhone: form.salonPhone.trim(),
            tableCount: Number(form.tableCount) || 12,
            address: form.address.trim(),
            stateCode: form.stateCode,
            preferredLanguage: form.preferredLanguage,
            googleMapsUrl: form.googleMapsUrl.trim(),
            salesRep: form.salesRep.trim() || "Sale Team",
            salesHandoverNotes: form.salesHandoverNotes.trim(),
            packageId: form.packageMode === "custom" ? "pkg_custom" : form.packageId,
            packageName: finalPkgName,
            customPackageName: finalPkgName,
            trackType: form.trackType,
            billingCycle: form.billingCycle,
            dealValue: Number(form.dealValue) || 0,
            hasHardware: Boolean(form.hasHardware),
            paymentStatus: form.paymentStatus,
            startDate: fromDateInputValue(form.startDateYmd) || new Date().toISOString(),
            expiresAt: fromDateInputValue(form.expiresAtYmd)
          },
          { source: "manual_intake" }
        );

        try { localStorage.removeItem(LS_INTAKE_DRAFT_KEY); } catch (_) {}
        setForm(buildBlankForm());
        showToast(
          res.action === "merged"
            ? "🔄 Đã gộp thông tin vào hồ sơ tiệm có sẵn (chống trùng SĐT/Mã Lead)!"
            : "🎉 Đã tiếp nhận tiệm " + res.client.salonName + " vào Cột 1 (Chờ Kích Hoạt)!",
          "success"
        );
        if (onCreated && res.client) onCreated(res.client);
        onClose();
      } catch (err) {
        showToast("Lỗi tạo hồ sơ: " + (err.message || err), "error");
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4" onClick={onClose}>
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white w-full max-w-3xl max-h-[92vh] rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 bg-gradient-to-r from-sky-50 to-emerald-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-black text-slate-900">+ Tiếp Nhận Deal Mới (Closed Won Intake)</h2>
              <p className="text-[14px] text-slate-600 font-semibold">
                Tự động phân luồng Fast-Track / Full-Track, suy ra múi giờ Mỹ & tính hạn gói linh hoạt
              </p>
            </div>
            <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-slate-200">
              <Icon name="X" size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5 text-[14.5px]">
            {/* Khối 1: Định danh & Liên hệ tiệm Nail */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13.5px] font-black uppercase tracking-wider text-sky-800">
                  1. Định danh & Liên hệ Tiệm Nail tại Mỹ
                </span>
                <span className="text-[13px] font-extrabold px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800">
                  🕒 Giờ hiện tại tại tiệm ({form.stateCode}): {localTimeStr} • {tzInfo.tzShort}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="font-bold text-slate-700 sm:col-span-2">
                  Tên tiệm Nail *
                  <input
                    required
                    value={form.salonName}
                    onChange={(e) => setForm({ ...form, salonName: e.target.value })}
                    placeholder="VD: Luxury Galleria Nails & Spa"
                    className="mt-1 w-full px-3.5 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </label>

                <label className="font-bold text-slate-700">
                  Mã tham chiếu (external_lead_id)
                  <input
                    value={form.external_lead_id}
                    onChange={(e) => setForm({ ...form, external_lead_id: e.target.value })}
                    placeholder="VD: WON-2410"
                    className="mt-1 w-full px-3.5 py-2 rounded-xl border border-slate-300"
                  />
                </label>

                <label className="font-bold text-slate-700">
                  Tên chủ tiệm
                  <input
                    value={form.ownerName}
                    onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                    placeholder="VD: Chị Hương (Tracy)"
                    className="mt-1 w-full px-3.5 py-2 rounded-xl border border-slate-300"
                  />
                </label>

                <label className="font-bold text-slate-700">
                  Số Di động chủ (nhận SMS)
                  <input
                    value={form.mobilePhone}
                    onChange={(e) => setForm({ ...form, mobilePhone: e.target.value })}
                    onBlur={handlePhoneBlur}
                    placeholder="(714) 555-8899"
                    className="mt-1 w-full px-3.5 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </label>

                <label className="font-bold text-slate-700">
                  Số ĐT Bàn tiệm
                  <input
                    value={form.salonPhone}
                    onChange={(e) => setForm({ ...form, salonPhone: e.target.value })}
                    onBlur={handlePhoneBlur}
                    placeholder="(714) 555-8800"
                    className="mt-1 w-full px-3.5 py-2 rounded-xl border border-slate-300"
                  />
                </label>

                <label className="font-bold text-slate-700 sm:col-span-2">
                  Địa chỉ tiệm
                  <input
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="VD: 9540 Bolsa Ave, Westminster"
                    className="mt-1 w-full px-3.5 py-2 rounded-xl border border-slate-300"
                  />
                </label>

                <label className="font-bold text-slate-700">
                  Tiểu bang (Tự suy Múi giờ)
                  <select
                    value={form.stateCode}
                    onChange={(e) => setForm({ ...form, stateCode: e.target.value })}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 font-extrabold"
                  >
                    {Catalog.US_STATES.map((st) => (
                      <option key={st.code} value={st.code}>
                        {st.code} — {st.name} ({st.tzShort.split(" ")[0]})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="font-bold text-slate-700">
                  Ngôn ngữ ưu tiên
                  <select
                    value={form.preferredLanguage}
                    onChange={(e) => setForm({ ...form, preferredLanguage: e.target.value })}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                  >
                    <option value="Tiếng Việt">🇻🇳 Tiếng Việt</option>
                    <option value="Tiếng Anh">🇺🇸 Tiếng Anh</option>
                  </select>
                </label>

                <label className="font-bold text-slate-700 sm:col-span-2">
                  Link Google Maps của tiệm
                  <input
                    value={form.googleMapsUrl}
                    onChange={(e) => setForm({ ...form, googleMapsUrl: e.target.value })}
                    placeholder="https://maps.google.com/..."
                    className="mt-1 w-full px-3.5 py-2 rounded-xl border border-slate-300"
                  />
                </label>
              </div>
            </div>

            {/* Khối 2: Gói dịch vụ, Phân luồng tự động & Thời hạn gói mở khóa 2 chiều */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13.5px] font-black uppercase tracking-wider text-indigo-900">
                  2. Gói Dịch Vụ, Phân Luồng & Thời Hạn Sử Dụng
                </span>
                <span
                  className={
                    "text-[13px] font-extrabold px-3 py-0.5 rounded-full border " +
                    (form.trackType === "fast_track"
                      ? "bg-amber-100 text-amber-800 border-amber-300"
                      : "bg-indigo-100 text-indigo-800 border-indigo-300")
                  }
                >
                  {form.trackType === "fast_track"
                    ? "⚡ Luồng Nhanh (Fast-Track: Có thể bỏ qua Cột 2)"
                    : "🛠️ Luồng Đầy Đủ (Full-Track: Hồ sơ → Setup → Active)"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="font-bold text-slate-700">
                  Chọn Gói mẫu hoặc Tự nhập gói mới
                  <select
                    value={form.packageMode === "custom" ? "pkg_custom" : form.packageId}
                    onChange={(e) => handleSelectPresetPkg(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-extrabold"
                  >
                    {Catalog.SERVICE_PACKAGES.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.trackType === "fast_track" ? "⚡ " : "🛠️ "}
                        {p.name} ({formatUSD(p.defaultPrice)})
                      </option>
                    ))}
                    <option value="pkg_custom">✏️ Tự nhập tên gói / giá mới tùy chỉnh...</option>
                  </select>
                </label>

                <label className="font-bold text-slate-700">
                  Giá trị đơn hàng (USD)
                  <input
                    type="number"
                    min="0"
                    value={form.dealValue}
                    onChange={(e) => setForm({ ...form, dealValue: e.target.value })}
                    className="mt-1 w-full px-3.5 py-2 rounded-xl border border-emerald-400 bg-white font-black text-emerald-800"
                  />
                </label>
              </div>

              {form.packageMode === "custom" && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-white border border-indigo-200">
                  <label className="font-bold text-slate-700 sm:col-span-2">
                    Tên gói dịch vụ tùy chỉnh *
                    <input
                      value={form.customPackageName}
                      onChange={(e) => setForm({ ...form, customPackageName: e.target.value })}
                      placeholder="VD: Combo TikTok + 80 Google Reviews + POS"
                      className="mt-1 w-full px-3 py-1.5 rounded-lg border border-slate-300 font-bold"
                    />
                  </label>
                  <label className="font-bold text-slate-700">
                    Luồng triển khai
                    <select
                      value={form.trackType}
                      onChange={(e) => setForm({ ...form, trackType: e.target.value })}
                      className="mt-1 w-full px-3 py-1.5 rounded-lg border border-slate-300 font-bold"
                    >
                      <option value="fast_track">⚡ Fast-Track (Gói lẻ)</option>
                      <option value="full_track">🛠️ Full-Track (Đầy đủ)</option>
                    </select>
                  </label>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <label className="font-bold text-slate-700">
                  Chu kỳ gói
                  <select
                    value={form.billingCycle}
                    onChange={(e) => handleCycleOrStartChange(form.startDateYmd, e.target.value)}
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
                  Ngày bắt đầu (Mở khóa)
                  <input
                    type="date"
                    value={form.startDateYmd}
                    onChange={(e) => handleCycleOrStartChange(e.target.value, form.billingCycle)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                  />
                </label>

                <label className="font-bold text-sky-800">
                  Ngày hết hạn (Mở khóa)
                  <input
                    type="date"
                    value={form.expiresAtYmd}
                    onChange={(e) => setForm({ ...form, expiresAtYmd: e.target.value })}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-sky-300 bg-white font-bold"
                  />
                </label>

                <label className="font-bold text-slate-700">
                  Thanh toán
                  <select
                    value={form.paymentStatus}
                    onChange={(e) => setForm({ ...form, paymentStatus: e.target.value })}
                    className={
                      "mt-1 w-full px-3 py-2 rounded-xl border font-extrabold " +
                      (form.paymentStatus === "Đã thanh toán"
                        ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                        : "bg-amber-50 border-amber-300 text-amber-800")
                    }
                  >
                    <option value="Đã thanh toán">✓ Đã thanh toán</option>
                    <option value="Chờ thanh toán">⏳ Chờ thanh toán</option>
                  </select>
                </label>
              </div>

              <label className="inline-flex items-center gap-2 text-[14px] font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.hasHardware)}
                  onChange={(e) => setForm({ ...form, hasHardware: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
                <span>📦 Đơn hàng có kèm gửi thiết bị phần cứng (Máy POS, Máy in bill, iPad Check-in, Ấn phẩm)</span>
              </label>
            </div>

            {/* Khối 3: Ghi chú bàn giao từ Sale */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <label className="font-bold text-slate-700">
                Sale bàn giao
                <input
                  value={form.salesRep}
                  onChange={(e) => setForm({ ...form, salesRep: e.target.value })}
                  placeholder="Leon / Sully"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                />
              </label>
              <label className="font-bold text-slate-700 sm:col-span-3">
                Ghi chú bàn giao từ Sale (Tính cách chủ tiệm & cam kết đặc biệt)
                <textarea
                  rows={2}
                  value={form.salesHandoverNotes}
                  onChange={(e) => setForm({ ...form, salesHandoverNotes: e.target.value })}
                  placeholder="Dán tóm tắt yêu cầu đặc biệt lúc chốt đơn để Setup, Marketing và AM nắm rõ..."
                  className="mt-1 w-full px-3.5 py-2 rounded-xl border border-slate-300"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-xl bg-brand-cobalt hover:bg-blue-800 text-white font-black shadow-md"
              >
                {submitting ? "Đang lưu..." : "🚀 Tiếp Nhận Vào Hệ Thống"}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ==================== 2. MODAL IMPORT / EXPORT & QUẢN LÝ DỮ LIỆU ====================
  function DataBridgeModal({ isOpen, onClose, showToast }) {
    const [rawText, setRawText] = useState("");
    const [importing, setImporting] = useState(false);
    const [confirmWipeAll, setConfirmWipeAll] = useState(false);
    const fileInputRef = useRef(null);

    if (!isOpen) return null;

    const status = DataService.getBridgeStatus();

    const handleFileSelect = async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      setImporting(true);
      try {
        const text = await file.text();
        const res = await DataService.importFromText(text, file.name);
        showToast(
          "✅ Đã nhập " + res.created + " tiệm mới, gộp " + res.merged + " tiệm trùng!",
          "success"
        );
        onClose();
      } catch (err) {
        showToast("Lỗi đọc file: " + (err.message || err), "error");
      } finally {
        setImporting(false);
      }
    };

    const handlePasteImport = async () => {
      if (!rawText.trim()) return;
      setImporting(true);
      try {
        const res = await DataService.importFromText(rawText, "pasted.json");
        showToast("✅ Đã nhập " + res.created + " tiệm mới, gộp " + res.merged + " tiệm!", "success");
        setRawText("");
        onClose();
      } catch (err) {
        showToast("Dữ liệu dán không hợp lệ: " + (err.message || err), "error");
      } finally {
        setImporting(false);
      }
    };

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4" onClick={onClose}>
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white w-full max-w-2xl max-h-[90vh] rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-black text-slate-900">Import / Export (JSON & CSV) & Đồng Bộ Online</h2>
              <p className="text-[14px] text-slate-600 font-semibold">
                Trạng thái hiện tại: <strong className="text-emerald-700">{status.onlineSyncLabel}</strong>
              </p>
            </div>
            <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600">
              <Icon name="X" size={18} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-5 text-[14.5px]">
            {/* Sao lưu Export */}
            <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-2.5">
              <div className="font-black text-sky-950">📤 Sao lưu & Xuất danh sách khách hàng</div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    DataService.exportToJSON();
                    showToast("Đã tải xuống bản sao lưu JSON đầy đủ!", "success");
                  }}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold"
                >
                  ⬇️ Xuất File JSON (Full Backup)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    DataService.exportToCSV();
                    showToast("Đã tải xuống bảng Excel CSV!", "success");
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold"
                >
                  📊 Xuất File CSV (Mở bằng Excel)
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await copyTextToClipboard(status.shareableOnlineUrl);
                    showToast("📋 Đã copy đường dẫn CRM Online!", "success");
                  }}
                  className="px-4 py-2 rounded-xl bg-white border border-sky-300 text-sky-800 font-extrabold"
                >
                  🔗 Copy Link Online
                </button>
              </div>
            </div>

            {/* Nhập file Import */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="font-black text-slate-900">
                📥 Nhập danh sách khách Closed Won từ File JSON / CSV (Tự chống trùng SĐT 10 số Mỹ)
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.csv"
                onChange={handleFileSelect}
                className="block w-full text-[14px] file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:font-extrabold file:bg-brand-cobalt file:text-white cursor-pointer"
              />
              <textarea
                rows={3}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Hoặc dán trực tiếp nội dung JSON / CSV vào đây..."
                className="w-full p-3 rounded-xl border border-slate-300 bg-white text-[13.5px]"
              />
              {rawText.trim() && (
                <button
                  type="button"
                  disabled={importing}
                  onClick={handlePasteImport}
                  className="px-4 py-2 rounded-xl bg-brand-cobalt text-white font-extrabold"
                >
                  Nhập dữ liệu đã dán
                </button>
              )}
            </div>

            {/* Quản lý 8 Data Mẫu & Dọn sạch dữ liệu */}
            <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2.5">
              <div className="font-black text-amber-950">🧪 Quản lý Bộ 8 Tiệm Nail Mẫu Kiểm Thử</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await DataService.clearSampleDataOnly();
                    showToast("🧹 Đã gỡ sạch 8 tiệm mẫu (giữ nguyên toàn bộ khách hàng thật)!", "success");
                    onClose();
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold"
                >
                  🧹 Xóa 8 Data Mẫu (Chạy thực tế)
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await DataService.restoreSampleSalons();
                    showToast("✨ Đã nạp lại 8 hồ sơ tiệm Nail mẫu để kiểm thử!", "success");
                    onClose();
                  }}
                  className="px-4 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 font-extrabold"
                >
                  ✨ Nạp lại 8 Tiệm Mẫu
                </button>

                {!confirmWipeAll ? (
                  <button
                    type="button"
                    onClick={() => setConfirmWipeAll(true)}
                    className="px-4 py-2 rounded-xl bg-white border border-rose-300 text-rose-700 font-bold"
                  >
                    🗑️ Xóa sạch toàn bộ
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      await DataService.clearAllClients();
                      setConfirmWipeAll(false);
                      showToast("Đã làm sạch toàn bộ bảng dữ liệu!", "info");
                      onClose();
                    }}
                    className="px-4 py-2 rounded-xl bg-rose-600 text-white font-extrabold"
                  >
                    Xác nhận xóa trắng 100%
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  window.CRMUI.components.IntakeDealModal = IntakeDealModal;
  window.CRMUI.components.DataBridgeModal = DataBridgeModal;
})();
`, "modals.jsx");
