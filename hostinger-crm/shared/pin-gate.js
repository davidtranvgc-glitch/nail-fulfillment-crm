// ==========================================================================
// Simple CRM Suite — Internal PIN Gate (Mã PIN Nội Bộ) & Live OTA Sync Bar
// Bảo vệ đồng nhất cho /crm, /crm/sale và /crm/ops + tự động đính kèm Token xác thực
// ==========================================================================
(function () {
  "use strict";

  const MASTER_FALLBACK_TOKEN = "947452e3a38ecd879054486b9e3f76fd18967e9d468df23ec2701006e6bd48b1";
  const PIN_SALT_PREFIX = "simplecrm_pin_v1:";
  const LS_AUTH_TOKEN = "simple_crm_pin_token_v1";
  const SS_AUTH_TOKEN = "simple_crm_pin_session_v1";
  const LS_AUTH_USER = "simple_crm_auth_user_v1";
  const LS_BUILD_ID = "simple_crm_seen_build_id_v1";

  const nativeFetch = window.fetch ? window.fetch.bind(window) : null;

  // Pure-JS SHA-256 fallback (hoạt động trên cả HTTPS Hostinger, HTTP LAN IP và file://)
  function sha256HexPure(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    let result = "";
    const words = [];
    const asciiBitLength = ascii.length * 8;
    let hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    ascii += "\x80";
    while ((ascii.length % 64) - 56) ascii += "\x00";
    for (let i = 0; i < ascii.length; i++) {
      const j = ascii.charCodeAt(i);
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;
    for (let j = 0; j < words.length; ) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15];
        const w2 = w[i - 2];
        const a = hash[0];
        const e = hash[4];
        const temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  async function hashPinToken(pinStr) {
    const input = PIN_SALT_PREFIX + String(pinStr || "").trim();
    try {
      if (window.crypto && window.crypto.subtle && window.TextEncoder) {
        const buf = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
        return Array.from(new Uint8Array(buf))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
      }
    } catch (_) {}
    return sha256HexPure(input);
  }

  function readStoredToken() {
    try {
      const t1 = localStorage.getItem(LS_AUTH_TOKEN);
      if (t1 && /^[a-f0-9]{64}$/i.test(t1)) return t1;
      const t2 = sessionStorage.getItem(SS_AUTH_TOKEN);
      if (t2 && /^[a-f0-9]{64}$/i.test(t2)) return t2;
    } catch (_) {}
    return "";
  }

  function readStoredUser() {
    try {
      const raw = localStorage.getItem(LS_AUTH_USER);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.role && parsed.name) return parsed;
      }
    } catch (_) {}
    return { id: "usr_admin_leon", name: "Leon", role: "admin", isAdmin: true };
  }

  function saveAuthUser(userObj) {
    if (!userObj || !userObj.name) return;
    currentUser = {
      id: String(userObj.id || "usr_staff"),
      name: String(userObj.name),
      role: String(userObj.role || "sale"),
      isAdmin: Boolean(userObj.isAdmin || userObj.role === "admin")
    };
    window.SimpleCRMAuthUser = currentUser;
    try {
      localStorage.setItem(LS_AUTH_USER, JSON.stringify(currentUser));
      if (currentUser.name) localStorage.setItem("nailflow_rep_name", currentUser.name);
    } catch (_) {}
    try {
      window.dispatchEvent(new CustomEvent("simplecrm:auth-changed", { detail: currentUser }));
    } catch (_) {}
  }

  let activeToken = readStoredToken();
  let currentUser = readStoredUser();
  window.SimpleCRMAuthUser = currentUser;
  let unlocked = Boolean(activeToken);
  let resolveUnlockQueue = null;
  let unlockPromise = unlocked
    ? Promise.resolve(activeToken)
    : new Promise((resolve) => {
        resolveUnlockQueue = resolve;
      });

  function isInternalApiRequest(input) {
    try {
      const rawUrl = typeof input === "string" ? input : (input && input.url) || "";
      if (!rawUrl) return false;
      if (/^https?:\/\//i.test(rawUrl)) {
        const parsed = new URL(rawUrl, window.location.href);
        const sameHost = parsed.origin === window.location.origin;
        const isLocalCrm = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
        if (!sameHost && !isLocalCrm) return false;
        return parsed.pathname.endsWith("api.php") || parsed.pathname.includes("/api/");
      }
      return rawUrl.includes("api.php") || rawUrl.startsWith("/api/") || rawUrl.startsWith("api/");
    } catch (_) {
      return false;
    }
  }

  function isVerifyPinCall(input) {
    const rawUrl = typeof input === "string" ? input : (input && input.url) || "";
    return rawUrl.includes("action=verify_pin");
  }

  function showOtaUpdateBanner(newBuildId) {
    if (!newBuildId || document.getElementById("simplecrm-ota-toast")) return;
    const bar = document.createElement("div");
    bar.id = "simplecrm-ota-toast";
    bar.style.cssText =
      "position:fixed;bottom:18px;right:18px;z-index:2147483600;background:linear-gradient(135deg,#0f172a,#0369a1);color:#fff;padding:12px 16px;border-radius:16px;box-shadow:0 16px 38px rgba(2,132,199,0.32);display:flex;align-items:center;gap:12px;font-family:'Nunito','Be Vietnam Pro',sans-serif;font-size:14px;font-weight:700;border:1px solid rgba(125,211,252,0.45);";
    bar.innerHTML =
      '<span>✨ Hệ thống vừa đồng bộ bản cập nhật tính năng mới (' +
      String(newBuildId).replace(/[^a-zA-Z0-9._-]/g, "") +
      ")!</span>" +
      '<button id="simplecrm-ota-reload-btn" style="background:#38bdf8;color:#082f49;border:none;padding:6px 12px;border-radius:10px;font-weight:800;cursor:pointer;white-space:nowrap;">Làm mới ngay</button>';
    document.body.appendChild(bar);
    const btn = document.getElementById("simplecrm-ota-reload-btn");
    if (btn) {
      btn.onclick = function () {
        try {
          localStorage.setItem(LS_BUILD_ID, newBuildId);
        } catch (_) {}
        window.location.reload();
      };
    }
  }

  // Bọc window.fetch:
  // 1. Tạm giữ các request gọi tới api.php cho đến khi người dùng mở khóa PIN 219920 (tránh lỗi rơi về chế độ Offline trên trình duyệt mới!)
  // 2. Tự động gắn X-CRM-Token vào mọi request nội bộ
  if (nativeFetch) {
    window.fetch = async function (input, init) {
      if (!isInternalApiRequest(input) || isVerifyPinCall(input)) {
        return nativeFetch(input, init);
      }

      if (!unlocked) {
        await unlockPromise;
      }

      const nextInit = Object.assign({}, init || {});
      const headers = new Headers(nextInit.headers || (typeof input !== "string" && input && input.headers) || {});
      if (activeToken) {
        headers.set("X-CRM-Token", activeToken);
      }
      nextInit.headers = headers;
      if (!nextInit.credentials) {
        nextInit.credentials = "same-origin";
      }

      const res = await nativeFetch(input, nextInit);

      if (res.status === 401) {
        try {
          const clone = res.clone();
          const errData = await clone.json();
          if (errData && errData.pinRequired) {
            lockNow();
          }
        } catch (_) {}
      } else if (res.ok) {
        const rawUrl = typeof input === "string" ? input : (input && input.url) || "";
        if (rawUrl.includes("action=ping")) {
          try {
            const clone = res.clone();
            const info = await clone.json();
            if (info && info.otaUpdatedTo) {
              showOtaUpdateBanner(info.otaUpdatedTo);
            } else if (info && info.buildId) {
              const prevBuild = localStorage.getItem(LS_BUILD_ID);
              if (prevBuild && prevBuild !== info.buildId) {
                showOtaUpdateBanner(info.buildId);
              } else if (!prevBuild) {
                localStorage.setItem(LS_BUILD_ID, info.buildId);
              }
            }
          } catch (_) {}
        }
      }

      return res;
    };
  }

  function syncServerCookieSilently(token) {
    if (!nativeFetch || window.location.protocol === "file:") return;
    nativeFetch("api.php?action=verify_pin", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CRM-Token": token },
      body: JSON.stringify({ token: token })
    })
      .then(function (r) {
        if (r.status === 401) {
          lockNow();
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then(function (data) {
        if (data && data.ok && data.user) {
          saveAuthUser(data.user);
          updateUtilityPillLabel();
        }
      })
      .catch(function () {});
  }

  function renderLockOverlay() {
    if (document.getElementById("simplecrm-pin-overlay")) return;
    if (!document.body) {
      document.addEventListener("DOMContentLoaded", renderLockOverlay, { once: true });
      return;
    }

    const overlay = document.createElement("div");
    overlay.id = "simplecrm-pin-overlay";
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:2147483646;background:radial-gradient(circle at top,#CCFBF1 0%,#F7FAF9 54%,#E8F3F0 100%);display:flex;align-items:center;justify-content:center;padding:20px;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','SF Pro Display','San Francisco','Inter','Plus Jakarta Sans',system-ui,sans-serif;";

    overlay.innerHTML =
      '<div style="width:100%;max-width:430px;background:rgba(255,255,255,0.97);backdrop-filter:blur(16px);border:1.5px solid #99F6E4;border-radius:28px;padding:32px 28px;box-shadow:0 24px 60px -15px rgba(11,42,36,0.22);text-align:center;">' +
      '<div style="width:62px;height:62px;margin:0 auto 14px;border-radius:20px;background:linear-gradient(135deg,#0B2A24,#0F766E,#14B8A6);display:flex;align-items:center;justify-content:center;color:#fff;font-size:28px;box-shadow:0 10px 24px rgba(15,118,110,0.28);">🔒</div>' +
      '<div style="font-size:13px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#0F766E;margin-bottom:4px;">Simple Marketing US • Internal CRM</div>' +
      '<h2 style="margin:0 0 6px;font-size:24px;font-weight:800;letter-spacing:-0.02em;color:#0B2A24;">Nhập Mã PIN Nội Bộ</h2>' +
      '<p style="margin:0 0 22px;font-size:15px;color:#475E59;line-height:1.45;">Nhập mã PIN 6 số để mở khóa & đồng bộ dữ liệu trực tuyến (/crm/sale & /crm/ops)</p>' +
      '<div style="margin-bottom:16px;">' +
      '<input id="simplecrm-pin-input" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code" placeholder="• • • • • •" ' +
      'style="width:100%;box-sizing:border-box;text-align:center;font-size:30px;font-weight:800;letter-spacing:14px;padding:14px 16px;border-radius:18px;border:2px solid #14B8A6;background:#F7FAF9;color:#0B2A24;outline:none;transition:all 0.15s;" />' +
      "</div>" +
      '<div id="simplecrm-pin-error" style="min-height:22px;font-size:14px;font-weight:800;color:#e11d48;margin-bottom:10px;"></div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:18px;" id="simplecrm-pin-pad">' +
      ["1", "2", "3", "4", "5", "6", "7", "8", "9", "Xóa", "0", "Mở"]
        .map(function (k) {
          const isAction = k === "Xóa" || k === "Mở";
          const bg =
            k === "Mở"
              ? "background:linear-gradient(135deg,#0B2A24,#0F766E);color:#fff;border:none;"
              : isAction
              ? "background:#F7FAF9;color:#3E5852;border:1px solid #CBE5DF;"
              : "background:#ffffff;color:#0B2A24;border:1px solid #DCEEE9;";
          return (
            '<button type="button" data-key="' +
            k +
            '" style="' +
            bg +
            'padding:13px 0;border-radius:14px;font-size:19px;font-weight:800;cursor:pointer;box-shadow:0 2px 6px rgba(11,42,36,0.04);user-select:none;">' +
            k +
            "</button>"
          );
        })
        .join("") +
      "</div>" +
      '<label style="display:inline-flex;align-items:center;gap:8px;font-size:14px;font-weight:700;color:#27443E;cursor:pointer;user-select:none;">' +
      '<input id="simplecrm-pin-remember" type="checkbox" checked style="width:17px;height:17px;accent-color:#0F766E;" />' +
      "<span>Ghi nhớ thiết bị nội bộ này (30 ngày)</span>" +
      "</label>" +
      "</div>";

    document.body.appendChild(overlay);

    const input = document.getElementById("simplecrm-pin-input");
    const errEl = document.getElementById("simplecrm-pin-error");
    const rememberEl = document.getElementById("simplecrm-pin-remember");
    const pad = document.getElementById("simplecrm-pin-pad");

    let verifying = false;

    async function attemptUnlock() {
      if (verifying) return;
      const val = String(input.value || "").replace(/\D/g, "");
      if (val.length < 6) {
        errEl.textContent = "Vui lòng nhập đủ 6 chữ số mã PIN.";
        return;
      }
      verifying = true;
      errEl.style.color = "#0284c7";
      errEl.textContent = "Đang xác thực mã PIN...";

      const candidateToken = await hashPinToken(val);
      let verifiedUser = null;
      let verifiedOk = false;
      let serverErrorMsg = "";

      if (nativeFetch && window.location.protocol !== "file:") {
        try {
          const resp = await nativeFetch("api.php?action=verify_pin", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ pin: val, token: candidateToken })
          });
          if (resp.ok) {
            const data = await resp.json();
            if (data && data.ok) {
              verifiedOk = true;
              verifiedUser = data.user || { id: "usr_admin_leon", name: "Leon", role: "admin", isAdmin: true };
            }
          } else if (resp.status === 401 || resp.status === 429) {
            verifiedOk = false;
            try {
              const errJson = await resp.json();
              if (errJson && errJson.error) serverErrorMsg = String(errJson.error);
            } catch (_) {}
          } else if (candidateToken === MASTER_FALLBACK_TOKEN) {
            verifiedOk = true;
            verifiedUser = { id: "usr_admin_leon", name: "Leon", role: "admin", isAdmin: true };
          }
        } catch (_) {
          if (candidateToken === MASTER_FALLBACK_TOKEN) {
            verifiedOk = true;
            verifiedUser = { id: "usr_admin_leon", name: "Leon", role: "admin", isAdmin: true };
          }
        }
      } else if (candidateToken === MASTER_FALLBACK_TOKEN) {
        verifiedOk = true;
        verifiedUser = { id: "usr_admin_leon", name: "Leon", role: "admin", isAdmin: true };
      }

      if (!verifiedOk) {
        verifying = false;
        errEl.style.color = "#e11d48";
        errEl.textContent = "❌ " + (serverErrorMsg || "Mã PIN nhân viên không đúng hoặc tài khoản đã bị khóa!");
        input.value = "";
        input.focus();
        return;
      }

      activeToken = candidateToken;
      unlocked = true;
      if (verifiedUser) saveAuthUser(verifiedUser);
      try {
        sessionStorage.setItem(SS_AUTH_TOKEN, candidateToken);
        if (!rememberEl || rememberEl.checked) {
          localStorage.setItem(LS_AUTH_TOKEN, candidateToken);
        } else {
          localStorage.removeItem(LS_AUTH_TOKEN);
        }
      } catch (_) {}

      if (overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }

      if (typeof resolveUnlockQueue === "function") {
        const fn = resolveUnlockQueue;
        resolveUnlockQueue = null;
        fn(candidateToken);
      }
      mountFloatingUtilityPill();
      updateUtilityPillLabel();
    }

    input.addEventListener("input", function () {
      input.value = input.value.replace(/\D/g, "").slice(0, 6);
      errEl.textContent = "";
      if (input.value.length === 6) {
        attemptUnlock();
      }
    });

    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        attemptUnlock();
      }
    });

    pad.addEventListener("click", function (e) {
      const btn = e.target.closest("button[data-key]");
      if (!btn) return;
      const key = btn.getAttribute("data-key");
      if (key === "Xóa") {
        input.value = input.value.slice(0, -1);
        errEl.textContent = "";
        input.focus();
      } else if (key === "Mở") {
        attemptUnlock();
      } else {
        if (input.value.length < 6) {
          input.value += key;
          errEl.textContent = "";
          if (input.value.length === 6) {
            attemptUnlock();
          }
        }
      }
    });

    setTimeout(function () {
      input.focus();
    }, 60);
  }

  function lockNow() {
    activeToken = "";
    unlocked = false;
    unlockPromise = new Promise(function (resolve) {
      resolveUnlockQueue = resolve;
    });
    try {
      localStorage.removeItem(LS_AUTH_TOKEN);
      sessionStorage.removeItem(SS_AUTH_TOKEN);
    } catch (_) {}
    if (nativeFetch && window.location.protocol !== "file:") {
      nativeFetch("api.php?action=logout_pin", { method: "POST", credentials: "same-origin" }).catch(function () {});
    }
    renderLockOverlay();
  }

  async function checkOtaUpdateManual() {
    if (!nativeFetch || window.location.protocol === "file:") return { ok: false };
    try {
      const res = await window.fetch("api.php?action=ota_update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ manual: true })
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.updated) {
          try {
            if (data.buildId) localStorage.setItem(LS_BUILD_ID, data.buildId);
          } catch (_) {}
          alert(
            "✅ Đã cập nhật thành công " +
              (data.updatedCount || 1) +
              " tệp tính năng mới từ hệ thống (Bản " +
              (data.buildId || "mới nhất") +
              ")!\nTrang sẽ tự làm mới ngay bây giờ."
          );
          window.location.reload();
          return data;
        } else if (data && data.ok) {
          alert("✨ Hệ thống CRM trên Hostinger đang ở phiên bản mới nhất (" + (data.buildId || "Live") + ").");
          return data;
        }
      }
    } catch (_) {}
    alert("ℹ️ Đang chạy bản cục bộ hoặc chưa kết nối cổng PHP Hostinger.");
    return { ok: false };
  }

  function updateUtilityPillLabel() {
    const uEl = document.getElementById("simplecrm-pill-user-tag");
    if (uEl && currentUser) {
      const badge = currentUser.isAdmin ? "🛡️" : currentUser.role === "ops" ? "🚀" : "👤";
      uEl.textContent = badge + " " + currentUser.name + " (" + String(currentUser.role || "sale").toUpperCase() + ")";
    }
  }

  function mountFloatingUtilityPill() {
    if (document.getElementById("simplecrm-security-pill")) return;
    if (!document.body) {
      document.addEventListener("DOMContentLoaded", mountFloatingUtilityPill, { once: true });
      return;
    }
    const pill = document.createElement("div");
    pill.id = "simplecrm-security-pill";
    pill.style.cssText =
      "position:fixed;left:12px;bottom:12px;z-index:9990;display:flex;align-items:center;gap:5px;background:rgba(255,255,255,0.95);backdrop-filter:blur(8px);border:1px solid #cbd5e1;border-radius:9px;padding:4px 9px;box-shadow:0 4px 14px rgba(15,23,42,0.08);font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Inter',sans-serif;font-size:12px;font-weight:700;color:#334155;";
    pill.innerHTML =
      '<span id="simplecrm-pill-user-tag" style="color:#0B2A24;font-weight:800;padding-right:3px;"></span>' +
      '<span style="color:#cbd5e1;">|</span>' +
      '<button type="button" id="simplecrm-btn-ota-pull" title="Đồng bộ tính năng mới nhất từ hệ thống về Hostinger" style="border:none;background:transparent;color:#0F766E;font-weight:700;font-size:12px;cursor:pointer;padding:2px 6px;border-radius:6px;">⚡ Cập nhật</button>' +
      '<span style="color:#cbd5e1;">|</span>' +
      '<button type="button" id="simplecrm-btn-lock-pin" title="Đổi nhân viên / Khóa màn hình bằng mã PIN" style="border:none;background:transparent;color:#475569;font-weight:700;font-size:12px;cursor:pointer;padding:2px 6px;border-radius:6px;">🔒 Đổi PIN</button>';
    document.body.appendChild(pill);
    updateUtilityPillLabel();

    const lockBtn = document.getElementById("simplecrm-btn-lock-pin");
    if (lockBtn) lockBtn.onclick = lockNow;
    const otaBtn = document.getElementById("simplecrm-btn-ota-pull");
    if (otaBtn) otaBtn.onclick = checkOtaUpdateManual;
  }

  if (!unlocked) {
    renderLockOverlay();
  } else {
    syncServerCookieSilently(activeToken);
    mountFloatingUtilityPill();
  }

  window.SimpleCRMPinGate = {
    isUnlocked: function () {
      return unlocked;
    },
    waitUntilUnlocked: function () {
      return unlockPromise;
    },
    getToken: function () {
      return activeToken;
    },
    getCurrentUser: function () {
      return currentUser;
    },
    lockNow: lockNow,
    checkOtaUpdate: checkOtaUpdateManual
  };
})();
