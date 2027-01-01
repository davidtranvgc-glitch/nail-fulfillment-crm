// ==========================================================================
// Bridge kết nối Lucide Icons & Tiện ích định dạng Ngày/Giờ Mỹ/USD sang React 18
// ==========================================================================

(function () {
  "use strict";

  const React = window.React;

  function Icon(props) {
    const {
      name,
      size = 16,
      strokeWidth = 2.1,
      className = "",
      style
    } = props || {};

    const scaledSize = Math.round(Number(size || 16) * 1.22);
    const registry = (window.lucide && window.lucide.icons) || {};
    const def = registry[name];

    if (!def) {
      return React.createElement(
        "svg",
        {
          xmlns: "http://www.w3.org/2000/svg",
          width: scaledSize,
          height: scaledSize,
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          strokeWidth,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          className,
          style
        },
        React.createElement("circle", { cx: 12, cy: 12, r: 8 })
      );
    }

    let childrenNodes = [];
    if (Array.isArray(def)) {
      if (typeof def[0] === "string") {
        childrenNodes = Array.isArray(def[2]) ? def[2] : [];
      } else {
        childrenNodes = def;
      }
    }

    const renderSvgChild = (node, idx) => {
      if (!Array.isArray(node) || typeof node[0] !== "string") return null;
      const tag = node[0];
      const attrs = { ...(node[1] || {}), key: idx };
      const grandChildren = Array.isArray(node[2])
        ? node[2].map(renderSvgChild)
        : undefined;
      return React.createElement(tag, attrs, grandChildren);
    };

    return React.createElement(
      "svg",
      {
        xmlns: "http://www.w3.org/2000/svg",
        width: scaledSize,
        height: scaledSize,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        className,
        style,
        "aria-hidden": "true"
      },
      childrenNodes.map(renderSvgChild)
    );
  }

  function formatUSD(amount) {
    const num = Number(amount) || 0;
    return "$" + num.toLocaleString("en-US");
  }

  function formatDateVN(isoStr) {
    if (!isoStr) return "—";
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
  }

  function formatDateTimeVN(isoStr) {
    if (!isoStr) return "—";
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "—";
    return (
      d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) +
      " • " +
      d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })
    );
  }

  // Chuyển ISO -> YYYY-MM-DD cho <input type="date">
  function toDateInputValue(isoStr) {
    if (!isoStr) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(isoStr).trim())) {
      return String(isoStr).trim();
    }
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "";
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  // Chuyển YYYY-MM-DD -> ISO chuẩn (12:00 trưa để không lệch ngày do múi giờ)
  function fromDateInputValue(ymdStr) {
    if (!ymdStr) return null;
    const clean = String(ymdStr).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
      return new Date(clean + "T12:00:00").toISOString();
    }
    const d = new Date(clean);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  function formatSalonLocalClock(ianaTz) {
    try {
      return new Date().toLocaleTimeString("en-US", {
        timeZone: ianaTz || "America/New_York",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
      });
    } catch (_) {
      return "";
    }
  }

  async function copyTextToClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      document.body.removeChild(ta);
      return true;
    } catch (_) {
      document.body.removeChild(ta);
      return false;
    }
  }

  function runJSXModule(jsxSource, moduleName) {
    try {
      if (!window.Babel || typeof window.Babel.transform !== "function") {
        throw new Error("Thư viện biên dịch giao diện (vendor/babel.min.js) chưa được tải. Vui lòng bấm Ctrl+F5 để tải lại trang.");
      }
      const compiled = window.Babel.transform(jsxSource, {
        presets: ["react"],
        filename: moduleName || "module.jsx"
      }).code;
      const runner = new Function(compiled);
      runner();
    } catch (err) {
      console.error("JSX compilation error in " + moduleName + ":", err);
      const root = document.getElementById("root");
      if (root) {
        root.innerHTML =
          '<div style="max-width:780px;margin:40px auto;padding:24px;background:#FFF1F2;border:1px solid #FDA4AF;border-radius:16px;color:#9F1239;font-family:monospace;white-space:pre-wrap;">' +
          "<strong>Lỗi khởi tạo module giao diện (" +
          moduleName +
          "):</strong>\n" +
          String(err && err.message ? err.message : err) +
          "</div>";
      }
    }
  }

  window.CRMUI = {
    Icon,
    formatUSD,
    formatDateVN,
    formatDateTimeVN,
    toDateInputValue,
    fromDateInputValue,
    formatSalonLocalClock,
    copyTextToClipboard,
    runJSXModule,
    components: {}
  };
})();
