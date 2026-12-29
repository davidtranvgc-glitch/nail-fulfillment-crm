// ==========================================================================
// Simple CRM — Modals Module (React 18 JSX • +30% Typography • 10s Auto-Save)
// 1. IntakeDealModal: "+ Tiếp Nhận Deal Mới" (Tự lưu nháp mỗi 10s chống mất chữ đang gõ)
// 2. DataBridgeModal: Đồng bộ Online 2 chiều với CRM Sale Cold Call & Import/Export
// ==========================================================================

window.CRMUI.runJSXModule(String.raw`
(function () {
  const { useState, useEffect, useRef } = window.React;
  const { Icon, formatUSD, copyTextToClipboard } = window.CRMUI;
  const Catalog = window.FulfillmentCatalog;
  const DataService = window.FulfillmentDataService;

  const LS_INTAKE_DRAFT_KEY = "simple_crm_intake_form_draft_v1";

  function readIntakeDraft() {
    try {
      const raw = localStorage.getItem(LS_INTAKE_DRAFT_KEY);
      if (raw) return JSON.parse(raw) || null;
    } catch (_) {}
    return null;
  }

  // ========================================================================
  // 1. MODAL "+ TIẾP NHẬN DEAL MỚI" (15-SECOND INTAKE MODAL + DRAFT AUTO-SAVE)
  // ========================================================================
  function IntakeDealModal({ isOpen, onClose, onCreated, showToast }) {
    const defaultPkg = Catalog.SERVICE_PACKAGES[1];
    const savedDraft = readIntakeDraft();

    const [salonName, setSalonName] = useState((savedDraft && savedDraft.salonName) || "");
    const [ownerName, setOwnerName] = useState((savedDraft && savedDraft.ownerName) || "");
    const [phone, setPhone] = useState((savedDraft && savedDraft.phone) || "");
    const [email, setEmail] = useState((savedDraft && savedDraft.email) || "");
    const [tableCount, setTableCount] = useState((savedDraft && savedDraft.tableCount) || "12");
    const [address, setAddress] = useState((savedDraft && savedDraft.address) || "");
    const [stateCode, setStateCode] = useState((savedDraft && savedDraft.stateCode) || "");
    const [preferredLanguage, setPreferredLanguage] = useState((savedDraft && savedDraft.preferredLanguage) || "Tiếng Việt");
    const [googleMapsUrl, setGoogleMapsUrl] = useState((savedDraft && savedDraft.googleMapsUrl) || "");
    const [salesRep, setSalesRep] = useState((savedDraft && savedDraft.salesRep) || "Leon");
    const [salesHandoverNotes, setSalesHandoverNotes] = useState((savedDraft && savedDraft.salesHandoverNotes) || "");
    const [selectedPkgId, setSelectedPkgId] = useState((savedDraft && savedDraft.selectedPkgId) || defaultPkg.id);
    const [customPkgName, setCustomPkgName] = useState((savedDraft && savedDraft.customPkgName) || defaultPkg.name);
    const [dealValue, setDealValue] = useState((savedDraft && savedDraft.dealValue) || String(defaultPkg.defaultPrice));
    const [billingCycle, setBillingCycle] = useState((savedDraft && savedDraft.billingCycle) || defaultPkg.billingCycle);
    const [paymentStatus, setPaymentStatus] = useState((savedDraft && savedDraft.paymentStatus) || "Đã thanh toán");
    const [externalLeadId, setExternalLeadId] = useState((savedDraft && savedDraft.externalLeadId) || "");
    const [submitting, setSubmitting] = useState(false);
    const [draftSavedTime, setDraftSavedTime] = useState("");

    const draftRef = useRef({});
    draftRef.current = {
      salonName,
      ownerName,
      phone,
      email,
      tableCount,
      address,
      stateCode,
      preferredLanguage,
      googleMapsUrl,
      salesRep,
      salesHandoverNotes,
      selectedPkgId,
      customPkgName,
      dealValue,
      billingCycle,
      paymentStatus,
      externalLeadId
    };

    const clearFormAndDraft = () => {
      try {
        localStorage.removeItem(LS_INTAKE_DRAFT_KEY);
      } catch (_) {}
      setSalonName("");
      setOwnerName("");
      setPhone("");
      setEmail("");
      setTableCount("12");
      setAddress("");
      setStateCode("");
      setPreferredLanguage("Tiếng Việt");
      setGoogleMapsUrl("");
      setSalesRep("Leon");
      setSalesHandoverNotes("");
      setSelectedPkgId(defaultPkg.id);
      setCustomPkgName(defaultPkg.name);
      setDealValue(String(defaultPkg.defaultPrice));
      setBillingCycle(defaultPkg.billingCycle);
      setPaymentStatus("Đã thanh toán");
      setExternalLeadId("");
      setDraftSavedTime("");
    };

    // Đăng ký vào chu kỳ Auto-Save 10s/lần của hệ thống khi Modal đang mở
    useEffect(() => {
      if (!isOpen) return;
      const persistDraft = () => {
        const cur = draftRef.current;
        const hasAnyInput = Boolean(
          (cur.salonName && cur.salonName.trim()) ||
          (cur.ownerName && cur.ownerName.trim()) ||
          (cur.phone && cur.phone.trim()) ||
          (cur.salesHandoverNotes && cur.salesHandoverNotes.trim())
        );
        if (hasAnyInput) {
          try {
            localStorage.setItem(LS_INTAKE_DRAFT_KEY, JSON.stringify(cur));
            setDraftSavedTime(
              new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
            );
          } catch (_) {}
        }
      };

      const unreg = DataService.registerDraftAutoSave(persistDraft);
      const onKey = (e) => {
        if (e.key === "Escape") {
          persistDraft();
          onClose();
        }
      };
      window.addEventListener("keydown", onKey);
      return () => {
        persistDraft();
        unreg();
        window.removeEventListener("keydown", onKey);
      };
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const handlePhoneChange = (val) => {
      setPhone(val);
      const inferred = Catalog.inferStateFromPhone(val);
      if (inferred && !stateCode) {
        setStateCode(inferred);
      }
    };

    const handlePickPackage = (pkg) => {
      setSelectedPkgId(pkg.id);
      setCustomPkgName(pkg.name);
      setDealValue(String(pkg.defaultPrice));
      setBillingCycle(pkg.billingCycle);
    };

    const liveTrackPreview = Catalog.matchPackageAndTrack(
      customPkgName || selectedPkgId,
      billingCycle
    );
    const previewTasks = Catalog.buildTasksForPackage(
      liveTrackPreview.packageId,
      liveTrackPreview.trackType,
      liveTrackPreview.hasHardware
    );

    const hasDraftContent = Boolean(salonName || ownerName || phone || salesHandoverNotes);

    const handleSubmit = async (e) => {
      e.preventDefault();
      if (!salonName.trim()) {
        showToast("Vui lòng nhập Tên tiệm Nail!", "warning");
        return;
      }
      if (!phone.trim()) {
        showToast("Vui lòng nhập Số di động chủ tiệm để làm khóa chống trùng!", "warning");
        return;
      }

      setSubmitting(true);
      try {
        const result = await DataService.receiveClosedDeal(
          {
            external_lead_id: externalLeadId.trim(),
            salonName: salonName.trim(),
            ownerName: ownerName.trim() || "Chủ tiệm",
            phone: phone.trim(),
            email: email.trim(),
            tableCount: Number(tableCount) || 10,
            address: address.trim(),
            stateCode: stateCode.trim().toUpperCase(),
            preferredLanguage,
            googleMapsUrl: googleMapsUrl.trim(),
            salesRep: salesRep.trim() || "Leon",
            salesHandoverNotes: salesHandoverNotes.trim(),
            packageId: selectedPkgId === "custom" ? undefined : selectedPkgId,
            packageName: customPkgName.trim(),
            dealValue: Number(dealValue) || 0,
            billingCycle,
            paymentStatus
          },
          { source: "manual_intake" }
        );

        if (result.action === "merged") {
          showToast(
            "🔄 SĐT đã tồn tại — Hệ thống đã gộp thông tin mới vào hồ sơ " + result.client.salonName,
            "info"
          );
        } else {
          showToast(
            "🎉 Đã tiếp nhận " +
              result.client.salonName +
              " vào Cột 1 (" +
              (result.client.trackType === "fast_track" ? "⚡ Fast-Track" : "🛠️ Full-Track") +
              ")!",
            "success"
          );
        }

        clearFormAndDraft();
        if (onCreated) onCreated(result.client, result.action);
        onClose();
      } catch (err) {
        showToast("Lỗi khi lưu hồ sơ: " + err.message, "error");
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
        onClick={onClose}
      >
        <div
          className="modal-pop-in bg-white border border-sky-100 rounded-3xl shadow-2xl w-full max-w-5xl overflow-hidden my-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="bg-gradient-to-r from-sky-50 via-cyan-50/70 to-indigo-50 px-6 py-4 border-b border-sky-100 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-cobalt to-brand-aqua text-white flex items-center justify-center shadow-md">
                <Icon name="Sparkles" size={20} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Tiếp Nhận Deal Mới (Closed Won)
                  </h2>
                  <span className="text-xs font-bold px-3 py-0.5 rounded-full bg-teal-100 text-teal-800 border border-teal-200">
                    Tự lưu nháp 10s/lần
                  </span>
                  {draftSavedTime && (
                    <span className="text-[14.5px] font-bold text-emerald-700">
                      • Đã lưu nháp lúc {draftSavedTime}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  Nhập khách mới hoặc để hệ thống tự kéo đơn chốt từ CRM Sale Cold Call
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {hasDraftContent && (
                <button
                  type="button"
                  onClick={clearFormAndDraft}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 text-xs font-bold transition"
                >
                  Xóa nháp
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-10 h-10 rounded-xl bg-white/80 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 flex items-center justify-center transition"
              >
                <Icon name="X" size={18} />
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 max-h-[84vh] overflow-y-auto space-y-5">
            <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-sky-700 flex items-center gap-1.5">
                  <Icon name="Store" size={14} /> 1. Thông tin Tiệm Nail &amp; Chủ tiệm
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[14.5px] text-slate-500 font-semibold">Mã Lead Sale (tùy chọn):</span>
                  <input
                    type="text"
                    value={externalLeadId}
                    onChange={(e) => setExternalLeadId(e.target.value)}
                    placeholder="VD: L00125"
                    className="w-36 text-xs px-3 py-1 rounded-lg bg-white border border-slate-200 focus:border-sky-400 focus:outline-none font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tên tiệm Nail <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={salonName}
                    onChange={(e) => setSalonName(e.target.value)}
                    placeholder="VD: Royal Nails & Spa"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white border border-slate-200 focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus:outline-none font-bold text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tên chủ tiệm <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="VD: Chị Mai / Anh Tuấn"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white border border-slate-200 focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus:outline-none font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    SĐT di động chủ (SMS - Chống trùng) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    onBlur={() => {
                      if (Catalog.normalizeUSPhone(phone).length === 10) {
                        setPhone(Catalog.formatUSPhone(phone));
                      }
                    }}
                    placeholder="VD: (713) 555-0188"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white border border-slate-200 focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus:outline-none font-bold text-brand-cobalt"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3.5">
                <div className="col-span-1">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Số bàn</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={tableCount}
                    onChange={(e) => setTableCount(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-xl bg-white border border-slate-200 focus:border-sky-500 focus:outline-none font-semibold"
                  />
                </div>

                <div className="col-span-1">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Bang (US)</label>
                  <input
                    type="text"
                    maxLength={2}
                    value={stateCode}
                    onChange={(e) => setStateCode(e.target.value.toUpperCase())}
                    placeholder="TX / CA"
                    className="w-full px-3 py-2.5 text-sm rounded-xl bg-white border border-slate-200 focus:border-sky-500 focus:outline-none font-bold uppercase"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Địa chỉ / Thành phố</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="VD: Bellaire Blvd, Houston, TX"
                    className="w-full px-3 py-2.5 text-sm rounded-xl bg-white border border-slate-200 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Ngôn ngữ ưu tiên</label>
                  <select
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-xl bg-white border border-slate-200 focus:border-sky-500 focus:outline-none font-semibold"
                  >
                    <option value="Tiếng Việt">🇻🇳 Tiếng Việt</option>
                    <option value="Tiếng Anh">🇺🇸 Tiếng Anh (English)</option>
                    <option value="Song ngữ Việt-Anh">🌐 Song ngữ Việt - Anh</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    📍 Link Google Maps của tiệm
                  </label>
                  <input
                    type="url"
                    value={googleMapsUrl}
                    onChange={(e) => setGoogleMapsUrl(e.target.value)}
                    placeholder="https://maps.google.com/?q=..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white border border-slate-200 focus:border-sky-500 focus:outline-none text-sky-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ✉️ Email chủ tiệm (Nhận Invoice / Báo cáo)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="VD: owner@gmail.com"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white border border-slate-200 focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="bg-indigo-50/45 border border-indigo-100 rounded-2xl p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-700 flex items-center gap-1.5">
                  <Icon name="PackageCheck" size={14} /> 2. Gói dịch vụ &amp; Phân luồng tự động
                </span>

                <div className="flex items-center gap-2">
                  {liveTrackPreview.trackType === "fast_track" ? (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold px-3 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                      <Icon name="Zap" size={13} /> Tự động gắn: LUỒNG NHANH (Fast-Track) • {previewTasks.length} việc
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold px-3 py-1 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-300">
                      <Icon name="Wrench" size={13} /> Tự động gắn: LUỒNG ĐẦY ĐỦ (Full-Track) • {previewTasks.length} việc
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {Catalog.SERVICE_PACKAGES.map((pkg) => {
                  const active = selectedPkgId === pkg.id && customPkgName === pkg.name;
                  const isFast = pkg.trackType === "fast_track";
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => handlePickPackage(pkg)}
                      className={[
                        "text-xs font-bold px-3 py-1.5 rounded-xl border transition flex items-center gap-1.5",
                        active
                          ? "bg-brand-cobalt text-white border-brand-cobalt shadow-xs"
                          : isFast
                          ? "bg-white hover:bg-amber-50 text-slate-700 border-amber-200"
                          : "bg-white hover:bg-indigo-50 text-slate-700 border-indigo-200"
                      ].join(" ")}
                    >
                      <span>{isFast ? "⚡" : "🛠️"}</span>
                      <span>{pkg.shortName}</span>
                      <span className={active ? "text-sky-200" : "text-slate-400"}>
                        ({formatUSD(pkg.defaultPrice)})
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-5">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tên gói dịch vụ chốt</label>
                  <input
                    type="text"
                    required
                    value={customPkgName}
                    onChange={(e) => {
                      setCustomPkgName(e.target.value);
                      setSelectedPkgId("custom");
                    }}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white border border-slate-200 focus:border-indigo-500 focus:outline-none font-bold"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Giá trị đơn ($)</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-extrabold text-emerald-600">$</span>
                    <input
                      type="number"
                      min="0"
                      required
                      value={dealValue}
                      onChange={(e) => setDealValue(e.target.value)}
                      className="w-full pl-7 pr-2.5 py-2.5 text-sm rounded-xl bg-white border border-slate-200 focus:border-indigo-500 focus:outline-none font-extrabold text-emerald-700"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Chu kỳ gói</label>
                  <select
                    value={billingCycle}
                    onChange={(e) => setBillingCycle(e.target.value)}
                    className="w-full px-2.5 py-2.5 text-sm rounded-xl bg-white border border-slate-200 focus:border-indigo-500 focus:outline-none font-bold"
                  >
                    {Catalog.BILLING_CYCLES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.value}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Trạng thái thanh toán</label>
                  <div className="grid grid-cols-2 gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setPaymentStatus("Đã thanh toán")}
                      className={[
                        "text-xs font-extrabold py-1.5 rounded-lg transition",
                        paymentStatus === "Đã thanh toán"
                          ? "bg-emerald-500 text-white shadow-xs"
                          : "text-slate-500 hover:bg-slate-50"
                      ].join(" ")}
                    >
                      ✓ Đã TT
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentStatus("Chờ thanh toán")}
                      className={[
                        "text-xs font-extrabold py-1.5 rounded-lg transition",
                        paymentStatus === "Chờ thanh toán"
                          ? "bg-amber-500 text-white shadow-xs"
                          : "text-slate-500 hover:bg-slate-50"
                      ].join(" ")}
                    >
                      ⏳ Chờ TT
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-amber-50/60 border border-amber-200/80 rounded-2xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-extrabold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                  <Icon name="FileSignature" size={14} /> 3. Ghi chú bàn giao gốc từ Sale (Sales Handover Notes)
                </label>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-amber-800">Sale chốt:</span>
                  {["Leon", "Sully"].map((rep) => (
                    <button
                      key={rep}
                      type="button"
                      onClick={() => setSalesRep(rep)}
                      className={[
                        "text-xs font-bold px-3 py-0.5 rounded-full border transition",
                        salesRep === rep
                          ? "bg-amber-600 text-white border-amber-600"
                          : "bg-white text-amber-800 border-amber-300 hover:bg-amber-100"
                      ].join(" ")}
                    >
                      {rep}
                    </button>
                  ))}
                  <input
                    type="text"
                    value={salesRep}
                    onChange={(e) => setSalesRep(e.target.value)}
                    className="w-28 text-xs px-2.5 py-0.5 rounded-lg bg-white border border-amber-300 font-bold text-slate-700"
                    placeholder="Tên Sale"
                  />
                </div>
              </div>
              <textarea
                rows={3}
                value={salesHandoverNotes}
                onChange={(e) => setSalesHandoverNotes(e.target.value)}
                placeholder="Dán tóm tắt tính cách chủ tiệm, khung giờ tiện liên hệ & các cam kết đặc biệt lúc chốt sale..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white border border-amber-200 focus:border-amber-500 focus:outline-none text-slate-700"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="text-xs text-slate-500 font-medium">
                Đơn mới đổ vào <strong>Cột 1: Chờ Kích Hoạt</strong> • Hệ thống tự lưu 10 giây/lần.
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 transition"
                >
                  Đóng (Giữ nháp)
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl text-sm font-extrabold text-white bg-gradient-to-r from-brand-cobalt to-brand-azure hover:opacity-95 shadow-md flex items-center gap-2 transition"
                >
                  <Icon name="CheckCircle2" size={17} />
                  <span>{submitting ? "Đang tiếp nhận..." : "Tiếp Nhận Vào Bảng Vận Hành"}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ========================================================================
  // 2. MODAL ĐỒNG BỘ ONLINE 2 CHIỀU VỚI COLD CALL CRM & IMPORT / EXPORT
  // ========================================================================
  function DataBridgeModal({ isOpen, onClose, initialTab = "bridge", onSyncColdCallNow, showToast }) {
    const [tab, setTab] = useState(initialTab);
    const [onlyClosedWon, setOnlyClosedWon] = useState(true);
    const [duplicateStrategy, setDuplicateStrategy] = useState("merge");
    const [importSummary, setImportSummary] = useState(null);
    const [confirmClearAll, setConfirmClearAll] = useState(false);
    const fileInputRef = useRef(null);

    const bridgeState = DataService.getBridgeStatus();
    const autoSaveInfo = DataService.getAutoSaveState();
    const [firebaseDbUrl, setFirebaseDbUrl] = useState(bridgeState.config.firebaseDbUrl || "");
    const [firebaseRoom, setFirebaseRoom] = useState(bridgeState.config.firebaseRoom || "nailflow-7445-main");
    const [relayServerUrl, setRelayServerUrl] = useState(
      bridgeState.activeServerBase || bridgeState.config.relayServerUrl || ""
    );
    const [autoBroadcast, setAutoBroadcast] = useState(
      bridgeState.config.autoAcceptColdCallBroadcast !== false
    );
    const [autoReverse, setAutoReverse] = useState(
      bridgeState.config.autoReverseSyncToSale !== false
    );

    useEffect(() => {
      if (isOpen) {
        const latest = DataService.getBridgeStatus();
        setFirebaseDbUrl(latest.config.firebaseDbUrl || "");
        setFirebaseRoom(latest.config.firebaseRoom || "nailflow-7445-main");
        setRelayServerUrl(latest.activeServerBase || latest.config.relayServerUrl || "");
        setAutoBroadcast(latest.config.autoAcceptColdCallBroadcast !== false);
        setAutoReverse(latest.config.autoReverseSyncToSale !== false);
        setTab(initialTab || "bridge");
        setImportSummary(null);
        setConfirmClearAll(false);
      }
    }, [isOpen, initialTab]);

    if (!isOpen) return null;

    const handleFilePicked = async (file) => {
      if (!file) return;
      try {
        const text = await file.text();
        const res = await DataService.importFromText(text, file.name, {
          onlyClosedWon,
          duplicateStrategy
        });
        setImportSummary({ fileName: file.name, ...res });
        showToast(
          "📥 Đã xử lý " +
            res.totalRead +
            " dòng: Thêm mới " +
            res.created +
            ", Gộp cập nhật " +
            res.merged +
            ", Bỏ qua " +
            res.skipped,
          "success"
        );
      } catch (err) {
        showToast("Không đọc được file: " + err.message, "error");
      }
    };

    const handleSaveBridge = (e) => {
      e.preventDefault();
      DataService.saveBridgeConfig({
        provider: firebaseDbUrl.trim() ? "firebase" : "online_relay",
        firebaseDbUrl: firebaseDbUrl.trim(),
        firebaseRoom: firebaseRoom.trim() || "nailflow-7445-main",
        relayServerUrl: relayServerUrl.trim(),
        autoAcceptColdCallBroadcast: autoBroadcast,
        autoReverseSyncToSale: autoReverse
      });
      showToast(
        "✅ Đã lưu & kích hoạt đồng bộ dữ liệu trực tuyến đa trình duyệt!",
        "success"
      );
    };

    const handleDisconnectCloud = () => {
      setFirebaseDbUrl("");
      DataService.saveBridgeConfig({
        provider: "local_bridge",
        firebaseDbUrl: ""
      });
      showToast("Đã ngắt phòng Firebase, chuyển về chế độ đồng bộ trình duyệt / Local.", "info");
    };

    const shareUrl = DataService.getShareableOnlineUrl();
    const coldCallUrl = DataService.getColdCallAppUrl();
    const lastSavedClock = autoSaveInfo.lastAutoSavedAt
      ? new Date(autoSaveInfo.lastAutoSavedAt).toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit"
        })
      : "—";

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
        onClick={onClose}
      >
        <div
          className="modal-pop-in bg-white border border-sky-100 rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden my-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="bg-gradient-to-r from-slate-50 via-sky-50/70 to-teal-50/60 px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-sky-100 text-brand-cobalt flex items-center justify-center border border-sky-200">
                <Icon name="Globe" size={20} />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Đồng Bộ Online 2 Chiều &amp; Sao Lưu Tự Động
                </h2>
                <p className="text-xs text-slate-500 font-medium">
                  Auto-Save 10 giây/lần • Đồng bộ trực tiếp với Simple CRM Sale Cold Call
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 rounded-xl bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 flex items-center justify-center"
            >
              <Icon name="X" size={18} />
            </button>
          </div>

          <div className="px-6 pt-3 bg-slate-50/70 border-b border-slate-200 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTab("bridge")}
              className={[
                "px-4 py-2.5 text-xs font-extrabold rounded-t-xl border-b-2 transition flex items-center gap-1.5",
                tab === "bridge"
                  ? "bg-white text-teal-700 border-teal-500"
                  : "text-slate-500 border-transparent hover:text-slate-800"
              ].join(" ")}
            >
              <Icon name="RefreshCw" size={14} /> Đồng Bộ Online &amp; Nối CRM Sale Cold Call
            </button>
            <button
              type="button"
              onClick={() => setTab("io")}
              className={[
                "px-4 py-2.5 text-xs font-extrabold rounded-t-xl border-b-2 transition flex items-center gap-1.5",
                tab === "io"
                  ? "bg-white text-brand-cobalt border-brand-cobalt"
                  : "text-slate-500 border-transparent hover:text-slate-800"
              ].join(" ")}
            >
              <Icon name="ArrowLeftRight" size={14} /> Import / Export (JSON &amp; CSV)
            </button>
          </div>

          <div className="p-6 max-h-[78vh] overflow-y-auto">
            {tab === "bridge" ? (
              <div className="space-y-5">
                <div className="bg-gradient-to-r from-teal-50/80 to-sky-50/80 border border-teal-200 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-extrabold text-teal-950 flex items-center gap-2">
                      <Icon name="Zap" size={16} className="text-teal-600" />
                      <span>Cầu nối 2 chiều tự động với Simple CRM Cold Call</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSyncColdCallNow();
                        }}
                        className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs"
                      >
                        <Icon name="RefreshCw" size={13} /> Kéo toàn bộ khách Đã Chốt từ Sale
                      </button>
                      <a
                        href={coldCallUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 rounded-xl bg-white hover:bg-sky-50 text-brand-cobalt border border-sky-200 text-xs font-extrabold flex items-center gap-1.5"
                      >
                        <Icon name="ExternalLink" size={13} /> Mở CRM Sale Cold Call
                      </a>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="bg-white/90 rounded-xl p-3 border border-teal-100">
                      <div className="font-extrabold text-teal-800 mb-1">1. Chiều Sale → Vận Hành (0 giây nhập lại)</div>
                      <p className="text-slate-600 leading-relaxed">
                        Khi Sale bấm <strong>Chốt Thành Công</strong> bên Cold Call, toàn bộ Tên tiệm, Chủ tiệm, SĐT, Email, Gói chốt, Lịch sử gọi &amp; Quick Tags tự đổ thẳng sang <strong>Cột 1</strong> và tự sinh Checklist.
                      </p>
                    </div>
                    <div className="bg-white/90 rounded-xl p-3 border border-sky-100">
                      <div className="font-extrabold text-brand-cobalt mb-1">2. Chiều Vận Hành → Ngược về Sale</div>
                      <p className="text-slate-600 leading-relaxed">
                        Khi Vận Hành xác nhận tiền về, gửi máy POS, tăng sao Maps hoặc <strong>Upsell nâng gói</strong>, trạng thái &amp; doanh số mới tự cập nhật ngược sang thẻ khách bên CRM Sale.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-sky-50/60 border border-sky-200 rounded-2xl p-4 space-y-2.5">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-sky-800 flex items-center gap-1.5">
                    <Icon name="Share2" size={14} /> Đường Link Online Chia Sẻ Cho Team (GitHub Pages)
                  </div>
                  <div className="flex flex-wrap sm:flex-nowrap gap-2">
                    <input
                      type="text"
                      readOnly
                      value={shareUrl}
                      className="flex-1 px-3.5 py-2 text-xs font-bold text-brand-cobalt bg-white border border-sky-200 rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await copyTextToClipboard(shareUrl);
                        showToast("📋 Đã copy đường link Online của CRM Vận Hành!", "success");
                      }}
                      className="px-4 py-2 rounded-xl bg-brand-cobalt hover:opacity-95 text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0"
                    >
                      <Icon name="Copy" size={13} /> Copy Link Online
                    </button>
                  </div>
                </div>

                <form onSubmit={handleSaveBridge} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      ☁️ Kênh Đồng Bộ Đa Máy Tính / Trình Duyệt Mới
                    </div>
                    <span
                      className={[
                        "text-[14.5px] font-extrabold px-2.5 py-0.5 rounded-full border",
                        bridgeState.onlineSyncState === "online" || bridgeState.firebaseConnected
                          ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                          : "bg-orange-100 text-orange-800 border-orange-300"
                      ].join(" ")}
                    >
                      {bridgeState.onlineSyncState === "online" || bridgeState.firebaseConnected
                        ? "🟢 Đã nối Online (" + (bridgeState.activeServerBase || "Firebase Cloud") + ")"
                        : "🟠 Chưa tìm thấy Server Online"}
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Cổng HTTPS Relay Server (Tự động lấy từ Tao-Link-Online-Chia-Se.bat trên GitHub)
                    </label>
                    <input
                      type="url"
                      value={relayServerUrl}
                      onChange={(e) => setRelayServerUrl(e.target.value)}
                      placeholder="Tự động nhận diện https://xxxx.trycloudflare.com hoặc http://127.0.0.1:8895"
                      className="w-full px-3.5 py-2 text-xs font-semibold rounded-xl bg-white border border-slate-200 focus:border-sky-500 focus:outline-none text-teal-800"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Firebase Realtime Database URL (Dán cùng URL với bên CRM Sale Cold Call)
                      </label>
                      <input
                        type="url"
                        value={firebaseDbUrl}
                        onChange={(e) => setFirebaseDbUrl(e.target.value)}
                        placeholder="VD: https://ten-du-an-default-rtdb.firebaseio.com"
                        className="w-full px-3.5 py-2 text-xs font-semibold rounded-xl bg-white border border-slate-200 focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Mã Phòng Chung (Room)
                      </label>
                      <input
                        type="text"
                        value={firebaseRoom}
                        onChange={(e) => setFirebaseRoom(e.target.value)}
                        placeholder="nailflow-7445-main"
                        className="w-full px-3.5 py-2 text-xs font-bold rounded-xl bg-white border border-slate-200 focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex items-center gap-2 bg-white px-3 py-2.5 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoBroadcast}
                        onChange={(e) => setAutoBroadcast(e.target.checked)}
                        className="w-4 h-4"
                      />
                      <span className="text-xs font-bold text-slate-700">
                        Tự động nhận đơn chốt từ CRM Sale
                      </span>
                    </label>

                    <label className="flex items-center gap-2 bg-white px-3 py-2.5 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoReverse}
                        onChange={(e) => setAutoReverse(e.target.checked)}
                        className="w-4 h-4"
                      />
                      <span className="text-xs font-bold text-slate-700">
                        Đồng bộ ngược tiến độ &amp; Upsell về CRM Sale
                      </span>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="text-xs text-emerald-700 font-bold flex items-center gap-1.5">
                      <Icon name="CheckCircle2" size={14} />
                      <span>Tự động lưu 10 giây/lần đang hoạt động (Lưu gần nhất: {lastSavedClock})</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {bridgeState.config.firebaseDbUrl && (
                        <button
                          type="button"
                          onClick={handleDisconnectCloud}
                          className="px-3.5 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-bold"
                        >
                          Ngắt phòng Cloud
                        </button>
                      )}
                      <button
                        type="submit"
                        className="px-5 py-2 rounded-xl bg-brand-cobalt text-white text-xs font-extrabold hover:opacity-95 shadow-xs"
                      >
                        Lưu &amp; Kích Hoạt Đồng Bộ
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="bg-sky-50/50 border border-sky-200/80 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                      <Icon name="Upload" size={16} className="text-sky-600" />
                      Nhập danh sách khách Closed Won (JSON hoặc CSV)
                    </h3>
                    <span className="text-[14.5px] font-bold px-2.5 py-0.5 rounded-full bg-white text-sky-700 border border-sky-200">
                      Tương thích Simple CRM Cold Call
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="flex items-start gap-2 bg-white p-3 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={onlyClosedWon}
                        onChange={(e) => setOnlyClosedWon(e.target.checked)}
                        className="mt-1 w-4 h-4 rounded text-brand-cobalt"
                      />
                      <span className="text-slate-700 font-semibold">
                        Tự lọc riêng khách <strong>Chốt Thành Công (Closed Won)</strong> nếu nhập từ file CSV tổng của App Cold Call
                      </span>
                    </label>

                    <div className="bg-white p-3 rounded-xl border border-slate-200">
                      <div className="font-bold text-slate-700 mb-1">Khi gặp trùng SĐT 10 số Mỹ:</div>
                      <select
                        value={duplicateStrategy}
                        onChange={(e) => setDuplicateStrategy(e.target.value)}
                        className="w-full text-xs font-bold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
                      >
                        <option value="merge">🔄 Gộp &amp; bổ sung ghi chú mới (Giữ tiến độ cũ)</option>
                        <option value="skip">⏭️ Bỏ qua khách đã có trong hệ thống</option>
                      </select>
                    </div>
                  </div>

                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                        handleFilePicked(e.dataTransfer.files[0]);
                      }
                    }}
                    onClick={() => fileInputRef.current && fileInputRef.current.click()}
                    className="border-2 border-dashed border-sky-300 hover:border-brand-azure bg-white hover:bg-sky-50/40 rounded-2xl p-6 text-center cursor-pointer transition"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,.csv"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          handleFilePicked(e.target.files[0]);
                          e.target.value = "";
                        }
                      }}
                    />
                    <div className="w-12 h-12 rounded-2xl bg-sky-100 text-sky-600 flex items-center justify-center mx-auto mb-2">
                      <Icon name="FileUp" size={22} />
                    </div>
                    <div className="text-sm font-extrabold text-slate-800">
                      Kéo thả file .CSV hoặc .JSON vào đây, hoặc bấm để chọn file
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Tự động nhận diện cột SĐT, Tên tiệm, Chủ tiệm, Email, Gói chốt, Giá trị HĐ &amp; Ghi chú Sale
                    </div>
                  </div>

                  {importSummary && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900 font-semibold">
                      ✅ File <strong>{importSummary.fileName}</strong>: Đọc {importSummary.totalRead} dòng → Tạo mới{" "}
                      <strong>{importSummary.created}</strong>, Gộp <strong>{importSummary.merged}</strong>, Bỏ qua{" "}
                      <strong>{importSummary.skipped}</strong>.
                    </div>
                  )}
                </div>

                <div className="bg-emerald-50/40 border border-emerald-200/80 rounded-2xl p-4 space-y-3">
                  <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                    <Icon name="Download" size={16} className="text-emerald-600" />
                    Sao lưu &amp; Xuất báo cáo dữ liệu vận hành
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (DataService.getClients().length === 0) {
                          showToast("Bảng hiện chưa có hồ sơ nào để xuất!", "warning");
                          return;
                        }
                        DataService.exportToJSON();
                        showToast("📤 Đã tải xuống bản sao lưu JSON đầy đủ!", "success");
                      }}
                      className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 font-extrabold text-xs shadow-2xs transition"
                    >
                      <Icon name="FileJson" size={16} />
                      Xuất Full Backup (.JSON)
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (DataService.getClients().length === 0) {
                          showToast("Bảng hiện chưa có hồ sơ nào để xuất!", "warning");
                          return;
                        }
                        DataService.exportToCSV();
                        showToast("📊 Đã xuất file Excel .CSV chuẩn tiếng Việt!", "success");
                      }}
                      className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-xs transition"
                    >
                      <Icon name="FileSpreadsheet" size={16} />
                      Xuất Bảng Tổng Hợp Mở Excel (.CSV)
                    </button>
                  </div>
                </div>

                {/* Quản trị làm sạch bảng dữ liệu */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold text-slate-700">
                      Làm sạch bảng vận hành
                    </div>
                    <div className="text-[14.5px] text-slate-500">
                      Xóa toàn bộ các thẻ khách hàng hiện có trên bảng (hãy xuất Backup JSON trước khi xóa nếu cần lưu trữ).
                    </div>
                  </div>
                  {!confirmClearAll ? (
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(true)}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 transition"
                    >
                      🗑️ Xóa sạch toàn bộ dữ liệu
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await DataService.clearAllClients();
                          setConfirmClearAll(false);
                          showToast("🗑️ Đã xóa sạch toàn bộ dữ liệu trên bảng!", "info");
                          onClose();
                        }}
                        className="px-4 py-2 rounded-xl text-xs font-extrabold bg-rose-600 text-white hover:bg-rose-700"
                      >
                        Xác nhận Xóa hết
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(false)}
                        className="px-3 py-2 rounded-xl text-xs font-bold text-slate-500"
                      >
                        Hủy
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  window.CRMUI.components.IntakeDealModal = IntakeDealModal;
  window.CRMUI.components.DataBridgeModal = DataBridgeModal;
})();
`, "modals.jsx");
