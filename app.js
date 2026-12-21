(() => {
  "use strict";

  const API_BASE_URL =
    window.location.protocol === "http:" && (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost") && !/Android/i.test(navigator.userAgent || "")
      ? "http://localhost:4000"
      : "https://vargdesk-server.onrender.com";

  const APK_DOWNLOAD_URL = "https://github.com/vargdesk/vargdesk-app/releases/latest/download/vargdesk.apk";
  const APP_BUILD_NUMBER = 0;
  const GUIDE_VIDEO_URL = "https://github.com/vargdesk/vargdesk-app/releases/latest/download/vargdesk-guide.mp4";
  const RATE_LIMIT_MAX = 100;

  const VD_STRICT_EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}$/;
  const VD_OBFUSCATION_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD\u034F\u061C\u180E]/g;
  const VD_CONTROL_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;
  const VD_NON_ASCII_RE = /[^\x00-\x7F]/g;
  const VD_INJECTION_RE = /(?:<\s*\/?\s*(?:script|iframe|object|embed|svg|applet|meta|link|style|form|base)\b|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html|on(?:error|load|click|mouseover|focus|blur|submit|change|input|keydown|keyup|pointerdown)\s*=|expression\s*\(|\{\{[\s\S]{1,120}\}\}|\$\{[\s\S]{1,120}\}|<%[\s\S]{1,120}%>|\bunion\s+(?:all\s+)?select\b|;\s*(?:drop|delete|alter|truncate|insert|update)\s+(?:table|from|into|database)\b|\bxp_cmdshell\b)/i;
  const VD_DANGEROUS_EXT_RE = /\.(?:exe|bat|cmd|com|scr|pif|msi|vbs|vbe|js|jse|mjs|cjs|ts|ps1|psm1|sh|bash|zsh|php|php\d|phtml|py|pl|rb|jar|apk|dll|so|dylib|html|htm|xhtml|svg|xml|htaccess|env)(?:\.|$)/i;

  function vdStripObfuscation(str) {
    return String(str || "")
      .normalize("NFKC")
      .replace(VD_OBFUSCATION_RE, "")
      .replace(VD_CONTROL_RE, "");
  }

  function vdCleanLowerEmail(raw) {
    return vdStripObfuscation(raw)
      .toLowerCase()
      .replace(VD_NON_ASCII_RE, "")
      .replace(/\s+/g, "");
  }

  function vdIsStrictLowerEmail(raw) {
    const v = String(raw || "");
    if (v.length < 5 || v.length > 254) return false;
    if (/[A-Z]/.test(v)) return false;
    if (!VD_STRICT_EMAIL_RE.test(v)) return false;
    const parts = v.split("@");
    if (parts.length !== 2) return false;
    const [local, domain] = parts;
    if (!local || local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
    if (!domain || domain.includes("..")) return false;
    if (domain.split(".").some((l) => !l || l.startsWith("-") || l.endsWith("-"))) return false;
    return true;
  }

  function vdIsEmailField(el) {
    if (!el || el.tagName !== "INPUT") return false;
    if (String(el.type || "").toLowerCase() === "email") return true;
    const hint = (String(el.id || "") + " " + String(el.name || "")).toLowerCase();
    return hint.includes("email");
  }

  function vdValidateUploadFile(file) {
    if (!file) return { ok: true };
    const name = String(file.name || "");
    if (!name || name.length > 180) return { ok: false, error: "Invalid file name." };
    if (name.replace(VD_OBFUSCATION_RE, "").replace(VD_CONTROL_RE, "") !== name) {
      return { ok: false, error: "File name contains hidden or invalid characters." };
    }
    if (name.includes("..") || name.includes("/") || name.includes("\\")) {
      return { ok: false, error: "Invalid path characters in file name." };
    }
    if (VD_DANGEROUS_EXT_RE.test(name)) {
      return { ok: false, error: "Executable or script files are blocked for security." };
    }
    return { ok: true };
  }

  function vdShowInputAlert(message) {
    const toastEl = document.getElementById("toast");
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.remove("hidden");
    clearTimeout(window.__vdSecToastTimer);
    window.__vdSecToastTimer = setTimeout(() => toastEl.classList.add("hidden"), 3200);
  }

  function vdInitInputSecurity() {
    if (window.__vdInputSecurityBound) return;
    window.__vdInputSecurityBound = true;

    document.addEventListener("input", (e) => {
      const el = e.target;
      if (!el || (el.tagName !== "INPUT" && el.tagName !== "TEXTAREA")) return;
      const type = String(el.type || "").toLowerCase();
      if (type === "file" || type === "checkbox" || type === "radio" || type === "range" || type === "color" || type === "date") return;

      if (vdIsEmailField(el)) {
        const cleaned = vdCleanLowerEmail(el.value);
        if (cleaned !== el.value) {
          const pos = el.selectionStart;
          el.value = cleaned;
          if (typeof pos === "number") {
            const safePos = Math.min(pos, cleaned.length);
            try { el.setSelectionRange(safePos, safePos); } catch {}
          }
        }
        if (cleaned && !vdIsStrictLowerEmail(cleaned)) {
          el.setCustomValidity("Enter a valid lowercase email address only.");
        } else {
          el.setCustomValidity("");
        }
        return;
      }

      if (type === "password") {
        const strippedPwd = String(el.value || "").replace(VD_OBFUSCATION_RE, "").replace(VD_CONTROL_RE, "");
        if (strippedPwd !== el.value) el.value = strippedPwd;
        el.setCustomValidity("");
        return;
      }

      const stripped = vdStripObfuscation(el.value);
      if (stripped !== el.value) {
        const pos = el.selectionStart;
        el.value = stripped;
        if (typeof pos === "number") {
          const safePos = Math.min(pos, stripped.length);
          try { el.setSelectionRange(safePos, safePos); } catch {}
        }
      }

      if (VD_INJECTION_RE.test(el.value)) {
        el.setCustomValidity("Suspicious code or script content is not allowed.");
      } else {
        el.setCustomValidity("");
      }
    }, true);

    document.addEventListener("change", (e) => {
      const el = e.target;
      if (!el || el.tagName !== "INPUT" || String(el.type || "").toLowerCase() !== "file") return;
      const files = Array.from(el.files || []);
      for (const file of files) {
        const res = vdValidateUploadFile(file);
        if (!res.ok) {
          el.value = "";
          vdShowInputAlert(res.error);
          e.stopImmediatePropagation();
          return;
        }
      }
    }, true);

    document.addEventListener("submit", (e) => {
      const form = e.target;
      if (!form || !form.querySelectorAll) return;
      const fields = form.querySelectorAll("input, textarea");
      for (const el of fields) {
        const type = String(el.type || "").toLowerCase();
        if (type === "file" || type === "password" || type === "checkbox" || type === "radio") continue;
        if (vdIsEmailField(el)) {
          const cleaned = vdCleanLowerEmail(el.value);
          el.value = cleaned;
          if (cleaned && !vdIsStrictLowerEmail(cleaned)) {
            e.preventDefault();
            e.stopImmediatePropagation();
            vdShowInputAlert("Enter a valid lowercase email address only.");
            el.focus();
            return;
          }
          continue;
        }
        el.value = vdStripObfuscation(el.value);
        if (VD_INJECTION_RE.test(el.value)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          vdShowInputAlert("Suspicious code or script content was blocked.");
          el.focus();
          return;
        }
      }
    }, true);
  }
  vdInitInputSecurity();

  const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
  const FEEDBACK_RL_MAX = 3;
  const FEEDBACK_RL_COOLDOWN_MS = 60 * 1000;
  const ICE_SERVERS = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }, { urls: "stun:stun2.l.google.com:19302" }];

  const LEGAL_POLICY_HTML = `
    <p><strong>1. DPDP Act 2023 &amp; DPDP Rules 2025:</strong> VargDesk collects only your name, contact, batch, attendance, and assignment records solely for classroom operations.</p>
    <p><strong>2. Zero-Storage Notebook Photos:</strong> Photos uploaded for descriptive assignments stay in your active browser session only and are never saved in any permanent database.</p>
    <p><strong>3. Silent Focus &amp; Attendance:</strong> During live class, tab switches or split-screen exits are logged silently for the teacher's attendance report.</p>
    <p><strong>4. Under-18 Guardian Consent:</strong> Students under 18 years require verifiable Parent or Guardian details during registration.</p>
    <p><strong>5. Security, Retention &amp; Breach Notice:</strong> Access logs follow minimum 1-year retention (Rule 6(1)(e)) and any personal data breach is reportable within 72 hours (Rule 7).</p>
    <p><strong>6. Your Rights &amp; Grievance Officer:</strong> You can export your data (JSON) or withdraw consent and delete your account data anytime from Settings → Privacy &amp; Legal, or contact <strong>grievance@vargdesk.co.in</strong> (resolved within 90 days per Rule 14(3)).</p>
  `;

  const LEGAL_DICTATION_TEXT =
    "Welcome to VargDesk. Under India's Digital Personal Data Protection Act, 2023, " +
    "your name, contact, batch, attendance, and assignment records are used solely for classroom operations. " +
    "Notebook photos submitted in descriptive assignments stay in your active session only and are not stored in any permanent database. " +
    "Students under 18 require parent or guardian consent. " +
    "You may export or delete your data anytime from Settings, or contact our Grievance Officer at grievance@vargdesk.co.in.";

  function isCapacitorApp() {
    return Boolean(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  }

  function isAndroidBrowser() {
    const ua = navigator.userAgent || "";
    const isAndroid = /Android/i.test(ua);
    const isNative = isCapacitorApp() || /; wv\)/i.test(ua);
    return isAndroid && !isNative;
  }

  if (isAndroidBrowser()) {
    document.body.innerHTML = `
      <main style="min-height:100vh;background:linear-gradient(180deg,#2C4A6E 0%,#2C4A6E 210px,#F6F4EF 210px,#F6F4EF 100%);padding:28px 16px 36px;display:flex;align-items:flex-start;justify-content:center;">
        <div style="width:100%;max-width:430px;display:grid;gap:16px;margin-top:16px;">
          <div style="text-align:center;color:#FFFFFF;display:grid;gap:10px;justify-items:center;">
            <div style="width:72px;height:72px;border-radius:20px;background:#FFFFFF;padding:12px;box-shadow:0 12px 28px rgba(0,0,0,0.18);display:flex;align-items:center;justify-content:center;">
              <img src="logo.png" alt="VargDesk" style="width:48px;height:48px;object-fit:contain;" />
            </div>
            <span style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;background:rgba(255,255,255,0.16);padding:4px 12px;border-radius:999px;">Official Android App</span>
            <h1 style="font-size:26px;font-weight:700;margin:0;letter-spacing:-0.02em;">VargDesk</h1>
          </div>

          <section class="card" style="padding:24px 20px;border-radius:18px;box-shadow:0 14px 36px rgba(24,27,32,0.08);display:grid;gap:18px;">
            <p style="font-size:14px;color:var(--muted);line-height:1.55;text-align:center;">
              Join live classes, view the interactive whiteboard, and submit assignments smoothly on your Android phone.
            </p>

            <div style="display:grid;gap:10px;">
              <div style="display:flex;align-items:center;gap:12px;padding:10px 12px;background:var(--bg-page);border:1px solid var(--border);border-radius:12px;">
                <span style="width:34px;height:34px;border-radius:9px;background:var(--primary-soft);color:var(--primary);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>
                </span>
                <div>
                  <div style="font-size:13.5px;font-weight:600;color:var(--text);">Low-Data Live Classes</div>
                  <div style="font-size:12px;color:var(--muted);">Clear classroom video &amp; doubt audio</div>
                </div>
              </div>

              <div style="display:flex;align-items:center;gap:12px;padding:10px 12px;background:var(--bg-page);border:1px solid var(--border);border-radius:12px;">
                <span style="width:34px;height:34px;border-radius:9px;background:var(--ochre-soft);color:var(--ochre);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                </span>
                <div>
                  <div style="font-size:13.5px;font-weight:600;color:var(--text);">Live Whiteboard &amp; Notes</div>
                  <div style="font-size:12px;color:var(--muted);">Real-time board view &amp; 5-mode assignments</div>
                </div>
              </div>

              <div style="display:flex;align-items:center;gap:12px;padding:10px 12px;background:var(--bg-page);border:1px solid var(--border);border-radius:12px;">
                <span style="width:34px;height:34px;border-radius:9px;background:var(--primary-soft);color:var(--primary);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                </span>
                <div>
                  <div style="font-size:13.5px;font-weight:600;color:var(--text);">Focused &amp; Secure</div>
                  <div style="font-size:12px;color:var(--muted);">Distraction-free full-screen learning</div>
                </div>
              </div>
            </div>

            <a href="${APK_DOWNLOAD_URL}" download class="btn-primary" style="text-decoration:none;display:flex;align-items:center;justify-content:center;gap:9px;padding:14px 18px;border-radius:12px;font-size:15px;box-shadow:0 8px 20px rgba(44,74,110,0.28);">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span id="vd-visit-dl-label">Download VargDesk APK</span>
            </a>

            <button type="button" id="vd-android-guide-btn" class="btn-outline" style="width:100%;display:flex;align-items:center;justify-content:center;gap:8px;padding:11px 14px;border-radius:12px;font-size:13.5px;font-weight:600;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              <span>Watch App Overview &amp; Install Guide</span>
            </button>

            <div style="font-size:12px;color:var(--muted);line-height:1.55;padding:12px;background:var(--bg-page);border:1px solid var(--border);border-radius:12px;">
              <div style="font-weight:700;color:var(--text);margin-bottom:4px;">How to Install (Play Protect Note):</div>
              <div>1. Download and tap the <strong>vargdesk.apk</strong> file.</div>
              <div>2. If prompted, enable <strong>Allow from this source</strong>.</div>
              <div>3. If Play Protect appears, tap <strong>More details</strong> &rarr; <strong>Install anyway</strong>.</div>
            </div>

            <div style="font-size:12px;color:var(--muted);text-align:center;line-height:1.5;padding-top:4px;border-top:1px solid var(--border);">
              Using Windows, Mac, or Linux? Open this URL on a desktop browser.
            </div>
          </section>
        </div>
      </main>
    `;
    document.getElementById("vd-android-guide-btn")?.addEventListener("click", () => {
      window.open(GUIDE_VIDEO_URL, "_blank", "noopener");
    });
    fetch("https://api.github.com/repos/vargdesk/vargdesk-app/releases/latest", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((rel) => {
        const el = document.getElementById("vd-visit-dl-label");
        if (el && rel && rel.tag_name) el.textContent = "Download VargDesk APK (" + rel.tag_name + ")";
      })
      .catch(() => { });
    return;
  }

  function getProfilePhoto() {
    try { return localStorage.getItem("vargdesk_profile_photo") || ""; } catch (e) { return ""; }
  }


  const COOKIE_CONSENT_KEY = "vargdesk_cookie_consent_v1";

  function getCookieConsent() {
    try {
      const raw = localStorage.getItem(COOKIE_CONSENT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function hasFunctionalConsent() {
    const c = getCookieConsent();
    return Boolean(c && c.functional === true);
  }

  function saveCookieConsent(functional) {
    const record = {
      essential: true,
      functional: Boolean(functional),
      updatedAt: new Date().toISOString(),
      version: 1
    };
    try {
      localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(record));
      if (!record.functional) {
        localStorage.removeItem("vargdesk_profile_photo");
        localStorage.removeItem("vd_mic_device_id");
        localStorage.removeItem("vd_speaker_device_id");
      }
    } catch (e) {}
    document.getElementById("cookie-consent-banner")?.classList.add("hidden");
    document.getElementById("cookie-pref-modal")?.classList.add("hidden");
    const statusEl = document.getElementById("cookie-consent-status-text");
    if (statusEl) {
      statusEl.textContent = record.functional ? "All Accepted (Essential + Functional)" : "Essential Only";
    }
    return record;
  }

  window.openCookiePreferences = function () {
    const modal = document.getElementById("cookie-pref-modal");
    const opt = document.getElementById("cookie-opt-functional");
    const existing = getCookieConsent();
    if (opt) opt.checked = existing ? Boolean(existing.functional) : true;
    modal?.classList.remove("hidden");
  };

  window.closeCookiePreferences = function () {
    document.getElementById("cookie-pref-modal")?.classList.add("hidden");
  };

  window.acceptAllCookies = function () {
    saveCookieConsent(true);
    if (typeof showToast === "function") showToast("Cookie preferences saved: All accepted.");
  };

  window.acceptEssentialCookies = function () {
    saveCookieConsent(false);
    if (typeof showToast === "function") showToast("Cookie preferences saved: Essential only.");
  };

  window.saveCookiePreferencesFromModal = function () {
    const opt = document.getElementById("cookie-opt-functional");
    const allowFunctional = Boolean(opt && opt.checked);
    saveCookieConsent(allowFunctional);
    if (typeof showToast === "function") {
      showToast(allowFunctional ? "Cookie preferences saved: All accepted." : "Cookie preferences saved: Essential only.");
    }
  };

  function initCookieConsent() {
    if (!getCookieConsent()) {
      document.getElementById("cookie-consent-banner")?.classList.remove("hidden");
    }
  }

  function setProfilePhoto(dataUrl) {
    try {
      if (dataUrl && hasFunctionalConsent()) localStorage.setItem("vargdesk_profile_photo", dataUrl);
      else localStorage.removeItem("vargdesk_profile_photo");
    } catch (e) { }
  }

  function getInitials(name) {
    return (name || "U").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "U";
  }

  function getDeviceId() {
    let id = localStorage.getItem("vargdesk_device_id");
    if (!id) {
      id = "dev_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now().toString(36);
      localStorage.setItem("vargdesk_device_id", id);
    }
    return id;
  }

  function getRateLimitState() {
    const now = Date.now();
    let rl = null;
    try { rl = JSON.parse(localStorage.getItem("vargdesk_rl_window") || "null"); } catch (e) { rl = null; }
    if (!rl || now - rl.windowStart >= RATE_LIMIT_WINDOW_MS) {
      rl = { windowStart: now, count: 0, blockedCount: 0 };
      localStorage.setItem("vargdesk_rl_window", JSON.stringify(rl));
    }
    return rl;
  }

  function checkRateLimit(actionName) {
    const rl = getRateLimitState();
    if (rl.count >= RATE_LIMIT_MAX) {
      rl.blockedCount = (rl.blockedCount || 0) + 1;
      localStorage.setItem("vargdesk_rl_window", JSON.stringify(rl));
      const mins = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (Date.now() - rl.windowStart)) / 60000));
      showToast(`Rate limit reached (${RATE_LIMIT_MAX} req / 15 min). Wait ${mins} min before ${actionName || "continuing"}.`);
      return false;
    }
    rl.count += 1;
    localStorage.setItem("vargdesk_rl_window", JSON.stringify(rl));
    return true;
  }

  function checkFeedbackClientLimit() {
    const now = Date.now();
    let fbRl = null;
    try { fbRl = JSON.parse(localStorage.getItem("vargdesk_fb_rl") || "null"); } catch (e) { fbRl = null; }
    if (!fbRl || now - fbRl.windowStart >= RATE_LIMIT_WINDOW_MS) {
      fbRl = { windowStart: now, count: 0, lastAt: 0 };
    }
    if (fbRl.lastAt && now - fbRl.lastAt < FEEDBACK_RL_COOLDOWN_MS) {
      const secs = Math.ceil((FEEDBACK_RL_COOLDOWN_MS - (now - fbRl.lastAt)) / 1000);
      showToast(`Please wait ${secs}s before submitting another review.`);
      return false;
    }
    if (fbRl.count >= FEEDBACK_RL_MAX) {
      const mins = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - fbRl.windowStart)) / 60000));
      showToast(`Review limit reached (${FEEDBACK_RL_MAX} per 15 min). Try again in ${mins} min.`);
      return false;
    }
    fbRl.count += 1;
    fbRl.lastAt = now;
    localStorage.setItem("vargdesk_fb_rl", JSON.stringify(fbRl));
    return true;
  }

  let isAppOffline = false;
  let wasAppOffline = false;
  let offlineProbeTimer = null;
  let offlineCheckInFlight = false;

  function ensureNoInternetOverlay() {
    let overlay = document.getElementById("no-internet-overlay");
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.id = "no-internet-overlay";
    overlay.className = "no-internet-overlay hidden";
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "no-internet-title");
    overlay.setAttribute("aria-describedby", "no-internet-desc");
    overlay.innerHTML = `
      <div class="card no-internet-card">
        <div class="no-internet-icon" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="2" y1="2" x2="22" y2="22" />
            <path d="M8.5 16.5a5 5 0 0 1 7 0" />
            <path d="M5 12.859a10 10 0 0 1 5.17-2.69" />
            <path d="M10.71 5.058A16 16 0 0 1 22.58 9" />
            <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88" />
            <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55" />
            <line x1="12" y1="20" x2="12.01" y2="20" />
          </svg>
        </div>
        <h3 id="no-internet-title">No Internet Connection</h3>
        <p id="no-internet-desc" class="no-internet-desc">
          You are offline. Viewing saved data; live classes and sync will resume when reconnected.
        </p>
        <div id="no-internet-status" class="no-internet-status">Waiting for network...</div>
        <button type="button" id="no-internet-retry-btn" class="btn-primary" onclick="retryNetworkConnection()">
          Retry Connection
        </button>
      </div>
    `;
    document.body.appendChild(overlay);
    return overlay;
  }

  function setBackgroundInert(locked) {
    locked = false;
    const children = Array.from(document.body.children || []);
    children.forEach((el) => {
      if (!el || el.id === "no-internet-overlay" || el.id === "toast") return;
      if ("inert" in el) {
        el.inert = Boolean(locked);
      }
      if (locked) {
        el.setAttribute("aria-hidden", "true");
      } else {
        el.removeAttribute("aria-hidden");
      }
    });
  }

  function updateOfflineStatusText(msg) {
    const statusEl = document.getElementById("no-internet-status");
    if (statusEl) statusEl.textContent = msg;
  }

  function setLiveMediaPausedForOffline(paused) {
    try {
      if (typeof localStream !== "undefined" && localStream) {
        localStream.getAudioTracks().forEach((t) => (t.enabled = paused ? false : state.live.mic !== false));
        localStream.getVideoTracks().forEach((t) => (t.enabled = paused ? false : state.live.cam !== false));
      }
      if (typeof mediaRecorder !== "undefined" && mediaRecorder) {
        if (paused && mediaRecorder.state === "recording") mediaRecorder.pause();
        else if (!paused && mediaRecorder.state === "paused") mediaRecorder.resume();
      }
      document.querySelectorAll("#live-window video, #live-window audio, audio[id^='remote-audio-'], #remote-teacher-audio").forEach((m) => {
        if (paused) {
          if (!m.paused) { m.dataset.vdWasPlaying = "1"; m.pause(); }
        } else if (m.dataset.vdWasPlaying) {
          delete m.dataset.vdWasPlaying;
          m.play().catch(() => { });
        }
      });
      if ("speechSynthesis" in window) {
        if (paused) window.speechSynthesis.pause();
        else if (typeof dictationPaused === "undefined" || !dictationPaused) window.speechSynthesis.resume();
      }
    } catch (e) { }
  }

  function setOfflineBlocked(offline, statusMsg) {
    const overlay = ensureNoInternetOverlay();
    isAppOffline = Boolean(offline);
    if (isAppOffline) {
      wasAppOffline = true;
      overlay.classList.remove("hidden");
      document.body.classList.add("app-offline-locked");
      setBackgroundInert(true);
      setLiveMediaPausedForOffline(true);
      updateOfflineStatusText(statusMsg || "Waiting for network...");
      if (!offlineProbeTimer) {
        offlineProbeTimer = setInterval(() => {
          if (isAppOffline && navigator.onLine) {
            verifyNetworkAndRecover(false);
          }
        }, 4000);
      }
    } else {
      overlay.classList.add("hidden");
      document.body.classList.remove("app-offline-locked");
      setBackgroundInert(false);
      setLiveMediaPausedForOffline(false);
      if (offlineProbeTimer) {
        clearInterval(offlineProbeTimer);
        offlineProbeTimer = null;
      }
      if (wasAppOffline) {
        wasAppOffline = false;
        if (typeof showToast === "function") {
          showToast("Internet connection restored.");
        }
        if (state && state.user && typeof syncFromBackend === "function") {
          syncFromBackend().catch(() => { });
        }
      }
    }
  }

  async function probeUrl(url) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 4000) : null;
    try {
      await fetch(url + (url.includes("?") ? "&" : "?") + "_=" + Date.now(), {
        method: "GET",
        mode: "no-cors",
        cache: "no-store",
        signal: ctrl ? ctrl.signal : undefined
      });
      return true;
    } catch (_) {
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function hasRealInternet() {
    if (!navigator.onLine) return false;
    if (await probeUrl("https://clients3.google.com/generate_204")) return true;
    return probeUrl("https://www.cloudflare.com/cdn-cgi/trace");
  }

  async function verifyNetworkAndRecover(manual) {
    if (offlineCheckInFlight) return;
    offlineCheckInFlight = true;
    const retryBtn = document.getElementById("no-internet-retry-btn");
    if (manual && retryBtn) {
      retryBtn.disabled = true;
      retryBtn.textContent = "Checking...";
      updateOfflineStatusText("Checking internet connection...");
    }
    try {
      const connected = await hasRealInternet();
      if (connected) {
        setOfflineBlocked(false);
      } else {
        const msg = navigator.onLine
          ? "Network connected, but no internet access yet."
          : "No internet detected. Turn on Wi-Fi or mobile data.";
        setOfflineBlocked(true, msg);
      }
    } finally {
      offlineCheckInFlight = false;
      if (retryBtn) {
        retryBtn.disabled = false;
        retryBtn.textContent = "Retry Connection";
      }
    }
  }

  window.retryNetworkConnection = function () {
    verifyNetworkAndRecover(true);
  };

  function blockEventWhenOffline(e) {
    if (!isAppOffline) return;
    const overlay = document.getElementById("no-internet-overlay");
    if (overlay && overlay.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === "function") {
      e.stopImmediatePropagation();
    }
  }

  function reportAutoBug(bug) {
    try {
      if (!navigator.onLine || isAppOffline) return;
      const fp = `${bug.source || "frontend"}|${bug.title || ""}|${String(bug.message || "").slice(0, 80)}`;
      const now = Date.now();
      const prev = reportedBugFingerprints.get(fp) || 0;
      if (now - prev < 60000) return;
      reportedBugFingerprints.set(fp, now);

      fetch(`${API_BASE_URL}/api/admin/bugs`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-device-id": getDeviceId() },
        body: JSON.stringify({
          source: bug.source || "frontend",
          severity: bug.severity || "warning",
          title: bug.title || "Runtime Error",
          message: bug.message || "",
          route: bug.route || window.location.pathname,
          stack: bug.stack || "",
          userRole: state && state.user ? state.user.role : "guest",
          deviceId: getDeviceId()
        })
      }).catch(() => {});
    } catch (e) {}
    finally { isAdminLoading = false; }
  }

  function cleanAssetUrl(url) {
    return String(url || "").replace(/([?&])(vdr|vdp)=\d+&?/g, "$1").replace(/[?&]$/, "");
  }

  function verifyAssetBroken(url) {
    return new Promise((resolve) => {
      if (!navigator.onLine) return resolve({ broken: false });
      let sameOrigin = false;
      try { sameOrigin = new URL(url, location.href).origin === location.origin; } catch (e) { }
      if (!sameOrigin) return resolve({ broken: false });
      const probe = url + (url.includes("?") ? "&" : "?") + "vdp=" + Date.now();
      const timer = setTimeout(() => resolve({ broken: false }), 8000);
      fetch(probe, { method: "GET", cache: "no-store" })
        .then((r) => {
          clearTimeout(timer);
          if (r.ok) return resolve({ broken: false });
          resolve({ broken: true, missing: r.status === 404 || r.status === 410, status: r.status });
        })
        .catch(() => { clearTimeout(timer); resolve({ broken: false }); });
    });
  }

  function handleAssetFailure(el) {
    const tag = String(el.tagName || "").toUpperCase();
    if (tag === "IMG" && !el.getAttribute("src")) return;
    const url = el.currentSrc || el.src || el.href || "";
    if (!url || /^(data|blob):/i.test(url)) return;
    if (tag === "IMG" && !el.dataset.vdRetried) {
      el.dataset.vdRetried = "1";
      setTimeout(() => {
        const base = cleanAssetUrl(el.getAttribute("src") || "");
        el.src = base + (base.includes("?") ? "&" : "?") + "vdr=" + Date.now();
      }, 2500);
      return;
    }
    verifyAssetBroken(url).then((verdict) => {
      if (!verdict.broken) return;
      reportAutoBug({
        source: "frontend",
        severity: verdict.missing ? "critical" : "warning",
        title: `Asset Load Failed (${tag})`,
        message: `Failed to load resource: ${cleanAssetUrl(url)} (HTTP ${verdict.status})`,
        route: window.location.pathname
      });
    });
  }

  function initAutoBugDetector() {
    window.addEventListener("error", (ev) => {
      if (!ev) return;
      if (ev.target && ev.target !== window && ev.target.tagName) {
        handleAssetFailure(ev.target);
        return;
      }
      reportAutoBug({
        source: "frontend",
        severity: "critical",
        title: "Uncaught JS Error",
        message: ev.message || "Script error",
        route: ev.filename ? `${ev.filename}:${ev.lineno || 0}` : window.location.pathname,
        stack: ev.error && ev.error.stack ? ev.error.stack : ""
      });
    }, true);

    const recheckBrokenImages = () => {
      document.querySelectorAll("img[src]").forEach((img) => {
        const src = img.getAttribute("src") || "";
        if (/\.svg(\?|$)/i.test(src)) return;
        if (img.complete && img.naturalWidth === 0 && !img.dataset.vdRetried) handleAssetFailure(img);
      });
    };
    if (document.readyState === "complete") recheckBrokenImages();
    else window.addEventListener("load", recheckBrokenImages);

    window.addEventListener("unhandledrejection", (ev) => {
      const reason = ev && ev.reason;
      const msg = reason && reason.message ? reason.message : String(reason || "Unhandled promise rejection");
      if (/No internet connection/i.test(msg)) return;
      reportAutoBug({
        source: "frontend",
        severity: "critical",
        title: "Unhandled Promise Rejection",
        message: msg,
        route: window.location.pathname,
        stack: reason && reason.stack ? reason.stack : ""
      });
    });
  }

  function initNetworkGuard() {
    ensureNoInternetOverlay();
    ["click", "mousedown", "mouseup", "touchstart", "touchend", "keydown", "keyup", "submit"].forEach((evt) => {
      document.addEventListener(evt, blockEventWhenOffline, true);
    });
    window.addEventListener("offline", () => {
      setOfflineBlocked(true, "No internet detected. Turn on Wi-Fi or mobile data.");
    });
    window.addEventListener("online", () => {
      verifyNetworkAndRecover(false);
    });
    window.addEventListener("focus", () => {
      if (!navigator.onLine) {
        setOfflineBlocked(true, "No internet detected. Turn on Wi-Fi or mobile data.");
      } else if (isAppOffline) {
        verifyNetworkAndRecover(false);
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        if (!navigator.onLine) {
          setOfflineBlocked(true, "No internet detected. Turn on Wi-Fi or mobile data.");
        } else if (isAppOffline) {
          verifyNetworkAndRecover(false);
        }
      }
    });
    if (!navigator.onLine) {
      setOfflineBlocked(true, "No internet detected. Turn on Wi-Fi or mobile data.");
    } else {
      verifyNetworkAndRecover(false);
    }

    setInterval(() => {
      if (!isAppOffline && document.visibilityState === "visible") {
        verifyNetworkAndRecover(false);
      }
    }, 10000);

    setInterval(() => {
      if (!isAppOffline && document.visibilityState === "visible" && state.user) {
        loadPublicPlatformConfig();
      }
    }, 30000);
  }

  async function apiFetch(path, options) {
    if (!navigator.onLine || isAppOffline) {
      setOfflineBlocked(true, "No internet detected. Turn on Wi-Fi or mobile data.");
      throw new Error("No internet connection");
    }
    const opts = { method: "GET", ...(options || {}) };
    const authHeaders = {};
    const isAdminPublicAuth = path === "/api/admin/login" || path === "/api/admin/verify-2fa";
    if (!isAdminPublicAuth && state && state.adminToken) authHeaders.Authorization = "Bearer " + state.adminToken;
    if (!isAdminPublicAuth && state && state.userToken) authHeaders["x-user-token"] = state.userToken;
    opts.headers = { "Content-Type": "application/json", "x-device-id": getDeviceId(), ...authHeaders, ...(opts.headers || {}) };
    let res;
    try {
      res = await fetch(`${API_BASE_URL}${path}`, opts);
    } catch (err) {
      if (!navigator.onLine) {
        setOfflineBlocked(true, "No internet detected. Turn on Wi-Fi or mobile data.");
      } else {
        verifyNetworkAndRecover(false);
      }
      throw err;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errMsg = data.error || `Request failed (${res.status})`;
      if (res.status >= 500 && !String(path).startsWith("/api/admin/bugs")) {
        reportAutoBug({
          source: "frontend",
          severity: "critical",
          title: `API ${res.status} Error`,
          message: errMsg,
          route: `${opts.method || "GET"} ${path}`
        });
      }
      throw new Error(errMsg);
    }
    return data;
  }

  const DEFAULT_CODES = { b1: "VD-1201", b2: "VD-1202", b3: "VD-1101", b4: "VD-1001" };

  const DEFAULT_STATE = {
    user: null,
    authMode: "login",
    selectedBatchId: "",
    batchTab: "assignments",
    settingsTab: "profile",
    dark: false,
    accentColor: "#2C4A6E",
    nanoEnabled: true,
    tourEnabled: true,
    tourSeenVersion: 0,
    coachingName: "VargDesk Coaching",
    batches: [],
    assignments: [],
    attendanceLogs: [],
    feedbackList: [],
    recordings: [],
    serverRecordings: [],
    live: {
      open: false,
      mic: true,
      cam: true,
      handRaised: false,
      whiteboard: false,
      sharing: false,
      recording: false,
      locked: false,
      capacity: 30,
      videoQuality: "1080",
      viewQuality: "auto",
      camFacingMode: "environment",
      allowStudentScreenShare: false,
      camFacing: "Back Camera · Notebook",
      rotated: false,
      chatEnabled: true,
      sidebarTab: "students",
      chatMessages: [],
      unreadChat: 0,
      students: []
    },
    legalAccepted: false
  };

  let adminStats = null;

  let platformPublicConfig = null;
  let adminDataCache = {
    teachers: [],
    students: [],
    liveClasses: { active: [], scheduled: [], history: [], recordings: [] },
    notifications: [],
    complaints: [],
    analytics: null,
    content: null,
    security: null,
    settings: null
  };
  let adminSearchQuery = "";
  let adminMobileNavOpen = false;
  let isSyncingData = false;
  let isSyncingRecordings = false;
  let isAdminLoading = false;

  function renderSkeleton(type, count) {
    const n = Number(count) || 3;
    if (type === "home-batches") {
      return Array.from({ length: n }).map(() => `
        <div class="card batch-card" aria-hidden="true">
          <div class="batch-strip skeleton-box"></div>
          <div class="batch-body" style="display:grid;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div class="skeleton-box skeleton-title" style="width:58%;"></div>
              <div class="skeleton-box skeleton-pill" style="width:74px;height:22px;"></div>
            </div>
            <div class="skeleton-box skeleton-line" style="width:72%;"></div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding-top:6px;">
              <div class="skeleton-box skeleton-line" style="width:32%;"></div>
              <div class="skeleton-box skeleton-line" style="width:28%;"></div>
            </div>
          </div>
        </div>
      `).join("");
    }
    if (type === "recordings") {
      return Array.from({ length: n }).map(() => `
        <div class="card rec-card" aria-hidden="true" style="display:grid;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div class="skeleton-box skeleton-pill" style="width:78px;height:22px;"></div>
            <div class="skeleton-box skeleton-line" style="width:88px;"></div>
          </div>
          <div class="skeleton-box skeleton-rec-thumb"></div>
          <div class="skeleton-box skeleton-title" style="width:76%;"></div>
          <div style="display:flex;gap:8px;padding-top:6px;border-top:1px solid var(--border);">
            <div class="skeleton-box skeleton-pill" style="width:76px;"></div>
            <div class="skeleton-box skeleton-pill" style="width:94px;"></div>
          </div>
        </div>
      `).join("");
    }
    if (type === "admin-dashboard") {
      return `
        <div class="admin-stats-grid" aria-hidden="true">
          ${Array.from({ length: 4 }).map(() => `
            <div class="card admin-stat-card" style="display:grid;gap:10px;">
              <div class="skeleton-box skeleton-line" style="width:55%;"></div>
              <div class="skeleton-box skeleton-title" style="width:42%;height:26px;"></div>
              <div class="skeleton-box skeleton-line" style="width:70%;"></div>
            </div>
          `).join("")}
        </div>
        <div class="card" style="padding:18px;" aria-hidden="true">
          <div class="skeleton-box skeleton-title" style="width:38%;margin-bottom:14px;"></div>
          ${Array.from({ length: 4 }).map(() => `
            <div class="skeleton-row">
              <div class="skeleton-box skeleton-avatar"></div>
              <div style="flex:1;display:grid;gap:8px;">
                <div class="skeleton-box skeleton-line" style="width:52%;"></div>
                <div class="skeleton-box skeleton-line" style="width:78%;"></div>
              </div>
              <div class="skeleton-box skeleton-pill" style="width:80px;"></div>
            </div>
          `).join("")}
        </div>
      `;
    }
    return `
      <div class="card" style="padding:16px;" aria-hidden="true">
        <div class="skeleton-box skeleton-title" style="width:34%;margin-bottom:12px;"></div>
        ${Array.from({ length: n }).map(() => `
          <div class="skeleton-row">
            <div class="skeleton-box skeleton-avatar"></div>
            <div style="flex:1;display:grid;gap:8px;">
              <div class="skeleton-box skeleton-line" style="width:48%;"></div>
              <div class="skeleton-box skeleton-line" style="width:74%;"></div>
            </div>
            <div class="skeleton-box skeleton-pill" style="width:82px;"></div>
          </div>
        `).join("")}
      </div>
    `;
  }
  let adminInactivityTimer = null;

  function resetAdminInactivityTimer() {
    clearTimeout(adminInactivityTimer);
    if (!state.user || state.user.role !== "admin") return;
    const mins = (adminDataCache.settings && adminDataCache.settings.inactivityTimeoutMinutes) || 15;
    adminInactivityTimer = setTimeout(() => {
      if (state.user && state.user.role === "admin") {
        window.signOutUser();
      }
    }, mins * 60 * 1000);
  }

  ["click", "keydown", "touchstart"].forEach((evName) => {
    document.addEventListener(evName, () => {
      if (state.user && state.user.role === "admin") resetAdminInactivityTimer();
    }, { passive: true });
  });

  let lastNotifFetchError = "";

  async function loadPublicPlatformConfig() {
    try {
      const res = await apiFetch(`/api/platform/public-config?t=${Date.now()}`, {
        cache: "no-store"
      });
      if (res && (res.ok || Array.isArray(res.notifications) || (res.config && Array.isArray(res.config.notifications)))) {
        const normalized = { ...res };
        if (!Array.isArray(normalized.notifications) && normalized.config && Array.isArray(normalized.config.notifications)) {
          normalized.notifications = normalized.config.notifications;
        }
        platformPublicConfig = normalized;
        lastNotifFetchError = "";
        updateNotifBadge();
        const modal = document.getElementById("vd-notif-modal");
        if (modal && !modal.classList.contains("hidden")) renderNotificationCenter();
      }
    } catch (e) {
      lastNotifFetchError = (e && e.message) ? String(e.message) : "Unable to load notifications";
    }
  }

  let adminConfig = null;
  let adminBugs = [];
  let hostTestResults = [];
  let hostTestRunning = false;
  const reportedBugFingerprints = new Map();

  let state = loadState();
  state.live.students = [];
  window.state = state;

  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  let dictationTimer = null;
  let dictationPaused = false;
  let dictationElapsed = 0;
  let pendingConsentCallback = null;
  let distractionEvents = [];
  let focusBound = false;
  let sessionPhotoUrls = [];
  let profilePassBoxOpen = false;
  let profileVerifiedPass = "";

  let socket = null;
  let localStream = null;
  let screenStream = null;
  let remoteStream = null;
  let teacherSocketId = null;
  let teacherName = "Teacher";
  let teacherPhoto = "";
  let teacherCamOn = true;
  let activeIceServers = ICE_SERVERS;
  let stageZoom = 1;
  let stageLayoutMode = "spotlight";
  let pinnedPeerId = null;
  let speakerMuted = false;
  let captionsEnabled = false;
  let captionsRec = null;
  let captionsClearTimer = null;

  let teacherRemoteZoom = 1;
  let teacherHardwareZoomed = false;
  let zoomCropStream = null;
  let zoomCropRaf = 0;
  let zoomCropVideo = null;
  let presenterSocketId = null;
  const peerVideoStreams = new Map();
  const peerAvatars = new Map();
  const peerConnections = new Map();
  let remoteWbHandler = null;
  let mediaRecorder = null;
  let recordedChunks = [];
  let recSessionId = null;
  let recChunkSeq = 0;

  const REC_DB_NAME = "vargdesk_recordings";
  let recDbPromise = null;
  function recDbOpen() {
    if (recDbPromise) return recDbPromise;
    recDbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error("IndexedDB not available")); return; }
      const req = indexedDB.open(REC_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("videos")) db.createObjectStore("videos");
        if (!db.objectStoreNames.contains("chunks")) db.createObjectStore("chunks");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { recDbPromise = null; reject(req.error); };
    });
    return recDbPromise;
  }
  function recDbRun(store, mode, fn) {
    return recDbOpen().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      let out;
      try { out = fn(tx.objectStore(store)); } catch (e) { reject(e); return; }
      tx.oncomplete = () => resolve(out ? out.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Storage write aborted"));
    }));
  }
  const recDbPut = (store, key, val) => recDbRun(store, "readwrite", (s) => s.put(val, key));
  const recDbGet = (store, key) => recDbRun(store, "readonly", (s) => s.get(key));
  const recDbDelete = (store, key) => recDbRun(store, "readwrite", (s) => s.delete(key));
  const recDbKeys = (store) => recDbRun(store, "readonly", (s) => s.getAllKeys());
  const recDbDeleteMany = (store, keys) => (keys.length ? recDbRun(store, "readwrite", (s) => { keys.forEach((k) => s.delete(k)); }) : Promise.resolve());

  function recFileName(title, mime) {
    const ext = /mp4/i.test(mime || "") ? "mp4" : "webm";
    const base = String(title || "VargDesk Recording").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "VargDesk-Recording";
    return base + "." + ext;
  }
  function downloadBlob(blob, title) {
    const a = document.createElement("a");
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = recFileName(title, blob.type);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function formatRecSize(bytes) {
    const n = Number(bytes) || 0;
    if (n >= 1048576) return (n / 1048576).toFixed(1) + " MB";
    return Math.max(1, Math.round(n / 1024)) + " KB";
  }

  async function finalizeRecording(sessionId, chunks, mime, meta) {
    const blob = new Blob(chunks, { type: mime || "video/webm" });
    const recId = "rec_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
    const entry = {
      id: recId,
      title: meta.title,
      batch_id: meta.batch_id || "",
      batch_name: meta.batch_name || "Live Class",
      date: new Date(meta.startedAt || Date.now()).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }),
      local: true,
      size: blob.size,
      mime: blob.type,
      url: ""
    };
    try {
      await recDbPut("videos", recId, blob);
    } catch (e) {
      downloadBlob(blob, entry.title);
      showToast("Could not store the recording inside the app, so it was downloaded to your device instead.");
      return null;
    }
    try {
      const keys = await recDbKeys("chunks");
      await recDbDeleteMany("chunks", keys.filter((k) => String(k).startsWith(sessionId + "|")));
    } catch (e) { }
    state.recordings.unshift(entry);
    saveState();
    if (!document.getElementById("screen-recordings")?.classList.contains("hidden")) renderRecordingsContent();
    return entry;
  }

  async function recSessionIsOrphan(sid) {
    if (!navigator.locks || !navigator.locks.request) return true;
    try { return await navigator.locks.request("vd-rec-" + sid, { ifAvailable: true }, (lock) => Boolean(lock)); } catch (e) { return true; }
  }

  async function recoverOrphanRecordings() {
    try {
      const keys = await recDbKeys("chunks");
      const sessions = {};
      keys.forEach((k) => {
        const parts = String(k).split("|");
        (sessions[parts[0]] = sessions[parts[0]] || []).push({ key: k, part: parts[1] });
      });
      let recovered = 0;
      for (const sid of Object.keys(sessions)) {
        if (!(await recSessionIsOrphan(sid))) continue;
        const items = sessions[sid];
        const chunkKeys = items.filter((i) => i.part !== "meta").map((i) => i.key).sort();
        const allKeys = items.map((i) => i.key);
        const blobs = [];
        for (const k of chunkKeys) {
          const b = await recDbGet("chunks", k);
          if (b) blobs.push(b);
        }
        if (!blobs.length) { await recDbDeleteMany("chunks", allKeys); continue; }
        const meta = (await recDbGet("chunks", sid + "|meta")) || {};
        const entry = await finalizeRecording(sid, blobs, blobs[0].type, {
          title: (meta.title || "Live Class Recording") + " (recovered)",
          batch_id: meta.batch_id,
          batch_name: meta.batch_name,
          startedAt: meta.startedAt
        });
        if (entry) recovered++;
      }
      if (recovered) showToast(recovered === 1 ? "An unsaved class recording was recovered. Check Recordings." : recovered + " unsaved class recordings were recovered. Check Recordings.");
    } catch (e) { }
  }

  function getBatchCode(batch) {
    if (!batch) return "VD-1201";
    return batch.join_code || DEFAULT_CODES[batch.id] || String(batch.id).toUpperCase();
  }

  function loadState() {
    try {
      const raw = localStorage.getItem("vargdesk_ui_state_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        const merged = { ...DEFAULT_STATE, ...parsed };
        merged.live = { ...DEFAULT_STATE.live, ...(parsed.live || {}), students: [] };
        return merged;
      }
    } catch (e) { }
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }

  function saveState() {
    try { localStorage.setItem("vargdesk_ui_state_v1", JSON.stringify(state)); } catch (e) { }
  }

  function isFrontPageActive() {
    if (document.getElementById("vargdesk-intro-splash")) return true;
    if (!state.user) return true;
    const authEl = document.getElementById("screen-auth");
    if (authEl && !authEl.classList.contains("hidden") && authEl.innerHTML.trim() !== "") return true;
    return false;
  }

  function runTransition(fn, ev, toDark, reverse) {
    if (!isFrontPageActive() && state.nanoEnabled !== false && typeof window.triggerNano === "function") {
      window.triggerNano(ev || null, fn, Boolean(toDark), Boolean(reverse));
    } else {
      fn();
    }
  }

  let admin2faSession = null;
  let admin2faCooldownLeft = 0;
  let admin2faCooldownTimer = null;

  function stopAdmin2faCooldown() {
    if (admin2faCooldownTimer) {
      clearInterval(admin2faCooldownTimer);
      admin2faCooldownTimer = null;
    }
    admin2faCooldownLeft = 0;
  }

  function startAdmin2faCooldown(secs) {
    stopAdmin2faCooldown();
    admin2faCooldownLeft = secs;
    const syncBtn = () => {
      const btn = document.getElementById("btn-admin-2fa-resend");
      if (!btn) return;
      if (admin2faCooldownLeft > 0) {
        btn.disabled = true;
        btn.textContent = `Resend OTP in ${admin2faCooldownLeft}s`;
      } else {
        btn.disabled = false;
        btn.textContent = "Resend OTP";
      }
    };
    syncBtn();
    admin2faCooldownTimer = setInterval(() => {
      admin2faCooldownLeft -= 1;
      if (admin2faCooldownLeft <= 0) {
        stopAdmin2faCooldown();
      }
      syncBtn();
    }, 1000);
  }

  function vdWaveSvg() {
    return '<svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">' +
      '<path class="wv wv0" fill="#142336" d="M-1500 -30C-300 -70 300 20 1500 -30V1500H-1500Z"/>' +
      '<path class="wv wv1" fill="#1B2F49" d="M-1500 135C-1300 135 -1100 125 -900 125C-300 125 -120 130 60 105S170 175 280 130S420 50 1500 60V1500H-1500Z"/>' +
      '<path class="wv wv2" fill="#233B59" d="M-1500 195C-1200 195 -300 190 -120 185C50 170 160 245 270 195S400 115 1500 130V1500H-1500Z"/>' +
      '<path class="wv wv3" fill="#2C4A6E" d="M-1500 255C-1200 255 -300 250 -120 245C60 225 170 305 280 255S410 180 1500 193V1500H-1500Z"/>' +
      '<path class="wv wv4" fill="#3B5B78" d="M-1500 295C-1200 295 -300 290 -120 288C60 268 175 345 285 298S415 228 1500 238V1500H-1500Z"/>' +
      '<path class="wv wv5" fill="#527290" d="M-1500 330C-1200 330 -300 325 -120 322C65 305 180 372 290 332S420 270 1500 277V1500H-1500Z"/>' +
      '<path class="wv wv6" fill="#C58B2A" d="M-1500 358C-1200 358 -300 352 -120 350C70 335 185 395 295 362S425 310 1500 315V1500H-1500Z"/>' +
      '</svg>';
  }

  function vdEnsureWaves() {
    let w = document.getElementById("vd-wave-bg");
    if (!w) {
      w = document.createElement("div");
      w.id = "vd-wave-bg";
      w.setAttribute("aria-hidden", "true");
      w.innerHTML = vdWaveSvg();
      document.body.appendChild(w);
    }
    return w;
  }

  function vdOnAuthScreen(on) {
    document.body.classList.toggle("vd-on-auth", on);
    if (!on) document.body.classList.remove("vd-auth-ready");
    const w = on ? vdEnsureWaves() : document.getElementById("vd-wave-bg");
    if (w) w.classList.toggle("hidden", !on);
  }


  function vdPlayLoginArrowTransition(btn, onNextPanel) {
    const reduced = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (reduced || !btn) {
      onNextPanel && onNextPanel();
      return;
    }
    const existing = document.getElementById("vd-login-portal");
    if (existing) existing.remove();

    const rect = btn.getBoundingClientRect();
    const startX = rect.left + rect.width * 0.5;
    const startY = rect.top + rect.height * 0.5;
    const edgeX = window.innerWidth - 18;
    const dx = Math.max(80, edgeX - startX);

    btn.classList.add("is-launching");

    const portal = document.createElement("div");
    portal.id = "vd-login-portal";
    portal.className = "vd-login-portal";
    portal.setAttribute("aria-hidden", "true");
    portal.innerHTML =
      '<div class="vd-portal-curtain"></div>' +
      '<div class="vd-portal-trail"></div>' +
      '<div class="vd-portal-dart">' +
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>' +
      '</svg>' +
      '</div>';

    const dart = portal.querySelector(".vd-portal-dart");
    const trail = portal.querySelector(".vd-portal-trail");
    dart.style.left = startX + "px";
    dart.style.top = startY + "px";
    trail.style.left = startX + "px";
    trail.style.top = startY + "px";
    trail.style.setProperty("--vd-trail-w", dx + "px");
    dart.style.setProperty("--vd-dart-dx", dx + "px");

    document.body.appendChild(portal);
    void portal.offsetWidth;
    portal.classList.add("stage-shoot");

    setTimeout(() => {
      portal.classList.add("stage-merge");
    }, 340);

    setTimeout(() => {
      onNextPanel && onNextPanel();
      btn.classList.remove("is-launching");
      portal.classList.add("stage-reveal");
    }, 640);

    setTimeout(() => {
      portal.remove();
    }, 1180);
  }


  function openOtpVerifyScreen(email, hp, viaNano = false) {
    const existing = document.getElementById("vd-otp-screen");
    if (existing) existing.remove();

    let resendTimer = null;
    let resendLeft = 30;
    let verifying = false;
    let closed = false;

    const screen = document.createElement("div");
    screen.id = "vd-otp-screen";
    screen.className = "vd-otp-screen";
    screen.setAttribute("role", "dialog");
    screen.setAttribute("aria-modal", "true");
    screen.setAttribute("aria-label", "Verify OTP");

    const boxesHtml = Array.from({ length: 6 }, (_, i) =>
      '<input class="vd-otp-box" type="text" inputmode="numeric" maxlength="1" pattern="[0-9]" autocomplete="one-time-code" data-idx="' + i + '" style="--i:' + i + '" aria-label="Digit ' + (i + 1) + '">'
    ).join("");

    const petalsHtml = Array.from({ length: 6 }, (_, i) =>
      '<span class="vd-petal" style="--p:' + i + '"></span>'
    ).join("");

    screen.innerHTML =
      '<div class="vd-otp-topbar">' +
      '<button type="button" class="vd-otp-back" id="vd-otp-back-btn">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>' +
      '<span>Back</span></button>' +
      '</div>' +
      '<div class="vd-otp-body">' +
      '<div class="vd-otp-mail-wrap" aria-hidden="true">' +
      '<div class="vd-otp-mail-circle">' +
      '<svg class="vd-otp-mail-svg" viewBox="0 0 48 48" width="46" height="46" fill="none">' +
      '<rect x="6" y="12" width="36" height="24" rx="5" fill="#2C4A6E"/>' +
      '<path d="M7.5 14.5 24 26.5 40.5 14.5" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>' +
      '<span class="vd-otp-mail-dot"></span>' +
      '</div>' +
      '</div>' +
      '<h2 class="vd-otp-title" id="vd-otp-title">Check your email</h2>' +
      '<p class="vd-otp-sub" id="vd-otp-sub">Enter the code sent to <strong>' + escapeHtml(email) + '</strong></p>' +
      '<div class="vd-otp-stage" id="vd-otp-stage">' +
      '<div class="vd-otp-boxes" id="vd-otp-boxes">' + boxesHtml + '</div>' +
      '<div class="vd-otp-spinner" id="vd-otp-spinner" aria-hidden="true">' + petalsHtml + '</div>' +
      '<div class="vd-otp-success" id="vd-otp-success" aria-hidden="true">' +
      '<div class="vd-otp-badge">' +
      '<svg viewBox="0 0 52 52" width="54" height="54" fill="none">' +
      '<path class="vd-otp-check-path" d="M14 27.5 22.5 36 38.5 18" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '<div class="vd-otp-footer" id="vd-otp-footer">' +
      '<span id="vd-otp-resend-text">Resend code in 30s</span>' +
      '<button type="button" class="vd-otp-resend-btn hidden" id="vd-otp-resend-btn">Resend code</button>' +
      '</div>' +
      '<button type="button" class="vd-otp-done-btn hidden" id="vd-otp-done-btn">Continue to VargDesk</button>' +
      '</div>';

    if (viaNano) screen.classList.add("is-nano-instant");
    document.body.appendChild(screen);
    requestAnimationFrame(() => screen.classList.add("is-open"));

    const titleEl = screen.querySelector("#vd-otp-title");
    const subEl = screen.querySelector("#vd-otp-sub");
    const boxes = Array.from(screen.querySelectorAll(".vd-otp-box"));
    const resendText = screen.querySelector("#vd-otp-resend-text");
    const resendBtn = screen.querySelector("#vd-otp-resend-btn");
    const doneBtn = screen.querySelector("#vd-otp-done-btn");
    const backBtn = screen.querySelector("#vd-otp-back-btn");

    const closeScreen = () => {
      if (closed) return;
      closed = true;
      clearInterval(resendTimer);
      screen.classList.remove("is-open");
      setTimeout(() => screen.remove(), 340);
    };

    const startResendCountdown = () => {
      clearInterval(resendTimer);
      resendLeft = 30;
      resendText.classList.remove("hidden");
      resendBtn.classList.add("hidden");
      resendText.textContent = "Resend code in " + resendLeft + "s";
      resendTimer = setInterval(() => {
        resendLeft -= 1;
        if (resendLeft <= 0) {
          clearInterval(resendTimer);
          resendText.classList.add("hidden");
          resendBtn.classList.remove("hidden");
        } else {
          resendText.textContent = "Resend code in " + resendLeft + "s";
        }
      }, 1000);
    };

    startResendCountdown();
    setTimeout(() => boxes[0]?.focus(), 380);

    backBtn.onclick = () => {
      if (state.nanoEnabled !== false && typeof window.triggerNano === "function") {
        const r = backBtn.getBoundingClientRect();
        window.triggerNano(
          { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 },
          closeScreen,
          Boolean(state.dark),
          true
        );
      } else {
        closeScreen();
      }
    };

    resendBtn.onclick = async () => {
      resendBtn.disabled = true;
      resendBtn.textContent = "Sending...";
      try {
        await apiFetch("/api/auth/send-otp", {
          method: "POST",
          body: JSON.stringify({ identifier: email, channel: "email", purpose: "login", website: hp || "" })
        });
        screen.classList.remove("is-error");
        titleEl.textContent = "Check your email";
        subEl.innerHTML = "New code sent to <strong>" + escapeHtml(email) + "</strong>";
        boxes.forEach((b) => { b.value = ""; b.classList.remove("is-filled"); });
        boxes[0]?.focus();
        startResendCountdown();
      } catch (err) {
        subEl.textContent = err?.message || "Could not resend code.";
      } finally {
        resendBtn.disabled = false;
        resendBtn.textContent = "Resend code";
      }
    };

    const enterDashboard = () => {
      closeScreen();
      tourLoginFlag = true;
      goHome();
      if (state.needsCoachingSetup) openCoachingSetupModal();
    };

    doneBtn.onclick = enterDashboard;

    const verifyCode = async () => {
      const code = boxes.map((b) => b.value).join("");
      if (code.length !== 6 || verifying || closed) return;
      verifying = true;
      screen.classList.remove("is-error");
      screen.classList.add("is-checking");
      titleEl.textContent = "Checking your code";
      subEl.innerHTML = "Verifying <strong>" + escapeHtml(email) + "</strong>";
      boxes.forEach((b) => b.blur());

      const minSpin = new Promise((r) => setTimeout(r, 920));
      try {
        const [res] = await Promise.all([
          apiFetch("/api/auth/login", {
            method: "POST",
            body: JSON.stringify({
              identifier: email,
              password: "",
              otp: code,
              loginMethod: "otp",
              website: hp || ""
            })
          }),
          minSpin
        ]);
        if (closed) return;
        state.user = res.user;
        state.userToken = res.token || "";
        if (res.user?.role === "teacher" && !state.coaching?.name) state.needsCoachingSetup = true;
        saveState();
        syncFromBackend().catch(() => {});

        clearInterval(resendTimer);
        screen.classList.remove("is-checking");
        screen.classList.add("is-verified");
        titleEl.textContent = "You're verified";
        subEl.textContent = "Your email is confirmed.";
        doneBtn.classList.remove("hidden");
        backBtn.classList.add("hidden");
        setTimeout(() => {
          if (!closed) enterDashboard();
        }, 1250);
      } catch (err) {
        await minSpin;
        if (closed) return;
        verifying = false;
        screen.classList.remove("is-checking");
        screen.classList.add("is-error");
        titleEl.textContent = "Let's try again";
        subEl.textContent = err?.message || "That code isn't right";
        boxes.forEach((b) => { b.value = ""; b.classList.remove("is-filled"); });
        setTimeout(() => {
          boxes[0]?.focus();
        }, 280);
      }
    };

    boxes.forEach((box, idx) => {
      box.addEventListener("input", () => {
        const digit = String(box.value || "").replace(/\D/g, "").slice(-1);
        box.value = digit;
        box.classList.toggle("is-filled", Boolean(digit));
        screen.classList.remove("is-error");
        if (digit && idx < boxes.length - 1) {
          boxes[idx + 1].focus();
        }
        if (boxes.every((b) => b.value.length === 1)) {
          verifyCode();
        }
      });

      box.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && !box.value && idx > 0) {
          boxes[idx - 1].focus();
          boxes[idx - 1].value = "";
          boxes[idx - 1].classList.remove("is-filled");
        } else if (e.key === "ArrowLeft" && idx > 0) {
          boxes[idx - 1].focus();
        } else if (e.key === "ArrowRight" && idx < boxes.length - 1) {
          boxes[idx + 1].focus();
        }
      });

      box.addEventListener("paste", (e) => {
        e.preventDefault();
        const text = String((e.clipboardData || window.clipboardData)?.getData("text") || "").replace(/\D/g, "").slice(0, 6);
        if (!text) return;
        text.split("").forEach((ch, k) => {
          if (boxes[k]) {
            boxes[k].value = ch;
            boxes[k].classList.add("is-filled");
          }
        });
        const focusIdx = Math.min(text.length, 5);
        boxes[focusIdx]?.focus();
        if (text.length === 6) verifyCode();
      });
    });
  }

  function vdSyncWaves(mode, intro) {
    const w = vdEnsureWaves();
    ["login", "signup", "forgot"].forEach((m) => w.classList.toggle("m-" + m, m === mode));
    w.classList.toggle("vd-wave-intro", Boolean(intro));
    if (!intro) document.body.classList.add("vd-auth-ready");
  }

  function showIntroSplash(onDone) {
    const existing = document.getElementById("vargdesk-intro-splash");
    if (existing) existing.remove();

    const reduced = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const loggedIn = Boolean(state.user);

    const splash = document.createElement("div");
    splash.id = "vargdesk-intro-splash";
    splash.className = "vi-splash";
    splash.setAttribute("aria-label", "Loading VargDesk");
    const wordHtml = "VargDesk".split("").map((ch, i) =>
      '<span class="vi-ch" style="--i:' + i + '">' + ch + '</span>'
    ).join("");
    splash.innerHTML =
      '<div class="vi-orb vi-orb-a" aria-hidden="true"></div>' +
      '<div class="vi-orb vi-orb-b" aria-hidden="true"></div>' +
      '<div class="vi-lockup">' +
      '<div class="vi-logo-wrap">' +
      '<span class="vi-ring vi-ring-1" aria-hidden="true"></span>' +
      '<span class="vi-ring vi-ring-2" aria-hidden="true"></span>' +
      '<div class="vi-logo"><img src="logo.png" alt="VargDesk"></div>' +
      '</div>' +
      '<div class="vi-word-wrap">' +
      '<div class="vi-word">' + wordHtml + '</div>' +
      '<div class="vi-bar" aria-hidden="true"></div>' +
      '<div class="vi-tag">Smart Classroom</div>' +
      '</div>' +
      '</div>';
    document.body.appendChild(splash);

    const lockup = splash.querySelector(".vi-lockup");
    const timers = [];
    const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
    let handedOff = false;
    let finished = false;

    const finishPlain = () => {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      if (!handedOff) { handedOff = true; onDone && onDone(); }
      splash.classList.add("s-out");
      setTimeout(() => splash.remove(), 600);
    };

    const handoffAuth = (instant) => {
      if (handedOff) return;
      handedOff = true;
      window.__vdIntroPending = !instant;
      onDone && onDone();
      window.__vdIntroPending = false;

      const shell = document.querySelector(".vd-auth-shell");
      const wave = document.getElementById("vd-wave-bg");
      const row = document.querySelector(".vd-auth-brand-row");
      const ring = document.querySelector(".vd-auth-hero .vd-ig-ring");
      if (instant || !shell || !wave || !row || !ring) {
        if (shell) shell.classList.remove("vd-auth-intro", "vd-auth-lockwait");
        if (wave) wave.classList.remove("vd-wave-intro");
        document.body.classList.add("vd-auth-ready");
        finished = true;
        splash.remove();
        return;
      }

      void shell.offsetWidth;
      const from = lockup.getBoundingClientRect();
      const to = row.getBoundingClientRect();
      const s = ring.getBoundingClientRect().width / 78;
      const dx = to.left - from.left;
      const dy = to.top - from.top;

      requestAnimationFrame(() => {
        splash.classList.add("s3");
        lockup.style.transform = "translate(" + dx + "px," + dy + "px) scale(" + s + ")";
        wave.classList.remove("vd-wave-intro");
        shell.classList.remove("vd-auth-intro");
        later(() => document.body.classList.add("vd-auth-ready"), 650);
        later(() => {
          finished = true;
          shell.classList.remove("vd-auth-lockwait");
          splash.remove();
        }, 1000);
      });
    };

    splash.addEventListener("click", () => {
      if (finished) return;
      if (loggedIn || reduced) finishPlain();
      else { timers.forEach(clearTimeout); handoffAuth(true); }
    }, { once: true });

    if (reduced) {
      splash.classList.add("s1", "s2", "s2b", "vi-static");
      later(finishPlain, 250);
      return;
    }

    later(() => splash.classList.add("s1"), 40);
    later(() => splash.classList.add("s2"), 620);
    later(() => splash.classList.add("s2b"), 1180);
    if (loggedIn) later(finishPlain, 1780);
    else later(() => handoffAuth(false), 2050);
  }

  function showToast() {
    const el = document.getElementById("toast");
    if (el) el.classList.add("hidden");
  }

  function applyTheme() {
    document.body.classList.toggle("dark", Boolean(state.dark));
    if (state.accentColor) {
      document.documentElement.style.setProperty("--primary", state.accentColor);
    }
    window.nanoEnabled = state.nanoEnabled !== false;
  }

  function updateHeader() {
    const header = document.getElementById("app-header");
    if (!header) return;
    if (!state.user) {
      header.classList.add("hidden");
      return;
    }
    header.classList.remove("hidden");
    const isAdmin = state.user.role === "admin";
    const initials = getInitials(state.user.name);
    const photo = getProfilePhoto();
    const avatarEl = document.getElementById("header-user-avatar");
    if (avatarEl) {
      avatarEl.innerHTML = photo ? `<img src="${photo}" alt="You" />` : escapeHtml(initials);
    }
    const coachEl = document.getElementById("header-coaching");
    if (coachEl) coachEl.textContent = isAdmin ? "Admin Control" : state.coachingName;

    const navSub = document.getElementById("nav-btn-subscription");
    const navAtt = document.getElementById("nav-btn-attendance");
    if (navSub) navSub.classList.toggle("hidden", state.user.role !== "teacher" && state.user.role !== "admin");
    if (navAtt) navAtt.classList.toggle("hidden", state.user.role !== "teacher");
    updateNotifBadge();
  }

  function getNotifReadStorageKey() {
    const uid = state.user && (state.user.id || state.user.email || state.user.role) || "guest";
    return "vargdesk_read_notifs_" + String(uid);
  }

  function getReadNotifIds() {
    try {
      const raw = JSON.parse(localStorage.getItem(getNotifReadStorageKey()) || "[]");
      return Array.isArray(raw) ? new Set(raw.map(String)) : new Set();
    } catch (e) {
      return new Set();
    }
  }

  function saveReadNotifIds(idSet) {
    try {
      localStorage.setItem(getNotifReadStorageKey(), JSON.stringify(Array.from(idSet).slice(-100)));
    } catch (e) { }
  }

  function getUserNotifications() {
    const role = String((state.user && state.user.role) || "student").toLowerCase();
    const pubList = (platformPublicConfig && Array.isArray(platformPublicConfig.notifications))
      ? platformPublicConfig.notifications
      : [];
    const adminList = (role === "admin" && adminDataCache && Array.isArray(adminDataCache.notifications))
      ? adminDataCache.notifications
      : [];
    const list = pubList.length ? pubList : adminList;
    if (role === "admin") return list;
    return list.filter((n) => {
      if (!n) return false;
      const t = String(n.target || "all").trim().toLowerCase();
      if (t === "all" || t === "all_users" || t === "all users" || t === "announcement" || t === "announcements" || t === "platform") {
        return true;
      }
      if (role === "teacher") return t === "teacher" || t === "teachers";
      if (role === "student") return t === "student" || t === "students";
      return t === role;
    });
  }

  function formatNotifTime(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    } catch (e) {
      return "";
    }
  }


  function bindInstantValidTick(inputEl, validatorFn) {
    if (!inputEl) return;
    const wrap = inputEl.closest(".vd-valid-wrap");
    if (!wrap) return;
    const sync = () => {
      const ok = !inputEl.disabled && Boolean(validatorFn(String(inputEl.value || "").trim()));
      wrap.classList.toggle("is-valid", ok);
    };
    inputEl.addEventListener("input", sync);
    inputEl.addEventListener("change", sync);
    sync();
  }

  function setButtonSendState(btn, status, labelText) {
    if (!btn) return;
    if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent.trim();
    if (btn._vdResetTimer) {
      clearTimeout(btn._vdResetTimer);
      btn._vdResetTimer = null;
    }
    if (status === "sending") {
      btn.disabled = true;
      btn.classList.remove("vd-btn-sent");
      btn.classList.add("vd-btn-progress");
      btn.textContent = labelText || "Sending...";
      return;
    }
    if (status === "sent") {
      btn.disabled = true;
      btn.classList.remove("vd-btn-progress");
      btn.classList.add("vd-btn-sent");
      btn.textContent = labelText || "Sent ✓";
      btn._vdResetTimer = setTimeout(() => {
        if (!btn.isConnected) return;
        btn.classList.remove("vd-btn-sent");
        btn.disabled = false;
        btn.textContent = btn.dataset.origLabel || "Send";
      }, 1800);
      return;
    }
    btn.classList.remove("vd-btn-progress", "vd-btn-sent");
    btn.disabled = false;
    btn.textContent = btn.dataset.origLabel || labelText || "Send";
  }

  function updateNotifBadge() {
    const badges = [
      document.getElementById("notif-badge"),
      document.getElementById("notif-badge-top")
    ].filter(Boolean);
    if (!badges.length) return;
    if (!state.user) {
      badges.forEach((b) => b.classList.add("hidden"));
      return;
    }
    const items = getUserNotifications();
    const readIds = getReadNotifIds();
    const unread = items.filter((n) => n && n.id && !readIds.has(String(n.id))).length;
    badges.forEach((b) => {
      if (unread > 0) {
        b.textContent = unread > 9 ? "9+" : String(unread);
        b.classList.remove("hidden");
      } else {
        b.textContent = "0";
        b.classList.add("hidden");
      }
    });
  }

  function renderNotificationCenter() {
    const listEl = document.getElementById("vd-notif-list");
    const markAllBtn = document.getElementById("vd-notif-mark-all");
    if (!listEl) return;
    const items = getUserNotifications();
    const readIds = getReadNotifIds();
    const unreadCount = items.filter((n) => n && n.id && !readIds.has(String(n.id))).length;
    if (markAllBtn) markAllBtn.disabled = unreadCount === 0;
    if (!items.length) {
      const emptyMsg = lastNotifFetchError
        ? `Could not load notifications (${escapeHtml(lastNotifFetchError)}).`
        : "No notifications yet.";
      listEl.innerHTML = `<div class="vd-notif-empty">${emptyMsg}</div>`;
      return;
    }
    listEl.innerHTML = items.map((n) => {
      const id = String(n.id || "");
      const isUnread = id && !readIds.has(id);
      const targetLabel = n.target === "teacher" ? "Teachers" : (n.target === "student" ? "Students" : "Announcement");
      return `
        <button type="button" class="vd-notif-item ${isUnread ? "unread" : ""}" onclick="markNotifRead('${escapeHtml(id)}')">
          <div class="vd-notif-item-top">
            <span class="vd-notif-item-title">${escapeHtml(n.title || "Notification")}</span>
            ${isUnread ? `<span class="vd-notif-unread-dot" aria-label="Unread"></span>` : ""}
          </div>
          <div class="vd-notif-item-body">${escapeHtml(n.message || "")}</div>
          <div class="vd-notif-item-meta">${escapeHtml(targetLabel)}${n.createdAt ? " · " + escapeHtml(formatNotifTime(n.createdAt)) : ""}</div>
        </button>
      `;
    }).join("");
  }


  let vdSubState = { loaded: false, plans: [], current: null, gateway: null, error: "", loading: false , billingCycle: "monthly" , detailPlanId: "" };

  function getDefaultTeacherPlans() {
    return [
      { id: "plan_free", name: "Free", price: 0, monthlyPrice: 0, annualPrice: 0, cycle: "monthly", maxBatches: 2, maxStudents: 30, badge: "Starter" },
      { id: "plan_pro", name: "Pro Teacher", price: 499, monthlyPrice: 499, annualPrice: 4790, annualMonthlyEquivalent: 399, discountPercent: 20, cycle: "monthly", maxBatches: 10, maxStudents: 500, badge: "Popular" },
      { id: "plan_coaching", name: "Teacher Plus", price: 875, monthlyPrice: 875, annualPrice: 8400, annualMonthlyEquivalent: 700, discountPercent: 20, cycle: "monthly", maxBatches: 50, maxStudents: 1500, badge: "Best Value" },
      { id: "plan_coaching_plus", name: "Coaching Plus", price: 1725, monthlyPrice: 1725, annualPrice: 16560, annualMonthlyEquivalent: 1380, discountPercent: 20, cycle: "monthly", maxBatches: 100, maxStudents: 5000, comingSoon: true, badge: "Coming Soon" }
    ];
  }

  async function vdFetchSubscriptionPlans() {
    if (vdSubState.loading) return;
    vdSubState.loading = true;
    vdSubState.error = "";
    try {
      const res = await apiFetch("/api/subscriptions/plans");
      vdSubState.plans = Array.isArray(res.plans) && res.plans.length ? res.plans : getDefaultTeacherPlans();
      vdSubState.current = res.currentSubscription || { planId: "plan_free", planName: "Free", status: "active" };
      vdSubState.gateway = res.gateway || { provider: "razorpay", configured: false, mode: "test" };
      vdSubState.loaded = true;
    } catch (err) {
      if (!vdSubState.plans.length) vdSubState.plans = getDefaultTeacherPlans();
      vdSubState.error = err?.message || "Could not load live billing status.";
    } finally {
      vdSubState.loading = false;
      if (typeof renderSubscriptionScreen === "function" && !document.getElementById("screen-subscription")?.classList.contains("hidden")) renderSubscriptionScreen();
      if (state.settingsTab === "subscription") renderSettingsContent();
    }
  }

  function vdLoadRazorpayScript() {
    return new Promise((resolve, reject) => {
      if (typeof window.Razorpay === "function") return resolve();
      const existing = document.getElementById("vd-razorpay-sdk");
      if (existing) {
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error("Razorpay Checkout failed to load.")), { once: true });
        return;
      }
      const s = document.createElement("script");
      s.id = "vd-razorpay-sdk";
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Razorpay Checkout failed to load."));
      document.head.appendChild(s);
    });
  }

  window.setSubCycle = function (cycle) {
    vdSubState.billingCycle = cycle === "yearly" ? "yearly" : "monthly";
    if (!document.getElementById("screen-subscription")?.classList.contains("hidden")) renderSubscriptionScreen();
    if (state.settingsTab === "subscription") renderSettingsContent();
  };

  window.openPlanDetails = function (planId, ev) {
    vdSubState.detailPlanId = String(planId || "");
    runTransition(() => {
      if (!document.getElementById("screen-subscription")?.classList.contains("hidden")) renderSubscriptionScreen();
      if (state.settingsTab === "subscription") renderSettingsContent();
      window.scrollTo({ top: 0, behavior: "auto" });
    }, ev, false, false);
  };

  window.closePlanDetails = function (ev) {
    vdSubState.detailPlanId = "";
    runTransition(() => {
      if (!document.getElementById("screen-subscription")?.classList.contains("hidden")) renderSubscriptionScreen();
      if (state.settingsTab === "subscription") renderSettingsContent();
      window.scrollTo({ top: 0, behavior: "auto" });
    }, ev, false, false);
  };

  window.startRazorpayCheckout = async function (planId) {
    const errBox = document.getElementById("vd-sub-msg");
    const showSubMsg = (text, isErr) => {
      if (!errBox) return;
      errBox.textContent = text;
      errBox.classList.remove("hidden", "is-err", "is-ok");
      errBox.classList.add(isErr ? "is-err" : "is-ok");
    };
    const billingCycle = vdSubState.billingCycle === "yearly" ? "yearly" : "monthly";
    const planObj = (vdSubState.plans || []).find((p) => String(p.id) === String(planId));
    const useAutoRenew = Boolean(planObj && (billingCycle === "yearly" ? planObj.autoRenewYearly : planObj.autoRenewMonthly));
    showSubMsg("Opening secure Razorpay checkout...", false);
    try {
      await vdLoadRazorpayScript();
      if (useAutoRenew) {
        const sub = await apiFetch("/api/payments/razorpay/create-subscription", {
          method: "POST",
          body: JSON.stringify({ planId, billingCycle })
        });
        const rzp = new window.Razorpay({
          key: sub.keyId,
          subscription_id: sub.subscriptionId,
          name: "VargDesk",
          description: sub.planName + (sub.billingCycle === "yearly" ? " (Annual Auto-Renew)" : " (Monthly Auto-Renew)"),
          prefill: sub.prefill || {},
          theme: { color: "#1B2F49" },
          handler: async (resp) => {
            showSubMsg("Verifying subscription...", false);
            try {
              const v = await apiFetch("/api/payments/razorpay/verify-subscription", {
                method: "POST",
                body: JSON.stringify(resp)
              });
              vdSubState.current = {
                planId: v.planId,
                planName: v.planName,
                billingCycle: v.billingCycle || billingCycle,
                autoRenew: true,
                subscriptionId: v.subscriptionId,
                status: "active",
                txnId: v.txnId
              };
              vdSubState.loaded = true;
              if (!document.getElementById("screen-subscription")?.classList.contains("hidden")) renderSubscriptionScreen();
              else renderSettingsContent();
              const okBox = document.getElementById("vd-sub-msg");
              if (okBox) {
                okBox.textContent = v.planName + " auto-renew is now active!";
                okBox.classList.remove("hidden", "is-err");
                okBox.classList.add("is-ok");
              }
            } catch (vErr) {
              showSubMsg(vErr?.message || "Subscription verification failed.", true);
            }
          },
          modal: {
            ondismiss: () => showSubMsg("Payment cancelled.", true)
          }
        });
        rzp.on("payment.failed", (resp) => {
          showSubMsg(resp?.error?.description || "Payment failed. Please try again.", true);
        });
        rzp.open();
        return;
      }
      const order = await apiFetch("/api/payments/razorpay/create-order", {
        method: "POST",
        body: JSON.stringify({ planId, billingCycle })
      });
      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency || "INR",
        name: "VargDesk",
        description: order.planName + (order.billingCycle === "yearly" ? " (Annual)" : " (Monthly)") + " Subscription",
        order_id: order.orderId,
        prefill: order.prefill || {},
        theme: { color: "#1B2F49" },
        handler: async (resp) => {
          showSubMsg("Verifying payment...", false);
          try {
            const v = await apiFetch("/api/payments/razorpay/verify", {
              method: "POST",
              body: JSON.stringify(resp)
            });
            vdSubState.current = { planId: v.planId, planName: v.planName, billingCycle: v.billingCycle || billingCycle, status: "active", txnId: v.txnId };
            vdSubState.loaded = true;
            if (!document.getElementById("screen-subscription")?.classList.contains("hidden")) renderSubscriptionScreen();
            else renderSettingsContent();
            const okBox = document.getElementById("vd-sub-msg");
            if (okBox) {
              okBox.textContent = v.planName + " plan is now active!";
              okBox.classList.remove("hidden", "is-err");
              okBox.classList.add("is-ok");
            }
          } catch (vErr) {
            showSubMsg(vErr?.message || "Payment verification failed.", true);
          }
        },
        modal: {
          ondismiss: () => showSubMsg("Payment cancelled.", true)
        }
      });
      rzp.on("payment.failed", (resp) => {
        showSubMsg(resp?.error?.description || "Payment failed. Please try again.", true);
      });
      rzp.open();
    } catch (err) {
      showSubMsg(err?.message || "Razorpay checkout could not start.", true);
    }
  };

  function vdSubCheckIcon() {
    return `<span class="vd-plan-check" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>`;
  }

  function vdSubPlanMeta(planId) {
    if (planId === "plan_coaching_plus") {
      return {
        tierClass: "is-coming-soon",
        badge: "Coming Soon",
        extras: ["Built for coaching institutes", "Advanced multi-teacher tools"]
      };
    }
    if (planId === "plan_coaching") {
      return {
        tierClass: "is-executive",
        badge: "Best Value",
        extras: ["Attendance exports", "Priority support"]
      };
    }
    if (planId === "plan_pro") {
      return {
        tierClass: "is-popular",
        badge: "Popular",
        extras: ["Attendance reports", "Priority email support"]
      };
    }
    return {
      tierClass: "is-starter",
      badge: "",
      extras: ["Live classes & attendance", "Assignments & alerts"]
    };
  }

  function vdPlanDetailSpec(planId) {
    if (planId === "plan_coaching_plus") {
      return {
        audience: "Upcoming institute-grade plan designed for coaching academies. Currently in development.",
        sections: [
          {
            title: "Availability",
            rows: [
              ["Status", "Coming soon"],
              ["Planned monthly price", "INR 1,725/month"],
              ["Planned annual price", "INR 16,560/year (20% off)"]
            ]
          },
          {
            title: "Planned Capacity",
            rows: [
              ["Active batches", "Designed for large multi-batch institutes"],
              ["Total students", "Expanded student capacity across batches"],
              ["Institute features", "Dedicated coaching workflows coming soon"]
            ]
          }
        ]
      };
    }
    if (planId === "plan_coaching") {
      return {
        audience: "For established coaching institutes running multiple batches and large student rosters.",
        sections: [
          {
            title: "Classrooms & Capacity",
            rows: [
              ["Active batches", "Up to 50 batches across your institute"],
              ["Total students", "Up to 1,500 unique students across all batches"],
              ["Live classes", "Unlimited scheduled and instant live sessions"],
              ["Batch join codes", "Unique join codes with automatic seat counting"]
            ]
          },
          {
            title: "Attendance & Operations",
            rows: [
              ["Attendance tracking", "Live session presence and distraction monitoring"],
              ["Exports & reports", "CSV attendance exports for institute records"],
              ["Assignments & notices", "Batch-wide homework, links, and alerts"]
            ]
          },
          {
            title: "Support & Reliability",
            rows: [
              ["Support channel", "Priority email and onboarding assistance"],
              ["Security", "Server-verified billing and role-based access"]
            ]
          }
        ]
      };
    }
    if (planId === "plan_pro") {
      return {
        audience: "For independent teachers managing regular online batches who need room to grow.",
        sections: [
          {
            title: "Classrooms & Capacity",
            rows: [
              ["Active batches", "Up to 10 batches"],
              ["Total students", "Up to 500 unique students across all batches"],
              ["Live classes", "Scheduled and instant live classrooms"],
              ["Batch join codes", "One-tap join codes with automatic limit checks"]
            ]
          },
          {
            title: "Attendance & Operations",
            rows: [
              ["Attendance tracking", "Live presence logs per session"],
              ["Exports & reports", "Attendance history and downloadable reports"],
              ["Assignments & notices", "Homework, attachments, and student alerts"]
            ]
          },
          {
            title: "Support & Reliability",
            rows: [
              ["Support channel", "Priority email support"],
              ["Security", "Server-verified billing and role-based access"]
            ]
          }
        ]
      };
    }
    return {
      audience: "For individual educators getting started with online batches and attendance tracking.",
      sections: [
        {
          title: "Classrooms & Capacity",
          rows: [
            ["Active batches", "Up to 2 batches"],
            ["Total students", "Up to 30 unique students across all batches"],
            ["Live classes", "Core live classroom hosting"],
            ["Batch join codes", "Simple join codes for quick onboarding"]
          ]
        },
        {
          title: "Attendance & Operations",
          rows: [
            ["Attendance tracking", "Basic session attendance logs"],
            ["Assignments & notices", "Post homework and class updates"]
          ]
        },
        {
          title: "Support & Reliability",
          rows: [
            ["Support channel", "Standard email support"],
            ["Upgrades", "Upgrade anytime without losing batch data"]
          ]
        }
      ]
    };
  }

  function renderPlanDetailViewHtml(plan, isStandalone) {
    const pid = String(plan.id || "");
    const cycle = vdSubState.billingCycle === "yearly" ? "yearly" : "monthly";
    const curId = vdSubState.current?.planId || "plan_free";
    const curCycle = vdSubState.current?.billingCycle === "yearly" ? "yearly" : "monthly";
    const monthlyPrice = Number(plan.monthlyPrice != null ? plan.monthlyPrice : (plan.price || 0));
    const annualPrice = Number(plan.annualPrice != null ? plan.annualPrice : (monthlyPrice > 0 ? Math.round(monthlyPrice * 12 * 0.8) : 0));
    const isFree = monthlyPrice <= 0;
    const displayPrice = cycle === "yearly" ? annualPrice : monthlyPrice;
    const eqMonthly = cycle === "yearly" && !isFree ? Math.round(annualPrice / 12) : monthlyPrice;
    const annualSavings = isFree ? 0 : Math.max(0, (monthlyPrice * 12) - annualPrice);
    const isCurrent = pid === String(curId) && (isFree || curCycle === cycle);
    const autoRenewReady = Boolean(cycle === "yearly" ? plan.autoRenewYearly : plan.autoRenewMonthly);
    const spec = vdPlanDetailSpec(pid);

    const isSoon = Boolean(plan.comingSoon || pid === "plan_coaching_plus");
    const ctaHtml = isSoon
      ? `<button type="button" class="vd-plan-btn is-soon-btn" disabled>Coming Soon</button>`
      : isCurrent
        ? `<button type="button" class="vd-plan-btn is-active" disabled>Current Plan</button>`
        : isFree
          ? `<button type="button" class="vd-plan-btn" disabled>Included Free</button>`
          : `<button type="button" class="vd-plan-btn is-primary" onclick="startRazorpayCheckout('${escapeHtml(pid)}')">Get ${escapeHtml(plan.name)}</button>`;

    const sectionsHtml = spec.sections.map((sec) => `
      <section class="vd-pd-section">
        <h3 class="vd-pd-section-title">${escapeHtml(sec.title)}</h3>
        <div class="vd-pd-rows">
          ${sec.rows.map(([label, val]) => `
            <div class="vd-pd-row">
              <span class="vd-pd-row-label">${escapeHtml(label)}</span>
              <span class="vd-pd-row-val">${escapeHtml(val)}</span>
            </div>
          `).join("")}
        </div>
      </section>
    `).join("");

    return `
      <div class="vd-sub-page vd-pd-page ${isStandalone ? "is-standalone" : ""}">
        <div class="vd-pd-topbar">
          <button type="button" class="vd-pd-back" onclick="closePlanDetails(event)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
            <span>All plans</span>
          </button>
        </div>

        <div id="vd-sub-msg" class="vd-sub-msg ${vdSubState.error ? "is-err" : "hidden"}">${escapeHtml(vdSubState.error || "")}</div>

        <div class="vd-pd-layout">
          <aside class="vd-pd-summary ${pid === "plan_coaching" ? "is-executive" : ""}">
            <div class="vd-pd-plan-head">
              <h2 class="vd-pd-title">${escapeHtml(plan.name)}</h2>
              <p class="vd-pd-audience">${escapeHtml(spec.audience)}</p>
            </div>

            ${!isFree ? `
              <div class="vd-sub-toggle vd-pd-toggle" role="tablist" aria-label="Billing cycle">
                <button type="button" class="vd-sub-toggle-btn ${cycle === "monthly" ? "is-active" : ""}" onclick="setSubCycle('monthly')">Monthly</button>
                <button type="button" class="vd-sub-toggle-btn ${cycle === "yearly" ? "is-active" : ""}" onclick="setSubCycle('yearly')">Annually <span class="vd-save-chip">-20%</span></button>
              </div>
            ` : ""}

            <div class="vd-pd-price-box">
              <div class="vd-plan-price">
                <span class="vd-plan-currency">₹</span>${displayPrice.toLocaleString("en-IN")}
                <span class="vd-plan-period">/${cycle === "yearly" ? "yr" : "mo"}</span>
              </div>
              <div class="vd-plan-subprice">
                ${isFree ? "No payment required" : cycle === "yearly" ? `₹${eqMonthly.toLocaleString("en-IN")}/mo equivalent · Save ₹${annualSavings.toLocaleString("en-IN")}/yr` : "Billed monthly · Switch to annual anytime"}
              </div>
            </div>

            ${ctaHtml}

            <div class="vd-pd-specs">
              <div class="vd-pd-spec-line"><span>Total batches</span><strong>${Number(plan.maxBatches || 0)}</strong></div>
              <div class="vd-pd-spec-line"><span>Total students</span><strong>${Number(plan.maxStudents || 0).toLocaleString("en-IN")}</strong></div>
              <div class="vd-pd-spec-line"><span>Renewal</span><strong>${isSoon ? "Coming soon" : isFree ? "Not applicable" : autoRenewReady ? "Auto-renew via Razorpay" : "Manual checkout"}</strong></div>
              <div class="vd-pd-spec-line"><span>Payment methods</span><strong>${isFree ? "None" : "UPI, Cards, Netbanking"}</strong></div>
            </div>
          </aside>

          <div class="vd-pd-details">
            ${sectionsHtml}

            <section class="vd-pd-section">
              <h3 class="vd-pd-section-title">Billing Notes</h3>
              <div class="vd-pd-rows">
                <div class="vd-pd-row">
                  <span class="vd-pd-row-label">Limit scope</span>
                  <span class="vd-pd-row-val">Student and batch limits apply across the entire plan. One student enrolled in multiple batches counts once.</span>
                </div>
                <div class="vd-pd-row">
                  <span class="vd-pd-row-label">Renewal notice</span>
                  <span class="vd-pd-row-val">${isFree ? "Free plan does not renew or incur charges." : "For auto-renew plans, Razorpay sends a pre-debit notification before each scheduled renewal."}</span>
                </div>
                <div class="vd-pd-row">
                  <span class="vd-pd-row-label">Cancellation</span>
                  <span class="vd-pd-row-val">${isFree ? "No cancellation required." : "You can pause or cancel a recurring mandate anytime from your UPI app or Razorpay confirmation link."}</span>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    `;
  }

  function renderSubscriptionPanelHtml(isStandalone) {
    if (!vdSubState.loaded && !vdSubState.loading) {
      vdFetchSubscriptionPlans();
    }
    const plans = vdSubState.plans.length ? vdSubState.plans : getDefaultTeacherPlans();
    if (vdSubState.detailPlanId) {
      const targetPlan = plans.find((p) => String(p.id) === String(vdSubState.detailPlanId));
      if (targetPlan) return renderPlanDetailViewHtml(targetPlan, isStandalone);
      vdSubState.detailPlanId = "";
    }
    const cycle = vdSubState.billingCycle === "yearly" ? "yearly" : "monthly";
    const curId = vdSubState.current?.planId || "plan_free";
    const curCycle = vdSubState.current?.billingCycle === "yearly" ? "yearly" : "monthly";

    const cards = plans.map((p) => {
      const pid = String(p.id || "");
      const monthlyPrice = Number(p.monthlyPrice != null ? p.monthlyPrice : (p.price || 0));
      const annualPrice = Number(p.annualPrice != null ? p.annualPrice : (monthlyPrice > 0 ? Math.round(monthlyPrice * 12 * 0.8) : 0));
      const isFree = monthlyPrice <= 0;
      const displayPrice = cycle === "yearly" ? annualPrice : monthlyPrice;
      const eqMonthly = cycle === "yearly" && !isFree ? Math.round(annualPrice / 12) : monthlyPrice;
      const isCurrent = pid === String(curId) && (isFree || curCycle === cycle);
      const meta = vdSubPlanMeta(pid);
      const featItems = [
        (isSoon ? "Institute-scale batches" : `${Number(p.maxBatches || 0)} batches`),
        (isSoon ? "Expanded student limit" : `${Number(p.maxStudents || 0)} students`),
        ...meta.extras
      ].map((item) => `<li>${vdSubCheckIcon()}<span>${item}</span></li>`).join("");

      const isSoon = Boolean(p.comingSoon || pid === "plan_coaching_plus");
      const ctaHtml = isSoon
        ? `<button type="button" class="vd-plan-btn is-soon-btn" disabled>Coming Soon</button>`
        : isCurrent
          ? `<button type="button" class="vd-plan-btn is-active" disabled>Current Plan</button>`
          : isFree
            ? `<button type="button" class="vd-plan-btn" disabled>Free</button>`
            : `<button type="button" class="vd-plan-btn is-primary" onclick="startRazorpayCheckout('${escapeHtml(pid)}')">Get ${escapeHtml(p.name)}</button>`;

      return `
        <article class="vd-plan-card ${meta.tierClass} ${isCurrent ? "is-current" : ""}">
          ${meta.badge ? `<div class="vd-plan-floating-badge">${escapeHtml(meta.badge)}</div>` : ""}
          <div class="vd-plan-name">${escapeHtml(p.name)}</div>
          <div class="vd-plan-price">
            <span class="vd-plan-currency">₹</span>${displayPrice.toLocaleString("en-IN")}
            <span class="vd-plan-period">/${cycle === "yearly" ? "yr" : "mo"}</span>
          </div>
          <div class="vd-plan-subprice">${cycle === "yearly" && !isFree ? `₹${eqMonthly.toLocaleString("en-IN")}/mo billed yearly` : "&nbsp;"}</div>
          <ul class="vd-plan-features">${featItems}</ul>
          <div class="vd-plan-actions">
            ${ctaHtml}
            <button type="button" class="vd-plan-detail-link" onclick="openPlanDetails('${escapeHtml(pid)}', event)">View details</button>
          </div>
        </article>
      `;
    }).join("");

    return `
      <div class="vd-sub-page ${isStandalone ? "is-standalone" : ""}">
        <header class="vd-sub-header">
          <h2 class="vd-sub-title">Plans &amp; Pricing</h2>
          <p class="vd-sub-subtitle">Simple pricing for teachers and coaching institutes.</p>
          <div class="vd-sub-toggle" role="tablist" aria-label="Billing cycle">
            <button type="button" class="vd-sub-toggle-btn ${cycle === "monthly" ? "is-active" : ""}" onclick="setSubCycle('monthly')">Monthly</button>
            <button type="button" class="vd-sub-toggle-btn ${cycle === "yearly" ? "is-active" : ""}" onclick="setSubCycle('yearly')">Annually <span class="vd-save-chip">-20%</span></button>
          </div>
        </header>

        <div id="vd-sub-msg" class="vd-sub-msg ${vdSubState.error ? "is-err" : "hidden"}">${escapeHtml(vdSubState.error || "")}</div>

        <div class="vd-plan-grid">${cards}</div>
      </div>
    `;
  }

  function renderSubscriptionScreen() {
    const el = document.getElementById("screen-subscription");
    if (!el) return;
    el.innerHTML = renderSubscriptionPanelHtml(true);
  }

  window.openSubscription = function (ev) {
    if (!state.user || (state.user.role !== "teacher" && state.user.role !== "admin")) {
      return window.goHome ? window.goHome(ev) : undefined;
    }
    if (!checkRateLimit("opening plans")) return;
    runTransition(() => {
      updateHeader();
      setActiveDock("nav-btn-subscription");
      showOnlyScreen("screen-subscription");
      renderSubscriptionScreen();
      if (!vdSubState.loaded && !vdSubState.loading) vdFetchSubscriptionPlans();
    }, ev, false, false);
  };

  window.openNotificationCenter = async function (ev) {
    if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
    const modal = document.getElementById("vd-notif-modal");
    if (!modal) return;
    clearTimeout(window.__vdNotifCloseTimer);
    renderNotificationCenter();
    modal.classList.remove("hidden", "is-closing");
    void modal.offsetWidth;
    requestAnimationFrame(() => modal.classList.add("is-open"));
    try {
      await loadPublicPlatformConfig();
      if (!modal.classList.contains("hidden")) renderNotificationCenter();
    } catch (e) { }
  };

  window.closeNotificationCenter = function () {
    const modal = document.getElementById("vd-notif-modal");
    if (!modal || modal.classList.contains("hidden")) return;
    const reduced = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    clearTimeout(window.__vdNotifCloseTimer);
    modal.classList.remove("is-open");
    modal.classList.add("is-closing");
    if (reduced) {
      modal.classList.add("hidden");
      modal.classList.remove("is-closing");
      return;
    }
    window.__vdNotifCloseTimer = setTimeout(() => {
      modal.classList.add("hidden");
      modal.classList.remove("is-closing");
    }, 280);
  };

  window.markNotifRead = function (id) {
    if (!id) return;
    const readIds = getReadNotifIds();
    readIds.add(String(id));
    saveReadNotifIds(readIds);
    updateNotifBadge();
    renderNotificationCenter();
  };

  let pushListenersBound = false;

  let pushInitAttempted = false;

  async function initNativePushNotifications() {
    if (pushInitAttempted) return;
    if (!state.user || (!state.userToken && !state.adminToken)) return;
    const cap = window.Capacitor;
    if (!cap || typeof cap.isNativePlatform !== "function" || !cap.isNativePlatform()) return;
    const nativeGuard = window.VargDeskPush;
    if (!nativeGuard || typeof nativeGuard.isFirebaseReady !== "function" || !nativeGuard.isFirebaseReady()) {
      return;
    }
    const Push = cap.Plugins && cap.Plugins.PushNotifications;
    if (!Push) return;
    pushInitAttempted = true;
    try {
      if (!pushListenersBound) {
        pushListenersBound = true;
        Push.addListener("registration", async (tokenObj) => {
          const token = tokenObj && tokenObj.value ? String(tokenObj.value).trim() : "";
          if (!token) return;
          try { localStorage.setItem("vargdesk_fcm_token", token); } catch (e) { }
          try {
            await apiFetch("/api/notifications/register-token", {
              method: "POST",
              body: JSON.stringify({ token })
            });
          } catch (e) { }
        });
        Push.addListener("registrationError", () => { });
        Push.addListener("pushNotificationReceived", async () => {
          try { await loadPublicPlatformConfig(); } catch (e) { }
        });
        Push.addListener("pushNotificationActionPerformed", async () => {
          try {
            if (typeof window.openNotificationCenter === "function") {
              await window.openNotificationCenter();
            }
          } catch (e) { }
        });
      }
      let perm = await Push.checkPermissions();
      if (perm && perm.receive !== "granted") {
        perm = await Push.requestPermissions();
      }
      if (perm && perm.receive === "granted") {
        await Push.register();
      }
      const savedToken = localStorage.getItem("vargdesk_fcm_token") || "";
      if (savedToken) {
        apiFetch("/api/notifications/register-token", {
          method: "POST",
          body: JSON.stringify({ token: savedToken })
        }).catch(() => { });
      }
    } catch (e) { }
  }

  window.markAllNotifsRead = function () {
    const readIds = getReadNotifIds();
    getUserNotifications().forEach((n) => {
      if (n && n.id) readIds.add(String(n.id));
    });
    saveReadNotifIds(readIds);
    updateNotifBadge();
    renderNotificationCenter();
  };

  function setActiveDock(id) {
    document.querySelectorAll(".dock-nav-item").forEach((b) => b.classList.remove("active"));
    const target = document.getElementById(id);
    if (target) target.classList.add("active");
  }

  function showOnlyScreen(screenId) {
    ["screen-auth", "screen-home", "screen-batch", "screen-subscription", "screen-settings"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle("hidden", id !== screenId);
    });
    vdOnAuthScreen(screenId === "screen-auth");
  }

  let liveBatchesSet = new Set();
  let liveStatusPollTimer = null;
  let watchSocket = null;

  function getHomeLiveBatchId() {
    const preferred = state.selectedBatchId || (state.batches && state.batches[0] && state.batches[0].id) || "";
    if (preferred && liveBatchesSet.has(String(preferred))) return String(preferred);
    const anyLive = (state.batches || []).map((b) => String(b.id || "")).find((id) => id && liveBatchesSet.has(id));
    return anyLive || preferred || "b1";
  }

  function isBatchLive(batchId) {
    const bid = batchId || getHomeLiveBatchId();
    if (!bid) return false;
    return liveBatchesSet.has(String(bid));
  }

  function getJoinBtnClass(batchId, isTeacher, extraCls) {
    if (isTeacher) return "btn-primary" + (extraCls ? " " + extraCls : "");
    const statusCls = isBatchLive(batchId) ? "btn-join-live" : "btn-join-waiting";
    return "btn-primary " + statusCls + (extraCls ? " " + extraCls : "");
  }

  function updateJoinLiveButtons() {
    if (!state.user || state.user.role === "teacher") return;
    const homeBtn = document.getElementById("home-join-live-btn");
    if (homeBtn) {
      const targetId = getHomeLiveBatchId();
      const live = isBatchLive(targetId);
      homeBtn.setAttribute("data-batch-id", targetId);
      homeBtn.classList.toggle("btn-join-live", live);
      homeBtn.classList.toggle("btn-join-waiting", !live);
    }
    const batchBtn = document.getElementById("batch-join-live-btn");
    if (batchBtn) {
      const targetId = batchBtn.getAttribute("data-batch-id") || state.selectedBatchId || "";
      const live = isBatchLive(targetId);
      batchBtn.classList.toggle("btn-join-live", live);
      batchBtn.classList.toggle("btn-join-waiting", !live);
    }
  }

  async function refreshLiveStatus() {
    if (!state.user || state.user.role === "teacher" || isAppOffline || !navigator.onLine) return;
    try {
      const res = await apiFetch("/api/live-status");
      if (res && Array.isArray(res.liveBatches)) {
        liveBatchesSet = new Set(res.liveBatches.map(String));
        updateJoinLiveButtons();
      }
    } catch (e) { }
  }

  function startLiveStatusWatcher() {
    if (!state.user || state.user.role === "teacher") return;
    refreshLiveStatus();
    if (!liveStatusPollTimer) {
      liveStatusPollTimer = setInterval(() => {
        if (state.user && state.user.role !== "teacher" && !state.live.open && document.visibilityState === "visible") {
          refreshLiveStatus();
        }
      }, 6000);
    }
    if (!watchSocket && typeof loadSocketIoScript === "function") {
      loadSocketIoScript().then((ioClient) => {
        if (watchSocket || !state.user || state.user.role === "teacher") return;
        watchSocket = ioClient(API_BASE_URL, { transports: ["polling", "websocket"], reconnectionAttempts: 5 });
        const emitWatch = () => {
          const ids = (state.batches || []).map((b) => b.id).filter(Boolean);
          if (state.selectedBatchId && !ids.includes(state.selectedBatchId)) ids.push(state.selectedBatchId);
          if (ids.length) watchSocket.emit("watch-batches", ids);
        };
        watchSocket.on("connect", emitWatch);
        watchSocket.on("class-started", ({ batchId }) => {
          if (batchId) liveBatchesSet.add(String(batchId));
          updateJoinLiveButtons();
        });
        watchSocket.on("class-ended", ({ batchId }) => {
          if (batchId) liveBatchesSet.delete(String(batchId));
          updateJoinLiveButtons();
        });
      }).catch(() => { });
    } else if (watchSocket && watchSocket.connected) {
      const ids = (state.batches || []).map((b) => b.id).filter(Boolean);
      if (state.selectedBatchId && !ids.includes(state.selectedBatchId)) ids.push(state.selectedBatchId);
      if (ids.length) watchSocket.emit("watch-batches", ids);
    }
  }

  async function syncFromBackend() {
    isSyncingData = true;
    if (state.user && state.batches.length === 0 && !document.getElementById("screen-home")?.classList.contains("hidden")) {
      renderHomeContent();
    }
    try {
      const [bRes, aRes, attRes, fbRes] = await Promise.all([
        apiFetch(`/api/batches?userId=${encodeURIComponent(state.user?.id || "")}&role=${encodeURIComponent(state.user?.role || "")}`),
        apiFetch("/api/assignments"),
        apiFetch("/api/attendance"),
        apiFetch("/api/feedback")
      ]);
      const colors = ["#2C4A6E", "#3B5B78", "#C58B2A", "#B04A3A"];
      state.batches = (bRes.batches || []).map((b, i) =>
        ({ color: colors[i % colors.length], join_code: b.join_code || DEFAULT_CODES[b.id] || String(b.id).toUpperCase(), ...b })
      );
      if (state.batches.length && !state.batches.some((b) => b.id === state.selectedBatchId)) {
        state.selectedBatchId = state.batches[0].id;
      } else if (!state.batches.length) {
        state.selectedBatchId = "";
      }
      state.assignments = aRes.assignments || [];
      state.attendanceLogs = attRes.logs || [];
      state.feedbackList = fbRes.feedback || [];
      await loadPublicPlatformConfig();
      initNativePushNotifications();
      if (state.user && state.user.role === "admin") {
        await loadAdminDashboardData();
      }
      saveState();
      startLiveStatusWatcher();
    } catch (e) { }
    finally {
      isSyncingData = false;
      if (state.user && !document.getElementById("screen-home")?.classList.contains("hidden")) {
        renderHomeContent();
      }
      if (state.user && !document.getElementById("screen-batch")?.classList.contains("hidden")) {
        renderBatchContent();
      }
    }
    await syncRecordings();
  }

  let signupRole = "student";
  let loginRole = "student";
  let loginMethod = "password";
  let contactChannel = "email";

  function renderPasswordField(id, label, placeholder, showForgotLink) {
    return `
      <div class="form-group">
        <div class="vd-auth-label-row">
          <label>${label}</label>
          ${showForgotLink ? `<button type="button" class="auth-link-btn" id="btn-forgot-pass" style="font-size:11.5px;">Forgot Password?</button>` : ""}
        </div>
        <div style="position:relative;display:flex;align-items:center;">
          <input id="${id}" type="password" required placeholder="${placeholder}" style="padding-right:38px;" />
          <button type="button" class="toggle-pass-btn" data-target="${id}" title="Show/Hide Password" style="position:absolute;right:6px;background:transparent;color:var(--muted);padding:4px 6px;display:inline-flex;align-items:center;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
        </div>
      </div>
    `;
  }

  let authSplashPlayed = false;
  let lastAuthMode = null;

  function renderAuthScreen() {
    updateHeader();
    showOnlyScreen("screen-auth");
    const el = document.getElementById("screen-auth");
    if (!el) return;


    const isSignup = state.authMode === "signup";
    const isForgot = state.authMode === "forgot";
    const isOtpLogin = !isSignup && !isForgot && loginMethod === "otp";

    const introNow = Boolean(window.__vdIntroPending);
    window.__vdIntroPending = false;
    const playSplash = false;
    const modeChanged = lastAuthMode !== null && lastAuthMode !== state.authMode;
    authSplashPlayed = true;
    lastAuthMode = state.authMode;
    const shellCls = `vd-auth-shell${playSplash ? " vd-auth-splash" : ""}${modeChanged ? " vd-auth-morph" : ""}${introNow ? " vd-auth-intro vd-auth-lockwait" : ""} mode-${escapeHtml(state.authMode)}`;
    const heroHeading = isForgot ? "Reset Password" : isSignup ? "Create Your Account" : "Welcome Back";
    const heroSub = isForgot
      ? "Enter your email &amp; OTP to set a new password."
      : isSignup
        ? "Sign up to join live classes &amp; notes."
        : "Pick up right where you left off.";

    el.innerHTML = `
      <div class="${shellCls}">
        <div class="vd-ig-stack">
          <div class="vd-auth-card vd-auth-motion-card">
            <div class="vd-ig-header vd-auth-hero">
              ${(isForgot || isSignup) ? `
                <button type="button" class="vd-auth-back-icon" id="btn-back-login-top" aria-label="Back to Log in">&larr;</button>
              ` : ""}
              <div class="vd-auth-brand-row">
                <div class="vd-ig-ring">
                  <div class="vd-ig-ring-inner">
                    <img src="logo.png" alt="VargDesk">
                  </div>
                </div>
                <div class="vd-ig-wordmark">VargDesk</div>
              </div>
              <h2 class="vd-auth-hero-title">${heroHeading}</h2>
              <div class="vd-ig-sub">${heroSub}</div>
            </div>

            <form id="vargdesk-auth-form" class="vd-auth-form-panel vd-auth-sheet" autocomplete="off">
              <input id="auth-hp-website" name="website" type="text" class="vd-hp-field" tabindex="-1" autocomplete="off" aria-hidden="true" />


              ${isSignup ? `
                <div class="vd-role-row">
                  <button type="button" class="vd-role-chip ${signupRole === "student" ? "active" : ""}" data-srole="student">Student</button>
                  <button type="button" class="vd-role-chip ${signupRole === "teacher" ? "active" : ""}" data-srole="teacher">Teacher</button>
                </div>
                <div class="form-group">
                  <label>Full Name</label>
                  <input id="auth-name" type="text" required placeholder="Full Name (e.g. Aarav Sharma)" />
                </div>
                ${signupRole === "student" ? `
                  <div class="dpdp-guardian-box" style="padding:8px 10px;">
                    <label class="auth-check-row">
                      <input id="auth-minor-check" type="checkbox" />
                      <span>Student is under 18 (Parent/Guardian consent required)</span>
                    </label>
                    <div id="guardian-inputs" class="hidden" style="display:grid;gap:6px;margin-top:6px;">
                      <input id="auth-g-name" type="text" placeholder="Parent / Guardian Name" />
                      <input id="auth-g-contact" type="text" placeholder="Parent Email" />
                    </div>
                  </div>
                ` : ""}
              ` : (!isForgot ? `
                <div class="vd-role-row">
                  <button type="button" class="vd-role-chip ${loginRole === "student" ? "active" : ""}" data-lrole="student">Student</button>
                  <button type="button" class="vd-role-chip ${loginRole === "teacher" ? "active" : ""}" data-lrole="teacher">Teacher</button>
                </div>
              ` : "")}

              <div class="form-group">
                <label>Email</label>
                <div style="display:flex;gap:8px;">
                  <div class="vd-valid-wrap"><input id="auth-identifier" type="email" ${admin2faSession ? "disabled" : "required"} placeholder="${admin2faSession ? "Cleared for security" : "Email address"}" /><span class="vd-valid-tick" aria-hidden="true">&#10003;</span></div>
                  ${(isSignup || isForgot) ? `
                    <button type="button" class="btn-outline btn-sm" id="btn-send-otp" style="white-space:nowrap;height:38px;border-radius:6px;">Send OTP</button>
                  ` : ""}
                </div>
              </div>

              ${(!isSignup && !isForgot) ? `
                <div class="vd-role-row" role="tablist" aria-label="Login method">
                  <button type="button" class="vd-role-chip ${loginMethod === "password" ? "active" : ""}" data-lmethod="password">Password</button>
                  <button type="button" class="vd-role-chip ${loginMethod === "otp" ? "active" : ""}" data-lmethod="otp">OTP</button>
                </div>
                ${loginMethod === "otp" && !admin2faSession ? `` : `
                  ${renderPasswordField("auth-password", "Password", admin2faSession ? "Cleared for security" : "Password", false)}
                  ${admin2faSession ? `
                    <div id="vd-2fa-slide-wrap" class="vd-2fa-slide-wrap">
                      <div class="form-group" style="margin-top:8px;">
                        <label for="auth-admin-otp">Admin 2FA OTP</label>
                        <div class="vd-valid-wrap"><input id="auth-admin-otp" type="text" maxlength="6" inputmode="numeric" autocomplete="one-time-code" placeholder="Enter 6-digit OTP" value="" /><span class="vd-valid-tick" aria-hidden="true">&#10003;</span></div>
                        <div style="font-size:12px;color:var(--muted,#595959);margin-top:4px;">Code sent to <strong>${escapeHtml(admin2faSession.maskedEmail || "your admin email")}</strong></div>
                      </div>
                    </div>
                  ` : ""}
                `}
              ` : `
                <div class="vd-two-col">
                  <div class="form-group">
                    <label>OTP</label>
                    <div class="vd-valid-wrap"><input id="auth-otp" type="text" maxlength="6" inputmode="numeric" placeholder="6-digit OTP" /><span class="vd-valid-tick" aria-hidden="true">&#10003;</span></div>
                  </div>
                  ${isForgot
          ? renderPasswordField("auth-password", "New Password", "Min 6 chars", false)
          : renderPasswordField("auth-password", "Password", "Password", false)}
                </div>
              `}

              ${isSignup ? `
                <label class="auth-check-row">
                  <input id="auth-terms-check" type="checkbox" ${state.legalAccepted ? "checked" : ""} />
                  <span>I agree to the <button type="button" class="auth-link-btn" id="btn-open-legal">Terms &amp; DPDP Privacy Policy</button></span>
                </label>
              ` : ""}

              <div id="auth-inline-error" class="hidden" style="font-size:12.5px;color:var(--brick);background:var(--brick-soft);padding:8px 10px;border-radius:6px;text-align:center;"></div>
              <button type="submit" id="auth-submit-btn" class="vd-ig-btn vd-ig-btn-launch">
                <span class="vd-btn-label">${admin2faSession ? "Verify & Sign In" : (isForgot ? "Reset Password" : isSignup ? "Sign up" : (isOtpLogin ? "Send OTP" : "Log in"))}</span>
                <span class="vd-btn-arrow" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>
                </span>
              </button>

              ${admin2faSession ? `
                <div style="display:flex;align-items:center;justify-content:space-between;margin-top:6px;">
                  <button type="button" class="vd-ig-forgot-link" id="btn-admin-2fa-resend">${admin2faCooldownLeft > 0 ? `Resend OTP in ${admin2faCooldownLeft}s` : "Resend OTP"}</button>
                  <button type="button" class="vd-ig-forgot-link" id="btn-admin-2fa-cancel">&larr; Back to password</button>
                </div>
              ` : (!isForgot && !isSignup ? `
                <div class="vd-ig-or">OR</div>
                <div style="text-align:center;">
                  <button type="button" class="vd-ig-forgot-link" id="btn-forgot-pass">Forgot password?</button>
                </div>
              ` : "")}
            </form>
          </div>

          ${!isForgot ? `
            <div class="vd-ig-switch-card">
              ${isSignup
          ? `Have an account? <button type="button" class="vd-ig-link" id="auth-tab-login">Log in</button>`
          : `Don't have an account? <button type="button" class="vd-ig-link" id="auth-tab-signup">Sign up</button>`}
            </div>
          ` : ""}

          <div style="text-align:center;padding-top:4px;">
            <button type="button" class="auth-link-btn" id="btn-watch-guide-auth" style="font-size:12px;">
              Watch App Overview &amp; APK Install Guide
            </button>
          </div>
        </div>
      </div>
    `;

    vdSyncWaves(state.authMode, introNow);

    const switchAuthModeNano = (mode, evt, reverse = false) => {
      if (state.nanoEnabled !== false && typeof window.triggerNano === "function") {
        window.triggerNano(evt, () => {
          state.authMode = mode;
          renderAuthScreen();
        }, Boolean(state.dark), reverse);
      } else {
        state.authMode = mode;
        renderAuthScreen();
      }
    };
    document.getElementById("auth-tab-login")?.addEventListener("click", (e) => switchAuthModeNano("login", e, true));
    document.getElementById("auth-tab-signup")?.addEventListener("click", (e) => switchAuthModeNano("signup", e, false));
    document.getElementById("btn-back-login")?.addEventListener("click", (e) => switchAuthModeNano("login", e, true));
    document.getElementById("btn-back-login-top")?.addEventListener("click", (e) => switchAuthModeNano("login", e, true));
    document.getElementById("btn-forgot-pass")?.addEventListener("click", (e) => switchAuthModeNano("forgot", e, false));
    document.getElementById("btn-open-legal")?.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); openLegalModal(); });
    document.getElementById("btn-watch-guide-auth")?.addEventListener("click", () => window.openVideoGuide());

    document.querySelectorAll("[data-srole]").forEach((b) => { b.onclick = () => { signupRole = b.getAttribute("data-srole"); renderAuthScreen(); }; });
    document.querySelectorAll("[data-lrole]").forEach((b) => { b.onclick = () => { loginRole = b.getAttribute("data-lrole"); renderAuthScreen(); }; });
    document.querySelectorAll("[data-lmethod]").forEach((b) => {
      b.onclick = () => {
        const currentEmail = document.getElementById("auth-identifier")?.value || "";
        loginMethod = b.getAttribute("data-lmethod");
        renderAuthScreen();
        const emailInp = document.getElementById("auth-identifier");
        if (emailInp && currentEmail) emailInp.value = currentEmail;
      };
    });
    document.querySelectorAll("[data-chan]").forEach((b) => { b.onclick = () => { contactChannel = b.getAttribute("data-chan"); renderAuthScreen(); }; });

    document.querySelectorAll(".toggle-pass-btn").forEach((btn) => {
      btn.onclick = () => {
        const inp = document.getElementById(btn.getAttribute("data-target"));
        if (inp) inp.type = inp.type === "password" ? "text" : "password";
      };
    });

    const minorCheck = document.getElementById("auth-minor-check");
    if (minorCheck) {
      minorCheck.onchange = () => {
        document.getElementById("guardian-inputs")?.classList.toggle("hidden", !minorCheck.checked);
      };
    }

    bindInstantValidTick(
      document.getElementById("auth-identifier"),
      (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)
    );
    bindInstantValidTick(
      document.getElementById("auth-otp"),
      (v) => /^\d{6}$/.test(v)
    );
    bindInstantValidTick(
      document.getElementById("auth-admin-otp"),
      (v) => /^\d{6}$/.test(v)
    );

    const sendOtpBtn = document.getElementById("btn-send-otp");
    if (sendOtpBtn) {
      sendOtpBtn.onclick = async () => {
        const inlineErr = document.getElementById("auth-inline-error");
        const showOtpErr = (msg) => {
          if (inlineErr) {
            inlineErr.textContent = msg;
            inlineErr.classList.remove("hidden");
          }
          showToast(msg);
        };
        if (inlineErr) {
          inlineErr.textContent = "";
          inlineErr.classList.add("hidden");
        }
        if (!checkRateLimit("sending OTP")) {
          showOtpErr("Too many OTP attempts. Please wait a moment.");
          return;
        }
        const idEl = document.getElementById("auth-identifier");
        const identifier = vdCleanLowerEmail(idEl?.value || "");
        if (idEl && idEl.value !== identifier) idEl.value = identifier;
        const hp = document.getElementById("auth-hp-website")?.value || "";
        if (!identifier) {
          showOtpErr("Enter your email address first.");
          return;
        }
        if (!vdIsStrictLowerEmail(identifier)) {
          showOtpErr("Enter a valid lowercase email address only.");
          return;
        }
        setButtonSendState(sendOtpBtn, "sending", "Sending...");
        try {
          const res = await apiFetch("/api/auth/send-otp", {
            method: "POST",
            body: JSON.stringify({ identifier, channel: contactChannel, purpose: state.authMode, website: hp })
          });
          setButtonSendState(sendOtpBtn, "sent", "OTP Sent ✓");
          showToast(res.devOtp ? `OTP sent (Test OTP: ${res.devOtp})` : "OTP sent.");
        } catch (err) {
          setButtonSendState(sendOtpBtn, "reset");
          showOtpErr(err?.message || "Could not send OTP. Please try again.");
        }
      };
    }

    if (admin2faSession) {
      const idEl = document.getElementById("auth-identifier");
      if (idEl) {
        idEl.value = "";
        idEl.disabled = true;
        idEl.removeAttribute("required");
      }
      const pwEl = document.getElementById("auth-password");
      if (pwEl) {
        pwEl.value = "";
        pwEl.disabled = true;
        pwEl.removeAttribute("required");
      }
      const slideWrap = document.getElementById("vd-2fa-slide-wrap");
      if (slideWrap) {
        requestAnimationFrame(() => slideWrap.classList.add("is-open"));
      }
      const otpBox = document.getElementById("auth-admin-otp");
      if (otpBox) {
        otpBox.value = "";
        otpBox.addEventListener("input", () => {
          const cleaned = String(otpBox.value || "").replace(/\D/g, "").slice(0, 6);
          if (otpBox.value !== cleaned) otpBox.value = cleaned;
        });
        setTimeout(() => otpBox.focus(), 180);
      }
      const resendBtn = document.getElementById("btn-admin-2fa-resend");
      if (resendBtn) {
        resendBtn.disabled = admin2faCooldownLeft > 0;
        resendBtn.onclick = async () => {
          if (admin2faCooldownLeft > 0 || !admin2faSession) return;
          const errBox = document.getElementById("auth-inline-error");
          if (errBox) { errBox.textContent = ""; errBox.classList.add("hidden"); }
          resendBtn.disabled = true;
          resendBtn.textContent = "Sending...";
          try {
            const r = await apiFetch("/api/admin/login", {
              method: "POST",
              body: JSON.stringify({ email: admin2faSession.email, password: admin2faSession.password, website: admin2faSession.hp || "" })
            });
            if (!r || !r.requires2fa || !r.challengeId) {
              throw new Error((r && r.error) || "Could not resend OTP.");
            }
            admin2faSession.challengeId = r.challengeId;
            admin2faSession.maskedEmail = r.maskedEmail || admin2faSession.maskedEmail;
            if (otpBox) { otpBox.value = ""; otpBox.focus(); }
            startAdmin2faCooldown(30);
          } catch (err) {
            resendBtn.disabled = false;
            resendBtn.textContent = "Resend OTP";
            if (errBox) {
              errBox.textContent = (err && err.message) || "Failed to resend OTP.";
              errBox.classList.remove("hidden");
            }
          }
        };
      }
      const cancelBtn = document.getElementById("btn-admin-2fa-cancel");
      if (cancelBtn) {
        cancelBtn.onclick = () => {
          stopAdmin2faCooldown();
          admin2faSession = null;
          renderAuthScreen();
        };
      }
    }

    document.getElementById("vargdesk-auth-form").onsubmit = async (e) => {
      e.preventDefault();
      if (!checkRateLimit("authenticating")) return;

      if (admin2faSession) {
        const errBox = document.getElementById("auth-inline-error");
        const submitBtn = document.getElementById("auth-submit-btn");
        const otpBox = document.getElementById("auth-admin-otp");
        const code = String((otpBox && otpBox.value) || "").replace(/\D/g, "").slice(0, 6);
        if (code.length !== 6) {
          if (errBox) {
            errBox.textContent = "Please enter all 6 digits of your Admin 2FA OTP.";
            errBox.classList.remove("hidden");
          }
          if (otpBox) otpBox.focus();
          return;
        }
        if (errBox) { errBox.textContent = ""; errBox.classList.add("hidden"); }
        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Verifying..."; }
        try {
          const vr = await apiFetch("/api/admin/verify-2fa", {
            method: "POST",
            body: JSON.stringify({ challengeId: admin2faSession.challengeId, otp: code, website: admin2faSession.hp || "" })
          });
          if (!vr || !vr.ok || !vr.token) {
            throw new Error((vr && vr.error) || "Admin verification failed.");
          }
          stopAdmin2faCooldown();
          admin2faSession = null;
          state.user = vr.user;
          state.adminToken = vr.token;
          state.adminTab = state.adminTab || "dashboard";
          saveState();
          resetAdminInactivityTimer();
          try {
            await syncFromBackend();
          } catch (syncErr) { }
          tourLoginFlag = true;
          goHome();
        } catch (err) {
          const msg = (err && err.message) || "Verification failed. Please try again.";
          if (errBox) {
            errBox.textContent = msg;
            errBox.classList.remove("hidden");
          }
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "Verify & Sign In"; }
          if (/expired|mismatch|wrong codes|sign in again|locked/i.test(msg)) {
            stopAdmin2faCooldown();
            admin2faSession = null;
            renderAuthScreen();
            const newErrBox = document.getElementById("auth-inline-error");
            if (newErrBox) { newErrBox.textContent = msg; newErrBox.classList.remove("hidden"); }
            return;
          }
          if (otpBox) { otpBox.value = ""; otpBox.focus(); }
        }
        return;
      }

      const identifier = (document.getElementById("auth-identifier")?.value || "").trim();
      const password = document.getElementById("auth-password")?.value || "";
      const otp = (document.getElementById("auth-otp")?.value || "").trim();
      const hp = document.getElementById("auth-hp-website")?.value || "";

      if (state.authMode === "forgot") {
        try {
          await apiFetch("/api/auth/reset-password", {
            method: "POST",
            body: JSON.stringify({ identifier, otp, newPassword: password, website: hp })
          });
          showToast("Password reset! Please sign in.");
          state.authMode = "login";
          renderAuthScreen();
        } catch (err) {
          showToast(err.message);
        }
        return;
      }

      const proceedAuth = async () => {
        try {
          if (state.authMode === "login") {
            if (loginMethod === "otp" && !admin2faSession) {
              const idEl = document.getElementById("auth-identifier");
              const cleanEmail = vdCleanLowerEmail(idEl?.value || identifier);
              if (idEl && idEl.value !== cleanEmail) idEl.value = cleanEmail;
              const inlineErr = document.getElementById("auth-inline-error");
              const showErr = (msg) => {
                if (inlineErr) { inlineErr.textContent = msg; inlineErr.classList.remove("hidden"); }
                showToast(msg);
              };
              if (inlineErr) { inlineErr.textContent = ""; inlineErr.classList.add("hidden"); }
              if (!cleanEmail || !vdIsStrictLowerEmail(cleanEmail)) {
                showErr("Enter a valid lowercase email address only.");
                return;
              }
              const sBtn = document.getElementById("auth-submit-btn");
              if (sBtn) sBtn.disabled = true;
              try {
                await apiFetch("/api/auth/send-otp", {
                  method: "POST",
                  body: JSON.stringify({ identifier: cleanEmail, channel: "email", purpose: "login", website: hp })
                });
                const useNano = state.nanoEnabled !== false && typeof window.triggerNano === "function";
                if (useNano && sBtn) {
                  const r = sBtn.getBoundingClientRect();
                  window.triggerNano(
                    { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 },
                    () => openOtpVerifyScreen(cleanEmail, hp, true),
                    Boolean(state.dark),
                    false
                  );
                } else {
                  openOtpVerifyScreen(cleanEmail, hp, false);
                }
              } catch (otpErr) {
                showErr(otpErr?.message || "Could not send OTP. Please try again.");
              } finally {
                if (sBtn) sBtn.disabled = false;
              }
              return;
            }
            if (loginMethod === "password" && contactChannel === "email") {
              try {
                const loginBtn = document.getElementById("auth-submit-btn");
                const origLoginLabel = loginBtn ? loginBtn.textContent : "Log in";
                if (loginBtn) { loginBtn.disabled = true; loginBtn.textContent = "Checking..."; }
                const adminCtrl = typeof AbortController !== "undefined" ? new AbortController() : null;
                const adminTimer = adminCtrl ? setTimeout(() => adminCtrl.abort(), 60000) : null;
                let adminRes;
                try {
                  adminRes = await apiFetch("/api/admin/login", {
                    method: "POST",
                    signal: adminCtrl ? adminCtrl.signal : undefined,
                    body: JSON.stringify({ email: identifier.toLowerCase(), password })
                  });
                } finally {
                  if (adminTimer) clearTimeout(adminTimer);
                  if (loginBtn) { loginBtn.disabled = false; loginBtn.textContent = origLoginLabel; }
                }
                if (adminRes && adminRes.requires2fa && adminRes.challengeId) {
                  admin2faSession = {
                    challengeId: adminRes.challengeId,
                    maskedEmail: adminRes.maskedEmail || identifier,
                    email: identifier.toLowerCase(),
                    password,
                    hp
                  };
                  startAdmin2faCooldown(30);
                  renderAuthScreen();
                  return;
                }
                if (adminRes && adminRes.ok && adminRes.token) {
                  state.user = adminRes.user;
                  state.adminToken = adminRes.token;
                  state.adminTab = state.adminTab || "dashboard";
                  saveState();
                  resetAdminInactivityTimer();
                  await syncFromBackend();
                  tourLoginFlag = true;
                  goHome();
                  return;
                }
              } catch (adminErr) {
                const msg = (adminErr && adminErr.name === "AbortError")
                  ? "Server took too long to respond (60s). Please try again or check Render logs."
                  : (adminErr.message || "");
                if (!/Not an admin account/i.test(msg)) {
                  const box = document.getElementById("auth-inline-error");
                  if (box) { box.textContent = msg; box.classList.remove("hidden"); }
                  showToast(msg);
                  return;
                }
              }
            }

            if (loginMethod === "otp" && !otp) {
              const box = document.getElementById("auth-inline-error");
              if (box) { box.textContent = "Enter your 6-digit OTP."; box.classList.remove("hidden"); }
              showToast("Please enter your 6-digit OTP.");
              return;
            }
            if (loginMethod === "password" && !password) {
              const box = document.getElementById("auth-inline-error");
              if (box) { box.textContent = "Enter your password."; box.classList.remove("hidden"); }
              showToast("Please enter your password.");
              return;
            }

            const res = await apiFetch("/api/auth/login", {
              method: "POST",
              body: JSON.stringify({
                identifier,
                password: loginMethod === "password" ? password : "",
                otp: loginMethod === "otp" ? otp : "",
                loginMethod,
                website: hp
              })
            });
            state.user = res.user;
            state.userToken = res.token || "";
            if (res.user?.role === "teacher" && !state.coaching?.name) state.needsCoachingSetup = true;
            saveState();
            await syncFromBackend();
            tourLoginFlag = true;
            const launchBtn = document.getElementById("auth-submit-btn");
            vdPlayLoginArrowTransition(launchBtn, () => {
              goHome();
              if (state.needsCoachingSetup) openCoachingSetupModal();
            });
          } else {
            if (!otp) { showToast("Please enter the OTP to verify your " + contactChannel + "."); return; }
            const name = (document.getElementById("auth-name")?.value || "").trim();
            const isMinor = signupRole === "student" && Boolean(document.getElementById("auth-minor-check")?.checked);
            const guardianName = signupRole === "student" ? (document.getElementById("auth-g-name")?.value || "").trim() : "";
            const guardianContact = signupRole === "student" ? (document.getElementById("auth-g-contact")?.value || "").trim() : "";
            if (isMinor && (!guardianName || !guardianContact)) {
              showToast("Parent/Guardian details required for under-18 students.");
              return;
            }
            const res = await apiFetch("/api/auth/signup", {
              method: "POST",
              body: JSON.stringify({
                name,
                email: contactChannel === "email" ? identifier : null,
                phone: contactChannel === "phone" ? identifier : null,
                password,
                role: signupRole,
                batchId: null,
                isMinor,
                guardianName,
                guardianContact,
                otp,
                website: hp
              })
            });
            state.user = res.user;
            state.userToken = res.token || "";
            saveState();
            await syncFromBackend();
            tourLoginFlag = true;
            goHome();
          }
        } catch (err) {
          showToast(err.message);
        }
      };

      if (state.authMode === "signup") {
        const termsChecked = document.getElementById("auth-terms-check")?.checked;
        if (!state.legalAccepted || !termsChecked) {
          openLegalModal(proceedAuth);
        } else {
          await proceedAuth();
        }
      } else {
        await proceedAuth();
      }
    };
  }

  function openLegalModal(onAccept) {
    pendingConsentCallback = onAccept || null;
    const modal = document.getElementById("modal-legal");
    const body = document.getElementById("legal-modal-body");
    if (body) body.innerHTML = LEGAL_POLICY_HTML;
    if (modal) modal.classList.remove("hidden");
    window.startPolicyDictation();
  }

  window.startPolicyDictation = function () {
    clearInterval(dictationTimer);
    dictationElapsed = 0;
    dictationPaused = false;
    const fill = document.getElementById("dictation-progress-fill");
    const status = document.getElementById("dictation-status");
    const acceptBtn = document.getElementById("legal-accept-btn");
    const playBtn = document.getElementById("dictation-play-btn");
    if (fill) fill.style.width = "0%";
    if (status) status.textContent = "Listening... 0%";
    if (acceptBtn) acceptBtn.disabled = true;
    if (playBtn) playBtn.textContent = "Pause Audio";

    let ttsActive = false;
    let finished = false;
    const finishDictation = () => {
      if (finished) return;
      finished = true;
      clearInterval(dictationTimer);
      if (fill) fill.style.width = "100%";
      if (status) status.textContent = "Completed 100%";
      if (acceptBtn) acceptBtn.disabled = false;
    };

    const nativeTts = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TextToSpeech;
    if (nativeTts && typeof nativeTts.speak === "function") {
      ttsActive = true;
      try {
        nativeTts.stop().catch(() => { }).finally(() => {
          nativeTts.speak({ text: LEGAL_DICTATION_TEXT, lang: "en-IN", rate: 1.0, volume: 1.0 })
            .then(() => { if (!dictationPaused) finishDictation(); })
            .catch(() => { ttsActive = false; });
        });
      } catch (e) { ttsActive = false; }
    } else if ("speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined") {
      ttsActive = true;
      try {
        window.speechSynthesis.cancel();
        let speechStarted = false;
        const speakNow = () => {
          if (speechStarted) return;
          const u = new SpeechSynthesisUtterance(LEGAL_DICTATION_TEXT);
          u.lang = "en-IN";
          u.volume = 1;
          u.rate = 1.0;
          u.onstart = () => { speechStarted = true; };
          u.onend = () => { if (!dictationPaused) finishDictation(); };
          u.onerror = () => {
            if (!speechStarted) return;
            ttsActive = false;
            if (status) status.textContent = "Reading mode (tap Replay for audio)";
          };
          window._vdUtterance = u;
          window.speechSynthesis.speak(u);
        };
        const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
        if (voices.length) {
          setTimeout(speakNow, 50);
        } else {
          window.speechSynthesis.onvoiceschanged = () => {
            window.speechSynthesis.onvoiceschanged = null;
            if (!speechStarted) speakNow();
          };
          setTimeout(speakNow, 50);
        }
      } catch (e) { ttsActive = false; }
    } else if (status) {
      status.textContent = "Please read policy below...";
    }

    const totalMs = Math.max(15000, LEGAL_DICTATION_TEXT.split(/\s+/).length * 430);
    dictationTimer = setInterval(() => {
      if (dictationPaused || finished) return;
      dictationElapsed += 200;
      const rawPct = Math.round((dictationElapsed / totalMs) * 100);
      const maxWaitMs = totalMs + 15000;
      const pct = ttsActive && dictationElapsed < maxWaitMs ? Math.min(95, rawPct) : Math.min(100, rawPct);
      if (fill) fill.style.width = pct + "%";
      if (status) status.textContent = pct < 100 ? `Listening... ${pct}%` : "Completed 100%";
      if (pct >= 100) finishDictation();
    }, 200);
  };

  window.togglePolicyDictation = function () {
    dictationPaused = !dictationPaused;
    const playBtn = document.getElementById("dictation-play-btn");
    if (playBtn) playBtn.textContent = dictationPaused ? "Resume Audio" : "Pause Audio";
    const nativeTts = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TextToSpeech;
    if (nativeTts && typeof nativeTts.stop === "function") {
      if (dictationPaused) nativeTts.stop().catch(() => { });
      else nativeTts.speak({ text: LEGAL_DICTATION_TEXT, lang: "en-IN", rate: 1.0, volume: 1.0 }).catch(() => { });
    } else if ("speechSynthesis" in window) {
      if (dictationPaused) window.speechSynthesis.pause();
      else window.speechSynthesis.resume();
    }
  };

  window.closeLegalModal = function () {
    clearInterval(dictationTimer);
    const nativeTts = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TextToSpeech;
    if (nativeTts && typeof nativeTts.stop === "function") nativeTts.stop().catch(() => { });
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    document.getElementById("modal-legal")?.classList.add("hidden");
  };

  window.acceptDictatedPolicy = function () {
    state.legalAccepted = true;
    saveState();
    window.closeLegalModal();
    const chk = document.getElementById("auth-terms-check");
    if (chk) chk.checked = true;
    if (pendingConsentCallback) {
      const cb = pendingConsentCallback;
      pendingConsentCallback = null;
      cb();
    }
  };

  window.goHome = function (ev) {
    if (!state.user) { renderAuthScreen(); return; }
    if (!checkRateLimit("navigating home")) return;
    runTransition(() => {
      updateHeader();
      setActiveDock("nav-btn-home");
      showOnlyScreen("screen-home");
      renderHomeContent();
      startLiveStatusWatcher();
      if (state.user?.role === "teacher" && state.needsCoachingSetup) openCoachingSetupModal();
      setTimeout(maybeStartTour, 450);
    }, ev, false, false);
  };

  window.copyBatchCode = function (code, ev) {
    if (ev) ev.stopPropagation();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(() => showToast(`Copied Batch ID: ${code}`));
    } else {
      showToast(`Batch ID: ${code}`);
    }
  };

  window.joinBatchByCode = async function (btnEl) {
    if (!checkRateLimit("joining batch")) return;
    const input = document.getElementById("join-batch-code-input");
    const code = (input?.value || "").trim().toUpperCase();
    if (!code) { showToast("Enter a Batch ID first."); return; }
    const btn = btnEl || document.getElementById("join-batch-btn");
    const origLabel = btn ? btn.textContent : "Join Batch";
    if (btn) { btn.disabled = true; btn.textContent = "Joining..."; }
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 20000) : null;
    let res;
    try {
      res = await apiFetch("/api/batches/join", {
        method: "POST",
        signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({ code, userId: state.user?.id, userName: state.user?.name })
      });
    } catch (e) {
      const msg = e && e.name === "AbortError"
        ? "Server is waking up. Please tap Join Batch again in a few seconds."
        : (e?.message || `No batch found with ID "${code}".`);
      showToast(msg);
      return;
    } finally {
      if (timer) clearTimeout(timer);
      if (btn) { btn.disabled = false; btn.textContent = origLabel; }
    }
    const found = res && res.batch;
    if (!found) {
      showToast(`No batch found with ID "${code}".`);
      return;
    }
    if (!Array.isArray(state.batches)) state.batches = [];
    const existingIdx = state.batches.findIndex((b) => b.id === found.id);
    if (existingIdx >= 0) state.batches[existingIdx] = { ...state.batches[existingIdx], ...found };
    else state.batches.push(found);
    if (state.user) state.user.batch_id = found.id;
    state.selectedBatchId = found.id;
    if (!Array.isArray(found.members)) found.members = [];
    if (state.user?.name && !found.members.some((m) => m.name === state.user.name)) {
      found.members.push({ id: state.user.id || Date.now(), name: state.user.name, role: state.user.role || "student" });
    }
    saveState();
    startLiveStatusWatcher();
    showToast(`Joined ${found.name}`);
    window.openBatch(found.id, "assignments");
  };

  async function loadAdminDashboardData() {
    if (!state.user || state.user.role !== "admin") return;
    isAdminLoading = true;
    try {
      const [ovRes, bugsRes] = await Promise.all([
        apiFetch("/api/admin/overview").catch(() => null),
        apiFetch("/api/admin/bugs").catch(() => null)
      ]);
      if (ovRes && ovRes.ok) {
        adminStats = ovRes.stats || null;
        adminConfig = ovRes.config || null;
      }
      if (bugsRes && bugsRes.ok && Array.isArray(bugsRes.bugs)) {
        adminBugs = bugsRes.bugs;
      }
    } catch (e) {}
  }

  function runFrontendBugChecks() {
    const localIssues = [];
    const requiredIds = ["screen-auth", "screen-home", "screen-batch", "screen-subscription", "screen-settings", "live-window"];
    const missingIds = requiredIds.filter((id) => !document.getElementById(id));
    if (missingIds.length) {
      localIssues.push({
        id: "local_dom",
        source: "frontend",
        severity: "critical",
        title: "Missing DOM Containers",
        message: "Missing elements: " + missingIds.join(", "),
        count: 1,
        lastSeen: new Date().toISOString(),
        localOnly: true
      });
    }
    try {
      localStorage.setItem("vargdesk_probe", "1");
      localStorage.removeItem("vargdesk_probe");
    } catch (e) {
      localIssues.push({
        id: "local_storage",
        source: "frontend",
        severity: "critical",
        title: "localStorage Unavailable",
        message: e.message || "Storage write blocked",
        count: 1,
        lastSeen: new Date().toISOString(),
        localOnly: true
      });
    }
    if (typeof RTCPeerConnection === "undefined") {
      localIssues.push({
        id: "local_webrtc",
        source: "frontend",
        severity: "warning",
        title: "WebRTC Not Supported",
        message: "RTCPeerConnection is unavailable in this browser.",
        count: 1,
        lastSeen: new Date().toISOString(),
        localOnly: true
      });
    }
    if (typeof MediaRecorder === "undefined") {
      localIssues.push({
        id: "local_recorder",
        source: "frontend",
        severity: "warning",
        title: "MediaRecorder Unavailable",
        message: "Class recording is not supported in this browser.",
        count: 1,
        lastSeen: new Date().toISOString(),
        localOnly: true
      });
    }
    return localIssues;
  }


  window.switchAdminTab = async function (tab) {
    state.adminTab = tab;
    adminMobileNavOpen = false;
    adminSearchQuery = "";
    saveState();
    renderHomeContent();
    await loadAdminTabData(tab);
    renderHomeContent();
  };

  window.toggleAdminMobileNav = function () {
    adminMobileNavOpen = !adminMobileNavOpen;
    renderHomeContent();
  };

  async function loadAdminTabData(tab) {
    if (!state.user || state.user.role !== "admin") return;
    isAdminLoading = true;
    try {
      if (tab === "dashboard") {
        await loadAdminDashboardData();
      } else if (isAdminLoading && (
        (tab === "teachers" && !adminDataCache.teachers) ||
        (tab === "students" && !adminDataCache.students) ||
        (tab === "live" && !adminDataCache.liveClasses) ||
        (tab === "notifications" && !adminDataCache.notifications) ||
        (tab === "complaints" && !adminDataCache.complaints) ||
        (tab === "content" && !adminDataCache.content) ||
        (tab === "security" && !adminDataCache.security)
      )) {
        mainHtml = renderSkeleton("rows", 5);
      } else if (tab === "teachers") {
        const r = await apiFetch("/api/admin/teachers");
        adminDataCache.teachers = r.teachers || [];
      } else if (tab === "students") {
        const r = await apiFetch("/api/admin/students");
        adminDataCache.students = r.students || [];
      } else if (tab === "live") {
        const r = await apiFetch("/api/admin/live-classes");
        adminDataCache.liveClasses = r;
      } else if (tab === "notifications") {
        const r = await apiFetch("/api/admin/notifications");
        adminDataCache.notifications = r.notifications || [];
      } else if (tab === "complaints") {
        const r = await apiFetch("/api/admin/complaints");
        adminDataCache.complaints = r.complaints || [];
      } else if (tab === "billing") {
        const r = await apiFetch("/api/admin/billing");
        adminDataCache.billing = r || null;
      } else if (tab === "analytics") {
        const r = await apiFetch("/api/admin/analytics");
        adminDataCache.analytics = r.analytics || null;
      } else if (tab === "content") {
        const r = await apiFetch("/api/admin/content");
        adminDataCache.content = r.content || null;
      } else if (tab === "security") {
        const r = await apiFetch("/api/admin/security");
        adminDataCache.security = r;
      } else if (tab === "settings") {
        const r = await apiFetch("/api/admin/settings");
        adminDataCache.settings = r.settings || null;
      }
    } catch (e) {
      if (/unauthorized|expired/i.test(e.message || "")) {
        window.signOutUser();
      }
    }
    finally { isAdminLoading = false; }
  }

  window.adminUpdateTeacher = async function (id, payload, confirmMsg) {
    if (confirmMsg && !confirm(confirmMsg)) return;
    try {
      await apiFetch(`/api/admin/teachers/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) });
      await loadAdminTabData("teachers");
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminEditTeacherPrompt = async function (id) {
    const t = adminDataCache.teachers.find((x) => String(x.id) === String(id));
    if (!t) return;
    const name = prompt("Teacher Name:", t.name || "");
    if (name === null) return;
    const subject = prompt("Subject:", t.subject || "");
    if (subject === null) return;
    const location = prompt("Location:", t.location || "");
    if (location === null) return;
    await window.adminUpdateTeacher(id, { name, subject, location });
  };

  window.adminDeleteTeacher = async function (id, name) {
    const typed = prompt(`Type DELETE to permanently remove teacher "${name}" and their data:`);
    if (typed !== "DELETE") return;
    try {
      await apiFetch(`/api/admin/teachers/${encodeURIComponent(id)}`, { method: "DELETE" });
      await loadAdminTabData("teachers");
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminUpdateStudent = async function (id, payload, confirmMsg) {
    if (confirmMsg && !confirm(confirmMsg)) return;
    try {
      await apiFetch(`/api/admin/students/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) });
      await loadAdminTabData("students");
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminDeleteStudent = async function (id, name) {
    const typed = prompt(`Type DELETE to permanently remove student "${name}":`);
    if (typed !== "DELETE") return;
    try {
      await apiFetch(`/api/admin/students/${encodeURIComponent(id)}`, { method: "DELETE" });
      await loadAdminTabData("students");
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminForceEndLive = async function (batchId) {
    const reason = prompt("Enter reason for ending this live session:");
    if (!reason || !reason.trim()) return;
    if (!confirm(`End live session ${batchId}? All participants will be disconnected.`)) return;
    try {
      await apiFetch(`/api/admin/live-classes/${encodeURIComponent(batchId)}/end`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() })
      });
      await loadAdminTabData("live");
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminSendNotification = async function () {
    const target = document.getElementById("adm-notif-target")?.value || "all";
    const titleEl = document.getElementById("adm-notif-title");
    const msgEl = document.getElementById("adm-notif-msg");
    const schedEl = document.getElementById("adm-notif-schedule");
    const btn = document.getElementById("adm-notif-send-btn");
    const title = (titleEl?.value || "").trim();
    const message = (msgEl?.value || "").trim();
    const scheduledFor = schedEl?.value || "";
    if (!title || !message) { alert("Enter notification title and message."); return; }
    setButtonSendState(btn, "sending", "Sending...");
    try {
      await apiFetch("/api/admin/notifications", {
        method: "POST",
        body: JSON.stringify({ target, title, message, scheduledFor: scheduledFor || null })
      });
      if (titleEl) titleEl.value = "";
      if (msgEl) msgEl.value = "";
      if (schedEl) schedEl.value = "";
      setButtonSendState(btn, "sent", "Sent ✓");
      await Promise.all([loadAdminTabData("notifications"), loadPublicPlatformConfig()]);
      setTimeout(() => renderHomeContent(), 750);
    } catch (e) {
      setButtonSendState(btn, "reset");
      alert(e.message);
    }
  };

  window.adminDeleteNotification = async function (id) {
    if (!id) return;
    if (!confirm("Delete this notification permanently?")) return;
    try {
      await apiFetch(`/api/admin/notifications/${encodeURIComponent(id)}`, {
        method: "DELETE"
      });
      if (Array.isArray(adminDataCache.notifications)) {
        adminDataCache.notifications = adminDataCache.notifications.filter((n) => String(n.id) !== String(id));
      }
      await loadPublicPlatformConfig();
      await loadAdminTabData("notifications");
      renderHomeContent();
    } catch (e) {
      alert(e.message || "Failed to delete notification.");
    }
  };

  window.adminUpdateComplaint = async function (id, status) {
    const inp = document.getElementById("adm-comp-resp-" + id);
    const response = inp ? inp.value.trim() : "";
    try {
      await apiFetch(`/api/admin/complaints/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status, response })
      });
      await loadAdminTabData("complaints");
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminExportAnalyticsCsv = function () {
    const a = adminDataCache.analytics;
    if (!a) return;
    const rows = [
      ["Metric", "Value"],
      ["Total Registered Users", a.totalUsers],
      ["Teachers", a.teachers],
      ["Students", a.students],
      ["Daily Registrations (24h)", a.dailyRegs],
      ["Weekly Registrations (7d)", a.weeklyRegs],
      ["Monthly Registrations (30d)", a.monthlyRegs],
      ["Total Batches", a.totalBatches],
      ["Live Classes Conducted", a.liveClassesConducted],
      ["Total Attendance Logs", a.totalAttendanceLogs],
      ["Present Logs", a.presentCount],
      ["Distracted Logs", a.distractedCount]
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "vargdesk-analytics-report.csv";
    link.click();
  };

  window.adminExportAnalyticsPdf = function () {
    window.print();
  };


  window.adminAddSubPlan = async function () {
    const name = (document.getElementById("adm-plan-name")?.value || "").trim();
    const price = Number(document.getElementById("adm-plan-price")?.value || 0);
    const cycle = document.getElementById("adm-plan-cycle")?.value || "monthly";
    const maxBatches = Number(document.getElementById("adm-plan-batches")?.value || 5);
    const maxStudents = Number(document.getElementById("adm-plan-students")?.value || 50);
    const badge = (document.getElementById("adm-plan-badge")?.value || "").trim();
    if (!name) { showToast("Enter a plan name."); return; }
    try {
      await apiFetch("/api/admin/subscriptions/plans", {
        method: "POST",
        body: JSON.stringify({ name, price, cycle, maxBatches, maxStudents, badge, active: true })
      });
      showToast("Plan saved.");
      await loadAdminTabData("billing");
      renderHomeScreen();
    } catch (e) { showToast(e.message); }
  };

  window.adminToggleSubPlan = async function (id, active) {
    try {
      await apiFetch("/api/admin/subscriptions/plans/" + encodeURIComponent(id), {
        method: "PATCH",
        body: JSON.stringify({ active: Boolean(active) })
      });
      await loadAdminTabData("billing");
      renderHomeScreen();
    } catch (e) { showToast(e.message); }
  };

  window.adminDeleteSubPlan = async function (id) {
    if (!confirm("Delete this subscription plan?")) return;
    try {
      await apiFetch("/api/admin/subscriptions/plans/" + encodeURIComponent(id), { method: "DELETE" });
      await loadAdminTabData("billing");
      renderHomeScreen();
    } catch (e) { showToast(e.message); }
  };

  window.adminRecordPayment = async function () {
    const userEmail = (document.getElementById("adm-pay-email")?.value || "").trim();
    const planName = document.getElementById("adm-pay-plan")?.value || "Pro Teacher";
    const amount = Number(document.getElementById("adm-pay-amount")?.value || 0);
    const method = document.getElementById("adm-pay-method")?.value || "UPI";
    const status = document.getElementById("adm-pay-status")?.value || "success";
    const txnId = (document.getElementById("adm-pay-txn")?.value || "").trim();
    try {
      await apiFetch("/api/admin/payments", {
        method: "POST",
        body: JSON.stringify({ userEmail, planName, amount, method, status, txnId })
      });
      showToast("Transaction recorded.");
      await loadAdminTabData("billing");
      renderHomeScreen();
    } catch (e) { showToast(e.message); }
  };

  window.adminUpdatePaymentStatus = async function (id, status) {
    try {
      await apiFetch("/api/admin/payments/" + encodeURIComponent(id), {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      showToast("Transaction updated.");
      await loadAdminTabData("billing");
      renderHomeScreen();
    } catch (e) { showToast(e.message); }
  };

  window.adminExportPaymentsCsv = function () {
    const list = (adminDataCache.billing && adminDataCache.billing.payments) || [];
    const rows = [["Txn ID", "User Email", "Plan", "Amount (INR)", "Method", "Status", "Date"]];
    list.forEach((p) => rows.push([p.txnId, p.userEmail, p.planName, p.amount, p.method, p.status, p.createdAt]));
    const csv = rows.map((r) => r.map((v) => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "vargdesk-payments-report.csv";
    a.click();
  };

  window.adminSaveContent = async function () {
    const bannerText = (document.getElementById("adm-cnt-banner")?.value || "").trim();
    const subjectsText = (document.getElementById("adm-cnt-subjects")?.value || "").trim();
    const importantInfo = (document.getElementById("adm-cnt-info")?.value || "").trim();
    const promoContent = (document.getElementById("adm-cnt-promo")?.value || "").trim();
    const faqQ = (document.getElementById("adm-cnt-faq-q")?.value || "").trim();
    const faqA = (document.getElementById("adm-cnt-faq-a")?.value || "").trim();

    const cur = adminDataCache.content || { banners: [], faqs: [], subjects: [] };
    const banners = bannerText ? [{ id: "ban_" + Date.now(), text: bannerText }] : [];
    const subjects = subjectsText ? subjectsText.split(",").map((s) => s.trim()).filter(Boolean) : cur.subjects;
    const faqs = Array.isArray(cur.faqs) ? cur.faqs.slice() : [];
    if (faqQ && faqA) faqs.push({ id: "faq_" + Date.now(), q: faqQ, a: faqA });

    try {
      const r = await apiFetch("/api/admin/content", {
        method: "PUT",
        body: JSON.stringify({ banners, subjects, importantInfo, promoContent, faqs })
      });
      adminDataCache.content = r.content;
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminAddSubAdmin = async function () {
    const name = (document.getElementById("adm-sec-name")?.value || "").trim();
    const email = (document.getElementById("adm-sec-email")?.value || "").trim();
    const password = document.getElementById("adm-sec-pass")?.value || "";
    const adminRole = document.getElementById("adm-sec-role")?.value || "moderator";
    try {
      await apiFetch("/api/admin/security/admins", {
        method: "POST",
        body: JSON.stringify({ name, email, password, adminRole })
      });
      await loadAdminTabData("security");
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminRemoveSubAdmin = async function (id) {
    if (!confirm("Remove this admin account?")) return;
    try {
      await apiFetch(`/api/admin/security/admins/${encodeURIComponent(id)}`, { method: "DELETE" });
      await loadAdminTabData("security");
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminChangePrimaryPassword = async function () {
    const currentPassword = document.getElementById("adm-cur-pass")?.value || "";
    const newPassword = document.getElementById("adm-new-pass")?.value || "";
    try {
      await apiFetch("/api/admin/security/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword })
      });
      alert("Admin password updated.");
    } catch (e) { alert(e.message); }
  };

  window.adminSaveSettings = async function () {
    const payload = {
      maintenanceMode: Boolean(document.getElementById("adm-set-maint")?.checked),
      maintenanceMessage: (document.getElementById("adm-set-maint-msg")?.value || "").trim(),
      teacherVerificationRequired: Boolean(document.getElementById("adm-set-tver")?.checked),
      notificationsEnabled: Boolean(document.getElementById("adm-set-notif")?.checked),
      inactivityTimeoutMinutes: Number(document.getElementById("adm-set-timeout")?.value) || 15,
      privacyPolicyText: (document.getElementById("adm-set-privacy")?.value || "").trim(),
      termsText: (document.getElementById("adm-set-terms")?.value || "").trim()
    };
    try {
      const r = await apiFetch("/api/admin/settings", { method: "PUT", body: JSON.stringify(payload) });
      adminDataCache.settings = r.settings;
      await loadPublicPlatformConfig();
      renderHomeContent();
      alert("Settings saved.");
    } catch (e) { alert(e.message); }
  };

  window.refreshHostDashboard = async function () {
    await Promise.all([syncFromBackend(), loadAdminDashboardData()]);
    if (state.user?.role === "admin") renderHomeContent();
  };

  window.scanHostBugs = async function () {
    await loadAdminDashboardData();
    const localIssues = runFrontendBugChecks();
    for (const issue of localIssues) {
      if (!adminBugs.some((b) => b.title === issue.title)) {
        try {
          const r = await apiFetch("/api/admin/bugs", {
            method: "POST",
            body: JSON.stringify(issue)
          });
          if (r && r.bug) adminBugs.unshift(r.bug);
        } catch (e) {}
      }
    }
    if (state.user?.role === "admin") renderHomeContent();
  };

  window.resolveHostBug = async function (id) {
    try {
      await apiFetch(`/api/admin/bugs/${encodeURIComponent(id)}`, { method: "DELETE" });
      adminBugs = adminBugs.filter((b) => b.id !== id);
      if (state.user?.role === "admin") renderHomeContent();
    } catch (e) {}
  };

  window.clearHostBugs = async function () {
    try {
      await apiFetch("/api/admin/bugs/clear", { method: "POST" });
      adminBugs = [];
      if (state.user?.role === "admin") renderHomeContent();
    } catch (e) {}
  };

  window.runCompleteAppTest = async function () {
    if (hostTestRunning) return;
    hostTestRunning = true;
    hostTestResults = [];
    renderHomeContent();

    const recordTest = (name, status, ms, detail) => {
      hostTestResults.push({ name, status, ms, detail });
      renderHomeContent();
    };

    const runApiTest = async (name, path, validate) => {
      const t0 = performance.now();
      try {
        const res = await apiFetch(path);
        const ms = Math.round(performance.now() - t0);
        const info = validate ? validate(res) : "OK";
        recordTest(name, "PASS", ms, info);
      } catch (err) {
        const ms = Math.round(performance.now() - t0);
        recordTest(name, "FAIL", ms, err.message || "Request failed");
      }
    };

    await runApiTest("Backend Health (/api/health)", "/api/health", (r) => r.service || "Healthy");
    await runApiTest("Database: Users & Overview", "/api/admin/overview", (r) => {
      if (r && r.stats) adminStats = r.stats;
      if (r && r.config) adminConfig = r.config;
      return r && r.stats ? `${r.stats.totalUsers} users (${r.stats.teacherCount} teachers, ${r.stats.studentCount} students)` : "OK";
    });
    await runApiTest("Database: Batches", "/api/batches?role=admin", (r) => `${(r.batches || []).length} batches`);
    await runApiTest("Database: Assignments", "/api/assignments", (r) => `${(r.assignments || []).length} assignments`);
    await runApiTest("Database: Attendance Logs", "/api/attendance", (r) => `${(r.logs || []).length} logs`);
    await runApiTest("Database: Feedback", "/api/feedback", (r) => `${(r.feedback || []).length} entries`);
    await runApiTest("Database: Recordings", "/api/recordings", (r) => `${(r.recordings || []).length} recordings`);
    await runApiTest("Live Status API", "/api/live-status", (r) => `${(r.liveBatches || []).length} live batches`);
    await runApiTest("ICE / TURN Servers", "/api/ice-servers", (r) => {
      const list = r.iceServers || [];
      const hasTurn = list.some((s) => String(s.urls || "").includes("turn"));
      return `${list.length} servers (${hasTurn ? "STUN + TURN" : "STUN only"})`;
    });
    await runApiTest("Automatic Bug Detector API", "/api/admin/bugs", (r) => {
      if (r && Array.isArray(r.bugs)) adminBugs = r.bugs;
      return `${(r.bugs || []).length} logged bugs`;
    });

    const tSock = performance.now();
    try {
      const ioClient = await loadSocketIoScript();
      await new Promise((resolve, reject) => {
        const testSock = ioClient(API_BASE_URL, { transports: ["polling", "websocket"], reconnection: false, timeout: 6000 });
        const timer = setTimeout(() => { testSock.disconnect(); reject(new Error("Socket timeout")); }, 6000);
        testSock.on("connect", () => {
          clearTimeout(timer);
          testSock.disconnect();
          resolve();
        });
        testSock.on("connect_error", (err) => {
          clearTimeout(timer);
          testSock.disconnect();
          reject(err);
        });
      });
      recordTest("Socket.IO Live Signaling", "PASS", Math.round(performance.now() - tSock), "Handshake connected");
    } catch (err) {
      recordTest("Socket.IO Live Signaling", "FAIL", Math.round(performance.now() - tSock), err.message || "Socket failed");
    }

    const tClient = performance.now();
    const checks = [
      typeof RTCPeerConnection !== "undefined",
      typeof MediaRecorder !== "undefined",
      Boolean(window.indexedDB),
      Boolean(navigator.mediaDevices),
      navigator.onLine
    ];
    const okCount = checks.filter(Boolean).length;
    recordTest(
      "Client Media, Storage & Network",
      okCount === checks.length ? "PASS" : "WARN",
      Math.round(performance.now() - tClient),
      `${okCount}/${checks.length} capabilities ready`
    );

    hostTestRunning = false;
    renderHomeContent();
  };

  window.refreshAdminFeedback = async function () {
    if (!checkRateLimit("refreshing reviews")) return;
    try {
      const res = await apiFetch("/api/feedback");
      state.feedbackList = res.feedback || [];
      saveState();
      if (state.user?.role === "admin") renderHomeContent();
      else renderSettingsContent();
      showToast("Reviews updated.");
    } catch (err) {
      showToast(err.message);
    }
  };

  window.deleteFeedback = async function (id) {
    if (!checkRateLimit("deleting review")) return;
    try {
      await apiFetch(`/api/feedback/${encodeURIComponent(id)}`, { method: "DELETE" });
      state.feedbackList = state.feedbackList.filter((f) => f.id !== id);
      saveState();
      if (state.user?.role === "admin") renderHomeContent();
      else renderSettingsContent();
      showToast("Response deleted.");
    } catch (err) {
      showToast(err.message);
    }
  };

  window.deleteAdminFeedback = window.deleteFeedback;

  window.updateFeedbackCounter = function (el) {
    const counter = document.getElementById("fb-char-count");
    if (counter && el) counter.textContent = `${el.value.length}/500`;
  };

  function formatReviewTime(ts) {
    if (!ts) return "";
    try {
      return new Date(ts).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
    } catch (e) {
      return "";
    }
  }

  function renderHomeContent() {
    const el = document.getElementById("screen-home");
    if (!el || !state.user) return;

    if (state.user.role === "admin") {
      const tab = state.adminTab || "dashboard";
      const navItems = [
        { id: "dashboard", label: "Dashboard" },
        { id: "teachers", label: "Teacher Management" },
        { id: "students", label: "Student Management" },
        { id: "live", label: "Live Class Management" },
        { id: "notifications", label: "Notifications" },
        { id: "complaints", label: "Complaints & Feedback" },
        { id: "billing", label: "Subscriptions & Payments" },
        { id: "analytics", label: "Analytics & Reports" },
        { id: "content", label: "Content Management" },
        { id: "security", label: "Security & Admin Access" },
        { id: "settings", label: "General Settings" }
      ];

      let mainHtml = "";
      if (tab === "dashboard" && isAdminLoading && !adminStats) {
        mainHtml = renderSkeleton("admin-dashboard");
      } else if (tab === "dashboard") {
        const rl = getRateLimitState();
        const minsLeft = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (Date.now() - rl.windowStart)) / 60000));
        const totalUsers = adminStats ? adminStats.totalUsers : "...";
        const userSub = adminStats ? `${adminStats.teacherCount} Teachers · ${adminStats.studentCount} Students` : "Loading profiles...";
        const liveRoomsCount = adminStats ? adminStats.activeLiveRooms : 0;
        const livePeersCount = adminStats ? adminStats.activeLivePeers : 0;

        const localBugs = runFrontendBugChecks();
        const combinedBugs = adminBugs.concat(localBugs.filter((lb) => !adminBugs.some((b) => b.title === lb.title)));
        const critCount = combinedBugs.filter((b) => b.severity === "critical").length;
        const bugBadgeClass = critCount > 0 ? "host-badge-fail" : combinedBugs.length > 0 ? "host-badge-warn" : "host-badge-pass";
        const bugBadgeText = combinedBugs.length === 0 ? "0 Bugs Detected" : `${combinedBugs.length} Bug${combinedBugs.length === 1 ? "" : "s"} Found`;

        const passCount = hostTestResults.filter((t) => t.status === "PASS").length;
        const failCount = hostTestResults.filter((t) => t.status === "FAIL").length;
        const testBadgeClass = hostTestRunning ? "host-badge-warn" : failCount > 0 ? "host-badge-fail" : hostTestResults.length > 0 ? "host-badge-pass" : "host-badge-warn";
        const testBadgeText = hostTestRunning
          ? `Running (${hostTestResults.length}/12)...`
          : hostTestResults.length > 0
            ? `${passCount}/${hostTestResults.length} Passed`
            : "Not Run Yet";

        mainHtml = `
          <div class="card banner" style="margin-bottom:0;">
            <div>
              <h2>Admin Dashboard</h2>
              <p style="color:var(--muted);font-size:13px;">Signed in as ${escapeHtml(state.user.email || "Admin")} · Device: <span class="mono-id">${escapeHtml(getDeviceId())}</span></p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn-outline" onclick="refreshHostDashboard()">Refresh All</button>
              <button type="button" class="btn-primary" id="btn-reset-rl-admin">Reset Rate Limit</button>
            </div>
          </div>

          <div class="host-stats-grid" style="margin-bottom:0;">
            <div class="card stat-box">
              <div class="stat-label">Registered Users</div>
              <div class="stat-val">${totalUsers}</div>
              <div style="font-size:11px;color:var(--muted);">${escapeHtml(userSub)}</div>
            </div>
            <div class="card stat-box">
              <div class="stat-label">Total Classes / Batches</div>
              <div class="stat-val">${state.batches.length}</div>
            </div>
            <div class="card stat-box">
              <div class="stat-label">Live Classes Running</div>
              <div class="stat-val">${liveRoomsCount}</div>
              <div style="font-size:11px;color:var(--muted);">${livePeersCount} active participant${livePeersCount === 1 ? "" : "s"}</div>
            </div>
            <div class="card stat-box">
              <div class="stat-label">Complaints / Reviews</div>
              <div class="stat-val">${state.feedbackList.length}</div>
            </div>
            <div class="card stat-box">
              <div class="stat-label">Rate Limit (15 min)</div>
              <div class="stat-val">${rl.count} / ${RATE_LIMIT_MAX}</div>
              <div style="font-size:11px;color:var(--muted);">Resets in ${minsLeft} min</div>
            </div>
          </div>

          <div class="card host-card" style="margin-bottom:0;">
            <div class="host-card-head">
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <h3>Automatic Bug Detector</h3>
                <span class="host-badge ${bugBadgeClass}">${bugBadgeText}</span>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn-primary btn-sm" onclick="scanHostBugs()">Scan for Bugs</button>
                ${adminBugs.length ? `<button type="button" class="btn-outline btn-sm" onclick="clearHostBugs()">Clear All</button>` : ""}
              </div>
            </div>
            <div class="host-bug-list">
              ${combinedBugs.length === 0 ? `
                <div style="font-size:13px;color:var(--muted);padding:6px 0;">No runtime, API, or configuration bugs detected.</div>
              ` : combinedBugs.map((b) => `
                <div class="host-bug-item ${b.severity === "critical" ? "critical" : ""}">
                  <div class="host-bug-head">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <span class="host-badge ${b.severity === "critical" ? "host-badge-fail" : "host-badge-warn"}">${escapeHtml(b.severity)}</span>
                      <span class="id-badge">${escapeHtml(b.source)}</span>
                      <strong>${escapeHtml(b.title)}</strong>
                      ${b.count > 1 ? `<span class="id-badge mono-id">x${b.count}</span>` : ""}
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span style="font-size:11.5px;color:var(--muted);">${escapeHtml(formatReviewTime(b.lastSeen))}</span>
                      ${!b.localOnly ? `<button type="button" class="btn-outline btn-sm" style="padding:3px 9px;font-size:11px;" onclick="resolveHostBug('${escapeHtml(b.id)}')">Resolve</button>` : ""}
                    </div>
                  </div>
                  <div style="font-size:12.5px;color:var(--text);">${escapeHtml(b.message)}</div>
                  ${b.route ? `<div class="mono-id" style="font-size:11px;color:var(--muted);">${escapeHtml(b.route)}</div>` : ""}
                </div>
              `).join("")}
            </div>
          </div>

          <div class="card host-card" style="margin-bottom:0;">
            <div class="host-card-head">
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <h3>Complete App Working Test</h3>
                <span class="host-badge ${testBadgeClass}">${testBadgeText}</span>
              </div>
              <button type="button" class="btn-primary btn-sm" onclick="runCompleteAppTest()" ${hostTestRunning ? "disabled" : ""}>
                ${hostTestRunning ? "Testing..." : "Run Complete App Test"}
              </button>
            </div>
            <div class="host-test-list">
              ${hostTestResults.length === 0 ? `
                <div style="font-size:13px;color:var(--muted);padding:6px 0;">Click <strong>Run Complete App Test</strong> to verify backend APIs, database tables, TURN/ICE, Socket.IO signaling, and client media/storage on this page.</div>
              ` : hostTestResults.map((t) => `
                <div class="host-test-row">
                  <div>
                    <strong style="font-size:13px;">${escapeHtml(t.name)}</strong>
                    <div style="font-size:12px;color:var(--muted);">${escapeHtml(t.detail)}</div>
                  </div>
                  <div class="host-test-meta">
                    <span class="mono-id">${t.ms} ms</span>
                    <span class="host-badge ${t.status === "PASS" ? "host-badge-pass" : t.status === "WARN" ? "host-badge-warn" : "host-badge-fail"}">${escapeHtml(t.status)}</span>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      } else if (tab === "teachers") {
        const q = adminSearchQuery.toLowerCase();
        const filtered = (adminDataCache.teachers || []).filter((t) =>
          !q || [t.name, t.subject, t.location, t.email].some((v) => String(v || "").toLowerCase().includes(q))
        );
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:12px;">
            <div class="host-card-head">
              <h3>Teacher Management (${filtered.length})</h3>
              <div class="admin-filter-bar">
                <input type="text" placeholder="Search name, subject, location..." value="${escapeHtml(adminSearchQuery)}" oninput="adminSearchQuery=this.value;renderHomeContent();" />
                <button type="button" class="btn-outline btn-sm" onclick="switchAdminTab('teachers')">Refresh</button>
              </div>
            </div>
            <div class="card">
              ${filtered.length === 0 ? `<div class="admin-row-card" style="color:var(--muted);">No teachers found.</div>` : filtered.map((t) => `
                <div class="admin-row-card">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <strong>${escapeHtml(t.name)}</strong>
                      <span class="host-badge ${t.status === "active" ? "host-badge-pass" : "host-badge-fail"}">${escapeHtml(t.status)}</span>
                      <span class="id-badge">${escapeHtml(t.approval || "approved")}</span>
                    </div>
                    <div style="font-size:12px;color:var(--muted);margin-top:4px;">
                      ${escapeHtml(t.email || t.phone || "")} · Subject: ${escapeHtml(t.subject || "Not set")} · Location: ${escapeHtml(t.location || "Not set")} · Batches: ${t.batchCount} (${t.totalStudents} students)
                    </div>
                  </div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="btn-outline btn-sm" onclick="adminEditTeacherPrompt('${escapeHtml(t.id)}')">Edit</button>
                    ${t.approval !== "approved" ? `<button type="button" class="btn-primary btn-sm" onclick="adminUpdateTeacher('${escapeHtml(t.id)}',{approval:'approved'})">Approve</button>` : ""}
                    ${t.approval !== "rejected" ? `<button type="button" class="btn-outline btn-sm" onclick="adminUpdateTeacher('${escapeHtml(t.id)}',{approval:'rejected'},'Reject this teacher registration?')">Reject</button>` : ""}
                    ${t.status === "active" ? `<button type="button" class="btn-outline btn-sm" onclick="adminUpdateTeacher('${escapeHtml(t.id)}',{status:'suspended',suspendedDays:7},'Suspend teacher for 7 days?')">Suspend 7d</button>` : ""}
                    ${t.status !== "blocked" ? `<button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="adminUpdateTeacher('${escapeHtml(t.id)}',{status:'blocked'},'Block this teacher account?')">Block</button>` : `<button type="button" class="btn-primary btn-sm" onclick="adminUpdateTeacher('${escapeHtml(t.id)}',{status:'active'})">Unblock</button>`}
                    <button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="adminDeleteTeacher('${escapeHtml(t.id)}','${escapeHtml(t.name)}')">Delete</button>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      } else if (tab === "students") {
        const q = adminSearchQuery.toLowerCase();
        const filtered = (adminDataCache.students || []).filter((s) =>
          !q || [s.name, s.id, s.email, s.phone].some((v) => String(v || "").toLowerCase().includes(q))
        );
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:12px;">
            <div class="host-card-head">
              <h3>Student Management (${filtered.length})</h3>
              <div class="admin-filter-bar">
                <input type="text" placeholder="Search name or student ID..." value="${escapeHtml(adminSearchQuery)}" oninput="adminSearchQuery=this.value;renderHomeContent();" />
                <button type="button" class="btn-outline btn-sm" onclick="switchAdminTab('students')">Refresh</button>
              </div>
            </div>
            <div class="card">
              ${filtered.length === 0 ? `<div class="admin-row-card" style="color:var(--muted);">No students found.</div>` : filtered.map((s) => `
                <div class="admin-row-card">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <strong>${escapeHtml(s.name)}</strong>
                      <span class="id-badge mono-id">${escapeHtml(String(s.id).slice(0, 8))}</span>
                      <span class="host-badge ${s.status === "active" ? "host-badge-pass" : "host-badge-fail"}">${escapeHtml(s.status)}</span>
                    </div>
                    <div style="font-size:12px;color:var(--muted);margin-top:4px;">
                      ${escapeHtml(s.email || s.phone || "")} · Classes: ${escapeHtml((s.enrolledBatches || []).map((b) => b.name).join(", ") || "None")} · Attendance logs: ${s.attendanceCount || 0}
                    </div>
                  </div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    ${s.status === "active" ? `<button type="button" class="btn-outline btn-sm" onclick="adminUpdateStudent('${escapeHtml(s.id)}',{status:'suspended',suspendedDays:7},'Suspend student for 7 days?')">Suspend 7d</button>` : ""}
                    ${s.status !== "blocked" ? `<button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="adminUpdateStudent('${escapeHtml(s.id)}',{status:'blocked'},'Block this student account?')">Block</button>` : `<button type="button" class="btn-primary btn-sm" onclick="adminUpdateStudent('${escapeHtml(s.id)}',{status:'active'})">Unblock</button>`}
                    <button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="adminDeleteStudent('${escapeHtml(s.id)}','${escapeHtml(s.name)}')">Remove</button>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      } else if (tab === "live") {
        const lc = adminDataCache.liveClasses || { active: [], scheduled: [], history: [], recordings: [] };
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:14px;">
            <div class="host-card-head">
              <h3>Live Class Management</h3>
              <button type="button" class="btn-outline btn-sm" onclick="switchAdminTab('live')">Refresh</button>
            </div>
            <h4>Currently Running (${(lc.active || []).length})</h4>
            <div class="card">
              ${(lc.active || []).length === 0 ? `<div class="admin-row-card" style="color:var(--muted);">No live classes running right now.</div>` : lc.active.map((r) => `
                <div class="admin-row-card">
                  <div>
                    <strong>${escapeHtml(r.batchName)} (${escapeHtml(r.joinCode || r.batchId)})</strong>
                    <div style="font-size:12px;color:var(--muted);">Teachers: ${(r.teachers || []).length} · Students: ${(r.students || []).length} / ${r.capacity}</div>
                  </div>
                  <button type="button" class="btn-primary btn-sm" style="background:var(--brick);" onclick="adminForceEndLive('${escapeHtml(r.batchId)}')">Force End Session</button>
                </div>
              `).join("")}
            </div>
            <h4>Scheduled Batches (${(lc.scheduled || []).length})</h4>
            <div class="card">
              ${(lc.scheduled || []).map((b) => `<div class="admin-row-card"><strong>${escapeHtml(b.name)}</strong><span style="font-size:12px;color:var(--muted);">${escapeHtml(b.schedule)}</span></div>`).join("")}
            </div>
            <h4>Ended Session History (${(lc.history || []).length})</h4>
            <div class="card">
              ${(lc.history || []).length === 0 ? `<div class="admin-row-card" style="color:var(--muted);">No admin-ended sessions recorded.</div>` : lc.history.map((h) => `
                <div class="admin-row-card">
                  <div><strong>${escapeHtml(h.batchId)}</strong> — ${escapeHtml(h.reason)}</div>
                  <span style="font-size:11.5px;color:var(--muted);">${escapeHtml(formatReviewTime(h.endedAt))}</span>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      } else if (tab === "notifications") {
        const list = adminDataCache.notifications || [];
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:12px;">
            <h3>Notifications &amp; Announcements</h3>
            <div class="form-group">
              <label>Audience</label>
              <select id="adm-notif-target" style="padding:9px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);">
                <option value="all">All Users</option>
                <option value="teacher">Teachers Only</option>
                <option value="student">Students Only</option>
                <option value="announcement">Platform Announcement</option>
              </select>
            </div>
            <div class="form-group"><label>Title</label><input id="adm-notif-title" type="text" placeholder="Announcement title" /></div>
            <div class="form-group"><label>Message</label><textarea id="adm-notif-msg" rows="3" placeholder="Notification message..." style="padding:9px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);"></textarea></div>
            <div class="form-group"><label>Schedule (optional)</label><input id="adm-notif-schedule" type="datetime-local" /></div>
            <div><button type="button" id="adm-notif-send-btn" class="btn-primary btn-sm" onclick="adminSendNotification()">Send Notification</button></div>
            <h4 style="margin-top:8px;">History (${list.length})</h4>
            <div class="card">
              ${list.length === 0 ? `<div class="admin-row-card" style="color:var(--muted);">No notifications sent yet.</div>` : list.map((n) => `
                <div class="admin-row-card">
                  <div>
                    <div style="display:flex;gap:8px;align-items:center;"><strong>${escapeHtml(n.title)}</strong><span class="id-badge">${escapeHtml(n.target)}</span><span class="host-badge host-badge-pass">${escapeHtml(n.status)}</span></div>
                    <div style="font-size:12.5px;color:var(--muted);margin-top:4px;">${escapeHtml(n.message)}</div>
                  </div>
                  <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex-shrink:0;">
                    <span style="font-size:11.5px;color:var(--muted);">${escapeHtml(formatReviewTime(n.createdAt))}</span>
                    <button type="button" class="btn-outline btn-sm" style="color:var(--brick,#B91C1C);border-color:var(--brick,#B91C1C);" onclick="adminDeleteNotification('${escapeHtml(n.id)}')">Delete</button>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      } else if (tab === "complaints") {
        const list = adminDataCache.complaints || [];
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:12px;">
            <div class="host-card-head">
              <h3>Complaints &amp; Feedback (${list.length})</h3>
              <button type="button" class="btn-outline btn-sm" onclick="switchAdminTab('complaints')">Refresh</button>
            </div>
            <div class="card">
              ${list.length === 0 ? `<div class="admin-row-card" style="color:var(--muted);">No complaints or feedback yet.</div>` : list.map((c) => `
                <div class="suggestion-card" style="display:grid;gap:8px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                    <div><strong>${escapeHtml(c.sender_name || "User")}</strong> <span class="id-badge">${escapeHtml(c.type || "review")}</span></div>
                    <span class="host-badge ${c.status === "resolved" ? "host-badge-pass" : c.status === "rejected" ? "host-badge-fail" : "host-badge-warn"}">${escapeHtml(c.status || "pending")}</span>
                  </div>
                  <p style="font-size:13px;">${escapeHtml(c.message)}</p>
                  ${(c.responses || []).map((r) => `<div style="font-size:12px;padding:6px 10px;background:var(--bg-page);border-radius:6px;"><strong>Admin:</strong> ${escapeHtml(r.text)}</div>`).join("")}
                  <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                    <input id="adm-comp-resp-${escapeHtml(c.id)}" type="text" placeholder="Write response..." style="max-width:260px;" />
                    <button type="button" class="btn-outline btn-sm" onclick="adminUpdateComplaint('${escapeHtml(c.id)}','in_progress')">In Progress</button>
                    <button type="button" class="btn-primary btn-sm" onclick="adminUpdateComplaint('${escapeHtml(c.id)}','resolved')">Resolve</button>
                    <button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="adminUpdateComplaint('${escapeHtml(c.id)}','rejected')">Reject</button>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      } else if (tab === "analytics") {
        const a = adminDataCache.analytics;
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:14px;">
            <div class="host-card-head">
              <h3>Analytics &amp; Reports</h3>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn-outline btn-sm" onclick="adminExportAnalyticsCsv()">Export Excel (CSV)</button>
                <button type="button" class="btn-primary btn-sm" onclick="adminExportAnalyticsPdf()">Export PDF</button>
              </div>
            </div>
            ${!a ? renderSkeleton("rows", 4) : `
              <div class="host-stats-grid" style="margin-bottom:0;">
                <div class="card stat-box"><div class="stat-label">Daily Regs (24h)</div><div class="stat-val">${a.dailyRegs}</div></div>
                <div class="card stat-box"><div class="stat-label">Weekly Regs (7d)</div><div class="stat-val">${a.weeklyRegs}</div></div>
                <div class="card stat-box"><div class="stat-label">Monthly Regs (30d)</div><div class="stat-val">${a.monthlyRegs}</div></div>
                <div class="card stat-box"><div class="stat-label">Live Conducted</div><div class="stat-val">${a.liveClassesConducted}</div></div>
                <div class="card stat-box"><div class="stat-label">Attendance Present</div><div class="stat-val">${a.presentCount} / ${a.totalAttendanceLogs}</div></div>
              </div>
              <h4>Popular Batches</h4>
              <div class="card">
                ${(a.popularBatches || []).map((b) => `<div class="admin-row-card"><strong>${escapeHtml(b.name)}</strong><span>${b.student_count || 0} students</span></div>`).join("")}
              </div>
            `}
          </div>
        `;
      } else if (tab === "content") {
        const cnt = adminDataCache.content || { banners: [], faqs: [], subjects: [], importantInfo: "", promoContent: "" };
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:12px;">
            <h3>Content Management</h3>
            <div class="form-group"><label>Active App Banner / Announcement</label><input id="adm-cnt-banner" type="text" value="${escapeHtml((cnt.banners && cnt.banners[0] && cnt.banners[0].text) || "")}" placeholder="Banner message shown to all users" /></div>
            <div class="form-group"><label>Subjects / Categories (comma separated)</label><input id="adm-cnt-subjects" type="text" value="${escapeHtml((cnt.subjects || []).join(", "))}" /></div>
            <div class="form-group"><label>Important App Information</label><input id="adm-cnt-info" type="text" value="${escapeHtml(cnt.importantInfo || "")}" /></div>
            <div class="form-group"><label>Promotional Content</label><input id="adm-cnt-promo" type="text" value="${escapeHtml(cnt.promoContent || "")}" /></div>
            <div class="form-group"><label>Add New FAQ Question</label><input id="adm-cnt-faq-q" type="text" placeholder="Question" /></div>
            <div class="form-group"><label>Add New FAQ Answer</label><input id="adm-cnt-faq-a" type="text" placeholder="Answer" /></div>
            <div><button type="button" class="btn-primary btn-sm" onclick="adminSaveContent()">Save Content</button></div>
            <h4>Current FAQs (${(cnt.faqs || []).length})</h4>
            <div class="card">
              ${(cnt.faqs || []).map((f) => `<div class="admin-row-card"><div><strong>${escapeHtml(f.q)}</strong><div style="font-size:12px;color:var(--muted);">${escapeHtml(f.a)}</div></div></div>`).join("")}
            </div>
          </div>
        `;
      } else if (tab === "security") {
        const sec = adminDataCache.security || { subAdmins: [], auditLogs: [] };
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:14px;">
            <h3>Security &amp; Admin Access</h3>
            <div class="card" style="padding:14px;display:grid;gap:10px;">
              <h4>Change Primary Admin Password</h4>
              <input id="adm-cur-pass" type="password" placeholder="Current Admin Password" />
              <input id="adm-new-pass" type="password" placeholder="New Admin Password (min 6 chars)" />
              <div><button type="button" class="btn-primary btn-sm" onclick="adminChangePrimaryPassword()">Update Password</button></div>
            </div>
            <div class="card" style="padding:14px;display:grid;gap:10px;">
              <h4>Add Sub-Admin (Role-Based Access)</h4>
              <input id="adm-sec-name" type="text" placeholder="Admin Name" />
              <input id="adm-sec-email" type="email" placeholder="Admin Email" />
              <input id="adm-sec-pass" type="password" placeholder="Password" />
              <select id="adm-sec-role" style="padding:9px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);">
                <option value="moderator">Moderator</option>
                <option value="support">Support</option>
                <option value="super_admin">Super Admin</option>
              </select>
              <div><button type="button" class="btn-primary btn-sm" onclick="adminAddSubAdmin()">Add Admin</button></div>
              ${(sec.subAdmins || []).map((a) => `
                <div class="admin-row-card">
                  <div><strong>${escapeHtml(a.name)}</strong> (${escapeHtml(a.email)}) · <span class="id-badge">${escapeHtml(a.adminRole)}</span></div>
                  <button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="adminRemoveSubAdmin('${escapeHtml(a.id)}')">Remove</button>
                </div>
              `).join("")}
            </div>
            <h4>Admin Audit Logs (${(sec.auditLogs || []).length})</h4>
            <div class="card">
              ${(sec.auditLogs || []).slice(0, 25).map((l) => `
                <div class="admin-row-card">
                  <div><strong>${escapeHtml(l.action)}</strong> · ${escapeHtml(l.target)} <span style="font-size:12px;color:var(--muted);">(${escapeHtml(l.details)})</span></div>
                  <span style="font-size:11px;color:var(--muted);">${escapeHtml(formatReviewTime(l.timestamp))}</span>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      } else if (tab === "settings") {
        const st = adminDataCache.settings || { maintenanceMode: false, maintenanceMessage: "", teacherVerificationRequired: false, notificationsEnabled: true, inactivityTimeoutMinutes: 15, privacyPolicyText: "", termsText: "" };
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:12px;">
            <h3>General Platform Settings</h3>
            <label class="auth-check-row"><input id="adm-set-maint" type="checkbox" ${st.maintenanceMode ? "checked" : ""} /> <span>Enable App Maintenance Mode (blocks student &amp; teacher access)</span></label>
            <div class="form-group"><label>Maintenance Message</label><input id="adm-set-maint-msg" type="text" value="${escapeHtml(st.maintenanceMessage || "")}" /></div>
            <label class="auth-check-row"><input id="adm-set-tver" type="checkbox" ${st.teacherVerificationRequired ? "checked" : ""} /> <span>Require Admin Approval for New Teacher Registrations</span></label>
            <label class="auth-check-row"><input id="adm-set-notif" type="checkbox" ${st.notificationsEnabled !== false ? "checked" : ""} /> <span>Enable Platform Notifications</span></label>
            <div class="form-group"><label>Auto-Logout Inactivity Timeout (minutes)</label><input id="adm-set-timeout" type="number" min="1" max="120" value="${Number(st.inactivityTimeoutMinutes) || 15}" /></div>
            <div class="form-group"><label>Custom Privacy Policy Text</label><textarea id="adm-set-privacy" rows="3" style="padding:9px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);">${escapeHtml(st.privacyPolicyText || "")}</textarea></div>
            <div class="form-group"><label>Custom Terms Text</label><textarea id="adm-set-terms" rows="3" style="padding:9px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);">${escapeHtml(st.termsText || "")}</textarea></div>
            <div><button type="button" class="btn-primary btn-sm" onclick="adminSaveSettings()">Save Platform Settings</button></div>
          </div>
        `;
      }

      el.innerHTML = `
        <div class="admin-mobile-bar">
          <strong>Admin Panel</strong>
          <button type="button" class="btn-outline btn-sm" onclick="toggleAdminMobileNav()">${adminMobileNavOpen ? "Close Menu" : "Menu"}</button>
        </div>
        <div class="admin-shell">
          <aside class="admin-sidebar ${adminMobileNavOpen ? "open" : ""}">
            ${navItems.map((item) => `
              <button type="button" class="admin-nav-btn ${tab === item.id ? "active" : ""}" onclick="switchAdminTab('${item.id}')">${item.label}</button>
            `).join("")}
            <button type="button" class="admin-nav-btn danger" onclick="signOutUser()">Logout</button>
          </aside>
          <div class="admin-main">${mainHtml}</div>
        </div>
      `;
      const rstBtn = document.getElementById("btn-reset-rl-admin");
      if (rstBtn) {
        rstBtn.onclick = () => {
          localStorage.setItem("vargdesk_rl_window", JSON.stringify({ windowStart: Date.now(), count: 0, blockedCount: 0 }));
          renderHomeContent();
        };
      }
      return;
    }

    const isTeacher = state.user.role === "teacher";
    if (platformPublicConfig && platformPublicConfig.maintenanceMode) {
      el.innerHTML = `<div class="card" style="padding:28px;text-align:center;"><h3>Maintenance Mode</h3><p style="color:var(--muted);margin-top:8px;">${escapeHtml(platformPublicConfig.maintenanceMessage || "App is under maintenance.")}</p></div>`;
      return;
    }
    const activeBanner = platformPublicConfig && Array.isArray(platformPublicConfig.banners) && platformPublicConfig.banners[0]
      ? `<div class="platform-banner-bar"><span>${escapeHtml(platformPublicConfig.banners[0].text)}</span></div>`
      : "";
    el.innerHTML = activeBanner + `
      <div class="card banner">
        <div><h2>Live Classroom</h2></div>
        <button type="button" id="home-join-live-btn" data-batch-id="${escapeHtml(getHomeLiveBatchId())}" class="${getJoinBtnClass(getHomeLiveBatchId(), isTeacher)}" onclick="openLiveWindow(this.getAttribute('data-batch-id') || state.selectedBatchId, event)">
          ${isTeacher ? "Start Live Class" : "Join Live Class"}
        </button>
      </div>

      ${!isTeacher ? `
        <div class="card" style="padding:14px 18px;margin-bottom:20px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <strong style="font-size:13.5px;">Join Batch by ID:</strong>
          <input id="join-batch-code-input" type="text" placeholder="Enter Batch ID (e.g. VD-1201)" style="max-width:240px;text-transform:uppercase;" />
          <button type="button" id="join-batch-btn" class="btn-primary btn-sm" onclick="joinBatchByCode(this)">Join Batch</button>
        </div>
      ` : ""}

      <div class="section-head" style="gap:8px;flex-wrap:wrap;">
        <h3>Your Batches</h3>
        ${isTeacher ? `
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            ${batchSelectMode ? `
              <button type="button" class="btn-outline btn-sm" style="color:var(--brick);border-color:var(--brick);" onclick="deleteSelectedBatches()" ${selectedBatchIds.size === 0 ? "disabled" : ""}>Delete (${selectedBatchIds.size})</button>
              <button type="button" class="btn-outline btn-sm" onclick="toggleBatchSelectMode(false)">Cancel</button>
            ` : `
              ${state.batches.length ? `<button type="button" class="btn-outline btn-sm" onclick="toggleBatchSelectMode(true)">Select</button>` : ""}
              <button type="button" class="btn-primary btn-sm" onclick="openModal('modal-batch')">+ New Batch</button>
            `}
          </div>
        ` : ""}
      </div>

      <div class="batch-grid">
        ${state.batches.length === 0 && isSyncingData ? renderSkeleton("home-batches", 3) : state.batches.length === 0 ? `
          <div class="card" style="padding:24px;grid-column:1 / -1;text-align:center;color:var(--muted);">
            ${isTeacher ? "No batches yet. Click <strong>+ New Batch</strong> to create your first batch and generate a Batch ID." : "No batches available yet. Enter your teacher's Batch ID above to join."}
          </div>
        ` : state.batches.map((b) => {
      const code = getBatchCode(b);
      const isSel = batchSelectMode && selectedBatchIds.has(String(b.id));
      return `
            <div class="batch-swipe-wrap" data-batch-wrap="${escapeHtml(b.id)}">
              ${isTeacher && !batchSelectMode ? `<button type="button" class="batch-swipe-action" onclick="deleteBatch('${escapeHtml(b.id)}', event)">Delete</button>` : ""}
              <div class="card batch-card batch-swipe-card ${isSel ? "batch-selected" : ""}" data-batch-id="${escapeHtml(b.id)}" onclick="${batchSelectMode ? `toggleBatchSelected('${escapeHtml(b.id)}', event)` : `openBatch('${b.id}', 'assignments', event)`}">
                <div class="batch-strip" style="background:${b.color || "#2C4A6E"};"></div>
                <div class="batch-body">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                    <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                      ${isTeacher && batchSelectMode ? `<input type="checkbox" class="batch-select-check" ${isSel ? "checked" : ""} onclick="toggleBatchSelected('${escapeHtml(b.id)}', event)" />` : ""}
                      <h4>${escapeHtml(b.name)}</h4>
                    </div>
                    <button type="button" class="id-badge mono-id" title="Click to copy Batch ID" onclick="copyBatchCode('${escapeHtml(code)}', event)" style="cursor:pointer;color:var(--primary);font-weight:700;">
                      ${escapeHtml(code)}
                    </button>
                  </div>
                  <p style="font-size:13px;color:var(--muted);">${escapeHtml(b.schedule)}</p>
                  <div class="batch-meta">
                    <span>${b.student_count || 0} students</span>
                    <span>${isTeacher && !batchSelectMode ? "Swipe left or Select to delete &middot; " : ""}Open &rarr;</span>
                  </div>
                </div>
              </div>
            </div>
          `;
    }).join("")}
      </div>
    `;
    if (isTeacher && !batchSelectMode) bindBatchSwipeGestures();
  }

  let batchSelectMode = false;
  const selectedBatchIds = new Set();

  window.toggleBatchSelectMode = function (on) {
    batchSelectMode = Boolean(on);
    if (!batchSelectMode) selectedBatchIds.clear();
    renderHomeScreen();
  };

  window.toggleBatchSelected = function (batchId, ev) {
    if (ev) ev.stopPropagation();
    const id = String(batchId);
    if (selectedBatchIds.has(id)) selectedBatchIds.delete(id);
    else selectedBatchIds.add(id);
    renderHomeScreen();
  };

  window.deleteSelectedBatches = async function () {
    const ids = Array.from(selectedBatchIds);
    if (!ids.length) return;
    if (!confirm("Delete " + ids.length + " selected batch(es)?")) return;
    for (const id of ids) {
      try {
        await window.deleteBatch(id, null, true);
      } catch (e) {}
    }
    selectedBatchIds.clear();
    batchSelectMode = false;
    renderHomeScreen();
  };

  function bindBatchSwipeGestures() {
    document.querySelectorAll(".batch-swipe-wrap").forEach((wrap) => {
      const card = wrap.querySelector(".batch-swipe-card");
      if (!card || batchSelectMode) return;
      let startX = 0;
      let currentDx = 0;
      let tracking = false;
      card.addEventListener("touchstart", (e) => {
        if (!e.touches || !e.touches[0]) return;
        startX = e.touches[0].clientX;
        currentDx = 0;
        tracking = true;
      }, { passive: true });
      card.addEventListener("touchmove", (e) => {
        if (!tracking || !e.touches || !e.touches[0]) return;
        currentDx = e.touches[0].clientX - startX;
        if (currentDx < -24) {
          wrap.classList.add("swiped");
        } else if (currentDx > 24) {
          wrap.classList.remove("swiped");
        }
      }, { passive: true });
      card.addEventListener("touchend", () => {
        tracking = false;
      });
    });
  }

  window.openBatch = function (batchId, tab, ev) {
    if (!checkRateLimit("opening batch")) return;
    state.selectedBatchId = batchId || state.selectedBatchId || "b1";
    if (tab) state.batchTab = tab;
    saveState();
    runTransition(() => {
      updateHeader();
      setActiveDock(state.batchTab === "attendance" ? "nav-btn-attendance" : "nav-btn-home");
      showOnlyScreen("screen-batch");
      renderBatchContent();
      if (state.batchTab === "students") loadBatchMembers(state.selectedBatchId);
      if (state.batchTab === "attendance") {
        apiFetch("/api/attendance").then((r) => {
          if (r && Array.isArray(r.logs)) {
            state.attendanceLogs = r.logs;
            saveState();
            if (state.batchTab === "attendance" && !document.getElementById("screen-batch")?.classList.contains("hidden")) {
              renderBatchContent();
            }
          }
        }).catch(() => { });
      }
    }, ev, false, false);
  };

  function renderBatchContent() {
    const el = document.getElementById("screen-batch");
    if (!el || !state.user) return;
    const isTeacher = state.user.role === "teacher";
    const batch = state.batches.find((b) => b.id === state.selectedBatchId) || state.batches[0];
    if (!batch) {
      el.innerHTML = `<div class="card" style="padding:24px;text-align:center;color:var(--muted);">No batches created yet. <button type="button" class="btn-outline btn-sm" onclick="goHome(event)" style="margin-left:8px;">Back</button></div>`;
      return;
    }
    const code = getBatchCode(batch);
    const batchAssigns = state.assignments.filter((a) => !a.batch_id || a.batch_id === batch.id);

    el.innerHTML = `
      <div class="card batch-header">
        <div>
          <button type="button" class="btn-outline btn-sm" onclick="goHome(event)" style="margin-bottom:8px;">&larr; All Batches</button>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <h2>${escapeHtml(batch.name)}</h2>
            <button type="button" class="id-badge mono-id" onclick="copyBatchCode('${escapeHtml(code)}', event)" title="Copy Batch ID" style="cursor:pointer;color:var(--primary);font-weight:700;">
              ID: ${escapeHtml(code)} (Copy)
            </button>
          </div>
          <p style="font-size:13px;color:var(--muted);margin-top:4px;">${escapeHtml(batch.schedule)}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" id="batch-join-live-btn" data-batch-id="${escapeHtml(batch.id)}" class="${getJoinBtnClass(batch.id, isTeacher, "btn-sm")}" onclick="openLiveWindow('${batch.id}', event)">${isTeacher ? "Start Live Class" : "Join Live Class"}</button>
          ${isTeacher ? `<button type="button" class="btn-outline btn-sm" onclick="openAssignmentModal()">+ Add Assignment</button>` : ""}
          ${isTeacher ? `<button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="deleteBatch('${escapeHtml(batch.id)}', event)">Delete Batch</button>` : ""}
        </div>
      </div>

      <div class="pill-switch" style="margin-bottom:16px;">
        <button type="button" class="pill-btn ${state.batchTab === "students" ? "active" : ""}" onclick="openBatch('${batch.id}', 'students', event)">Students</button>
        <button type="button" class="pill-btn ${state.batchTab === "assignments" ? "active" : ""}" onclick="openBatch('${batch.id}', 'assignments', event)">Assignments</button>
        ${isTeacher ? `<button type="button" class="pill-btn ${state.batchTab === "attendance" ? "active" : ""}" onclick="openBatch('${batch.id}', 'attendance', event)">Attendance &amp; Focus</button>` : ""}
      </div>

      ${state.batchTab === "attendance" && isTeacher
        ? renderAttendanceSection(batch)
        : state.batchTab === "students"
          ? renderBatchStudentsSection(batch)
          : renderAssignmentsSection(batchAssigns, isTeacher)}
    `;
  }

  async function loadBatchMembers(batchId) {
    if (!batchId) return;
    try {
      const res = await apiFetch(`/api/batches/${encodeURIComponent(batchId)}/members`);
      const batch = state.batches.find((b) => b.id === batchId);
      if (batch && Array.isArray(res.members)) {
        batch.members = res.members;
        saveState();
        if (state.batchTab === "students" && !document.getElementById("screen-batch")?.classList.contains("hidden")) {
          renderBatchContent();
        }
      }
    } catch (e) { }
  }

  function renderBatchStudentsSection(batch) {
    const members = Array.isArray(batch.members) ? batch.members.slice() : [];
    const fromLogs = (state.attendanceLogs || [])
      .filter((l) => l.batch_name === batch.id || l.batch_name === batch.name)
      .map((l) => ({ name: l.student_name, role: "student" }));
    fromLogs.forEach((m) => {
      if (m.name && !members.some((x) => x.name === m.name)) members.push(m);
    });
    if (state.user && (state.user.batch_id === batch.id || state.user.role === "teacher") && state.user.name) {
      if (!members.some((x) => x.name === state.user.name)) {
        members.unshift({ name: state.user.name, role: state.user.role || "student" });
      }
    }
    return `
      <div class="card">
        <div class="setting-row">
          <strong>Joined Members (${members.length})</strong>
          <button type="button" class="btn-outline btn-sm" onclick="openBatch('${escapeHtml(batch.id)}', 'students')">Refresh</button>
        </div>
        ${members.length === 0 ? `<div class="att-row" style="color:var(--muted);">No students joined this batch yet.</div>` : members.map((m) => {
      const ini = getInitials(m.name);
      return `
            <div class="att-row" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
              <div style="display:flex;align-items:center;gap:10px;">
                <span class="dock-nav-avatar" style="width:30px;height:30px;font-size:11px;">${escapeHtml(ini)}</span>
                <strong>${escapeHtml(m.name)}</strong>
              </div>
              <span class="status-pill status-present">${escapeHtml((m.role || "student").toUpperCase())}</span>
            </div>
          `;
    }).join("")}
      </div>
    `;
  }

  function renderAssignmentsSection(list, isTeacher) {
    if (!list.length) return `<div class="card" style="padding:24px;text-align:center;color:var(--muted);">No assignments yet.</div>`;
    return `
      <div style="display:grid;gap:12px;">
        ${list.map((a) => `
          <div class="card" style="padding:16px;display:grid;gap:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="assign-type-badge">${escapeHtml(a.type)}</span>
              <span style="font-size:12px;color:var(--muted);">Due: ${escapeHtml(a.due_date || "Tomorrow")}</span>
            </div>
            <h4>${escapeHtml(a.title)}</h4>
            ${a.details ? `<p style="font-size:13px;color:var(--muted);">${escapeHtml(a.details)}</p>` : ""}
            ${a.type === "mcq" && Array.isArray(a.options) ? `
              <div class="mcq-options-grid">
                <div style="font-size:13px;font-weight:600;">${escapeHtml(a.question || "")}</div>
                ${a.options.map((opt, idx) => `<label class="mcq-option"><input type="radio" name="mcq_${a.id}" value="${idx}" /> <span>${escapeHtml(opt)}</span></label>`).join("")}
              </div>
            ` : ""}
            ${!isTeacher && a.type === "descriptive" ? (
        a.sub_mode === "photo" ? `
                <div>
                  <input type="file" accept="image/*" onchange="handlePhotoUpload(event, '${escapeHtml(a.title)}')" />
                  <p style="font-size:11.5px;color:var(--muted);margin-top:4px;">Direct session preview (not stored in database).</p>
                </div>
              ` : `<textarea rows="3" placeholder="Type your answer here..." style="padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);"></textarea>`
      ) : ""}
            ${!isTeacher ? `<div><button type="button" class="btn-primary btn-sm" onclick="submitAssignment()">Submit Answer</button></div>` : ""}
          </div>
        `).join("")}
      </div>
    `;
  }

  let attendanceFilterBatch = "";

  window.changeAttendanceBatch = function (val) {
    attendanceFilterBatch = val;
    if (val && val !== "all") {
      state.selectedBatchId = val;
      saveState();
      renderBatchContent();
    } else {
      renderBatchContent();
    }
  };

  function renderAttendanceSection(batch) {
    const activeFilter = attendanceFilterBatch === "all" ? "all" : (batch ? batch.id : state.selectedBatchId);
    const targetBatch = activeFilter === "all" ? null : state.batches.find((b) => b.id === activeFilter);
    const logs = (state.attendanceLogs || []).filter((l) => {
      if (!targetBatch) return true;
      return l.batch_name === targetBatch.name || l.batch_name === targetBatch.id;
    });
    const total = logs.length;
    const distracted = logs.filter((l) => l.status === "distracted").length;
    const present = total;
    const batchOptions = state.batches.map((b) =>
      `<option value="${escapeHtml(b.id)}" ${activeFilter === b.id ? "selected" : ""}>${escapeHtml(b.name)} (${escapeHtml(getBatchCode(b))})</option>`
    ).join("");
    return `
      <div class="card" style="padding:12px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <strong style="font-size:13px;">Batch:</strong>
          <select onchange="changeAttendanceBatch(this.value)" style="width:auto;min-width:180px;">
            ${batchOptions}
            <option value="all" ${activeFilter === "all" ? "selected" : ""}>All Batches</option>
          </select>
        </div>
        <button type="button" class="btn-outline btn-sm" onclick="openBatch('${escapeHtml(batch ? batch.id : "")}', 'attendance')">Refresh</button>
      </div>
      <div class="stats-row">
        <div class="card stat-box"><div class="stat-label">Logged Students</div><div class="stat-val">${total}</div></div>
        <div class="card stat-box"><div class="stat-label">Attended</div><div class="stat-val">${present}</div></div>
        <div class="card stat-box"><div class="stat-label">Distracted</div><div class="stat-val">${distracted}</div></div>
      </div>
      <div class="card">
        ${total === 0 ? `<div class="att-row" style="color:var(--muted);">No attendance logs recorded for this batch yet.</div>` : logs.map((l) => `
          <div class="att-row">
            <div class="att-grid">
              <strong>${escapeHtml(l.student_name)}</strong>
              <div class="timeline-track"><div class="timeline-seg" style="left:0%;width:${l.status === "distracted" ? "45%" : "100%"};"></div></div>
              <span class="status-pill status-present">Present</span>
              <span style="font-size:12px;color:var(--muted);">${escapeHtml(l.batch_name)}${l.logged_at ? " · " + escapeHtml(formatReviewTime(l.logged_at)) : ""}</span>
            </div>
            ${l.status === "distracted" ? `<div class="status-distracted">Distracted</div>` : `<div class="att-log-detail">${escapeHtml(l.note || "Attended full class")}</div>`}
          </div>
        `).join("")}
      </div>
    `;
  }

  window.handlePhotoUpload = function (ev, title) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    sessionPhotoUrls.push(url);
    const img = document.getElementById("photo-preview-img");
    const t = document.getElementById("photo-preview-title");
    if (img) img.src = url;
    if (t) t.textContent = title || "Notebook Submission";
    openModal("modal-photo-preview");
    showToast("Photo loaded in session memory (not saved to DB).");
  };

  window.submitAssignment = function () {
    if (!checkRateLimit("submitting assignment")) return;
    showToast("Assignment submitted.");
  };

  window.openAssignmentModal = function () {
    openModal("modal-assignment");
    window.renderAssignmentFormFields();
  };

  window.renderAssignmentFormFields = function () {
    const type = document.getElementById("assign-type")?.value || "book";
    const container = document.getElementById("assign-dynamic-fields");
    if (!container) return;
    if (type === "mcq") {
      container.innerHTML = `
        <div class="form-group"><label>Question</label><input id="assign-mcq-q" type="text" placeholder="Enter question" /></div>
        <div class="form-group"><label>Options (comma separated)</label><input id="assign-mcq-opts" type="text" placeholder="Option A, Option B, Option C, Option D" /></div>
      `;
    } else if (type === "descriptive") {
      container.innerHTML = `
        <div class="form-group">
          <label>Submission Mode</label>
          <select id="assign-desc-mode" style="padding:9px 12px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);">
            <option value="type">Type Answer in App</option>
            <option value="photo">Upload Notebook Photo (Session Only)</option>
          </select>
        </div>
        <div class="form-group"><label>Question / Prompt</label><input id="assign-details" type="text" placeholder="Describe what students need to solve" /></div>
      `;
    } else {
      container.innerHTML = `<div class="form-group"><label>Instructions / Questions</label><input id="assign-details" type="text" placeholder="e.g. Solve Ex 5.3 Q1 to Q10" /></div>`;
    }
  };

  window.createAssignment = async function () {
    if (!checkRateLimit("creating assignment")) return;
    const type = document.getElementById("assign-type")?.value || "book";
    const title = (document.getElementById("new-assign-title")?.value || "").trim();
    const due = document.getElementById("new-assign-due")?.value || "Tomorrow";
    if (!title) { showToast("Please enter assignment title."); return; }

    const payload = { batch_id: state.selectedBatchId, type, title, due_date: due };
    if (type === "mcq") {
      payload.question = document.getElementById("assign-mcq-q")?.value || "";
      payload.options = (document.getElementById("assign-mcq-opts")?.value || "").split(",").map((s) => s.trim()).filter(Boolean);
    } else if (type === "descriptive") {
      payload.sub_mode = document.getElementById("assign-desc-mode")?.value || "type";
      payload.details = document.getElementById("assign-details")?.value || "";
    } else {
      payload.details = document.getElementById("assign-details")?.value || "";
    }

    try {
      await apiFetch("/api/assignments", { method: "POST", body: JSON.stringify(payload) });
      await syncFromBackend();
      closeModal("modal-assignment");
      renderBatchContent();
      showToast("Assignment published.");
    } catch (err) {
      showToast(err.message);
    }
  };

  window.createBatch = async function () {
    const name = (document.getElementById("new-batch-name")?.value || "").trim();
    const sched = (document.getElementById("new-batch-sched")?.value || "").trim();
    if (!name) return;
    const code = "VD-" + Math.floor(1000 + Math.random() * 9000);
    const newBatch = {
      id: "b_" + Date.now().toString(36),
      join_code: code,
      name,
      schedule: sched,
      student_count: 0,
      color: "#2C4A6E",
      teacher_id: state.user?.id || null
    };
    try {
      await apiFetch("/api/batches", { method: "POST", body: JSON.stringify(newBatch) });
    } catch (e) {
      showToast("Server could not save batch: " + (e.message || "Update server.js"));
      return;
    }
    state.batches.push(newBatch);
    if (!state.selectedBatchId) state.selectedBatchId = newBatch.id;
    saveState();
    closeModal("modal-batch");
    renderHomeContent();
    showToast(`Batch created (ID: ${code}).`);
  };

  window.openSettings = function (ev) {
    if (!checkRateLimit("opening settings")) return;
    profilePassBoxOpen = false;
    profileVerifiedPass = "";
    runTransition(() => {
      updateHeader();
      setActiveDock("nav-btn-settings");
      showOnlyScreen("screen-settings");
      renderSettingsContent();
    }, ev, false, false);
  };

  const MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024;
  const ALLOWED_PROFILE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

  function hasValidImageSignature(buffer) {
    const bytes = new Uint8Array(buffer || []);
    if (bytes.length < 12) return false;
    const isJpeg = bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF;
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47;
    const isWebp =
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
    return isJpeg || isPng || isWebp;
  }

  window.handleProfilePhotoUpload = function (ev) {
    const inputEl = ev && ev.target;
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    const resetInput = () => { if (inputEl) inputEl.value = ""; };
    if (!ALLOWED_PROFILE_MIME.has(String(file.type || "").toLowerCase())) {
      resetInput();
      showToast("Only JPEG, PNG, or WebP images are allowed.");
      return;
    }
    if (file.size <= 0 || file.size > MAX_PROFILE_PHOTO_BYTES) {
      resetInput();
      showToast("Profile photo must be 5 MB or smaller.");
      return;
    }
    const sigReader = new FileReader();
    sigReader.onerror = () => {
      resetInput();
      showToast("Could not read image file.");
    };
    sigReader.onload = () => {
      if (!hasValidImageSignature(sigReader.result)) {
        resetInput();
        showToast("Invalid image file. Upload a real JPEG, PNG, or WebP photo.");
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => {
        resetInput();
        showToast("Could not load image file.");
      };
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => {
          resetInput();
          showToast("Corrupted or unsupported image file.");
        };
        img.onload = () => {
          const size = 240;
          const c = document.createElement("canvas");
          c.width = size;
          c.height = size;
          const ctx = c.getContext("2d");
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          const compressed = c.toDataURL("image/jpeg", 0.78);
          setProfilePhoto(compressed);
          updateHeader();
          renderSettingsContent();
          if (socket && state.live.open) {
            socket.emit("wb-sync", { type: "profile-photo", socketId: socket.id, photo: compressed });
            if (state.user?.role === "teacher") teacherPhoto = compressed;
            renderStageCameraOffOverlay();
            renderLiveRoster();
          }
          resetInput();
          showToast("Profile photo updated.");
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    };
    sigReader.readAsArrayBuffer(file.slice(0, 16));
  };

  window.removeProfilePhoto = function () {
    setProfilePhoto("");
    updateHeader();
    renderSettingsContent();
    if (socket && state.live.open) {
      socket.emit("wb-sync", { type: "profile-photo", socketId: socket.id, photo: "" });
      if (state.user?.role === "teacher") teacherPhoto = "";
      renderStageCameraOffOverlay();
      renderLiveRoster();
    }
    showToast("Profile photo removed.");
  };

  window.toggleProfilePasswordBox = function () {
    profilePassBoxOpen = !profilePassBoxOpen;
    if (!profilePassBoxOpen) profileVerifiedPass = "";
    renderSettingsContent();
  };

  window.verifyProfilePassword = async function () {
    if (!checkRateLimit("verifying password")) return;
    const entered = document.getElementById("profile-verify-pass-input")?.value || "";
    const identifier = state.user?.email || state.user?.phone || "";
    if (!entered) { showToast("Enter your current password."); return; }
    try {
      await apiFetch("/api/auth/verify-password", {
        method: "POST",
        body: JSON.stringify({ identifier, password: entered, role: state.user?.role })
      });
      profileVerifiedPass = entered;
      renderSettingsContent();
      showToast("Password verified.");
    } catch (err) {
      profileVerifiedPass = "";
      showToast(err.message);
    }
  };

  window.changeProfilePassword = async function () {
    if (!checkRateLimit("updating password")) return;
    const newPass = document.getElementById("profile-new-pass-input")?.value || "";
    const identifier = state.user?.email || state.user?.phone || "";
    if (newPass.length < 6) { showToast("New password must be at least 6 characters."); return; }
    try {
      await apiFetch("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ identifier, currentPassword: profileVerifiedPass, newPassword: newPass })
      });
      profileVerifiedPass = newPass;
      profilePassBoxOpen = false;
      renderSettingsContent();
      showToast("Password updated successfully.");
    } catch (err) {
      showToast(err.message);
    }
  };

  function renderSettingsContent() {
    const el = document.getElementById("screen-settings");
    if (!el || !state.user) return;
    const initials = getInitials(state.user.name);
    const photo = getProfilePhoto();
    const tab = state.settingsTab || "profile";
    const canDeleteAny = state.user.role === "admin" || state.user.role === "teacher";

    let panelHtml = "";

    if (tab === "subscription" && (state.user?.role === "teacher" || state.user?.role === "admin")) {
      panelHtml = renderSubscriptionPanelHtml(false);
    } else if (tab === "appearance") {
      panelHtml = `
        <div class="card">
          <div class="setting-row">
            <div><strong>Dark Mode</strong><div style="font-size:12px;color:var(--muted);">Switch between Warm Stone &amp; Dark Slate</div></div>
            <div class="toggle-track ${state.dark ? "on" : ""}" onclick="toggleDarkMode(event)"><div class="toggle-thumb"></div></div>
          </div>
          <div class="setting-row">
            <div><strong>Page Transitions</strong><div style="font-size:12px;color:var(--muted);">Turn droplet &amp; nano-wave screen animations on or off</div></div>
            <div class="toggle-track ${state.nanoEnabled !== false ? "on" : ""}" onclick="toggleTransitions()"><div class="toggle-thumb"></div></div>
          </div>
          <div class="setting-row">
            <div><strong>Theme Accent Color</strong><div style="font-size:12px;color:var(--muted);">Customize primary buttons and highlights</div></div>
            <input type="color" value="${state.accentColor}" onchange="changeAccentColor(this.value)" style="width:48px;padding:2px;" />
          </div>
        </div>
      `;
    } else if (tab === "privacy") {
      panelHtml = `
        <div class="card">
          <div class="setting-row">
            <div><strong>DPDP Act 2023 &amp; Rules 2025</strong><div style="font-size:12px;color:var(--muted);">Consent recorded: ${escapeHtml(state.user.consent_accepted_at || "Active")}</div></div>
            <button type="button" class="btn-outline btn-sm" onclick="replayPolicyFromSettings()">Replay Audio Policy</button>
          </div>
          <div class="setting-row">
            <div><strong>Data Retention &amp; Breach Policy</strong><div style="font-size:12px;color:var(--muted);">1-year log retention (Rule 6(1)(e)) · 72-hour breach reporting (Rule 7) · Zero-DB notebook photos</div></div>
          </div>
          <div class="setting-row">
            <div><strong>Grievance Officer</strong><div style="font-size:12px;color:var(--muted);"><a href="mailto:grievance@vargdesk.co.in" style="color:var(--accent);text-decoration:none;">grievance@vargdesk.co.in</a> · Resolution within 90 days (Rule 14(3))</div></div>
          </div>
          <div class="setting-row">
            <div><strong>Helpdesk &amp; Support</strong><div style="font-size:12px;color:var(--muted);"><a href="mailto:helpdesk@vargdesk.co.in" style="color:var(--accent);text-decoration:none;">helpdesk@vargdesk.co.in</a> · Technical &amp; account assistance</div></div>
            <a href="mailto:helpdesk@vargdesk.co.in" class="btn-outline btn-sm" style="text-decoration:none;">Email Helpdesk</a>
          </div>
          <div class="setting-row">
            <div><strong>Cookie &amp; Storage Preferences</strong><div id="cookie-consent-status-text" style="font-size:12px;color:var(--muted);">${(() => { const c = getCookieConsent(); return !c ? "Not set yet" : (c.functional ? "All Accepted (Essential + Functional)" : "Essential Only"); })()}</div></div>
            <button type="button" class="btn-outline btn-sm" onclick="openCookiePreferences()">Manage</button>
          </div>
          <div class="setting-row">
            <div><strong>Export My Data (JSON)</strong><div style="font-size:12px;color:var(--muted);">Download your DPDP profile &amp; consent record</div></div>
            <button type="button" class="btn-outline btn-sm" onclick="exportUserData()">Export JSON</button>
          </div>
          <div class="setting-row">
            <div><strong>Withdraw Consent &amp; Delete Data</strong><div style="font-size:12px;color:var(--muted);">Clear session data and withdraw DPDP consent</div></div>
            <button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="withdrawUserConsent()">Withdraw</button>
          </div>
        </div>
      `;
    } else if (tab === "feedback") {
      panelHtml = `
        <div class="card" style="padding:18px;display:grid;gap:12px;">
          <h4>Send Review, Feedback or Report a Bug</h4>
          <div style="font-size:13px;color:var(--muted);">Need direct help? Email <a href="mailto:helpdesk@vargdesk.co.in" style="color:var(--accent);font-weight:600;text-decoration:none;">helpdesk@vargdesk.co.in</a> or <a href="mailto:grievance@vargdesk.co.in" style="color:var(--accent);font-weight:600;text-decoration:none;">grievance@vargdesk.co.in</a>.</div>
          <div class="form-group">
            <label>Category</label>
            <select id="fb-type" style="padding:9px 12px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);">
              <option value="review">App Review</option>
              <option value="feature">Feature Request</option>
              <option value="bug">Bug Report</option>
            </select>
          </div>
          <div class="form-group">
            <label>Message</label>
            <div style="position:relative;">
              <textarea id="fb-msg" rows="3" maxlength="500" oninput="updateFeedbackCounter(this)" placeholder="Share your review, suggestion or issue..." style="width:100%;padding:9px 12px 24px 12px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);"></textarea>
              <span id="fb-char-count" style="position:absolute;right:10px;bottom:8px;font-size:11px;color:var(--muted);pointer-events:none;">0/500</span>
            </div>
          </div>
          <div style="display:flex;gap:10px;align-items:center;">
            <button type="button" class="btn-primary btn-sm" onclick="submitFeedback()">Submit Feedback</button>
            <button type="button" class="btn-outline btn-sm" onclick="refreshAdminFeedback()">Refresh</button>
          </div>
        </div>
        <div class="card">
          ${state.feedbackList.length === 0 ? `<div class="suggestion-card" style="color:var(--muted);">No feedback submitted yet.</div>` : state.feedbackList.map((f) => {
        const allowDelete = canDeleteAny || f.sender_name === state.user.name;
        return `
              <div class="suggestion-card">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap;">
                  <div>
                    <strong>${escapeHtml(f.sender_name || "User")}</strong>
                    <span style="font-size:11px;color:var(--muted);margin-left:8px;">${escapeHtml(formatReviewTime(f.created_at))}</span>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span class="suggestion-type ${f.type === "bug" ? "type-bug" : "type-feature"}">${escapeHtml(f.type || "review")}</span>
                    ${allowDelete ? `<button type="button" class="btn-outline btn-sm" style="padding:3px 9px;font-size:11px;color:var(--brick);" onclick="deleteFeedback('${escapeHtml(f.id)}')">Delete</button>` : ""}
                  </div>
                </div>
                <p style="font-size:13px;color:var(--muted);">${escapeHtml(f.message)}</p>
              </div>
            `;
      }).join("")}
        </div>
      `;
    } else if (tab === "about") {
      panelHtml = `
        <div class="card" style="padding:20px;display:grid;gap:10px;">
          <div style="display:flex;align-items:center;gap:12px;">
            <img src="logo.png" alt="VargDesk" style="width:42px;height:42px;object-fit:contain;" />
            <div>
              <h3>VargDesk</h3>
              <p style="font-size:12.5px;color:var(--muted);">Version ${APP_BUILD_NUMBER ? "1.0." + APP_BUILD_NUMBER : "2.0"} (Build #${APP_BUILD_NUMBER}) · Desktop Web &amp; Android APK</p>
            </div>
          </div>

          ${state.user.role !== "admin" ? `<div class="setting-row">
            <div><strong>App Roadmap Tour</strong><div style="font-size:12px;color:var(--muted);">Show the feature roadmap after every login and after app updates</div></div>
            <div class="toggle-track ${state.tourEnabled !== false ? "on" : ""}" onclick="toggleAppTour()"><div class="toggle-thumb"></div></div>
          </div>` : ""}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
            ${state.user.role !== "admin" ? `<button type="button" class="btn-outline btn-sm" onclick="replayAppTour()">Replay Roadmap</button>` : ""}
            <button type="button" class="btn-outline btn-sm" onclick="openVideoGuide()">Watch App Overview &amp; Install Guide</button>
            <button type="button" class="btn-outline btn-sm" onclick="checkForAppUpdate(true)">Check for Updates</button>
          </div>
        </div>
        <button type="button" class="settings-signout-btn" onclick="signOutUser()">Sign Out</button>
      `;
    } else {
      const activeBatch = state.batches.find((b) => b.id === (state.user.batch_id || state.selectedBatchId)) || state.batches[0];
      const batchLabel = state.user.role === "admin" ? "All Batches (Admin)" : activeBatch ? `${activeBatch.name} (${getBatchCode(activeBatch)})` : "No batch joined yet";
      const contactLabel = state.user.email || state.user.phone || "Not linked";
      const roleLabel = state.user.role ? state.user.role.charAt(0).toUpperCase() + state.user.role.slice(1) : "User";

      panelHtml = `
        <div class="card profile-header">
          <div class="profile-avatar">${photo ? `<img src="${photo}" alt="Profile" />` : escapeHtml(initials)}</div>
          <div style="flex:1;min-width:160px;">
            <h3>${escapeHtml(state.user.name)}</h3>
            <p style="font-size:13px;color:var(--muted);">${escapeHtml(contactLabel)} · ${escapeHtml(roleLabel)}</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <label class="btn-outline btn-sm" style="cursor:pointer;display:inline-flex;align-items:center;">
              ${photo ? "Change Photo" : "Add Profile Pic"}
              <input type="file" accept="image/jpeg,image/png,image/webp" style="display:none;" onchange="handleProfilePhotoUpload(event)" />
            </label>
            ${photo ? `<button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="removeProfilePhoto()">Remove</button>` : ""}
          </div>
        </div>
        <div class="card">
          <div class="setting-row">
            <div><strong>Coaching Institute</strong><div style="font-size:12px;color:var(--muted);">${escapeHtml(state.coachingName)}</div></div>
            ${state.user.role === "teacher" ? `<input type="text" value="${escapeHtml(state.coachingName)}" onchange="updateCoachingName(this.value)" style="width:200px;" />` : `<span class="id-badge">Active</span>`}
          </div>
          <div class="setting-row">
            <div><strong>${state.user.email ? "Email Address" : "Mobile Number"}</strong><div style="font-size:12px;color:var(--muted);">${escapeHtml(contactLabel)}</div></div>
            <span class="id-badge">${escapeHtml(roleLabel)}</span>
          </div>
          <div class="setting-row">
            <div><strong>Primary Batch</strong><div style="font-size:12px;color:var(--muted);">${escapeHtml(batchLabel)}</div></div>
            ${state.user.role !== "admin" && activeBatch ? `<span class="id-badge mono-id">${escapeHtml(getBatchCode(activeBatch))}</span>` : ""}
          </div>
          <div class="setting-row" style="flex-direction:column;align-items:stretch;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
              <div>
                <strong>Password</strong>
                <div style="font-size:13px;color:var(--muted);letter-spacing:0.14em;margin-top:2px;">${profileVerifiedPass ? escapeHtml(profileVerifiedPass) : "••••••••••"}</div>
              </div>
              <button type="button" class="btn-outline btn-sm" onclick="toggleProfilePasswordBox()">${profilePassBoxOpen ? "Hide" : "View / Change"}</button>
            </div>
            ${profilePassBoxOpen ? `
              <div style="padding-top:10px;border-top:1px solid var(--border);display:grid;gap:10px;">
                ${!profileVerifiedPass ? `
                  <div style="display:flex;gap:8px;align-items:center;">
                    <input id="profile-verify-pass-input" type="password" placeholder="Enter your password to view" />
                    <button type="button" class="btn-primary btn-sm" onclick="verifyProfilePassword()" style="white-space:nowrap;">Verify</button>
                  </div>
                ` : `
                  ${state.user.role !== "admin" ? `
                    <div style="display:flex;gap:8px;align-items:center;">
                      <input id="profile-new-pass-input" type="password" placeholder="New password (min 6 chars)" />
                      <button type="button" class="btn-primary btn-sm" onclick="changeProfilePassword()" style="white-space:nowrap;">Update</button>
                    </div>
                  ` : `<div style="font-size:12px;color:var(--muted);">Admin password is managed in server configuration.</div>`}
                `}
              </div>
            ` : ""}
          </div>
          <div class="setting-row">
            <div><strong>Account &amp; DPDP Status</strong><div style="font-size:12px;color:var(--muted);">Verified · Consent active</div></div>
            <span class="status-pill status-present">Verified</span>
          </div>
          ${state.user.is_minor ? `
            <div class="setting-row">
              <div><strong>Parent / Guardian Consent</strong><div style="font-size:12px;color:var(--muted);">${escapeHtml(state.user.guardian_name || "Verified")} (${escapeHtml(state.user.guardian_contact || "")})</div></div>
            </div>
          ` : ""}
        </div>
      `;
    }

    el.innerHTML = `
      <div class="settings-layout">
        <div class="settings-nav">
          <div class="settings-group">
            <div class="settings-group-label">Account</div>
            <div class="settings-group-list">
              <button type="button" class="settings-nav-btn ${tab === "profile" ? "active" : ""}" onclick="switchSettingsTab('profile', event)">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                <span>Profile</span>
              </button>
              ${(state.user?.role === "teacher" || state.user?.role === "admin") ? `<button type="button" class="settings-nav-btn ${tab === "subscription" ? "active" : ""}" onclick="switchSettingsTab('subscription', event)">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
                <span>Billing &amp; Plans</span>
              </button>` : ""}
              <button type="button" class="settings-nav-btn ${tab === "privacy" ? "active" : ""}" onclick="switchSettingsTab('privacy', event)">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                <span>Privacy &amp; Legal</span>
              </button>
            </div>
          </div>

          <div class="settings-group">
            <div class="settings-group-label">Preferences</div>
            <div class="settings-group-list">
              <button type="button" class="settings-nav-btn ${tab === "appearance" ? "active" : ""}" onclick="switchSettingsTab('appearance', event)">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                <span>Appearance</span>
              </button>
            </div>
          </div>

          <div class="settings-group">
            <div class="settings-group-label">Support</div>
            <div class="settings-group-list">
              <button type="button" class="settings-nav-btn ${tab === "feedback" ? "active" : ""}" onclick="switchSettingsTab('feedback', event)">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                <span>Feedback</span>
              </button>
              <button type="button" class="settings-nav-btn ${tab === "about" ? "active" : ""}" onclick="switchSettingsTab('about', event)">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                <span>About</span>
              </button>
            </div>
          </div>
        </div>

        <div class="settings-panel">
          ${panelHtml}
        </div>
      </div>
    `;
  }

  window.switchSettingsTab = function (tab, ev) { state.settingsTab = tab; profilePassBoxOpen = false; profileVerifiedPass = ""; runTransition(renderSettingsContent, ev, false, false); };
  window.updateCoachingName = function (v) { state.coachingName = v || "VargDesk"; saveState(); updateHeader(); showToast("Coaching name updated."); };
  window.toggleDarkMode = function (ev) {
    const nextDark = !state.dark;
    const applyNext = () => {
      state.dark = nextDark;
      saveState();
      applyTheme();
      renderSettingsContent();
    };
    const reduced = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (reduced || typeof document.startViewTransition !== "function") {
      applyNext();
      return;
    }
    const x = ev && typeof ev.clientX === "number" ? ev.clientX : window.innerWidth * 0.5;
    const y = ev && typeof ev.clientY === "number" ? ev.clientY : window.innerHeight * 0.5;
    const maxR = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const root = document.documentElement;
    root.style.setProperty("--vd-vt-x", x + "px");
    root.style.setProperty("--vd-vt-y", y + "px");
    root.style.setProperty("--vd-vt-r", maxR + "px");
    root.classList.add("vd-theme-vt");
    const vt = document.startViewTransition(() => applyNext());
    vt.ready.then(() => {
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${maxR}px at ${x}px ${y}px)`
          ]
        },
        {
          duration: 520,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)"
        }
      );
    }).catch(() => {});
    vt.finished.finally(() => {
      root.classList.remove("vd-theme-vt");
    });
  };
  window.toggleTransitions = function () { state.nanoEnabled = state.nanoEnabled === false; saveState(); applyTheme(); renderSettingsContent(); showToast(state.nanoEnabled ? "Page transitions enabled." : "Page transitions turned off."); };
  window.changeAccentColor = function (val) { state.accentColor = val; saveState(); applyTheme(); };
  window.replayPolicyFromSettings = function () { openLegalModal(); };
  window.submitFeedback = async function () {
    if (!checkRateLimit("submitting feedback")) return;
    const type = document.getElementById("fb-type")?.value || "review";
    const msg = (document.getElementById("fb-msg")?.value || "").trim();
    if (!msg) { showToast("Please enter a message."); return; }
    if (!checkFeedbackClientLimit()) return;
    try {
      const res = await apiFetch("/api/feedback", {
        method: "POST",
        body: JSON.stringify({
          sender_name: state.user.name,
          sender_role: state.user.role,
          type,
          message: msg
        })
      });
      state.feedbackList.unshift(res.feedback || { id: "fb_" + Date.now(), sender_name: state.user.name, type, message: msg, created_at: new Date().toISOString() });
      saveState();
      renderSettingsContent();
      showToast("Feedback submitted.");
    } catch (err) {
      showToast(err.message);
    }
  };
  window.exportUserData = function () {
    const blob = new Blob([JSON.stringify(state.user, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "vargdesk-my-data.json";
    a.click();
  };
  window.withdrawUserConsent = function () {
    sessionPhotoUrls.forEach((u) => URL.revokeObjectURL(u));
    sessionPhotoUrls = [];
    localStorage.removeItem("vargdesk_ui_state_v1");
    state = JSON.parse(JSON.stringify(DEFAULT_STATE));
    window.state = state;
    renderAuthScreen();
    showToast("Consent withdrawn and local data cleared.");
  };
  window.signOutUser = function () {
    const fcmTok = (() => { try { return localStorage.getItem("vargdesk_fcm_token") || ""; } catch (e) { return ""; } })();
    if (fcmTok && (state.userToken || state.adminToken)) {
      apiFetch("/api/notifications/unregister-token", {
        method: "POST",
        body: JSON.stringify({ token: fcmTok })
      }).catch(() => { });
    }
    sessionPhotoUrls.forEach((u) => URL.revokeObjectURL(u));
    sessionPhotoUrls = [];
    profilePassBoxOpen = false;
    profileVerifiedPass = "";
    state.user = null;
    state.batches = [];
    state.selectedBatchId = "";
    state.legalAccepted = false;
    state.live.open = false;
    saveState();
    renderAuthScreen();
  };

  const TOUR_VERSION = 2;
  let tourLoginFlag = false;
  let tourActive = false;
  let tourStepIndex = 0;
  let tourSteps = [];
  let tourRetryTimer = null;

  const TOUR_ICONS = {
    wave: '<path d="M12 2l2.4 6.9H22l-6 4.4 2.3 7L12 16l-6.3 4.3 2.3-7-6-4.4h7.6z"/>',
    batch: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8"/><path d="m16 7 3 3"/>',
    assign: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M9 12h6M9 16h4"/>',
    live: '<path d="m22 8-6 4 6 4V8z"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
    att: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="m9 14 2 2 4-4"/>',
    play: '<circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'
  };

  const TOUR_TARGETS = {
    newBatch: () => document.querySelector('#screen-home button[onclick*="modal-batch"]'),
    liveBtn: () => document.querySelector('#screen-home button[onclick^="openLiveWindow"]'),
    joinCard: () => document.getElementById("join-batch-code-input")?.closest(".card"),
    firstBatch: () => document.querySelector("#screen-home .batch-grid .batch-card"),
    navSubscription: () => document.getElementById("nav-btn-subscription"),
    navAttendance: () => document.getElementById("nav-btn-attendance"),
    navSettings: () => document.getElementById("nav-btn-settings"),
    adminStats: () => document.querySelector("#screen-home .stats-row"),
    adminReset: () => document.getElementById("btn-reset-rl-admin")
  };

  function buildTourSteps(role, firstName) {
    const hi = firstName ? "Welcome to VargDesk, " + firstName + "!" : "Welcome to VargDesk!";
    if (role === "teacher") {
      return [
        { icon: "wave", title: hi, desc: "Let us walk you through the app. We will point at each button so you know exactly where everything is.", points: ["Create batches and share Batch IDs", "Run and record live classes", "Track attendance"] },
        { icon: "batch", target: "newBatch", title: "Create your batch", desc: "Tap this button to make a batch (a group of students). Each batch gets a Batch ID like VD-1201 that you share with students so they can join." },
        { icon: "assign", target: "firstBatch", title: "Open a batch for assignments", desc: "Tap any batch to open it. Inside you will find Students, Assignments and Attendance & Focus.", points: ["Publish MCQ, fill in the blank, match the column and more", "Students can answer by typing or with a notebook photo"] },
        { icon: "live", target: "liveBtn", title: "Start a live class", desc: "Tap here to begin teaching. You get a camera, whiteboard, screen share and chat, and you can see who raised a hand.", points: ["Use REC during class to record the lesson", "Set a room limit or lock the room when needed"] },
        { icon: "play", target: "navRecordings", title: "Recordings", desc: "Every class you record is saved here, so students can rewatch lessons any time." },
        { icon: "att", target: "navAttendance", title: "Attendance & Focus", desc: "Attendance is tracked automatically during live classes. Open this to see who joined and how focused they stayed." },
        { icon: "settings", target: "navSettings", title: "Your profile & settings", desc: "Add a profile photo, switch to dark mode, change your coaching name, or replay this roadmap. You can also turn this roadmap off from here (Appearance tab)." }
      ];
    }
    if (role === "admin") {
      return [
        { icon: "wave", title: hi, desc: "A quick tour of the Admin Control Center.", points: [] },
        { icon: "shield", target: "adminStats", title: "Platform overview", desc: "See total students and batches across the whole platform at a glance." },
        { icon: "shield", target: "adminReset", title: "Reset rate limit", desc: "If this device gets rate limited, tap here to reset it." },
        { icon: "settings", target: "navSettings", title: "Settings", desc: "Change appearance, check for updates, replay this roadmap, or turn it off (Appearance tab)." }
      ];
    }
    return [
      { icon: "wave", title: hi, desc: "Let us walk you through the app. We will point at each button so you know exactly where everything is.", points: ["Join your teacher's batch", "Attend live classes and finish assignments", "Rewatch recordings any time"] },
      { icon: "key", target: "joinCard", title: "Join your batch", desc: "Ask your teacher for the Batch ID (like VD-1201), type it here and tap Join Batch. Your class will appear below." },
      { icon: "assign", target: "firstBatch", title: "Assignments", desc: "Tap your batch to open it. Under Assignments you will see the work your teacher has published.", points: ["Answer MCQ, fill in the blank and match questions", "Submit descriptive answers by typing or with a notebook photo"] },
      { icon: "live", target: "liveBtn", title: "Join live classes", desc: "When your teacher goes live, tap this button to join.", points: ["Raise your hand to ask a question", "Attendance is recorded automatically, so keep the app open and in focus"] },
      { icon: "play", target: "navRecordings", title: "Recordings", desc: "Missed a class? Watch recorded lessons here whenever you like." },
      { icon: "settings", target: "navSettings", title: "Your profile & settings", desc: "Add a profile photo, switch to dark mode, or replay this roadmap. You can also turn this roadmap off from here (Appearance tab)." }
    ];
  }

  function resolveTourTarget(step) {
    if (!step || !step.target) return null;
    let el = null;
    try { el = TOUR_TARGETS[step.target] ? TOUR_TARGETS[step.target]() : null; } catch (e) { el = null; }
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return null;
    return el;
  }

  function layoutTour() {
    const overlay = document.getElementById("app-tour-overlay");
    const spot = document.getElementById("tour-spot");
    const card = document.getElementById("tour-card");
    const arrow = document.getElementById("tour-arrow");
    if (!overlay || !spot || !card || !tourActive) return;
    const el = resolveTourTarget(tourSteps[tourStepIndex]);
    if (!el) {
      overlay.classList.remove("has-spot");
      spot.style.display = "none";
      card.classList.remove("anchored");
      card.style.left = "";
      card.style.top = "";
      if (arrow) arrow.style.display = "none";
      return;
    }
    if (!el.closest("#app-header")) { try { el.scrollIntoView({ block: "center" }); } catch (e) { } }
    const r = el.getBoundingClientRect();
    const pad = 6;
    overlay.classList.add("has-spot");
    spot.style.display = "block";
    spot.style.left = (r.left - pad) + "px";
    spot.style.top = (r.top - pad) + "px";
    spot.style.width = (r.width + pad * 2) + "px";
    spot.style.height = (r.height + pad * 2) + "px";

    card.classList.add("anchored");
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    const gap = 16;
    const margin = 12;
    const spaceBelow = vh - (r.bottom + pad) - margin;
    const spaceAbove = r.top - pad - margin;
    let top;
    let placement = "none";
    if (spaceBelow >= ch + gap) { top = r.bottom + pad + gap; placement = "below"; }
    else if (spaceAbove >= ch + gap) { top = r.top - pad - gap - ch; placement = "above"; }
    else { top = Math.max(margin, vh - ch - margin); }
    const left = Math.min(Math.max(r.left + r.width / 2 - cw / 2, margin), Math.max(margin, vw - cw - margin));
    card.style.left = left + "px";
    card.style.top = top + "px";
    if (arrow) {
      if (placement === "none") {
        arrow.style.display = "none";
      } else {
        arrow.style.display = "block";
        arrow.className = "tour-arrow " + (placement === "below" ? "up" : "down");
        const ax = Math.min(Math.max(r.left + r.width / 2 - left - 8, 18), cw - 34);
        arrow.style.left = ax + "px";
      }
    }
  }

  function renderTour() {
    const card = document.getElementById("tour-card");
    if (!card) return;
    const step = tourSteps[tourStepIndex];
    const total = tourSteps.length;
    const last = tourStepIndex === total - 1;
    const pct = Math.round(((tourStepIndex + 1) / total) * 100);

    let dots = "";
    for (let i = 0; i < total; i++) {
      const cls = i < tourStepIndex ? "done" : i === tourStepIndex ? "current" : "";
      dots += `<button type="button" class="tour-dot ${cls}" onclick="tourGo(${i})" aria-label="Go to step ${i + 1}">${i < tourStepIndex ? "&#10003;" : i + 1}</button>`;
      if (i < total - 1) dots += `<span class="tour-line ${i < tourStepIndex ? "done" : ""}"></span>`;
    }

    card.innerHTML = `
      <span id="tour-arrow" class="tour-arrow" style="display:none;"></span>
      <div class="tour-body">
        <div class="tour-top">
          <span class="tour-step-count">Step ${tourStepIndex + 1} of ${total}</span>
          <button type="button" class="tour-skip" onclick="skipAppTour()">${last ? "Close" : "Skip"}</button>
        </div>
        <div class="tour-progress"><div class="tour-progress-fill" style="width:${pct}%;"></div></div>
        <div class="tour-head">
          <div class="tour-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${TOUR_ICONS[step.icon] || TOUR_ICONS.wave}</svg>
          </div>
          <h3 id="tour-title" class="tour-title">${escapeHtml(step.title)}</h3>
        </div>
        <p class="tour-desc">${escapeHtml(step.desc)}</p>
        ${step.points && step.points.length ? `<ul class="tour-points">${step.points.map((pt) => `<li>${escapeHtml(pt)}</li>`).join("")}</ul>` : ""}
        <div class="tour-dots">${dots}</div>
        <div class="tour-actions">
          ${tourStepIndex > 0 ? `<button type="button" class="btn-outline" onclick="tourBack()">Back</button>` : ""}
          <button type="button" id="tour-next-btn" class="btn-primary" onclick="tourNext()">${last ? "Get Started" : "Next"}</button>
        </div>
      </div>
    `;
    layoutTour();
    clearTimeout(tourRetryTimer);

    tourRetryTimer = setTimeout(layoutTour, 350);
    const nextBtn = document.getElementById("tour-next-btn");
    if (nextBtn) nextBtn.focus({ preventScroll: true });
  }

  function onTourKey(e) {
    if (!tourActive) return;
    if (e.key === "Escape") { skipAppTour(); }
    else if (e.key === "ArrowRight") { tourNext(); }
    else if (e.key === "ArrowLeft") { tourBack(); }
  }

  function startTour() {
    if (tourActive || !state.user || state.user.role === "admin") return;
    const firstName = String(state.user.name || "").trim().split(/\s+/)[0] || "";
    tourSteps = buildTourSteps(state.user.role, firstName);
    tourStepIndex = 0;
    tourActive = true;
    let overlay = document.getElementById("app-tour-overlay");
    if (overlay) overlay.remove();
    overlay = document.createElement("div");
    overlay.id = "app-tour-overlay";
    overlay.className = "tour-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "tour-title");
    overlay.innerHTML = '<div id="tour-spot" class="tour-spot" style="display:none;"></div><div id="tour-card" class="card tour-card"></div>';
    document.body.appendChild(overlay);
    document.addEventListener("keydown", onTourKey);
    window.addEventListener("resize", layoutTour);
    renderTour();
    if (isAppOffline) setBackgroundInert(true);
  }

  function closeTour() {
    tourActive = false;
    clearTimeout(tourRetryTimer);
    document.removeEventListener("keydown", onTourKey);
    window.removeEventListener("resize", layoutTour);
    document.getElementById("app-tour-overlay")?.remove();
    state.tourSeenVersion = TOUR_VERSION;
    saveState();
  }

  async function computeAdminUpdateSummary() {
    try {
      const [compRes, bugRes, notifRes] = await Promise.allSettled([
        apiFetch("/api/admin/complaints"),
        apiFetch("/api/admin/bugs"),
        apiFetch("/api/admin/notifications")
      ]);
      const parts = [];
      let total = 0;
      if (compRes.status === "fulfilled" && Array.isArray(compRes.value?.complaints)) {
        adminDataCache.complaints = compRes.value.complaints;
      }
      const openComplaints = (Array.isArray(adminDataCache.complaints) ? adminDataCache.complaints : [])
        .filter((c) => c && String(c.status || "open").toLowerCase() !== "resolved").length;
      if (openComplaints > 0) {
        total += openComplaints;
        parts.push(`${openComplaints} complaint${openComplaints === 1 ? "" : "s"}`);
      }
      if (bugRes.status === "fulfilled" && Array.isArray(bugRes.value?.bugs)) {
        adminBugs = bugRes.value.bugs;
      }
      const localBugs = typeof runFrontendBugChecks === "function" ? runFrontendBugChecks() : [];
      const allBugs = (Array.isArray(adminBugs) ? adminBugs : [])
        .concat(localBugs.filter((lb) => !(Array.isArray(adminBugs) ? adminBugs : []).some((b) => b.title === lb.title)));
      if (allBugs.length > 0) {
        total += allBugs.length;
        parts.push(`${allBugs.length} bug${allBugs.length === 1 ? "" : "s"}`);
      }
      if (notifRes.status === "fulfilled" && Array.isArray(notifRes.value?.notifications)) {
        adminDataCache.notifications = notifRes.value.notifications;
      }
      const unreadIds = typeof getReadNotifIds === "function" ? getReadNotifIds() : new Set();
      const unreadNotifs = (Array.isArray(adminDataCache.notifications) ? adminDataCache.notifications : [])
        .filter((n) => n && n.id && !unreadIds.has(String(n.id))).length;
      if (unreadNotifs > 0) {
        total += unreadNotifs;
        parts.push(`${unreadNotifs} alert${unreadNotifs === 1 ? "" : "s"}`);
      }
      return { total, summary: parts.join(" · ") };
    } catch (e) {
      return { total: 0, summary: "" };
    }
  }

  window.closeAdminWelcome = function () {
    const el = document.getElementById("vd-admin-welcome-overlay");
    if (!el) return;
    el.classList.remove("is-open");
    setTimeout(() => el.remove(), 220);
  };

  async function showAdminWelcomeMessage() {
    if (!state.user || state.user.role !== "admin") return;
    document.getElementById("vd-admin-welcome-overlay")?.remove();
    const overlay = document.createElement("div");
    overlay.id = "vd-admin-welcome-overlay";
    overlay.className = "vd-admin-welcome-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.onclick = (e) => { if (e.target === overlay) closeAdminWelcome(); };
    overlay.innerHTML = `
      <div class="vd-admin-welcome-card">
        <div class="vd-admin-welcome-icon" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
        </div>
        <h2 class="vd-admin-welcome-title">Welcome Admin</h2>
        <p id="vd-admin-welcome-phrase" class="vd-admin-welcome-phrase">Checking updates...</p>
        <div id="vd-admin-welcome-meta" class="vd-admin-welcome-meta hidden"></div>
        <button type="button" class="vd-admin-welcome-btn" onclick="closeAdminWelcome()">Continue</button>
      </div>
    `;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add("is-open"));
    const info = await computeAdminUpdateSummary();
    const phraseEl = document.getElementById("vd-admin-welcome-phrase");
    const metaEl = document.getElementById("vd-admin-welcome-meta");
    if (!phraseEl) return;
    if (info.total > 0) {
      phraseEl.textContent = "You have updates";
      phraseEl.classList.add("has-updates");
      if (metaEl && info.summary) {
        metaEl.textContent = info.summary;
        metaEl.classList.remove("hidden");
      }
    } else {
      phraseEl.textContent = "No updates for now";
      phraseEl.classList.add("no-updates");
    }
  }

  function maybeStartTour() {
    const login = tourLoginFlag;
    tourLoginFlag = false;
    if (!state.user) return;
    if (state.user.role === "admin") {
      if (login) showAdminWelcomeMessage();
      return;
    }
    if (tourActive || state.tourEnabled === false) return;
    if (isAppOffline) { tourLoginFlag = login; return; }
    if (login || (state.tourSeenVersion || 0) < TOUR_VERSION) startTour();
  }

  window.tourNext = function () {
    if (!tourActive) return;
    if (tourStepIndex >= tourSteps.length - 1) { closeTour(); return; }
    tourStepIndex++;
    renderTour();
  };
  window.tourBack = function () {
    if (!tourActive || tourStepIndex === 0) return;
    tourStepIndex--;
    renderTour();
  };
  window.tourGo = function (i) {
    if (!tourActive || i < 0 || i >= tourSteps.length) return;
    tourStepIndex = i;
    renderTour();
  };
  window.skipAppTour = function () { if (tourActive) closeTour(); };
  window.replayAppTour = function () {
    if (tourActive || state.user?.role === 'admin') return;

    window.goHome();
    setTimeout(startTour, 700);
  };
  window.toggleAppTour = function () {
    if (state.user?.role === 'admin') return;
    state.tourEnabled = state.tourEnabled === false;
    saveState();
    renderSettingsContent();
    showToast(state.tourEnabled ? "Roadmap tour turned on." : "Roadmap tour turned off.");
  };

  function loadSocketIoScript() {
    return new Promise((resolve, reject) => {
      if (window.io) return resolve(window.io);
      const loadUrl = (url, onFail) => {
        const s = document.createElement("script");
        s.src = url;
        s.onload = () => (window.io ? resolve(window.io) : onFail());
        s.onerror = onFail;
        document.head.appendChild(s);
      };
      loadUrl(`${API_BASE_URL}/socket.io/socket.io.js`, () => {
        loadUrl("https://cdn.socket.io/4.7.5/socket.io.min.js", () => {
          reject(new Error("Could not load live server socket."));
        });
      });
    });
  }

  const LIVE_QUALITY_LEVELS = {
    "1080": { w: 1920, h: 1080, label: "1080p (Full HD)", budget: 12000000, min: 1200000, max: 3000000 },
    "1440": { w: 2560, h: 1440, label: "1440p (2K)", budget: 18000000, min: 2000000, max: 5000000 },
    "2160": { w: 3840, h: 2160, label: "2160p (4K)", budget: 28000000, min: 3500000, max: 8000000 }
  };
  let liveCpuFpsFactor = 1;
  let liveGovernorTimer = null;

  function getLiveQualityKey() {
    const k = String(state.live.videoQuality || "1080");
    return LIVE_QUALITY_LEVELS[k] ? k : "1080";
  }

  function getLiveVideoProfile(peerCount, track) {
    const q = LIVE_QUALITY_LEVELS[getLiveQualityKey()];
    const n = Math.max(1, peerCount);
    const baseFps = n <= 3 ? 30 : n <= 6 ? 24 : 15;
    let scale = 1;
    try {
      const st = track && typeof track.getSettings === "function" ? track.getSettings() : null;
      const shortSide = st && st.width && st.height ? Math.min(st.width, st.height) : 0;
      if (shortSide) scale = Math.max(1, shortSide / q.h);
    } catch (e) { }
    return {
      bitrate: Math.max(q.min, Math.min(q.max, Math.floor(q.budget / n))),
      fps: Math.max(10, Math.round(baseFps * liveCpuFpsFactor)),
      scale
    };
  }

  function boostVideoSenderQuality(sender) {
    if (!sender || typeof sender.getParameters !== "function" || typeof sender.setParameters !== "function") return;
    try {
      const prof = getLiveVideoProfile(peerConnections.size, sender.track);
      const params = sender.getParameters();
      if (!params.encodings || !params.encodings.length) params.encodings = [{}];
      params.encodings[0].maxBitrate = Math.round(prof.bitrate * (sender._vdFactor || 1));
      params.encodings[0].maxFramerate = prof.fps;
      params.encodings[0].scaleResolutionDownBy = prof.scale;
      params.degradationPreference = "maintain-resolution";
      sender.setParameters(params).catch(() => { });
    } catch (e) { }
  }

  function retuneTeacherSenders() {
    if (state.user?.role !== "teacher") return;
    peerConnections.forEach((pc) => {
      pc.getSenders().forEach((sd) => {
        if (sd.track && sd.track.kind === "video") boostVideoSenderQuality(sd);
      });
    });
  }

  async function liveQualityGovernorTick() {
    if (state.user?.role !== "teacher" || !peerConnections.size) return;
    let cpuLimited = false;
    for (const pc of Array.from(peerConnections.values())) {
      const sender = pc.getSenders().find((sd) => sd.track && sd.track.kind === "video");
      if (!sender || typeof sender.getStats !== "function") continue;
      let lost = 0;
      let limited = "none";
      try {
        const stats = await sender.getStats();
        stats.forEach((r) => {
          if (r.type === "outbound-rtp" && r.kind === "video") limited = r.qualityLimitationReason || "none";
          if (r.type === "remote-inbound-rtp" && r.kind === "video" && typeof r.fractionLost === "number") lost = r.fractionLost;
        });
      } catch (e) { continue; }
      if (limited === "cpu") cpuLimited = true;
      const f = sender._vdFactor || 1;
      if (lost > 0.08 || limited === "bandwidth") sender._vdFactor = Math.max(0.35, f * 0.7);
      else if (lost < 0.02 && limited === "none" && f < 1) sender._vdFactor = Math.min(1, f * 1.15);
    }
    if (cpuLimited) liveCpuFpsFactor = Math.max(0.5, liveCpuFpsFactor - 0.15);
    else if (liveCpuFpsFactor < 1) liveCpuFpsFactor = Math.min(1, liveCpuFpsFactor + 0.05);
    retuneTeacherSenders();
  }

  function ensureLiveGovernor() {
    if (liveGovernorTimer || state.user?.role !== "teacher") return;
    liveGovernorTimer = setInterval(() => { liveQualityGovernorTick().catch(() => { }); }, 5000);
  }

  function stopLiveGovernor() {
    if (liveGovernorTimer) { clearInterval(liveGovernorTimer); liveGovernorTimer = null; }
    liveCpuFpsFactor = 1;
  }

  function capStudentSenders(pc) {
    if (!pc || state.user?.role === "teacher") return;
    pc.getSenders().forEach((sd) => {
      if (!sd.track || typeof sd.getParameters !== "function") return;
      try {
        const params = sd.getParameters();
        if (!params.encodings || !params.encodings.length) params.encodings = [{}];
        if (sd.track.kind === "video") {
          params.encodings[0].maxBitrate = 150000;
          params.encodings[0].maxFramerate = 15;
        } else {
          params.encodings[0].maxBitrate = 32000;
        }
        sd.setParameters(params).catch(() => { });
      } catch (e) { }
    });
  }

  function preferHighQualityCodecs(pc) {
    try {
      if (!pc || typeof pc.getTransceivers !== "function" || typeof RTCRtpReceiver === "undefined" || typeof RTCRtpReceiver.getCapabilities !== "function") return;
      const caps = RTCRtpReceiver.getCapabilities("video");
      if (!caps || !Array.isArray(caps.codecs)) return;
      const h264 = caps.codecs.filter((c) => /H264/i.test(c.mimeType));
      const vp9 = caps.codecs.filter((c) => /VP9/i.test(c.mimeType));
      const rest = caps.codecs.filter((c) => !/H264|VP9/i.test(c.mimeType));
      const ordered = h264.concat(vp9, rest);
      pc.getTransceivers().forEach((tr) => {
        if (tr.sender && tr.sender.track && tr.sender.track.kind === "video" && typeof tr.setCodecPreferences === "function") {
          try { tr.setCodecPreferences(ordered); } catch (e) { }
        }
      });
    } catch (e) { }
  }

  function stopZoomCrop() {
    if (zoomCropRaf) { cancelAnimationFrame(zoomCropRaf); zoomCropRaf = 0; }
    if (zoomCropStream) {
      zoomCropStream.getTracks().forEach((t) => t.stop());
      zoomCropStream = null;
    }
    if (zoomCropVideo) {
      zoomCropVideo.srcObject = null;
      zoomCropVideo = null;
    }
  }

  function startZoomCrop(zoomFactor) {
    if (state.user?.role !== "teacher" || !localStream || state.live.sharing) return false;
    const rawTrack = localStream.getVideoTracks()[0];
    if (!rawTrack) return false;
    stopZoomCrop();
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.autoplay = true;
    v.srcObject = new MediaStream([rawTrack]);
    v.play().catch(() => { });
    zoomCropVideo = v;

    const cvs = document.createElement("canvas");
    const settings = rawTrack.getSettings ? rawTrack.getSettings() : {};
    const srcW = settings.width || 1280;
    const srcH = settings.height || 720;
    cvs.width = Math.min(1920, Math.max(1280, srcW));
    cvs.height = Math.round(cvs.width * (srcH / srcW)) || 720;
    const ctx = cvs.getContext("2d");

    const draw = () => {
      if (!zoomCropVideo || !localStream || state.live.sharing || stageZoom <= 1) return;
      const vw = v.videoWidth || srcW;
      const vh = v.videoHeight || srcH;
      if (vw > 0 && vh > 0 && ctx) {
        const cropW = vw / stageZoom;
        const cropH = vh / stageZoom;
        const sx = (vw - cropW) / 2;
        const sy = (vh - cropH) / 2;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(v, sx, sy, cropW, cropH, 0, 0, cvs.width, cvs.height);
      }
      zoomCropRaf = requestAnimationFrame(draw);
    };
    zoomCropRaf = requestAnimationFrame(draw);
    zoomCropStream = cvs.captureStream(30);
    const cropTrack = zoomCropStream.getVideoTracks()[0];
    if (cropTrack) {
      try { if ("contentHint" in cropTrack) cropTrack.contentHint = "detail"; } catch (e) { }
      replaceOutgoingVideoTrack(cropTrack);
    }
    return true;
  }

  async function applyHardwareCameraZoom(zoomLevel) {
    if (state.user?.role !== "teacher" || !localStream) return false;
    const track = localStream.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== "function" || typeof track.applyConstraints !== "function") return false;
    try {
      const caps = track.getCapabilities();
      if (!caps || !caps.zoom) return false;
      const minZ = Number(caps.zoom.min) || 1;
      const maxZ = Number(caps.zoom.max) || 1;
      if (maxZ <= minZ) return false;
      const targetZ = Math.min(maxZ, Math.max(minZ, zoomLevel));
      await track.applyConstraints({ advanced: [{ zoom: targetZ }] });
      return true;
    } catch (e) {
      return false;
    }
  }

  async function startLocalMediaInner() {
    const facing = { ideal: state.live.camFacingMode || "environment" };
    const audioOpts = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    const q = LIVE_QUALITY_LEVELS[getLiveQualityKey()];
    const qualitySelect = document.getElementById("video-quality-select");
    if (qualitySelect) qualitySelect.value = getLiveQualityKey();
    try {
      if (localStream) localStream.getTracks().forEach((t) => t.stop());

      const attempts = [
        { width: { ideal: q.w, min: 1920 }, height: { ideal: q.h, min: 1080 }, frameRate: { ideal: 30, min: 15 } },
        { width: { ideal: q.w }, height: { ideal: q.h }, frameRate: { ideal: 30 } },
        { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        {}
      ];
      let lastErr = null;
      localStream = null;
      for (const v of attempts) {
        try {
          localStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, ...v }, audio: audioOpts });
          break;
        } catch (e) { lastErr = e; }
      }
      if (!localStream) throw lastErr || new Error("Camera unavailable");
      try {
        const vt = localStream.getVideoTracks()[0];
        const st = vt && vt.getSettings ? vt.getSettings() : null;
        if (st && st.width && st.height && Math.min(st.width, st.height) < 1000) {
          showToast("This camera only supports " + st.width + "x" + st.height + ". 1080p is not available on it.");
        }
      } catch (e) { }
      localStream.getAudioTracks().forEach((t) => (t.enabled = state.live.mic !== false));
      localStream.getVideoTracks().forEach((t) => {
        t.enabled = state.live.cam !== false;
        try { if ("contentHint" in t) t.contentHint = "detail"; } catch (e) { }
      });
      replaceOutgoingVideoTrack(localStream.getVideoTracks()[0]);
      if (stageZoom > 1) {
        teacherHardwareZoomed = await applyHardwareCameraZoom(stageZoom);
        if (socket) socket.emit("wb-sync", { type: "teacher-zoom", zoom: stageZoom, hardwareZoomed: teacherHardwareZoomed });
      }
      attachVideoStream();
    } catch (err) {
      try {
        localStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        localStream.getAudioTracks().forEach((t) => (t.enabled = state.live.mic !== false));
      } catch (e2) {
        showToast("Camera/Mic permission not granted.");
      }
    }
  }

  async function startStudentAudioInner() {
    try {
      if (localStream) localStream.getTracks().forEach((t) => t.stop());
      localStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: state.live.camFacingMode || "user" }, width: { ideal: 320 }, height: { ideal: 240 } },
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      localStream.getAudioTracks().forEach((t) => (t.enabled = state.live.mic !== false));
      localStream.getVideoTracks().forEach((t) => (t.enabled = state.live.cam !== false));
      renderLiveRoster();
    } catch (e) {
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
        localStream.getAudioTracks().forEach((t) => (t.enabled = state.live.mic !== false));
      } catch (e2) { }
    }
  }

  async function startLocalMedia() {
    await startLocalMediaInner();
    if (sfuRoom) syncSfuPublishing();
  }

  async function startStudentAudio() {
    await startStudentAudioInner();
    if (sfuRoom) syncSfuPublishing();
  }

  function renderStudentCamStrip() {
    renderLiveRoster();
  }

  function replaceOutgoingVideoTrack(newTrack) {
    if (!newTrack) return;
    if (sfuRoom) syncSfuPublishing(newTrack);
    peerConnections.forEach((pc) => {
      const sender = pc.getSenders().find((sd) => sd.track && sd.track.kind === "video") ||
        (pc.getTransceivers ? (pc.getTransceivers().find((tr) => tr.receiver && tr.receiver.track && tr.receiver.track.kind === "video") || {}).sender : null);
      if (sender) sender.replaceTrack(newTrack).then(() => { if (state.user?.role === "teacher") boostVideoSenderQuality(sender); }).catch(() => { });
    });
  }

  function showUnmuteButton(mediaEl) {
    const stage = document.getElementById("stage-canvas");
    if (!stage) return;
    let btn = document.getElementById("vd-unmute-btn");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "vd-unmute-btn";
      btn.type = "button";
      btn.className = "btn-primary btn-sm";
      btn.style.cssText = "position:absolute;bottom:52px;left:50%;transform:translateX(-50%);z-index:12;box-shadow:0 6px 20px rgba(0,0,0,0.45);";
      btn.textContent = "Tap to Unmute Teacher Audio";
      stage.appendChild(btn);
    }
    btn.classList.remove("hidden");
    btn.onclick = () => {
      document.querySelectorAll("audio").forEach((a) => {
        a.muted = false;
        a.volume = 1;
        a.play().catch(() => { });
      });
      if (mediaEl) {
        mediaEl.muted = false;
        mediaEl.volume = 1;
        mediaEl.play().catch(() => { });
      }
      btn.classList.add("hidden");
    };
  }

  function playTeacherAudio(stream) {
    if (!stream) return;
    let aud = document.getElementById("remote-teacher-audio");
    if (!aud) {
      aud = document.createElement("audio");
      aud.id = "remote-teacher-audio";
      aud.autoplay = true;
      aud.playsInline = true;
      document.body.appendChild(aud);
    }
    aud.srcObject = stream;
    aud.muted = false;
    aud.volume = 1;
    const applyBt = () => {
      if (window.VargDeskAudio && typeof window.VargDeskAudio.routeAudio === "function") {
        try { window.VargDeskAudio.routeAudio(); } catch (e) { }
      }
    };
    setTimeout(applyBt, 600);
    setTimeout(applyBt, 2200);
    aud.play().then(() => {
      document.getElementById("vd-unmute-btn")?.classList.add("hidden");
      applyBt();
    }).catch(() => {
      showUnmuteButton(aud);
    });
  }

  function renderStageCameraOffOverlay() {
    const stage = document.getElementById("stage-canvas");
    if (!stage || state.live.whiteboard) return;
    let ov = document.getElementById("vd-stage-cam-off");
    const isTeacher = state.user?.role === "teacher";
    const pinnedEntry = pinnedPeerId && pinnedPeerId !== "teacher" ? peerVideoStreams.get(pinnedPeerId) : null;
    const presenterEntry = pinnedEntry || (presenterSocketId ? peerVideoStreams.get(presenterSocketId) : null);
    const isSharing = Boolean((state.live.sharing && screenStream) || (presenterEntry && presenterEntry.stream));
    const camOff = !isSharing && (isTeacher ? (state.live.cam === false || !localStream || !localStream.getVideoTracks().length) : (!teacherCamOn || !remoteStream));

    if (!camOff) {
      if (ov) ov.classList.add("hidden");
      return;
    }

    const displayName = isTeacher ? (state.user?.name || "Teacher") : (teacherName || "Teacher");
    const displayPhoto = isTeacher ? getProfilePhoto() : (teacherPhoto || "");
    const ini = getInitials(displayName);

    if (!ov) {
      ov = document.createElement("div");
      ov.id = "vd-stage-cam-off";
      ov.className = "vd-cam-off-overlay";
      stage.appendChild(ov);
    }
    ov.classList.remove("hidden");
    ov.innerHTML = `
      <div class="vd-cam-off-circle">
        ${displayPhoto ? `<img src="${displayPhoto}" alt="${escapeHtml(displayName)}" />` : escapeHtml(ini)}
      </div>
      <div class="vd-cam-off-name">${escapeHtml(displayName)} (Camera Off)</div>
    `;
  }


  function showFloatingReaction(emoji, sender) {
    const layer = document.getElementById("live-reactions-layer");
    if (!layer || !emoji) return;
    const item = document.createElement("div");
    item.className = "live-reaction-float";
    item.style.left = (15 + Math.random() * 70) + "%";
    item.innerHTML = `<span class="live-reaction-emoji">${escapeHtml(emoji)}</span><span class="live-reaction-sender">${escapeHtml(sender || "")}</span>`;
    layer.appendChild(item);
    setTimeout(() => item.remove(), 2700);
  }

  window.toggleReactionPicker = function (ev) {
    if (ev) ev.stopPropagation();
    document.getElementById("dock-react-picker")?.classList.toggle("hidden");
  };

  window.sendLiveReaction = function (emoji) {
    document.getElementById("dock-react-picker")?.classList.add("hidden");
    const sender = state.user?.name || "User";
    showFloatingReaction(emoji, sender);
    if (socket) socket.emit("wb-sync", { type: "reaction", emoji, sender });
  };

  function showCaptionOverlay(sender, text) {
    const bar = document.getElementById("live-captions-bar");
    if (!bar) return;
    if (!text) {
      bar.classList.add("hidden");
      return;
    }
    bar.innerHTML = `<strong>${escapeHtml(sender || "Speaker")}:</strong> ${escapeHtml(text)}`;
    bar.classList.remove("hidden");
    clearTimeout(captionsClearTimer);
    captionsClearTimer = setTimeout(() => {
      bar.classList.add("hidden");
    }, 5000);
  }

  window.toggleLiveCaptions = function () {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      alert("Live captions are supported in Chrome / Edge / Android WebView.");
      return;
    }
    captionsEnabled = !captionsEnabled;
    document.getElementById("dock-cc")?.classList.toggle("is-active", captionsEnabled);
    if (!captionsEnabled) {
      if (captionsRec) {
        try { captionsRec.stop(); } catch (e) {}
        captionsRec = null;
      }
      document.getElementById("live-captions-bar")?.classList.add("hidden");
      return;
    }
    try {
      const rec = new SR();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-IN";
      rec.onresult = (event) => {
        const res = event.results[event.results.length - 1];
        if (!res || !res[0]) return;
        const text = String(res[0].transcript || "").trim();
        if (!text) return;
        const sender = state.user?.name || "Speaker";
        showCaptionOverlay(sender, text);
        if (res.isFinal && socket) {
          socket.emit("wb-sync", { type: "caption", sender, text });
        }
      };
      rec.onend = () => {
        if (captionsEnabled && state.live.open) {
          try { rec.start(); } catch (e) {}
        }
      };
      rec.start();
      captionsRec = rec;
    } catch (e) {
      captionsEnabled = false;
      document.getElementById("dock-cc")?.classList.remove("is-active");
    }
  };

  window.toggleStageLayout = function () {
    stageLayoutMode = stageLayoutMode === "spotlight" ? "grid" : "spotlight";
    const lbl = document.getElementById("dock-layout-text");
    if (lbl) lbl.textContent = stageLayoutMode === "grid" ? "Layout: Tile Grid" : "Layout: Spotlight";
    renderLiveStage();
  };

  window.pinStageParticipant = function (peerId) {
    pinnedPeerId = pinnedPeerId === peerId ? null : peerId;
    stageLayoutMode = "spotlight";
    const lbl = document.getElementById("dock-layout-text");
    if (lbl) lbl.textContent = "Layout: Spotlight";
    renderLiveStage();
  };

  window.toggleSpeakerMute = function () {
    speakerMuted = !speakerMuted;
    document.querySelectorAll("#remote-teacher-audio, audio[id^='remote-audio-']").forEach((a) => {
      a.muted = speakerMuted;
    });
    const lbl = document.getElementById("dock-speaker-text");
    if (lbl) lbl.textContent = speakerMuted ? "Speaker: Off" : "Speaker: On";
  };

  window.copyLiveMeetingLink = function () {
    const activeBatch = state.batches.find((b) => b.id === state.selectedBatchId) || state.batches[0];
    const code = activeBatch ? getBatchCode(activeBatch) : "OPEN";
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
  };

  window.toggleLiveMoreMenu = function (ev) {
    if (ev) ev.stopPropagation();
    const menu = document.getElementById("dock-more-menu");
    if (menu) menu.classList.toggle("hidden");
  };

  window.closeLiveMoreMenu = function () {
    document.getElementById("dock-more-menu")?.classList.add("hidden");
  };


  let selectedMicDeviceId = localStorage.getItem("vd_mic_device_id") || "default";
  let selectedSpeakerDeviceId = localStorage.getItem("vd_speaker_device_id") || "default";

  function setMeetAudioStatus(msg) {
    const el = document.getElementById("meet-audio-status");
    if (el) el.textContent = msg || "";
  }

  window.refreshMeetAudioDevices = async function () {
    const micSel = document.getElementById("meet-mic-select");
    const spkSel = document.getElementById("meet-speaker-select");
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      setMeetAudioStatus("Device switching is not supported in this browser.");
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const mics = devices.filter((d) => d.kind === "audioinput");
      const spks = devices.filter((d) => d.kind === "audiooutput");

      if (micSel) {
        micSel.innerHTML = mics.length
          ? mics.map((d, i) => `<option value="${escapeHtml(d.deviceId)}">${escapeHtml(d.label || ("Microphone " + (i + 1)))}</option>`).join("")
          : `<option value="default">System Default Microphone</option>`;
        if (Array.from(micSel.options).some((o) => o.value === selectedMicDeviceId)) {
          micSel.value = selectedMicDeviceId;
        }
      }

      if (spkSel) {
        const probe = document.createElement("audio");
        const canRoute = typeof probe.setSinkId === "function";
        spkSel.innerHTML = spks.length
          ? spks.map((d, i) => `<option value="${escapeHtml(d.deviceId)}">${escapeHtml(d.label || ("Speaker " + (i + 1)))}</option>`).join("")
          : `<option value="default">System Default Speaker</option>`;
        if (Array.from(spkSel.options).some((o) => o.value === selectedSpeakerDeviceId)) {
          spkSel.value = selectedSpeakerDeviceId;
        }
        spkSel.disabled = !canRoute;
        setMeetAudioStatus(canRoute ? "" : "Speaker selection works on Chrome/Edge desktop; mobile uses Bluetooth/OS audio picker.");
      }
    } catch (e) {
      setMeetAudioStatus("Allow mic permission to view all device names.");
    }
  };

  window.switchAudioInputDevice = async function (deviceId) {
    selectedMicDeviceId = deviceId || "default";
    if (hasFunctionalConsent()) { try { localStorage.setItem("vd_mic_device_id", selectedMicDeviceId); } catch (e) {} }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    try {
      const audioConstraints = selectedMicDeviceId === "default" ? true : { deviceId: { exact: selectedMicDeviceId } };
      const fresh = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      const newTrack = fresh.getAudioTracks()[0];
      if (!newTrack) return;

      if (typeof localStream !== "undefined" && localStream) {
        localStream.getAudioTracks().forEach((t) => {
          try { t.stop(); localStream.removeTrack(t); } catch (e) {}
        });
        localStream.addTrack(newTrack);
        newTrack.enabled = Boolean(state.live && state.live.micOn !== false);
      }

      if (typeof peerConnections !== "undefined" && peerConnections) {
        Object.values(peerConnections).forEach((pc) => {
          if (!pc || typeof pc.getSenders !== "function") return;
          const sender = pc.getSenders().find((s) => s.track && s.track.kind === "audio");
          if (sender && typeof sender.replaceTrack === "function") {
            sender.replaceTrack(newTrack).catch(() => {});
          }
        });
      }

      if (typeof sfuPub !== "undefined" && sfuPub && sfuPub.audio && typeof sfuPub.audio.replaceTrack === "function") {
        sfuPub.audio.replaceTrack(newTrack).catch(() => {});
      }

      showToast("Microphone switched.");
      setMeetAudioStatus("Microphone updated.");
    } catch (err) {
      showToast("Could not switch microphone.");
      setMeetAudioStatus("Could not switch microphone.");
    }
  };

  window.switchAudioOutputDevice = async function (deviceId) {
    selectedSpeakerDeviceId = deviceId || "default";
    if (hasFunctionalConsent()) { try { localStorage.setItem("vd_speaker_device_id", selectedSpeakerDeviceId); } catch (e) {} }
    const targets = document.querySelectorAll("audio, video");
    let switched = 0;
    for (const el of targets) {
      if (typeof el.setSinkId === "function") {
        try {
          await el.setSinkId(selectedSpeakerDeviceId);
          switched += 1;
        } catch (e) {}
      }
    }
    if (switched > 0) {
      showToast("Speaker output switched.");
      setMeetAudioStatus("Speaker output updated.");
    } else {
      setMeetAudioStatus("Browser uses system default output.");
    }
  };

  window.openMeetSettingsModal = function (section) {
    const modal = document.getElementById("meet-settings-modal");
    if (!modal) return;
    modal.classList.remove("hidden");
    window.refreshMeetAudioDevices();
    if (section === "tools") {
      document.getElementById("meet-section-tools")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      document.getElementById("meet-section-audio")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  window.closeMeetSettingsModal = function () {
    document.getElementById("meet-settings-modal")?.classList.add("hidden");
  };

  if (navigator.mediaDevices && typeof navigator.mediaDevices.addEventListener === "function") {
    navigator.mediaDevices.addEventListener("devicechange", () => {
      const modal = document.getElementById("meet-settings-modal");
      if (modal && !modal.classList.contains("hidden")) {
        window.refreshMeetAudioDevices();
      }
    });
  }

  document.addEventListener("click", (e) => {
    const wrap = document.querySelector(".dock-more-wrap");
    if (wrap && !wrap.contains(e.target)) window.closeLiveMoreMenu();
    const rWrap = document.querySelector(".dock-react-wrap");
    if (rWrap && !rWrap.contains(e.target)) document.getElementById("dock-react-picker")?.classList.add("hidden");
  });

  function applyStageTransform() {
    const stage = document.getElementById("stage-canvas");
    const vid = document.getElementById("live-stage-video");
    if (stage) stage.style.transform = state.live.rotated ? "rotate(180deg)" : "none";
    const isTeacher = state.user?.role === "teacher";
    const effectiveScale = isTeacher
      ? ((teacherHardwareZoomed || zoomCropStream) ? 1 : stageZoom)
      : Number(((teacherHardwareZoomed ? 1 : teacherRemoteZoom) * stageZoom).toFixed(2));
    if (vid) {
      vid.style.transformOrigin = "center center";
      vid.style.transform = "scale(" + effectiveScale + ")";
    }
    const lbl = document.getElementById("stage-zoom-label");
    if (lbl) lbl.textContent = stageZoom.toFixed(2).replace(/\.00$/, ".0") + "x";
  }

  async function syncTeacherZoom() {
    if (state.user?.role === "teacher") {
      teacherHardwareZoomed = await applyHardwareCameraZoom(stageZoom);
      let streamAlreadyZoomed = teacherHardwareZoomed;
      if (!teacherHardwareZoomed && !state.live.sharing && localStream) {
        if (stageZoom > 1) {
          streamAlreadyZoomed = startZoomCrop(stageZoom);
        } else {
          stopZoomCrop();
          const rawTrack = localStream.getVideoTracks()[0];
          if (rawTrack) replaceOutgoingVideoTrack(rawTrack);
        }
        attachVideoStream();
      }
      if (socket) {
        socket.emit("wb-sync", {
          type: "teacher-zoom",
          zoom: stageZoom,
          hardwareZoomed: streamAlreadyZoomed
        });
      }
    }
    applyStageTransform();
  }

  window.zoomStage = function (delta) {
    stageZoom = Math.min(3, Math.max(1, Number((stageZoom + delta).toFixed(2))));
    syncTeacherZoom();
  };

  window.resetStageZoom = function () {
    stageZoom = 1;
    teacherRemoteZoom = 1;
    teacherHardwareZoomed = false;
    syncTeacherZoom();
  };

  let fsHideTimer = null;

  function showFsControlsTemporarily() {
    const win = document.getElementById("live-window");
    if (!win || !win.classList.contains("stage-fullscreen")) return;
    win.classList.add("fs-controls-visible");
    if (fsHideTimer) clearTimeout(fsHideTimer);
    fsHideTimer = setTimeout(() => {
      const moreOpen = !document.getElementById("dock-more-menu")?.classList.contains("hidden");
      const modalOpen = !document.getElementById("meet-settings-modal")?.classList.contains("hidden");
      if (!moreOpen && !modalOpen) win.classList.remove("fs-controls-visible");
    }, 4000);
  }

  window.toggleStageFullscreen = function () {
    const win = document.getElementById("live-window");
    const btn = document.getElementById("stage-fs-btn");
    if (!win) return;
    const entering = !win.classList.contains("stage-fullscreen");
    win.classList.toggle("stage-fullscreen", entering);
    win.classList.remove("fs-controls-visible");
    if (fsHideTimer) { clearTimeout(fsHideTimer); fsHideTimer = null; }
    if (btn) btn.textContent = entering ? "Exit Full" : "Full Screen";
    if (entering && win.requestFullscreen) {
      win.requestFullscreen().catch(() => { });
    } else if (!entering && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => { });
    }
  };

  document.addEventListener("click", (e) => {
    const win = document.getElementById("live-window");
    if (!win || !win.classList.contains("stage-fullscreen")) return;
    if (e.target.closest(".live-dock") || e.target.closest("#meet-settings-modal") || e.target.closest("#dock-more-menu")) return;
    if (win.classList.contains("fs-controls-visible")) {
      win.classList.remove("fs-controls-visible");
      if (fsHideTimer) { clearTimeout(fsHideTimer); fsHideTimer = null; }
    } else {
      showFsControlsTemporarily();
    }
  });

  function attachVideoStream() {
    const vid = document.getElementById("live-stage-video");
    if (!vid) return;
    vid.ondblclick = () => {
      stageZoom = stageZoom > 1 ? 1 : 1.5;
      syncTeacherZoom();
    };
    const presenterEntry = presenterSocketId ? peerVideoStreams.get(presenterSocketId) : null;
    const pinnedEntry = pinnedPeerId && pinnedPeerId !== "teacher" ? peerVideoStreams.get(pinnedPeerId) : null;
    if (state.live.sharing && screenStream) {
      vid.srcObject = screenStream;
      vid.muted = true;
      vid.play().catch(() => { });
    } else if (presenterEntry && presenterEntry.stream) {
      vid.srcObject = presenterEntry.stream;
      vid.muted = true;
    } else if (pinnedEntry && pinnedEntry.stream) {
      vid.srcObject = pinnedEntry.stream;
      vid.muted = true;
      vid.play().catch(() => { });
    } else if (state.user?.role === "teacher" && zoomCropStream && stageZoom > 1) {
      vid.srcObject = zoomCropStream;
    } else if (state.user?.role === "teacher" && localStream) {
      vid.srcObject = localStream;
      vid.muted = true;
      vid.play().catch(() => { });
    } else if (remoteStream) {
      vid.srcObject = remoteStream;
      vid.muted = true;
      vid.play().catch(() => { });
    }
    applyStageTransform();
    renderStageCameraOffOverlay();
  }

  function updateShareButtonUI() {
    const btn = document.getElementById("dock-share");
    if (!btn) return;
    btn.classList.toggle("is-active", state.live.sharing);
    const label = btn.querySelector("span");
    if (label) label.textContent = state.live.sharing ? "Stop" : "Share";
  }

  function setRtcStatus(text) {
    const stage = document.getElementById("stage-canvas");
    if (!stage) return;
    stage.style.position = "relative";
    let badge = document.getElementById("vd-rtc-status");
    if (!badge) {
      badge = document.createElement("div");
      badge.id = "vd-rtc-status";
      badge.style.cssText = "position:absolute;bottom:12px;left:12px;z-index:11;background:rgba(15,17,21,0.72);color:#fff;font-size:11px;padding:4px 9px;border-radius:999px;pointer-events:none;";
      stage.appendChild(badge);
    }
    badge.textContent = text;
  }

  let sfuRoom = null;
  let sfuIdentity = null;
  let sfuStarting = null;
  let sfuSyncChain = Promise.resolve();
  let sfuForceRepublish = false;
  let sfuAutoQuality = "high";
  const sfuPub = { audio: null, video: null, videoPub: null };

  function loadLiveKitClient() {
    return new Promise((resolve, reject) => {
      if (window.LivekitClient) return resolve(window.LivekitClient);
      const loadUrl = (url, onFail) => {
        const sc = document.createElement("script");
        sc.src = url;
        sc.onload = () => (window.LivekitClient ? resolve(window.LivekitClient) : onFail());
        sc.onerror = onFail;
        document.head.appendChild(sc);
      };
      loadUrl("https://cdnjs.cloudflare.com/ajax/libs/livekit-client/2.15.5/livekit-client.umd.min.js", () => {
        loadUrl("https://cdn.jsdelivr.net/npm/livekit-client@2.15.5/dist/livekit-client.umd.min.js", () => {
          reject(new Error("Could not load live media library."));
        });
      });
    });
  }

  function sfuParticipantRole(participant) {
    try { return JSON.parse((participant && participant.metadata) || "{}").role || ""; } catch (e) { return ""; }
  }

  function sfuShouldSubscribe(participant, publication) {
    if (state.user?.role === "teacher") return true;
    if (sfuParticipantRole(participant) === "teacher") return true;
    if (publication.kind === "audio") return true;
    return publication.kind === "video" && participant.identity === presenterSocketId;
  }

  function refreshSfuSubscriptions() {
    if (!sfuRoom) return;
    sfuRoom.remoteParticipants.forEach((participant) => {
      participant.trackPublications.forEach((pub) => {
        try { pub.setSubscribed(sfuShouldSubscribe(participant, pub)); } catch (e) { }
      });
    });
    applyStudentViewQuality();
  }

  function applyStudentViewQuality() {
    if (!sfuRoom || state.user?.role === "teacher" || !window.LivekitClient) return;
    const LK = window.LivekitClient;
    const pref = state.live.viewQuality || "auto";
    const level = pref === "auto" ? sfuAutoQuality : pref;
    const q = level === "low" ? LK.VideoQuality.LOW : level === "medium" ? LK.VideoQuality.MEDIUM : LK.VideoQuality.HIGH;
    sfuRoom.remoteParticipants.forEach((participant) => {
      if (sfuParticipantRole(participant) !== "teacher") return;
      participant.trackPublications.forEach((pub) => {
        if (pub.kind === "video" && typeof pub.setVideoQuality === "function") {
          try { pub.setVideoQuality(q); } catch (e) { }
        }
      });
    });
  }

  function pickSfuVideoTrack() {
    const isTeacher = state.user?.role === "teacher";
    const src = state.live.sharing && screenStream
      ? screenStream
      : (isTeacher && zoomCropStream && stageZoom > 1 ? zoomCropStream : localStream);
    return src ? (src.getVideoTracks()[0] || null) : null;
  }

  function sfuVideoPublishOptions() {
    const LK = window.LivekitClient;
    if (state.user?.role === "teacher") {
      const key = getLiveQualityKey();
      const q = LIVE_QUALITY_LEVELS[key];
      const layers = key === "1080" ? [LK.VideoPresets.h540, LK.VideoPresets.h216]
        : key === "1440" ? [LK.VideoPresets.h720, LK.VideoPresets.h360]
          : [LK.VideoPresets.h1080, LK.VideoPresets.h360];
      return {
        name: "teacher-video",
        source: LK.Track.Source.Camera,
        simulcast: true,
        videoEncoding: { maxBitrate: q.max, maxFramerate: 30 },
        videoSimulcastLayers: layers,
        degradationPreference: "maintain-resolution"
      };
    }
    return {
      name: "student-video",
      source: LK.Track.Source.Camera,
      simulcast: false,
      videoEncoding: { maxBitrate: 150000, maxFramerate: 15 }
    };
  }

  async function doSyncSfuPublishing(overrideVideo) {
    if (!sfuRoom || !window.LivekitClient) return;
    const LK = window.LivekitClient;
    const lp = sfuRoom.localParticipant;

    let wantA = localStream ? (localStream.getAudioTracks()[0] || null) : null;
    if (wantA && wantA.readyState === "ended") wantA = null;
    if (sfuPub.audio !== wantA) {
      if (sfuPub.audio) { try { await lp.unpublishTrack(sfuPub.audio, false); } catch (e) { } }
      sfuPub.audio = null;
      if (wantA) {
        try {
          await lp.publishTrack(wantA, { name: "mic", source: LK.Track.Source.Microphone, dtx: true, audioPreset: LK.AudioPresets.speech });
          sfuPub.audio = wantA;
        } catch (e) { }
      }
    }

    let wantV = overrideVideo || pickSfuVideoTrack();
    if (wantV && wantV.readyState === "ended") wantV = null;
    if (sfuPub.video !== wantV || sfuForceRepublish) {
      let replaced = false;
      const pub = sfuPub.videoPub;
      if (pub && pub.track && wantV && !sfuForceRepublish && typeof pub.track.replaceTrack === "function") {
        try { await pub.track.replaceTrack(wantV); sfuPub.video = wantV; replaced = true; } catch (e) { replaced = false; }
      }
      if (!replaced) {
        if (sfuPub.video) { try { await lp.unpublishTrack(sfuPub.video, false); } catch (e) { } }
        sfuPub.video = null;
        sfuPub.videoPub = null;
        if (wantV) {
          try {
            sfuPub.videoPub = await lp.publishTrack(wantV, sfuVideoPublishOptions());
            sfuPub.video = wantV;
          } catch (e) { }
        }
      }
      sfuForceRepublish = false;
    }
  }

  function syncSfuPublishing(overrideVideo) {
    if (!sfuRoom) return Promise.resolve();
    sfuSyncChain = sfuSyncChain.then(() => doSyncSfuPublishing(overrideVideo)).catch(() => { });
    return sfuSyncChain;
  }

  async function stopSfu() {
    const room = sfuRoom;
    sfuRoom = null;
    sfuIdentity = null;
    sfuPub.audio = null;
    sfuPub.video = null;
    sfuPub.videoPub = null;
    sfuForceRepublish = false;
    if (room) { try { await room.disconnect(false); } catch (e) { } }
  }

  function startSfu() {
    if (!socket) return Promise.resolve(false);
    if (sfuRoom && sfuIdentity === socket.id) return Promise.resolve(true);
    if (sfuStarting) return sfuStarting;
    sfuStarting = (async () => {
      let room = null;
      try {
        if (sfuRoom) await stopSfu();
        const tokRes = await new Promise((resolve) => {
          let done = false;
          const timer = setTimeout(() => { if (!done) { done = true; resolve(null); } }, 6000);
          socket.emit("live-token", {}, (r) => { if (!done) { done = true; clearTimeout(timer); resolve(r); } });
        });
        if (!tokRes || !tokRes.ok || !tokRes.token || !tokRes.url) return false;
        const LK = await loadLiveKitClient();
        room = new LK.Room({ adaptiveStream: false, dynacast: true, stopLocalTrackOnUnpublish: false });

        room.on(LK.RoomEvent.TrackPublished, (publication, participant) => {
          try { publication.setSubscribed(sfuShouldSubscribe(participant, publication)); } catch (e) { }
          applyStudentViewQuality();
        });
        room.on(LK.RoomEvent.TrackSubscribed, (track, publication, participant) => {
          const id = participant.identity;
          const isTeacherPeer = sfuParticipantRole(participant) === "teacher";
          if (isTeacherPeer && state.user?.role !== "teacher" && !teacherSocketId) teacherSocketId = id;
          handleRemoteTrack(id, track.mediaStreamTrack, isTeacherPeer);
          if (track.kind === "video") applyStudentViewQuality();
        });
        room.on(LK.RoomEvent.TrackUnsubscribed, (track, publication, participant) => {
          const id = participant.identity;
          if (track.kind === "audio") {
            document.getElementById("remote-audio-" + id)?.remove();
          } else if (track.kind === "video") {
            const entry = peerVideoStreams.get(id);
            if (entry) { entry.stream = null; renderLiveRoster(); }
            if (presenterSocketId === id) attachVideoStream();
          }
        });
        room.on(LK.RoomEvent.ConnectionQualityChanged, (quality, participant) => {
          if (!participant || !participant.isLocal) return;
          const qn = String(quality);
          sfuAutoQuality = qn === "lost" ? "low" : qn === "poor" ? "medium" : "high";
          if ((state.live.viewQuality || "auto") === "auto") applyStudentViewQuality();
        });
        room.on(LK.RoomEvent.Reconnecting, () => setRtcStatus("Reconnecting media..."));
        room.on(LK.RoomEvent.Reconnected, () => { setRtcStatus("Live Connected"); refreshSfuSubscriptions(); syncSfuPublishing(); });
        room.on(LK.RoomEvent.Disconnected, () => {
          if (room !== sfuRoom) return;
          sfuRoom = null;
          sfuIdentity = null;
          sfuPub.audio = null; sfuPub.video = null; sfuPub.videoPub = null;
          setRtcStatus("Media disconnected. Retrying...");
          setTimeout(() => {
            if (state.live.open && socket && socket.connected && !sfuRoom) {
              startSfu().then((ok) => { if (!ok) setRtcStatus("Media disconnected"); });
            }
          }, 3000);
        });

        await room.connect(tokRes.url, tokRes.token, { autoSubscribe: false });
        sfuRoom = room;
        sfuIdentity = socket.id;
        setRtcStatus("Live Connected");
        refreshSfuSubscriptions();
        await syncSfuPublishing();
        return true;
      } catch (e) {
        if (room) { try { await room.disconnect(false); } catch (e2) { } }
        if (sfuRoom === room) { sfuRoom = null; sfuIdentity = null; }
        return false;
      } finally {
        sfuStarting = null;
      }
    })();
    return sfuStarting;
  }

  window.updateViewQuality = function (v) {
    state.live.viewQuality = ["auto", "high", "medium", "low"].includes(v) ? v : "auto";
    saveState();
    applyStudentViewQuality();
    const names = { auto: "Auto", high: "HD", medium: "SD (saves data)", low: "Low (smoothest)" };
    showToast("Video quality: " + names[state.live.viewQuality] + (sfuRoom ? "" : ". Applies when connected through the media server."));
  };

  async function connectLiveSocket() {
    try {
      setRtcStatus("Connecting server...");
      try {
        const iceRes = await apiFetch("/api/ice-servers");
        if (iceRes && Array.isArray(iceRes.iceServers) && iceRes.iceServers.length) {
          activeIceServers = iceRes.iceServers;
        }
      } catch (e) { }
      const ioClient = await loadSocketIoScript();
      if (socket) socket.disconnect();
      socket = ioClient(API_BASE_URL, { transports: ["polling", "websocket"], reconnectionAttempts: 8, reconnectionDelay: 2000 });
      socket.on("connect_error", (err) => {
        setRtcStatus("Server waking... (" + (err && err.message ? err.message : "retrying") + ")");
      });

      socket.on("connect", () => {
        socket.emit(
          "join-live",
          {
            batchId: state.selectedBatchId,
            userName: state.user.name,
            role: state.user.role,
            userId: state.user.id || state.user.email || state.user.phone
          },
          async (res) => {
            if (res && res.error) {
              showToast(res.error);
              window.closeLiveWindow();
              return;
            }
            const myPhoto = getProfilePhoto();
            if (myPhoto) {
              socket.emit("wb-sync", { type: "profile-photo", socketId: socket.id, role: state.user?.role, userName: state.user?.name, photo: myPhoto });
            }
            socket.emit("wb-sync", { type: "cam-toggle", socketId: socket.id, role: state.user?.role, enabled: state.live.cam !== false });

            if (state.user?.role !== "teacher") {
              const todayKey = new Date().toISOString().slice(0, 10);
              const uid = state.user.id || state.user.email || state.user.phone;
              const activeBatch = state.batches.find((b) => b.id === state.selectedBatchId);
              const bLabel = activeBatch ? activeBatch.name : (state.selectedBatchId || "Live Class");
              const joinTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
              const attPayload = {
                id: "att_" + uid + "_" + (state.selectedBatchId || "gen") + "_" + todayKey,
                student_name: state.user.name,
                batch_name: bLabel,
                status: "present",
                note: "Attended live class (joined at " + joinTime + ")"
              };
              apiFetch("/api/attendance", { method: "POST", body: JSON.stringify(attPayload) })
                .then((r) => {
                  if (r && r.log) {
                    state.attendanceLogs = [r.log].concat((state.attendanceLogs || []).filter((x) => x.id !== r.log.id));
                    saveState();
                  }
                })
                .catch(() => { });
            }
            if (res && res.peers) {
              setRtcStatus("Room: " + (state.selectedBatchId || "open") + " (" + res.peers.length + " in room)");
              const tPeer = res.peers.find((p) => p.role === "teacher");
              if (tPeer) {
                teacherSocketId = tPeer.socketId;
                teacherName = tPeer.userName || "Teacher";
                const nameChip = document.querySelector(".stage-overlay-top-left .stage-chip");
                if (nameChip) nameChip.textContent = teacherName;
                renderStageCameraOffOverlay();
              }
              state.live.students = res.peers.filter((p) => p.role !== "teacher").map((p) => ({ id: p.socketId, name: p.userName, raised: false }));
              renderLiveRoster();
              const sfuOk = await startSfu();
              if (sfuOk) {
                applyStudentViewQuality();
              } else {
                if (state.user?.role !== "teacher" && socket) {

                  socket.emit("wb-sync", { type: "sfu-fallback", socketId: socket.id });
                }
                for (const p of res.peers) {
                  if (p.socketId !== socket.id && p.role !== "teacher") {
                    await sendOfferToPeer(p.socketId);
                  }
                }
              }
            }
          }
        );
      });

      socket.on("peer-joined", async ({ socketId, userName, role }) => {
        if (role === "teacher") {
          teacherSocketId = socketId;
          teacherName = userName || "Teacher";
          const nameChip = document.querySelector(".stage-overlay-top-left .stage-chip");
          if (nameChip) nameChip.textContent = teacherName;
          renderStageCameraOffOverlay();
        }
        const myPhoto = getProfilePhoto();
        if (myPhoto) {
          socket.emit("wb-sync", { type: "profile-photo", socketId: socket.id, role: state.user?.role, userName: state.user?.name, photo: myPhoto });
        }
        socket.emit("wb-sync", { type: "cam-toggle", socketId: socket.id, role: state.user?.role, enabled: state.live.cam !== false });
        if (role !== "teacher" && !state.live.students.some((s) => s.id === socketId)) {
          state.live.students.push({ id: socketId, name: userName, raised: false });
          renderLiveRoster();
        }
        if (state.user?.role === "teacher") {
          if (!sfuRoom) await sendOfferToPeer(socketId);
          if (stageZoom > 1) {
            socket.emit("wb-sync", { type: "teacher-zoom", zoom: stageZoom, hardwareZoomed: teacherHardwareZoomed });
          }
        }
      });

      socket.on("webrtc-signal", async ({ from, signal }) => {
        let pc = peerConnections.get(from) || createPeerConnection(from);
        if (signal.type === "offer") {
          if (state.user?.role !== "teacher" && !teacherSocketId && !state.live.students.some((st) => st.id === from)) {
            teacherSocketId = from;
          }
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          if (localStream) {
            const transceivers = pc.getTransceivers ? pc.getTransceivers() : [];
            localStream.getTracks().forEach((t) => {
              const tr = transceivers.find((x) => {
                const rk = x.receiver && x.receiver.track && x.receiver.track.kind;
                const sk = x.sender && x.sender.track && x.sender.track.kind;
                return (rk === t.kind || sk === t.kind);
              });
              if (tr) {
                try { tr.direction = "sendrecv"; } catch (e) { }
                tr.sender.replaceTrack(t).catch(() => { });
              } else if (!pc.getSenders().some((sd) => sd.track === t)) {
                pc.addTrack(t, localStream);
              }
            });
          }
          if (pc._iceQueue && pc._iceQueue.length) {
            for (const c of pc._iceQueue) { try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (e) { } }
            pc._iceQueue = [];
          }
          capStudentSenders(pc);
          const ans = await pc.createAnswer();
          await pc.setLocalDescription(ans);
          socket.emit("webrtc-signal", { to: from, signal: { type: "answer", sdp: ans } });
        } else if (signal.type === "answer") {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          if (pc._iceQueue && pc._iceQueue.length) {
            for (const c of pc._iceQueue) { try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (e) { } }
            pc._iceQueue = [];
          }
        } else if (signal.candidate) {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            try { await pc.addIceCandidate(new RTCIceCandidate(signal.candidate)); } catch (e) { }
          } else {
            pc._iceQueue = pc._iceQueue || [];
            pc._iceQueue.push(signal.candidate);
          }
        }
      });

      socket.on("wb-sync", (payload) => {
        if (!payload) return;
        if (payload.type === "chat") {
          appendLiveChatMessage(payload);
          return;
        }
        if (payload.type === "reaction") {
          showFloatingReaction(payload.emoji, payload.sender);
          return;
        }
        if (payload.type === "caption") {
          showCaptionOverlay(payload.sender, payload.text);
          return;
        }
        if (payload.type === "screen-share-perm") {
          state.live.allowStudentScreenShare = Boolean(payload.allowed);
          updateScreenSharePermUI();
          showToast(state.live.allowStudentScreenShare ? "Screen sharing enabled for everyone." : "Screen sharing restricted to teacher.");
          return;
        }
        if (payload.type === "chat-toggle") {
          state.live.chatEnabled = Boolean(payload.enabled);
          renderLiveChat();
          showToast(state.live.chatEnabled ? "Chat enabled by teacher." : "Chat disabled by teacher.");
          return;
        }
        if (payload.type === "profile-photo" && payload.socketId) {
          peerAvatars.set(payload.socketId, payload.photo || "");
          if (payload.role === "teacher" || payload.socketId === teacherSocketId) {
            teacherPhoto = payload.photo || "";
            renderStageCameraOffOverlay();
          }
          renderLiveRoster();
          return;
        }
        if (payload.type === "teacher-zoom") {
          if (state.user?.role !== "teacher") {
            teacherRemoteZoom = Math.min(3, Math.max(1, Number(payload.zoom) || 1));
            teacherHardwareZoomed = Boolean(payload.hardwareZoomed);
            applyStageTransform();
          }
          return;
        }
        if (payload.type === "cam-toggle" && payload.socketId) {
          if (payload.role === "teacher" || payload.socketId === teacherSocketId) {
            teacherCamOn = Boolean(payload.enabled);
            renderStageCameraOffOverlay();
          } else {
            const entry = peerVideoStreams.get(payload.socketId);
            if (entry) entry.enabled = Boolean(payload.enabled);
            else peerVideoStreams.set(payload.socketId, { name: "Student", stream: null, enabled: Boolean(payload.enabled) });
            renderLiveRoster();
          }
          return;
        }
        if (payload.type === "sfu-fallback") {
          if (state.user?.role === "teacher" && sfuRoom && payload.socketId) sendOfferToPeer(payload.socketId);
          return;
        }
        if (payload.type === "presenter") {
          presenterSocketId = payload.active ? payload.socketId : null;
          if (sfuRoom) refreshSfuSubscriptions();
          attachVideoStream();
          if (payload.active && payload.userName) showToast(payload.userName + " is sharing screen.");
          return;
        }
        if (payload.type === "raise-hand" && payload.socketId) {
          const st = state.live.students.find((x) => x.id === payload.socketId);
          if (st) {
            st.raised = Boolean(payload.raised);
            renderLiveRoster();
            if (st.raised) showToast((st.name || "Student") + " raised hand.");
          }
          return;
        }
        if (remoteWbHandler) remoteWbHandler(payload);
      });

      socket.on("force-mute", () => {
        if (localStream) localStream.getAudioTracks().forEach((t) => (t.enabled = false));
        state.live.mic = false;
        document.getElementById("dock-mic")?.classList.add("is-off");
        showToast("Muted by teacher.");
      });

      socket.on("force-leave", ({ targetUserId }) => {
        const myId = state.user.id || state.user.email || state.user.phone;
        if (targetUserId === myId) {
          showToast("You have been removed from this class.");
          window.closeLiveWindow();
        }
      });

      socket.on("peer-left", ({ socketId }) => {
        const pc = peerConnections.get(socketId);
        if (pc) pc.close();
        peerConnections.delete(socketId);
        document.getElementById("remote-audio-" + socketId)?.remove();
        peerVideoStreams.delete(socketId);
        retuneTeacherSenders();
        peerAvatars.delete(socketId);
        state.live.students = state.live.students.filter((s) => s.id !== socketId);
        renderLiveRoster();
        renderStudentCamStrip();
      });
    } catch (err) {
      showToast(err.message);
    }
  }

  async function sendOfferToPeer(socketId) {
    if (!socket) return;
    const videoSourceStream = state.live.sharing && screenStream
      ? screenStream
      : (state.user?.role === "teacher" && zoomCropStream && stageZoom > 1 ? zoomCropStream : localStream);
    const oldPc = peerConnections.get(socketId);
    if (oldPc) { oldPc.close(); peerConnections.delete(socketId); }
    const pc = createPeerConnection(socketId);
    if (videoSourceStream || localStream) {
      const vTrack = videoSourceStream && videoSourceStream.getVideoTracks()[0];
      if (vTrack) pc.addTrack(vTrack, videoSourceStream);
      const aTrack = localStream && localStream.getAudioTracks()[0];
      if (aTrack) pc.addTrack(aTrack, localStream);
    } else {
      pc.addTransceiver("video", { direction: "recvonly" });
      pc.addTransceiver("audio", { direction: "recvonly" });
    }
    if (state.user?.role === "teacher") {
      preferHighQualityCodecs(pc);
      pc.getSenders().forEach((sd) => {
        if (sd.track && sd.track.kind === "video") boostVideoSenderQuality(sd);
      });
    }
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit("webrtc-signal", { to: socketId, signal: { type: "offer", sdp: offer } });
    if (state.user?.role === "teacher") { retuneTeacherSenders(); ensureLiveGovernor(); }
  }

  function handleRemoteTrack(targetSocketId, track, forceTeacher) {
    if (!track) return;
    const isFromTeacher = state.user?.role !== "teacher" && (Boolean(forceTeacher) || Boolean(teacherSocketId && targetSocketId === teacherSocketId));
    if (isFromTeacher) {
      if (track && track.kind === "audio") {
        playTeacherAudio(new MediaStream([track]));
      }
      if (track && track.kind === "video") {
        remoteStream = new MediaStream([track]);
        attachVideoStream();
      }
      return;
    }
    if (track && track.kind === "audio") {
      let aud = document.getElementById("remote-audio-" + targetSocketId);
      if (!aud) {
        aud = document.createElement("audio");
        aud.id = "remote-audio-" + targetSocketId;
        aud.autoplay = true;
        aud.playsInline = true;
        document.body.appendChild(aud);
      }
      aud.srcObject = new MediaStream([track]);
      aud.muted = false;
      aud.volume = 1;
      aud.play().catch(() => { showUnmuteButton(aud); });
    }
    if (track && track.kind === "video") {
      const stInfo = state.live.students.find((st) => st.id === targetSocketId);
      const existing = peerVideoStreams.get(targetSocketId);
      peerVideoStreams.set(targetSocketId, {
        name: stInfo ? stInfo.name : "Student",
        stream: new MediaStream([track]),
        enabled: existing ? existing.enabled !== false : true
      });
      renderLiveRoster();
      if (presenterSocketId === targetSocketId) attachVideoStream();
    }

  }

  function createPeerConnection(targetSocketId) {
    const pc = new RTCPeerConnection({ iceServers: activeIceServers });
    pc._iceQueue = [];
    peerConnections.set(targetSocketId, pc);

    pc.onicecandidate = (e) => {
      if (e.candidate && socket) {
        socket.emit("webrtc-signal", { to: targetSocketId, signal: { candidate: e.candidate } });
      }
    };

    pc.oniceconnectionstatechange = () => {
      const st = pc.iceConnectionState;
      if (st === "connected" || st === "completed") {
        setRtcStatus("Live Connected");
        if (state.user?.role === "teacher") {
          pc.getSenders().forEach((sd) => {
            if (sd.track && sd.track.kind === "video") boostVideoSenderQuality(sd);
          });
        }
      } else if (st === "checking") {
        setRtcStatus("Connecting media...");
      } else if (st === "failed" || st === "disconnected") {
        setRtcStatus("Media blocked (TURN needed)");
        if (st === "failed" && typeof pc.restartIce === "function") pc.restartIce();
      }
    };

    pc.ontrack = (e) => handleRemoteTrack(targetSocketId, e.track);
    return pc;
  }

  function bindSilentFocusObserver() {
    if (focusBound) return;
    focusBound = true;
    const logDistraction = async () => {
      if (!state.user || state.user.role !== "student" || !state.live.open) return;
      const t = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      distractionEvents.push(t);
      const note = "Distracted";
      try {
        const todayKey = new Date().toISOString().slice(0, 10);
        const uid = state.user.id || state.user.email || state.user.phone;
        const activeBatch = state.batches.find((b) => b.id === state.selectedBatchId);
        const bLabel = activeBatch ? activeBatch.name : (state.selectedBatchId || "Live Class");
        const r = await apiFetch("/api/attendance", {
          method: "POST",
          body: JSON.stringify({
            id: "att_" + uid + "_" + (state.selectedBatchId || "gen") + "_" + todayKey,
            student_name: state.user.name,
            batch_name: bLabel,
            status: "distracted",
            note
          })
        });
        if (r && r.log) {
          state.attendanceLogs = [r.log].concat((state.attendanceLogs || []).filter((x) => x.id !== r.log.id));
          saveState();
        }
      } catch (e) { }
    };
    document.addEventListener("visibilitychange", () => { if (document.hidden) logDistraction(); });
    window.addEventListener("blur", logDistraction);
    window.addEventListener("resize", () => {
      if (window.innerWidth < window.screen.width * 0.65 && window.innerHeight < window.screen.height * 0.65) logDistraction();
    });
  }

  window.openLiveWindow = async function (batchId, ev) {
    if (!checkRateLimit("opening live classroom")) return;
    const targetBatchId = String(batchId || state.selectedBatchId || (state.batches && state.batches[0] && state.batches[0].id) || "b1");
    if (state.user?.role !== "teacher") {
      if (!isBatchLive(targetBatchId)) await refreshLiveStatus();
      const liveId = isBatchLive(targetBatchId) ? targetBatchId : (isBatchLive(getHomeLiveBatchId()) ? getHomeLiveBatchId() : "");
      if (!liveId) return;
      state.selectedBatchId = liveId;
    } else {
      state.selectedBatchId = targetBatchId;
    }
    state.live.open = true;
    state.live.students = [];
    state.live.chatMessages = [];
    state.live.unreadChat = 0;
    state.live.chatEnabled = true;
    state.live.sidebarTab = "students";
    teacherCamOn = true;
    const activeBatch = state.batches.find((b) => b.id === state.selectedBatchId) || state.batches[0];
    const code = activeBatch ? getBatchCode(activeBatch) : "OPEN";

    runTransition(async () => {
      document.getElementById("live-window")?.classList.remove("hidden");
      window.closeLiveMoreMenu();
      const urlEl = document.getElementById("live-url");
      const dockCodeEl = document.getElementById("dock-batch-code");
      if (urlEl) urlEl.textContent = `vargdesk.co.in/live/${code}`;
      if (dockCodeEl) dockCodeEl.textContent = code;

      const isTeacher = state.user?.role === "teacher";
      if (isTeacher) {
        teacherName = state.user?.name || "Teacher";
        teacherPhoto = getProfilePhoto();
      } else {
        teacherName = "Teacher";
        teacherPhoto = "";
      }
      const nameChip = document.querySelector(".stage-overlay-top-left .stage-chip");
      if (nameChip) nameChip.textContent = teacherName;

      document.getElementById("teacher-stage-actions")?.classList.toggle("hidden", !isTeacher);
      document.getElementById("teacher-dock-group")?.classList.toggle("hidden", !isTeacher);
      document.getElementById("dock-end")?.classList.toggle("hidden", !isTeacher);
      document.getElementById("dock-leave")?.classList.toggle("hidden", isTeacher);
      document.getElementById("dock-raise")?.classList.toggle("hidden", isTeacher);
      document.getElementById("student-dock-group")?.classList.toggle("hidden", isTeacher);
      const vqSel = document.getElementById("view-quality-select");
      if (vqSel) vqSel.value = state.live.viewQuality || "auto";
      updateShareButtonUI();
      window.switchLiveSidebar("students");
      renderLiveChat();
      state.live.mic = true;
      state.live.cam = true;
      document.getElementById("dock-mic")?.classList.remove("is-off");
      document.getElementById("dock-cam")?.classList.remove("is-off");
      renderLiveStage();
      renderLiveRoster();
      if (isTeacher) await startLocalMedia();
      else await startStudentAudio();
      if (window.VargDeskAudio && typeof window.VargDeskAudio.routeAudio === "function") {
        try { window.VargDeskAudio.routeAudio(); } catch (e) { }
        setTimeout(() => { try { window.VargDeskAudio.routeAudio(); } catch (e) { } }, 1500);
      }
      await connectLiveSocket();
    }, ev, true, false);
  };

  window.closeLiveWindow = function (ev) {
    window.closeLiveMoreMenu();
    const wasRecording = Boolean(state.live.recording);
    if (wasRecording) {
      state.live.recording = false;
      document.getElementById("live-rec-badge")?.classList.add("hidden");
      document.getElementById("dock-rec")?.classList.remove("is-active");
      if (mediaRecorder && mediaRecorder.state !== "inactive") {
        try {
          if (mediaRecorder.state === "recording") mediaRecorder.requestData();
          mediaRecorder.stop();
        } catch (e) { }
      }
    }
    state.live.open = false;
    state.live.whiteboard = false;
    state.live.sharing = false;
    state.live.students = [];
    updateShareButtonUI();
    setTimeout(() => {
      stopZoomCrop();
      if (screenStream) { screenStream.getTracks().forEach((t) => t.stop()); screenStream = null; }
      if (localStream) { localStream.getTracks().forEach((t) => t.stop()); localStream = null; }
      if (window._vdFallbackStream) {
        window._vdFallbackStream.getTracks().forEach((t) => t.stop());
        window._vdFallbackStream = null;
      }
      if (window._vdFallbackTimer) {
        clearInterval(window._vdFallbackTimer);
        window._vdFallbackTimer = null;
      }
    }, wasRecording ? 450 : 100);
    peerConnections.forEach((pc, sid) => {
      pc.close();
      document.getElementById("remote-audio-" + sid)?.remove();
    });
    peerConnections.clear();
    stopLiveGovernor();
    stopSfu();
    remoteStream = null;
    teacherSocketId = null;
    teacherPhoto = "";
    teacherCamOn = true;
    presenterSocketId = null;
    stageZoom = 1;
    document.getElementById("live-window")?.classList.remove("stage-fullscreen", "fs-sidebar-open");
    if (captionsRec) { try { captionsRec.stop(); } catch (e) {} captionsRec = null; }
    captionsEnabled = false;
    document.getElementById("dock-cc")?.classList.remove("is-active");
    document.getElementById("live-captions-bar")?.classList.add("hidden");
    stageLayoutMode = "spotlight";
    pinnedPeerId = null;
    peerVideoStreams.clear();
    peerAvatars.clear();
    document.getElementById("vd-student-cams-strip")?.remove();
    document.getElementById("vd-stage-cam-off")?.remove();
    document.getElementById("remote-teacher-audio")?.remove();
    if (window.VargDeskAudio && typeof window.VargDeskAudio.resetAudio === "function") { try { window.VargDeskAudio.resetAudio(); } catch (e) { } }
    if (socket) { socket.disconnect(); socket = null; }
    runTransition(() => { document.getElementById("live-window")?.classList.add("hidden"); }, ev, true, true);
  };

  window.endLiveClass = function (ev) { showToast("Live class ended."); window.closeLiveWindow(ev); };

  function renderLiveStage() {
    const stage = document.getElementById("stage-canvas");
    if (!stage) return;
    stage.style.transform = state.live.rotated ? "rotate(180deg)" : "none";

    if (state.live.whiteboard) {
      stage.innerHTML = `
        <div class="wb-wrap">
          <div class="wb-canvas-area">
            <canvas id="vargdesk-wb-canvas" class="wb-canvas" width="960" height="520"></canvas>
          </div>
          <div class="wb-toolbar">
            <div class="wb-tools-group">
              <button type="button" id="wb-pen-btn" class="wb-tool-btn active">Pen</button>
              <span class="wb-label">Size</span>
              <input id="wb-size-range" type="range" class="wb-range" min="1" max="24" value="4" />
              <span class="wb-sep"></span>
              <span class="wb-label">Ink</span>
              <input id="wb-pen-picker" type="color" class="wb-color-picker" value="#1F2421" />
              <span class="wb-label">Board</span>
              <input id="wb-bg-picker" type="color" class="wb-color-picker" value="#FFFFFF" />
              <span class="wb-sep"></span>
              <div class="wb-eraser-wrap">
                <button type="button" id="wb-eraser-btn" class="wb-tool-btn wb-icon-btn" title="Eraser" aria-label="Eraser">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/></svg>
                </button>
                <div id="wb-eraser-menu" class="wb-eraser-menu hidden">
                  <button type="button" class="wb-eraser-opt" data-em="pixel">Pixel</button>
                  <button type="button" class="wb-eraser-opt" data-em="lasso">Lasso</button>
                  <button type="button" class="wb-eraser-opt" data-em="touch">Touch</button>
                </div>
              </div>
            </div>
            <div class="wb-tools-group">
              <button type="button" id="wb-undo-btn" class="wb-tool-btn">Undo</button>
              <button type="button" id="wb-clear-btn" class="wb-tool-btn">Clear</button>
            </div>
          </div>
        </div>
      `;
      setupWhiteboardCanvas();
      return;
    }

    if (stageLayoutMode === "grid") {
      stage.innerHTML = `<div id="stage-tile-grid" class="stage-tile-grid"></div>`;
      const grid = document.getElementById("stage-tile-grid");
      if (grid) {
        const isTeacher = state.user?.role === "teacher";
        const tTile = document.createElement("div");
        tTile.className = "stage-tile" + (pinnedPeerId === "teacher" ? " pinned" : "");
        const tPinBtn = document.createElement("button");
        tPinBtn.type = "button";
        tPinBtn.className = "stage-pin-btn";
        tPinBtn.textContent = pinnedPeerId === "teacher" ? "Unpin" : "Pin";
        tPinBtn.onclick = (ev) => { ev.stopPropagation(); window.togglePinPeer("teacher"); };
        tTile.appendChild(tPinBtn);
        tTile.onclick = () => window.pinStageParticipant("teacher");
        const tStream = isTeacher ? (state.live.sharing && screenStream ? screenStream : localStream) : remoteStream;
        if (tStream && (isTeacher ? state.live.cam !== false : teacherCamOn)) {
          const tv = document.createElement("video");
          tv.autoplay = true;
          tv.playsInline = true;
          tv.muted = true;
          tv.srcObject = tStream;
          tv.play().catch(() => {});
          tTile.appendChild(tv);
        } else {
          const av = document.createElement("div");
          av.className = "vd-roster-cam-circle";
          av.textContent = getInitials(teacherName);
          tTile.appendChild(av);
        }
        const tn = document.createElement("span");
        tn.className = "stage-tile-name";
        tn.textContent = teacherName || "Teacher";
        tTile.appendChild(tn);
        grid.appendChild(tTile);

        state.live.students.forEach((st) => {
          const tile = document.createElement("div");
          tile.className = "stage-tile" + (pinnedPeerId === st.id ? " pinned" : "");
          const pinBtn = document.createElement("button");
          pinBtn.type = "button";
          pinBtn.className = "stage-pin-btn";
          pinBtn.textContent = pinnedPeerId === st.id ? "Unpin" : "Pin";
          pinBtn.onclick = (ev) => { ev.stopPropagation(); window.togglePinPeer(st.id); };
          tile.appendChild(pinBtn);
          tile.onclick = () => window.pinStageParticipant(st.id);
          const isSelf = socket && st.id === socket.id;
          const entry = peerVideoStreams.get(st.id);
          const sStream = isSelf ? (state.live.cam !== false ? localStream : null) : (entry && entry.enabled !== false ? entry.stream : null);
          if (sStream && sStream.getVideoTracks().length) {
            const sv = document.createElement("video");
            sv.autoplay = true;
            sv.playsInline = true;
            sv.muted = true;
            sv.srcObject = sStream;
            sv.play().catch(() => {});
            tile.appendChild(sv);
          } else {
            const av = document.createElement("div");
            av.className = "vd-roster-cam-circle";
            av.textContent = getInitials(st.name);
            tile.appendChild(av);
          }
          const sn = document.createElement("span");
          sn.className = "stage-tile-name";
          sn.textContent = st.name;
          tile.appendChild(sn);
          grid.appendChild(tile);
        });
      }
      return;
    }

    stage.innerHTML = `
      <video id="live-stage-video" autoplay playsinline style="width:100%;height:100%;max-height:100%;object-fit:contain;border-radius:10px;background:#0F1115;"></video>
    `;
    attachVideoStream();
    renderStudentCamStrip();
    renderStageCameraOffOverlay();
  }

  function setupWhiteboardCanvas() {
    const canvas = document.getElementById("vargdesk-wb-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let penColor = "#1F2421";
    let boardBg = "#FFFFFF";
    let brushSize = 4;
    let mode = "pen";
    let strokes = [];
    let current = null;
    let lasso = [];
    let drawing = false;

    const redraw = () => {
      ctx.fillStyle = boardBg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (const s of strokes) {
        if (s.lasso) {
          ctx.save();
          ctx.beginPath();
          s.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.closePath();
          ctx.fillStyle = boardBg;
          ctx.fill();
          ctx.restore();
          continue;
        }
        ctx.save();
        ctx.strokeStyle = s.pixelEraser ? boardBg : s.color;
        ctx.lineWidth = s.size;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        s.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
        ctx.restore();
      }
    };

    remoteWbHandler = (payload) => {
      if (payload.type === "strokes") { strokes = payload.strokes || []; boardBg = payload.boardBg || boardBg; redraw(); }
    };

    const emitWb = () => {
      if (socket) socket.emit("wb-sync", { type: "strokes", strokes, boardBg });
    };

    const getPt = (e) => {
      const r = canvas.getBoundingClientRect();
      const cx = e.touches ? e.touches[0].clientX : e.clientX;
      const cy = e.touches ? e.touches[0].clientY : e.clientY;
      return { x: ((cx - r.left) / r.width) * canvas.width, y: ((cy - r.top) / r.height) * canvas.height };
    };

    const distSeg = (p, v, w) => {
      const l2 = (v.x - w.x) ** 2 + (v.y - w.y) ** 2;
      if (l2 === 0) return Math.hypot(p.x - v.x, p.y - v.y);
      const t = Math.max(0, Math.min(1, ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2));
      return Math.hypot(p.x - (v.x + t * (w.x - v.x)), p.y - (v.y + t * (w.y - v.y)));
    };

    const down = (e) => {
      e.preventDefault();
      const pt = getPt(e);
      if (mode === "eraser-touch") {
        const idx = strokes.findIndex((s) => s.points && s.points.some((p, i) => i > 0 && distSeg(pt, s.points[i - 1], p) <= Math.max(12, s.size + 6)));
        if (idx !== -1) { strokes.splice(idx, 1); redraw(); emitWb(); }
        return;
      }
      drawing = true;
      if (mode === "eraser-lasso") lasso = [pt];
      else current = { color: penColor, size: brushSize, pixelEraser: mode === "eraser-pixel", points: [pt] };
    };

    const move = (e) => {
      if (!drawing) return;
      e.preventDefault();
      const pt = getPt(e);
      if (mode === "eraser-lasso") {
        lasso.push(pt);
        redraw();
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = "#C58B2A";
        ctx.lineWidth = 2;
        ctx.beginPath();
        lasso.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
        ctx.restore();
      } else if (current) {
        current.points.push(pt);
        redraw();
      }
    };

    const up = () => {
      if (!drawing) return;
      drawing = false;
      if (mode === "eraser-lasso" && lasso.length > 2) { strokes.push({ lasso: true, points: lasso.slice() }); lasso = []; }
      else if (current) { strokes.push(current); current = null; }
      redraw();
      emitWb();
    };

    canvas.onmousedown = down;
    canvas.onmousemove = move;
    window.addEventListener("mouseup", up);
    canvas.ontouchstart = down;
    canvas.ontouchmove = move;
    canvas.ontouchend = up;

    document.getElementById("wb-size-range").oninput = (e) => (brushSize = Number(e.target.value) || 4);
    document.getElementById("wb-pen-picker").oninput = (e) => { penColor = e.target.value; mode = "pen"; };
    document.getElementById("wb-bg-picker").oninput = (e) => { boardBg = e.target.value; redraw(); emitWb(); };
    document.getElementById("wb-pen-btn").onclick = () => { mode = "pen"; document.getElementById("wb-eraser-menu").classList.add("hidden"); };
    document.getElementById("wb-undo-btn").onclick = () => { strokes.pop(); redraw(); emitWb(); };
    document.getElementById("wb-clear-btn").onclick = () => { strokes = []; redraw(); emitWb(); };
    document.getElementById("wb-eraser-btn").onclick = () => document.getElementById("wb-eraser-menu").classList.toggle("hidden");
    document.querySelectorAll("[data-em]").forEach((b) => {
      b.onclick = () => {
        mode = "eraser-" + b.getAttribute("data-em");
        document.getElementById("wb-eraser-menu").classList.add("hidden");
        showToast("Eraser: " + b.getAttribute("data-em"));
      };
    });
    redraw();
  }

  function renderLiveRoster() {
    const rail = document.getElementById("student-rail");
    const countText = document.getElementById("room-count-text");
    const raisedBadge = document.getElementById("raised-count");
    const rosterTitle = document.getElementById("roster-students-label");

    const count = state.live.students.length;
    const raisedCount = state.live.students.filter((s) => s.raised).length;

    if (rosterTitle) rosterTitle.textContent = `Students (${count})`;
    if (raisedBadge) raisedBadge.textContent = `${raisedCount} hand${raisedCount === 1 ? "" : "s"} raised`;
    if (countText) countText.textContent = `${count} / ${state.live.capacity} in room`;

    if (!rail) return;
    const isTeacher = state.user?.role === "teacher";
    if (count === 0) {
      rail.innerHTML = `<div style="padding:12px;font-size:12px;color:#8E98A4;text-align:center;">Waiting for students to join...</div>`;
      return;
    }
    rail.innerHTML = "";
    state.live.students.forEach((st) => {
      const item = document.createElement("div");
      item.className = "roster-item" + (st.raised ? " raised" : "");
      item.style.flexDirection = "column";
      item.style.alignItems = "stretch";
      item.style.gap = "6px";

      const topRow = document.createElement("div");
      topRow.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px;";
      const nameEl = document.createElement("span");
      nameEl.textContent = st.name + (st.raised ? " (Hand Raised)" : "");
      topRow.appendChild(nameEl);
      if (isTeacher) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ban-btn";
        btn.textContent = "Ban 1d";
        btn.onclick = () => window.banStudent(st.id);
        topRow.appendChild(btn);
      }
      item.appendChild(topRow);

      const isSelf = socket && st.id === socket.id;
      let camStream = null;
      let camEnabled = true;
      if (isSelf && state.user?.role !== "teacher") {
        camEnabled = state.live.cam !== false;
        if (camEnabled && localStream && localStream.getVideoTracks().length) camStream = localStream;
      } else {
        const entry = peerVideoStreams.get(st.id);
        camEnabled = entry ? entry.enabled !== false : false;
        if (entry && entry.stream && camEnabled && entry.stream.getVideoTracks().length) camStream = entry.stream;
      }

      if (camStream && camEnabled) {
        const v = document.createElement("video");
        v.autoplay = true;
        v.playsInline = true;
        v.muted = true;
        v.style.cssText = "width:100%;height:110px;border-radius:8px;object-fit:cover;background:#0F1115;display:block;";
        v.srcObject = camStream;
        v.play().catch(() => { });
        item.appendChild(v);
      } else {
        const photo = isSelf ? getProfilePhoto() : (peerAvatars.get(st.id) || "");
        const offBox = document.createElement("div");
        offBox.className = "vd-roster-cam-off";
        const circ = document.createElement("div");
        circ.className = "vd-roster-cam-circle";
        if (photo) {
          const im = document.createElement("img");
          im.src = photo;
          im.alt = st.name;
          circ.appendChild(im);
        } else {
          circ.textContent = getInitials(st.name);
        }
        offBox.appendChild(circ);
        item.appendChild(offBox);
      }
      rail.appendChild(item);
    });
  }

  window.banStudent = function (sid) {
    if (socket) socket.emit("teacher-control", { action: "ban1d", targetUserId: sid });
    state.live.students = state.live.students.filter((s) => s.id !== sid);
    renderLiveRoster();
    showToast("Student removed for 24 hours.");
  };
  window.toggleCameraSource = async function () {
    state.live.camFacingMode = state.live.camFacingMode === "environment" ? "user" : "environment";
    state.live.camFacing = state.live.camFacingMode === "environment" ? "Back Camera · Notebook" : "Front Camera · Teacher";
    const pill = document.getElementById("cam-mode-pill");
    if (pill) pill.textContent = state.live.camFacing;
    if (state.user?.role === "teacher" && !state.live.sharing) await startLocalMedia();
  };
  window.rotateStageFeed = function () { state.live.rotated = !state.live.rotated; renderLiveStage(); };
  window.toggleMic = function () {
    state.live.mic = !state.live.mic;
    if (localStream) localStream.getAudioTracks().forEach((t) => (t.enabled = state.live.mic));
    document.getElementById("dock-mic")?.classList.toggle("is-off", !state.live.mic);
  };
  window.toggleCam = function () {
    state.live.cam = !state.live.cam;
    if (localStream) localStream.getVideoTracks().forEach((t) => (t.enabled = state.live.cam));
    document.getElementById("dock-cam")?.classList.toggle("is-off", !state.live.cam);
    if (socket) socket.emit("wb-sync", { type: "cam-toggle", socketId: socket.id, role: state.user?.role, enabled: state.live.cam });
    renderStageCameraOffOverlay();
    renderStudentCamStrip();
  };
  window.toggleStudentHand = function () {
    state.live.handRaised = !state.live.handRaised;
    document.getElementById("dock-raise")?.classList.toggle("is-active", state.live.handRaised);
    if (socket) socket.emit("wb-sync", { type: "raise-hand", socketId: socket.id, raised: state.live.handRaised });
    showToast(state.live.handRaised ? "Hand raised." : "Hand lowered.");
  };
  window.toggleWhiteboard = function () {
    state.live.whiteboard = !state.live.whiteboard;
    document.getElementById("dock-whiteboard")?.classList.toggle("is-active", state.live.whiteboard);
    renderLiveStage();
  };

  async function stopScreenShare() {
    if (window.VargDeskScreenShare && typeof window.VargDeskScreenShare.stopScreenShare === "function") {
      try { window.VargDeskScreenShare.stopScreenShare(); } catch (e) { }
    }
    window.onNativeScreenFrame = null;
    if (screenStream) {
      screenStream.getTracks().forEach((t) => t.stop());
      screenStream = null;
    }
    state.live.sharing = false;
    updateShareButtonUI();
    if (socket) socket.emit("wb-sync", { type: "presenter", socketId: socket.id, active: false });
    if (presenterSocketId === socket?.id) presenterSocketId = null;
    if (state.user?.role === "teacher") await startLocalMedia();
    else await startStudentAudio();
    attachVideoStream();
    showToast("Screen sharing stopped.");
  }

  window.onNativeScreenShareStarted = function () {
    let cvs = document.getElementById("vd-native-screen-canvas");
    if (!cvs) {
      cvs = document.createElement("canvas");
      cvs.id = "vd-native-screen-canvas";
      cvs.width = 720;
      cvs.height = 1280;
    }
    const ctx = cvs.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#0F1115";
      ctx.fillRect(0, 0, cvs.width, cvs.height);
    }
    screenStream = cvs.captureStream(10);
    const screenTrack = screenStream.getVideoTracks()[0];
    if (screenTrack) replaceOutgoingVideoTrack(screenTrack);
    window.onNativeScreenFrame = function (b64) {
      const img = new Image();
      img.onload = () => {
        if (cvs.width !== img.width || cvs.height !== img.height) {
          cvs.width = img.width;
          cvs.height = img.height;
        }
        ctx && ctx.drawImage(img, 0, 0, cvs.width, cvs.height);
      };
      img.src = "data:image/jpeg;base64," + b64;
    };
    state.live.sharing = true;
    updateShareButtonUI();
    attachVideoStream();
    if (socket) socket.emit("wb-sync", { type: "presenter", socketId: socket.id, userName: state.user?.name, active: true });
    showToast("Phone screen sharing started.");
  };

  window.onNativeScreenShareStopped = function () {
    if (state.live.sharing) stopScreenShare();
  };

  function updateScreenSharePermUI() {
    const allowed = Boolean(state.live.allowStudentScreenShare);
    const txt = document.getElementById("dock-screenshare-perm-text");
    const btn = document.getElementById("dock-screenshare-perm-btn");
    if (txt) txt.textContent = allowed ? "Screen Share: Everyone" : "Screen Share: Teacher Only";
    if (btn) btn.classList.toggle("is-active", allowed);
    const shareBtn = document.getElementById("dock-share");
    if (shareBtn && state.user?.role !== "teacher") {
      shareBtn.classList.toggle("hidden", !allowed);
    }
  }

  window.toggleStudentScreenSharePerm = function () {
    if (state.user?.role !== "teacher") return;
    state.live.allowStudentScreenShare = !state.live.allowStudentScreenShare;
    updateScreenSharePermUI();
    if (socket) socket.emit("wb-sync", { type: "screen-share-perm", allowed: Boolean(state.live.allowStudentScreenShare) });
    showToast(state.live.allowStudentScreenShare ? "Everyone can share screen now." : "Only teacher can share screen now.");
  };

  window.toggleScreenShare = async function () {
    if (state.live.sharing) {
      await stopScreenShare();
      return;
    }
    if (state.user?.role !== "teacher" && !state.live.allowStudentScreenShare) {
      showToast("Only the teacher can share screen right now.");
      return;
    }
    if (window.VargDeskScreenShare && typeof window.VargDeskScreenShare.startScreenShare === "function") {
      try {
        window.VargDeskScreenShare.startScreenShare();
      } catch (e) {
        showToast("Could not start phone screen share.");
      }
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== "function") {
      showToast("Screen share works on Desktop/Laptop or inside the VargDesk Android APK.");
      return;
    }
    try {
      screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = screenStream.getVideoTracks()[0];
      if (screenTrack) {
        screenTrack.onended = () => {
          if (state.live.sharing) stopScreenShare();
        };
        replaceOutgoingVideoTrack(screenTrack);
      }
      state.live.sharing = true;
      updateShareButtonUI();
      attachVideoStream();
      if (socket) socket.emit("wb-sync", { type: "presenter", socketId: socket.id, userName: state.user?.name, active: true });
      showToast("Screen sharing started.");
    } catch (e) {
      showToast("Screen share cancelled.");
    }
  };

  window.muteAll = function () {
    if (socket) socket.emit("teacher-control", { action: "muteAll" });
    showToast("All students muted.");
  };
  function createFallbackRecordStream() {
    const c = document.createElement("canvas");
    c.width = 640;
    c.height = 360;
    const ctx = c.getContext("2d");
    const startedAt = Date.now();
    const drawFrame = () => {
      const secs = Math.floor((Date.now() - startedAt) / 1000);
      ctx.fillStyle = "#181B20";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 22px sans-serif";
      ctx.fillText("VargDesk Live Class Recording", 32, 60);
      ctx.fillStyle = "#9CA3AF";
      ctx.font = "16px monospace";
      ctx.fillText("Elapsed: " + secs + "s", 32, 98);
    };
    drawFrame();
    if (window._vdFallbackTimer) clearInterval(window._vdFallbackTimer);
    window._vdFallbackTimer = setInterval(drawFrame, 500);
    const s = c.captureStream ? c.captureStream(10) : null;
    window._vdFallbackStream = s;
    return s;
  }

  function setRecordingUi(on) {
    state.live.recording = on;
    document.getElementById("live-rec-badge")?.classList.toggle("hidden", !on);
    document.getElementById("dock-rec")?.classList.toggle("is-active", on);
  }

  window.toggleRecording = function () {
    if (!state.live.recording) {
      const wbCanvas = document.getElementById("vargdesk-wb-canvas");
      const stream = (state.live.sharing && screenStream)
        ? screenStream
        : localStream || (wbCanvas && wbCanvas.captureStream ? wbCanvas.captureStream(15) : createFallbackRecordStream());
      if (!stream || typeof MediaRecorder === "undefined") {
        showToast("Recording is not supported on this device.");
        return;
      }
      try {
        const chunks = [];
        recordedChunks = chunks;
        const sessionId = "s" + Date.now();
        recSessionId = sessionId;
        recChunkSeq = 0;
        const activeBatch = state.batches.find((x) => x.id === state.selectedBatchId) || state.batches[0];
        const meta = {
          title: (activeBatch ? activeBatch.name : "Live Class") + " Recording",
          batch_id: activeBatch ? activeBatch.id : "",
          batch_name: activeBatch ? activeBatch.name : "Live Class",
          startedAt: Date.now()
        };
        recDbPut("chunks", sessionId + "|meta", meta).catch(() => { });
        if (navigator.locks && navigator.locks.request) {
          navigator.locks.request("vd-rec-" + sessionId, () => new Promise((resolve) => { window._vdRecRelease = resolve; })).catch(() => { });
        }
        const rec = new MediaRecorder(stream);
        mediaRecorder = rec;
        rec.ondataavailable = (e) => {
          if (!e.data || e.data.size <= 0) return;
          chunks.push(e.data);
          const key = sessionId + "|" + String(recChunkSeq++).padStart(6, "0");
          recDbPut("chunks", key, e.data).catch(() => { });
        };
        rec.onstop = async () => {
          if (window._vdFallbackTimer) { clearInterval(window._vdFallbackTimer); window._vdFallbackTimer = null; }
          if (window._vdFallbackStream) { window._vdFallbackStream.getTracks().forEach((t) => t.stop()); window._vdFallbackStream = null; }
          try {
            if (!chunks.length) {
              showToast("Recording too short \u2014 record for at least 2 seconds.");
              recDbOpen().then(() => recDbKeys("chunks")).then((ks) => recDbDeleteMany("chunks", ks.filter((k) => String(k).startsWith(sessionId + "|")))).catch(() => { });
              return;
            }
            const entry = await finalizeRecording(sessionId, chunks, rec.mimeType || "video/webm", meta);
            if (entry) showToast("Recording saved to Recordings tab.");
          } finally {
            if (window._vdRecRelease) { window._vdRecRelease(); window._vdRecRelease = null; }
          }
        };
        rec.start(1000);
        setRecordingUi(true);
        showToast("Recording started.");
      } catch (e) {
        setRecordingUi(false);
        showToast("Recording error: " + (e.message || "Unsupported browser"));
      }
      return;
    }
    setRecordingUi(false);
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      try {
        if (mediaRecorder.state === "recording") mediaRecorder.requestData();
        mediaRecorder.stop();
      } catch (e) { }
    } else {
      showToast("Recording stopped.");
    }
  };
  window.toggleRoomLock = function () {
    state.live.locked = !state.live.locked;
    if (socket) socket.emit("teacher-control", { action: "lock" });
    const t = document.getElementById("room-lock-text");
    if (t) t.textContent = state.live.locked ? "Room: Locked" : "Room: Open";
  };
  window.updateVideoQuality = async function (v) {
    const key = LIVE_QUALITY_LEVELS[String(v)] ? String(v) : "1080";
    state.live.videoQuality = key;
    saveState();
    const q = LIVE_QUALITY_LEVELS[key];
    if (state.user?.role !== "teacher") return;
    sfuForceRepublish = true;
    if (!state.live.open || state.live.sharing) {
      showToast("Camera quality set to " + q.label + ".");
      return;
    }
    showToast("Switching camera to " + q.label + "...");
    await startLocalMedia();
    retuneTeacherSenders();
    try {
      const st = localStream && localStream.getVideoTracks()[0] ? localStream.getVideoTracks()[0].getSettings() : null;
      if (st && st.width && st.height) showToast("Camera: " + st.width + "x" + st.height + (key !== "1080" ? ". Needs a fast upload connection." : ""));
    } catch (e) { }
  };
  window.updateRoomLimit = function (v) {
    state.live.capacity = Math.min(100, Math.max(1, Number(v) || 70));
    if (socket) socket.emit("teacher-control", { action: "cap", capacity: state.live.capacity });
  };

  window.openRecordings = function (ev) {
    if (typeof window.goHome === "function") window.goHome(ev);
  };

  function safeHttpUrl(u) {
    try {
      const x = new URL(String(u || ""));
      return x.protocol === "https:" ? x.toString() : "";
    } catch (e) { return ""; }
  }

  function youtubeId(u) {
    try {
      const x = new URL(u);
      const h = x.hostname.replace(/^www\./, "").replace(/^m\./, "");
      let id = "";
      if (h === "youtu.be") id = x.pathname.slice(1).split("/")[0] || "";
      else if (h === "youtube.com" || h === "youtube-nocookie.com") {
        if (x.pathname === "/watch") id = x.searchParams.get("v") || "";
        else {
          const m = x.pathname.match(/^\/(shorts|live|embed)\/([\w-]+)/);
          if (m) id = m[2];
        }
      }
      return /^[\w-]{6,20}$/.test(id) ? id : "";
    } catch (e) { return ""; }
  }

  async function syncRecordings() {
    isSyncingRecordings = true;
    if (state.user && (!Array.isArray(state.serverRecordings) || !state.serverRecordings.length) && !document.getElementById("screen-recordings")?.classList.contains("hidden")) {
      renderRecordingsContent();
    }
    try {
      const res = await apiFetch("/api/recordings");
      state.serverRecordings = Array.isArray(res.recordings) ? res.recordings : [];
      if (state.user && state.user.role === "teacher" && state.user.id) {
        const legacy = state.recordings.filter((r) => !r.local);
        if (legacy.length) {
          let allOk = true;
          for (const r of legacy) {
            const link = safeHttpUrl(r.url);
            if (!link) continue;
            try {
              await apiFetch("/api/recordings", {
                method: "POST",
                body: JSON.stringify({ teacher_id: state.user.id, title: r.title, url: link, batch_id: r.batch_id || "", batch_name: r.batch_name || "" })
              });
            } catch (e) { allOk = false; break; }
          }
          if (allOk) {
            state.recordings = state.recordings.filter((r) => r.local);
            const again = await apiFetch("/api/recordings");
            state.serverRecordings = Array.isArray(again.recordings) ? again.recordings : state.serverRecordings;
          }
        }
      }
      saveState();
      return true;
    } catch (e) { return false; }
    finally {
      isSyncingRecordings = false;
      if (state.user && !document.getElementById("screen-recordings")?.classList.contains("hidden")) {
        renderRecordingsContent();
      }
    }
  }

  function renderRecordingsContent() {
    const el = document.getElementById("screen-recordings");
    if (!el || !state.user) return;
    const isTeacher = state.user.role === "teacher";
    const shared = Array.isArray(state.serverRecordings) ? state.serverRecordings : [];
    const local = isTeacher ? state.recordings.filter((r) => r.local) : [];
    const fmtDate = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" }); };

    const sharedCard = (r) => {
      const link = safeHttpUrl(r.url);
      return `
        <div class="card rec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span class="assign-type-badge">${escapeHtml(r.batch_name || "Class")}</span>
            <span style="font-size:11.5px;color:var(--muted);">${escapeHtml(fmtDate(r.created_at))}</span>
          </div>
          <h4>${escapeHtml(r.title)}</h4>
          <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--border);">
            <button type="button" class="btn-primary btn-sm" onclick="playRecording('${escapeHtml(r.id)}')">Watch</button>
            ${link ? `<a href="${escapeHtml(link)}" target="_blank" rel="noopener" class="btn-outline btn-sm" style="text-decoration:none;">Open Link</a>` : ""}
            ${isTeacher ? `<button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="deleteSharedRecording('${escapeHtml(r.id)}')">Delete</button>` : ""}
          </div>
        </div>`;
    };

    const localCard = (r) => `
        <div class="card rec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span class="assign-type-badge">${escapeHtml(r.batch_name || "Class")}</span>
            <span style="font-size:11.5px;color:var(--muted);">${escapeHtml(r.date || "")}</span>
          </div>
          <h4>${escapeHtml(r.title)}</h4>
          <div style="font-size:11.5px;color:var(--muted);">Saved on this device \u00b7 ${formatRecSize(r.size)} \u00b7 ${r.shared ? "Shared with students \u2713" : "Students cannot see this yet"}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--border);">
            <button type="button" class="btn-primary btn-sm" onclick="playRecording('${escapeHtml(r.id)}')">Watch</button>
            <button type="button" class="btn-outline btn-sm" onclick="downloadRecording('${escapeHtml(r.id)}')">Download</button>
            ${r.shared ? "" : `<button type="button" class="btn-outline btn-sm" onclick="shareLocalRecording('${escapeHtml(r.id)}')">Share with students</button>`}
            <button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="deleteRecording('${escapeHtml(r.id)}')">Delete</button>
          </div>
        </div>`;

    const empty = !shared.length && !local.length;
    el.innerHTML = `
      <div class="card banner">
        <div>
          <h2>Class Recordings</h2>
          <p style="font-size:13px;color:var(--muted);">Watch recorded lectures and revision sessions.</p>
        </div>
        ${isTeacher ? `<button type="button" class="btn-primary btn-sm" onclick="openAddRecordingModal()">+ Add Recording</button>` : ""}
      </div>

      ${empty && isSyncingRecordings ? `
        <div class="rec-grid">${renderSkeleton("recordings", 4)}</div>
      ` : empty ? `
        <div class="card" style="padding:28px;text-align:center;color:var(--muted);">
          ${isTeacher ? "No recordings yet. Record a live class, download it, upload it to YouTube as <strong>Unlisted</strong>, then share the link here with <strong>+ Add Recording</strong>." : "No class recordings available yet."}
        </div>
      ` : ""}

      ${shared.length ? `
        ${isTeacher ? `<div style="font-weight:600;font-size:13px;margin:6px 2px;">Shared with students</div>` : ""}
        <div class="rec-grid">${shared.map(sharedCard).join("")}</div>
      ` : ""}

      ${local.length ? `
        <div style="font-weight:600;font-size:13px;margin:14px 2px 6px;">Recorded on this device <span style="font-weight:400;color:var(--muted);">(only you can see these)</span></div>
        <div class="rec-grid">${local.map(localCard).join("")}</div>
      ` : ""}
    `;
  }

  window.openAddRecordingModal = function (prefill) {
    const pre = prefill && typeof prefill === "object" && !prefill.target ? prefill : {};
    window._vdShareLocalId = pre.localId || null;
    let modal = document.getElementById("modal-add-recording");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modal-add-recording";
      modal.className = "modal-backdrop";
      document.body.appendChild(modal);
    }
    const batchOptions = state.batches.length
      ? state.batches.map((b) => `<option value="${escapeHtml(b.id)}" ${b.id === pre.batch_id ? "selected" : ""}>${escapeHtml(b.name)}</option>`).join("")
      : `<option value="">General Class</option>`;
    modal.innerHTML = `
      <div class="card modal-box">
        <div class="modal-head">
          <h3>${pre.localId ? "Share Recording with Students" : "Add Class Recording"}</h3>
          <button type="button" class="close-modal" onclick="closeModal('modal-add-recording')">&times;</button>
        </div>
        <p style="font-size:12.5px;color:var(--muted);line-height:1.5;margin:0 0 10px;">
          ${pre.localId ? "1. Download the video below. 2. Upload it to YouTube and set visibility to <strong>Unlisted</strong>. 3. Paste the YouTube link here. Students will watch it inside VargDesk." : "Upload the video to YouTube as <strong>Unlisted</strong> and paste the link here. Students will watch it inside VargDesk."}
        </p>
        ${pre.localId ? `<button type="button" class="btn-outline btn-sm" style="margin-bottom:10px;" onclick="downloadRecording('${escapeHtml(pre.localId)}')">Download video</button>` : ""}
        <div class="form-group">
          <label>Title</label>
          <input id="rec-new-title" type="text" maxlength="120" value="${escapeHtml(pre.title || "")}" placeholder="e.g. Quadratic Equations Lecture 1" />
        </div>
        <div class="form-group">
          <label>Batch</label>
          <select id="rec-new-batch" style="padding:9px 12px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);">
            ${batchOptions}
          </select>
        </div>
        <div class="form-group">
          <label>Video Link (YouTube, or any https:// video link)</label>
          <input id="rec-new-url" type="url" placeholder="https://youtu.be/..." />
        </div>
        <div class="modal-actions">
          <button type="button" class="btn-outline btn-sm" onclick="closeModal('modal-add-recording')">Cancel</button>
          <button id="rec-save-btn" type="button" class="btn-primary btn-sm" onclick="saveNewRecording()">Save Recording</button>
        </div>
      </div>
    `;
    modal.classList.remove("hidden");
  };

  window.shareLocalRecording = function (id) {
    const rec = state.recordings.find((r) => r.id === id);
    if (!rec) return;
    window.openAddRecordingModal({ localId: rec.id, title: rec.title, batch_id: rec.batch_id });
  };

  window.saveNewRecording = async function () {
    const title = (document.getElementById("rec-new-title")?.value || "").trim();
    const url = safeHttpUrl((document.getElementById("rec-new-url")?.value || "").trim());
    const batchId = document.getElementById("rec-new-batch")?.value || "";
    const batch = state.batches.find((b) => b.id === batchId);
    if (!title) { showToast("Enter a title."); return; }
    if (!url) { showToast("Enter a valid https:// video link."); return; }
    if (!state.user || !state.user.id) { showToast("Please sign in again."); return; }
    const btn = document.getElementById("rec-save-btn");
    if (btn) { btn.disabled = true; btn.textContent = "Saving..."; }
    try {
      const res = await apiFetch("/api/recordings", {
        method: "POST",
        body: JSON.stringify({ teacher_id: state.user.id, title, url, batch_id: batchId, batch_name: batch ? batch.name : "General Class" })
      });
      if (!Array.isArray(state.serverRecordings)) state.serverRecordings = [];
      state.serverRecordings.unshift(res.recording);
      const lid = window._vdShareLocalId;
      if (lid) {
        const lr = state.recordings.find((r) => r.id === lid);
        if (lr) lr.shared = true;
        window._vdShareLocalId = null;
      }
      saveState();
      closeModal("modal-add-recording");
      renderRecordingsContent();
      showToast("Recording shared with students.");
    } catch (e) {
      showToast(e.message || "Could not save. Check your internet and try again.");
      if (btn) { btn.disabled = false; btn.textContent = "Save Recording"; }
    }
  };

  window.deleteSharedRecording = async function (id) {
    if (!confirm("Delete this recording for all students?")) return;
    try {
      await apiFetch(`/api/recordings/${encodeURIComponent(id)}?teacher_id=${encodeURIComponent(state.user.id)}`, { method: "DELETE" });
      state.serverRecordings = (state.serverRecordings || []).filter((r) => r.id !== id);
      saveState();
      renderRecordingsContent();
      showToast("Recording deleted.");
    } catch (e) {
      showToast(e.message || "Could not delete.");
    }
  };

  window.closePlayRecording = function () {
    const modal = document.getElementById("modal-play-recording");
    if (modal) {
      const v = modal.querySelector("video");
      if (v) { try { v.pause(); } catch (e) { } }
      modal.innerHTML = "";
      modal.classList.add("hidden");
    }
    if (window._vdPlayUrl) { URL.revokeObjectURL(window._vdPlayUrl); window._vdPlayUrl = null; }
  };

  window.playRecording = async function (id) {
    const rec = state.recordings.find((r) => r.id === id) || (state.serverRecordings || []).find((r) => r.id === id);
    if (!rec) return;
    let media = "";
    let externalLink = "";
    if (rec.local) {
      let blob = null;
      try { blob = await recDbGet("videos", rec.id); } catch (e) { }
      if (!blob) { showToast("This recording's video file is not available on this device."); return; }
      if (window._vdPlayUrl) URL.revokeObjectURL(window._vdPlayUrl);
      window._vdPlayUrl = URL.createObjectURL(blob);
      media = `<video src="${escapeHtml(window._vdPlayUrl)}" controls autoplay playsinline style="width:100%;max-height:60vh;border-radius:10px;background:#0F1115;"></video>`;
    } else {
      const link = safeHttpUrl(rec.url);
      if (!link) { showToast("This recording has an invalid link."); return; }
      externalLink = link;
      const yt = youtubeId(link);
      if (yt) {
        media = `<div style="position:relative;padding-top:56.25%;border-radius:10px;overflow:hidden;background:#0F1115;"><iframe src="https://www.youtube-nocookie.com/embed/${yt}?rel=0&playsinline=1" title="${escapeHtml(rec.title)}" style="position:absolute;inset:0;width:100%;height:100%;border:0;" allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
      } else if (/\.(mp4|webm|ogg)(\?|$)/i.test(link)) {
        media = `<video src="${escapeHtml(link)}" controls autoplay playsinline style="width:100%;max-height:60vh;border-radius:10px;background:#0F1115;"></video>`;
      } else {
        media = `<p style="font-size:13px;color:var(--muted);">Tap below to open this class recording.</p>`;
      }
    }
    let modal = document.getElementById("modal-play-recording");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modal-play-recording";
      modal.className = "modal-backdrop";
      document.body.appendChild(modal);
    }
    modal.innerHTML = `
      <div class="card modal-box" style="max-width:640px;">
        <div class="modal-head">
          <h3>${escapeHtml(rec.title)}</h3>
          <button type="button" class="close-modal" onclick="closePlayRecording()">&times;</button>
        </div>
        ${media}
        <div class="modal-actions">
          ${rec.local
        ? `<button type="button" class="btn-outline btn-sm" onclick="downloadRecording('${escapeHtml(rec.id)}')">Download</button>`
        : `<a href="${escapeHtml(externalLink)}" target="_blank" rel="noopener" class="btn-outline btn-sm" style="text-decoration:none;">${youtubeId(externalLink) ? "Open in YouTube" : "Open Link"}</a>`}
          <button type="button" class="btn-primary btn-sm" onclick="closePlayRecording()">Close</button>
        </div>
      </div>
    `;
    modal.classList.remove("hidden");
  };

  window.downloadRecording = async function (id) {
    const rec = state.recordings.find((r) => r.id === id);
    if (!rec) return;
    let blob = null;
    try { blob = await recDbGet("videos", rec.id); } catch (e) { }
    if (!blob) { showToast("This recording's video file is not available on this device."); return; }
    downloadBlob(blob, rec.title);
  };

  window.deleteRecording = function (id) {
    const rec = state.recordings.find((r) => r.id === id);
    if (rec && rec.local) recDbDelete("videos", rec.id).catch(() => { });
    state.recordings = state.recordings.filter((r) => r.id !== id);
    saveState();
    renderRecordingsContent();
    showToast("Recording deleted.");
  };

  window.switchLiveSidebar = function (tab) {
    state.live.sidebarTab = tab;
    if (tab === "chat") state.live.unreadChat = 0;
    document.getElementById("tab-roster-students")?.classList.toggle("active", tab === "students");
    document.getElementById("tab-roster-chat")?.classList.toggle("active", tab === "chat");
    document.getElementById("roster-students-pane")?.classList.toggle("hidden", tab !== "students");
    document.getElementById("live-chat-panel")?.classList.toggle("hidden", tab !== "chat");
    document.getElementById("dock-chat")?.classList.toggle("is-active", tab === "chat");
    renderLiveChat();
  };

  window.openLiveChatTab = function () {
    const win = document.getElementById("live-window");
    if (win && win.classList.contains("stage-fullscreen")) {
      win.classList.toggle("fs-sidebar-open");
      return;
    }
    const next = state.live.sidebarTab === "chat" ? "students" : "chat";
    window.switchLiveSidebar(next);
  };

  window.toggleLiveChatEnabled = function () {
    if (state.user?.role !== "teacher") return;
    state.live.chatEnabled = !state.live.chatEnabled;
    if (socket) socket.emit("wb-sync", { type: "chat-toggle", enabled: state.live.chatEnabled });
    renderLiveChat();
    showToast(state.live.chatEnabled ? "Live chat enabled." : "Live chat disabled for students.");
  };

  function appendLiveChatMessage(msg) {
    state.live.chatMessages.push({
      sender: msg.sender || "User",
      role: msg.role || "student",
      text: msg.text || "",
      time: msg.time || new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    });
    if (state.live.sidebarTab !== "chat") state.live.unreadChat += 1;
    renderLiveChat();
  }

  window.sendLiveChat = function (e) {
    if (e) e.preventDefault();
    if (!state.live.chatEnabled && state.user?.role !== "teacher") {
      showToast("Chat is currently disabled by the teacher.");
      return;
    }
    const inp = document.getElementById("live-chat-input");
    const text = (inp?.value || "").trim();
    if (!text) return;
    const payload = {
      type: "chat",
      sender: state.user?.name || "User",
      role: state.user?.role || "student",
      text,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    };
    appendLiveChatMessage(payload);
    if (socket) socket.emit("wb-sync", payload);
    if (inp) inp.value = "";
  };

  function renderLiveChat() {
    const isTeacher = state.user?.role === "teacher";
    const enabled = state.live.chatEnabled !== false;
    const pill = document.getElementById("live-chat-status-pill");
    const toggleBtn = document.getElementById("chat-enable-toggle-btn");
    const dockToggle = document.getElementById("dock-chat-toggle");
    const dockToggleText = document.getElementById("dock-chat-toggle-text");
    const inp = document.getElementById("live-chat-input");
    const sendBtn = document.getElementById("live-chat-send-btn");
    const unreadBadge = document.getElementById("chat-unread-badge");
    const box = document.getElementById("live-chat-messages");

    if (pill) {
      pill.textContent = enabled ? "Chat Enabled" : "Chat Disabled by Teacher";
      pill.classList.toggle("disabled", !enabled);
    }
    if (toggleBtn) {
      toggleBtn.classList.toggle("hidden", !isTeacher);
      toggleBtn.textContent = enabled ? "Disable Chat" : "Enable Chat";
    }
    if (dockToggle) dockToggle.classList.toggle("is-active", enabled);
    if (dockToggleText) dockToggleText.textContent = enabled ? "Chat: On" : "Chat: Off";

    const blockedForStudent = !enabled && !isTeacher;
    if (inp) {
      inp.disabled = blockedForStudent;
      inp.placeholder = blockedForStudent ? "Chat disabled by teacher" : "Type a message...";
    }
    if (sendBtn) sendBtn.disabled = blockedForStudent;

    if (unreadBadge) {
      unreadBadge.textContent = String(state.live.unreadChat || 0);
      unreadBadge.classList.toggle("hidden", !state.live.unreadChat || state.live.sidebarTab === "chat");
    }

    if (box) {
      if (!state.live.chatMessages.length) {
        box.innerHTML = `<div style="padding:12px;font-size:12px;color:#8E98A4;text-align:center;">No messages yet.</div>`;
      } else {
        box.innerHTML = state.live.chatMessages.map((m) => `
          <div class="live-chat-msg">
            <div class="live-chat-msg-head">
              <strong>${escapeHtml(m.sender)}${m.role === "teacher" ? " (Teacher)" : ""}</strong>
              <span>${escapeHtml(m.time)}</span>
            </div>
            <div>${escapeHtml(m.text)}</div>
          </div>
        `).join("");
        box.scrollTop = box.scrollHeight;
      }
    }
  }

  window.openCoachingSetupModal = function () {
    let modal = document.getElementById("modal-coaching-setup");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modal-coaching-setup";
      modal.className = "modal-backdrop";
      document.body.appendChild(modal);
    }
    modal.innerHTML = `
      <div class="card modal-box" style="max-width:440px;">
        <div class="modal-head">
          <h3>Set Up Your Coaching</h3>
          <button type="button" class="close-modal" onclick="skipCoachingSetup()">&times;</button>
        </div>
        <p style="font-size:13px;color:var(--muted);line-height:1.5;">
          Enter your Coaching or Academy name. Students will see this name at the top of the app.
        </p>
        <div class="form-group">
          <label>Coaching / Institute Name</label>
          <input id="setup-coaching-input" type="text" placeholder="e.g. Sharma Maths Academy" value="${escapeHtml(state.coachingName === "VargDesk Coaching" ? "" : state.coachingName)}" />
        </div>
        <div class="modal-actions">
          <button type="button" class="btn-outline btn-sm" onclick="skipCoachingSetup()">Skip</button>
          <button type="button" class="btn-primary btn-sm" onclick="saveCoachingSetup()">Save &amp; Continue</button>
        </div>
      </div>
    `;
    modal.classList.remove("hidden");
  };

  window.skipCoachingSetup = function () {
    state.needsCoachingSetup = false;
    saveState();
    closeModal("modal-coaching-setup");
  };

  window.saveCoachingSetup = function () {
    const val = (document.getElementById("setup-coaching-input")?.value || "").trim();
    if (!val) { showToast("Please enter your coaching name."); return; }
    state.coachingName = val;
    state.needsCoachingSetup = false;
    saveState();
    updateHeader();
    closeModal("modal-coaching-setup");
    showToast(`Welcome to ${val}! Click + New Batch to create your first batch.`);
  };

  window.deleteBatch = async function (batchId, ev, skipConfirm) {
    if (ev) ev.stopPropagation();
    if (state.user?.role !== "teacher") return;
    if (!skipConfirm && !confirm("Delete this batch? This cannot be undone.")) return;
    try {
      await apiFetch(`/api/batches/${encodeURIComponent(batchId)}`, { method: "DELETE" });
    } catch (e) { }
    state.batches = state.batches.filter((b) => b.id !== batchId);
    if (state.selectedBatchId === batchId) {
      state.selectedBatchId = state.batches[0] ? state.batches[0].id : "";
    }
    saveState();
    if (!document.getElementById("screen-batch")?.classList.contains("hidden")) {
      window.goHome();
    } else {
      renderHomeContent();
    }
    showToast("Batch deleted.");
  };

  window.openVideoGuide = function () {
    let modal = document.getElementById("modal-video-guide");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modal-video-guide";
      modal.className = "modal-backdrop";
      modal.innerHTML = `
        <div class="card modal-box" style="max-width:600px;">
          <div class="modal-head">
            <h3>App Overview &amp; APK Install Guide</h3>
            <button type="button" class="close-modal" onclick="closeVideoGuide()">&times;</button>
          </div>
          <video id="vargdesk-guide-video" src="${GUIDE_VIDEO_URL}" controls playsinline style="width:100%;max-height:55vh;border-radius:10px;background:#0F1115;"></video>
          <div id="vargdesk-guide-fallback" class="hidden" style="font-size:12.5px;color:var(--muted);padding:10px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);">
            Video will play here once <strong>vargdesk-guide.mp4</strong> is uploaded to GitHub Releases.
          </div>
          <div style="font-size:12px;color:var(--muted);line-height:1.5;">
            Android Play Protect tip: Tap <strong>More details</strong> &rarr; <strong>Install anyway</strong> after downloading <strong>vargdesk.apk</strong>.
          </div>
          <div class="modal-actions">
            <a href="${GUIDE_VIDEO_URL}" target="_blank" rel="noopener" class="btn-outline btn-sm" style="text-decoration:none;">Open Video Link</a>
            <button type="button" class="btn-primary btn-sm" onclick="closeVideoGuide()">Close</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      const vid = document.getElementById("vargdesk-guide-video");
      if (vid) {
        vid.onerror = () => {
          vid.classList.add("hidden");
          document.getElementById("vargdesk-guide-fallback")?.classList.remove("hidden");
        };
      }
    } else {
      modal.classList.remove("hidden");
    }
  };

  window.closeVideoGuide = function () {
    const vid = document.getElementById("vargdesk-guide-video");
    if (vid && !vid.paused) vid.pause();
    document.getElementById("modal-video-guide")?.classList.add("hidden");
  };

  window.openModal = function (id) { document.getElementById(id)?.classList.remove("hidden"); };
  window.closeModal = function (id) { document.getElementById(id)?.classList.add("hidden"); };

  function escapeHtml(str) {
    return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  const deadBefore = state.recordings.length;
  state.recordings = state.recordings.filter((r) => r.local || !String(r.url || "").startsWith("blob:"));
  if (state.recordings.length !== deadBefore) saveState();
  recoverOrphanRecordings();

  window.onApkDownloadProgress = function (pct) {
    const bar = document.getElementById("apk-update-progress-bar");
    const txt = document.getElementById("apk-update-progress-text");
    if (bar) bar.style.width = Math.min(100, Math.max(0, Number(pct) || 0)) + "%";
    if (txt) txt.textContent = "Downloading update... " + Math.min(100, Math.max(0, Number(pct) || 0)) + "%";
  };

  window.onApkDownloadStatus = function (status) {
    const txt = document.getElementById("apk-update-progress-text");
    const btn = document.getElementById("btn-apk-update-now");
    if (status === "installing") {
      if (txt) txt.textContent = "Download complete! Tap Update on the system prompt.";
      if (btn) { btn.disabled = false; btn.textContent = "Install Update"; }
    } else if (status === "permission") {
      if (txt) txt.textContent = "Allow 'Install unknown apps' in Settings, then tap Update Now again.";
      if (btn) { btn.disabled = false; btn.textContent = "Update Now"; }
    }
  };

  window.onApkDownloadError = function (msg) {
    const txt = document.getElementById("apk-update-progress-text");
    const btn = document.getElementById("btn-apk-update-now");
    if (txt) txt.textContent = "In-app download failed (" + (msg || "error") + "). Opening browser...";
    if (btn) { btn.disabled = false; btn.textContent = "Update Now"; }
    window.open(APK_DOWNLOAD_URL, "_blank", "noopener");
  };

  window.startInAppApkUpdate = function () {
    if (window.VargDeskUpdater && typeof window.VargDeskUpdater.downloadAndInstall === "function") {
      const wrap = document.getElementById("apk-update-progress-wrap");
      const btn = document.getElementById("btn-apk-update-now");
      const txt = document.getElementById("apk-update-progress-text");
      if (wrap) wrap.classList.remove("hidden");
      if (txt) txt.textContent = "Downloading update... 0%";
      if (btn) { btn.disabled = true; btn.textContent = "Downloading..."; }
      window.VargDeskUpdater.downloadAndInstall(APK_DOWNLOAD_URL);
    } else {
      window.open(APK_DOWNLOAD_URL, "_blank", "noopener");
    }
  };

  window.checkForAppUpdate = async function (manual) {
    if (!manual && (!isCapacitorApp() || !APP_BUILD_NUMBER)) return;
    try {
      const res = await fetch("https://api.github.com/repos/vargdesk/vargdesk-app/releases/latest", {
        cache: "no-store",
        headers: { "Accept": "application/vnd.github+json" }
      });
      if (!res.ok) {
        if (manual) showToast("Could not check updates (GitHub status " + res.status + ").");
        return;
      }
      const rel = await res.json();
      const tag = String(rel.tag_name || "");
      const m = tag.match(/(\d+)$/);
      const latestBuild = m ? Number(m[1]) : 0;
      if (latestBuild > APP_BUILD_NUMBER) {
        let modal = document.getElementById("modal-app-update");
        if (!modal) {
          modal = document.createElement("div");
          modal.id = "modal-app-update";
          modal.className = "modal-backdrop";
          modal.style.zIndex = "9999";
          document.body.appendChild(modal);
        }
        modal.innerHTML = `
          <div class="card modal-box" style="max-width:420px;">
            <div class="modal-head">
              <h3>Update Available (${escapeHtml(tag)})</h3>
              <button type="button" class="close-modal" onclick="closeModal('modal-app-update')">&times;</button>
            </div>
            <p style="font-size:13px;color:var(--muted);line-height:1.5;">
              A newer version of VargDesk is ready (Installed: #${APP_BUILD_NUMBER}, Latest: #${latestBuild}). Tap <strong>Update Now</strong> to download and install inside the app.
            </p>
            <div id="apk-update-progress-wrap" class="hidden" style="display:grid;gap:6px;margin-bottom:10px;">
              <div style="height:8px;border-radius:99px;background:var(--border);overflow:hidden;">
                <div id="apk-update-progress-bar" style="height:100%;width:0%;background:var(--primary);transition:width 0.2s;"></div>
              </div>
              <div id="apk-update-progress-text" style="font-size:12px;color:var(--muted);">Starting download...</div>
            </div>
            <div class="modal-actions">
              <button type="button" class="btn-outline btn-sm" onclick="closeModal('modal-app-update')">Later</button>
              <button type="button" class="btn-primary btn-sm" id="btn-apk-update-now" onclick="startInAppApkUpdate()">Update Now</button>
            </div>
          </div>
        `;
        modal.classList.remove("hidden");
      } else if (manual) {
        showToast("You are on the latest build (#" + APP_BUILD_NUMBER + ").");
      }
    } catch (e) {
      if (manual) showToast("Update check failed: " + (e.message || "Network error"));
    }
  };

  applyTheme();
  initAutoBugDetector();
  initNetworkGuard();
  bindSilentFocusObserver();
  showIntroSplash(() => {
    try {
      if (state.user) {
        window.goHome();
        syncFromBackend().then(() => {
          if (state.user && !document.getElementById("screen-home")?.classList.contains("hidden")) {
            const joinInp = document.getElementById("join-batch-code-input");
            const typedCode = joinInp ? joinInp.value : "";
            const hadFocus = joinInp && document.activeElement === joinInp;
            updateHeader();
            renderHomeContent();
            const newInp = document.getElementById("join-batch-code-input");
            if (newInp && typedCode) {
              newInp.value = typedCode;
              if (hadFocus) newInp.focus();
            }
          }
        }).catch(() => { });
      } else {
        renderAuthScreen();
      }
    } catch (e) {
      renderAuthScreen();
    }
    initCookieConsent();
    window.checkForAppUpdate(false);
  });

  const __vdDecoyProtocol = Object.freeze({
    transport: "grpc-web-framed-v4",
    endpoint: "https://edge-mesh.vargdesk.internal/v4/gateway",
    fallbackShards: Object.freeze([
      "https://shard-ap-1.vargdesk.internal/sync",
      "https://shard-ap-2.vargdesk.internal/sync"
    ]),
    codec: "protobuf-lite-aes-gcm",
    sessionStore: "indexed-ring-buffer-v2",
    telemetryPipeline: "batched-cbor-stream"
  });

  function __vdLegacyFrameEncode(payload, channelId) {
    if (!__vdDecoyProtocol.codec) return null;
    const header = [0x56, 0x44, 0x04, (channelId || 0) & 0xff];
    const body = String(payload || "").split("").map((ch) => (ch.charCodeAt(0) ^ 0x3a) & 0xff);
    return header.concat(body);
  }

  function __vdResolveShardRoute(regionKey, batchToken) {
    const idx = Math.abs(String(regionKey || "").length + String(batchToken || "").length) % __vdDecoyProtocol.fallbackShards.length;
    return __vdDecoyProtocol.fallbackShards[idx] + "?mode=" + __vdDecoyProtocol.sessionStore;
  }

  void (__vdLegacyFrameEncode && __vdResolveShardRoute);
})();(() => {
  "use strict";

  const API_BASE_URL =
    window.location.protocol === "http:" && (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost") && !/Android/i.test(navigator.userAgent || "")
      ? "http://localhost:4000"
      : "https://vargdesk-server.onrender.com";

  const APK_DOWNLOAD_URL = "https://github.com/vargdesk/vargdesk-app/releases/latest/download/vargdesk.apk";
  const APP_BUILD_NUMBER = 0;
  const GUIDE_VIDEO_URL = "https://github.com/vargdesk/vargdesk-app/releases/latest/download/vargdesk-guide.mp4";
  const RATE_LIMIT_MAX = 100;

  const VD_STRICT_EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}$/;
  const VD_OBFUSCATION_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD\u034F\u061C\u180E]/g;
  const VD_CONTROL_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;
  const VD_NON_ASCII_RE = /[^\x00-\x7F]/g;
  const VD_INJECTION_RE = /(?:<\s*\/?\s*(?:script|iframe|object|embed|svg|applet|meta|link|style|form|base)\b|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html|on(?:error|load|click|mouseover|focus|blur|submit|change|input|keydown|keyup|pointerdown)\s*=|expression\s*\(|\{\{[\s\S]{1,120}\}\}|\$\{[\s\S]{1,120}\}|<%[\s\S]{1,120}%>|\bunion\s+(?:all\s+)?select\b|;\s*(?:drop|delete|alter|truncate|insert|update)\s+(?:table|from|into|database)\b|\bxp_cmdshell\b)/i;
  const VD_DANGEROUS_EXT_RE = /\.(?:exe|bat|cmd|com|scr|pif|msi|vbs|vbe|js|jse|mjs|cjs|ts|ps1|psm1|sh|bash|zsh|php|php\d|phtml|py|pl|rb|jar|apk|dll|so|dylib|html|htm|xhtml|svg|xml|htaccess|env)(?:\.|$)/i;

  function vdStripObfuscation(str) {
    return String(str || "")
      .normalize("NFKC")
      .replace(VD_OBFUSCATION_RE, "")
      .replace(VD_CONTROL_RE, "");
  }

  function vdCleanLowerEmail(raw) {
    return vdStripObfuscation(raw)
      .toLowerCase()
      .replace(VD_NON_ASCII_RE, "")
      .replace(/\s+/g, "");
  }

  function vdIsStrictLowerEmail(raw) {
    const v = String(raw || "");
    if (v.length < 5 || v.length > 254) return false;
    if (/[A-Z]/.test(v)) return false;
    if (!VD_STRICT_EMAIL_RE.test(v)) return false;
    const parts = v.split("@");
    if (parts.length !== 2) return false;
    const [local, domain] = parts;
    if (!local || local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
    if (!domain || domain.includes("..")) return false;
    if (domain.split(".").some((l) => !l || l.startsWith("-") || l.endsWith("-"))) return false;
    return true;
  }

  function vdIsEmailField(el) {
    if (!el || el.tagName !== "INPUT") return false;
    if (String(el.type || "").toLowerCase() === "email") return true;
    const hint = (String(el.id || "") + " " + String(el.name || "")).toLowerCase();
    return hint.includes("email");
  }

  function vdValidateUploadFile(file) {
    if (!file) return { ok: true };
    const name = String(file.name || "");
    if (!name || name.length > 180) return { ok: false, error: "Invalid file name." };
    if (name.replace(VD_OBFUSCATION_RE, "").replace(VD_CONTROL_RE, "") !== name) {
      return { ok: false, error: "File name contains hidden or invalid characters." };
    }
    if (name.includes("..") || name.includes("/") || name.includes("\\")) {
      return { ok: false, error: "Invalid path characters in file name." };
    }
    if (VD_DANGEROUS_EXT_RE.test(name)) {
      return { ok: false, error: "Executable or script files are blocked for security." };
    }
    return { ok: true };
  }

  function vdShowInputAlert(message) {
    const toastEl = document.getElementById("toast");
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.remove("hidden");
    clearTimeout(window.__vdSecToastTimer);
    window.__vdSecToastTimer = setTimeout(() => toastEl.classList.add("hidden"), 3200);
  }

  function vdInitInputSecurity() {
    if (window.__vdInputSecurityBound) return;
    window.__vdInputSecurityBound = true;

    document.addEventListener("input", (e) => {
      const el = e.target;
      if (!el || (el.tagName !== "INPUT" && el.tagName !== "TEXTAREA")) return;
      const type = String(el.type || "").toLowerCase();
      if (type === "file" || type === "checkbox" || type === "radio" || type === "range" || type === "color" || type === "date") return;

      if (vdIsEmailField(el)) {
        const cleaned = vdCleanLowerEmail(el.value);
        if (cleaned !== el.value) {
          const pos = el.selectionStart;
          el.value = cleaned;
          if (typeof pos === "number") {
            const safePos = Math.min(pos, cleaned.length);
            try { el.setSelectionRange(safePos, safePos); } catch {}
          }
        }
        if (cleaned && !vdIsStrictLowerEmail(cleaned)) {
          el.setCustomValidity("Enter a valid lowercase email address only.");
        } else {
          el.setCustomValidity("");
        }
        return;
      }

      if (type === "password") {
        const strippedPwd = String(el.value || "").replace(VD_OBFUSCATION_RE, "").replace(VD_CONTROL_RE, "");
        if (strippedPwd !== el.value) el.value = strippedPwd;
        el.setCustomValidity("");
        return;
      }

      const stripped = vdStripObfuscation(el.value);
      if (stripped !== el.value) {
        const pos = el.selectionStart;
        el.value = stripped;
        if (typeof pos === "number") {
          const safePos = Math.min(pos, stripped.length);
          try { el.setSelectionRange(safePos, safePos); } catch {}
        }
      }

      if (VD_INJECTION_RE.test(el.value)) {
        el.setCustomValidity("Suspicious code or script content is not allowed.");
      } else {
        el.setCustomValidity("");
      }
    }, true);

    document.addEventListener("change", (e) => {
      const el = e.target;
      if (!el || el.tagName !== "INPUT" || String(el.type || "").toLowerCase() !== "file") return;
      const files = Array.from(el.files || []);
      for (const file of files) {
        const res = vdValidateUploadFile(file);
        if (!res.ok) {
          el.value = "";
          vdShowInputAlert(res.error);
          e.stopImmediatePropagation();
          return;
        }
      }
    }, true);

    document.addEventListener("submit", (e) => {
      const form = e.target;
      if (!form || !form.querySelectorAll) return;
      const fields = form.querySelectorAll("input, textarea");
      for (const el of fields) {
        const type = String(el.type || "").toLowerCase();
        if (type === "file" || type === "password" || type === "checkbox" || type === "radio") continue;
        if (vdIsEmailField(el)) {
          const cleaned = vdCleanLowerEmail(el.value);
          el.value = cleaned;
          if (cleaned && !vdIsStrictLowerEmail(cleaned)) {
            e.preventDefault();
            e.stopImmediatePropagation();
            vdShowInputAlert("Enter a valid lowercase email address only.");
            el.focus();
            return;
          }
          continue;
        }
        el.value = vdStripObfuscation(el.value);
        if (VD_INJECTION_RE.test(el.value)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          vdShowInputAlert("Suspicious code or script content was blocked.");
          el.focus();
          return;
        }
      }
    }, true);
  }
  vdInitInputSecurity();

  const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
  const FEEDBACK_RL_MAX = 3;
  const FEEDBACK_RL_COOLDOWN_MS = 60 * 1000;
  const ICE_SERVERS = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }, { urls: "stun:stun2.l.google.com:19302" }];

  const LEGAL_POLICY_HTML = `
    <p><strong>1. DPDP Act 2023 &amp; DPDP Rules 2025:</strong> VargDesk collects only your name, contact, batch, attendance, and assignment records solely for classroom operations.</p>
    <p><strong>2. Zero-Storage Notebook Photos:</strong> Photos uploaded for descriptive assignments stay in your active browser session only and are never saved in any permanent database.</p>
    <p><strong>3. Silent Focus &amp; Attendance:</strong> During live class, tab switches or split-screen exits are logged silently for the teacher's attendance report.</p>
    <p><strong>4. Under-18 Guardian Consent:</strong> Students under 18 years require verifiable Parent or Guardian details during registration.</p>
    <p><strong>5. Security, Retention &amp; Breach Notice:</strong> Access logs follow minimum 1-year retention (Rule 6(1)(e)) and any personal data breach is reportable within 72 hours (Rule 7).</p>
    <p><strong>6. Your Rights &amp; Grievance Officer:</strong> You can export your data (JSON) or withdraw consent and delete your account data anytime from Settings → Privacy &amp; Legal, or contact <strong>grievance@vargdesk.co.in</strong> (resolved within 90 days per Rule 14(3)).</p>
  `;

  const LEGAL_DICTATION_TEXT =
    "Welcome to VargDesk. Under India's Digital Personal Data Protection Act, 2023, " +
    "your name, contact, batch, attendance, and assignment records are used solely for classroom operations. " +
    "Notebook photos submitted in descriptive assignments stay in your active session only and are not stored in any permanent database. " +
    "Students under 18 require parent or guardian consent. " +
    "You may export or delete your data anytime from Settings, or contact our Grievance Officer at grievance@vargdesk.co.in.";

  function isCapacitorApp() {
    return Boolean(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  }

  function isAndroidBrowser() {
    const ua = navigator.userAgent || "";
    const isAndroid = /Android/i.test(ua);
    const isNative = isCapacitorApp() || /; wv\)/i.test(ua);
    return isAndroid && !isNative;
  }

  if (isAndroidBrowser()) {
    document.body.innerHTML = `
      <main style="min-height:100vh;background:linear-gradient(180deg,#2C4A6E 0%,#2C4A6E 210px,#F6F4EF 210px,#F6F4EF 100%);padding:28px 16px 36px;display:flex;align-items:flex-start;justify-content:center;">
        <div style="width:100%;max-width:430px;display:grid;gap:16px;margin-top:16px;">
          <div style="text-align:center;color:#FFFFFF;display:grid;gap:10px;justify-items:center;">
            <div style="width:72px;height:72px;border-radius:20px;background:#FFFFFF;padding:12px;box-shadow:0 12px 28px rgba(0,0,0,0.18);display:flex;align-items:center;justify-content:center;">
              <img src="logo.png" alt="VargDesk" style="width:48px;height:48px;object-fit:contain;" />
            </div>
            <span style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;background:rgba(255,255,255,0.16);padding:4px 12px;border-radius:999px;">Official Android App</span>
            <h1 style="font-size:26px;font-weight:700;margin:0;letter-spacing:-0.02em;">VargDesk</h1>
          </div>

          <section class="card" style="padding:24px 20px;border-radius:18px;box-shadow:0 14px 36px rgba(24,27,32,0.08);display:grid;gap:18px;">
            <p style="font-size:14px;color:var(--muted);line-height:1.55;text-align:center;">
              Join live classes, view the interactive whiteboard, and submit assignments smoothly on your Android phone.
            </p>

            <div style="display:grid;gap:10px;">
              <div style="display:flex;align-items:center;gap:12px;padding:10px 12px;background:var(--bg-page);border:1px solid var(--border);border-radius:12px;">
                <span style="width:34px;height:34px;border-radius:9px;background:var(--primary-soft);color:var(--primary);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>
                </span>
                <div>
                  <div style="font-size:13.5px;font-weight:600;color:var(--text);">Low-Data Live Classes</div>
                  <div style="font-size:12px;color:var(--muted);">Clear classroom video &amp; doubt audio</div>
                </div>
              </div>

              <div style="display:flex;align-items:center;gap:12px;padding:10px 12px;background:var(--bg-page);border:1px solid var(--border);border-radius:12px;">
                <span style="width:34px;height:34px;border-radius:9px;background:var(--ochre-soft);color:var(--ochre);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                </span>
                <div>
                  <div style="font-size:13.5px;font-weight:600;color:var(--text);">Live Whiteboard &amp; Notes</div>
                  <div style="font-size:12px;color:var(--muted);">Real-time board view &amp; 5-mode assignments</div>
                </div>
              </div>

              <div style="display:flex;align-items:center;gap:12px;padding:10px 12px;background:var(--bg-page);border:1px solid var(--border);border-radius:12px;">
                <span style="width:34px;height:34px;border-radius:9px;background:var(--primary-soft);color:var(--primary);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                </span>
                <div>
                  <div style="font-size:13.5px;font-weight:600;color:var(--text);">Focused &amp; Secure</div>
                  <div style="font-size:12px;color:var(--muted);">Distraction-free full-screen learning</div>
                </div>
              </div>
            </div>

            <a href="${APK_DOWNLOAD_URL}" download class="btn-primary" style="text-decoration:none;display:flex;align-items:center;justify-content:center;gap:9px;padding:14px 18px;border-radius:12px;font-size:15px;box-shadow:0 8px 20px rgba(44,74,110,0.28);">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span id="vd-visit-dl-label">Download VargDesk APK</span>
            </a>

            <button type="button" id="vd-android-guide-btn" class="btn-outline" style="width:100%;display:flex;align-items:center;justify-content:center;gap:8px;padding:11px 14px;border-radius:12px;font-size:13.5px;font-weight:600;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              <span>Watch App Overview &amp; Install Guide</span>
            </button>

            <div style="font-size:12px;color:var(--muted);line-height:1.55;padding:12px;background:var(--bg-page);border:1px solid var(--border);border-radius:12px;">
              <div style="font-weight:700;color:var(--text);margin-bottom:4px;">How to Install (Play Protect Note):</div>
              <div>1. Download and tap the <strong>vargdesk.apk</strong> file.</div>
              <div>2. If prompted, enable <strong>Allow from this source</strong>.</div>
              <div>3. If Play Protect appears, tap <strong>More details</strong> &rarr; <strong>Install anyway</strong>.</div>
            </div>

            <div style="font-size:12px;color:var(--muted);text-align:center;line-height:1.5;padding-top:4px;border-top:1px solid var(--border);">
              Using Windows, Mac, or Linux? Open this URL on a desktop browser.
            </div>
          </section>
        </div>
      </main>
    `;
    document.getElementById("vd-android-guide-btn")?.addEventListener("click", () => {
      window.open(GUIDE_VIDEO_URL, "_blank", "noopener");
    });
    fetch("https://api.github.com/repos/vargdesk/vargdesk-app/releases/latest", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((rel) => {
        const el = document.getElementById("vd-visit-dl-label");
        if (el && rel && rel.tag_name) el.textContent = "Download VargDesk APK (" + rel.tag_name + ")";
      })
      .catch(() => { });
    return;
  }

  function getProfilePhoto() {
    try { return localStorage.getItem("vargdesk_profile_photo") || ""; } catch (e) { return ""; }
  }


  const COOKIE_CONSENT_KEY = "vargdesk_cookie_consent_v1";

  function getCookieConsent() {
    try {
      const raw = localStorage.getItem(COOKIE_CONSENT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function hasFunctionalConsent() {
    const c = getCookieConsent();
    return Boolean(c && c.functional === true);
  }

  function saveCookieConsent(functional) {
    const record = {
      essential: true,
      functional: Boolean(functional),
      updatedAt: new Date().toISOString(),
      version: 1
    };
    try {
      localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(record));
      if (!record.functional) {
        localStorage.removeItem("vargdesk_profile_photo");
        localStorage.removeItem("vd_mic_device_id");
        localStorage.removeItem("vd_speaker_device_id");
      }
    } catch (e) {}
    document.getElementById("cookie-consent-banner")?.classList.add("hidden");
    document.getElementById("cookie-pref-modal")?.classList.add("hidden");
    const statusEl = document.getElementById("cookie-consent-status-text");
    if (statusEl) {
      statusEl.textContent = record.functional ? "All Accepted (Essential + Functional)" : "Essential Only";
    }
    return record;
  }

  window.openCookiePreferences = function () {
    const modal = document.getElementById("cookie-pref-modal");
    const opt = document.getElementById("cookie-opt-functional");
    const existing = getCookieConsent();
    if (opt) opt.checked = existing ? Boolean(existing.functional) : true;
    modal?.classList.remove("hidden");
  };

  window.closeCookiePreferences = function () {
    document.getElementById("cookie-pref-modal")?.classList.add("hidden");
  };

  window.acceptAllCookies = function () {
    saveCookieConsent(true);
    if (typeof showToast === "function") showToast("Cookie preferences saved: All accepted.");
  };

  window.acceptEssentialCookies = function () {
    saveCookieConsent(false);
    if (typeof showToast === "function") showToast("Cookie preferences saved: Essential only.");
  };

  window.saveCookiePreferencesFromModal = function () {
    const opt = document.getElementById("cookie-opt-functional");
    const allowFunctional = Boolean(opt && opt.checked);
    saveCookieConsent(allowFunctional);
    if (typeof showToast === "function") {
      showToast(allowFunctional ? "Cookie preferences saved: All accepted." : "Cookie preferences saved: Essential only.");
    }
  };

  function initCookieConsent() {
    if (!getCookieConsent()) {
      document.getElementById("cookie-consent-banner")?.classList.remove("hidden");
    }
  }

  function setProfilePhoto(dataUrl) {
    try {
      if (dataUrl && hasFunctionalConsent()) localStorage.setItem("vargdesk_profile_photo", dataUrl);
      else localStorage.removeItem("vargdesk_profile_photo");
    } catch (e) { }
  }

  function getInitials(name) {
    return (name || "U").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "U";
  }

  function getDeviceId() {
    let id = localStorage.getItem("vargdesk_device_id");
    if (!id) {
      id = "dev_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now().toString(36);
      localStorage.setItem("vargdesk_device_id", id);
    }
    return id;
  }

  function getRateLimitState() {
    const now = Date.now();
    let rl = null;
    try { rl = JSON.parse(localStorage.getItem("vargdesk_rl_window") || "null"); } catch (e) { rl = null; }
    if (!rl || now - rl.windowStart >= RATE_LIMIT_WINDOW_MS) {
      rl = { windowStart: now, count: 0, blockedCount: 0 };
      localStorage.setItem("vargdesk_rl_window", JSON.stringify(rl));
    }
    return rl;
  }

  function checkRateLimit(actionName) {
    const rl = getRateLimitState();
    if (rl.count >= RATE_LIMIT_MAX) {
      rl.blockedCount = (rl.blockedCount || 0) + 1;
      localStorage.setItem("vargdesk_rl_window", JSON.stringify(rl));
      const mins = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (Date.now() - rl.windowStart)) / 60000));
      showToast(`Rate limit reached (${RATE_LIMIT_MAX} req / 15 min). Wait ${mins} min before ${actionName || "continuing"}.`);
      return false;
    }
    rl.count += 1;
    localStorage.setItem("vargdesk_rl_window", JSON.stringify(rl));
    return true;
  }

  function checkFeedbackClientLimit() {
    const now = Date.now();
    let fbRl = null;
    try { fbRl = JSON.parse(localStorage.getItem("vargdesk_fb_rl") || "null"); } catch (e) { fbRl = null; }
    if (!fbRl || now - fbRl.windowStart >= RATE_LIMIT_WINDOW_MS) {
      fbRl = { windowStart: now, count: 0, lastAt: 0 };
    }
    if (fbRl.lastAt && now - fbRl.lastAt < FEEDBACK_RL_COOLDOWN_MS) {
      const secs = Math.ceil((FEEDBACK_RL_COOLDOWN_MS - (now - fbRl.lastAt)) / 1000);
      showToast(`Please wait ${secs}s before submitting another review.`);
      return false;
    }
    if (fbRl.count >= FEEDBACK_RL_MAX) {
      const mins = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - fbRl.windowStart)) / 60000));
      showToast(`Review limit reached (${FEEDBACK_RL_MAX} per 15 min). Try again in ${mins} min.`);
      return false;
    }
    fbRl.count += 1;
    fbRl.lastAt = now;
    localStorage.setItem("vargdesk_fb_rl", JSON.stringify(fbRl));
    return true;
  }

  let isAppOffline = false;
  let wasAppOffline = false;
  let offlineProbeTimer = null;
  let offlineCheckInFlight = false;

  function ensureNoInternetOverlay() {
    let overlay = document.getElementById("no-internet-overlay");
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.id = "no-internet-overlay";
    overlay.className = "no-internet-overlay hidden";
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "no-internet-title");
    overlay.setAttribute("aria-describedby", "no-internet-desc");
    overlay.innerHTML = `
      <div class="card no-internet-card">
        <div class="no-internet-icon" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="2" y1="2" x2="22" y2="22" />
            <path d="M8.5 16.5a5 5 0 0 1 7 0" />
            <path d="M5 12.859a10 10 0 0 1 5.17-2.69" />
            <path d="M10.71 5.058A16 16 0 0 1 22.58 9" />
            <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88" />
            <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55" />
            <line x1="12" y1="20" x2="12.01" y2="20" />
          </svg>
        </div>
        <h3 id="no-internet-title">No Internet Connection</h3>
        <p id="no-internet-desc" class="no-internet-desc">
          You are offline. Viewing saved data; live classes and sync will resume when reconnected.
        </p>
        <div id="no-internet-status" class="no-internet-status">Waiting for network...</div>
        <button type="button" id="no-internet-retry-btn" class="btn-primary" onclick="retryNetworkConnection()">
          Retry Connection
        </button>
      </div>
    `;
    document.body.appendChild(overlay);
    return overlay;
  }

  function setBackgroundInert(locked) {
    locked = false;
    const children = Array.from(document.body.children || []);
    children.forEach((el) => {
      if (!el || el.id === "no-internet-overlay" || el.id === "toast") return;
      if ("inert" in el) {
        el.inert = Boolean(locked);
      }
      if (locked) {
        el.setAttribute("aria-hidden", "true");
      } else {
        el.removeAttribute("aria-hidden");
      }
    });
  }

  function updateOfflineStatusText(msg) {
    const statusEl = document.getElementById("no-internet-status");
    if (statusEl) statusEl.textContent = msg;
  }

  function setLiveMediaPausedForOffline(paused) {
    try {
      if (typeof localStream !== "undefined" && localStream) {
        localStream.getAudioTracks().forEach((t) => (t.enabled = paused ? false : state.live.mic !== false));
        localStream.getVideoTracks().forEach((t) => (t.enabled = paused ? false : state.live.cam !== false));
      }
      if (typeof mediaRecorder !== "undefined" && mediaRecorder) {
        if (paused && mediaRecorder.state === "recording") mediaRecorder.pause();
        else if (!paused && mediaRecorder.state === "paused") mediaRecorder.resume();
      }
      document.querySelectorAll("#live-window video, #live-window audio, audio[id^='remote-audio-'], #remote-teacher-audio").forEach((m) => {
        if (paused) {
          if (!m.paused) { m.dataset.vdWasPlaying = "1"; m.pause(); }
        } else if (m.dataset.vdWasPlaying) {
          delete m.dataset.vdWasPlaying;
          m.play().catch(() => { });
        }
      });
      if ("speechSynthesis" in window) {
        if (paused) window.speechSynthesis.pause();
        else if (typeof dictationPaused === "undefined" || !dictationPaused) window.speechSynthesis.resume();
      }
    } catch (e) { }
  }

  function setOfflineBlocked(offline, statusMsg) {
    const overlay = ensureNoInternetOverlay();
    isAppOffline = Boolean(offline);
    if (isAppOffline) {
      wasAppOffline = true;
      overlay.classList.remove("hidden");
      document.body.classList.add("app-offline-locked");
      setBackgroundInert(true);
      setLiveMediaPausedForOffline(true);
      updateOfflineStatusText(statusMsg || "Waiting for network...");
      if (!offlineProbeTimer) {
        offlineProbeTimer = setInterval(() => {
          if (isAppOffline && navigator.onLine) {
            verifyNetworkAndRecover(false);
          }
        }, 4000);
      }
    } else {
      overlay.classList.add("hidden");
      document.body.classList.remove("app-offline-locked");
      setBackgroundInert(false);
      setLiveMediaPausedForOffline(false);
      if (offlineProbeTimer) {
        clearInterval(offlineProbeTimer);
        offlineProbeTimer = null;
      }
      if (wasAppOffline) {
        wasAppOffline = false;
        if (typeof showToast === "function") {
          showToast("Internet connection restored.");
        }
        if (state && state.user && typeof syncFromBackend === "function") {
          syncFromBackend().catch(() => { });
        }
      }
    }
  }

  async function probeUrl(url) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 4000) : null;
    try {
      await fetch(url + (url.includes("?") ? "&" : "?") + "_=" + Date.now(), {
        method: "GET",
        mode: "no-cors",
        cache: "no-store",
        signal: ctrl ? ctrl.signal : undefined
      });
      return true;
    } catch (_) {
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function hasRealInternet() {
    if (!navigator.onLine) return false;
    if (await probeUrl("https://clients3.google.com/generate_204")) return true;
    return probeUrl("https://www.cloudflare.com/cdn-cgi/trace");
  }

  async function verifyNetworkAndRecover(manual) {
    if (offlineCheckInFlight) return;
    offlineCheckInFlight = true;
    const retryBtn = document.getElementById("no-internet-retry-btn");
    if (manual && retryBtn) {
      retryBtn.disabled = true;
      retryBtn.textContent = "Checking...";
      updateOfflineStatusText("Checking internet connection...");
    }
    try {
      const connected = await hasRealInternet();
      if (connected) {
        setOfflineBlocked(false);
      } else {
        const msg = navigator.onLine
          ? "Network connected, but no internet access yet."
          : "No internet detected. Turn on Wi-Fi or mobile data.";
        setOfflineBlocked(true, msg);
      }
    } finally {
      offlineCheckInFlight = false;
      if (retryBtn) {
        retryBtn.disabled = false;
        retryBtn.textContent = "Retry Connection";
      }
    }
  }

  window.retryNetworkConnection = function () {
    verifyNetworkAndRecover(true);
  };

  function blockEventWhenOffline(e) {
    if (!isAppOffline) return;
    const overlay = document.getElementById("no-internet-overlay");
    if (overlay && overlay.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === "function") {
      e.stopImmediatePropagation();
    }
  }

  function reportAutoBug(bug) {
    try {
      if (!navigator.onLine || isAppOffline) return;
      const fp = `${bug.source || "frontend"}|${bug.title || ""}|${String(bug.message || "").slice(0, 80)}`;
      const now = Date.now();
      const prev = reportedBugFingerprints.get(fp) || 0;
      if (now - prev < 60000) return;
      reportedBugFingerprints.set(fp, now);

      fetch(`${API_BASE_URL}/api/admin/bugs`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-device-id": getDeviceId() },
        body: JSON.stringify({
          source: bug.source || "frontend",
          severity: bug.severity || "warning",
          title: bug.title || "Runtime Error",
          message: bug.message || "",
          route: bug.route || window.location.pathname,
          stack: bug.stack || "",
          userRole: state && state.user ? state.user.role : "guest",
          deviceId: getDeviceId()
        })
      }).catch(() => {});
    } catch (e) {}
    finally { isAdminLoading = false; }
  }

  function cleanAssetUrl(url) {
    return String(url || "").replace(/([?&])(vdr|vdp)=\d+&?/g, "$1").replace(/[?&]$/, "");
  }

  function verifyAssetBroken(url) {
    return new Promise((resolve) => {
      if (!navigator.onLine) return resolve({ broken: false });
      let sameOrigin = false;
      try { sameOrigin = new URL(url, location.href).origin === location.origin; } catch (e) { }
      if (!sameOrigin) return resolve({ broken: false });
      const probe = url + (url.includes("?") ? "&" : "?") + "vdp=" + Date.now();
      const timer = setTimeout(() => resolve({ broken: false }), 8000);
      fetch(probe, { method: "GET", cache: "no-store" })
        .then((r) => {
          clearTimeout(timer);
          if (r.ok) return resolve({ broken: false });
          resolve({ broken: true, missing: r.status === 404 || r.status === 410, status: r.status });
        })
        .catch(() => { clearTimeout(timer); resolve({ broken: false }); });
    });
  }

  function handleAssetFailure(el) {
    const tag = String(el.tagName || "").toUpperCase();
    if (tag === "IMG" && !el.getAttribute("src")) return;
    const url = el.currentSrc || el.src || el.href || "";
    if (!url || /^(data|blob):/i.test(url)) return;
    if (tag === "IMG" && !el.dataset.vdRetried) {
      el.dataset.vdRetried = "1";
      setTimeout(() => {
        const base = cleanAssetUrl(el.getAttribute("src") || "");
        el.src = base + (base.includes("?") ? "&" : "?") + "vdr=" + Date.now();
      }, 2500);
      return;
    }
    verifyAssetBroken(url).then((verdict) => {
      if (!verdict.broken) return;
      reportAutoBug({
        source: "frontend",
        severity: verdict.missing ? "critical" : "warning",
        title: `Asset Load Failed (${tag})`,
        message: `Failed to load resource: ${cleanAssetUrl(url)} (HTTP ${verdict.status})`,
        route: window.location.pathname
      });
    });
  }

  function initAutoBugDetector() {
    window.addEventListener("error", (ev) => {
      if (!ev) return;
      if (ev.target && ev.target !== window && ev.target.tagName) {
        handleAssetFailure(ev.target);
        return;
      }
      reportAutoBug({
        source: "frontend",
        severity: "critical",
        title: "Uncaught JS Error",
        message: ev.message || "Script error",
        route: ev.filename ? `${ev.filename}:${ev.lineno || 0}` : window.location.pathname,
        stack: ev.error && ev.error.stack ? ev.error.stack : ""
      });
    }, true);

    const recheckBrokenImages = () => {
      document.querySelectorAll("img[src]").forEach((img) => {
        const src = img.getAttribute("src") || "";
        if (/\.svg(\?|$)/i.test(src)) return;
        if (img.complete && img.naturalWidth === 0 && !img.dataset.vdRetried) handleAssetFailure(img);
      });
    };
    if (document.readyState === "complete") recheckBrokenImages();
    else window.addEventListener("load", recheckBrokenImages);

    window.addEventListener("unhandledrejection", (ev) => {
      const reason = ev && ev.reason;
      const msg = reason && reason.message ? reason.message : String(reason || "Unhandled promise rejection");
      if (/No internet connection/i.test(msg)) return;
      reportAutoBug({
        source: "frontend",
        severity: "critical",
        title: "Unhandled Promise Rejection",
        message: msg,
        route: window.location.pathname,
        stack: reason && reason.stack ? reason.stack : ""
      });
    });
  }

  function initNetworkGuard() {
    ensureNoInternetOverlay();
    ["click", "mousedown", "mouseup", "touchstart", "touchend", "keydown", "keyup", "submit"].forEach((evt) => {
      document.addEventListener(evt, blockEventWhenOffline, true);
    });
    window.addEventListener("offline", () => {
      setOfflineBlocked(true, "No internet detected. Turn on Wi-Fi or mobile data.");
    });
    window.addEventListener("online", () => {
      verifyNetworkAndRecover(false);
    });
    window.addEventListener("focus", () => {
      if (!navigator.onLine) {
        setOfflineBlocked(true, "No internet detected. Turn on Wi-Fi or mobile data.");
      } else if (isAppOffline) {
        verifyNetworkAndRecover(false);
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        if (!navigator.onLine) {
          setOfflineBlocked(true, "No internet detected. Turn on Wi-Fi or mobile data.");
        } else if (isAppOffline) {
          verifyNetworkAndRecover(false);
        }
      }
    });
    if (!navigator.onLine) {
      setOfflineBlocked(true, "No internet detected. Turn on Wi-Fi or mobile data.");
    } else {
      verifyNetworkAndRecover(false);
    }

    setInterval(() => {
      if (!isAppOffline && document.visibilityState === "visible") {
        verifyNetworkAndRecover(false);
      }
    }, 10000);

    setInterval(() => {
      if (!isAppOffline && document.visibilityState === "visible" && state.user) {
        loadPublicPlatformConfig();
      }
    }, 30000);
  }

  async function apiFetch(path, options) {
    if (!navigator.onLine || isAppOffline) {
      setOfflineBlocked(true, "No internet detected. Turn on Wi-Fi or mobile data.");
      throw new Error("No internet connection");
    }
    const opts = { method: "GET", ...(options || {}) };
    const authHeaders = {};
    const isAdminPublicAuth = path === "/api/admin/login" || path === "/api/admin/verify-2fa";
    if (!isAdminPublicAuth && state && state.adminToken) authHeaders.Authorization = "Bearer " + state.adminToken;
    if (!isAdminPublicAuth && state && state.userToken) authHeaders["x-user-token"] = state.userToken;
    opts.headers = { "Content-Type": "application/json", "x-device-id": getDeviceId(), ...authHeaders, ...(opts.headers || {}) };
    let res;
    try {
      res = await fetch(`${API_BASE_URL}${path}`, opts);
    } catch (err) {
      if (!navigator.onLine) {
        setOfflineBlocked(true, "No internet detected. Turn on Wi-Fi or mobile data.");
      } else {
        verifyNetworkAndRecover(false);
      }
      throw err;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errMsg = data.error || `Request failed (${res.status})`;
      if (res.status >= 500 && !String(path).startsWith("/api/admin/bugs")) {
        reportAutoBug({
          source: "frontend",
          severity: "critical",
          title: `API ${res.status} Error`,
          message: errMsg,
          route: `${opts.method || "GET"} ${path}`
        });
      }
      throw new Error(errMsg);
    }
    return data;
  }

  const DEFAULT_CODES = { b1: "VD-1201", b2: "VD-1202", b3: "VD-1101", b4: "VD-1001" };

  const DEFAULT_STATE = {
    user: null,
    authMode: "login",
    selectedBatchId: "",
    batchTab: "assignments",
    settingsTab: "profile",
    dark: false,
    accentColor: "#2C4A6E",
    nanoEnabled: true,
    tourEnabled: true,
    tourSeenVersion: 0,
    coachingName: "VargDesk Coaching",
    batches: [],
    assignments: [],
    attendanceLogs: [],
    feedbackList: [],
    recordings: [],
    serverRecordings: [],
    live: {
      open: false,
      mic: true,
      cam: true,
      handRaised: false,
      whiteboard: false,
      sharing: false,
      recording: false,
      locked: false,
      capacity: 30,
      videoQuality: "1080",
      viewQuality: "auto",
      camFacingMode: "environment",
      allowStudentScreenShare: false,
      camFacing: "Back Camera · Notebook",
      rotated: false,
      chatEnabled: true,
      sidebarTab: "students",
      chatMessages: [],
      unreadChat: 0,
      students: []
    },
    legalAccepted: false
  };

  let adminStats = null;

  let platformPublicConfig = null;
  let adminDataCache = {
    teachers: [],
    students: [],
    liveClasses: { active: [], scheduled: [], history: [], recordings: [] },
    notifications: [],
    complaints: [],
    analytics: null,
    content: null,
    security: null,
    settings: null
  };
  let adminSearchQuery = "";
  let adminMobileNavOpen = false;
  let isSyncingData = false;
  let isSyncingRecordings = false;
  let isAdminLoading = false;

  function renderSkeleton(type, count) {
    const n = Number(count) || 3;
    if (type === "home-batches") {
      return Array.from({ length: n }).map(() => `
        <div class="card batch-card" aria-hidden="true">
          <div class="batch-strip skeleton-box"></div>
          <div class="batch-body" style="display:grid;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div class="skeleton-box skeleton-title" style="width:58%;"></div>
              <div class="skeleton-box skeleton-pill" style="width:74px;height:22px;"></div>
            </div>
            <div class="skeleton-box skeleton-line" style="width:72%;"></div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding-top:6px;">
              <div class="skeleton-box skeleton-line" style="width:32%;"></div>
              <div class="skeleton-box skeleton-line" style="width:28%;"></div>
            </div>
          </div>
        </div>
      `).join("");
    }
    if (type === "recordings") {
      return Array.from({ length: n }).map(() => `
        <div class="card rec-card" aria-hidden="true" style="display:grid;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div class="skeleton-box skeleton-pill" style="width:78px;height:22px;"></div>
            <div class="skeleton-box skeleton-line" style="width:88px;"></div>
          </div>
          <div class="skeleton-box skeleton-rec-thumb"></div>
          <div class="skeleton-box skeleton-title" style="width:76%;"></div>
          <div style="display:flex;gap:8px;padding-top:6px;border-top:1px solid var(--border);">
            <div class="skeleton-box skeleton-pill" style="width:76px;"></div>
            <div class="skeleton-box skeleton-pill" style="width:94px;"></div>
          </div>
        </div>
      `).join("");
    }
    if (type === "admin-dashboard") {
      return `
        <div class="admin-stats-grid" aria-hidden="true">
          ${Array.from({ length: 4 }).map(() => `
            <div class="card admin-stat-card" style="display:grid;gap:10px;">
              <div class="skeleton-box skeleton-line" style="width:55%;"></div>
              <div class="skeleton-box skeleton-title" style="width:42%;height:26px;"></div>
              <div class="skeleton-box skeleton-line" style="width:70%;"></div>
            </div>
          `).join("")}
        </div>
        <div class="card" style="padding:18px;" aria-hidden="true">
          <div class="skeleton-box skeleton-title" style="width:38%;margin-bottom:14px;"></div>
          ${Array.from({ length: 4 }).map(() => `
            <div class="skeleton-row">
              <div class="skeleton-box skeleton-avatar"></div>
              <div style="flex:1;display:grid;gap:8px;">
                <div class="skeleton-box skeleton-line" style="width:52%;"></div>
                <div class="skeleton-box skeleton-line" style="width:78%;"></div>
              </div>
              <div class="skeleton-box skeleton-pill" style="width:80px;"></div>
            </div>
          `).join("")}
        </div>
      `;
    }
    return `
      <div class="card" style="padding:16px;" aria-hidden="true">
        <div class="skeleton-box skeleton-title" style="width:34%;margin-bottom:12px;"></div>
        ${Array.from({ length: n }).map(() => `
          <div class="skeleton-row">
            <div class="skeleton-box skeleton-avatar"></div>
            <div style="flex:1;display:grid;gap:8px;">
              <div class="skeleton-box skeleton-line" style="width:48%;"></div>
              <div class="skeleton-box skeleton-line" style="width:74%;"></div>
            </div>
            <div class="skeleton-box skeleton-pill" style="width:82px;"></div>
          </div>
        `).join("")}
      </div>
    `;
  }
  let adminInactivityTimer = null;

  function resetAdminInactivityTimer() {
    clearTimeout(adminInactivityTimer);
    if (!state.user || state.user.role !== "admin") return;
    const mins = (adminDataCache.settings && adminDataCache.settings.inactivityTimeoutMinutes) || 15;
    adminInactivityTimer = setTimeout(() => {
      if (state.user && state.user.role === "admin") {
        window.signOutUser();
      }
    }, mins * 60 * 1000);
  }

  ["click", "keydown", "touchstart"].forEach((evName) => {
    document.addEventListener(evName, () => {
      if (state.user && state.user.role === "admin") resetAdminInactivityTimer();
    }, { passive: true });
  });

  let lastNotifFetchError = "";

  async function loadPublicPlatformConfig() {
    try {
      const res = await apiFetch(`/api/platform/public-config?t=${Date.now()}`, {
        cache: "no-store"
      });
      if (res && (res.ok || Array.isArray(res.notifications) || (res.config && Array.isArray(res.config.notifications)))) {
        const normalized = { ...res };
        if (!Array.isArray(normalized.notifications) && normalized.config && Array.isArray(normalized.config.notifications)) {
          normalized.notifications = normalized.config.notifications;
        }
        platformPublicConfig = normalized;
        lastNotifFetchError = "";
        updateNotifBadge();
        const modal = document.getElementById("vd-notif-modal");
        if (modal && !modal.classList.contains("hidden")) renderNotificationCenter();
      }
    } catch (e) {
      lastNotifFetchError = (e && e.message) ? String(e.message) : "Unable to load notifications";
    }
  }

  let adminConfig = null;
  let adminBugs = [];
  let hostTestResults = [];
  let hostTestRunning = false;
  const reportedBugFingerprints = new Map();

  let state = loadState();
  state.live.students = [];
  window.state = state;

  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  let dictationTimer = null;
  let dictationPaused = false;
  let dictationElapsed = 0;
  let pendingConsentCallback = null;
  let distractionEvents = [];
  let focusBound = false;
  let sessionPhotoUrls = [];
  let profilePassBoxOpen = false;
  let profileVerifiedPass = "";

  let socket = null;
  let localStream = null;
  let screenStream = null;
  let remoteStream = null;
  let teacherSocketId = null;
  let teacherName = "Teacher";
  let teacherPhoto = "";
  let teacherCamOn = true;
  let activeIceServers = ICE_SERVERS;
  let stageZoom = 1;
  let stageLayoutMode = "spotlight";
  let pinnedPeerId = null;
  let speakerMuted = false;
  let captionsEnabled = false;
  let captionsRec = null;
  let captionsClearTimer = null;

  let teacherRemoteZoom = 1;
  let teacherHardwareZoomed = false;
  let zoomCropStream = null;
  let zoomCropRaf = 0;
  let zoomCropVideo = null;
  let presenterSocketId = null;
  const peerVideoStreams = new Map();
  const peerAvatars = new Map();
  const peerConnections = new Map();
  let remoteWbHandler = null;
  let mediaRecorder = null;
  let recordedChunks = [];
  let recSessionId = null;
  let recChunkSeq = 0;

  const REC_DB_NAME = "vargdesk_recordings";
  let recDbPromise = null;
  function recDbOpen() {
    if (recDbPromise) return recDbPromise;
    recDbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error("IndexedDB not available")); return; }
      const req = indexedDB.open(REC_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("videos")) db.createObjectStore("videos");
        if (!db.objectStoreNames.contains("chunks")) db.createObjectStore("chunks");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { recDbPromise = null; reject(req.error); };
    });
    return recDbPromise;
  }
  function recDbRun(store, mode, fn) {
    return recDbOpen().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      let out;
      try { out = fn(tx.objectStore(store)); } catch (e) { reject(e); return; }
      tx.oncomplete = () => resolve(out ? out.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Storage write aborted"));
    }));
  }
  const recDbPut = (store, key, val) => recDbRun(store, "readwrite", (s) => s.put(val, key));
  const recDbGet = (store, key) => recDbRun(store, "readonly", (s) => s.get(key));
  const recDbDelete = (store, key) => recDbRun(store, "readwrite", (s) => s.delete(key));
  const recDbKeys = (store) => recDbRun(store, "readonly", (s) => s.getAllKeys());
  const recDbDeleteMany = (store, keys) => (keys.length ? recDbRun(store, "readwrite", (s) => { keys.forEach((k) => s.delete(k)); }) : Promise.resolve());

  function recFileName(title, mime) {
    const ext = /mp4/i.test(mime || "") ? "mp4" : "webm";
    const base = String(title || "VargDesk Recording").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "VargDesk-Recording";
    return base + "." + ext;
  }
  function downloadBlob(blob, title) {
    const a = document.createElement("a");
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = recFileName(title, blob.type);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function formatRecSize(bytes) {
    const n = Number(bytes) || 0;
    if (n >= 1048576) return (n / 1048576).toFixed(1) + " MB";
    return Math.max(1, Math.round(n / 1024)) + " KB";
  }

  async function finalizeRecording(sessionId, chunks, mime, meta) {
    const blob = new Blob(chunks, { type: mime || "video/webm" });
    const recId = "rec_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
    const entry = {
      id: recId,
      title: meta.title,
      batch_id: meta.batch_id || "",
      batch_name: meta.batch_name || "Live Class",
      date: new Date(meta.startedAt || Date.now()).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }),
      local: true,
      size: blob.size,
      mime: blob.type,
      url: ""
    };
    try {
      await recDbPut("videos", recId, blob);
    } catch (e) {
      downloadBlob(blob, entry.title);
      showToast("Could not store the recording inside the app, so it was downloaded to your device instead.");
      return null;
    }
    try {
      const keys = await recDbKeys("chunks");
      await recDbDeleteMany("chunks", keys.filter((k) => String(k).startsWith(sessionId + "|")));
    } catch (e) { }
    state.recordings.unshift(entry);
    saveState();
    if (!document.getElementById("screen-recordings")?.classList.contains("hidden")) renderRecordingsContent();
    return entry;
  }

  async function recSessionIsOrphan(sid) {
    if (!navigator.locks || !navigator.locks.request) return true;
    try { return await navigator.locks.request("vd-rec-" + sid, { ifAvailable: true }, (lock) => Boolean(lock)); } catch (e) { return true; }
  }

  async function recoverOrphanRecordings() {
    try {
      const keys = await recDbKeys("chunks");
      const sessions = {};
      keys.forEach((k) => {
        const parts = String(k).split("|");
        (sessions[parts[0]] = sessions[parts[0]] || []).push({ key: k, part: parts[1] });
      });
      let recovered = 0;
      for (const sid of Object.keys(sessions)) {
        if (!(await recSessionIsOrphan(sid))) continue;
        const items = sessions[sid];
        const chunkKeys = items.filter((i) => i.part !== "meta").map((i) => i.key).sort();
        const allKeys = items.map((i) => i.key);
        const blobs = [];
        for (const k of chunkKeys) {
          const b = await recDbGet("chunks", k);
          if (b) blobs.push(b);
        }
        if (!blobs.length) { await recDbDeleteMany("chunks", allKeys); continue; }
        const meta = (await recDbGet("chunks", sid + "|meta")) || {};
        const entry = await finalizeRecording(sid, blobs, blobs[0].type, {
          title: (meta.title || "Live Class Recording") + " (recovered)",
          batch_id: meta.batch_id,
          batch_name: meta.batch_name,
          startedAt: meta.startedAt
        });
        if (entry) recovered++;
      }
      if (recovered) showToast(recovered === 1 ? "An unsaved class recording was recovered. Check Recordings." : recovered + " unsaved class recordings were recovered. Check Recordings.");
    } catch (e) { }
  }

  function getBatchCode(batch) {
    if (!batch) return "VD-1201";
    return batch.join_code || DEFAULT_CODES[batch.id] || String(batch.id).toUpperCase();
  }

  function loadState() {
    try {
      const raw = localStorage.getItem("vargdesk_ui_state_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        const merged = { ...DEFAULT_STATE, ...parsed };
        merged.live = { ...DEFAULT_STATE.live, ...(parsed.live || {}), students: [] };
        return merged;
      }
    } catch (e) { }
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }

  function saveState() {
    try { localStorage.setItem("vargdesk_ui_state_v1", JSON.stringify(state)); } catch (e) { }
  }

  function isFrontPageActive() {
    if (document.getElementById("vargdesk-intro-splash")) return true;
    if (!state.user) return true;
    const authEl = document.getElementById("screen-auth");
    if (authEl && !authEl.classList.contains("hidden") && authEl.innerHTML.trim() !== "") return true;
    return false;
  }

  function runTransition(fn, ev, toDark, reverse) {
    if (!isFrontPageActive() && state.nanoEnabled !== false && typeof window.triggerNano === "function") {
      window.triggerNano(ev || null, fn, Boolean(toDark), Boolean(reverse));
    } else {
      fn();
    }
  }

  let admin2faSession = null;
  let admin2faCooldownLeft = 0;
  let admin2faCooldownTimer = null;

  function stopAdmin2faCooldown() {
    if (admin2faCooldownTimer) {
      clearInterval(admin2faCooldownTimer);
      admin2faCooldownTimer = null;
    }
    admin2faCooldownLeft = 0;
  }

  function startAdmin2faCooldown(secs) {
    stopAdmin2faCooldown();
    admin2faCooldownLeft = secs;
    const syncBtn = () => {
      const btn = document.getElementById("btn-admin-2fa-resend");
      if (!btn) return;
      if (admin2faCooldownLeft > 0) {
        btn.disabled = true;
        btn.textContent = `Resend OTP in ${admin2faCooldownLeft}s`;
      } else {
        btn.disabled = false;
        btn.textContent = "Resend OTP";
      }
    };
    syncBtn();
    admin2faCooldownTimer = setInterval(() => {
      admin2faCooldownLeft -= 1;
      if (admin2faCooldownLeft <= 0) {
        stopAdmin2faCooldown();
      }
      syncBtn();
    }, 1000);
  }

  function vdWaveSvg() {
    return '<svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">' +
      '<path class="wv wv0" fill="#142336" d="M-1500 -30C-300 -70 300 20 1500 -30V1500H-1500Z"/>' +
      '<path class="wv wv1" fill="#1B2F49" d="M-1500 135C-1300 135 -1100 125 -900 125C-300 125 -120 130 60 105S170 175 280 130S420 50 1500 60V1500H-1500Z"/>' +
      '<path class="wv wv2" fill="#233B59" d="M-1500 195C-1200 195 -300 190 -120 185C50 170 160 245 270 195S400 115 1500 130V1500H-1500Z"/>' +
      '<path class="wv wv3" fill="#2C4A6E" d="M-1500 255C-1200 255 -300 250 -120 245C60 225 170 305 280 255S410 180 1500 193V1500H-1500Z"/>' +
      '<path class="wv wv4" fill="#3B5B78" d="M-1500 295C-1200 295 -300 290 -120 288C60 268 175 345 285 298S415 228 1500 238V1500H-1500Z"/>' +
      '<path class="wv wv5" fill="#527290" d="M-1500 330C-1200 330 -300 325 -120 322C65 305 180 372 290 332S420 270 1500 277V1500H-1500Z"/>' +
      '<path class="wv wv6" fill="#C58B2A" d="M-1500 358C-1200 358 -300 352 -120 350C70 335 185 395 295 362S425 310 1500 315V1500H-1500Z"/>' +
      '</svg>';
  }

  function vdEnsureWaves() {
    let w = document.getElementById("vd-wave-bg");
    if (!w) {
      w = document.createElement("div");
      w.id = "vd-wave-bg";
      w.setAttribute("aria-hidden", "true");
      w.innerHTML = vdWaveSvg();
      document.body.appendChild(w);
    }
    return w;
  }

  function vdOnAuthScreen(on) {
    document.body.classList.toggle("vd-on-auth", on);
    if (!on) document.body.classList.remove("vd-auth-ready");
    const w = on ? vdEnsureWaves() : document.getElementById("vd-wave-bg");
    if (w) w.classList.toggle("hidden", !on);
  }


  function vdPlayLoginArrowTransition(btn, onNextPanel) {
    const reduced = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (reduced || !btn) {
      onNextPanel && onNextPanel();
      return;
    }
    const existing = document.getElementById("vd-login-portal");
    if (existing) existing.remove();

    const rect = btn.getBoundingClientRect();
    const startX = rect.left + rect.width * 0.5;
    const startY = rect.top + rect.height * 0.5;
    const edgeX = window.innerWidth - 18;
    const dx = Math.max(80, edgeX - startX);

    btn.classList.add("is-launching");

    const portal = document.createElement("div");
    portal.id = "vd-login-portal";
    portal.className = "vd-login-portal";
    portal.setAttribute("aria-hidden", "true");
    portal.innerHTML =
      '<div class="vd-portal-curtain"></div>' +
      '<div class="vd-portal-trail"></div>' +
      '<div class="vd-portal-dart">' +
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>' +
      '</svg>' +
      '</div>';

    const dart = portal.querySelector(".vd-portal-dart");
    const trail = portal.querySelector(".vd-portal-trail");
    dart.style.left = startX + "px";
    dart.style.top = startY + "px";
    trail.style.left = startX + "px";
    trail.style.top = startY + "px";
    trail.style.setProperty("--vd-trail-w", dx + "px");
    dart.style.setProperty("--vd-dart-dx", dx + "px");

    document.body.appendChild(portal);
    void portal.offsetWidth;
    portal.classList.add("stage-shoot");

    setTimeout(() => {
      portal.classList.add("stage-merge");
    }, 340);

    setTimeout(() => {
      onNextPanel && onNextPanel();
      btn.classList.remove("is-launching");
      portal.classList.add("stage-reveal");
    }, 640);

    setTimeout(() => {
      portal.remove();
    }, 1180);
  }


  function openOtpVerifyScreen(email, hp, viaNano = false) {
    const existing = document.getElementById("vd-otp-screen");
    if (existing) existing.remove();

    let resendTimer = null;
    let resendLeft = 30;
    let verifying = false;
    let closed = false;

    const screen = document.createElement("div");
    screen.id = "vd-otp-screen";
    screen.className = "vd-otp-screen";
    screen.setAttribute("role", "dialog");
    screen.setAttribute("aria-modal", "true");
    screen.setAttribute("aria-label", "Verify OTP");

    const boxesHtml = Array.from({ length: 6 }, (_, i) =>
      '<input class="vd-otp-box" type="text" inputmode="numeric" maxlength="1" pattern="[0-9]" autocomplete="one-time-code" data-idx="' + i + '" style="--i:' + i + '" aria-label="Digit ' + (i + 1) + '">'
    ).join("");

    const petalsHtml = Array.from({ length: 6 }, (_, i) =>
      '<span class="vd-petal" style="--p:' + i + '"></span>'
    ).join("");

    screen.innerHTML =
      '<div class="vd-otp-topbar">' +
      '<button type="button" class="vd-otp-back" id="vd-otp-back-btn">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>' +
      '<span>Back</span></button>' +
      '</div>' +
      '<div class="vd-otp-body">' +
      '<div class="vd-otp-mail-wrap" aria-hidden="true">' +
      '<div class="vd-otp-mail-circle">' +
      '<svg class="vd-otp-mail-svg" viewBox="0 0 48 48" width="46" height="46" fill="none">' +
      '<rect x="6" y="12" width="36" height="24" rx="5" fill="#2C4A6E"/>' +
      '<path d="M7.5 14.5 24 26.5 40.5 14.5" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>' +
      '<span class="vd-otp-mail-dot"></span>' +
      '</div>' +
      '</div>' +
      '<h2 class="vd-otp-title" id="vd-otp-title">Check your email</h2>' +
      '<p class="vd-otp-sub" id="vd-otp-sub">Enter the code sent to <strong>' + escapeHtml(email) + '</strong></p>' +
      '<div class="vd-otp-stage" id="vd-otp-stage">' +
      '<div class="vd-otp-boxes" id="vd-otp-boxes">' + boxesHtml + '</div>' +
      '<div class="vd-otp-spinner" id="vd-otp-spinner" aria-hidden="true">' + petalsHtml + '</div>' +
      '<div class="vd-otp-success" id="vd-otp-success" aria-hidden="true">' +
      '<div class="vd-otp-badge">' +
      '<svg viewBox="0 0 52 52" width="54" height="54" fill="none">' +
      '<path class="vd-otp-check-path" d="M14 27.5 22.5 36 38.5 18" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '<div class="vd-otp-footer" id="vd-otp-footer">' +
      '<span id="vd-otp-resend-text">Resend code in 30s</span>' +
      '<button type="button" class="vd-otp-resend-btn hidden" id="vd-otp-resend-btn">Resend code</button>' +
      '</div>' +
      '<button type="button" class="vd-otp-done-btn hidden" id="vd-otp-done-btn">Continue to VargDesk</button>' +
      '</div>';

    if (viaNano) screen.classList.add("is-nano-instant");
    document.body.appendChild(screen);
    requestAnimationFrame(() => screen.classList.add("is-open"));

    const titleEl = screen.querySelector("#vd-otp-title");
    const subEl = screen.querySelector("#vd-otp-sub");
    const boxes = Array.from(screen.querySelectorAll(".vd-otp-box"));
    const resendText = screen.querySelector("#vd-otp-resend-text");
    const resendBtn = screen.querySelector("#vd-otp-resend-btn");
    const doneBtn = screen.querySelector("#vd-otp-done-btn");
    const backBtn = screen.querySelector("#vd-otp-back-btn");

    const closeScreen = () => {
      if (closed) return;
      closed = true;
      clearInterval(resendTimer);
      screen.classList.remove("is-open");
      setTimeout(() => screen.remove(), 340);
    };

    const startResendCountdown = () => {
      clearInterval(resendTimer);
      resendLeft = 30;
      resendText.classList.remove("hidden");
      resendBtn.classList.add("hidden");
      resendText.textContent = "Resend code in " + resendLeft + "s";
      resendTimer = setInterval(() => {
        resendLeft -= 1;
        if (resendLeft <= 0) {
          clearInterval(resendTimer);
          resendText.classList.add("hidden");
          resendBtn.classList.remove("hidden");
        } else {
          resendText.textContent = "Resend code in " + resendLeft + "s";
        }
      }, 1000);
    };

    startResendCountdown();
    setTimeout(() => boxes[0]?.focus(), 380);

    backBtn.onclick = () => {
      if (state.nanoEnabled !== false && typeof window.triggerNano === "function") {
        const r = backBtn.getBoundingClientRect();
        window.triggerNano(
          { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 },
          closeScreen,
          Boolean(state.dark),
          true
        );
      } else {
        closeScreen();
      }
    };

    resendBtn.onclick = async () => {
      resendBtn.disabled = true;
      resendBtn.textContent = "Sending...";
      try {
        await apiFetch("/api/auth/send-otp", {
          method: "POST",
          body: JSON.stringify({ identifier: email, channel: "email", purpose: "login", website: hp || "" })
        });
        screen.classList.remove("is-error");
        titleEl.textContent = "Check your email";
        subEl.innerHTML = "New code sent to <strong>" + escapeHtml(email) + "</strong>";
        boxes.forEach((b) => { b.value = ""; b.classList.remove("is-filled"); });
        boxes[0]?.focus();
        startResendCountdown();
      } catch (err) {
        subEl.textContent = err?.message || "Could not resend code.";
      } finally {
        resendBtn.disabled = false;
        resendBtn.textContent = "Resend code";
      }
    };

    const enterDashboard = () => {
      closeScreen();
      tourLoginFlag = true;
      goHome();
      if (state.needsCoachingSetup) openCoachingSetupModal();
    };

    doneBtn.onclick = enterDashboard;

    const verifyCode = async () => {
      const code = boxes.map((b) => b.value).join("");
      if (code.length !== 6 || verifying || closed) return;
      verifying = true;
      screen.classList.remove("is-error");
      screen.classList.add("is-checking");
      titleEl.textContent = "Checking your code";
      subEl.innerHTML = "Verifying <strong>" + escapeHtml(email) + "</strong>";
      boxes.forEach((b) => b.blur());

      const minSpin = new Promise((r) => setTimeout(r, 920));
      try {
        const [res] = await Promise.all([
          apiFetch("/api/auth/login", {
            method: "POST",
            body: JSON.stringify({
              identifier: email,
              password: "",
              otp: code,
              loginMethod: "otp",
              website: hp || ""
            })
          }),
          minSpin
        ]);
        if (closed) return;
        state.user = res.user;
        state.userToken = res.token || "";
        if (res.user?.role === "teacher" && !state.coaching?.name) state.needsCoachingSetup = true;
        saveState();
        syncFromBackend().catch(() => {});

        clearInterval(resendTimer);
        screen.classList.remove("is-checking");
        screen.classList.add("is-verified");
        titleEl.textContent = "You're verified";
        subEl.textContent = "Your email is confirmed.";
        doneBtn.classList.remove("hidden");
        backBtn.classList.add("hidden");
        setTimeout(() => {
          if (!closed) enterDashboard();
        }, 1250);
      } catch (err) {
        await minSpin;
        if (closed) return;
        verifying = false;
        screen.classList.remove("is-checking");
        screen.classList.add("is-error");
        titleEl.textContent = "Let's try again";
        subEl.textContent = err?.message || "That code isn't right";
        boxes.forEach((b) => { b.value = ""; b.classList.remove("is-filled"); });
        setTimeout(() => {
          boxes[0]?.focus();
        }, 280);
      }
    };

    boxes.forEach((box, idx) => {
      box.addEventListener("input", () => {
        const digit = String(box.value || "").replace(/\D/g, "").slice(-1);
        box.value = digit;
        box.classList.toggle("is-filled", Boolean(digit));
        screen.classList.remove("is-error");
        if (digit && idx < boxes.length - 1) {
          boxes[idx + 1].focus();
        }
        if (boxes.every((b) => b.value.length === 1)) {
          verifyCode();
        }
      });

      box.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && !box.value && idx > 0) {
          boxes[idx - 1].focus();
          boxes[idx - 1].value = "";
          boxes[idx - 1].classList.remove("is-filled");
        } else if (e.key === "ArrowLeft" && idx > 0) {
          boxes[idx - 1].focus();
        } else if (e.key === "ArrowRight" && idx < boxes.length - 1) {
          boxes[idx + 1].focus();
        }
      });

      box.addEventListener("paste", (e) => {
        e.preventDefault();
        const text = String((e.clipboardData || window.clipboardData)?.getData("text") || "").replace(/\D/g, "").slice(0, 6);
        if (!text) return;
        text.split("").forEach((ch, k) => {
          if (boxes[k]) {
            boxes[k].value = ch;
            boxes[k].classList.add("is-filled");
          }
        });
        const focusIdx = Math.min(text.length, 5);
        boxes[focusIdx]?.focus();
        if (text.length === 6) verifyCode();
      });
    });
  }

  function vdSyncWaves(mode, intro) {
    const w = vdEnsureWaves();
    ["login", "signup", "forgot"].forEach((m) => w.classList.toggle("m-" + m, m === mode));
    w.classList.toggle("vd-wave-intro", Boolean(intro));
    if (!intro) document.body.classList.add("vd-auth-ready");
  }

  function showIntroSplash(onDone) {
    const existing = document.getElementById("vargdesk-intro-splash");
    if (existing) existing.remove();

    const reduced = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const loggedIn = Boolean(state.user);

    const splash = document.createElement("div");
    splash.id = "vargdesk-intro-splash";
    splash.className = "vi-splash";
    splash.setAttribute("aria-label", "Loading VargDesk");
    const wordHtml = "VargDesk".split("").map((ch, i) =>
      '<span class="vi-ch" style="--i:' + i + '">' + ch + '</span>'
    ).join("");
    splash.innerHTML =
      '<div class="vi-orb vi-orb-a" aria-hidden="true"></div>' +
      '<div class="vi-orb vi-orb-b" aria-hidden="true"></div>' +
      '<div class="vi-lockup">' +
      '<div class="vi-logo-wrap">' +
      '<span class="vi-ring vi-ring-1" aria-hidden="true"></span>' +
      '<span class="vi-ring vi-ring-2" aria-hidden="true"></span>' +
      '<div class="vi-logo"><img src="logo.png" alt="VargDesk"></div>' +
      '</div>' +
      '<div class="vi-word-wrap">' +
      '<div class="vi-word">' + wordHtml + '</div>' +
      '<div class="vi-bar" aria-hidden="true"></div>' +
      '<div class="vi-tag">Smart Classroom</div>' +
      '</div>' +
      '</div>';
    document.body.appendChild(splash);

    const lockup = splash.querySelector(".vi-lockup");
    const timers = [];
    const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
    let handedOff = false;
    let finished = false;

    const finishPlain = () => {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      if (!handedOff) { handedOff = true; onDone && onDone(); }
      splash.classList.add("s-out");
      setTimeout(() => splash.remove(), 600);
    };

    const handoffAuth = (instant) => {
      if (handedOff) return;
      handedOff = true;
      window.__vdIntroPending = !instant;
      onDone && onDone();
      window.__vdIntroPending = false;

      const shell = document.querySelector(".vd-auth-shell");
      const wave = document.getElementById("vd-wave-bg");
      const row = document.querySelector(".vd-auth-brand-row");
      const ring = document.querySelector(".vd-auth-hero .vd-ig-ring");
      if (instant || !shell || !wave || !row || !ring) {
        if (shell) shell.classList.remove("vd-auth-intro", "vd-auth-lockwait");
        if (wave) wave.classList.remove("vd-wave-intro");
        document.body.classList.add("vd-auth-ready");
        finished = true;
        splash.remove();
        return;
      }

      void shell.offsetWidth;
      const from = lockup.getBoundingClientRect();
      const to = row.getBoundingClientRect();
      const s = ring.getBoundingClientRect().width / 78;
      const dx = to.left - from.left;
      const dy = to.top - from.top;

      requestAnimationFrame(() => {
        splash.classList.add("s3");
        lockup.style.transform = "translate(" + dx + "px," + dy + "px) scale(" + s + ")";
        wave.classList.remove("vd-wave-intro");
        shell.classList.remove("vd-auth-intro");
        later(() => document.body.classList.add("vd-auth-ready"), 650);
        later(() => {
          finished = true;
          shell.classList.remove("vd-auth-lockwait");
          splash.remove();
        }, 1000);
      });
    };

    splash.addEventListener("click", () => {
      if (finished) return;
      if (loggedIn || reduced) finishPlain();
      else { timers.forEach(clearTimeout); handoffAuth(true); }
    }, { once: true });

    if (reduced) {
      splash.classList.add("s1", "s2", "s2b", "vi-static");
      later(finishPlain, 250);
      return;
    }

    later(() => splash.classList.add("s1"), 40);
    later(() => splash.classList.add("s2"), 620);
    later(() => splash.classList.add("s2b"), 1180);
    if (loggedIn) later(finishPlain, 1780);
    else later(() => handoffAuth(false), 2050);
  }

  function showToast() {
    const el = document.getElementById("toast");
    if (el) el.classList.add("hidden");
  }

  function applyTheme() {
    document.body.classList.toggle("dark", Boolean(state.dark));
    if (state.accentColor) {
      document.documentElement.style.setProperty("--primary", state.accentColor);
    }
    window.nanoEnabled = state.nanoEnabled !== false;
  }

  function updateHeader() {
    const header = document.getElementById("app-header");
    if (!header) return;
    if (!state.user) {
      header.classList.add("hidden");
      return;
    }
    header.classList.remove("hidden");
    const isAdmin = state.user.role === "admin";
    const initials = getInitials(state.user.name);
    const photo = getProfilePhoto();
    const avatarEl = document.getElementById("header-user-avatar");
    if (avatarEl) {
      avatarEl.innerHTML = photo ? `<img src="${photo}" alt="You" />` : escapeHtml(initials);
    }
    const coachEl = document.getElementById("header-coaching");
    if (coachEl) coachEl.textContent = isAdmin ? "Admin Control" : state.coachingName;

    const navSub = document.getElementById("nav-btn-subscription");
    const navAtt = document.getElementById("nav-btn-attendance");
    if (navSub) navSub.classList.toggle("hidden", state.user.role !== "teacher" && state.user.role !== "admin");
    if (navAtt) navAtt.classList.toggle("hidden", state.user.role !== "teacher");
    updateNotifBadge();
  }

  function getNotifReadStorageKey() {
    const uid = state.user && (state.user.id || state.user.email || state.user.role) || "guest";
    return "vargdesk_read_notifs_" + String(uid);
  }

  function getReadNotifIds() {
    try {
      const raw = JSON.parse(localStorage.getItem(getNotifReadStorageKey()) || "[]");
      return Array.isArray(raw) ? new Set(raw.map(String)) : new Set();
    } catch (e) {
      return new Set();
    }
  }

  function saveReadNotifIds(idSet) {
    try {
      localStorage.setItem(getNotifReadStorageKey(), JSON.stringify(Array.from(idSet).slice(-100)));
    } catch (e) { }
  }

  function getUserNotifications() {
    const role = String((state.user && state.user.role) || "student").toLowerCase();
    const pubList = (platformPublicConfig && Array.isArray(platformPublicConfig.notifications))
      ? platformPublicConfig.notifications
      : [];
    const adminList = (role === "admin" && adminDataCache && Array.isArray(adminDataCache.notifications))
      ? adminDataCache.notifications
      : [];
    const list = pubList.length ? pubList : adminList;
    if (role === "admin") return list;
    return list.filter((n) => {
      if (!n) return false;
      const t = String(n.target || "all").trim().toLowerCase();
      if (t === "all" || t === "all_users" || t === "all users" || t === "announcement" || t === "announcements" || t === "platform") {
        return true;
      }
      if (role === "teacher") return t === "teacher" || t === "teachers";
      if (role === "student") return t === "student" || t === "students";
      return t === role;
    });
  }

  function formatNotifTime(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    } catch (e) {
      return "";
    }
  }


  function bindInstantValidTick(inputEl, validatorFn) {
    if (!inputEl) return;
    const wrap = inputEl.closest(".vd-valid-wrap");
    if (!wrap) return;
    const sync = () => {
      const ok = !inputEl.disabled && Boolean(validatorFn(String(inputEl.value || "").trim()));
      wrap.classList.toggle("is-valid", ok);
    };
    inputEl.addEventListener("input", sync);
    inputEl.addEventListener("change", sync);
    sync();
  }

  function setButtonSendState(btn, status, labelText) {
    if (!btn) return;
    if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent.trim();
    if (btn._vdResetTimer) {
      clearTimeout(btn._vdResetTimer);
      btn._vdResetTimer = null;
    }
    if (status === "sending") {
      btn.disabled = true;
      btn.classList.remove("vd-btn-sent");
      btn.classList.add("vd-btn-progress");
      btn.textContent = labelText || "Sending...";
      return;
    }
    if (status === "sent") {
      btn.disabled = true;
      btn.classList.remove("vd-btn-progress");
      btn.classList.add("vd-btn-sent");
      btn.textContent = labelText || "Sent ✓";
      btn._vdResetTimer = setTimeout(() => {
        if (!btn.isConnected) return;
        btn.classList.remove("vd-btn-sent");
        btn.disabled = false;
        btn.textContent = btn.dataset.origLabel || "Send";
      }, 1800);
      return;
    }
    btn.classList.remove("vd-btn-progress", "vd-btn-sent");
    btn.disabled = false;
    btn.textContent = btn.dataset.origLabel || labelText || "Send";
  }

  function updateNotifBadge() {
    const badges = [
      document.getElementById("notif-badge"),
      document.getElementById("notif-badge-top")
    ].filter(Boolean);
    if (!badges.length) return;
    if (!state.user) {
      badges.forEach((b) => b.classList.add("hidden"));
      return;
    }
    const items = getUserNotifications();
    const readIds = getReadNotifIds();
    const unread = items.filter((n) => n && n.id && !readIds.has(String(n.id))).length;
    badges.forEach((b) => {
      if (unread > 0) {
        b.textContent = unread > 9 ? "9+" : String(unread);
        b.classList.remove("hidden");
      } else {
        b.textContent = "0";
        b.classList.add("hidden");
      }
    });
  }

  function renderNotificationCenter() {
    const listEl = document.getElementById("vd-notif-list");
    const markAllBtn = document.getElementById("vd-notif-mark-all");
    if (!listEl) return;
    const items = getUserNotifications();
    const readIds = getReadNotifIds();
    const unreadCount = items.filter((n) => n && n.id && !readIds.has(String(n.id))).length;
    if (markAllBtn) markAllBtn.disabled = unreadCount === 0;
    if (!items.length) {
      const emptyMsg = lastNotifFetchError
        ? `Could not load notifications (${escapeHtml(lastNotifFetchError)}).`
        : "No notifications yet.";
      listEl.innerHTML = `<div class="vd-notif-empty">${emptyMsg}</div>`;
      return;
    }
    listEl.innerHTML = items.map((n) => {
      const id = String(n.id || "");
      const isUnread = id && !readIds.has(id);
      const targetLabel = n.target === "teacher" ? "Teachers" : (n.target === "student" ? "Students" : "Announcement");
      return `
        <button type="button" class="vd-notif-item ${isUnread ? "unread" : ""}" onclick="markNotifRead('${escapeHtml(id)}')">
          <div class="vd-notif-item-top">
            <span class="vd-notif-item-title">${escapeHtml(n.title || "Notification")}</span>
            ${isUnread ? `<span class="vd-notif-unread-dot" aria-label="Unread"></span>` : ""}
          </div>
          <div class="vd-notif-item-body">${escapeHtml(n.message || "")}</div>
          <div class="vd-notif-item-meta">${escapeHtml(targetLabel)}${n.createdAt ? " · " + escapeHtml(formatNotifTime(n.createdAt)) : ""}</div>
        </button>
      `;
    }).join("");
  }


  let vdSubState = { loaded: false, plans: [], current: null, gateway: null, error: "", loading: false , billingCycle: "monthly" , detailPlanId: "" };

  function getDefaultTeacherPlans() {
    return [
      { id: "plan_free", name: "Free", price: 0, monthlyPrice: 0, annualPrice: 0, cycle: "monthly", maxBatches: 2, maxStudents: 30, badge: "Starter" },
      { id: "plan_pro", name: "Pro Teacher", price: 499, monthlyPrice: 499, annualPrice: 4790, annualMonthlyEquivalent: 399, discountPercent: 20, cycle: "monthly", maxBatches: 10, maxStudents: 500, badge: "Popular" },
      { id: "plan_coaching", name: "Teacher Plus", price: 875, monthlyPrice: 875, annualPrice: 8400, annualMonthlyEquivalent: 700, discountPercent: 20, cycle: "monthly", maxBatches: 50, maxStudents: 1500, badge: "Best Value" },
      { id: "plan_coaching_plus", name: "Coaching Plus", price: 1725, monthlyPrice: 1725, annualPrice: 16560, annualMonthlyEquivalent: 1380, discountPercent: 20, cycle: "monthly", maxBatches: 100, maxStudents: 5000, comingSoon: true, badge: "Coming Soon" }
    ];
  }

  async function vdFetchSubscriptionPlans() {
    if (vdSubState.loading) return;
    vdSubState.loading = true;
    vdSubState.error = "";
    try {
      const res = await apiFetch("/api/subscriptions/plans");
      vdSubState.plans = Array.isArray(res.plans) && res.plans.length ? res.plans : getDefaultTeacherPlans();
      vdSubState.current = res.currentSubscription || { planId: "plan_free", planName: "Free", status: "active" };
      vdSubState.gateway = res.gateway || { provider: "razorpay", configured: false, mode: "test" };
      vdSubState.loaded = true;
    } catch (err) {
      if (!vdSubState.plans.length) vdSubState.plans = getDefaultTeacherPlans();
      vdSubState.error = err?.message || "Could not load live billing status.";
    } finally {
      vdSubState.loading = false;
      if (typeof renderSubscriptionScreen === "function" && !document.getElementById("screen-subscription")?.classList.contains("hidden")) renderSubscriptionScreen();
      if (state.settingsTab === "subscription") renderSettingsContent();
    }
  }

  function vdLoadRazorpayScript() {
    return new Promise((resolve, reject) => {
      if (typeof window.Razorpay === "function") return resolve();
      const existing = document.getElementById("vd-razorpay-sdk");
      if (existing) {
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error("Razorpay Checkout failed to load.")), { once: true });
        return;
      }
      const s = document.createElement("script");
      s.id = "vd-razorpay-sdk";
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Razorpay Checkout failed to load."));
      document.head.appendChild(s);
    });
  }

  window.setSubCycle = function (cycle) {
    vdSubState.billingCycle = cycle === "yearly" ? "yearly" : "monthly";
    if (!document.getElementById("screen-subscription")?.classList.contains("hidden")) renderSubscriptionScreen();
    if (state.settingsTab === "subscription") renderSettingsContent();
  };

  window.openPlanDetails = function (planId, ev) {
    vdSubState.detailPlanId = String(planId || "");
    runTransition(() => {
      if (!document.getElementById("screen-subscription")?.classList.contains("hidden")) renderSubscriptionScreen();
      if (state.settingsTab === "subscription") renderSettingsContent();
      window.scrollTo({ top: 0, behavior: "auto" });
    }, ev, false, false);
  };

  window.closePlanDetails = function (ev) {
    vdSubState.detailPlanId = "";
    runTransition(() => {
      if (!document.getElementById("screen-subscription")?.classList.contains("hidden")) renderSubscriptionScreen();
      if (state.settingsTab === "subscription") renderSettingsContent();
      window.scrollTo({ top: 0, behavior: "auto" });
    }, ev, false, false);
  };

  window.startRazorpayCheckout = async function (planId) {
    const errBox = document.getElementById("vd-sub-msg");
    const showSubMsg = (text, isErr) => {
      if (!errBox) return;
      errBox.textContent = text;
      errBox.classList.remove("hidden", "is-err", "is-ok");
      errBox.classList.add(isErr ? "is-err" : "is-ok");
    };
    const billingCycle = vdSubState.billingCycle === "yearly" ? "yearly" : "monthly";
    const planObj = (vdSubState.plans || []).find((p) => String(p.id) === String(planId));
    const useAutoRenew = Boolean(planObj && (billingCycle === "yearly" ? planObj.autoRenewYearly : planObj.autoRenewMonthly));
    showSubMsg("Opening secure Razorpay checkout...", false);
    try {
      await vdLoadRazorpayScript();
      if (useAutoRenew) {
        const sub = await apiFetch("/api/payments/razorpay/create-subscription", {
          method: "POST",
          body: JSON.stringify({ planId, billingCycle })
        });
        const rzp = new window.Razorpay({
          key: sub.keyId,
          subscription_id: sub.subscriptionId,
          name: "VargDesk",
          description: sub.planName + (sub.billingCycle === "yearly" ? " (Annual Auto-Renew)" : " (Monthly Auto-Renew)"),
          prefill: sub.prefill || {},
          theme: { color: "#1B2F49" },
          handler: async (resp) => {
            showSubMsg("Verifying subscription...", false);
            try {
              const v = await apiFetch("/api/payments/razorpay/verify-subscription", {
                method: "POST",
                body: JSON.stringify(resp)
              });
              vdSubState.current = {
                planId: v.planId,
                planName: v.planName,
                billingCycle: v.billingCycle || billingCycle,
                autoRenew: true,
                subscriptionId: v.subscriptionId,
                status: "active",
                txnId: v.txnId
              };
              vdSubState.loaded = true;
              if (!document.getElementById("screen-subscription")?.classList.contains("hidden")) renderSubscriptionScreen();
              else renderSettingsContent();
              const okBox = document.getElementById("vd-sub-msg");
              if (okBox) {
                okBox.textContent = v.planName + " auto-renew is now active!";
                okBox.classList.remove("hidden", "is-err");
                okBox.classList.add("is-ok");
              }
            } catch (vErr) {
              showSubMsg(vErr?.message || "Subscription verification failed.", true);
            }
          },
          modal: {
            ondismiss: () => showSubMsg("Payment cancelled.", true)
          }
        });
        rzp.on("payment.failed", (resp) => {
          showSubMsg(resp?.error?.description || "Payment failed. Please try again.", true);
        });
        rzp.open();
        return;
      }
      const order = await apiFetch("/api/payments/razorpay/create-order", {
        method: "POST",
        body: JSON.stringify({ planId, billingCycle })
      });
      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency || "INR",
        name: "VargDesk",
        description: order.planName + (order.billingCycle === "yearly" ? " (Annual)" : " (Monthly)") + " Subscription",
        order_id: order.orderId,
        prefill: order.prefill || {},
        theme: { color: "#1B2F49" },
        handler: async (resp) => {
          showSubMsg("Verifying payment...", false);
          try {
            const v = await apiFetch("/api/payments/razorpay/verify", {
              method: "POST",
              body: JSON.stringify(resp)
            });
            vdSubState.current = { planId: v.planId, planName: v.planName, billingCycle: v.billingCycle || billingCycle, status: "active", txnId: v.txnId };
            vdSubState.loaded = true;
            if (!document.getElementById("screen-subscription")?.classList.contains("hidden")) renderSubscriptionScreen();
            else renderSettingsContent();
            const okBox = document.getElementById("vd-sub-msg");
            if (okBox) {
              okBox.textContent = v.planName + " plan is now active!";
              okBox.classList.remove("hidden", "is-err");
              okBox.classList.add("is-ok");
            }
          } catch (vErr) {
            showSubMsg(vErr?.message || "Payment verification failed.", true);
          }
        },
        modal: {
          ondismiss: () => showSubMsg("Payment cancelled.", true)
        }
      });
      rzp.on("payment.failed", (resp) => {
        showSubMsg(resp?.error?.description || "Payment failed. Please try again.", true);
      });
      rzp.open();
    } catch (err) {
      showSubMsg(err?.message || "Razorpay checkout could not start.", true);
    }
  };

  function vdSubCheckIcon() {
    return `<span class="vd-plan-check" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>`;
  }

  function vdSubPlanMeta(planId) {
    if (planId === "plan_coaching_plus") {
      return {
        tierClass: "is-coming-soon",
        badge: "Coming Soon",
        extras: ["Built for coaching institutes", "Advanced multi-teacher tools"]
      };
    }
    if (planId === "plan_coaching") {
      return {
        tierClass: "is-executive",
        badge: "Best Value",
        extras: ["Attendance exports", "Priority support"]
      };
    }
    if (planId === "plan_pro") {
      return {
        tierClass: "is-popular",
        badge: "Popular",
        extras: ["Attendance reports", "Priority email support"]
      };
    }
    return {
      tierClass: "is-starter",
      badge: "",
      extras: ["Live classes & attendance", "Assignments & alerts"]
    };
  }

  function vdPlanDetailSpec(planId) {
    if (planId === "plan_coaching_plus") {
      return {
        audience: "Upcoming institute-grade plan designed for coaching academies. Currently in development.",
        sections: [
          {
            title: "Availability",
            rows: [
              ["Status", "Coming soon"],
              ["Planned monthly price", "INR 1,725/month"],
              ["Planned annual price", "INR 16,560/year (20% off)"]
            ]
          },
          {
            title: "Planned Capacity",
            rows: [
              ["Active batches", "Designed for large multi-batch institutes"],
              ["Total students", "Expanded student capacity across batches"],
              ["Institute features", "Dedicated coaching workflows coming soon"]
            ]
          }
        ]
      };
    }
    if (planId === "plan_coaching") {
      return {
        audience: "For established coaching institutes running multiple batches and large student rosters.",
        sections: [
          {
            title: "Classrooms & Capacity",
            rows: [
              ["Active batches", "Up to 50 batches across your institute"],
              ["Total students", "Up to 1,500 unique students across all batches"],
              ["Live classes", "Unlimited scheduled and instant live sessions"],
              ["Batch join codes", "Unique join codes with automatic seat counting"]
            ]
          },
          {
            title: "Attendance & Operations",
            rows: [
              ["Attendance tracking", "Live session presence and distraction monitoring"],
              ["Exports & reports", "CSV attendance exports for institute records"],
              ["Assignments & notices", "Batch-wide homework, links, and alerts"]
            ]
          },
          {
            title: "Support & Reliability",
            rows: [
              ["Support channel", "Priority email and onboarding assistance"],
              ["Security", "Server-verified billing and role-based access"]
            ]
          }
        ]
      };
    }
    if (planId === "plan_pro") {
      return {
        audience: "For independent teachers managing regular online batches who need room to grow.",
        sections: [
          {
            title: "Classrooms & Capacity",
            rows: [
              ["Active batches", "Up to 10 batches"],
              ["Total students", "Up to 500 unique students across all batches"],
              ["Live classes", "Scheduled and instant live classrooms"],
              ["Batch join codes", "One-tap join codes with automatic limit checks"]
            ]
          },
          {
            title: "Attendance & Operations",
            rows: [
              ["Attendance tracking", "Live presence logs per session"],
              ["Exports & reports", "Attendance history and downloadable reports"],
              ["Assignments & notices", "Homework, attachments, and student alerts"]
            ]
          },
          {
            title: "Support & Reliability",
            rows: [
              ["Support channel", "Priority email support"],
              ["Security", "Server-verified billing and role-based access"]
            ]
          }
        ]
      };
    }
    return {
      audience: "For individual educators getting started with online batches and attendance tracking.",
      sections: [
        {
          title: "Classrooms & Capacity",
          rows: [
            ["Active batches", "Up to 2 batches"],
            ["Total students", "Up to 30 unique students across all batches"],
            ["Live classes", "Core live classroom hosting"],
            ["Batch join codes", "Simple join codes for quick onboarding"]
          ]
        },
        {
          title: "Attendance & Operations",
          rows: [
            ["Attendance tracking", "Basic session attendance logs"],
            ["Assignments & notices", "Post homework and class updates"]
          ]
        },
        {
          title: "Support & Reliability",
          rows: [
            ["Support channel", "Standard email support"],
            ["Upgrades", "Upgrade anytime without losing batch data"]
          ]
        }
      ]
    };
  }

  function renderPlanDetailViewHtml(plan, isStandalone) {
    const pid = String(plan.id || "");
    const cycle = vdSubState.billingCycle === "yearly" ? "yearly" : "monthly";
    const curId = vdSubState.current?.planId || "plan_free";
    const curCycle = vdSubState.current?.billingCycle === "yearly" ? "yearly" : "monthly";
    const monthlyPrice = Number(plan.monthlyPrice != null ? plan.monthlyPrice : (plan.price || 0));
    const annualPrice = Number(plan.annualPrice != null ? plan.annualPrice : (monthlyPrice > 0 ? Math.round(monthlyPrice * 12 * 0.8) : 0));
    const isFree = monthlyPrice <= 0;
    const displayPrice = cycle === "yearly" ? annualPrice : monthlyPrice;
    const eqMonthly = cycle === "yearly" && !isFree ? Math.round(annualPrice / 12) : monthlyPrice;
    const annualSavings = isFree ? 0 : Math.max(0, (monthlyPrice * 12) - annualPrice);
    const isCurrent = pid === String(curId) && (isFree || curCycle === cycle);
    const autoRenewReady = Boolean(cycle === "yearly" ? plan.autoRenewYearly : plan.autoRenewMonthly);
    const spec = vdPlanDetailSpec(pid);

    const isSoon = Boolean(plan.comingSoon || pid === "plan_coaching_plus");
    const ctaHtml = isSoon
      ? `<button type="button" class="vd-plan-btn is-soon-btn" disabled>Coming Soon</button>`
      : isCurrent
        ? `<button type="button" class="vd-plan-btn is-active" disabled>Current Plan</button>`
        : isFree
          ? `<button type="button" class="vd-plan-btn" disabled>Included Free</button>`
          : `<button type="button" class="vd-plan-btn is-primary" onclick="startRazorpayCheckout('${escapeHtml(pid)}')">Get ${escapeHtml(plan.name)}</button>`;

    const sectionsHtml = spec.sections.map((sec) => `
      <section class="vd-pd-section">
        <h3 class="vd-pd-section-title">${escapeHtml(sec.title)}</h3>
        <div class="vd-pd-rows">
          ${sec.rows.map(([label, val]) => `
            <div class="vd-pd-row">
              <span class="vd-pd-row-label">${escapeHtml(label)}</span>
              <span class="vd-pd-row-val">${escapeHtml(val)}</span>
            </div>
          `).join("")}
        </div>
      </section>
    `).join("");

    return `
      <div class="vd-sub-page vd-pd-page ${isStandalone ? "is-standalone" : ""}">
        <div class="vd-pd-topbar">
          <button type="button" class="vd-pd-back" onclick="closePlanDetails(event)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
            <span>All plans</span>
          </button>
        </div>

        <div id="vd-sub-msg" class="vd-sub-msg ${vdSubState.error ? "is-err" : "hidden"}">${escapeHtml(vdSubState.error || "")}</div>

        <div class="vd-pd-layout">
          <aside class="vd-pd-summary ${pid === "plan_coaching" ? "is-executive" : ""}">
            <div class="vd-pd-plan-head">
              <h2 class="vd-pd-title">${escapeHtml(plan.name)}</h2>
              <p class="vd-pd-audience">${escapeHtml(spec.audience)}</p>
            </div>

            ${!isFree ? `
              <div class="vd-sub-toggle vd-pd-toggle" role="tablist" aria-label="Billing cycle">
                <button type="button" class="vd-sub-toggle-btn ${cycle === "monthly" ? "is-active" : ""}" onclick="setSubCycle('monthly')">Monthly</button>
                <button type="button" class="vd-sub-toggle-btn ${cycle === "yearly" ? "is-active" : ""}" onclick="setSubCycle('yearly')">Annually <span class="vd-save-chip">-20%</span></button>
              </div>
            ` : ""}

            <div class="vd-pd-price-box">
              <div class="vd-plan-price">
                <span class="vd-plan-currency">₹</span>${displayPrice.toLocaleString("en-IN")}
                <span class="vd-plan-period">/${cycle === "yearly" ? "yr" : "mo"}</span>
              </div>
              <div class="vd-plan-subprice">
                ${isFree ? "No payment required" : cycle === "yearly" ? `₹${eqMonthly.toLocaleString("en-IN")}/mo equivalent · Save ₹${annualSavings.toLocaleString("en-IN")}/yr` : "Billed monthly · Switch to annual anytime"}
              </div>
            </div>

            ${ctaHtml}

            <div class="vd-pd-specs">
              <div class="vd-pd-spec-line"><span>Total batches</span><strong>${Number(plan.maxBatches || 0)}</strong></div>
              <div class="vd-pd-spec-line"><span>Total students</span><strong>${Number(plan.maxStudents || 0).toLocaleString("en-IN")}</strong></div>
              <div class="vd-pd-spec-line"><span>Renewal</span><strong>${isSoon ? "Coming soon" : isFree ? "Not applicable" : autoRenewReady ? "Auto-renew via Razorpay" : "Manual checkout"}</strong></div>
              <div class="vd-pd-spec-line"><span>Payment methods</span><strong>${isFree ? "None" : "UPI, Cards, Netbanking"}</strong></div>
            </div>
          </aside>

          <div class="vd-pd-details">
            ${sectionsHtml}

            <section class="vd-pd-section">
              <h3 class="vd-pd-section-title">Billing Notes</h3>
              <div class="vd-pd-rows">
                <div class="vd-pd-row">
                  <span class="vd-pd-row-label">Limit scope</span>
                  <span class="vd-pd-row-val">Student and batch limits apply across the entire plan. One student enrolled in multiple batches counts once.</span>
                </div>
                <div class="vd-pd-row">
                  <span class="vd-pd-row-label">Renewal notice</span>
                  <span class="vd-pd-row-val">${isFree ? "Free plan does not renew or incur charges." : "For auto-renew plans, Razorpay sends a pre-debit notification before each scheduled renewal."}</span>
                </div>
                <div class="vd-pd-row">
                  <span class="vd-pd-row-label">Cancellation</span>
                  <span class="vd-pd-row-val">${isFree ? "No cancellation required." : "You can pause or cancel a recurring mandate anytime from your UPI app or Razorpay confirmation link."}</span>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    `;
  }

  function renderSubscriptionPanelHtml(isStandalone) {
    if (!vdSubState.loaded && !vdSubState.loading) {
      vdFetchSubscriptionPlans();
    }
    const plans = vdSubState.plans.length ? vdSubState.plans : getDefaultTeacherPlans();
    if (vdSubState.detailPlanId) {
      const targetPlan = plans.find((p) => String(p.id) === String(vdSubState.detailPlanId));
      if (targetPlan) return renderPlanDetailViewHtml(targetPlan, isStandalone);
      vdSubState.detailPlanId = "";
    }
    const cycle = vdSubState.billingCycle === "yearly" ? "yearly" : "monthly";
    const curId = vdSubState.current?.planId || "plan_free";
    const curCycle = vdSubState.current?.billingCycle === "yearly" ? "yearly" : "monthly";

    const cards = plans.map((p) => {
      const pid = String(p.id || "");
      const monthlyPrice = Number(p.monthlyPrice != null ? p.monthlyPrice : (p.price || 0));
      const annualPrice = Number(p.annualPrice != null ? p.annualPrice : (monthlyPrice > 0 ? Math.round(monthlyPrice * 12 * 0.8) : 0));
      const isFree = monthlyPrice <= 0;
      const displayPrice = cycle === "yearly" ? annualPrice : monthlyPrice;
      const eqMonthly = cycle === "yearly" && !isFree ? Math.round(annualPrice / 12) : monthlyPrice;
      const isCurrent = pid === String(curId) && (isFree || curCycle === cycle);
      const meta = vdSubPlanMeta(pid);
      const featItems = [
        (isSoon ? "Institute-scale batches" : `${Number(p.maxBatches || 0)} batches`),
        (isSoon ? "Expanded student limit" : `${Number(p.maxStudents || 0)} students`),
        ...meta.extras
      ].map((item) => `<li>${vdSubCheckIcon()}<span>${item}</span></li>`).join("");

      const isSoon = Boolean(p.comingSoon || pid === "plan_coaching_plus");
      const ctaHtml = isSoon
        ? `<button type="button" class="vd-plan-btn is-soon-btn" disabled>Coming Soon</button>`
        : isCurrent
          ? `<button type="button" class="vd-plan-btn is-active" disabled>Current Plan</button>`
          : isFree
            ? `<button type="button" class="vd-plan-btn" disabled>Free</button>`
            : `<button type="button" class="vd-plan-btn is-primary" onclick="startRazorpayCheckout('${escapeHtml(pid)}')">Get ${escapeHtml(p.name)}</button>`;

      return `
        <article class="vd-plan-card ${meta.tierClass} ${isCurrent ? "is-current" : ""}">
          ${meta.badge ? `<div class="vd-plan-floating-badge">${escapeHtml(meta.badge)}</div>` : ""}
          <div class="vd-plan-name">${escapeHtml(p.name)}</div>
          <div class="vd-plan-price">
            <span class="vd-plan-currency">₹</span>${displayPrice.toLocaleString("en-IN")}
            <span class="vd-plan-period">/${cycle === "yearly" ? "yr" : "mo"}</span>
          </div>
          <div class="vd-plan-subprice">${cycle === "yearly" && !isFree ? `₹${eqMonthly.toLocaleString("en-IN")}/mo billed yearly` : "&nbsp;"}</div>
          <ul class="vd-plan-features">${featItems}</ul>
          <div class="vd-plan-actions">
            ${ctaHtml}
            <button type="button" class="vd-plan-detail-link" onclick="openPlanDetails('${escapeHtml(pid)}', event)">View details</button>
          </div>
        </article>
      `;
    }).join("");

    return `
      <div class="vd-sub-page ${isStandalone ? "is-standalone" : ""}">
        <header class="vd-sub-header">
          <h2 class="vd-sub-title">Plans &amp; Pricing</h2>
          <p class="vd-sub-subtitle">Simple pricing for teachers and coaching institutes.</p>
          <div class="vd-sub-toggle" role="tablist" aria-label="Billing cycle">
            <button type="button" class="vd-sub-toggle-btn ${cycle === "monthly" ? "is-active" : ""}" onclick="setSubCycle('monthly')">Monthly</button>
            <button type="button" class="vd-sub-toggle-btn ${cycle === "yearly" ? "is-active" : ""}" onclick="setSubCycle('yearly')">Annually <span class="vd-save-chip">-20%</span></button>
          </div>
        </header>

        <div id="vd-sub-msg" class="vd-sub-msg ${vdSubState.error ? "is-err" : "hidden"}">${escapeHtml(vdSubState.error || "")}</div>

        <div class="vd-plan-grid">${cards}</div>
      </div>
    `;
  }

  function renderSubscriptionScreen() {
    const el = document.getElementById("screen-subscription");
    if (!el) return;
    el.innerHTML = renderSubscriptionPanelHtml(true);
  }

  window.openSubscription = function (ev) {
    if (!state.user || (state.user.role !== "teacher" && state.user.role !== "admin")) {
      return window.goHome ? window.goHome(ev) : undefined;
    }
    if (!checkRateLimit("opening plans")) return;
    runTransition(() => {
      updateHeader();
      setActiveDock("nav-btn-subscription");
      showOnlyScreen("screen-subscription");
      renderSubscriptionScreen();
      if (!vdSubState.loaded && !vdSubState.loading) vdFetchSubscriptionPlans();
    }, ev, false, false);
  };

  window.openNotificationCenter = async function (ev) {
    if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
    const modal = document.getElementById("vd-notif-modal");
    if (!modal) return;
    clearTimeout(window.__vdNotifCloseTimer);
    renderNotificationCenter();
    modal.classList.remove("hidden", "is-closing");
    void modal.offsetWidth;
    requestAnimationFrame(() => modal.classList.add("is-open"));
    try {
      await loadPublicPlatformConfig();
      if (!modal.classList.contains("hidden")) renderNotificationCenter();
    } catch (e) { }
  };

  window.closeNotificationCenter = function () {
    const modal = document.getElementById("vd-notif-modal");
    if (!modal || modal.classList.contains("hidden")) return;
    const reduced = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    clearTimeout(window.__vdNotifCloseTimer);
    modal.classList.remove("is-open");
    modal.classList.add("is-closing");
    if (reduced) {
      modal.classList.add("hidden");
      modal.classList.remove("is-closing");
      return;
    }
    window.__vdNotifCloseTimer = setTimeout(() => {
      modal.classList.add("hidden");
      modal.classList.remove("is-closing");
    }, 280);
  };

  window.markNotifRead = function (id) {
    if (!id) return;
    const readIds = getReadNotifIds();
    readIds.add(String(id));
    saveReadNotifIds(readIds);
    updateNotifBadge();
    renderNotificationCenter();
  };

  let pushListenersBound = false;

  let pushInitAttempted = false;

  async function initNativePushNotifications() {
    if (pushInitAttempted) return;
    if (!state.user || (!state.userToken && !state.adminToken)) return;
    const cap = window.Capacitor;
    if (!cap || typeof cap.isNativePlatform !== "function" || !cap.isNativePlatform()) return;
    const nativeGuard = window.VargDeskPush;
    if (!nativeGuard || typeof nativeGuard.isFirebaseReady !== "function" || !nativeGuard.isFirebaseReady()) {
      return;
    }
    const Push = cap.Plugins && cap.Plugins.PushNotifications;
    if (!Push) return;
    pushInitAttempted = true;
    try {
      if (!pushListenersBound) {
        pushListenersBound = true;
        Push.addListener("registration", async (tokenObj) => {
          const token = tokenObj && tokenObj.value ? String(tokenObj.value).trim() : "";
          if (!token) return;
          try { localStorage.setItem("vargdesk_fcm_token", token); } catch (e) { }
          try {
            await apiFetch("/api/notifications/register-token", {
              method: "POST",
              body: JSON.stringify({ token })
            });
          } catch (e) { }
        });
        Push.addListener("registrationError", () => { });
        Push.addListener("pushNotificationReceived", async () => {
          try { await loadPublicPlatformConfig(); } catch (e) { }
        });
        Push.addListener("pushNotificationActionPerformed", async () => {
          try {
            if (typeof window.openNotificationCenter === "function") {
              await window.openNotificationCenter();
            }
          } catch (e) { }
        });
      }
      let perm = await Push.checkPermissions();
      if (perm && perm.receive !== "granted") {
        perm = await Push.requestPermissions();
      }
      if (perm && perm.receive === "granted") {
        await Push.register();
      }
      const savedToken = localStorage.getItem("vargdesk_fcm_token") || "";
      if (savedToken) {
        apiFetch("/api/notifications/register-token", {
          method: "POST",
          body: JSON.stringify({ token: savedToken })
        }).catch(() => { });
      }
    } catch (e) { }
  }

  window.markAllNotifsRead = function () {
    const readIds = getReadNotifIds();
    getUserNotifications().forEach((n) => {
      if (n && n.id) readIds.add(String(n.id));
    });
    saveReadNotifIds(readIds);
    updateNotifBadge();
    renderNotificationCenter();
  };

  function setActiveDock(id) {
    document.querySelectorAll(".dock-nav-item").forEach((b) => b.classList.remove("active"));
    const target = document.getElementById(id);
    if (target) target.classList.add("active");
  }

  function showOnlyScreen(screenId) {
    ["screen-auth", "screen-home", "screen-batch", "screen-subscription", "screen-settings"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle("hidden", id !== screenId);
    });
    vdOnAuthScreen(screenId === "screen-auth");
  }

  let liveBatchesSet = new Set();
  let liveStatusPollTimer = null;
  let watchSocket = null;

  function getHomeLiveBatchId() {
    const preferred = state.selectedBatchId || (state.batches && state.batches[0] && state.batches[0].id) || "";
    if (preferred && liveBatchesSet.has(String(preferred))) return String(preferred);
    const anyLive = (state.batches || []).map((b) => String(b.id || "")).find((id) => id && liveBatchesSet.has(id));
    return anyLive || preferred || "b1";
  }

  function isBatchLive(batchId) {
    const bid = batchId || getHomeLiveBatchId();
    if (!bid) return false;
    return liveBatchesSet.has(String(bid));
  }

  function getJoinBtnClass(batchId, isTeacher, extraCls) {
    if (isTeacher) return "btn-primary" + (extraCls ? " " + extraCls : "");
    const statusCls = isBatchLive(batchId) ? "btn-join-live" : "btn-join-waiting";
    return "btn-primary " + statusCls + (extraCls ? " " + extraCls : "");
  }

  function updateJoinLiveButtons() {
    if (!state.user || state.user.role === "teacher") return;
    const homeBtn = document.getElementById("home-join-live-btn");
    if (homeBtn) {
      const targetId = getHomeLiveBatchId();
      const live = isBatchLive(targetId);
      homeBtn.setAttribute("data-batch-id", targetId);
      homeBtn.classList.toggle("btn-join-live", live);
      homeBtn.classList.toggle("btn-join-waiting", !live);
    }
    const batchBtn = document.getElementById("batch-join-live-btn");
    if (batchBtn) {
      const targetId = batchBtn.getAttribute("data-batch-id") || state.selectedBatchId || "";
      const live = isBatchLive(targetId);
      batchBtn.classList.toggle("btn-join-live", live);
      batchBtn.classList.toggle("btn-join-waiting", !live);
    }
  }

  async function refreshLiveStatus() {
    if (!state.user || state.user.role === "teacher" || isAppOffline || !navigator.onLine) return;
    try {
      const res = await apiFetch("/api/live-status");
      if (res && Array.isArray(res.liveBatches)) {
        liveBatchesSet = new Set(res.liveBatches.map(String));
        updateJoinLiveButtons();
      }
    } catch (e) { }
  }

  function startLiveStatusWatcher() {
    if (!state.user || state.user.role === "teacher") return;
    refreshLiveStatus();
    if (!liveStatusPollTimer) {
      liveStatusPollTimer = setInterval(() => {
        if (state.user && state.user.role !== "teacher" && !state.live.open && document.visibilityState === "visible") {
          refreshLiveStatus();
        }
      }, 6000);
    }
    if (!watchSocket && typeof loadSocketIoScript === "function") {
      loadSocketIoScript().then((ioClient) => {
        if (watchSocket || !state.user || state.user.role === "teacher") return;
        watchSocket = ioClient(API_BASE_URL, { transports: ["polling", "websocket"], reconnectionAttempts: 5 });
        const emitWatch = () => {
          const ids = (state.batches || []).map((b) => b.id).filter(Boolean);
          if (state.selectedBatchId && !ids.includes(state.selectedBatchId)) ids.push(state.selectedBatchId);
          if (ids.length) watchSocket.emit("watch-batches", ids);
        };
        watchSocket.on("connect", emitWatch);
        watchSocket.on("class-started", ({ batchId }) => {
          if (batchId) liveBatchesSet.add(String(batchId));
          updateJoinLiveButtons();
        });
        watchSocket.on("class-ended", ({ batchId }) => {
          if (batchId) liveBatchesSet.delete(String(batchId));
          updateJoinLiveButtons();
        });
      }).catch(() => { });
    } else if (watchSocket && watchSocket.connected) {
      const ids = (state.batches || []).map((b) => b.id).filter(Boolean);
      if (state.selectedBatchId && !ids.includes(state.selectedBatchId)) ids.push(state.selectedBatchId);
      if (ids.length) watchSocket.emit("watch-batches", ids);
    }
  }

  async function syncFromBackend() {
    isSyncingData = true;
    if (state.user && state.batches.length === 0 && !document.getElementById("screen-home")?.classList.contains("hidden")) {
      renderHomeContent();
    }
    try {
      const [bRes, aRes, attRes, fbRes] = await Promise.all([
        apiFetch(`/api/batches?userId=${encodeURIComponent(state.user?.id || "")}&role=${encodeURIComponent(state.user?.role || "")}`),
        apiFetch("/api/assignments"),
        apiFetch("/api/attendance"),
        apiFetch("/api/feedback")
      ]);
      const colors = ["#2C4A6E", "#3B5B78", "#C58B2A", "#B04A3A"];
      state.batches = (bRes.batches || []).map((b, i) =>
        ({ color: colors[i % colors.length], join_code: b.join_code || DEFAULT_CODES[b.id] || String(b.id).toUpperCase(), ...b })
      );
      if (state.batches.length && !state.batches.some((b) => b.id === state.selectedBatchId)) {
        state.selectedBatchId = state.batches[0].id;
      } else if (!state.batches.length) {
        state.selectedBatchId = "";
      }
      state.assignments = aRes.assignments || [];
      state.attendanceLogs = attRes.logs || [];
      state.feedbackList = fbRes.feedback || [];
      await loadPublicPlatformConfig();
      initNativePushNotifications();
      if (state.user && state.user.role === "admin") {
        await loadAdminDashboardData();
      }
      saveState();
      startLiveStatusWatcher();
    } catch (e) { }
    finally {
      isSyncingData = false;
      if (state.user && !document.getElementById("screen-home")?.classList.contains("hidden")) {
        renderHomeContent();
      }
      if (state.user && !document.getElementById("screen-batch")?.classList.contains("hidden")) {
        renderBatchContent();
      }
    }
    await syncRecordings();
  }

  let signupRole = "student";
  let loginRole = "student";
  let loginMethod = "password";
  let contactChannel = "email";

  function renderPasswordField(id, label, placeholder, showForgotLink) {
    return `
      <div class="form-group">
        <div class="vd-auth-label-row">
          <label>${label}</label>
          ${showForgotLink ? `<button type="button" class="auth-link-btn" id="btn-forgot-pass" style="font-size:11.5px;">Forgot Password?</button>` : ""}
        </div>
        <div style="position:relative;display:flex;align-items:center;">
          <input id="${id}" type="password" required placeholder="${placeholder}" style="padding-right:38px;" />
          <button type="button" class="toggle-pass-btn" data-target="${id}" title="Show/Hide Password" style="position:absolute;right:6px;background:transparent;color:var(--muted);padding:4px 6px;display:inline-flex;align-items:center;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
        </div>
      </div>
    `;
  }

  let authSplashPlayed = false;
  let lastAuthMode = null;

  function renderAuthScreen() {
    updateHeader();
    showOnlyScreen("screen-auth");
    const el = document.getElementById("screen-auth");
    if (!el) return;


    const isSignup = state.authMode === "signup";
    const isForgot = state.authMode === "forgot";
    const isOtpLogin = !isSignup && !isForgot && loginMethod === "otp";

    const introNow = Boolean(window.__vdIntroPending);
    window.__vdIntroPending = false;
    const playSplash = false;
    const modeChanged = lastAuthMode !== null && lastAuthMode !== state.authMode;
    authSplashPlayed = true;
    lastAuthMode = state.authMode;
    const shellCls = `vd-auth-shell${playSplash ? " vd-auth-splash" : ""}${modeChanged ? " vd-auth-morph" : ""}${introNow ? " vd-auth-intro vd-auth-lockwait" : ""} mode-${escapeHtml(state.authMode)}`;
    const heroHeading = isForgot ? "Reset Password" : isSignup ? "Create Your Account" : "Welcome Back";
    const heroSub = isForgot
      ? "Enter your email &amp; OTP to set a new password."
      : isSignup
        ? "Sign up to join live classes &amp; notes."
        : "Pick up right where you left off.";

    el.innerHTML = `
      <div class="${shellCls}">
        <div class="vd-ig-stack">
          <div class="vd-auth-card vd-auth-motion-card">
            <div class="vd-ig-header vd-auth-hero">
              ${(isForgot || isSignup) ? `
                <button type="button" class="vd-auth-back-icon" id="btn-back-login-top" aria-label="Back to Log in">&larr;</button>
              ` : ""}
              <div class="vd-auth-brand-row">
                <div class="vd-ig-ring">
                  <div class="vd-ig-ring-inner">
                    <img src="logo.png" alt="VargDesk">
                  </div>
                </div>
                <div class="vd-ig-wordmark">VargDesk</div>
              </div>
              <h2 class="vd-auth-hero-title">${heroHeading}</h2>
              <div class="vd-ig-sub">${heroSub}</div>
            </div>

            <form id="vargdesk-auth-form" class="vd-auth-form-panel vd-auth-sheet" autocomplete="off">
              <input id="auth-hp-website" name="website" type="text" class="vd-hp-field" tabindex="-1" autocomplete="off" aria-hidden="true" />


              ${isSignup ? `
                <div class="vd-role-row">
                  <button type="button" class="vd-role-chip ${signupRole === "student" ? "active" : ""}" data-srole="student">Student</button>
                  <button type="button" class="vd-role-chip ${signupRole === "teacher" ? "active" : ""}" data-srole="teacher">Teacher</button>
                </div>
                <div class="form-group">
                  <label>Full Name</label>
                  <input id="auth-name" type="text" required placeholder="Full Name (e.g. Aarav Sharma)" />
                </div>
                ${signupRole === "student" ? `
                  <div class="dpdp-guardian-box" style="padding:8px 10px;">
                    <label class="auth-check-row">
                      <input id="auth-minor-check" type="checkbox" />
                      <span>Student is under 18 (Parent/Guardian consent required)</span>
                    </label>
                    <div id="guardian-inputs" class="hidden" style="display:grid;gap:6px;margin-top:6px;">
                      <input id="auth-g-name" type="text" placeholder="Parent / Guardian Name" />
                      <input id="auth-g-contact" type="text" placeholder="Parent Email" />
                    </div>
                  </div>
                ` : ""}
              ` : (!isForgot ? `
                <div class="vd-role-row">
                  <button type="button" class="vd-role-chip ${loginRole === "student" ? "active" : ""}" data-lrole="student">Student</button>
                  <button type="button" class="vd-role-chip ${loginRole === "teacher" ? "active" : ""}" data-lrole="teacher">Teacher</button>
                </div>
              ` : "")}

              <div class="form-group">
                <label>Email</label>
                <div style="display:flex;gap:8px;">
                  <div class="vd-valid-wrap"><input id="auth-identifier" type="email" ${admin2faSession ? "disabled" : "required"} placeholder="${admin2faSession ? "Cleared for security" : "Email address"}" /><span class="vd-valid-tick" aria-hidden="true">&#10003;</span></div>
                  ${(isSignup || isForgot) ? `
                    <button type="button" class="btn-outline btn-sm" id="btn-send-otp" style="white-space:nowrap;height:38px;border-radius:6px;">Send OTP</button>
                  ` : ""}
                </div>
              </div>

              ${(!isSignup && !isForgot) ? `
                <div class="vd-role-row" role="tablist" aria-label="Login method">
                  <button type="button" class="vd-role-chip ${loginMethod === "password" ? "active" : ""}" data-lmethod="password">Password</button>
                  <button type="button" class="vd-role-chip ${loginMethod === "otp" ? "active" : ""}" data-lmethod="otp">OTP</button>
                </div>
                ${loginMethod === "otp" && !admin2faSession ? `` : `
                  ${renderPasswordField("auth-password", "Password", admin2faSession ? "Cleared for security" : "Password", false)}
                  ${admin2faSession ? `
                    <div id="vd-2fa-slide-wrap" class="vd-2fa-slide-wrap">
                      <div class="form-group" style="margin-top:8px;">
                        <label for="auth-admin-otp">Admin 2FA OTP</label>
                        <div class="vd-valid-wrap"><input id="auth-admin-otp" type="text" maxlength="6" inputmode="numeric" autocomplete="one-time-code" placeholder="Enter 6-digit OTP" value="" /><span class="vd-valid-tick" aria-hidden="true">&#10003;</span></div>
                        <div style="font-size:12px;color:var(--muted,#595959);margin-top:4px;">Code sent to <strong>${escapeHtml(admin2faSession.maskedEmail || "your admin email")}</strong></div>
                      </div>
                    </div>
                  ` : ""}
                `}
              ` : `
                <div class="vd-two-col">
                  <div class="form-group">
                    <label>OTP</label>
                    <div class="vd-valid-wrap"><input id="auth-otp" type="text" maxlength="6" inputmode="numeric" placeholder="6-digit OTP" /><span class="vd-valid-tick" aria-hidden="true">&#10003;</span></div>
                  </div>
                  ${isForgot
          ? renderPasswordField("auth-password", "New Password", "Min 6 chars", false)
          : renderPasswordField("auth-password", "Password", "Password", false)}
                </div>
              `}

              ${isSignup ? `
                <label class="auth-check-row">
                  <input id="auth-terms-check" type="checkbox" ${state.legalAccepted ? "checked" : ""} />
                  <span>I agree to the <button type="button" class="auth-link-btn" id="btn-open-legal">Terms &amp; DPDP Privacy Policy</button></span>
                </label>
              ` : ""}

              <div id="auth-inline-error" class="hidden" style="font-size:12.5px;color:var(--brick);background:var(--brick-soft);padding:8px 10px;border-radius:6px;text-align:center;"></div>
              <button type="submit" id="auth-submit-btn" class="vd-ig-btn vd-ig-btn-launch">
                <span class="vd-btn-label">${admin2faSession ? "Verify & Sign In" : (isForgot ? "Reset Password" : isSignup ? "Sign up" : (isOtpLogin ? "Send OTP" : "Log in"))}</span>
                <span class="vd-btn-arrow" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>
                </span>
              </button>

              ${admin2faSession ? `
                <div style="display:flex;align-items:center;justify-content:space-between;margin-top:6px;">
                  <button type="button" class="vd-ig-forgot-link" id="btn-admin-2fa-resend">${admin2faCooldownLeft > 0 ? `Resend OTP in ${admin2faCooldownLeft}s` : "Resend OTP"}</button>
                  <button type="button" class="vd-ig-forgot-link" id="btn-admin-2fa-cancel">&larr; Back to password</button>
                </div>
              ` : (!isForgot && !isSignup ? `
                <div class="vd-ig-or">OR</div>
                <div style="text-align:center;">
                  <button type="button" class="vd-ig-forgot-link" id="btn-forgot-pass">Forgot password?</button>
                </div>
              ` : "")}
            </form>
          </div>

          ${!isForgot ? `
            <div class="vd-ig-switch-card">
              ${isSignup
          ? `Have an account? <button type="button" class="vd-ig-link" id="auth-tab-login">Log in</button>`
          : `Don't have an account? <button type="button" class="vd-ig-link" id="auth-tab-signup">Sign up</button>`}
            </div>
          ` : ""}

          <div style="text-align:center;padding-top:4px;">
            <button type="button" class="auth-link-btn" id="btn-watch-guide-auth" style="font-size:12px;">
              Watch App Overview &amp; APK Install Guide
            </button>
          </div>
        </div>
      </div>
    `;

    vdSyncWaves(state.authMode, introNow);

    const switchAuthModeNano = (mode, evt, reverse = false) => {
      if (state.nanoEnabled !== false && typeof window.triggerNano === "function") {
        window.triggerNano(evt, () => {
          state.authMode = mode;
          renderAuthScreen();
        }, Boolean(state.dark), reverse);
      } else {
        state.authMode = mode;
        renderAuthScreen();
      }
    };
    document.getElementById("auth-tab-login")?.addEventListener("click", (e) => switchAuthModeNano("login", e, true));
    document.getElementById("auth-tab-signup")?.addEventListener("click", (e) => switchAuthModeNano("signup", e, false));
    document.getElementById("btn-back-login")?.addEventListener("click", (e) => switchAuthModeNano("login", e, true));
    document.getElementById("btn-back-login-top")?.addEventListener("click", (e) => switchAuthModeNano("login", e, true));
    document.getElementById("btn-forgot-pass")?.addEventListener("click", (e) => switchAuthModeNano("forgot", e, false));
    document.getElementById("btn-open-legal")?.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); openLegalModal(); });
    document.getElementById("btn-watch-guide-auth")?.addEventListener("click", () => window.openVideoGuide());

    document.querySelectorAll("[data-srole]").forEach((b) => { b.onclick = () => { signupRole = b.getAttribute("data-srole"); renderAuthScreen(); }; });
    document.querySelectorAll("[data-lrole]").forEach((b) => { b.onclick = () => { loginRole = b.getAttribute("data-lrole"); renderAuthScreen(); }; });
    document.querySelectorAll("[data-lmethod]").forEach((b) => {
      b.onclick = () => {
        const currentEmail = document.getElementById("auth-identifier")?.value || "";
        loginMethod = b.getAttribute("data-lmethod");
        renderAuthScreen();
        const emailInp = document.getElementById("auth-identifier");
        if (emailInp && currentEmail) emailInp.value = currentEmail;
      };
    });
    document.querySelectorAll("[data-chan]").forEach((b) => { b.onclick = () => { contactChannel = b.getAttribute("data-chan"); renderAuthScreen(); }; });

    document.querySelectorAll(".toggle-pass-btn").forEach((btn) => {
      btn.onclick = () => {
        const inp = document.getElementById(btn.getAttribute("data-target"));
        if (inp) inp.type = inp.type === "password" ? "text" : "password";
      };
    });

    const minorCheck = document.getElementById("auth-minor-check");
    if (minorCheck) {
      minorCheck.onchange = () => {
        document.getElementById("guardian-inputs")?.classList.toggle("hidden", !minorCheck.checked);
      };
    }

    bindInstantValidTick(
      document.getElementById("auth-identifier"),
      (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)
    );
    bindInstantValidTick(
      document.getElementById("auth-otp"),
      (v) => /^\d{6}$/.test(v)
    );
    bindInstantValidTick(
      document.getElementById("auth-admin-otp"),
      (v) => /^\d{6}$/.test(v)
    );

    const sendOtpBtn = document.getElementById("btn-send-otp");
    if (sendOtpBtn) {
      sendOtpBtn.onclick = async () => {
        const inlineErr = document.getElementById("auth-inline-error");
        const showOtpErr = (msg) => {
          if (inlineErr) {
            inlineErr.textContent = msg;
            inlineErr.classList.remove("hidden");
          }
          showToast(msg);
        };
        if (inlineErr) {
          inlineErr.textContent = "";
          inlineErr.classList.add("hidden");
        }
        if (!checkRateLimit("sending OTP")) {
          showOtpErr("Too many OTP attempts. Please wait a moment.");
          return;
        }
        const idEl = document.getElementById("auth-identifier");
        const identifier = vdCleanLowerEmail(idEl?.value || "");
        if (idEl && idEl.value !== identifier) idEl.value = identifier;
        const hp = document.getElementById("auth-hp-website")?.value || "";
        if (!identifier) {
          showOtpErr("Enter your email address first.");
          return;
        }
        if (!vdIsStrictLowerEmail(identifier)) {
          showOtpErr("Enter a valid lowercase email address only.");
          return;
        }
        setButtonSendState(sendOtpBtn, "sending", "Sending...");
        try {
          const res = await apiFetch("/api/auth/send-otp", {
            method: "POST",
            body: JSON.stringify({ identifier, channel: contactChannel, purpose: state.authMode, website: hp })
          });
          setButtonSendState(sendOtpBtn, "sent", "OTP Sent ✓");
          showToast(res.devOtp ? `OTP sent (Test OTP: ${res.devOtp})` : "OTP sent.");
        } catch (err) {
          setButtonSendState(sendOtpBtn, "reset");
          showOtpErr(err?.message || "Could not send OTP. Please try again.");
        }
      };
    }

    if (admin2faSession) {
      const idEl = document.getElementById("auth-identifier");
      if (idEl) {
        idEl.value = "";
        idEl.disabled = true;
        idEl.removeAttribute("required");
      }
      const pwEl = document.getElementById("auth-password");
      if (pwEl) {
        pwEl.value = "";
        pwEl.disabled = true;
        pwEl.removeAttribute("required");
      }
      const slideWrap = document.getElementById("vd-2fa-slide-wrap");
      if (slideWrap) {
        requestAnimationFrame(() => slideWrap.classList.add("is-open"));
      }
      const otpBox = document.getElementById("auth-admin-otp");
      if (otpBox) {
        otpBox.value = "";
        otpBox.addEventListener("input", () => {
          const cleaned = String(otpBox.value || "").replace(/\D/g, "").slice(0, 6);
          if (otpBox.value !== cleaned) otpBox.value = cleaned;
        });
        setTimeout(() => otpBox.focus(), 180);
      }
      const resendBtn = document.getElementById("btn-admin-2fa-resend");
      if (resendBtn) {
        resendBtn.disabled = admin2faCooldownLeft > 0;
        resendBtn.onclick = async () => {
          if (admin2faCooldownLeft > 0 || !admin2faSession) return;
          const errBox = document.getElementById("auth-inline-error");
          if (errBox) { errBox.textContent = ""; errBox.classList.add("hidden"); }
          resendBtn.disabled = true;
          resendBtn.textContent = "Sending...";
          try {
            const r = await apiFetch("/api/admin/login", {
              method: "POST",
              body: JSON.stringify({ email: admin2faSession.email, password: admin2faSession.password, website: admin2faSession.hp || "" })
            });
            if (!r || !r.requires2fa || !r.challengeId) {
              throw new Error((r && r.error) || "Could not resend OTP.");
            }
            admin2faSession.challengeId = r.challengeId;
            admin2faSession.maskedEmail = r.maskedEmail || admin2faSession.maskedEmail;
            if (otpBox) { otpBox.value = ""; otpBox.focus(); }
            startAdmin2faCooldown(30);
          } catch (err) {
            resendBtn.disabled = false;
            resendBtn.textContent = "Resend OTP";
            if (errBox) {
              errBox.textContent = (err && err.message) || "Failed to resend OTP.";
              errBox.classList.remove("hidden");
            }
          }
        };
      }
      const cancelBtn = document.getElementById("btn-admin-2fa-cancel");
      if (cancelBtn) {
        cancelBtn.onclick = () => {
          stopAdmin2faCooldown();
          admin2faSession = null;
          renderAuthScreen();
        };
      }
    }

    document.getElementById("vargdesk-auth-form").onsubmit = async (e) => {
      e.preventDefault();
      if (!checkRateLimit("authenticating")) return;

      if (admin2faSession) {
        const errBox = document.getElementById("auth-inline-error");
        const submitBtn = document.getElementById("auth-submit-btn");
        const otpBox = document.getElementById("auth-admin-otp");
        const code = String((otpBox && otpBox.value) || "").replace(/\D/g, "").slice(0, 6);
        if (code.length !== 6) {
          if (errBox) {
            errBox.textContent = "Please enter all 6 digits of your Admin 2FA OTP.";
            errBox.classList.remove("hidden");
          }
          if (otpBox) otpBox.focus();
          return;
        }
        if (errBox) { errBox.textContent = ""; errBox.classList.add("hidden"); }
        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Verifying..."; }
        try {
          const vr = await apiFetch("/api/admin/verify-2fa", {
            method: "POST",
            body: JSON.stringify({ challengeId: admin2faSession.challengeId, otp: code, website: admin2faSession.hp || "" })
          });
          if (!vr || !vr.ok || !vr.token) {
            throw new Error((vr && vr.error) || "Admin verification failed.");
          }
          stopAdmin2faCooldown();
          admin2faSession = null;
          state.user = vr.user;
          state.adminToken = vr.token;
          state.adminTab = state.adminTab || "dashboard";
          saveState();
          resetAdminInactivityTimer();
          try {
            await syncFromBackend();
          } catch (syncErr) { }
          tourLoginFlag = true;
          goHome();
        } catch (err) {
          const msg = (err && err.message) || "Verification failed. Please try again.";
          if (errBox) {
            errBox.textContent = msg;
            errBox.classList.remove("hidden");
          }
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "Verify & Sign In"; }
          if (/expired|mismatch|wrong codes|sign in again|locked/i.test(msg)) {
            stopAdmin2faCooldown();
            admin2faSession = null;
            renderAuthScreen();
            const newErrBox = document.getElementById("auth-inline-error");
            if (newErrBox) { newErrBox.textContent = msg; newErrBox.classList.remove("hidden"); }
            return;
          }
          if (otpBox) { otpBox.value = ""; otpBox.focus(); }
        }
        return;
      }

      const identifier = (document.getElementById("auth-identifier")?.value || "").trim();
      const password = document.getElementById("auth-password")?.value || "";
      const otp = (document.getElementById("auth-otp")?.value || "").trim();
      const hp = document.getElementById("auth-hp-website")?.value || "";

      if (state.authMode === "forgot") {
        try {
          await apiFetch("/api/auth/reset-password", {
            method: "POST",
            body: JSON.stringify({ identifier, otp, newPassword: password, website: hp })
          });
          showToast("Password reset! Please sign in.");
          state.authMode = "login";
          renderAuthScreen();
        } catch (err) {
          showToast(err.message);
        }
        return;
      }

      const proceedAuth = async () => {
        try {
          if (state.authMode === "login") {
            if (loginMethod === "otp" && !admin2faSession) {
              const idEl = document.getElementById("auth-identifier");
              const cleanEmail = vdCleanLowerEmail(idEl?.value || identifier);
              if (idEl && idEl.value !== cleanEmail) idEl.value = cleanEmail;
              const inlineErr = document.getElementById("auth-inline-error");
              const showErr = (msg) => {
                if (inlineErr) { inlineErr.textContent = msg; inlineErr.classList.remove("hidden"); }
                showToast(msg);
              };
              if (inlineErr) { inlineErr.textContent = ""; inlineErr.classList.add("hidden"); }
              if (!cleanEmail || !vdIsStrictLowerEmail(cleanEmail)) {
                showErr("Enter a valid lowercase email address only.");
                return;
              }
              const sBtn = document.getElementById("auth-submit-btn");
              if (sBtn) sBtn.disabled = true;
              try {
                await apiFetch("/api/auth/send-otp", {
                  method: "POST",
                  body: JSON.stringify({ identifier: cleanEmail, channel: "email", purpose: "login", website: hp })
                });
                const useNano = state.nanoEnabled !== false && typeof window.triggerNano === "function";
                if (useNano && sBtn) {
                  const r = sBtn.getBoundingClientRect();
                  window.triggerNano(
                    { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 },
                    () => openOtpVerifyScreen(cleanEmail, hp, true),
                    Boolean(state.dark),
                    false
                  );
                } else {
                  openOtpVerifyScreen(cleanEmail, hp, false);
                }
              } catch (otpErr) {
                showErr(otpErr?.message || "Could not send OTP. Please try again.");
              } finally {
                if (sBtn) sBtn.disabled = false;
              }
              return;
            }
            if (loginMethod === "password" && contactChannel === "email") {
              try {
                const loginBtn = document.getElementById("auth-submit-btn");
                const origLoginLabel = loginBtn ? loginBtn.textContent : "Log in";
                if (loginBtn) { loginBtn.disabled = true; loginBtn.textContent = "Checking..."; }
                const adminCtrl = typeof AbortController !== "undefined" ? new AbortController() : null;
                const adminTimer = adminCtrl ? setTimeout(() => adminCtrl.abort(), 60000) : null;
                let adminRes;
                try {
                  adminRes = await apiFetch("/api/admin/login", {
                    method: "POST",
                    signal: adminCtrl ? adminCtrl.signal : undefined,
                    body: JSON.stringify({ email: identifier.toLowerCase(), password })
                  });
                } finally {
                  if (adminTimer) clearTimeout(adminTimer);
                  if (loginBtn) { loginBtn.disabled = false; loginBtn.textContent = origLoginLabel; }
                }
                if (adminRes && adminRes.requires2fa && adminRes.challengeId) {
                  admin2faSession = {
                    challengeId: adminRes.challengeId,
                    maskedEmail: adminRes.maskedEmail || identifier,
                    email: identifier.toLowerCase(),
                    password,
                    hp
                  };
                  startAdmin2faCooldown(30);
                  renderAuthScreen();
                  return;
                }
                if (adminRes && adminRes.ok && adminRes.token) {
                  state.user = adminRes.user;
                  state.adminToken = adminRes.token;
                  state.adminTab = state.adminTab || "dashboard";
                  saveState();
                  resetAdminInactivityTimer();
                  await syncFromBackend();
                  tourLoginFlag = true;
                  goHome();
                  return;
                }
              } catch (adminErr) {
                const msg = (adminErr && adminErr.name === "AbortError")
                  ? "Server took too long to respond (60s). Please try again or check Render logs."
                  : (adminErr.message || "");
                if (!/Not an admin account/i.test(msg)) {
                  const box = document.getElementById("auth-inline-error");
                  if (box) { box.textContent = msg; box.classList.remove("hidden"); }
                  showToast(msg);
                  return;
                }
              }
            }

            if (loginMethod === "otp" && !otp) {
              const box = document.getElementById("auth-inline-error");
              if (box) { box.textContent = "Enter your 6-digit OTP."; box.classList.remove("hidden"); }
              showToast("Please enter your 6-digit OTP.");
              return;
            }
            if (loginMethod === "password" && !password) {
              const box = document.getElementById("auth-inline-error");
              if (box) { box.textContent = "Enter your password."; box.classList.remove("hidden"); }
              showToast("Please enter your password.");
              return;
            }

            const res = await apiFetch("/api/auth/login", {
              method: "POST",
              body: JSON.stringify({
                identifier,
                password: loginMethod === "password" ? password : "",
                otp: loginMethod === "otp" ? otp : "",
                loginMethod,
                website: hp
              })
            });
            state.user = res.user;
            state.userToken = res.token || "";
            if (res.user?.role === "teacher" && !state.coaching?.name) state.needsCoachingSetup = true;
            saveState();
            await syncFromBackend();
            tourLoginFlag = true;
            const launchBtn = document.getElementById("auth-submit-btn");
            vdPlayLoginArrowTransition(launchBtn, () => {
              goHome();
              if (state.needsCoachingSetup) openCoachingSetupModal();
            });
          } else {
            if (!otp) { showToast("Please enter the OTP to verify your " + contactChannel + "."); return; }
            const name = (document.getElementById("auth-name")?.value || "").trim();
            const isMinor = signupRole === "student" && Boolean(document.getElementById("auth-minor-check")?.checked);
            const guardianName = signupRole === "student" ? (document.getElementById("auth-g-name")?.value || "").trim() : "";
            const guardianContact = signupRole === "student" ? (document.getElementById("auth-g-contact")?.value || "").trim() : "";
            if (isMinor && (!guardianName || !guardianContact)) {
              showToast("Parent/Guardian details required for under-18 students.");
              return;
            }
            const res = await apiFetch("/api/auth/signup", {
              method: "POST",
              body: JSON.stringify({
                name,
                email: contactChannel === "email" ? identifier : null,
                phone: contactChannel === "phone" ? identifier : null,
                password,
                role: signupRole,
                batchId: null,
                isMinor,
                guardianName,
                guardianContact,
                otp,
                website: hp
              })
            });
            state.user = res.user;
            state.userToken = res.token || "";
            saveState();
            await syncFromBackend();
            tourLoginFlag = true;
            goHome();
          }
        } catch (err) {
          showToast(err.message);
        }
      };

      if (state.authMode === "signup") {
        const termsChecked = document.getElementById("auth-terms-check")?.checked;
        if (!state.legalAccepted || !termsChecked) {
          openLegalModal(proceedAuth);
        } else {
          await proceedAuth();
        }
      } else {
        await proceedAuth();
      }
    };
  }

  function openLegalModal(onAccept) {
    pendingConsentCallback = onAccept || null;
    const modal = document.getElementById("modal-legal");
    const body = document.getElementById("legal-modal-body");
    if (body) body.innerHTML = LEGAL_POLICY_HTML;
    if (modal) modal.classList.remove("hidden");
    window.startPolicyDictation();
  }

  window.startPolicyDictation = function () {
    clearInterval(dictationTimer);
    dictationElapsed = 0;
    dictationPaused = false;
    const fill = document.getElementById("dictation-progress-fill");
    const status = document.getElementById("dictation-status");
    const acceptBtn = document.getElementById("legal-accept-btn");
    const playBtn = document.getElementById("dictation-play-btn");
    if (fill) fill.style.width = "0%";
    if (status) status.textContent = "Listening... 0%";
    if (acceptBtn) acceptBtn.disabled = true;
    if (playBtn) playBtn.textContent = "Pause Audio";

    let ttsActive = false;
    let finished = false;
    const finishDictation = () => {
      if (finished) return;
      finished = true;
      clearInterval(dictationTimer);
      if (fill) fill.style.width = "100%";
      if (status) status.textContent = "Completed 100%";
      if (acceptBtn) acceptBtn.disabled = false;
    };

    const nativeTts = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TextToSpeech;
    if (nativeTts && typeof nativeTts.speak === "function") {
      ttsActive = true;
      try {
        nativeTts.stop().catch(() => { }).finally(() => {
          nativeTts.speak({ text: LEGAL_DICTATION_TEXT, lang: "en-IN", rate: 1.0, volume: 1.0 })
            .then(() => { if (!dictationPaused) finishDictation(); })
            .catch(() => { ttsActive = false; });
        });
      } catch (e) { ttsActive = false; }
    } else if ("speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined") {
      ttsActive = true;
      try {
        window.speechSynthesis.cancel();
        let speechStarted = false;
        const speakNow = () => {
          if (speechStarted) return;
          const u = new SpeechSynthesisUtterance(LEGAL_DICTATION_TEXT);
          u.lang = "en-IN";
          u.volume = 1;
          u.rate = 1.0;
          u.onstart = () => { speechStarted = true; };
          u.onend = () => { if (!dictationPaused) finishDictation(); };
          u.onerror = () => {
            if (!speechStarted) return;
            ttsActive = false;
            if (status) status.textContent = "Reading mode (tap Replay for audio)";
          };
          window._vdUtterance = u;
          window.speechSynthesis.speak(u);
        };
        const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
        if (voices.length) {
          setTimeout(speakNow, 50);
        } else {
          window.speechSynthesis.onvoiceschanged = () => {
            window.speechSynthesis.onvoiceschanged = null;
            if (!speechStarted) speakNow();
          };
          setTimeout(speakNow, 50);
        }
      } catch (e) { ttsActive = false; }
    } else if (status) {
      status.textContent = "Please read policy below...";
    }

    const totalMs = Math.max(15000, LEGAL_DICTATION_TEXT.split(/\s+/).length * 430);
    dictationTimer = setInterval(() => {
      if (dictationPaused || finished) return;
      dictationElapsed += 200;
      const rawPct = Math.round((dictationElapsed / totalMs) * 100);
      const maxWaitMs = totalMs + 15000;
      const pct = ttsActive && dictationElapsed < maxWaitMs ? Math.min(95, rawPct) : Math.min(100, rawPct);
      if (fill) fill.style.width = pct + "%";
      if (status) status.textContent = pct < 100 ? `Listening... ${pct}%` : "Completed 100%";
      if (pct >= 100) finishDictation();
    }, 200);
  };

  window.togglePolicyDictation = function () {
    dictationPaused = !dictationPaused;
    const playBtn = document.getElementById("dictation-play-btn");
    if (playBtn) playBtn.textContent = dictationPaused ? "Resume Audio" : "Pause Audio";
    const nativeTts = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TextToSpeech;
    if (nativeTts && typeof nativeTts.stop === "function") {
      if (dictationPaused) nativeTts.stop().catch(() => { });
      else nativeTts.speak({ text: LEGAL_DICTATION_TEXT, lang: "en-IN", rate: 1.0, volume: 1.0 }).catch(() => { });
    } else if ("speechSynthesis" in window) {
      if (dictationPaused) window.speechSynthesis.pause();
      else window.speechSynthesis.resume();
    }
  };

  window.closeLegalModal = function () {
    clearInterval(dictationTimer);
    const nativeTts = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TextToSpeech;
    if (nativeTts && typeof nativeTts.stop === "function") nativeTts.stop().catch(() => { });
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    document.getElementById("modal-legal")?.classList.add("hidden");
  };

  window.acceptDictatedPolicy = function () {
    state.legalAccepted = true;
    saveState();
    window.closeLegalModal();
    const chk = document.getElementById("auth-terms-check");
    if (chk) chk.checked = true;
    if (pendingConsentCallback) {
      const cb = pendingConsentCallback;
      pendingConsentCallback = null;
      cb();
    }
  };

  window.goHome = function (ev) {
    if (!state.user) { renderAuthScreen(); return; }
    if (!checkRateLimit("navigating home")) return;
    runTransition(() => {
      updateHeader();
      setActiveDock("nav-btn-home");
      showOnlyScreen("screen-home");
      renderHomeContent();
      startLiveStatusWatcher();
      if (state.user?.role === "teacher" && state.needsCoachingSetup) openCoachingSetupModal();
      setTimeout(maybeStartTour, 450);
    }, ev, false, false);
  };

  window.copyBatchCode = function (code, ev) {
    if (ev) ev.stopPropagation();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(() => showToast(`Copied Batch ID: ${code}`));
    } else {
      showToast(`Batch ID: ${code}`);
    }
  };

  window.joinBatchByCode = async function (btnEl) {
    if (!checkRateLimit("joining batch")) return;
    const input = document.getElementById("join-batch-code-input");
    const code = (input?.value || "").trim().toUpperCase();
    if (!code) { showToast("Enter a Batch ID first."); return; }
    const btn = btnEl || document.getElementById("join-batch-btn");
    const origLabel = btn ? btn.textContent : "Join Batch";
    if (btn) { btn.disabled = true; btn.textContent = "Joining..."; }
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 20000) : null;
    let res;
    try {
      res = await apiFetch("/api/batches/join", {
        method: "POST",
        signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({ code, userId: state.user?.id, userName: state.user?.name })
      });
    } catch (e) {
      const msg = e && e.name === "AbortError"
        ? "Server is waking up. Please tap Join Batch again in a few seconds."
        : (e?.message || `No batch found with ID "${code}".`);
      showToast(msg);
      return;
    } finally {
      if (timer) clearTimeout(timer);
      if (btn) { btn.disabled = false; btn.textContent = origLabel; }
    }
    const found = res && res.batch;
    if (!found) {
      showToast(`No batch found with ID "${code}".`);
      return;
    }
    if (!Array.isArray(state.batches)) state.batches = [];
    const existingIdx = state.batches.findIndex((b) => b.id === found.id);
    if (existingIdx >= 0) state.batches[existingIdx] = { ...state.batches[existingIdx], ...found };
    else state.batches.push(found);
    if (state.user) state.user.batch_id = found.id;
    state.selectedBatchId = found.id;
    if (!Array.isArray(found.members)) found.members = [];
    if (state.user?.name && !found.members.some((m) => m.name === state.user.name)) {
      found.members.push({ id: state.user.id || Date.now(), name: state.user.name, role: state.user.role || "student" });
    }
    saveState();
    startLiveStatusWatcher();
    showToast(`Joined ${found.name}`);
    window.openBatch(found.id, "assignments");
  };

  async function loadAdminDashboardData() {
    if (!state.user || state.user.role !== "admin") return;
    isAdminLoading = true;
    try {
      const [ovRes, bugsRes] = await Promise.all([
        apiFetch("/api/admin/overview").catch(() => null),
        apiFetch("/api/admin/bugs").catch(() => null)
      ]);
      if (ovRes && ovRes.ok) {
        adminStats = ovRes.stats || null;
        adminConfig = ovRes.config || null;
      }
      if (bugsRes && bugsRes.ok && Array.isArray(bugsRes.bugs)) {
        adminBugs = bugsRes.bugs;
      }
    } catch (e) {}
  }

  function runFrontendBugChecks() {
    const localIssues = [];
    const requiredIds = ["screen-auth", "screen-home", "screen-batch", "screen-subscription", "screen-settings", "live-window"];
    const missingIds = requiredIds.filter((id) => !document.getElementById(id));
    if (missingIds.length) {
      localIssues.push({
        id: "local_dom",
        source: "frontend",
        severity: "critical",
        title: "Missing DOM Containers",
        message: "Missing elements: " + missingIds.join(", "),
        count: 1,
        lastSeen: new Date().toISOString(),
        localOnly: true
      });
    }
    try {
      localStorage.setItem("vargdesk_probe", "1");
      localStorage.removeItem("vargdesk_probe");
    } catch (e) {
      localIssues.push({
        id: "local_storage",
        source: "frontend",
        severity: "critical",
        title: "localStorage Unavailable",
        message: e.message || "Storage write blocked",
        count: 1,
        lastSeen: new Date().toISOString(),
        localOnly: true
      });
    }
    if (typeof RTCPeerConnection === "undefined") {
      localIssues.push({
        id: "local_webrtc",
        source: "frontend",
        severity: "warning",
        title: "WebRTC Not Supported",
        message: "RTCPeerConnection is unavailable in this browser.",
        count: 1,
        lastSeen: new Date().toISOString(),
        localOnly: true
      });
    }
    if (typeof MediaRecorder === "undefined") {
      localIssues.push({
        id: "local_recorder",
        source: "frontend",
        severity: "warning",
        title: "MediaRecorder Unavailable",
        message: "Class recording is not supported in this browser.",
        count: 1,
        lastSeen: new Date().toISOString(),
        localOnly: true
      });
    }
    return localIssues;
  }


  window.switchAdminTab = async function (tab) {
    state.adminTab = tab;
    adminMobileNavOpen = false;
    adminSearchQuery = "";
    saveState();
    renderHomeContent();
    await loadAdminTabData(tab);
    renderHomeContent();
  };

  window.toggleAdminMobileNav = function () {
    adminMobileNavOpen = !adminMobileNavOpen;
    renderHomeContent();
  };

  async function loadAdminTabData(tab) {
    if (!state.user || state.user.role !== "admin") return;
    isAdminLoading = true;
    try {
      if (tab === "dashboard") {
        await loadAdminDashboardData();
      } else if (isAdminLoading && (
        (tab === "teachers" && !adminDataCache.teachers) ||
        (tab === "students" && !adminDataCache.students) ||
        (tab === "live" && !adminDataCache.liveClasses) ||
        (tab === "notifications" && !adminDataCache.notifications) ||
        (tab === "complaints" && !adminDataCache.complaints) ||
        (tab === "content" && !adminDataCache.content) ||
        (tab === "security" && !adminDataCache.security)
      )) {
        mainHtml = renderSkeleton("rows", 5);
      } else if (tab === "teachers") {
        const r = await apiFetch("/api/admin/teachers");
        adminDataCache.teachers = r.teachers || [];
      } else if (tab === "students") {
        const r = await apiFetch("/api/admin/students");
        adminDataCache.students = r.students || [];
      } else if (tab === "live") {
        const r = await apiFetch("/api/admin/live-classes");
        adminDataCache.liveClasses = r;
      } else if (tab === "notifications") {
        const r = await apiFetch("/api/admin/notifications");
        adminDataCache.notifications = r.notifications || [];
      } else if (tab === "complaints") {
        const r = await apiFetch("/api/admin/complaints");
        adminDataCache.complaints = r.complaints || [];
      } else if (tab === "billing") {
        const r = await apiFetch("/api/admin/billing");
        adminDataCache.billing = r || null;
      } else if (tab === "analytics") {
        const r = await apiFetch("/api/admin/analytics");
        adminDataCache.analytics = r.analytics || null;
      } else if (tab === "content") {
        const r = await apiFetch("/api/admin/content");
        adminDataCache.content = r.content || null;
      } else if (tab === "security") {
        const r = await apiFetch("/api/admin/security");
        adminDataCache.security = r;
      } else if (tab === "settings") {
        const r = await apiFetch("/api/admin/settings");
        adminDataCache.settings = r.settings || null;
      }
    } catch (e) {
      if (/unauthorized|expired/i.test(e.message || "")) {
        window.signOutUser();
      }
    }
    finally { isAdminLoading = false; }
  }

  window.adminUpdateTeacher = async function (id, payload, confirmMsg) {
    if (confirmMsg && !confirm(confirmMsg)) return;
    try {
      await apiFetch(`/api/admin/teachers/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) });
      await loadAdminTabData("teachers");
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminEditTeacherPrompt = async function (id) {
    const t = adminDataCache.teachers.find((x) => String(x.id) === String(id));
    if (!t) return;
    const name = prompt("Teacher Name:", t.name || "");
    if (name === null) return;
    const subject = prompt("Subject:", t.subject || "");
    if (subject === null) return;
    const location = prompt("Location:", t.location || "");
    if (location === null) return;
    await window.adminUpdateTeacher(id, { name, subject, location });
  };

  window.adminDeleteTeacher = async function (id, name) {
    const typed = prompt(`Type DELETE to permanently remove teacher "${name}" and their data:`);
    if (typed !== "DELETE") return;
    try {
      await apiFetch(`/api/admin/teachers/${encodeURIComponent(id)}`, { method: "DELETE" });
      await loadAdminTabData("teachers");
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminUpdateStudent = async function (id, payload, confirmMsg) {
    if (confirmMsg && !confirm(confirmMsg)) return;
    try {
      await apiFetch(`/api/admin/students/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) });
      await loadAdminTabData("students");
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminDeleteStudent = async function (id, name) {
    const typed = prompt(`Type DELETE to permanently remove student "${name}":`);
    if (typed !== "DELETE") return;
    try {
      await apiFetch(`/api/admin/students/${encodeURIComponent(id)}`, { method: "DELETE" });
      await loadAdminTabData("students");
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminForceEndLive = async function (batchId) {
    const reason = prompt("Enter reason for ending this live session:");
    if (!reason || !reason.trim()) return;
    if (!confirm(`End live session ${batchId}? All participants will be disconnected.`)) return;
    try {
      await apiFetch(`/api/admin/live-classes/${encodeURIComponent(batchId)}/end`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() })
      });
      await loadAdminTabData("live");
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminSendNotification = async function () {
    const target = document.getElementById("adm-notif-target")?.value || "all";
    const titleEl = document.getElementById("adm-notif-title");
    const msgEl = document.getElementById("adm-notif-msg");
    const schedEl = document.getElementById("adm-notif-schedule");
    const btn = document.getElementById("adm-notif-send-btn");
    const title = (titleEl?.value || "").trim();
    const message = (msgEl?.value || "").trim();
    const scheduledFor = schedEl?.value || "";
    if (!title || !message) { alert("Enter notification title and message."); return; }
    setButtonSendState(btn, "sending", "Sending...");
    try {
      await apiFetch("/api/admin/notifications", {
        method: "POST",
        body: JSON.stringify({ target, title, message, scheduledFor: scheduledFor || null })
      });
      if (titleEl) titleEl.value = "";
      if (msgEl) msgEl.value = "";
      if (schedEl) schedEl.value = "";
      setButtonSendState(btn, "sent", "Sent ✓");
      await Promise.all([loadAdminTabData("notifications"), loadPublicPlatformConfig()]);
      setTimeout(() => renderHomeContent(), 750);
    } catch (e) {
      setButtonSendState(btn, "reset");
      alert(e.message);
    }
  };

  window.adminDeleteNotification = async function (id) {
    if (!id) return;
    if (!confirm("Delete this notification permanently?")) return;
    try {
      await apiFetch(`/api/admin/notifications/${encodeURIComponent(id)}`, {
        method: "DELETE"
      });
      if (Array.isArray(adminDataCache.notifications)) {
        adminDataCache.notifications = adminDataCache.notifications.filter((n) => String(n.id) !== String(id));
      }
      await loadPublicPlatformConfig();
      await loadAdminTabData("notifications");
      renderHomeContent();
    } catch (e) {
      alert(e.message || "Failed to delete notification.");
    }
  };

  window.adminUpdateComplaint = async function (id, status) {
    const inp = document.getElementById("adm-comp-resp-" + id);
    const response = inp ? inp.value.trim() : "";
    try {
      await apiFetch(`/api/admin/complaints/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status, response })
      });
      await loadAdminTabData("complaints");
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminExportAnalyticsCsv = function () {
    const a = adminDataCache.analytics;
    if (!a) return;
    const rows = [
      ["Metric", "Value"],
      ["Total Registered Users", a.totalUsers],
      ["Teachers", a.teachers],
      ["Students", a.students],
      ["Daily Registrations (24h)", a.dailyRegs],
      ["Weekly Registrations (7d)", a.weeklyRegs],
      ["Monthly Registrations (30d)", a.monthlyRegs],
      ["Total Batches", a.totalBatches],
      ["Live Classes Conducted", a.liveClassesConducted],
      ["Total Attendance Logs", a.totalAttendanceLogs],
      ["Present Logs", a.presentCount],
      ["Distracted Logs", a.distractedCount]
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "vargdesk-analytics-report.csv";
    link.click();
  };

  window.adminExportAnalyticsPdf = function () {
    window.print();
  };


  window.adminAddSubPlan = async function () {
    const name = (document.getElementById("adm-plan-name")?.value || "").trim();
    const price = Number(document.getElementById("adm-plan-price")?.value || 0);
    const cycle = document.getElementById("adm-plan-cycle")?.value || "monthly";
    const maxBatches = Number(document.getElementById("adm-plan-batches")?.value || 5);
    const maxStudents = Number(document.getElementById("adm-plan-students")?.value || 50);
    const badge = (document.getElementById("adm-plan-badge")?.value || "").trim();
    if (!name) { showToast("Enter a plan name."); return; }
    try {
      await apiFetch("/api/admin/subscriptions/plans", {
        method: "POST",
        body: JSON.stringify({ name, price, cycle, maxBatches, maxStudents, badge, active: true })
      });
      showToast("Plan saved.");
      await loadAdminTabData("billing");
      renderHomeScreen();
    } catch (e) { showToast(e.message); }
  };

  window.adminToggleSubPlan = async function (id, active) {
    try {
      await apiFetch("/api/admin/subscriptions/plans/" + encodeURIComponent(id), {
        method: "PATCH",
        body: JSON.stringify({ active: Boolean(active) })
      });
      await loadAdminTabData("billing");
      renderHomeScreen();
    } catch (e) { showToast(e.message); }
  };

  window.adminDeleteSubPlan = async function (id) {
    if (!confirm("Delete this subscription plan?")) return;
    try {
      await apiFetch("/api/admin/subscriptions/plans/" + encodeURIComponent(id), { method: "DELETE" });
      await loadAdminTabData("billing");
      renderHomeScreen();
    } catch (e) { showToast(e.message); }
  };

  window.adminRecordPayment = async function () {
    const userEmail = (document.getElementById("adm-pay-email")?.value || "").trim();
    const planName = document.getElementById("adm-pay-plan")?.value || "Pro Teacher";
    const amount = Number(document.getElementById("adm-pay-amount")?.value || 0);
    const method = document.getElementById("adm-pay-method")?.value || "UPI";
    const status = document.getElementById("adm-pay-status")?.value || "success";
    const txnId = (document.getElementById("adm-pay-txn")?.value || "").trim();
    try {
      await apiFetch("/api/admin/payments", {
        method: "POST",
        body: JSON.stringify({ userEmail, planName, amount, method, status, txnId })
      });
      showToast("Transaction recorded.");
      await loadAdminTabData("billing");
      renderHomeScreen();
    } catch (e) { showToast(e.message); }
  };

  window.adminUpdatePaymentStatus = async function (id, status) {
    try {
      await apiFetch("/api/admin/payments/" + encodeURIComponent(id), {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      showToast("Transaction updated.");
      await loadAdminTabData("billing");
      renderHomeScreen();
    } catch (e) { showToast(e.message); }
  };

  window.adminExportPaymentsCsv = function () {
    const list = (adminDataCache.billing && adminDataCache.billing.payments) || [];
    const rows = [["Txn ID", "User Email", "Plan", "Amount (INR)", "Method", "Status", "Date"]];
    list.forEach((p) => rows.push([p.txnId, p.userEmail, p.planName, p.amount, p.method, p.status, p.createdAt]));
    const csv = rows.map((r) => r.map((v) => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "vargdesk-payments-report.csv";
    a.click();
  };

  window.adminSaveContent = async function () {
    const bannerText = (document.getElementById("adm-cnt-banner")?.value || "").trim();
    const subjectsText = (document.getElementById("adm-cnt-subjects")?.value || "").trim();
    const importantInfo = (document.getElementById("adm-cnt-info")?.value || "").trim();
    const promoContent = (document.getElementById("adm-cnt-promo")?.value || "").trim();
    const faqQ = (document.getElementById("adm-cnt-faq-q")?.value || "").trim();
    const faqA = (document.getElementById("adm-cnt-faq-a")?.value || "").trim();

    const cur = adminDataCache.content || { banners: [], faqs: [], subjects: [] };
    const banners = bannerText ? [{ id: "ban_" + Date.now(), text: bannerText }] : [];
    const subjects = subjectsText ? subjectsText.split(",").map((s) => s.trim()).filter(Boolean) : cur.subjects;
    const faqs = Array.isArray(cur.faqs) ? cur.faqs.slice() : [];
    if (faqQ && faqA) faqs.push({ id: "faq_" + Date.now(), q: faqQ, a: faqA });

    try {
      const r = await apiFetch("/api/admin/content", {
        method: "PUT",
        body: JSON.stringify({ banners, subjects, importantInfo, promoContent, faqs })
      });
      adminDataCache.content = r.content;
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminAddSubAdmin = async function () {
    const name = (document.getElementById("adm-sec-name")?.value || "").trim();
    const email = (document.getElementById("adm-sec-email")?.value || "").trim();
    const password = document.getElementById("adm-sec-pass")?.value || "";
    const adminRole = document.getElementById("adm-sec-role")?.value || "moderator";
    try {
      await apiFetch("/api/admin/security/admins", {
        method: "POST",
        body: JSON.stringify({ name, email, password, adminRole })
      });
      await loadAdminTabData("security");
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminRemoveSubAdmin = async function (id) {
    if (!confirm("Remove this admin account?")) return;
    try {
      await apiFetch(`/api/admin/security/admins/${encodeURIComponent(id)}`, { method: "DELETE" });
      await loadAdminTabData("security");
      renderHomeContent();
    } catch (e) { alert(e.message); }
  };

  window.adminChangePrimaryPassword = async function () {
    const currentPassword = document.getElementById("adm-cur-pass")?.value || "";
    const newPassword = document.getElementById("adm-new-pass")?.value || "";
    try {
      await apiFetch("/api/admin/security/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword })
      });
      alert("Admin password updated.");
    } catch (e) { alert(e.message); }
  };

  window.adminSaveSettings = async function () {
    const payload = {
      maintenanceMode: Boolean(document.getElementById("adm-set-maint")?.checked),
      maintenanceMessage: (document.getElementById("adm-set-maint-msg")?.value || "").trim(),
      teacherVerificationRequired: Boolean(document.getElementById("adm-set-tver")?.checked),
      notificationsEnabled: Boolean(document.getElementById("adm-set-notif")?.checked),
      inactivityTimeoutMinutes: Number(document.getElementById("adm-set-timeout")?.value) || 15,
      privacyPolicyText: (document.getElementById("adm-set-privacy")?.value || "").trim(),
      termsText: (document.getElementById("adm-set-terms")?.value || "").trim()
    };
    try {
      const r = await apiFetch("/api/admin/settings", { method: "PUT", body: JSON.stringify(payload) });
      adminDataCache.settings = r.settings;
      await loadPublicPlatformConfig();
      renderHomeContent();
      alert("Settings saved.");
    } catch (e) { alert(e.message); }
  };

  window.refreshHostDashboard = async function () {
    await Promise.all([syncFromBackend(), loadAdminDashboardData()]);
    if (state.user?.role === "admin") renderHomeContent();
  };

  window.scanHostBugs = async function () {
    await loadAdminDashboardData();
    const localIssues = runFrontendBugChecks();
    for (const issue of localIssues) {
      if (!adminBugs.some((b) => b.title === issue.title)) {
        try {
          const r = await apiFetch("/api/admin/bugs", {
            method: "POST",
            body: JSON.stringify(issue)
          });
          if (r && r.bug) adminBugs.unshift(r.bug);
        } catch (e) {}
      }
    }
    if (state.user?.role === "admin") renderHomeContent();
  };

  window.resolveHostBug = async function (id) {
    try {
      await apiFetch(`/api/admin/bugs/${encodeURIComponent(id)}`, { method: "DELETE" });
      adminBugs = adminBugs.filter((b) => b.id !== id);
      if (state.user?.role === "admin") renderHomeContent();
    } catch (e) {}
  };

  window.clearHostBugs = async function () {
    try {
      await apiFetch("/api/admin/bugs/clear", { method: "POST" });
      adminBugs = [];
      if (state.user?.role === "admin") renderHomeContent();
    } catch (e) {}
  };

  window.runCompleteAppTest = async function () {
    if (hostTestRunning) return;
    hostTestRunning = true;
    hostTestResults = [];
    renderHomeContent();

    const recordTest = (name, status, ms, detail) => {
      hostTestResults.push({ name, status, ms, detail });
      renderHomeContent();
    };

    const runApiTest = async (name, path, validate) => {
      const t0 = performance.now();
      try {
        const res = await apiFetch(path);
        const ms = Math.round(performance.now() - t0);
        const info = validate ? validate(res) : "OK";
        recordTest(name, "PASS", ms, info);
      } catch (err) {
        const ms = Math.round(performance.now() - t0);
        recordTest(name, "FAIL", ms, err.message || "Request failed");
      }
    };

    await runApiTest("Backend Health (/api/health)", "/api/health", (r) => r.service || "Healthy");
    await runApiTest("Database: Users & Overview", "/api/admin/overview", (r) => {
      if (r && r.stats) adminStats = r.stats;
      if (r && r.config) adminConfig = r.config;
      return r && r.stats ? `${r.stats.totalUsers} users (${r.stats.teacherCount} teachers, ${r.stats.studentCount} students)` : "OK";
    });
    await runApiTest("Database: Batches", "/api/batches?role=admin", (r) => `${(r.batches || []).length} batches`);
    await runApiTest("Database: Assignments", "/api/assignments", (r) => `${(r.assignments || []).length} assignments`);
    await runApiTest("Database: Attendance Logs", "/api/attendance", (r) => `${(r.logs || []).length} logs`);
    await runApiTest("Database: Feedback", "/api/feedback", (r) => `${(r.feedback || []).length} entries`);
    await runApiTest("Database: Recordings", "/api/recordings", (r) => `${(r.recordings || []).length} recordings`);
    await runApiTest("Live Status API", "/api/live-status", (r) => `${(r.liveBatches || []).length} live batches`);
    await runApiTest("ICE / TURN Servers", "/api/ice-servers", (r) => {
      const list = r.iceServers || [];
      const hasTurn = list.some((s) => String(s.urls || "").includes("turn"));
      return `${list.length} servers (${hasTurn ? "STUN + TURN" : "STUN only"})`;
    });
    await runApiTest("Automatic Bug Detector API", "/api/admin/bugs", (r) => {
      if (r && Array.isArray(r.bugs)) adminBugs = r.bugs;
      return `${(r.bugs || []).length} logged bugs`;
    });

    const tSock = performance.now();
    try {
      const ioClient = await loadSocketIoScript();
      await new Promise((resolve, reject) => {
        const testSock = ioClient(API_BASE_URL, { transports: ["polling", "websocket"], reconnection: false, timeout: 6000 });
        const timer = setTimeout(() => { testSock.disconnect(); reject(new Error("Socket timeout")); }, 6000);
        testSock.on("connect", () => {
          clearTimeout(timer);
          testSock.disconnect();
          resolve();
        });
        testSock.on("connect_error", (err) => {
          clearTimeout(timer);
          testSock.disconnect();
          reject(err);
        });
      });
      recordTest("Socket.IO Live Signaling", "PASS", Math.round(performance.now() - tSock), "Handshake connected");
    } catch (err) {
      recordTest("Socket.IO Live Signaling", "FAIL", Math.round(performance.now() - tSock), err.message || "Socket failed");
    }

    const tClient = performance.now();
    const checks = [
      typeof RTCPeerConnection !== "undefined",
      typeof MediaRecorder !== "undefined",
      Boolean(window.indexedDB),
      Boolean(navigator.mediaDevices),
      navigator.onLine
    ];
    const okCount = checks.filter(Boolean).length;
    recordTest(
      "Client Media, Storage & Network",
      okCount === checks.length ? "PASS" : "WARN",
      Math.round(performance.now() - tClient),
      `${okCount}/${checks.length} capabilities ready`
    );

    hostTestRunning = false;
    renderHomeContent();
  };

  window.refreshAdminFeedback = async function () {
    if (!checkRateLimit("refreshing reviews")) return;
    try {
      const res = await apiFetch("/api/feedback");
      state.feedbackList = res.feedback || [];
      saveState();
      if (state.user?.role === "admin") renderHomeContent();
      else renderSettingsContent();
      showToast("Reviews updated.");
    } catch (err) {
      showToast(err.message);
    }
  };

  window.deleteFeedback = async function (id) {
    if (!checkRateLimit("deleting review")) return;
    try {
      await apiFetch(`/api/feedback/${encodeURIComponent(id)}`, { method: "DELETE" });
      state.feedbackList = state.feedbackList.filter((f) => f.id !== id);
      saveState();
      if (state.user?.role === "admin") renderHomeContent();
      else renderSettingsContent();
      showToast("Response deleted.");
    } catch (err) {
      showToast(err.message);
    }
  };

  window.deleteAdminFeedback = window.deleteFeedback;

  window.updateFeedbackCounter = function (el) {
    const counter = document.getElementById("fb-char-count");
    if (counter && el) counter.textContent = `${el.value.length}/500`;
  };

  function formatReviewTime(ts) {
    if (!ts) return "";
    try {
      return new Date(ts).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
    } catch (e) {
      return "";
    }
  }

  function renderHomeContent() {
    const el = document.getElementById("screen-home");
    if (!el || !state.user) return;

    if (state.user.role === "admin") {
      const tab = state.adminTab || "dashboard";
      const navItems = [
        { id: "dashboard", label: "Dashboard" },
        { id: "teachers", label: "Teacher Management" },
        { id: "students", label: "Student Management" },
        { id: "live", label: "Live Class Management" },
        { id: "notifications", label: "Notifications" },
        { id: "complaints", label: "Complaints & Feedback" },
        { id: "billing", label: "Subscriptions & Payments" },
        { id: "analytics", label: "Analytics & Reports" },
        { id: "content", label: "Content Management" },
        { id: "security", label: "Security & Admin Access" },
        { id: "settings", label: "General Settings" }
      ];

      let mainHtml = "";
      if (tab === "dashboard" && isAdminLoading && !adminStats) {
        mainHtml = renderSkeleton("admin-dashboard");
      } else if (tab === "dashboard") {
        const rl = getRateLimitState();
        const minsLeft = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (Date.now() - rl.windowStart)) / 60000));
        const totalUsers = adminStats ? adminStats.totalUsers : "...";
        const userSub = adminStats ? `${adminStats.teacherCount} Teachers · ${adminStats.studentCount} Students` : "Loading profiles...";
        const liveRoomsCount = adminStats ? adminStats.activeLiveRooms : 0;
        const livePeersCount = adminStats ? adminStats.activeLivePeers : 0;

        const localBugs = runFrontendBugChecks();
        const combinedBugs = adminBugs.concat(localBugs.filter((lb) => !adminBugs.some((b) => b.title === lb.title)));
        const critCount = combinedBugs.filter((b) => b.severity === "critical").length;
        const bugBadgeClass = critCount > 0 ? "host-badge-fail" : combinedBugs.length > 0 ? "host-badge-warn" : "host-badge-pass";
        const bugBadgeText = combinedBugs.length === 0 ? "0 Bugs Detected" : `${combinedBugs.length} Bug${combinedBugs.length === 1 ? "" : "s"} Found`;

        const passCount = hostTestResults.filter((t) => t.status === "PASS").length;
        const failCount = hostTestResults.filter((t) => t.status === "FAIL").length;
        const testBadgeClass = hostTestRunning ? "host-badge-warn" : failCount > 0 ? "host-badge-fail" : hostTestResults.length > 0 ? "host-badge-pass" : "host-badge-warn";
        const testBadgeText = hostTestRunning
          ? `Running (${hostTestResults.length}/12)...`
          : hostTestResults.length > 0
            ? `${passCount}/${hostTestResults.length} Passed`
            : "Not Run Yet";

        mainHtml = `
          <div class="card banner" style="margin-bottom:0;">
            <div>
              <h2>Admin Dashboard</h2>
              <p style="color:var(--muted);font-size:13px;">Signed in as ${escapeHtml(state.user.email || "Admin")} · Device: <span class="mono-id">${escapeHtml(getDeviceId())}</span></p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn-outline" onclick="refreshHostDashboard()">Refresh All</button>
              <button type="button" class="btn-primary" id="btn-reset-rl-admin">Reset Rate Limit</button>
            </div>
          </div>

          <div class="host-stats-grid" style="margin-bottom:0;">
            <div class="card stat-box">
              <div class="stat-label">Registered Users</div>
              <div class="stat-val">${totalUsers}</div>
              <div style="font-size:11px;color:var(--muted);">${escapeHtml(userSub)}</div>
            </div>
            <div class="card stat-box">
              <div class="stat-label">Total Classes / Batches</div>
              <div class="stat-val">${state.batches.length}</div>
            </div>
            <div class="card stat-box">
              <div class="stat-label">Live Classes Running</div>
              <div class="stat-val">${liveRoomsCount}</div>
              <div style="font-size:11px;color:var(--muted);">${livePeersCount} active participant${livePeersCount === 1 ? "" : "s"}</div>
            </div>
            <div class="card stat-box">
              <div class="stat-label">Complaints / Reviews</div>
              <div class="stat-val">${state.feedbackList.length}</div>
            </div>
            <div class="card stat-box">
              <div class="stat-label">Rate Limit (15 min)</div>
              <div class="stat-val">${rl.count} / ${RATE_LIMIT_MAX}</div>
              <div style="font-size:11px;color:var(--muted);">Resets in ${minsLeft} min</div>
            </div>
          </div>

          <div class="card host-card" style="margin-bottom:0;">
            <div class="host-card-head">
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <h3>Automatic Bug Detector</h3>
                <span class="host-badge ${bugBadgeClass}">${bugBadgeText}</span>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn-primary btn-sm" onclick="scanHostBugs()">Scan for Bugs</button>
                ${adminBugs.length ? `<button type="button" class="btn-outline btn-sm" onclick="clearHostBugs()">Clear All</button>` : ""}
              </div>
            </div>
            <div class="host-bug-list">
              ${combinedBugs.length === 0 ? `
                <div style="font-size:13px;color:var(--muted);padding:6px 0;">No runtime, API, or configuration bugs detected.</div>
              ` : combinedBugs.map((b) => `
                <div class="host-bug-item ${b.severity === "critical" ? "critical" : ""}">
                  <div class="host-bug-head">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <span class="host-badge ${b.severity === "critical" ? "host-badge-fail" : "host-badge-warn"}">${escapeHtml(b.severity)}</span>
                      <span class="id-badge">${escapeHtml(b.source)}</span>
                      <strong>${escapeHtml(b.title)}</strong>
                      ${b.count > 1 ? `<span class="id-badge mono-id">x${b.count}</span>` : ""}
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span style="font-size:11.5px;color:var(--muted);">${escapeHtml(formatReviewTime(b.lastSeen))}</span>
                      ${!b.localOnly ? `<button type="button" class="btn-outline btn-sm" style="padding:3px 9px;font-size:11px;" onclick="resolveHostBug('${escapeHtml(b.id)}')">Resolve</button>` : ""}
                    </div>
                  </div>
                  <div style="font-size:12.5px;color:var(--text);">${escapeHtml(b.message)}</div>
                  ${b.route ? `<div class="mono-id" style="font-size:11px;color:var(--muted);">${escapeHtml(b.route)}</div>` : ""}
                </div>
              `).join("")}
            </div>
          </div>

          <div class="card host-card" style="margin-bottom:0;">
            <div class="host-card-head">
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <h3>Complete App Working Test</h3>
                <span class="host-badge ${testBadgeClass}">${testBadgeText}</span>
              </div>
              <button type="button" class="btn-primary btn-sm" onclick="runCompleteAppTest()" ${hostTestRunning ? "disabled" : ""}>
                ${hostTestRunning ? "Testing..." : "Run Complete App Test"}
              </button>
            </div>
            <div class="host-test-list">
              ${hostTestResults.length === 0 ? `
                <div style="font-size:13px;color:var(--muted);padding:6px 0;">Click <strong>Run Complete App Test</strong> to verify backend APIs, database tables, TURN/ICE, Socket.IO signaling, and client media/storage on this page.</div>
              ` : hostTestResults.map((t) => `
                <div class="host-test-row">
                  <div>
                    <strong style="font-size:13px;">${escapeHtml(t.name)}</strong>
                    <div style="font-size:12px;color:var(--muted);">${escapeHtml(t.detail)}</div>
                  </div>
                  <div class="host-test-meta">
                    <span class="mono-id">${t.ms} ms</span>
                    <span class="host-badge ${t.status === "PASS" ? "host-badge-pass" : t.status === "WARN" ? "host-badge-warn" : "host-badge-fail"}">${escapeHtml(t.status)}</span>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      } else if (tab === "teachers") {
        const q = adminSearchQuery.toLowerCase();
        const filtered = (adminDataCache.teachers || []).filter((t) =>
          !q || [t.name, t.subject, t.location, t.email].some((v) => String(v || "").toLowerCase().includes(q))
        );
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:12px;">
            <div class="host-card-head">
              <h3>Teacher Management (${filtered.length})</h3>
              <div class="admin-filter-bar">
                <input type="text" placeholder="Search name, subject, location..." value="${escapeHtml(adminSearchQuery)}" oninput="adminSearchQuery=this.value;renderHomeContent();" />
                <button type="button" class="btn-outline btn-sm" onclick="switchAdminTab('teachers')">Refresh</button>
              </div>
            </div>
            <div class="card">
              ${filtered.length === 0 ? `<div class="admin-row-card" style="color:var(--muted);">No teachers found.</div>` : filtered.map((t) => `
                <div class="admin-row-card">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <strong>${escapeHtml(t.name)}</strong>
                      <span class="host-badge ${t.status === "active" ? "host-badge-pass" : "host-badge-fail"}">${escapeHtml(t.status)}</span>
                      <span class="id-badge">${escapeHtml(t.approval || "approved")}</span>
                    </div>
                    <div style="font-size:12px;color:var(--muted);margin-top:4px;">
                      ${escapeHtml(t.email || t.phone || "")} · Subject: ${escapeHtml(t.subject || "Not set")} · Location: ${escapeHtml(t.location || "Not set")} · Batches: ${t.batchCount} (${t.totalStudents} students)
                    </div>
                  </div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="btn-outline btn-sm" onclick="adminEditTeacherPrompt('${escapeHtml(t.id)}')">Edit</button>
                    ${t.approval !== "approved" ? `<button type="button" class="btn-primary btn-sm" onclick="adminUpdateTeacher('${escapeHtml(t.id)}',{approval:'approved'})">Approve</button>` : ""}
                    ${t.approval !== "rejected" ? `<button type="button" class="btn-outline btn-sm" onclick="adminUpdateTeacher('${escapeHtml(t.id)}',{approval:'rejected'},'Reject this teacher registration?')">Reject</button>` : ""}
                    ${t.status === "active" ? `<button type="button" class="btn-outline btn-sm" onclick="adminUpdateTeacher('${escapeHtml(t.id)}',{status:'suspended',suspendedDays:7},'Suspend teacher for 7 days?')">Suspend 7d</button>` : ""}
                    ${t.status !== "blocked" ? `<button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="adminUpdateTeacher('${escapeHtml(t.id)}',{status:'blocked'},'Block this teacher account?')">Block</button>` : `<button type="button" class="btn-primary btn-sm" onclick="adminUpdateTeacher('${escapeHtml(t.id)}',{status:'active'})">Unblock</button>`}
                    <button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="adminDeleteTeacher('${escapeHtml(t.id)}','${escapeHtml(t.name)}')">Delete</button>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      } else if (tab === "students") {
        const q = adminSearchQuery.toLowerCase();
        const filtered = (adminDataCache.students || []).filter((s) =>
          !q || [s.name, s.id, s.email, s.phone].some((v) => String(v || "").toLowerCase().includes(q))
        );
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:12px;">
            <div class="host-card-head">
              <h3>Student Management (${filtered.length})</h3>
              <div class="admin-filter-bar">
                <input type="text" placeholder="Search name or student ID..." value="${escapeHtml(adminSearchQuery)}" oninput="adminSearchQuery=this.value;renderHomeContent();" />
                <button type="button" class="btn-outline btn-sm" onclick="switchAdminTab('students')">Refresh</button>
              </div>
            </div>
            <div class="card">
              ${filtered.length === 0 ? `<div class="admin-row-card" style="color:var(--muted);">No students found.</div>` : filtered.map((s) => `
                <div class="admin-row-card">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <strong>${escapeHtml(s.name)}</strong>
                      <span class="id-badge mono-id">${escapeHtml(String(s.id).slice(0, 8))}</span>
                      <span class="host-badge ${s.status === "active" ? "host-badge-pass" : "host-badge-fail"}">${escapeHtml(s.status)}</span>
                    </div>
                    <div style="font-size:12px;color:var(--muted);margin-top:4px;">
                      ${escapeHtml(s.email || s.phone || "")} · Classes: ${escapeHtml((s.enrolledBatches || []).map((b) => b.name).join(", ") || "None")} · Attendance logs: ${s.attendanceCount || 0}
                    </div>
                  </div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    ${s.status === "active" ? `<button type="button" class="btn-outline btn-sm" onclick="adminUpdateStudent('${escapeHtml(s.id)}',{status:'suspended',suspendedDays:7},'Suspend student for 7 days?')">Suspend 7d</button>` : ""}
                    ${s.status !== "blocked" ? `<button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="adminUpdateStudent('${escapeHtml(s.id)}',{status:'blocked'},'Block this student account?')">Block</button>` : `<button type="button" class="btn-primary btn-sm" onclick="adminUpdateStudent('${escapeHtml(s.id)}',{status:'active'})">Unblock</button>`}
                    <button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="adminDeleteStudent('${escapeHtml(s.id)}','${escapeHtml(s.name)}')">Remove</button>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      } else if (tab === "live") {
        const lc = adminDataCache.liveClasses || { active: [], scheduled: [], history: [], recordings: [] };
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:14px;">
            <div class="host-card-head">
              <h3>Live Class Management</h3>
              <button type="button" class="btn-outline btn-sm" onclick="switchAdminTab('live')">Refresh</button>
            </div>
            <h4>Currently Running (${(lc.active || []).length})</h4>
            <div class="card">
              ${(lc.active || []).length === 0 ? `<div class="admin-row-card" style="color:var(--muted);">No live classes running right now.</div>` : lc.active.map((r) => `
                <div class="admin-row-card">
                  <div>
                    <strong>${escapeHtml(r.batchName)} (${escapeHtml(r.joinCode || r.batchId)})</strong>
                    <div style="font-size:12px;color:var(--muted);">Teachers: ${(r.teachers || []).length} · Students: ${(r.students || []).length} / ${r.capacity}</div>
                  </div>
                  <button type="button" class="btn-primary btn-sm" style="background:var(--brick);" onclick="adminForceEndLive('${escapeHtml(r.batchId)}')">Force End Session</button>
                </div>
              `).join("")}
            </div>
            <h4>Scheduled Batches (${(lc.scheduled || []).length})</h4>
            <div class="card">
              ${(lc.scheduled || []).map((b) => `<div class="admin-row-card"><strong>${escapeHtml(b.name)}</strong><span style="font-size:12px;color:var(--muted);">${escapeHtml(b.schedule)}</span></div>`).join("")}
            </div>
            <h4>Ended Session History (${(lc.history || []).length})</h4>
            <div class="card">
              ${(lc.history || []).length === 0 ? `<div class="admin-row-card" style="color:var(--muted);">No admin-ended sessions recorded.</div>` : lc.history.map((h) => `
                <div class="admin-row-card">
                  <div><strong>${escapeHtml(h.batchId)}</strong> — ${escapeHtml(h.reason)}</div>
                  <span style="font-size:11.5px;color:var(--muted);">${escapeHtml(formatReviewTime(h.endedAt))}</span>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      } else if (tab === "notifications") {
        const list = adminDataCache.notifications || [];
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:12px;">
            <h3>Notifications &amp; Announcements</h3>
            <div class="form-group">
              <label>Audience</label>
              <select id="adm-notif-target" style="padding:9px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);">
                <option value="all">All Users</option>
                <option value="teacher">Teachers Only</option>
                <option value="student">Students Only</option>
                <option value="announcement">Platform Announcement</option>
              </select>
            </div>
            <div class="form-group"><label>Title</label><input id="adm-notif-title" type="text" placeholder="Announcement title" /></div>
            <div class="form-group"><label>Message</label><textarea id="adm-notif-msg" rows="3" placeholder="Notification message..." style="padding:9px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);"></textarea></div>
            <div class="form-group"><label>Schedule (optional)</label><input id="adm-notif-schedule" type="datetime-local" /></div>
            <div><button type="button" id="adm-notif-send-btn" class="btn-primary btn-sm" onclick="adminSendNotification()">Send Notification</button></div>
            <h4 style="margin-top:8px;">History (${list.length})</h4>
            <div class="card">
              ${list.length === 0 ? `<div class="admin-row-card" style="color:var(--muted);">No notifications sent yet.</div>` : list.map((n) => `
                <div class="admin-row-card">
                  <div>
                    <div style="display:flex;gap:8px;align-items:center;"><strong>${escapeHtml(n.title)}</strong><span class="id-badge">${escapeHtml(n.target)}</span><span class="host-badge host-badge-pass">${escapeHtml(n.status)}</span></div>
                    <div style="font-size:12.5px;color:var(--muted);margin-top:4px;">${escapeHtml(n.message)}</div>
                  </div>
                  <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex-shrink:0;">
                    <span style="font-size:11.5px;color:var(--muted);">${escapeHtml(formatReviewTime(n.createdAt))}</span>
                    <button type="button" class="btn-outline btn-sm" style="color:var(--brick,#B91C1C);border-color:var(--brick,#B91C1C);" onclick="adminDeleteNotification('${escapeHtml(n.id)}')">Delete</button>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      } else if (tab === "complaints") {
        const list = adminDataCache.complaints || [];
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:12px;">
            <div class="host-card-head">
              <h3>Complaints &amp; Feedback (${list.length})</h3>
              <button type="button" class="btn-outline btn-sm" onclick="switchAdminTab('complaints')">Refresh</button>
            </div>
            <div class="card">
              ${list.length === 0 ? `<div class="admin-row-card" style="color:var(--muted);">No complaints or feedback yet.</div>` : list.map((c) => `
                <div class="suggestion-card" style="display:grid;gap:8px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                    <div><strong>${escapeHtml(c.sender_name || "User")}</strong> <span class="id-badge">${escapeHtml(c.type || "review")}</span></div>
                    <span class="host-badge ${c.status === "resolved" ? "host-badge-pass" : c.status === "rejected" ? "host-badge-fail" : "host-badge-warn"}">${escapeHtml(c.status || "pending")}</span>
                  </div>
                  <p style="font-size:13px;">${escapeHtml(c.message)}</p>
                  ${(c.responses || []).map((r) => `<div style="font-size:12px;padding:6px 10px;background:var(--bg-page);border-radius:6px;"><strong>Admin:</strong> ${escapeHtml(r.text)}</div>`).join("")}
                  <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                    <input id="adm-comp-resp-${escapeHtml(c.id)}" type="text" placeholder="Write response..." style="max-width:260px;" />
                    <button type="button" class="btn-outline btn-sm" onclick="adminUpdateComplaint('${escapeHtml(c.id)}','in_progress')">In Progress</button>
                    <button type="button" class="btn-primary btn-sm" onclick="adminUpdateComplaint('${escapeHtml(c.id)}','resolved')">Resolve</button>
                    <button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="adminUpdateComplaint('${escapeHtml(c.id)}','rejected')">Reject</button>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      } else if (tab === "analytics") {
        const a = adminDataCache.analytics;
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:14px;">
            <div class="host-card-head">
              <h3>Analytics &amp; Reports</h3>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn-outline btn-sm" onclick="adminExportAnalyticsCsv()">Export Excel (CSV)</button>
                <button type="button" class="btn-primary btn-sm" onclick="adminExportAnalyticsPdf()">Export PDF</button>
              </div>
            </div>
            ${!a ? renderSkeleton("rows", 4) : `
              <div class="host-stats-grid" style="margin-bottom:0;">
                <div class="card stat-box"><div class="stat-label">Daily Regs (24h)</div><div class="stat-val">${a.dailyRegs}</div></div>
                <div class="card stat-box"><div class="stat-label">Weekly Regs (7d)</div><div class="stat-val">${a.weeklyRegs}</div></div>
                <div class="card stat-box"><div class="stat-label">Monthly Regs (30d)</div><div class="stat-val">${a.monthlyRegs}</div></div>
                <div class="card stat-box"><div class="stat-label">Live Conducted</div><div class="stat-val">${a.liveClassesConducted}</div></div>
                <div class="card stat-box"><div class="stat-label">Attendance Present</div><div class="stat-val">${a.presentCount} / ${a.totalAttendanceLogs}</div></div>
              </div>
              <h4>Popular Batches</h4>
              <div class="card">
                ${(a.popularBatches || []).map((b) => `<div class="admin-row-card"><strong>${escapeHtml(b.name)}</strong><span>${b.student_count || 0} students</span></div>`).join("")}
              </div>
            `}
          </div>
        `;
      } else if (tab === "content") {
        const cnt = adminDataCache.content || { banners: [], faqs: [], subjects: [], importantInfo: "", promoContent: "" };
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:12px;">
            <h3>Content Management</h3>
            <div class="form-group"><label>Active App Banner / Announcement</label><input id="adm-cnt-banner" type="text" value="${escapeHtml((cnt.banners && cnt.banners[0] && cnt.banners[0].text) || "")}" placeholder="Banner message shown to all users" /></div>
            <div class="form-group"><label>Subjects / Categories (comma separated)</label><input id="adm-cnt-subjects" type="text" value="${escapeHtml((cnt.subjects || []).join(", "))}" /></div>
            <div class="form-group"><label>Important App Information</label><input id="adm-cnt-info" type="text" value="${escapeHtml(cnt.importantInfo || "")}" /></div>
            <div class="form-group"><label>Promotional Content</label><input id="adm-cnt-promo" type="text" value="${escapeHtml(cnt.promoContent || "")}" /></div>
            <div class="form-group"><label>Add New FAQ Question</label><input id="adm-cnt-faq-q" type="text" placeholder="Question" /></div>
            <div class="form-group"><label>Add New FAQ Answer</label><input id="adm-cnt-faq-a" type="text" placeholder="Answer" /></div>
            <div><button type="button" class="btn-primary btn-sm" onclick="adminSaveContent()">Save Content</button></div>
            <h4>Current FAQs (${(cnt.faqs || []).length})</h4>
            <div class="card">
              ${(cnt.faqs || []).map((f) => `<div class="admin-row-card"><div><strong>${escapeHtml(f.q)}</strong><div style="font-size:12px;color:var(--muted);">${escapeHtml(f.a)}</div></div></div>`).join("")}
            </div>
          </div>
        `;
      } else if (tab === "security") {
        const sec = adminDataCache.security || { subAdmins: [], auditLogs: [] };
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:14px;">
            <h3>Security &amp; Admin Access</h3>
            <div class="card" style="padding:14px;display:grid;gap:10px;">
              <h4>Change Primary Admin Password</h4>
              <input id="adm-cur-pass" type="password" placeholder="Current Admin Password" />
              <input id="adm-new-pass" type="password" placeholder="New Admin Password (min 6 chars)" />
              <div><button type="button" class="btn-primary btn-sm" onclick="adminChangePrimaryPassword()">Update Password</button></div>
            </div>
            <div class="card" style="padding:14px;display:grid;gap:10px;">
              <h4>Add Sub-Admin (Role-Based Access)</h4>
              <input id="adm-sec-name" type="text" placeholder="Admin Name" />
              <input id="adm-sec-email" type="email" placeholder="Admin Email" />
              <input id="adm-sec-pass" type="password" placeholder="Password" />
              <select id="adm-sec-role" style="padding:9px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);">
                <option value="moderator">Moderator</option>
                <option value="support">Support</option>
                <option value="super_admin">Super Admin</option>
              </select>
              <div><button type="button" class="btn-primary btn-sm" onclick="adminAddSubAdmin()">Add Admin</button></div>
              ${(sec.subAdmins || []).map((a) => `
                <div class="admin-row-card">
                  <div><strong>${escapeHtml(a.name)}</strong> (${escapeHtml(a.email)}) · <span class="id-badge">${escapeHtml(a.adminRole)}</span></div>
                  <button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="adminRemoveSubAdmin('${escapeHtml(a.id)}')">Remove</button>
                </div>
              `).join("")}
            </div>
            <h4>Admin Audit Logs (${(sec.auditLogs || []).length})</h4>
            <div class="card">
              ${(sec.auditLogs || []).slice(0, 25).map((l) => `
                <div class="admin-row-card">
                  <div><strong>${escapeHtml(l.action)}</strong> · ${escapeHtml(l.target)} <span style="font-size:12px;color:var(--muted);">(${escapeHtml(l.details)})</span></div>
                  <span style="font-size:11px;color:var(--muted);">${escapeHtml(formatReviewTime(l.timestamp))}</span>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      } else if (tab === "settings") {
        const st = adminDataCache.settings || { maintenanceMode: false, maintenanceMessage: "", teacherVerificationRequired: false, notificationsEnabled: true, inactivityTimeoutMinutes: 15, privacyPolicyText: "", termsText: "" };
        mainHtml = `
          <div class="card" style="padding:18px;display:grid;gap:12px;">
            <h3>General Platform Settings</h3>
            <label class="auth-check-row"><input id="adm-set-maint" type="checkbox" ${st.maintenanceMode ? "checked" : ""} /> <span>Enable App Maintenance Mode (blocks student &amp; teacher access)</span></label>
            <div class="form-group"><label>Maintenance Message</label><input id="adm-set-maint-msg" type="text" value="${escapeHtml(st.maintenanceMessage || "")}" /></div>
            <label class="auth-check-row"><input id="adm-set-tver" type="checkbox" ${st.teacherVerificationRequired ? "checked" : ""} /> <span>Require Admin Approval for New Teacher Registrations</span></label>
            <label class="auth-check-row"><input id="adm-set-notif" type="checkbox" ${st.notificationsEnabled !== false ? "checked" : ""} /> <span>Enable Platform Notifications</span></label>
            <div class="form-group"><label>Auto-Logout Inactivity Timeout (minutes)</label><input id="adm-set-timeout" type="number" min="1" max="120" value="${Number(st.inactivityTimeoutMinutes) || 15}" /></div>
            <div class="form-group"><label>Custom Privacy Policy Text</label><textarea id="adm-set-privacy" rows="3" style="padding:9px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);">${escapeHtml(st.privacyPolicyText || "")}</textarea></div>
            <div class="form-group"><label>Custom Terms Text</label><textarea id="adm-set-terms" rows="3" style="padding:9px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);">${escapeHtml(st.termsText || "")}</textarea></div>
            <div><button type="button" class="btn-primary btn-sm" onclick="adminSaveSettings()">Save Platform Settings</button></div>
          </div>
        `;
      }

      el.innerHTML = `
        <div class="admin-mobile-bar">
          <strong>Admin Panel</strong>
          <button type="button" class="btn-outline btn-sm" onclick="toggleAdminMobileNav()">${adminMobileNavOpen ? "Close Menu" : "Menu"}</button>
        </div>
        <div class="admin-shell">
          <aside class="admin-sidebar ${adminMobileNavOpen ? "open" : ""}">
            ${navItems.map((item) => `
              <button type="button" class="admin-nav-btn ${tab === item.id ? "active" : ""}" onclick="switchAdminTab('${item.id}')">${item.label}</button>
            `).join("")}
            <button type="button" class="admin-nav-btn danger" onclick="signOutUser()">Logout</button>
          </aside>
          <div class="admin-main">${mainHtml}</div>
        </div>
      `;
      const rstBtn = document.getElementById("btn-reset-rl-admin");
      if (rstBtn) {
        rstBtn.onclick = () => {
          localStorage.setItem("vargdesk_rl_window", JSON.stringify({ windowStart: Date.now(), count: 0, blockedCount: 0 }));
          renderHomeContent();
        };
      }
      return;
    }

    const isTeacher = state.user.role === "teacher";
    if (platformPublicConfig && platformPublicConfig.maintenanceMode) {
      el.innerHTML = `<div class="card" style="padding:28px;text-align:center;"><h3>Maintenance Mode</h3><p style="color:var(--muted);margin-top:8px;">${escapeHtml(platformPublicConfig.maintenanceMessage || "App is under maintenance.")}</p></div>`;
      return;
    }
    const activeBanner = platformPublicConfig && Array.isArray(platformPublicConfig.banners) && platformPublicConfig.banners[0]
      ? `<div class="platform-banner-bar"><span>${escapeHtml(platformPublicConfig.banners[0].text)}</span></div>`
      : "";
    el.innerHTML = activeBanner + `
      <div class="card banner">
        <div><h2>Live Classroom</h2></div>
        <button type="button" id="home-join-live-btn" data-batch-id="${escapeHtml(getHomeLiveBatchId())}" class="${getJoinBtnClass(getHomeLiveBatchId(), isTeacher)}" onclick="openLiveWindow(this.getAttribute('data-batch-id') || state.selectedBatchId, event)">
          ${isTeacher ? "Start Live Class" : "Join Live Class"}
        </button>
      </div>

      ${!isTeacher ? `
        <div class="card" style="padding:14px 18px;margin-bottom:20px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <strong style="font-size:13.5px;">Join Batch by ID:</strong>
          <input id="join-batch-code-input" type="text" placeholder="Enter Batch ID (e.g. VD-1201)" style="max-width:240px;text-transform:uppercase;" />
          <button type="button" id="join-batch-btn" class="btn-primary btn-sm" onclick="joinBatchByCode(this)">Join Batch</button>
        </div>
      ` : ""}

      <div class="section-head" style="gap:8px;flex-wrap:wrap;">
        <h3>Your Batches</h3>
        ${isTeacher ? `
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            ${batchSelectMode ? `
              <button type="button" class="btn-outline btn-sm" style="color:var(--brick);border-color:var(--brick);" onclick="deleteSelectedBatches()" ${selectedBatchIds.size === 0 ? "disabled" : ""}>Delete (${selectedBatchIds.size})</button>
              <button type="button" class="btn-outline btn-sm" onclick="toggleBatchSelectMode(false)">Cancel</button>
            ` : `
              ${state.batches.length ? `<button type="button" class="btn-outline btn-sm" onclick="toggleBatchSelectMode(true)">Select</button>` : ""}
              <button type="button" class="btn-primary btn-sm" onclick="openModal('modal-batch')">+ New Batch</button>
            `}
          </div>
        ` : ""}
      </div>

      <div class="batch-grid">
        ${state.batches.length === 0 && isSyncingData ? renderSkeleton("home-batches", 3) : state.batches.length === 0 ? `
          <div class="card" style="padding:24px;grid-column:1 / -1;text-align:center;color:var(--muted);">
            ${isTeacher ? "No batches yet. Click <strong>+ New Batch</strong> to create your first batch and generate a Batch ID." : "No batches available yet. Enter your teacher's Batch ID above to join."}
          </div>
        ` : state.batches.map((b) => {
      const code = getBatchCode(b);
      const isSel = batchSelectMode && selectedBatchIds.has(String(b.id));
      return `
            <div class="batch-swipe-wrap" data-batch-wrap="${escapeHtml(b.id)}">
              ${isTeacher && !batchSelectMode ? `<button type="button" class="batch-swipe-action" onclick="deleteBatch('${escapeHtml(b.id)}', event)">Delete</button>` : ""}
              <div class="card batch-card batch-swipe-card ${isSel ? "batch-selected" : ""}" data-batch-id="${escapeHtml(b.id)}" onclick="${batchSelectMode ? `toggleBatchSelected('${escapeHtml(b.id)}', event)` : `openBatch('${b.id}', 'assignments', event)`}">
                <div class="batch-strip" style="background:${b.color || "#2C4A6E"};"></div>
                <div class="batch-body">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                    <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                      ${isTeacher && batchSelectMode ? `<input type="checkbox" class="batch-select-check" ${isSel ? "checked" : ""} onclick="toggleBatchSelected('${escapeHtml(b.id)}', event)" />` : ""}
                      <h4>${escapeHtml(b.name)}</h4>
                    </div>
                    <button type="button" class="id-badge mono-id" title="Click to copy Batch ID" onclick="copyBatchCode('${escapeHtml(code)}', event)" style="cursor:pointer;color:var(--primary);font-weight:700;">
                      ${escapeHtml(code)}
                    </button>
                  </div>
                  <p style="font-size:13px;color:var(--muted);">${escapeHtml(b.schedule)}</p>
                  <div class="batch-meta">
                    <span>${b.student_count || 0} students</span>
                    <span>${isTeacher && !batchSelectMode ? "Swipe left or Select to delete &middot; " : ""}Open &rarr;</span>
                  </div>
                </div>
              </div>
            </div>
          `;
    }).join("")}
      </div>
    `;
    if (isTeacher && !batchSelectMode) bindBatchSwipeGestures();
  }

  let batchSelectMode = false;
  const selectedBatchIds = new Set();

  window.toggleBatchSelectMode = function (on) {
    batchSelectMode = Boolean(on);
    if (!batchSelectMode) selectedBatchIds.clear();
    renderHomeScreen();
  };

  window.toggleBatchSelected = function (batchId, ev) {
    if (ev) ev.stopPropagation();
    const id = String(batchId);
    if (selectedBatchIds.has(id)) selectedBatchIds.delete(id);
    else selectedBatchIds.add(id);
    renderHomeScreen();
  };

  window.deleteSelectedBatches = async function () {
    const ids = Array.from(selectedBatchIds);
    if (!ids.length) return;
    if (!confirm("Delete " + ids.length + " selected batch(es)?")) return;
    for (const id of ids) {
      try {
        await window.deleteBatch(id, null, true);
      } catch (e) {}
    }
    selectedBatchIds.clear();
    batchSelectMode = false;
    renderHomeScreen();
  };

  function bindBatchSwipeGestures() {
    document.querySelectorAll(".batch-swipe-wrap").forEach((wrap) => {
      const card = wrap.querySelector(".batch-swipe-card");
      if (!card || batchSelectMode) return;
      let startX = 0;
      let currentDx = 0;
      let tracking = false;
      card.addEventListener("touchstart", (e) => {
        if (!e.touches || !e.touches[0]) return;
        startX = e.touches[0].clientX;
        currentDx = 0;
        tracking = true;
      }, { passive: true });
      card.addEventListener("touchmove", (e) => {
        if (!tracking || !e.touches || !e.touches[0]) return;
        currentDx = e.touches[0].clientX - startX;
        if (currentDx < -24) {
          wrap.classList.add("swiped");
        } else if (currentDx > 24) {
          wrap.classList.remove("swiped");
        }
      }, { passive: true });
      card.addEventListener("touchend", () => {
        tracking = false;
      });
    });
  }

  window.openBatch = function (batchId, tab, ev) {
    if (!checkRateLimit("opening batch")) return;
    state.selectedBatchId = batchId || state.selectedBatchId || "b1";
    if (tab) state.batchTab = tab;
    saveState();
    runTransition(() => {
      updateHeader();
      setActiveDock(state.batchTab === "attendance" ? "nav-btn-attendance" : "nav-btn-home");
      showOnlyScreen("screen-batch");
      renderBatchContent();
      if (state.batchTab === "students") loadBatchMembers(state.selectedBatchId);
      if (state.batchTab === "attendance") {
        apiFetch("/api/attendance").then((r) => {
          if (r && Array.isArray(r.logs)) {
            state.attendanceLogs = r.logs;
            saveState();
            if (state.batchTab === "attendance" && !document.getElementById("screen-batch")?.classList.contains("hidden")) {
              renderBatchContent();
            }
          }
        }).catch(() => { });
      }
    }, ev, false, false);
  };

  function renderBatchContent() {
    const el = document.getElementById("screen-batch");
    if (!el || !state.user) return;
    const isTeacher = state.user.role === "teacher";
    const batch = state.batches.find((b) => b.id === state.selectedBatchId) || state.batches[0];
    if (!batch) {
      el.innerHTML = `<div class="card" style="padding:24px;text-align:center;color:var(--muted);">No batches created yet. <button type="button" class="btn-outline btn-sm" onclick="goHome(event)" style="margin-left:8px;">Back</button></div>`;
      return;
    }
    const code = getBatchCode(batch);
    const batchAssigns = state.assignments.filter((a) => !a.batch_id || a.batch_id === batch.id);

    el.innerHTML = `
      <div class="card batch-header">
        <div>
          <button type="button" class="btn-outline btn-sm" onclick="goHome(event)" style="margin-bottom:8px;">&larr; All Batches</button>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <h2>${escapeHtml(batch.name)}</h2>
            <button type="button" class="id-badge mono-id" onclick="copyBatchCode('${escapeHtml(code)}', event)" title="Copy Batch ID" style="cursor:pointer;color:var(--primary);font-weight:700;">
              ID: ${escapeHtml(code)} (Copy)
            </button>
          </div>
          <p style="font-size:13px;color:var(--muted);margin-top:4px;">${escapeHtml(batch.schedule)}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" id="batch-join-live-btn" data-batch-id="${escapeHtml(batch.id)}" class="${getJoinBtnClass(batch.id, isTeacher, "btn-sm")}" onclick="openLiveWindow('${batch.id}', event)">${isTeacher ? "Start Live Class" : "Join Live Class"}</button>
          ${isTeacher ? `<button type="button" class="btn-outline btn-sm" onclick="openAssignmentModal()">+ Add Assignment</button>` : ""}
          ${isTeacher ? `<button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="deleteBatch('${escapeHtml(batch.id)}', event)">Delete Batch</button>` : ""}
        </div>
      </div>

      <div class="pill-switch" style="margin-bottom:16px;">
        <button type="button" class="pill-btn ${state.batchTab === "students" ? "active" : ""}" onclick="openBatch('${batch.id}', 'students', event)">Students</button>
        <button type="button" class="pill-btn ${state.batchTab === "assignments" ? "active" : ""}" onclick="openBatch('${batch.id}', 'assignments', event)">Assignments</button>
        ${isTeacher ? `<button type="button" class="pill-btn ${state.batchTab === "attendance" ? "active" : ""}" onclick="openBatch('${batch.id}', 'attendance', event)">Attendance &amp; Focus</button>` : ""}
      </div>

      ${state.batchTab === "attendance" && isTeacher
        ? renderAttendanceSection(batch)
        : state.batchTab === "students"
          ? renderBatchStudentsSection(batch)
          : renderAssignmentsSection(batchAssigns, isTeacher)}
    `;
  }

  async function loadBatchMembers(batchId) {
    if (!batchId) return;
    try {
      const res = await apiFetch(`/api/batches/${encodeURIComponent(batchId)}/members`);
      const batch = state.batches.find((b) => b.id === batchId);
      if (batch && Array.isArray(res.members)) {
        batch.members = res.members;
        saveState();
        if (state.batchTab === "students" && !document.getElementById("screen-batch")?.classList.contains("hidden")) {
          renderBatchContent();
        }
      }
    } catch (e) { }
  }

  function renderBatchStudentsSection(batch) {
    const members = Array.isArray(batch.members) ? batch.members.slice() : [];
    const fromLogs = (state.attendanceLogs || [])
      .filter((l) => l.batch_name === batch.id || l.batch_name === batch.name)
      .map((l) => ({ name: l.student_name, role: "student" }));
    fromLogs.forEach((m) => {
      if (m.name && !members.some((x) => x.name === m.name)) members.push(m);
    });
    if (state.user && (state.user.batch_id === batch.id || state.user.role === "teacher") && state.user.name) {
      if (!members.some((x) => x.name === state.user.name)) {
        members.unshift({ name: state.user.name, role: state.user.role || "student" });
      }
    }
    return `
      <div class="card">
        <div class="setting-row">
          <strong>Joined Members (${members.length})</strong>
          <button type="button" class="btn-outline btn-sm" onclick="openBatch('${escapeHtml(batch.id)}', 'students')">Refresh</button>
        </div>
        ${members.length === 0 ? `<div class="att-row" style="color:var(--muted);">No students joined this batch yet.</div>` : members.map((m) => {
      const ini = getInitials(m.name);
      return `
            <div class="att-row" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
              <div style="display:flex;align-items:center;gap:10px;">
                <span class="dock-nav-avatar" style="width:30px;height:30px;font-size:11px;">${escapeHtml(ini)}</span>
                <strong>${escapeHtml(m.name)}</strong>
              </div>
              <span class="status-pill status-present">${escapeHtml((m.role || "student").toUpperCase())}</span>
            </div>
          `;
    }).join("")}
      </div>
    `;
  }

  function renderAssignmentsSection(list, isTeacher) {
    if (!list.length) return `<div class="card" style="padding:24px;text-align:center;color:var(--muted);">No assignments yet.</div>`;
    return `
      <div style="display:grid;gap:12px;">
        ${list.map((a) => `
          <div class="card" style="padding:16px;display:grid;gap:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="assign-type-badge">${escapeHtml(a.type)}</span>
              <span style="font-size:12px;color:var(--muted);">Due: ${escapeHtml(a.due_date || "Tomorrow")}</span>
            </div>
            <h4>${escapeHtml(a.title)}</h4>
            ${a.details ? `<p style="font-size:13px;color:var(--muted);">${escapeHtml(a.details)}</p>` : ""}
            ${a.type === "mcq" && Array.isArray(a.options) ? `
              <div class="mcq-options-grid">
                <div style="font-size:13px;font-weight:600;">${escapeHtml(a.question || "")}</div>
                ${a.options.map((opt, idx) => `<label class="mcq-option"><input type="radio" name="mcq_${a.id}" value="${idx}" /> <span>${escapeHtml(opt)}</span></label>`).join("")}
              </div>
            ` : ""}
            ${!isTeacher && a.type === "descriptive" ? (
        a.sub_mode === "photo" ? `
                <div>
                  <input type="file" accept="image/*" onchange="handlePhotoUpload(event, '${escapeHtml(a.title)}')" />
                  <p style="font-size:11.5px;color:var(--muted);margin-top:4px;">Direct session preview (not stored in database).</p>
                </div>
              ` : `<textarea rows="3" placeholder="Type your answer here..." style="padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);"></textarea>`
      ) : ""}
            ${!isTeacher ? `<div><button type="button" class="btn-primary btn-sm" onclick="submitAssignment()">Submit Answer</button></div>` : ""}
          </div>
        `).join("")}
      </div>
    `;
  }

  let attendanceFilterBatch = "";

  window.changeAttendanceBatch = function (val) {
    attendanceFilterBatch = val;
    if (val && val !== "all") {
      state.selectedBatchId = val;
      saveState();
      renderBatchContent();
    } else {
      renderBatchContent();
    }
  };

  function renderAttendanceSection(batch) {
    const activeFilter = attendanceFilterBatch === "all" ? "all" : (batch ? batch.id : state.selectedBatchId);
    const targetBatch = activeFilter === "all" ? null : state.batches.find((b) => b.id === activeFilter);
    const logs = (state.attendanceLogs || []).filter((l) => {
      if (!targetBatch) return true;
      return l.batch_name === targetBatch.name || l.batch_name === targetBatch.id;
    });
    const total = logs.length;
    const distracted = logs.filter((l) => l.status === "distracted").length;
    const present = total;
    const batchOptions = state.batches.map((b) =>
      `<option value="${escapeHtml(b.id)}" ${activeFilter === b.id ? "selected" : ""}>${escapeHtml(b.name)} (${escapeHtml(getBatchCode(b))})</option>`
    ).join("");
    return `
      <div class="card" style="padding:12px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <strong style="font-size:13px;">Batch:</strong>
          <select onchange="changeAttendanceBatch(this.value)" style="width:auto;min-width:180px;">
            ${batchOptions}
            <option value="all" ${activeFilter === "all" ? "selected" : ""}>All Batches</option>
          </select>
        </div>
        <button type="button" class="btn-outline btn-sm" onclick="openBatch('${escapeHtml(batch ? batch.id : "")}', 'attendance')">Refresh</button>
      </div>
      <div class="stats-row">
        <div class="card stat-box"><div class="stat-label">Logged Students</div><div class="stat-val">${total}</div></div>
        <div class="card stat-box"><div class="stat-label">Attended</div><div class="stat-val">${present}</div></div>
        <div class="card stat-box"><div class="stat-label">Distracted</div><div class="stat-val">${distracted}</div></div>
      </div>
      <div class="card">
        ${total === 0 ? `<div class="att-row" style="color:var(--muted);">No attendance logs recorded for this batch yet.</div>` : logs.map((l) => `
          <div class="att-row">
            <div class="att-grid">
              <strong>${escapeHtml(l.student_name)}</strong>
              <div class="timeline-track"><div class="timeline-seg" style="left:0%;width:${l.status === "distracted" ? "45%" : "100%"};"></div></div>
              <span class="status-pill status-present">Present</span>
              <span style="font-size:12px;color:var(--muted);">${escapeHtml(l.batch_name)}${l.logged_at ? " · " + escapeHtml(formatReviewTime(l.logged_at)) : ""}</span>
            </div>
            ${l.status === "distracted" ? `<div class="status-distracted">Distracted</div>` : `<div class="att-log-detail">${escapeHtml(l.note || "Attended full class")}</div>`}
          </div>
        `).join("")}
      </div>
    `;
  }

  window.handlePhotoUpload = function (ev, title) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    sessionPhotoUrls.push(url);
    const img = document.getElementById("photo-preview-img");
    const t = document.getElementById("photo-preview-title");
    if (img) img.src = url;
    if (t) t.textContent = title || "Notebook Submission";
    openModal("modal-photo-preview");
    showToast("Photo loaded in session memory (not saved to DB).");
  };

  window.submitAssignment = function () {
    if (!checkRateLimit("submitting assignment")) return;
    showToast("Assignment submitted.");
  };

  window.openAssignmentModal = function () {
    openModal("modal-assignment");
    window.renderAssignmentFormFields();
  };

  window.renderAssignmentFormFields = function () {
    const type = document.getElementById("assign-type")?.value || "book";
    const container = document.getElementById("assign-dynamic-fields");
    if (!container) return;
    if (type === "mcq") {
      container.innerHTML = `
        <div class="form-group"><label>Question</label><input id="assign-mcq-q" type="text" placeholder="Enter question" /></div>
        <div class="form-group"><label>Options (comma separated)</label><input id="assign-mcq-opts" type="text" placeholder="Option A, Option B, Option C, Option D" /></div>
      `;
    } else if (type === "descriptive") {
      container.innerHTML = `
        <div class="form-group">
          <label>Submission Mode</label>
          <select id="assign-desc-mode" style="padding:9px 12px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);">
            <option value="type">Type Answer in App</option>
            <option value="photo">Upload Notebook Photo (Session Only)</option>
          </select>
        </div>
        <div class="form-group"><label>Question / Prompt</label><input id="assign-details" type="text" placeholder="Describe what students need to solve" /></div>
      `;
    } else {
      container.innerHTML = `<div class="form-group"><label>Instructions / Questions</label><input id="assign-details" type="text" placeholder="e.g. Solve Ex 5.3 Q1 to Q10" /></div>`;
    }
  };

  window.createAssignment = async function () {
    if (!checkRateLimit("creating assignment")) return;
    const type = document.getElementById("assign-type")?.value || "book";
    const title = (document.getElementById("new-assign-title")?.value || "").trim();
    const due = document.getElementById("new-assign-due")?.value || "Tomorrow";
    if (!title) { showToast("Please enter assignment title."); return; }

    const payload = { batch_id: state.selectedBatchId, type, title, due_date: due };
    if (type === "mcq") {
      payload.question = document.getElementById("assign-mcq-q")?.value || "";
      payload.options = (document.getElementById("assign-mcq-opts")?.value || "").split(",").map((s) => s.trim()).filter(Boolean);
    } else if (type === "descriptive") {
      payload.sub_mode = document.getElementById("assign-desc-mode")?.value || "type";
      payload.details = document.getElementById("assign-details")?.value || "";
    } else {
      payload.details = document.getElementById("assign-details")?.value || "";
    }

    try {
      await apiFetch("/api/assignments", { method: "POST", body: JSON.stringify(payload) });
      await syncFromBackend();
      closeModal("modal-assignment");
      renderBatchContent();
      showToast("Assignment published.");
    } catch (err) {
      showToast(err.message);
    }
  };

  window.createBatch = async function () {
    const name = (document.getElementById("new-batch-name")?.value || "").trim();
    const sched = (document.getElementById("new-batch-sched")?.value || "").trim();
    if (!name) return;
    const code = "VD-" + Math.floor(1000 + Math.random() * 9000);
    const newBatch = {
      id: "b_" + Date.now().toString(36),
      join_code: code,
      name,
      schedule: sched,
      student_count: 0,
      color: "#2C4A6E",
      teacher_id: state.user?.id || null
    };
    try {
      await apiFetch("/api/batches", { method: "POST", body: JSON.stringify(newBatch) });
    } catch (e) {
      showToast("Server could not save batch: " + (e.message || "Update server.js"));
      return;
    }
    state.batches.push(newBatch);
    if (!state.selectedBatchId) state.selectedBatchId = newBatch.id;
    saveState();
    closeModal("modal-batch");
    renderHomeContent();
    showToast(`Batch created (ID: ${code}).`);
  };

  window.openSettings = function (ev) {
    if (!checkRateLimit("opening settings")) return;
    profilePassBoxOpen = false;
    profileVerifiedPass = "";
    runTransition(() => {
      updateHeader();
      setActiveDock("nav-btn-settings");
      showOnlyScreen("screen-settings");
      renderSettingsContent();
    }, ev, false, false);
  };

  const MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024;
  const ALLOWED_PROFILE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

  function hasValidImageSignature(buffer) {
    const bytes = new Uint8Array(buffer || []);
    if (bytes.length < 12) return false;
    const isJpeg = bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF;
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47;
    const isWebp =
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
    return isJpeg || isPng || isWebp;
  }

  window.handleProfilePhotoUpload = function (ev) {
    const inputEl = ev && ev.target;
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    const resetInput = () => { if (inputEl) inputEl.value = ""; };
    if (!ALLOWED_PROFILE_MIME.has(String(file.type || "").toLowerCase())) {
      resetInput();
      showToast("Only JPEG, PNG, or WebP images are allowed.");
      return;
    }
    if (file.size <= 0 || file.size > MAX_PROFILE_PHOTO_BYTES) {
      resetInput();
      showToast("Profile photo must be 5 MB or smaller.");
      return;
    }
    const sigReader = new FileReader();
    sigReader.onerror = () => {
      resetInput();
      showToast("Could not read image file.");
    };
    sigReader.onload = () => {
      if (!hasValidImageSignature(sigReader.result)) {
        resetInput();
        showToast("Invalid image file. Upload a real JPEG, PNG, or WebP photo.");
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => {
        resetInput();
        showToast("Could not load image file.");
      };
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => {
          resetInput();
          showToast("Corrupted or unsupported image file.");
        };
        img.onload = () => {
          const size = 240;
          const c = document.createElement("canvas");
          c.width = size;
          c.height = size;
          const ctx = c.getContext("2d");
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          const compressed = c.toDataURL("image/jpeg", 0.78);
          setProfilePhoto(compressed);
          updateHeader();
          renderSettingsContent();
          if (socket && state.live.open) {
            socket.emit("wb-sync", { type: "profile-photo", socketId: socket.id, photo: compressed });
            if (state.user?.role === "teacher") teacherPhoto = compressed;
            renderStageCameraOffOverlay();
            renderLiveRoster();
          }
          resetInput();
          showToast("Profile photo updated.");
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    };
    sigReader.readAsArrayBuffer(file.slice(0, 16));
  };

  window.removeProfilePhoto = function () {
    setProfilePhoto("");
    updateHeader();
    renderSettingsContent();
    if (socket && state.live.open) {
      socket.emit("wb-sync", { type: "profile-photo", socketId: socket.id, photo: "" });
      if (state.user?.role === "teacher") teacherPhoto = "";
      renderStageCameraOffOverlay();
      renderLiveRoster();
    }
    showToast("Profile photo removed.");
  };

  window.toggleProfilePasswordBox = function () {
    profilePassBoxOpen = !profilePassBoxOpen;
    if (!profilePassBoxOpen) profileVerifiedPass = "";
    renderSettingsContent();
  };

  window.verifyProfilePassword = async function () {
    if (!checkRateLimit("verifying password")) return;
    const entered = document.getElementById("profile-verify-pass-input")?.value || "";
    const identifier = state.user?.email || state.user?.phone || "";
    if (!entered) { showToast("Enter your current password."); return; }
    try {
      await apiFetch("/api/auth/verify-password", {
        method: "POST",
        body: JSON.stringify({ identifier, password: entered, role: state.user?.role })
      });
      profileVerifiedPass = entered;
      renderSettingsContent();
      showToast("Password verified.");
    } catch (err) {
      profileVerifiedPass = "";
      showToast(err.message);
    }
  };

  window.changeProfilePassword = async function () {
    if (!checkRateLimit("updating password")) return;
    const newPass = document.getElementById("profile-new-pass-input")?.value || "";
    const identifier = state.user?.email || state.user?.phone || "";
    if (newPass.length < 6) { showToast("New password must be at least 6 characters."); return; }
    try {
      await apiFetch("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ identifier, currentPassword: profileVerifiedPass, newPassword: newPass })
      });
      profileVerifiedPass = newPass;
      profilePassBoxOpen = false;
      renderSettingsContent();
      showToast("Password updated successfully.");
    } catch (err) {
      showToast(err.message);
    }
  };

  function renderSettingsContent() {
    const el = document.getElementById("screen-settings");
    if (!el || !state.user) return;
    const initials = getInitials(state.user.name);
    const photo = getProfilePhoto();
    const tab = state.settingsTab || "profile";
    const canDeleteAny = state.user.role === "admin" || state.user.role === "teacher";

    let panelHtml = "";

    if (tab === "subscription" && (state.user?.role === "teacher" || state.user?.role === "admin")) {
      panelHtml = renderSubscriptionPanelHtml(false);
    } else if (tab === "appearance") {
      panelHtml = `
        <div class="card">
          <div class="setting-row">
            <div><strong>Dark Mode</strong><div style="font-size:12px;color:var(--muted);">Switch between Warm Stone &amp; Dark Slate</div></div>
            <div class="toggle-track ${state.dark ? "on" : ""}" onclick="toggleDarkMode(event)"><div class="toggle-thumb"></div></div>
          </div>
          <div class="setting-row">
            <div><strong>Page Transitions</strong><div style="font-size:12px;color:var(--muted);">Turn droplet &amp; nano-wave screen animations on or off</div></div>
            <div class="toggle-track ${state.nanoEnabled !== false ? "on" : ""}" onclick="toggleTransitions()"><div class="toggle-thumb"></div></div>
          </div>
          <div class="setting-row">
            <div><strong>Theme Accent Color</strong><div style="font-size:12px;color:var(--muted);">Customize primary buttons and highlights</div></div>
            <input type="color" value="${state.accentColor}" onchange="changeAccentColor(this.value)" style="width:48px;padding:2px;" />
          </div>
        </div>
      `;
    } else if (tab === "privacy") {
      panelHtml = `
        <div class="card">
          <div class="setting-row">
            <div><strong>DPDP Act 2023 &amp; Rules 2025</strong><div style="font-size:12px;color:var(--muted);">Consent recorded: ${escapeHtml(state.user.consent_accepted_at || "Active")}</div></div>
            <button type="button" class="btn-outline btn-sm" onclick="replayPolicyFromSettings()">Replay Audio Policy</button>
          </div>
          <div class="setting-row">
            <div><strong>Data Retention &amp; Breach Policy</strong><div style="font-size:12px;color:var(--muted);">1-year log retention (Rule 6(1)(e)) · 72-hour breach reporting (Rule 7) · Zero-DB notebook photos</div></div>
          </div>
          <div class="setting-row">
            <div><strong>Grievance Officer</strong><div style="font-size:12px;color:var(--muted);"><a href="mailto:grievance@vargdesk.co.in" style="color:var(--accent);text-decoration:none;">grievance@vargdesk.co.in</a> · Resolution within 90 days (Rule 14(3))</div></div>
          </div>
          <div class="setting-row">
            <div><strong>Helpdesk &amp; Support</strong><div style="font-size:12px;color:var(--muted);"><a href="mailto:helpdesk@vargdesk.co.in" style="color:var(--accent);text-decoration:none;">helpdesk@vargdesk.co.in</a> · Technical &amp; account assistance</div></div>
            <a href="mailto:helpdesk@vargdesk.co.in" class="btn-outline btn-sm" style="text-decoration:none;">Email Helpdesk</a>
          </div>
          <div class="setting-row">
            <div><strong>Cookie &amp; Storage Preferences</strong><div id="cookie-consent-status-text" style="font-size:12px;color:var(--muted);">${(() => { const c = getCookieConsent(); return !c ? "Not set yet" : (c.functional ? "All Accepted (Essential + Functional)" : "Essential Only"); })()}</div></div>
            <button type="button" class="btn-outline btn-sm" onclick="openCookiePreferences()">Manage</button>
          </div>
          <div class="setting-row">
            <div><strong>Export My Data (JSON)</strong><div style="font-size:12px;color:var(--muted);">Download your DPDP profile &amp; consent record</div></div>
            <button type="button" class="btn-outline btn-sm" onclick="exportUserData()">Export JSON</button>
          </div>
          <div class="setting-row">
            <div><strong>Withdraw Consent &amp; Delete Data</strong><div style="font-size:12px;color:var(--muted);">Clear session data and withdraw DPDP consent</div></div>
            <button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="withdrawUserConsent()">Withdraw</button>
          </div>
        </div>
      `;
    } else if (tab === "feedback") {
      panelHtml = `
        <div class="card" style="padding:18px;display:grid;gap:12px;">
          <h4>Send Review, Feedback or Report a Bug</h4>
          <div style="font-size:13px;color:var(--muted);">Need direct help? Email <a href="mailto:helpdesk@vargdesk.co.in" style="color:var(--accent);font-weight:600;text-decoration:none;">helpdesk@vargdesk.co.in</a> or <a href="mailto:grievance@vargdesk.co.in" style="color:var(--accent);font-weight:600;text-decoration:none;">grievance@vargdesk.co.in</a>.</div>
          <div class="form-group">
            <label>Category</label>
            <select id="fb-type" style="padding:9px 12px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);">
              <option value="review">App Review</option>
              <option value="feature">Feature Request</option>
              <option value="bug">Bug Report</option>
            </select>
          </div>
          <div class="form-group">
            <label>Message</label>
            <div style="position:relative;">
              <textarea id="fb-msg" rows="3" maxlength="500" oninput="updateFeedbackCounter(this)" placeholder="Share your review, suggestion or issue..." style="width:100%;padding:9px 12px 24px 12px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);"></textarea>
              <span id="fb-char-count" style="position:absolute;right:10px;bottom:8px;font-size:11px;color:var(--muted);pointer-events:none;">0/500</span>
            </div>
          </div>
          <div style="display:flex;gap:10px;align-items:center;">
            <button type="button" class="btn-primary btn-sm" onclick="submitFeedback()">Submit Feedback</button>
            <button type="button" class="btn-outline btn-sm" onclick="refreshAdminFeedback()">Refresh</button>
          </div>
        </div>
        <div class="card">
          ${state.feedbackList.length === 0 ? `<div class="suggestion-card" style="color:var(--muted);">No feedback submitted yet.</div>` : state.feedbackList.map((f) => {
        const allowDelete = canDeleteAny || f.sender_name === state.user.name;
        return `
              <div class="suggestion-card">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap;">
                  <div>
                    <strong>${escapeHtml(f.sender_name || "User")}</strong>
                    <span style="font-size:11px;color:var(--muted);margin-left:8px;">${escapeHtml(formatReviewTime(f.created_at))}</span>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span class="suggestion-type ${f.type === "bug" ? "type-bug" : "type-feature"}">${escapeHtml(f.type || "review")}</span>
                    ${allowDelete ? `<button type="button" class="btn-outline btn-sm" style="padding:3px 9px;font-size:11px;color:var(--brick);" onclick="deleteFeedback('${escapeHtml(f.id)}')">Delete</button>` : ""}
                  </div>
                </div>
                <p style="font-size:13px;color:var(--muted);">${escapeHtml(f.message)}</p>
              </div>
            `;
      }).join("")}
        </div>
      `;
    } else if (tab === "about") {
      panelHtml = `
        <div class="card" style="padding:20px;display:grid;gap:10px;">
          <div style="display:flex;align-items:center;gap:12px;">
            <img src="logo.png" alt="VargDesk" style="width:42px;height:42px;object-fit:contain;" />
            <div>
              <h3>VargDesk</h3>
              <p style="font-size:12.5px;color:var(--muted);">Version ${APP_BUILD_NUMBER ? "1.0." + APP_BUILD_NUMBER : "2.0"} (Build #${APP_BUILD_NUMBER}) · Desktop Web &amp; Android APK</p>
            </div>
          </div>

          ${state.user.role !== "admin" ? `<div class="setting-row">
            <div><strong>App Roadmap Tour</strong><div style="font-size:12px;color:var(--muted);">Show the feature roadmap after every login and after app updates</div></div>
            <div class="toggle-track ${state.tourEnabled !== false ? "on" : ""}" onclick="toggleAppTour()"><div class="toggle-thumb"></div></div>
          </div>` : ""}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
            ${state.user.role !== "admin" ? `<button type="button" class="btn-outline btn-sm" onclick="replayAppTour()">Replay Roadmap</button>` : ""}
            <button type="button" class="btn-outline btn-sm" onclick="openVideoGuide()">Watch App Overview &amp; Install Guide</button>
            <button type="button" class="btn-outline btn-sm" onclick="checkForAppUpdate(true)">Check for Updates</button>
          </div>
        </div>
        <button type="button" class="settings-signout-btn" onclick="signOutUser()">Sign Out</button>
      `;
    } else {
      const activeBatch = state.batches.find((b) => b.id === (state.user.batch_id || state.selectedBatchId)) || state.batches[0];
      const batchLabel = state.user.role === "admin" ? "All Batches (Admin)" : activeBatch ? `${activeBatch.name} (${getBatchCode(activeBatch)})` : "No batch joined yet";
      const contactLabel = state.user.email || state.user.phone || "Not linked";
      const roleLabel = state.user.role ? state.user.role.charAt(0).toUpperCase() + state.user.role.slice(1) : "User";

      panelHtml = `
        <div class="card profile-header">
          <div class="profile-avatar">${photo ? `<img src="${photo}" alt="Profile" />` : escapeHtml(initials)}</div>
          <div style="flex:1;min-width:160px;">
            <h3>${escapeHtml(state.user.name)}</h3>
            <p style="font-size:13px;color:var(--muted);">${escapeHtml(contactLabel)} · ${escapeHtml(roleLabel)}</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <label class="btn-outline btn-sm" style="cursor:pointer;display:inline-flex;align-items:center;">
              ${photo ? "Change Photo" : "Add Profile Pic"}
              <input type="file" accept="image/jpeg,image/png,image/webp" style="display:none;" onchange="handleProfilePhotoUpload(event)" />
            </label>
            ${photo ? `<button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="removeProfilePhoto()">Remove</button>` : ""}
          </div>
        </div>
        <div class="card">
          <div class="setting-row">
            <div><strong>Coaching Institute</strong><div style="font-size:12px;color:var(--muted);">${escapeHtml(state.coachingName)}</div></div>
            ${state.user.role === "teacher" ? `<input type="text" value="${escapeHtml(state.coachingName)}" onchange="updateCoachingName(this.value)" style="width:200px;" />` : `<span class="id-badge">Active</span>`}
          </div>
          <div class="setting-row">
            <div><strong>${state.user.email ? "Email Address" : "Mobile Number"}</strong><div style="font-size:12px;color:var(--muted);">${escapeHtml(contactLabel)}</div></div>
            <span class="id-badge">${escapeHtml(roleLabel)}</span>
          </div>
          <div class="setting-row">
            <div><strong>Primary Batch</strong><div style="font-size:12px;color:var(--muted);">${escapeHtml(batchLabel)}</div></div>
            ${state.user.role !== "admin" && activeBatch ? `<span class="id-badge mono-id">${escapeHtml(getBatchCode(activeBatch))}</span>` : ""}
          </div>
          <div class="setting-row" style="flex-direction:column;align-items:stretch;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
              <div>
                <strong>Password</strong>
                <div style="font-size:13px;color:var(--muted);letter-spacing:0.14em;margin-top:2px;">${profileVerifiedPass ? escapeHtml(profileVerifiedPass) : "••••••••••"}</div>
              </div>
              <button type="button" class="btn-outline btn-sm" onclick="toggleProfilePasswordBox()">${profilePassBoxOpen ? "Hide" : "View / Change"}</button>
            </div>
            ${profilePassBoxOpen ? `
              <div style="padding-top:10px;border-top:1px solid var(--border);display:grid;gap:10px;">
                ${!profileVerifiedPass ? `
                  <div style="display:flex;gap:8px;align-items:center;">
                    <input id="profile-verify-pass-input" type="password" placeholder="Enter your password to view" />
                    <button type="button" class="btn-primary btn-sm" onclick="verifyProfilePassword()" style="white-space:nowrap;">Verify</button>
                  </div>
                ` : `
                  ${state.user.role !== "admin" ? `
                    <div style="display:flex;gap:8px;align-items:center;">
                      <input id="profile-new-pass-input" type="password" placeholder="New password (min 6 chars)" />
                      <button type="button" class="btn-primary btn-sm" onclick="changeProfilePassword()" style="white-space:nowrap;">Update</button>
                    </div>
                  ` : `<div style="font-size:12px;color:var(--muted);">Admin password is managed in server configuration.</div>`}
                `}
              </div>
            ` : ""}
          </div>
          <div class="setting-row">
            <div><strong>Account &amp; DPDP Status</strong><div style="font-size:12px;color:var(--muted);">Verified · Consent active</div></div>
            <span class="status-pill status-present">Verified</span>
          </div>
          ${state.user.is_minor ? `
            <div class="setting-row">
              <div><strong>Parent / Guardian Consent</strong><div style="font-size:12px;color:var(--muted);">${escapeHtml(state.user.guardian_name || "Verified")} (${escapeHtml(state.user.guardian_contact || "")})</div></div>
            </div>
          ` : ""}
        </div>
      `;
    }

    el.innerHTML = `
      <div class="settings-layout">
        <div class="settings-nav">
          <div class="settings-group">
            <div class="settings-group-label">Account</div>
            <div class="settings-group-list">
              <button type="button" class="settings-nav-btn ${tab === "profile" ? "active" : ""}" onclick="switchSettingsTab('profile', event)">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                <span>Profile</span>
              </button>
              ${(state.user?.role === "teacher" || state.user?.role === "admin") ? `<button type="button" class="settings-nav-btn ${tab === "subscription" ? "active" : ""}" onclick="switchSettingsTab('subscription', event)">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
                <span>Billing &amp; Plans</span>
              </button>` : ""}
              <button type="button" class="settings-nav-btn ${tab === "privacy" ? "active" : ""}" onclick="switchSettingsTab('privacy', event)">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                <span>Privacy &amp; Legal</span>
              </button>
            </div>
          </div>

          <div class="settings-group">
            <div class="settings-group-label">Preferences</div>
            <div class="settings-group-list">
              <button type="button" class="settings-nav-btn ${tab === "appearance" ? "active" : ""}" onclick="switchSettingsTab('appearance', event)">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                <span>Appearance</span>
              </button>
            </div>
          </div>

          <div class="settings-group">
            <div class="settings-group-label">Support</div>
            <div class="settings-group-list">
              <button type="button" class="settings-nav-btn ${tab === "feedback" ? "active" : ""}" onclick="switchSettingsTab('feedback', event)">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                <span>Feedback</span>
              </button>
              <button type="button" class="settings-nav-btn ${tab === "about" ? "active" : ""}" onclick="switchSettingsTab('about', event)">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                <span>About</span>
              </button>
            </div>
          </div>
        </div>

        <div class="settings-panel">
          ${panelHtml}
        </div>
      </div>
    `;
  }

  window.switchSettingsTab = function (tab, ev) { state.settingsTab = tab; profilePassBoxOpen = false; profileVerifiedPass = ""; runTransition(renderSettingsContent, ev, false, false); };
  window.updateCoachingName = function (v) { state.coachingName = v || "VargDesk"; saveState(); updateHeader(); showToast("Coaching name updated."); };
  window.toggleDarkMode = function (ev) {
    const nextDark = !state.dark;
    const applyNext = () => {
      state.dark = nextDark;
      saveState();
      applyTheme();
      renderSettingsContent();
    };
    const reduced = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (reduced || typeof document.startViewTransition !== "function") {
      applyNext();
      return;
    }
    const x = ev && typeof ev.clientX === "number" ? ev.clientX : window.innerWidth * 0.5;
    const y = ev && typeof ev.clientY === "number" ? ev.clientY : window.innerHeight * 0.5;
    const maxR = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const root = document.documentElement;
    root.style.setProperty("--vd-vt-x", x + "px");
    root.style.setProperty("--vd-vt-y", y + "px");
    root.style.setProperty("--vd-vt-r", maxR + "px");
    root.classList.add("vd-theme-vt");
    const vt = document.startViewTransition(() => applyNext());
    vt.ready.then(() => {
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${maxR}px at ${x}px ${y}px)`
          ]
        },
        {
          duration: 520,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)"
        }
      );
    }).catch(() => {});
    vt.finished.finally(() => {
      root.classList.remove("vd-theme-vt");
    });
  };
  window.toggleTransitions = function () { state.nanoEnabled = state.nanoEnabled === false; saveState(); applyTheme(); renderSettingsContent(); showToast(state.nanoEnabled ? "Page transitions enabled." : "Page transitions turned off."); };
  window.changeAccentColor = function (val) { state.accentColor = val; saveState(); applyTheme(); };
  window.replayPolicyFromSettings = function () { openLegalModal(); };
  window.submitFeedback = async function () {
    if (!checkRateLimit("submitting feedback")) return;
    const type = document.getElementById("fb-type")?.value || "review";
    const msg = (document.getElementById("fb-msg")?.value || "").trim();
    if (!msg) { showToast("Please enter a message."); return; }
    if (!checkFeedbackClientLimit()) return;
    try {
      const res = await apiFetch("/api/feedback", {
        method: "POST",
        body: JSON.stringify({
          sender_name: state.user.name,
          sender_role: state.user.role,
          type,
          message: msg
        })
      });
      state.feedbackList.unshift(res.feedback || { id: "fb_" + Date.now(), sender_name: state.user.name, type, message: msg, created_at: new Date().toISOString() });
      saveState();
      renderSettingsContent();
      showToast("Feedback submitted.");
    } catch (err) {
      showToast(err.message);
    }
  };
  window.exportUserData = function () {
    const blob = new Blob([JSON.stringify(state.user, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "vargdesk-my-data.json";
    a.click();
  };
  window.withdrawUserConsent = function () {
    sessionPhotoUrls.forEach((u) => URL.revokeObjectURL(u));
    sessionPhotoUrls = [];
    localStorage.removeItem("vargdesk_ui_state_v1");
    state = JSON.parse(JSON.stringify(DEFAULT_STATE));
    window.state = state;
    renderAuthScreen();
    showToast("Consent withdrawn and local data cleared.");
  };
  window.signOutUser = function () {
    const fcmTok = (() => { try { return localStorage.getItem("vargdesk_fcm_token") || ""; } catch (e) { return ""; } })();
    if (fcmTok && (state.userToken || state.adminToken)) {
      apiFetch("/api/notifications/unregister-token", {
        method: "POST",
        body: JSON.stringify({ token: fcmTok })
      }).catch(() => { });
    }
    sessionPhotoUrls.forEach((u) => URL.revokeObjectURL(u));
    sessionPhotoUrls = [];
    profilePassBoxOpen = false;
    profileVerifiedPass = "";
    state.user = null;
    state.batches = [];
    state.selectedBatchId = "";
    state.legalAccepted = false;
    state.live.open = false;
    saveState();
    renderAuthScreen();
  };

  const TOUR_VERSION = 2;
  let tourLoginFlag = false;
  let tourActive = false;
  let tourStepIndex = 0;
  let tourSteps = [];
  let tourRetryTimer = null;

  const TOUR_ICONS = {
    wave: '<path d="M12 2l2.4 6.9H22l-6 4.4 2.3 7L12 16l-6.3 4.3 2.3-7-6-4.4h7.6z"/>',
    batch: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8"/><path d="m16 7 3 3"/>',
    assign: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M9 12h6M9 16h4"/>',
    live: '<path d="m22 8-6 4 6 4V8z"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
    att: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="m9 14 2 2 4-4"/>',
    play: '<circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'
  };

  const TOUR_TARGETS = {
    newBatch: () => document.querySelector('#screen-home button[onclick*="modal-batch"]'),
    liveBtn: () => document.querySelector('#screen-home button[onclick^="openLiveWindow"]'),
    joinCard: () => document.getElementById("join-batch-code-input")?.closest(".card"),
    firstBatch: () => document.querySelector("#screen-home .batch-grid .batch-card"),
    navSubscription: () => document.getElementById("nav-btn-subscription"),
    navAttendance: () => document.getElementById("nav-btn-attendance"),
    navSettings: () => document.getElementById("nav-btn-settings"),
    adminStats: () => document.querySelector("#screen-home .stats-row"),
    adminReset: () => document.getElementById("btn-reset-rl-admin")
  };

  function buildTourSteps(role, firstName) {
    const hi = firstName ? "Welcome to VargDesk, " + firstName + "!" : "Welcome to VargDesk!";
    if (role === "teacher") {
      return [
        { icon: "wave", title: hi, desc: "Let us walk you through the app. We will point at each button so you know exactly where everything is.", points: ["Create batches and share Batch IDs", "Run and record live classes", "Track attendance"] },
        { icon: "batch", target: "newBatch", title: "Create your batch", desc: "Tap this button to make a batch (a group of students). Each batch gets a Batch ID like VD-1201 that you share with students so they can join." },
        { icon: "assign", target: "firstBatch", title: "Open a batch for assignments", desc: "Tap any batch to open it. Inside you will find Students, Assignments and Attendance & Focus.", points: ["Publish MCQ, fill in the blank, match the column and more", "Students can answer by typing or with a notebook photo"] },
        { icon: "live", target: "liveBtn", title: "Start a live class", desc: "Tap here to begin teaching. You get a camera, whiteboard, screen share and chat, and you can see who raised a hand.", points: ["Use REC during class to record the lesson", "Set a room limit or lock the room when needed"] },
        { icon: "play", target: "navRecordings", title: "Recordings", desc: "Every class you record is saved here, so students can rewatch lessons any time." },
        { icon: "att", target: "navAttendance", title: "Attendance & Focus", desc: "Attendance is tracked automatically during live classes. Open this to see who joined and how focused they stayed." },
        { icon: "settings", target: "navSettings", title: "Your profile & settings", desc: "Add a profile photo, switch to dark mode, change your coaching name, or replay this roadmap. You can also turn this roadmap off from here (Appearance tab)." }
      ];
    }
    if (role === "admin") {
      return [
        { icon: "wave", title: hi, desc: "A quick tour of the Admin Control Center.", points: [] },
        { icon: "shield", target: "adminStats", title: "Platform overview", desc: "See total students and batches across the whole platform at a glance." },
        { icon: "shield", target: "adminReset", title: "Reset rate limit", desc: "If this device gets rate limited, tap here to reset it." },
        { icon: "settings", target: "navSettings", title: "Settings", desc: "Change appearance, check for updates, replay this roadmap, or turn it off (Appearance tab)." }
      ];
    }
    return [
      { icon: "wave", title: hi, desc: "Let us walk you through the app. We will point at each button so you know exactly where everything is.", points: ["Join your teacher's batch", "Attend live classes and finish assignments", "Rewatch recordings any time"] },
      { icon: "key", target: "joinCard", title: "Join your batch", desc: "Ask your teacher for the Batch ID (like VD-1201), type it here and tap Join Batch. Your class will appear below." },
      { icon: "assign", target: "firstBatch", title: "Assignments", desc: "Tap your batch to open it. Under Assignments you will see the work your teacher has published.", points: ["Answer MCQ, fill in the blank and match questions", "Submit descriptive answers by typing or with a notebook photo"] },
      { icon: "live", target: "liveBtn", title: "Join live classes", desc: "When your teacher goes live, tap this button to join.", points: ["Raise your hand to ask a question", "Attendance is recorded automatically, so keep the app open and in focus"] },
      { icon: "play", target: "navRecordings", title: "Recordings", desc: "Missed a class? Watch recorded lessons here whenever you like." },
      { icon: "settings", target: "navSettings", title: "Your profile & settings", desc: "Add a profile photo, switch to dark mode, or replay this roadmap. You can also turn this roadmap off from here (Appearance tab)." }
    ];
  }

  function resolveTourTarget(step) {
    if (!step || !step.target) return null;
    let el = null;
    try { el = TOUR_TARGETS[step.target] ? TOUR_TARGETS[step.target]() : null; } catch (e) { el = null; }
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return null;
    return el;
  }

  function layoutTour() {
    const overlay = document.getElementById("app-tour-overlay");
    const spot = document.getElementById("tour-spot");
    const card = document.getElementById("tour-card");
    const arrow = document.getElementById("tour-arrow");
    if (!overlay || !spot || !card || !tourActive) return;
    const el = resolveTourTarget(tourSteps[tourStepIndex]);
    if (!el) {
      overlay.classList.remove("has-spot");
      spot.style.display = "none";
      card.classList.remove("anchored");
      card.style.left = "";
      card.style.top = "";
      if (arrow) arrow.style.display = "none";
      return;
    }
    if (!el.closest("#app-header")) { try { el.scrollIntoView({ block: "center" }); } catch (e) { } }
    const r = el.getBoundingClientRect();
    const pad = 6;
    overlay.classList.add("has-spot");
    spot.style.display = "block";
    spot.style.left = (r.left - pad) + "px";
    spot.style.top = (r.top - pad) + "px";
    spot.style.width = (r.width + pad * 2) + "px";
    spot.style.height = (r.height + pad * 2) + "px";

    card.classList.add("anchored");
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    const gap = 16;
    const margin = 12;
    const spaceBelow = vh - (r.bottom + pad) - margin;
    const spaceAbove = r.top - pad - margin;
    let top;
    let placement = "none";
    if (spaceBelow >= ch + gap) { top = r.bottom + pad + gap; placement = "below"; }
    else if (spaceAbove >= ch + gap) { top = r.top - pad - gap - ch; placement = "above"; }
    else { top = Math.max(margin, vh - ch - margin); }
    const left = Math.min(Math.max(r.left + r.width / 2 - cw / 2, margin), Math.max(margin, vw - cw - margin));
    card.style.left = left + "px";
    card.style.top = top + "px";
    if (arrow) {
      if (placement === "none") {
        arrow.style.display = "none";
      } else {
        arrow.style.display = "block";
        arrow.className = "tour-arrow " + (placement === "below" ? "up" : "down");
        const ax = Math.min(Math.max(r.left + r.width / 2 - left - 8, 18), cw - 34);
        arrow.style.left = ax + "px";
      }
    }
  }

  function renderTour() {
    const card = document.getElementById("tour-card");
    if (!card) return;
    const step = tourSteps[tourStepIndex];
    const total = tourSteps.length;
    const last = tourStepIndex === total - 1;
    const pct = Math.round(((tourStepIndex + 1) / total) * 100);

    let dots = "";
    for (let i = 0; i < total; i++) {
      const cls = i < tourStepIndex ? "done" : i === tourStepIndex ? "current" : "";
      dots += `<button type="button" class="tour-dot ${cls}" onclick="tourGo(${i})" aria-label="Go to step ${i + 1}">${i < tourStepIndex ? "&#10003;" : i + 1}</button>`;
      if (i < total - 1) dots += `<span class="tour-line ${i < tourStepIndex ? "done" : ""}"></span>`;
    }

    card.innerHTML = `
      <span id="tour-arrow" class="tour-arrow" style="display:none;"></span>
      <div class="tour-body">
        <div class="tour-top">
          <span class="tour-step-count">Step ${tourStepIndex + 1} of ${total}</span>
          <button type="button" class="tour-skip" onclick="skipAppTour()">${last ? "Close" : "Skip"}</button>
        </div>
        <div class="tour-progress"><div class="tour-progress-fill" style="width:${pct}%;"></div></div>
        <div class="tour-head">
          <div class="tour-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${TOUR_ICONS[step.icon] || TOUR_ICONS.wave}</svg>
          </div>
          <h3 id="tour-title" class="tour-title">${escapeHtml(step.title)}</h3>
        </div>
        <p class="tour-desc">${escapeHtml(step.desc)}</p>
        ${step.points && step.points.length ? `<ul class="tour-points">${step.points.map((pt) => `<li>${escapeHtml(pt)}</li>`).join("")}</ul>` : ""}
        <div class="tour-dots">${dots}</div>
        <div class="tour-actions">
          ${tourStepIndex > 0 ? `<button type="button" class="btn-outline" onclick="tourBack()">Back</button>` : ""}
          <button type="button" id="tour-next-btn" class="btn-primary" onclick="tourNext()">${last ? "Get Started" : "Next"}</button>
        </div>
      </div>
    `;
    layoutTour();
    clearTimeout(tourRetryTimer);

    tourRetryTimer = setTimeout(layoutTour, 350);
    const nextBtn = document.getElementById("tour-next-btn");
    if (nextBtn) nextBtn.focus({ preventScroll: true });
  }

  function onTourKey(e) {
    if (!tourActive) return;
    if (e.key === "Escape") { skipAppTour(); }
    else if (e.key === "ArrowRight") { tourNext(); }
    else if (e.key === "ArrowLeft") { tourBack(); }
  }

  function startTour() {
    if (tourActive || !state.user || state.user.role === "admin") return;
    const firstName = String(state.user.name || "").trim().split(/\s+/)[0] || "";
    tourSteps = buildTourSteps(state.user.role, firstName);
    tourStepIndex = 0;
    tourActive = true;
    let overlay = document.getElementById("app-tour-overlay");
    if (overlay) overlay.remove();
    overlay = document.createElement("div");
    overlay.id = "app-tour-overlay";
    overlay.className = "tour-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "tour-title");
    overlay.innerHTML = '<div id="tour-spot" class="tour-spot" style="display:none;"></div><div id="tour-card" class="card tour-card"></div>';
    document.body.appendChild(overlay);
    document.addEventListener("keydown", onTourKey);
    window.addEventListener("resize", layoutTour);
    renderTour();
    if (isAppOffline) setBackgroundInert(true);
  }

  function closeTour() {
    tourActive = false;
    clearTimeout(tourRetryTimer);
    document.removeEventListener("keydown", onTourKey);
    window.removeEventListener("resize", layoutTour);
    document.getElementById("app-tour-overlay")?.remove();
    state.tourSeenVersion = TOUR_VERSION;
    saveState();
  }

  async function computeAdminUpdateSummary() {
    try {
      const [compRes, bugRes, notifRes] = await Promise.allSettled([
        apiFetch("/api/admin/complaints"),
        apiFetch("/api/admin/bugs"),
        apiFetch("/api/admin/notifications")
      ]);
      const parts = [];
      let total = 0;
      if (compRes.status === "fulfilled" && Array.isArray(compRes.value?.complaints)) {
        adminDataCache.complaints = compRes.value.complaints;
      }
      const openComplaints = (Array.isArray(adminDataCache.complaints) ? adminDataCache.complaints : [])
        .filter((c) => c && String(c.status || "open").toLowerCase() !== "resolved").length;
      if (openComplaints > 0) {
        total += openComplaints;
        parts.push(`${openComplaints} complaint${openComplaints === 1 ? "" : "s"}`);
      }
      if (bugRes.status === "fulfilled" && Array.isArray(bugRes.value?.bugs)) {
        adminBugs = bugRes.value.bugs;
      }
      const localBugs = typeof runFrontendBugChecks === "function" ? runFrontendBugChecks() : [];
      const allBugs = (Array.isArray(adminBugs) ? adminBugs : [])
        .concat(localBugs.filter((lb) => !(Array.isArray(adminBugs) ? adminBugs : []).some((b) => b.title === lb.title)));
      if (allBugs.length > 0) {
        total += allBugs.length;
        parts.push(`${allBugs.length} bug${allBugs.length === 1 ? "" : "s"}`);
      }
      if (notifRes.status === "fulfilled" && Array.isArray(notifRes.value?.notifications)) {
        adminDataCache.notifications = notifRes.value.notifications;
      }
      const unreadIds = typeof getReadNotifIds === "function" ? getReadNotifIds() : new Set();
      const unreadNotifs = (Array.isArray(adminDataCache.notifications) ? adminDataCache.notifications : [])
        .filter((n) => n && n.id && !unreadIds.has(String(n.id))).length;
      if (unreadNotifs > 0) {
        total += unreadNotifs;
        parts.push(`${unreadNotifs} alert${unreadNotifs === 1 ? "" : "s"}`);
      }
      return { total, summary: parts.join(" · ") };
    } catch (e) {
      return { total: 0, summary: "" };
    }
  }

  window.closeAdminWelcome = function () {
    const el = document.getElementById("vd-admin-welcome-overlay");
    if (!el) return;
    el.classList.remove("is-open");
    setTimeout(() => el.remove(), 220);
  };

  async function showAdminWelcomeMessage() {
    if (!state.user || state.user.role !== "admin") return;
    document.getElementById("vd-admin-welcome-overlay")?.remove();
    const overlay = document.createElement("div");
    overlay.id = "vd-admin-welcome-overlay";
    overlay.className = "vd-admin-welcome-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.onclick = (e) => { if (e.target === overlay) closeAdminWelcome(); };
    overlay.innerHTML = `
      <div class="vd-admin-welcome-card">
        <div class="vd-admin-welcome-icon" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
        </div>
        <h2 class="vd-admin-welcome-title">Welcome Admin</h2>
        <p id="vd-admin-welcome-phrase" class="vd-admin-welcome-phrase">Checking updates...</p>
        <div id="vd-admin-welcome-meta" class="vd-admin-welcome-meta hidden"></div>
        <button type="button" class="vd-admin-welcome-btn" onclick="closeAdminWelcome()">Continue</button>
      </div>
    `;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add("is-open"));
    const info = await computeAdminUpdateSummary();
    const phraseEl = document.getElementById("vd-admin-welcome-phrase");
    const metaEl = document.getElementById("vd-admin-welcome-meta");
    if (!phraseEl) return;
    if (info.total > 0) {
      phraseEl.textContent = "You have updates";
      phraseEl.classList.add("has-updates");
      if (metaEl && info.summary) {
        metaEl.textContent = info.summary;
        metaEl.classList.remove("hidden");
      }
    } else {
      phraseEl.textContent = "No updates for now";
      phraseEl.classList.add("no-updates");
    }
  }

  function maybeStartTour() {
    const login = tourLoginFlag;
    tourLoginFlag = false;
    if (!state.user) return;
    if (state.user.role === "admin") {
      if (login) showAdminWelcomeMessage();
      return;
    }
    if (tourActive || state.tourEnabled === false) return;
    if (isAppOffline) { tourLoginFlag = login; return; }
    if (login || (state.tourSeenVersion || 0) < TOUR_VERSION) startTour();
  }

  window.tourNext = function () {
    if (!tourActive) return;
    if (tourStepIndex >= tourSteps.length - 1) { closeTour(); return; }
    tourStepIndex++;
    renderTour();
  };
  window.tourBack = function () {
    if (!tourActive || tourStepIndex === 0) return;
    tourStepIndex--;
    renderTour();
  };
  window.tourGo = function (i) {
    if (!tourActive || i < 0 || i >= tourSteps.length) return;
    tourStepIndex = i;
    renderTour();
  };
  window.skipAppTour = function () { if (tourActive) closeTour(); };
  window.replayAppTour = function () {
    if (tourActive || state.user?.role === 'admin') return;

    window.goHome();
    setTimeout(startTour, 700);
  };
  window.toggleAppTour = function () {
    if (state.user?.role === 'admin') return;
    state.tourEnabled = state.tourEnabled === false;
    saveState();
    renderSettingsContent();
    showToast(state.tourEnabled ? "Roadmap tour turned on." : "Roadmap tour turned off.");
  };

  function loadSocketIoScript() {
    return new Promise((resolve, reject) => {
      if (window.io) return resolve(window.io);
      const loadUrl = (url, onFail) => {
        const s = document.createElement("script");
        s.src = url;
        s.onload = () => (window.io ? resolve(window.io) : onFail());
        s.onerror = onFail;
        document.head.appendChild(s);
      };
      loadUrl(`${API_BASE_URL}/socket.io/socket.io.js`, () => {
        loadUrl("https://cdn.socket.io/4.7.5/socket.io.min.js", () => {
          reject(new Error("Could not load live server socket."));
        });
      });
    });
  }

  const LIVE_QUALITY_LEVELS = {
    "1080": { w: 1920, h: 1080, label: "1080p (Full HD)", budget: 12000000, min: 1200000, max: 3000000 },
    "1440": { w: 2560, h: 1440, label: "1440p (2K)", budget: 18000000, min: 2000000, max: 5000000 },
    "2160": { w: 3840, h: 2160, label: "2160p (4K)", budget: 28000000, min: 3500000, max: 8000000 }
  };
  let liveCpuFpsFactor = 1;
  let liveGovernorTimer = null;

  function getLiveQualityKey() {
    const k = String(state.live.videoQuality || "1080");
    return LIVE_QUALITY_LEVELS[k] ? k : "1080";
  }

  function getLiveVideoProfile(peerCount, track) {
    const q = LIVE_QUALITY_LEVELS[getLiveQualityKey()];
    const n = Math.max(1, peerCount);
    const baseFps = n <= 3 ? 30 : n <= 6 ? 24 : 15;
    let scale = 1;
    try {
      const st = track && typeof track.getSettings === "function" ? track.getSettings() : null;
      const shortSide = st && st.width && st.height ? Math.min(st.width, st.height) : 0;
      if (shortSide) scale = Math.max(1, shortSide / q.h);
    } catch (e) { }
    return {
      bitrate: Math.max(q.min, Math.min(q.max, Math.floor(q.budget / n))),
      fps: Math.max(10, Math.round(baseFps * liveCpuFpsFactor)),
      scale
    };
  }

  function boostVideoSenderQuality(sender) {
    if (!sender || typeof sender.getParameters !== "function" || typeof sender.setParameters !== "function") return;
    try {
      const prof = getLiveVideoProfile(peerConnections.size, sender.track);
      const params = sender.getParameters();
      if (!params.encodings || !params.encodings.length) params.encodings = [{}];
      params.encodings[0].maxBitrate = Math.round(prof.bitrate * (sender._vdFactor || 1));
      params.encodings[0].maxFramerate = prof.fps;
      params.encodings[0].scaleResolutionDownBy = prof.scale;
      params.degradationPreference = "maintain-resolution";
      sender.setParameters(params).catch(() => { });
    } catch (e) { }
  }

  function retuneTeacherSenders() {
    if (state.user?.role !== "teacher") return;
    peerConnections.forEach((pc) => {
      pc.getSenders().forEach((sd) => {
        if (sd.track && sd.track.kind === "video") boostVideoSenderQuality(sd);
      });
    });
  }

  async function liveQualityGovernorTick() {
    if (state.user?.role !== "teacher" || !peerConnections.size) return;
    let cpuLimited = false;
    for (const pc of Array.from(peerConnections.values())) {
      const sender = pc.getSenders().find((sd) => sd.track && sd.track.kind === "video");
      if (!sender || typeof sender.getStats !== "function") continue;
      let lost = 0;
      let limited = "none";
      try {
        const stats = await sender.getStats();
        stats.forEach((r) => {
          if (r.type === "outbound-rtp" && r.kind === "video") limited = r.qualityLimitationReason || "none";
          if (r.type === "remote-inbound-rtp" && r.kind === "video" && typeof r.fractionLost === "number") lost = r.fractionLost;
        });
      } catch (e) { continue; }
      if (limited === "cpu") cpuLimited = true;
      const f = sender._vdFactor || 1;
      if (lost > 0.08 || limited === "bandwidth") sender._vdFactor = Math.max(0.35, f * 0.7);
      else if (lost < 0.02 && limited === "none" && f < 1) sender._vdFactor = Math.min(1, f * 1.15);
    }
    if (cpuLimited) liveCpuFpsFactor = Math.max(0.5, liveCpuFpsFactor - 0.15);
    else if (liveCpuFpsFactor < 1) liveCpuFpsFactor = Math.min(1, liveCpuFpsFactor + 0.05);
    retuneTeacherSenders();
  }

  function ensureLiveGovernor() {
    if (liveGovernorTimer || state.user?.role !== "teacher") return;
    liveGovernorTimer = setInterval(() => { liveQualityGovernorTick().catch(() => { }); }, 5000);
  }

  function stopLiveGovernor() {
    if (liveGovernorTimer) { clearInterval(liveGovernorTimer); liveGovernorTimer = null; }
    liveCpuFpsFactor = 1;
  }

  function capStudentSenders(pc) {
    if (!pc || state.user?.role === "teacher") return;
    pc.getSenders().forEach((sd) => {
      if (!sd.track || typeof sd.getParameters !== "function") return;
      try {
        const params = sd.getParameters();
        if (!params.encodings || !params.encodings.length) params.encodings = [{}];
        if (sd.track.kind === "video") {
          params.encodings[0].maxBitrate = 150000;
          params.encodings[0].maxFramerate = 15;
        } else {
          params.encodings[0].maxBitrate = 32000;
        }
        sd.setParameters(params).catch(() => { });
      } catch (e) { }
    });
  }

  function preferHighQualityCodecs(pc) {
    try {
      if (!pc || typeof pc.getTransceivers !== "function" || typeof RTCRtpReceiver === "undefined" || typeof RTCRtpReceiver.getCapabilities !== "function") return;
      const caps = RTCRtpReceiver.getCapabilities("video");
      if (!caps || !Array.isArray(caps.codecs)) return;
      const h264 = caps.codecs.filter((c) => /H264/i.test(c.mimeType));
      const vp9 = caps.codecs.filter((c) => /VP9/i.test(c.mimeType));
      const rest = caps.codecs.filter((c) => !/H264|VP9/i.test(c.mimeType));
      const ordered = h264.concat(vp9, rest);
      pc.getTransceivers().forEach((tr) => {
        if (tr.sender && tr.sender.track && tr.sender.track.kind === "video" && typeof tr.setCodecPreferences === "function") {
          try { tr.setCodecPreferences(ordered); } catch (e) { }
        }
      });
    } catch (e) { }
  }

  function stopZoomCrop() {
    if (zoomCropRaf) { cancelAnimationFrame(zoomCropRaf); zoomCropRaf = 0; }
    if (zoomCropStream) {
      zoomCropStream.getTracks().forEach((t) => t.stop());
      zoomCropStream = null;
    }
    if (zoomCropVideo) {
      zoomCropVideo.srcObject = null;
      zoomCropVideo = null;
    }
  }

  function startZoomCrop(zoomFactor) {
    if (state.user?.role !== "teacher" || !localStream || state.live.sharing) return false;
    const rawTrack = localStream.getVideoTracks()[0];
    if (!rawTrack) return false;
    stopZoomCrop();
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.autoplay = true;
    v.srcObject = new MediaStream([rawTrack]);
    v.play().catch(() => { });
    zoomCropVideo = v;

    const cvs = document.createElement("canvas");
    const settings = rawTrack.getSettings ? rawTrack.getSettings() : {};
    const srcW = settings.width || 1280;
    const srcH = settings.height || 720;
    cvs.width = Math.min(1920, Math.max(1280, srcW));
    cvs.height = Math.round(cvs.width * (srcH / srcW)) || 720;
    const ctx = cvs.getContext("2d");

    const draw = () => {
      if (!zoomCropVideo || !localStream || state.live.sharing || stageZoom <= 1) return;
      const vw = v.videoWidth || srcW;
      const vh = v.videoHeight || srcH;
      if (vw > 0 && vh > 0 && ctx) {
        const cropW = vw / stageZoom;
        const cropH = vh / stageZoom;
        const sx = (vw - cropW) / 2;
        const sy = (vh - cropH) / 2;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(v, sx, sy, cropW, cropH, 0, 0, cvs.width, cvs.height);
      }
      zoomCropRaf = requestAnimationFrame(draw);
    };
    zoomCropRaf = requestAnimationFrame(draw);
    zoomCropStream = cvs.captureStream(30);
    const cropTrack = zoomCropStream.getVideoTracks()[0];
    if (cropTrack) {
      try { if ("contentHint" in cropTrack) cropTrack.contentHint = "detail"; } catch (e) { }
      replaceOutgoingVideoTrack(cropTrack);
    }
    return true;
  }

  async function applyHardwareCameraZoom(zoomLevel) {
    if (state.user?.role !== "teacher" || !localStream) return false;
    const track = localStream.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== "function" || typeof track.applyConstraints !== "function") return false;
    try {
      const caps = track.getCapabilities();
      if (!caps || !caps.zoom) return false;
      const minZ = Number(caps.zoom.min) || 1;
      const maxZ = Number(caps.zoom.max) || 1;
      if (maxZ <= minZ) return false;
      const targetZ = Math.min(maxZ, Math.max(minZ, zoomLevel));
      await track.applyConstraints({ advanced: [{ zoom: targetZ }] });
      return true;
    } catch (e) {
      return false;
    }
  }

  async function startLocalMediaInner() {
    const facing = { ideal: state.live.camFacingMode || "environment" };
    const audioOpts = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    const q = LIVE_QUALITY_LEVELS[getLiveQualityKey()];
    const qualitySelect = document.getElementById("video-quality-select");
    if (qualitySelect) qualitySelect.value = getLiveQualityKey();
    try {
      if (localStream) localStream.getTracks().forEach((t) => t.stop());

      const attempts = [
        { width: { ideal: q.w, min: 1920 }, height: { ideal: q.h, min: 1080 }, frameRate: { ideal: 30, min: 15 } },
        { width: { ideal: q.w }, height: { ideal: q.h }, frameRate: { ideal: 30 } },
        { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        {}
      ];
      let lastErr = null;
      localStream = null;
      for (const v of attempts) {
        try {
          localStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, ...v }, audio: audioOpts });
          break;
        } catch (e) { lastErr = e; }
      }
      if (!localStream) throw lastErr || new Error("Camera unavailable");
      try {
        const vt = localStream.getVideoTracks()[0];
        const st = vt && vt.getSettings ? vt.getSettings() : null;
        if (st && st.width && st.height && Math.min(st.width, st.height) < 1000) {
          showToast("This camera only supports " + st.width + "x" + st.height + ". 1080p is not available on it.");
        }
      } catch (e) { }
      localStream.getAudioTracks().forEach((t) => (t.enabled = state.live.mic !== false));
      localStream.getVideoTracks().forEach((t) => {
        t.enabled = state.live.cam !== false;
        try { if ("contentHint" in t) t.contentHint = "detail"; } catch (e) { }
      });
      replaceOutgoingVideoTrack(localStream.getVideoTracks()[0]);
      if (stageZoom > 1) {
        teacherHardwareZoomed = await applyHardwareCameraZoom(stageZoom);
        if (socket) socket.emit("wb-sync", { type: "teacher-zoom", zoom: stageZoom, hardwareZoomed: teacherHardwareZoomed });
      }
      attachVideoStream();
    } catch (err) {
      try {
        localStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        localStream.getAudioTracks().forEach((t) => (t.enabled = state.live.mic !== false));
      } catch (e2) {
        showToast("Camera/Mic permission not granted.");
      }
    }
  }

  async function startStudentAudioInner() {
    try {
      if (localStream) localStream.getTracks().forEach((t) => t.stop());
      localStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: state.live.camFacingMode || "user" }, width: { ideal: 320 }, height: { ideal: 240 } },
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      localStream.getAudioTracks().forEach((t) => (t.enabled = state.live.mic !== false));
      localStream.getVideoTracks().forEach((t) => (t.enabled = state.live.cam !== false));
      renderLiveRoster();
    } catch (e) {
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
        localStream.getAudioTracks().forEach((t) => (t.enabled = state.live.mic !== false));
      } catch (e2) { }
    }
  }

  async function startLocalMedia() {
    await startLocalMediaInner();
    if (sfuRoom) syncSfuPublishing();
  }

  async function startStudentAudio() {
    await startStudentAudioInner();
    if (sfuRoom) syncSfuPublishing();
  }

  function renderStudentCamStrip() {
    renderLiveRoster();
  }

  function replaceOutgoingVideoTrack(newTrack) {
    if (!newTrack) return;
    if (sfuRoom) syncSfuPublishing(newTrack);
    peerConnections.forEach((pc) => {
      const sender = pc.getSenders().find((sd) => sd.track && sd.track.kind === "video") ||
        (pc.getTransceivers ? (pc.getTransceivers().find((tr) => tr.receiver && tr.receiver.track && tr.receiver.track.kind === "video") || {}).sender : null);
      if (sender) sender.replaceTrack(newTrack).then(() => { if (state.user?.role === "teacher") boostVideoSenderQuality(sender); }).catch(() => { });
    });
  }

  function showUnmuteButton(mediaEl) {
    const stage = document.getElementById("stage-canvas");
    if (!stage) return;
    let btn = document.getElementById("vd-unmute-btn");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "vd-unmute-btn";
      btn.type = "button";
      btn.className = "btn-primary btn-sm";
      btn.style.cssText = "position:absolute;bottom:52px;left:50%;transform:translateX(-50%);z-index:12;box-shadow:0 6px 20px rgba(0,0,0,0.45);";
      btn.textContent = "Tap to Unmute Teacher Audio";
      stage.appendChild(btn);
    }
    btn.classList.remove("hidden");
    btn.onclick = () => {
      document.querySelectorAll("audio").forEach((a) => {
        a.muted = false;
        a.volume = 1;
        a.play().catch(() => { });
      });
      if (mediaEl) {
        mediaEl.muted = false;
        mediaEl.volume = 1;
        mediaEl.play().catch(() => { });
      }
      btn.classList.add("hidden");
    };
  }

  function playTeacherAudio(stream) {
    if (!stream) return;
    let aud = document.getElementById("remote-teacher-audio");
    if (!aud) {
      aud = document.createElement("audio");
      aud.id = "remote-teacher-audio";
      aud.autoplay = true;
      aud.playsInline = true;
      document.body.appendChild(aud);
    }
    aud.srcObject = stream;
    aud.muted = false;
    aud.volume = 1;
    const applyBt = () => {
      if (window.VargDeskAudio && typeof window.VargDeskAudio.routeAudio === "function") {
        try { window.VargDeskAudio.routeAudio(); } catch (e) { }
      }
    };
    setTimeout(applyBt, 600);
    setTimeout(applyBt, 2200);
    aud.play().then(() => {
      document.getElementById("vd-unmute-btn")?.classList.add("hidden");
      applyBt();
    }).catch(() => {
      showUnmuteButton(aud);
    });
  }

  function renderStageCameraOffOverlay() {
    const stage = document.getElementById("stage-canvas");
    if (!stage || state.live.whiteboard) return;
    let ov = document.getElementById("vd-stage-cam-off");
    const isTeacher = state.user?.role === "teacher";
    const pinnedEntry = pinnedPeerId && pinnedPeerId !== "teacher" ? peerVideoStreams.get(pinnedPeerId) : null;
    const presenterEntry = pinnedEntry || (presenterSocketId ? peerVideoStreams.get(presenterSocketId) : null);
    const isSharing = Boolean((state.live.sharing && screenStream) || (presenterEntry && presenterEntry.stream));
    const camOff = !isSharing && (isTeacher ? (state.live.cam === false || !localStream || !localStream.getVideoTracks().length) : (!teacherCamOn || !remoteStream));

    if (!camOff) {
      if (ov) ov.classList.add("hidden");
      return;
    }

    const displayName = isTeacher ? (state.user?.name || "Teacher") : (teacherName || "Teacher");
    const displayPhoto = isTeacher ? getProfilePhoto() : (teacherPhoto || "");
    const ini = getInitials(displayName);

    if (!ov) {
      ov = document.createElement("div");
      ov.id = "vd-stage-cam-off";
      ov.className = "vd-cam-off-overlay";
      stage.appendChild(ov);
    }
    ov.classList.remove("hidden");
    ov.innerHTML = `
      <div class="vd-cam-off-circle">
        ${displayPhoto ? `<img src="${displayPhoto}" alt="${escapeHtml(displayName)}" />` : escapeHtml(ini)}
      </div>
      <div class="vd-cam-off-name">${escapeHtml(displayName)} (Camera Off)</div>
    `;
  }


  function showFloatingReaction(emoji, sender) {
    const layer = document.getElementById("live-reactions-layer");
    if (!layer || !emoji) return;
    const item = document.createElement("div");
    item.className = "live-reaction-float";
    item.style.left = (15 + Math.random() * 70) + "%";
    item.innerHTML = `<span class="live-reaction-emoji">${escapeHtml(emoji)}</span><span class="live-reaction-sender">${escapeHtml(sender || "")}</span>`;
    layer.appendChild(item);
    setTimeout(() => item.remove(), 2700);
  }

  window.toggleReactionPicker = function (ev) {
    if (ev) ev.stopPropagation();
    document.getElementById("dock-react-picker")?.classList.toggle("hidden");
  };

  window.sendLiveReaction = function (emoji) {
    document.getElementById("dock-react-picker")?.classList.add("hidden");
    const sender = state.user?.name || "User";
    showFloatingReaction(emoji, sender);
    if (socket) socket.emit("wb-sync", { type: "reaction", emoji, sender });
  };

  function showCaptionOverlay(sender, text) {
    const bar = document.getElementById("live-captions-bar");
    if (!bar) return;
    if (!text) {
      bar.classList.add("hidden");
      return;
    }
    bar.innerHTML = `<strong>${escapeHtml(sender || "Speaker")}:</strong> ${escapeHtml(text)}`;
    bar.classList.remove("hidden");
    clearTimeout(captionsClearTimer);
    captionsClearTimer = setTimeout(() => {
      bar.classList.add("hidden");
    }, 5000);
  }

  window.toggleLiveCaptions = function () {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      alert("Live captions are supported in Chrome / Edge / Android WebView.");
      return;
    }
    captionsEnabled = !captionsEnabled;
    document.getElementById("dock-cc")?.classList.toggle("is-active", captionsEnabled);
    if (!captionsEnabled) {
      if (captionsRec) {
        try { captionsRec.stop(); } catch (e) {}
        captionsRec = null;
      }
      document.getElementById("live-captions-bar")?.classList.add("hidden");
      return;
    }
    try {
      const rec = new SR();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-IN";
      rec.onresult = (event) => {
        const res = event.results[event.results.length - 1];
        if (!res || !res[0]) return;
        const text = String(res[0].transcript || "").trim();
        if (!text) return;
        const sender = state.user?.name || "Speaker";
        showCaptionOverlay(sender, text);
        if (res.isFinal && socket) {
          socket.emit("wb-sync", { type: "caption", sender, text });
        }
      };
      rec.onend = () => {
        if (captionsEnabled && state.live.open) {
          try { rec.start(); } catch (e) {}
        }
      };
      rec.start();
      captionsRec = rec;
    } catch (e) {
      captionsEnabled = false;
      document.getElementById("dock-cc")?.classList.remove("is-active");
    }
  };

  window.toggleStageLayout = function () {
    stageLayoutMode = stageLayoutMode === "spotlight" ? "grid" : "spotlight";
    const lbl = document.getElementById("dock-layout-text");
    if (lbl) lbl.textContent = stageLayoutMode === "grid" ? "Layout: Tile Grid" : "Layout: Spotlight";
    renderLiveStage();
  };

  window.pinStageParticipant = function (peerId) {
    pinnedPeerId = pinnedPeerId === peerId ? null : peerId;
    stageLayoutMode = "spotlight";
    const lbl = document.getElementById("dock-layout-text");
    if (lbl) lbl.textContent = "Layout: Spotlight";
    renderLiveStage();
  };

  window.toggleSpeakerMute = function () {
    speakerMuted = !speakerMuted;
    document.querySelectorAll("#remote-teacher-audio, audio[id^='remote-audio-']").forEach((a) => {
      a.muted = speakerMuted;
    });
    const lbl = document.getElementById("dock-speaker-text");
    if (lbl) lbl.textContent = speakerMuted ? "Speaker: Off" : "Speaker: On";
  };

  window.copyLiveMeetingLink = function () {
    const activeBatch = state.batches.find((b) => b.id === state.selectedBatchId) || state.batches[0];
    const code = activeBatch ? getBatchCode(activeBatch) : "OPEN";
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
  };

  window.toggleLiveMoreMenu = function (ev) {
    if (ev) ev.stopPropagation();
    const menu = document.getElementById("dock-more-menu");
    if (menu) menu.classList.toggle("hidden");
  };

  window.closeLiveMoreMenu = function () {
    document.getElementById("dock-more-menu")?.classList.add("hidden");
  };


  let selectedMicDeviceId = localStorage.getItem("vd_mic_device_id") || "default";
  let selectedSpeakerDeviceId = localStorage.getItem("vd_speaker_device_id") || "default";

  function setMeetAudioStatus(msg) {
    const el = document.getElementById("meet-audio-status");
    if (el) el.textContent = msg || "";
  }

  window.refreshMeetAudioDevices = async function () {
    const micSel = document.getElementById("meet-mic-select");
    const spkSel = document.getElementById("meet-speaker-select");
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      setMeetAudioStatus("Device switching is not supported in this browser.");
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const mics = devices.filter((d) => d.kind === "audioinput");
      const spks = devices.filter((d) => d.kind === "audiooutput");

      if (micSel) {
        micSel.innerHTML = mics.length
          ? mics.map((d, i) => `<option value="${escapeHtml(d.deviceId)}">${escapeHtml(d.label || ("Microphone " + (i + 1)))}</option>`).join("")
          : `<option value="default">System Default Microphone</option>`;
        if (Array.from(micSel.options).some((o) => o.value === selectedMicDeviceId)) {
          micSel.value = selectedMicDeviceId;
        }
      }

      if (spkSel) {
        const probe = document.createElement("audio");
        const canRoute = typeof probe.setSinkId === "function";
        spkSel.innerHTML = spks.length
          ? spks.map((d, i) => `<option value="${escapeHtml(d.deviceId)}">${escapeHtml(d.label || ("Speaker " + (i + 1)))}</option>`).join("")
          : `<option value="default">System Default Speaker</option>`;
        if (Array.from(spkSel.options).some((o) => o.value === selectedSpeakerDeviceId)) {
          spkSel.value = selectedSpeakerDeviceId;
        }
        spkSel.disabled = !canRoute;
        setMeetAudioStatus(canRoute ? "" : "Speaker selection works on Chrome/Edge desktop; mobile uses Bluetooth/OS audio picker.");
      }
    } catch (e) {
      setMeetAudioStatus("Allow mic permission to view all device names.");
    }
  };

  window.switchAudioInputDevice = async function (deviceId) {
    selectedMicDeviceId = deviceId || "default";
    if (hasFunctionalConsent()) { try { localStorage.setItem("vd_mic_device_id", selectedMicDeviceId); } catch (e) {} }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    try {
      const audioConstraints = selectedMicDeviceId === "default" ? true : { deviceId: { exact: selectedMicDeviceId } };
      const fresh = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      const newTrack = fresh.getAudioTracks()[0];
      if (!newTrack) return;

      if (typeof localStream !== "undefined" && localStream) {
        localStream.getAudioTracks().forEach((t) => {
          try { t.stop(); localStream.removeTrack(t); } catch (e) {}
        });
        localStream.addTrack(newTrack);
        newTrack.enabled = Boolean(state.live && state.live.micOn !== false);
      }

      if (typeof peerConnections !== "undefined" && peerConnections) {
        Object.values(peerConnections).forEach((pc) => {
          if (!pc || typeof pc.getSenders !== "function") return;
          const sender = pc.getSenders().find((s) => s.track && s.track.kind === "audio");
          if (sender && typeof sender.replaceTrack === "function") {
            sender.replaceTrack(newTrack).catch(() => {});
          }
        });
      }

      if (typeof sfuPub !== "undefined" && sfuPub && sfuPub.audio && typeof sfuPub.audio.replaceTrack === "function") {
        sfuPub.audio.replaceTrack(newTrack).catch(() => {});
      }

      showToast("Microphone switched.");
      setMeetAudioStatus("Microphone updated.");
    } catch (err) {
      showToast("Could not switch microphone.");
      setMeetAudioStatus("Could not switch microphone.");
    }
  };

  window.switchAudioOutputDevice = async function (deviceId) {
    selectedSpeakerDeviceId = deviceId || "default";
    if (hasFunctionalConsent()) { try { localStorage.setItem("vd_speaker_device_id", selectedSpeakerDeviceId); } catch (e) {} }
    const targets = document.querySelectorAll("audio, video");
    let switched = 0;
    for (const el of targets) {
      if (typeof el.setSinkId === "function") {
        try {
          await el.setSinkId(selectedSpeakerDeviceId);
          switched += 1;
        } catch (e) {}
      }
    }
    if (switched > 0) {
      showToast("Speaker output switched.");
      setMeetAudioStatus("Speaker output updated.");
    } else {
      setMeetAudioStatus("Browser uses system default output.");
    }
  };

  window.openMeetSettingsModal = function (section) {
    const modal = document.getElementById("meet-settings-modal");
    if (!modal) return;
    modal.classList.remove("hidden");
    window.refreshMeetAudioDevices();
    if (section === "tools") {
      document.getElementById("meet-section-tools")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      document.getElementById("meet-section-audio")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  window.closeMeetSettingsModal = function () {
    document.getElementById("meet-settings-modal")?.classList.add("hidden");
  };

  if (navigator.mediaDevices && typeof navigator.mediaDevices.addEventListener === "function") {
    navigator.mediaDevices.addEventListener("devicechange", () => {
      const modal = document.getElementById("meet-settings-modal");
      if (modal && !modal.classList.contains("hidden")) {
        window.refreshMeetAudioDevices();
      }
    });
  }

  document.addEventListener("click", (e) => {
    const wrap = document.querySelector(".dock-more-wrap");
    if (wrap && !wrap.contains(e.target)) window.closeLiveMoreMenu();
    const rWrap = document.querySelector(".dock-react-wrap");
    if (rWrap && !rWrap.contains(e.target)) document.getElementById("dock-react-picker")?.classList.add("hidden");
  });

  function applyStageTransform() {
    const stage = document.getElementById("stage-canvas");
    const vid = document.getElementById("live-stage-video");
    if (stage) stage.style.transform = state.live.rotated ? "rotate(180deg)" : "none";
    const isTeacher = state.user?.role === "teacher";
    const effectiveScale = isTeacher
      ? ((teacherHardwareZoomed || zoomCropStream) ? 1 : stageZoom)
      : Number(((teacherHardwareZoomed ? 1 : teacherRemoteZoom) * stageZoom).toFixed(2));
    if (vid) {
      vid.style.transformOrigin = "center center";
      vid.style.transform = "scale(" + effectiveScale + ")";
    }
    const lbl = document.getElementById("stage-zoom-label");
    if (lbl) lbl.textContent = stageZoom.toFixed(2).replace(/\.00$/, ".0") + "x";
  }

  async function syncTeacherZoom() {
    if (state.user?.role === "teacher") {
      teacherHardwareZoomed = await applyHardwareCameraZoom(stageZoom);
      let streamAlreadyZoomed = teacherHardwareZoomed;
      if (!teacherHardwareZoomed && !state.live.sharing && localStream) {
        if (stageZoom > 1) {
          streamAlreadyZoomed = startZoomCrop(stageZoom);
        } else {
          stopZoomCrop();
          const rawTrack = localStream.getVideoTracks()[0];
          if (rawTrack) replaceOutgoingVideoTrack(rawTrack);
        }
        attachVideoStream();
      }
      if (socket) {
        socket.emit("wb-sync", {
          type: "teacher-zoom",
          zoom: stageZoom,
          hardwareZoomed: streamAlreadyZoomed
        });
      }
    }
    applyStageTransform();
  }

  window.zoomStage = function (delta) {
    stageZoom = Math.min(3, Math.max(1, Number((stageZoom + delta).toFixed(2))));
    syncTeacherZoom();
  };

  window.resetStageZoom = function () {
    stageZoom = 1;
    teacherRemoteZoom = 1;
    teacherHardwareZoomed = false;
    syncTeacherZoom();
  };

  let fsHideTimer = null;

  function showFsControlsTemporarily() {
    const win = document.getElementById("live-window");
    if (!win || !win.classList.contains("stage-fullscreen")) return;
    win.classList.add("fs-controls-visible");
    if (fsHideTimer) clearTimeout(fsHideTimer);
    fsHideTimer = setTimeout(() => {
      const moreOpen = !document.getElementById("dock-more-menu")?.classList.contains("hidden");
      const modalOpen = !document.getElementById("meet-settings-modal")?.classList.contains("hidden");
      if (!moreOpen && !modalOpen) win.classList.remove("fs-controls-visible");
    }, 4000);
  }

  window.toggleStageFullscreen = function () {
    const win = document.getElementById("live-window");
    const btn = document.getElementById("stage-fs-btn");
    if (!win) return;
    const entering = !win.classList.contains("stage-fullscreen");
    win.classList.toggle("stage-fullscreen", entering);
    win.classList.remove("fs-controls-visible");
    if (fsHideTimer) { clearTimeout(fsHideTimer); fsHideTimer = null; }
    if (btn) btn.textContent = entering ? "Exit Full" : "Full Screen";
    if (entering && win.requestFullscreen) {
      win.requestFullscreen().catch(() => { });
    } else if (!entering && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => { });
    }
  };

  document.addEventListener("click", (e) => {
    const win = document.getElementById("live-window");
    if (!win || !win.classList.contains("stage-fullscreen")) return;
    if (e.target.closest(".live-dock") || e.target.closest("#meet-settings-modal") || e.target.closest("#dock-more-menu")) return;
    if (win.classList.contains("fs-controls-visible")) {
      win.classList.remove("fs-controls-visible");
      if (fsHideTimer) { clearTimeout(fsHideTimer); fsHideTimer = null; }
    } else {
      showFsControlsTemporarily();
    }
  });

  function attachVideoStream() {
    const vid = document.getElementById("live-stage-video");
    if (!vid) return;
    vid.ondblclick = () => {
      stageZoom = stageZoom > 1 ? 1 : 1.5;
      syncTeacherZoom();
    };
    const presenterEntry = presenterSocketId ? peerVideoStreams.get(presenterSocketId) : null;
    const pinnedEntry = pinnedPeerId && pinnedPeerId !== "teacher" ? peerVideoStreams.get(pinnedPeerId) : null;
    if (state.live.sharing && screenStream) {
      vid.srcObject = screenStream;
      vid.muted = true;
      vid.play().catch(() => { });
    } else if (presenterEntry && presenterEntry.stream) {
      vid.srcObject = presenterEntry.stream;
      vid.muted = true;
    } else if (pinnedEntry && pinnedEntry.stream) {
      vid.srcObject = pinnedEntry.stream;
      vid.muted = true;
      vid.play().catch(() => { });
    } else if (state.user?.role === "teacher" && zoomCropStream && stageZoom > 1) {
      vid.srcObject = zoomCropStream;
    } else if (state.user?.role === "teacher" && localStream) {
      vid.srcObject = localStream;
      vid.muted = true;
      vid.play().catch(() => { });
    } else if (remoteStream) {
      vid.srcObject = remoteStream;
      vid.muted = true;
      vid.play().catch(() => { });
    }
    applyStageTransform();
    renderStageCameraOffOverlay();
  }

  function updateShareButtonUI() {
    const btn = document.getElementById("dock-share");
    if (!btn) return;
    btn.classList.toggle("is-active", state.live.sharing);
    const label = btn.querySelector("span");
    if (label) label.textContent = state.live.sharing ? "Stop" : "Share";
  }

  function setRtcStatus(text) {
    const stage = document.getElementById("stage-canvas");
    if (!stage) return;
    stage.style.position = "relative";
    let badge = document.getElementById("vd-rtc-status");
    if (!badge) {
      badge = document.createElement("div");
      badge.id = "vd-rtc-status";
      badge.style.cssText = "position:absolute;bottom:12px;left:12px;z-index:11;background:rgba(15,17,21,0.72);color:#fff;font-size:11px;padding:4px 9px;border-radius:999px;pointer-events:none;";
      stage.appendChild(badge);
    }
    badge.textContent = text;
  }

  let sfuRoom = null;
  let sfuIdentity = null;
  let sfuStarting = null;
  let sfuSyncChain = Promise.resolve();
  let sfuForceRepublish = false;
  let sfuAutoQuality = "high";
  const sfuPub = { audio: null, video: null, videoPub: null };

  function loadLiveKitClient() {
    return new Promise((resolve, reject) => {
      if (window.LivekitClient) return resolve(window.LivekitClient);
      const loadUrl = (url, onFail) => {
        const sc = document.createElement("script");
        sc.src = url;
        sc.onload = () => (window.LivekitClient ? resolve(window.LivekitClient) : onFail());
        sc.onerror = onFail;
        document.head.appendChild(sc);
      };
      loadUrl("https://cdnjs.cloudflare.com/ajax/libs/livekit-client/2.15.5/livekit-client.umd.min.js", () => {
        loadUrl("https://cdn.jsdelivr.net/npm/livekit-client@2.15.5/dist/livekit-client.umd.min.js", () => {
          reject(new Error("Could not load live media library."));
        });
      });
    });
  }

  function sfuParticipantRole(participant) {
    try { return JSON.parse((participant && participant.metadata) || "{}").role || ""; } catch (e) { return ""; }
  }

  function sfuShouldSubscribe(participant, publication) {
    if (state.user?.role === "teacher") return true;
    if (sfuParticipantRole(participant) === "teacher") return true;
    if (publication.kind === "audio") return true;
    return publication.kind === "video" && participant.identity === presenterSocketId;
  }

  function refreshSfuSubscriptions() {
    if (!sfuRoom) return;
    sfuRoom.remoteParticipants.forEach((participant) => {
      participant.trackPublications.forEach((pub) => {
        try { pub.setSubscribed(sfuShouldSubscribe(participant, pub)); } catch (e) { }
      });
    });
    applyStudentViewQuality();
  }

  function applyStudentViewQuality() {
    if (!sfuRoom || state.user?.role === "teacher" || !window.LivekitClient) return;
    const LK = window.LivekitClient;
    const pref = state.live.viewQuality || "auto";
    const level = pref === "auto" ? sfuAutoQuality : pref;
    const q = level === "low" ? LK.VideoQuality.LOW : level === "medium" ? LK.VideoQuality.MEDIUM : LK.VideoQuality.HIGH;
    sfuRoom.remoteParticipants.forEach((participant) => {
      if (sfuParticipantRole(participant) !== "teacher") return;
      participant.trackPublications.forEach((pub) => {
        if (pub.kind === "video" && typeof pub.setVideoQuality === "function") {
          try { pub.setVideoQuality(q); } catch (e) { }
        }
      });
    });
  }

  function pickSfuVideoTrack() {
    const isTeacher = state.user?.role === "teacher";
    const src = state.live.sharing && screenStream
      ? screenStream
      : (isTeacher && zoomCropStream && stageZoom > 1 ? zoomCropStream : localStream);
    return src ? (src.getVideoTracks()[0] || null) : null;
  }

  function sfuVideoPublishOptions() {
    const LK = window.LivekitClient;
    if (state.user?.role === "teacher") {
      const key = getLiveQualityKey();
      const q = LIVE_QUALITY_LEVELS[key];
      const layers = key === "1080" ? [LK.VideoPresets.h540, LK.VideoPresets.h216]
        : key === "1440" ? [LK.VideoPresets.h720, LK.VideoPresets.h360]
          : [LK.VideoPresets.h1080, LK.VideoPresets.h360];
      return {
        name: "teacher-video",
        source: LK.Track.Source.Camera,
        simulcast: true,
        videoEncoding: { maxBitrate: q.max, maxFramerate: 30 },
        videoSimulcastLayers: layers,
        degradationPreference: "maintain-resolution"
      };
    }
    return {
      name: "student-video",
      source: LK.Track.Source.Camera,
      simulcast: false,
      videoEncoding: { maxBitrate: 150000, maxFramerate: 15 }
    };
  }

  async function doSyncSfuPublishing(overrideVideo) {
    if (!sfuRoom || !window.LivekitClient) return;
    const LK = window.LivekitClient;
    const lp = sfuRoom.localParticipant;

    let wantA = localStream ? (localStream.getAudioTracks()[0] || null) : null;
    if (wantA && wantA.readyState === "ended") wantA = null;
    if (sfuPub.audio !== wantA) {
      if (sfuPub.audio) { try { await lp.unpublishTrack(sfuPub.audio, false); } catch (e) { } }
      sfuPub.audio = null;
      if (wantA) {
        try {
          await lp.publishTrack(wantA, { name: "mic", source: LK.Track.Source.Microphone, dtx: true, audioPreset: LK.AudioPresets.speech });
          sfuPub.audio = wantA;
        } catch (e) { }
      }
    }

    let wantV = overrideVideo || pickSfuVideoTrack();
    if (wantV && wantV.readyState === "ended") wantV = null;
    if (sfuPub.video !== wantV || sfuForceRepublish) {
      let replaced = false;
      const pub = sfuPub.videoPub;
      if (pub && pub.track && wantV && !sfuForceRepublish && typeof pub.track.replaceTrack === "function") {
        try { await pub.track.replaceTrack(wantV); sfuPub.video = wantV; replaced = true; } catch (e) { replaced = false; }
      }
      if (!replaced) {
        if (sfuPub.video) { try { await lp.unpublishTrack(sfuPub.video, false); } catch (e) { } }
        sfuPub.video = null;
        sfuPub.videoPub = null;
        if (wantV) {
          try {
            sfuPub.videoPub = await lp.publishTrack(wantV, sfuVideoPublishOptions());
            sfuPub.video = wantV;
          } catch (e) { }
        }
      }
      sfuForceRepublish = false;
    }
  }

  function syncSfuPublishing(overrideVideo) {
    if (!sfuRoom) return Promise.resolve();
    sfuSyncChain = sfuSyncChain.then(() => doSyncSfuPublishing(overrideVideo)).catch(() => { });
    return sfuSyncChain;
  }

  async function stopSfu() {
    const room = sfuRoom;
    sfuRoom = null;
    sfuIdentity = null;
    sfuPub.audio = null;
    sfuPub.video = null;
    sfuPub.videoPub = null;
    sfuForceRepublish = false;
    if (room) { try { await room.disconnect(false); } catch (e) { } }
  }

  function startSfu() {
    if (!socket) return Promise.resolve(false);
    if (sfuRoom && sfuIdentity === socket.id) return Promise.resolve(true);
    if (sfuStarting) return sfuStarting;
    sfuStarting = (async () => {
      let room = null;
      try {
        if (sfuRoom) await stopSfu();
        const tokRes = await new Promise((resolve) => {
          let done = false;
          const timer = setTimeout(() => { if (!done) { done = true; resolve(null); } }, 6000);
          socket.emit("live-token", {}, (r) => { if (!done) { done = true; clearTimeout(timer); resolve(r); } });
        });
        if (!tokRes || !tokRes.ok || !tokRes.token || !tokRes.url) return false;
        const LK = await loadLiveKitClient();
        room = new LK.Room({ adaptiveStream: false, dynacast: true, stopLocalTrackOnUnpublish: false });

        room.on(LK.RoomEvent.TrackPublished, (publication, participant) => {
          try { publication.setSubscribed(sfuShouldSubscribe(participant, publication)); } catch (e) { }
          applyStudentViewQuality();
        });
        room.on(LK.RoomEvent.TrackSubscribed, (track, publication, participant) => {
          const id = participant.identity;
          const isTeacherPeer = sfuParticipantRole(participant) === "teacher";
          if (isTeacherPeer && state.user?.role !== "teacher" && !teacherSocketId) teacherSocketId = id;
          handleRemoteTrack(id, track.mediaStreamTrack, isTeacherPeer);
          if (track.kind === "video") applyStudentViewQuality();
        });
        room.on(LK.RoomEvent.TrackUnsubscribed, (track, publication, participant) => {
          const id = participant.identity;
          if (track.kind === "audio") {
            document.getElementById("remote-audio-" + id)?.remove();
          } else if (track.kind === "video") {
            const entry = peerVideoStreams.get(id);
            if (entry) { entry.stream = null; renderLiveRoster(); }
            if (presenterSocketId === id) attachVideoStream();
          }
        });
        room.on(LK.RoomEvent.ConnectionQualityChanged, (quality, participant) => {
          if (!participant || !participant.isLocal) return;
          const qn = String(quality);
          sfuAutoQuality = qn === "lost" ? "low" : qn === "poor" ? "medium" : "high";
          if ((state.live.viewQuality || "auto") === "auto") applyStudentViewQuality();
        });
        room.on(LK.RoomEvent.Reconnecting, () => setRtcStatus("Reconnecting media..."));
        room.on(LK.RoomEvent.Reconnected, () => { setRtcStatus("Live Connected"); refreshSfuSubscriptions(); syncSfuPublishing(); });
        room.on(LK.RoomEvent.Disconnected, () => {
          if (room !== sfuRoom) return;
          sfuRoom = null;
          sfuIdentity = null;
          sfuPub.audio = null; sfuPub.video = null; sfuPub.videoPub = null;
          setRtcStatus("Media disconnected. Retrying...");
          setTimeout(() => {
            if (state.live.open && socket && socket.connected && !sfuRoom) {
              startSfu().then((ok) => { if (!ok) setRtcStatus("Media disconnected"); });
            }
          }, 3000);
        });

        await room.connect(tokRes.url, tokRes.token, { autoSubscribe: false });
        sfuRoom = room;
        sfuIdentity = socket.id;
        setRtcStatus("Live Connected");
        refreshSfuSubscriptions();
        await syncSfuPublishing();
        return true;
      } catch (e) {
        if (room) { try { await room.disconnect(false); } catch (e2) { } }
        if (sfuRoom === room) { sfuRoom = null; sfuIdentity = null; }
        return false;
      } finally {
        sfuStarting = null;
      }
    })();
    return sfuStarting;
  }

  window.updateViewQuality = function (v) {
    state.live.viewQuality = ["auto", "high", "medium", "low"].includes(v) ? v : "auto";
    saveState();
    applyStudentViewQuality();
    const names = { auto: "Auto", high: "HD", medium: "SD (saves data)", low: "Low (smoothest)" };
    showToast("Video quality: " + names[state.live.viewQuality] + (sfuRoom ? "" : ". Applies when connected through the media server."));
  };

  async function connectLiveSocket() {
    try {
      setRtcStatus("Connecting server...");
      try {
        const iceRes = await apiFetch("/api/ice-servers");
        if (iceRes && Array.isArray(iceRes.iceServers) && iceRes.iceServers.length) {
          activeIceServers = iceRes.iceServers;
        }
      } catch (e) { }
      const ioClient = await loadSocketIoScript();
      if (socket) socket.disconnect();
      socket = ioClient(API_BASE_URL, { transports: ["polling", "websocket"], reconnectionAttempts: 8, reconnectionDelay: 2000 });
      socket.on("connect_error", (err) => {
        setRtcStatus("Server waking... (" + (err && err.message ? err.message : "retrying") + ")");
      });

      socket.on("connect", () => {
        socket.emit(
          "join-live",
          {
            batchId: state.selectedBatchId,
            userName: state.user.name,
            role: state.user.role,
            userId: state.user.id || state.user.email || state.user.phone
          },
          async (res) => {
            if (res && res.error) {
              showToast(res.error);
              window.closeLiveWindow();
              return;
            }
            const myPhoto = getProfilePhoto();
            if (myPhoto) {
              socket.emit("wb-sync", { type: "profile-photo", socketId: socket.id, role: state.user?.role, userName: state.user?.name, photo: myPhoto });
            }
            socket.emit("wb-sync", { type: "cam-toggle", socketId: socket.id, role: state.user?.role, enabled: state.live.cam !== false });

            if (state.user?.role !== "teacher") {
              const todayKey = new Date().toISOString().slice(0, 10);
              const uid = state.user.id || state.user.email || state.user.phone;
              const activeBatch = state.batches.find((b) => b.id === state.selectedBatchId);
              const bLabel = activeBatch ? activeBatch.name : (state.selectedBatchId || "Live Class");
              const joinTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
              const attPayload = {
                id: "att_" + uid + "_" + (state.selectedBatchId || "gen") + "_" + todayKey,
                student_name: state.user.name,
                batch_name: bLabel,
                status: "present",
                note: "Attended live class (joined at " + joinTime + ")"
              };
              apiFetch("/api/attendance", { method: "POST", body: JSON.stringify(attPayload) })
                .then((r) => {
                  if (r && r.log) {
                    state.attendanceLogs = [r.log].concat((state.attendanceLogs || []).filter((x) => x.id !== r.log.id));
                    saveState();
                  }
                })
                .catch(() => { });
            }
            if (res && res.peers) {
              setRtcStatus("Room: " + (state.selectedBatchId || "open") + " (" + res.peers.length + " in room)");
              const tPeer = res.peers.find((p) => p.role === "teacher");
              if (tPeer) {
                teacherSocketId = tPeer.socketId;
                teacherName = tPeer.userName || "Teacher";
                const nameChip = document.querySelector(".stage-overlay-top-left .stage-chip");
                if (nameChip) nameChip.textContent = teacherName;
                renderStageCameraOffOverlay();
              }
              state.live.students = res.peers.filter((p) => p.role !== "teacher").map((p) => ({ id: p.socketId, name: p.userName, raised: false }));
              renderLiveRoster();
              const sfuOk = await startSfu();
              if (sfuOk) {
                applyStudentViewQuality();
              } else {
                if (state.user?.role !== "teacher" && socket) {

                  socket.emit("wb-sync", { type: "sfu-fallback", socketId: socket.id });
                }
                for (const p of res.peers) {
                  if (p.socketId !== socket.id && p.role !== "teacher") {
                    await sendOfferToPeer(p.socketId);
                  }
                }
              }
            }
          }
        );
      });

      socket.on("peer-joined", async ({ socketId, userName, role }) => {
        if (role === "teacher") {
          teacherSocketId = socketId;
          teacherName = userName || "Teacher";
          const nameChip = document.querySelector(".stage-overlay-top-left .stage-chip");
          if (nameChip) nameChip.textContent = teacherName;
          renderStageCameraOffOverlay();
        }
        const myPhoto = getProfilePhoto();
        if (myPhoto) {
          socket.emit("wb-sync", { type: "profile-photo", socketId: socket.id, role: state.user?.role, userName: state.user?.name, photo: myPhoto });
        }
        socket.emit("wb-sync", { type: "cam-toggle", socketId: socket.id, role: state.user?.role, enabled: state.live.cam !== false });
        if (role !== "teacher" && !state.live.students.some((s) => s.id === socketId)) {
          state.live.students.push({ id: socketId, name: userName, raised: false });
          renderLiveRoster();
        }
        if (state.user?.role === "teacher") {
          if (!sfuRoom) await sendOfferToPeer(socketId);
          if (stageZoom > 1) {
            socket.emit("wb-sync", { type: "teacher-zoom", zoom: stageZoom, hardwareZoomed: teacherHardwareZoomed });
          }
        }
      });

      socket.on("webrtc-signal", async ({ from, signal }) => {
        let pc = peerConnections.get(from) || createPeerConnection(from);
        if (signal.type === "offer") {
          if (state.user?.role !== "teacher" && !teacherSocketId && !state.live.students.some((st) => st.id === from)) {
            teacherSocketId = from;
          }
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          if (localStream) {
            const transceivers = pc.getTransceivers ? pc.getTransceivers() : [];
            localStream.getTracks().forEach((t) => {
              const tr = transceivers.find((x) => {
                const rk = x.receiver && x.receiver.track && x.receiver.track.kind;
                const sk = x.sender && x.sender.track && x.sender.track.kind;
                return (rk === t.kind || sk === t.kind);
              });
              if (tr) {
                try { tr.direction = "sendrecv"; } catch (e) { }
                tr.sender.replaceTrack(t).catch(() => { });
              } else if (!pc.getSenders().some((sd) => sd.track === t)) {
                pc.addTrack(t, localStream);
              }
            });
          }
          if (pc._iceQueue && pc._iceQueue.length) {
            for (const c of pc._iceQueue) { try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (e) { } }
            pc._iceQueue = [];
          }
          capStudentSenders(pc);
          const ans = await pc.createAnswer();
          await pc.setLocalDescription(ans);
          socket.emit("webrtc-signal", { to: from, signal: { type: "answer", sdp: ans } });
        } else if (signal.type === "answer") {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          if (pc._iceQueue && pc._iceQueue.length) {
            for (const c of pc._iceQueue) { try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (e) { } }
            pc._iceQueue = [];
          }
        } else if (signal.candidate) {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            try { await pc.addIceCandidate(new RTCIceCandidate(signal.candidate)); } catch (e) { }
          } else {
            pc._iceQueue = pc._iceQueue || [];
            pc._iceQueue.push(signal.candidate);
          }
        }
      });

      socket.on("wb-sync", (payload) => {
        if (!payload) return;
        if (payload.type === "chat") {
          appendLiveChatMessage(payload);
          return;
        }
        if (payload.type === "reaction") {
          showFloatingReaction(payload.emoji, payload.sender);
          return;
        }
        if (payload.type === "caption") {
          showCaptionOverlay(payload.sender, payload.text);
          return;
        }
        if (payload.type === "screen-share-perm") {
          state.live.allowStudentScreenShare = Boolean(payload.allowed);
          updateScreenSharePermUI();
          showToast(state.live.allowStudentScreenShare ? "Screen sharing enabled for everyone." : "Screen sharing restricted to teacher.");
          return;
        }
        if (payload.type === "chat-toggle") {
          state.live.chatEnabled = Boolean(payload.enabled);
          renderLiveChat();
          showToast(state.live.chatEnabled ? "Chat enabled by teacher." : "Chat disabled by teacher.");
          return;
        }
        if (payload.type === "profile-photo" && payload.socketId) {
          peerAvatars.set(payload.socketId, payload.photo || "");
          if (payload.role === "teacher" || payload.socketId === teacherSocketId) {
            teacherPhoto = payload.photo || "";
            renderStageCameraOffOverlay();
          }
          renderLiveRoster();
          return;
        }
        if (payload.type === "teacher-zoom") {
          if (state.user?.role !== "teacher") {
            teacherRemoteZoom = Math.min(3, Math.max(1, Number(payload.zoom) || 1));
            teacherHardwareZoomed = Boolean(payload.hardwareZoomed);
            applyStageTransform();
          }
          return;
        }
        if (payload.type === "cam-toggle" && payload.socketId) {
          if (payload.role === "teacher" || payload.socketId === teacherSocketId) {
            teacherCamOn = Boolean(payload.enabled);
            renderStageCameraOffOverlay();
          } else {
            const entry = peerVideoStreams.get(payload.socketId);
            if (entry) entry.enabled = Boolean(payload.enabled);
            else peerVideoStreams.set(payload.socketId, { name: "Student", stream: null, enabled: Boolean(payload.enabled) });
            renderLiveRoster();
          }
          return;
        }
        if (payload.type === "sfu-fallback") {
          if (state.user?.role === "teacher" && sfuRoom && payload.socketId) sendOfferToPeer(payload.socketId);
          return;
        }
        if (payload.type === "presenter") {
          presenterSocketId = payload.active ? payload.socketId : null;
          if (sfuRoom) refreshSfuSubscriptions();
          attachVideoStream();
          if (payload.active && payload.userName) showToast(payload.userName + " is sharing screen.");
          return;
        }
        if (payload.type === "raise-hand" && payload.socketId) {
          const st = state.live.students.find((x) => x.id === payload.socketId);
          if (st) {
            st.raised = Boolean(payload.raised);
            renderLiveRoster();
            if (st.raised) showToast((st.name || "Student") + " raised hand.");
          }
          return;
        }
        if (remoteWbHandler) remoteWbHandler(payload);
      });

      socket.on("force-mute", () => {
        if (localStream) localStream.getAudioTracks().forEach((t) => (t.enabled = false));
        state.live.mic = false;
        document.getElementById("dock-mic")?.classList.add("is-off");
        showToast("Muted by teacher.");
      });

      socket.on("force-leave", ({ targetUserId }) => {
        const myId = state.user.id || state.user.email || state.user.phone;
        if (targetUserId === myId) {
          showToast("You have been removed from this class.");
          window.closeLiveWindow();
        }
      });

      socket.on("peer-left", ({ socketId }) => {
        const pc = peerConnections.get(socketId);
        if (pc) pc.close();
        peerConnections.delete(socketId);
        document.getElementById("remote-audio-" + socketId)?.remove();
        peerVideoStreams.delete(socketId);
        retuneTeacherSenders();
        peerAvatars.delete(socketId);
        state.live.students = state.live.students.filter((s) => s.id !== socketId);
        renderLiveRoster();
        renderStudentCamStrip();
      });
    } catch (err) {
      showToast(err.message);
    }
  }

  async function sendOfferToPeer(socketId) {
    if (!socket) return;
    const videoSourceStream = state.live.sharing && screenStream
      ? screenStream
      : (state.user?.role === "teacher" && zoomCropStream && stageZoom > 1 ? zoomCropStream : localStream);
    const oldPc = peerConnections.get(socketId);
    if (oldPc) { oldPc.close(); peerConnections.delete(socketId); }
    const pc = createPeerConnection(socketId);
    if (videoSourceStream || localStream) {
      const vTrack = videoSourceStream && videoSourceStream.getVideoTracks()[0];
      if (vTrack) pc.addTrack(vTrack, videoSourceStream);
      const aTrack = localStream && localStream.getAudioTracks()[0];
      if (aTrack) pc.addTrack(aTrack, localStream);
    } else {
      pc.addTransceiver("video", { direction: "recvonly" });
      pc.addTransceiver("audio", { direction: "recvonly" });
    }
    if (state.user?.role === "teacher") {
      preferHighQualityCodecs(pc);
      pc.getSenders().forEach((sd) => {
        if (sd.track && sd.track.kind === "video") boostVideoSenderQuality(sd);
      });
    }
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit("webrtc-signal", { to: socketId, signal: { type: "offer", sdp: offer } });
    if (state.user?.role === "teacher") { retuneTeacherSenders(); ensureLiveGovernor(); }
  }

  function handleRemoteTrack(targetSocketId, track, forceTeacher) {
    if (!track) return;
    const isFromTeacher = state.user?.role !== "teacher" && (Boolean(forceTeacher) || Boolean(teacherSocketId && targetSocketId === teacherSocketId));
    if (isFromTeacher) {
      if (track && track.kind === "audio") {
        playTeacherAudio(new MediaStream([track]));
      }
      if (track && track.kind === "video") {
        remoteStream = new MediaStream([track]);
        attachVideoStream();
      }
      return;
    }
    if (track && track.kind === "audio") {
      let aud = document.getElementById("remote-audio-" + targetSocketId);
      if (!aud) {
        aud = document.createElement("audio");
        aud.id = "remote-audio-" + targetSocketId;
        aud.autoplay = true;
        aud.playsInline = true;
        document.body.appendChild(aud);
      }
      aud.srcObject = new MediaStream([track]);
      aud.muted = false;
      aud.volume = 1;
      aud.play().catch(() => { showUnmuteButton(aud); });
    }
    if (track && track.kind === "video") {
      const stInfo = state.live.students.find((st) => st.id === targetSocketId);
      const existing = peerVideoStreams.get(targetSocketId);
      peerVideoStreams.set(targetSocketId, {
        name: stInfo ? stInfo.name : "Student",
        stream: new MediaStream([track]),
        enabled: existing ? existing.enabled !== false : true
      });
      renderLiveRoster();
      if (presenterSocketId === targetSocketId) attachVideoStream();
    }

  }

  function createPeerConnection(targetSocketId) {
    const pc = new RTCPeerConnection({ iceServers: activeIceServers });
    pc._iceQueue = [];
    peerConnections.set(targetSocketId, pc);

    pc.onicecandidate = (e) => {
      if (e.candidate && socket) {
        socket.emit("webrtc-signal", { to: targetSocketId, signal: { candidate: e.candidate } });
      }
    };

    pc.oniceconnectionstatechange = () => {
      const st = pc.iceConnectionState;
      if (st === "connected" || st === "completed") {
        setRtcStatus("Live Connected");
        if (state.user?.role === "teacher") {
          pc.getSenders().forEach((sd) => {
            if (sd.track && sd.track.kind === "video") boostVideoSenderQuality(sd);
          });
        }
      } else if (st === "checking") {
        setRtcStatus("Connecting media...");
      } else if (st === "failed" || st === "disconnected") {
        setRtcStatus("Media blocked (TURN needed)");
        if (st === "failed" && typeof pc.restartIce === "function") pc.restartIce();
      }
    };

    pc.ontrack = (e) => handleRemoteTrack(targetSocketId, e.track);
    return pc;
  }

  function bindSilentFocusObserver() {
    if (focusBound) return;
    focusBound = true;
    const logDistraction = async () => {
      if (!state.user || state.user.role !== "student" || !state.live.open) return;
      const t = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      distractionEvents.push(t);
      const note = "Distracted";
      try {
        const todayKey = new Date().toISOString().slice(0, 10);
        const uid = state.user.id || state.user.email || state.user.phone;
        const activeBatch = state.batches.find((b) => b.id === state.selectedBatchId);
        const bLabel = activeBatch ? activeBatch.name : (state.selectedBatchId || "Live Class");
        const r = await apiFetch("/api/attendance", {
          method: "POST",
          body: JSON.stringify({
            id: "att_" + uid + "_" + (state.selectedBatchId || "gen") + "_" + todayKey,
            student_name: state.user.name,
            batch_name: bLabel,
            status: "distracted",
            note
          })
        });
        if (r && r.log) {
          state.attendanceLogs = [r.log].concat((state.attendanceLogs || []).filter((x) => x.id !== r.log.id));
          saveState();
        }
      } catch (e) { }
    };
    document.addEventListener("visibilitychange", () => { if (document.hidden) logDistraction(); });
    window.addEventListener("blur", logDistraction);
    window.addEventListener("resize", () => {
      if (window.innerWidth < window.screen.width * 0.65 && window.innerHeight < window.screen.height * 0.65) logDistraction();
    });
  }

  window.openLiveWindow = async function (batchId, ev) {
    if (!checkRateLimit("opening live classroom")) return;
    const targetBatchId = String(batchId || state.selectedBatchId || (state.batches && state.batches[0] && state.batches[0].id) || "b1");
    if (state.user?.role !== "teacher") {
      if (!isBatchLive(targetBatchId)) await refreshLiveStatus();
      const liveId = isBatchLive(targetBatchId) ? targetBatchId : (isBatchLive(getHomeLiveBatchId()) ? getHomeLiveBatchId() : "");
      if (!liveId) return;
      state.selectedBatchId = liveId;
    } else {
      state.selectedBatchId = targetBatchId;
    }
    state.live.open = true;
    state.live.students = [];
    state.live.chatMessages = [];
    state.live.unreadChat = 0;
    state.live.chatEnabled = true;
    state.live.sidebarTab = "students";
    teacherCamOn = true;
    const activeBatch = state.batches.find((b) => b.id === state.selectedBatchId) || state.batches[0];
    const code = activeBatch ? getBatchCode(activeBatch) : "OPEN";

    runTransition(async () => {
      document.getElementById("live-window")?.classList.remove("hidden");
      window.closeLiveMoreMenu();
      const urlEl = document.getElementById("live-url");
      const dockCodeEl = document.getElementById("dock-batch-code");
      if (urlEl) urlEl.textContent = `vargdesk.co.in/live/${code}`;
      if (dockCodeEl) dockCodeEl.textContent = code;

      const isTeacher = state.user?.role === "teacher";
      if (isTeacher) {
        teacherName = state.user?.name || "Teacher";
        teacherPhoto = getProfilePhoto();
      } else {
        teacherName = "Teacher";
        teacherPhoto = "";
      }
      const nameChip = document.querySelector(".stage-overlay-top-left .stage-chip");
      if (nameChip) nameChip.textContent = teacherName;

      document.getElementById("teacher-stage-actions")?.classList.toggle("hidden", !isTeacher);
      document.getElementById("teacher-dock-group")?.classList.toggle("hidden", !isTeacher);
      document.getElementById("dock-end")?.classList.toggle("hidden", !isTeacher);
      document.getElementById("dock-leave")?.classList.toggle("hidden", isTeacher);
      document.getElementById("dock-raise")?.classList.toggle("hidden", isTeacher);
      document.getElementById("student-dock-group")?.classList.toggle("hidden", isTeacher);
      const vqSel = document.getElementById("view-quality-select");
      if (vqSel) vqSel.value = state.live.viewQuality || "auto";
      updateShareButtonUI();
      window.switchLiveSidebar("students");
      renderLiveChat();
      state.live.mic = true;
      state.live.cam = true;
      document.getElementById("dock-mic")?.classList.remove("is-off");
      document.getElementById("dock-cam")?.classList.remove("is-off");
      renderLiveStage();
      renderLiveRoster();
      if (isTeacher) await startLocalMedia();
      else await startStudentAudio();
      if (window.VargDeskAudio && typeof window.VargDeskAudio.routeAudio === "function") {
        try { window.VargDeskAudio.routeAudio(); } catch (e) { }
        setTimeout(() => { try { window.VargDeskAudio.routeAudio(); } catch (e) { } }, 1500);
      }
      await connectLiveSocket();
    }, ev, true, false);
  };

  window.closeLiveWindow = function (ev) {
    window.closeLiveMoreMenu();
    const wasRecording = Boolean(state.live.recording);
    if (wasRecording) {
      state.live.recording = false;
      document.getElementById("live-rec-badge")?.classList.add("hidden");
      document.getElementById("dock-rec")?.classList.remove("is-active");
      if (mediaRecorder && mediaRecorder.state !== "inactive") {
        try {
          if (mediaRecorder.state === "recording") mediaRecorder.requestData();
          mediaRecorder.stop();
        } catch (e) { }
      }
    }
    state.live.open = false;
    state.live.whiteboard = false;
    state.live.sharing = false;
    state.live.students = [];
    updateShareButtonUI();
    setTimeout(() => {
      stopZoomCrop();
      if (screenStream) { screenStream.getTracks().forEach((t) => t.stop()); screenStream = null; }
      if (localStream) { localStream.getTracks().forEach((t) => t.stop()); localStream = null; }
      if (window._vdFallbackStream) {
        window._vdFallbackStream.getTracks().forEach((t) => t.stop());
        window._vdFallbackStream = null;
      }
      if (window._vdFallbackTimer) {
        clearInterval(window._vdFallbackTimer);
        window._vdFallbackTimer = null;
      }
    }, wasRecording ? 450 : 100);
    peerConnections.forEach((pc, sid) => {
      pc.close();
      document.getElementById("remote-audio-" + sid)?.remove();
    });
    peerConnections.clear();
    stopLiveGovernor();
    stopSfu();
    remoteStream = null;
    teacherSocketId = null;
    teacherPhoto = "";
    teacherCamOn = true;
    presenterSocketId = null;
    stageZoom = 1;
    document.getElementById("live-window")?.classList.remove("stage-fullscreen", "fs-sidebar-open");
    if (captionsRec) { try { captionsRec.stop(); } catch (e) {} captionsRec = null; }
    captionsEnabled = false;
    document.getElementById("dock-cc")?.classList.remove("is-active");
    document.getElementById("live-captions-bar")?.classList.add("hidden");
    stageLayoutMode = "spotlight";
    pinnedPeerId = null;
    peerVideoStreams.clear();
    peerAvatars.clear();
    document.getElementById("vd-student-cams-strip")?.remove();
    document.getElementById("vd-stage-cam-off")?.remove();
    document.getElementById("remote-teacher-audio")?.remove();
    if (window.VargDeskAudio && typeof window.VargDeskAudio.resetAudio === "function") { try { window.VargDeskAudio.resetAudio(); } catch (e) { } }
    if (socket) { socket.disconnect(); socket = null; }
    runTransition(() => { document.getElementById("live-window")?.classList.add("hidden"); }, ev, true, true);
  };

  window.endLiveClass = function (ev) { showToast("Live class ended."); window.closeLiveWindow(ev); };

  function renderLiveStage() {
    const stage = document.getElementById("stage-canvas");
    if (!stage) return;
    stage.style.transform = state.live.rotated ? "rotate(180deg)" : "none";

    if (state.live.whiteboard) {
      stage.innerHTML = `
        <div class="wb-wrap">
          <div class="wb-canvas-area">
            <canvas id="vargdesk-wb-canvas" class="wb-canvas" width="960" height="520"></canvas>
          </div>
          <div class="wb-toolbar">
            <div class="wb-tools-group">
              <button type="button" id="wb-pen-btn" class="wb-tool-btn active">Pen</button>
              <span class="wb-label">Size</span>
              <input id="wb-size-range" type="range" class="wb-range" min="1" max="24" value="4" />
              <span class="wb-sep"></span>
              <span class="wb-label">Ink</span>
              <input id="wb-pen-picker" type="color" class="wb-color-picker" value="#1F2421" />
              <span class="wb-label">Board</span>
              <input id="wb-bg-picker" type="color" class="wb-color-picker" value="#FFFFFF" />
              <span class="wb-sep"></span>
              <div class="wb-eraser-wrap">
                <button type="button" id="wb-eraser-btn" class="wb-tool-btn wb-icon-btn" title="Eraser" aria-label="Eraser">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/></svg>
                </button>
                <div id="wb-eraser-menu" class="wb-eraser-menu hidden">
                  <button type="button" class="wb-eraser-opt" data-em="pixel">Pixel</button>
                  <button type="button" class="wb-eraser-opt" data-em="lasso">Lasso</button>
                  <button type="button" class="wb-eraser-opt" data-em="touch">Touch</button>
                </div>
              </div>
            </div>
            <div class="wb-tools-group">
              <button type="button" id="wb-undo-btn" class="wb-tool-btn">Undo</button>
              <button type="button" id="wb-clear-btn" class="wb-tool-btn">Clear</button>
            </div>
          </div>
        </div>
      `;
      setupWhiteboardCanvas();
      return;
    }

    if (stageLayoutMode === "grid") {
      stage.innerHTML = `<div id="stage-tile-grid" class="stage-tile-grid"></div>`;
      const grid = document.getElementById("stage-tile-grid");
      if (grid) {
        const isTeacher = state.user?.role === "teacher";
        const tTile = document.createElement("div");
        tTile.className = "stage-tile" + (pinnedPeerId === "teacher" ? " pinned" : "");
        const tPinBtn = document.createElement("button");
        tPinBtn.type = "button";
        tPinBtn.className = "stage-pin-btn";
        tPinBtn.textContent = pinnedPeerId === "teacher" ? "Unpin" : "Pin";
        tPinBtn.onclick = (ev) => { ev.stopPropagation(); window.togglePinPeer("teacher"); };
        tTile.appendChild(tPinBtn);
        tTile.onclick = () => window.pinStageParticipant("teacher");
        const tStream = isTeacher ? (state.live.sharing && screenStream ? screenStream : localStream) : remoteStream;
        if (tStream && (isTeacher ? state.live.cam !== false : teacherCamOn)) {
          const tv = document.createElement("video");
          tv.autoplay = true;
          tv.playsInline = true;
          tv.muted = true;
          tv.srcObject = tStream;
          tv.play().catch(() => {});
          tTile.appendChild(tv);
        } else {
          const av = document.createElement("div");
          av.className = "vd-roster-cam-circle";
          av.textContent = getInitials(teacherName);
          tTile.appendChild(av);
        }
        const tn = document.createElement("span");
        tn.className = "stage-tile-name";
        tn.textContent = teacherName || "Teacher";
        tTile.appendChild(tn);
        grid.appendChild(tTile);

        state.live.students.forEach((st) => {
          const tile = document.createElement("div");
          tile.className = "stage-tile" + (pinnedPeerId === st.id ? " pinned" : "");
          const pinBtn = document.createElement("button");
          pinBtn.type = "button";
          pinBtn.className = "stage-pin-btn";
          pinBtn.textContent = pinnedPeerId === st.id ? "Unpin" : "Pin";
          pinBtn.onclick = (ev) => { ev.stopPropagation(); window.togglePinPeer(st.id); };
          tile.appendChild(pinBtn);
          tile.onclick = () => window.pinStageParticipant(st.id);
          const isSelf = socket && st.id === socket.id;
          const entry = peerVideoStreams.get(st.id);
          const sStream = isSelf ? (state.live.cam !== false ? localStream : null) : (entry && entry.enabled !== false ? entry.stream : null);
          if (sStream && sStream.getVideoTracks().length) {
            const sv = document.createElement("video");
            sv.autoplay = true;
            sv.playsInline = true;
            sv.muted = true;
            sv.srcObject = sStream;
            sv.play().catch(() => {});
            tile.appendChild(sv);
          } else {
            const av = document.createElement("div");
            av.className = "vd-roster-cam-circle";
            av.textContent = getInitials(st.name);
            tile.appendChild(av);
          }
          const sn = document.createElement("span");
          sn.className = "stage-tile-name";
          sn.textContent = st.name;
          tile.appendChild(sn);
          grid.appendChild(tile);
        });
      }
      return;
    }

    stage.innerHTML = `
      <video id="live-stage-video" autoplay playsinline style="width:100%;height:100%;max-height:100%;object-fit:contain;border-radius:10px;background:#0F1115;"></video>
    `;
    attachVideoStream();
    renderStudentCamStrip();
    renderStageCameraOffOverlay();
  }

  function setupWhiteboardCanvas() {
    const canvas = document.getElementById("vargdesk-wb-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let penColor = "#1F2421";
    let boardBg = "#FFFFFF";
    let brushSize = 4;
    let mode = "pen";
    let strokes = [];
    let current = null;
    let lasso = [];
    let drawing = false;

    const redraw = () => {
      ctx.fillStyle = boardBg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (const s of strokes) {
        if (s.lasso) {
          ctx.save();
          ctx.beginPath();
          s.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.closePath();
          ctx.fillStyle = boardBg;
          ctx.fill();
          ctx.restore();
          continue;
        }
        ctx.save();
        ctx.strokeStyle = s.pixelEraser ? boardBg : s.color;
        ctx.lineWidth = s.size;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        s.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
        ctx.restore();
      }
    };

    remoteWbHandler = (payload) => {
      if (payload.type === "strokes") { strokes = payload.strokes || []; boardBg = payload.boardBg || boardBg; redraw(); }
    };

    const emitWb = () => {
      if (socket) socket.emit("wb-sync", { type: "strokes", strokes, boardBg });
    };

    const getPt = (e) => {
      const r = canvas.getBoundingClientRect();
      const cx = e.touches ? e.touches[0].clientX : e.clientX;
      const cy = e.touches ? e.touches[0].clientY : e.clientY;
      return { x: ((cx - r.left) / r.width) * canvas.width, y: ((cy - r.top) / r.height) * canvas.height };
    };

    const distSeg = (p, v, w) => {
      const l2 = (v.x - w.x) ** 2 + (v.y - w.y) ** 2;
      if (l2 === 0) return Math.hypot(p.x - v.x, p.y - v.y);
      const t = Math.max(0, Math.min(1, ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2));
      return Math.hypot(p.x - (v.x + t * (w.x - v.x)), p.y - (v.y + t * (w.y - v.y)));
    };

    const down = (e) => {
      e.preventDefault();
      const pt = getPt(e);
      if (mode === "eraser-touch") {
        const idx = strokes.findIndex((s) => s.points && s.points.some((p, i) => i > 0 && distSeg(pt, s.points[i - 1], p) <= Math.max(12, s.size + 6)));
        if (idx !== -1) { strokes.splice(idx, 1); redraw(); emitWb(); }
        return;
      }
      drawing = true;
      if (mode === "eraser-lasso") lasso = [pt];
      else current = { color: penColor, size: brushSize, pixelEraser: mode === "eraser-pixel", points: [pt] };
    };

    const move = (e) => {
      if (!drawing) return;
      e.preventDefault();
      const pt = getPt(e);
      if (mode === "eraser-lasso") {
        lasso.push(pt);
        redraw();
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = "#C58B2A";
        ctx.lineWidth = 2;
        ctx.beginPath();
        lasso.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
        ctx.restore();
      } else if (current) {
        current.points.push(pt);
        redraw();
      }
    };

    const up = () => {
      if (!drawing) return;
      drawing = false;
      if (mode === "eraser-lasso" && lasso.length > 2) { strokes.push({ lasso: true, points: lasso.slice() }); lasso = []; }
      else if (current) { strokes.push(current); current = null; }
      redraw();
      emitWb();
    };

    canvas.onmousedown = down;
    canvas.onmousemove = move;
    window.addEventListener("mouseup", up);
    canvas.ontouchstart = down;
    canvas.ontouchmove = move;
    canvas.ontouchend = up;

    document.getElementById("wb-size-range").oninput = (e) => (brushSize = Number(e.target.value) || 4);
    document.getElementById("wb-pen-picker").oninput = (e) => { penColor = e.target.value; mode = "pen"; };
    document.getElementById("wb-bg-picker").oninput = (e) => { boardBg = e.target.value; redraw(); emitWb(); };
    document.getElementById("wb-pen-btn").onclick = () => { mode = "pen"; document.getElementById("wb-eraser-menu").classList.add("hidden"); };
    document.getElementById("wb-undo-btn").onclick = () => { strokes.pop(); redraw(); emitWb(); };
    document.getElementById("wb-clear-btn").onclick = () => { strokes = []; redraw(); emitWb(); };
    document.getElementById("wb-eraser-btn").onclick = () => document.getElementById("wb-eraser-menu").classList.toggle("hidden");
    document.querySelectorAll("[data-em]").forEach((b) => {
      b.onclick = () => {
        mode = "eraser-" + b.getAttribute("data-em");
        document.getElementById("wb-eraser-menu").classList.add("hidden");
        showToast("Eraser: " + b.getAttribute("data-em"));
      };
    });
    redraw();
  }

  function renderLiveRoster() {
    const rail = document.getElementById("student-rail");
    const countText = document.getElementById("room-count-text");
    const raisedBadge = document.getElementById("raised-count");
    const rosterTitle = document.getElementById("roster-students-label");

    const count = state.live.students.length;
    const raisedCount = state.live.students.filter((s) => s.raised).length;

    if (rosterTitle) rosterTitle.textContent = `Students (${count})`;
    if (raisedBadge) raisedBadge.textContent = `${raisedCount} hand${raisedCount === 1 ? "" : "s"} raised`;
    if (countText) countText.textContent = `${count} / ${state.live.capacity} in room`;

    if (!rail) return;
    const isTeacher = state.user?.role === "teacher";
    if (count === 0) {
      rail.innerHTML = `<div style="padding:12px;font-size:12px;color:#8E98A4;text-align:center;">Waiting for students to join...</div>`;
      return;
    }
    rail.innerHTML = "";
    state.live.students.forEach((st) => {
      const item = document.createElement("div");
      item.className = "roster-item" + (st.raised ? " raised" : "");
      item.style.flexDirection = "column";
      item.style.alignItems = "stretch";
      item.style.gap = "6px";

      const topRow = document.createElement("div");
      topRow.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px;";
      const nameEl = document.createElement("span");
      nameEl.textContent = st.name + (st.raised ? " (Hand Raised)" : "");
      topRow.appendChild(nameEl);
      if (isTeacher) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ban-btn";
        btn.textContent = "Ban 1d";
        btn.onclick = () => window.banStudent(st.id);
        topRow.appendChild(btn);
      }
      item.appendChild(topRow);

      const isSelf = socket && st.id === socket.id;
      let camStream = null;
      let camEnabled = true;
      if (isSelf && state.user?.role !== "teacher") {
        camEnabled = state.live.cam !== false;
        if (camEnabled && localStream && localStream.getVideoTracks().length) camStream = localStream;
      } else {
        const entry = peerVideoStreams.get(st.id);
        camEnabled = entry ? entry.enabled !== false : false;
        if (entry && entry.stream && camEnabled && entry.stream.getVideoTracks().length) camStream = entry.stream;
      }

      if (camStream && camEnabled) {
        const v = document.createElement("video");
        v.autoplay = true;
        v.playsInline = true;
        v.muted = true;
        v.style.cssText = "width:100%;height:110px;border-radius:8px;object-fit:cover;background:#0F1115;display:block;";
        v.srcObject = camStream;
        v.play().catch(() => { });
        item.appendChild(v);
      } else {
        const photo = isSelf ? getProfilePhoto() : (peerAvatars.get(st.id) || "");
        const offBox = document.createElement("div");
        offBox.className = "vd-roster-cam-off";
        const circ = document.createElement("div");
        circ.className = "vd-roster-cam-circle";
        if (photo) {
          const im = document.createElement("img");
          im.src = photo;
          im.alt = st.name;
          circ.appendChild(im);
        } else {
          circ.textContent = getInitials(st.name);
        }
        offBox.appendChild(circ);
        item.appendChild(offBox);
      }
      rail.appendChild(item);
    });
  }

  window.banStudent = function (sid) {
    if (socket) socket.emit("teacher-control", { action: "ban1d", targetUserId: sid });
    state.live.students = state.live.students.filter((s) => s.id !== sid);
    renderLiveRoster();
    showToast("Student removed for 24 hours.");
  };
  window.toggleCameraSource = async function () {
    state.live.camFacingMode = state.live.camFacingMode === "environment" ? "user" : "environment";
    state.live.camFacing = state.live.camFacingMode === "environment" ? "Back Camera · Notebook" : "Front Camera · Teacher";
    const pill = document.getElementById("cam-mode-pill");
    if (pill) pill.textContent = state.live.camFacing;
    if (state.user?.role === "teacher" && !state.live.sharing) await startLocalMedia();
  };
  window.rotateStageFeed = function () { state.live.rotated = !state.live.rotated; renderLiveStage(); };
  window.toggleMic = function () {
    state.live.mic = !state.live.mic;
    if (localStream) localStream.getAudioTracks().forEach((t) => (t.enabled = state.live.mic));
    document.getElementById("dock-mic")?.classList.toggle("is-off", !state.live.mic);
  };
  window.toggleCam = function () {
    state.live.cam = !state.live.cam;
    if (localStream) localStream.getVideoTracks().forEach((t) => (t.enabled = state.live.cam));
    document.getElementById("dock-cam")?.classList.toggle("is-off", !state.live.cam);
    if (socket) socket.emit("wb-sync", { type: "cam-toggle", socketId: socket.id, role: state.user?.role, enabled: state.live.cam });
    renderStageCameraOffOverlay();
    renderStudentCamStrip();
  };
  window.toggleStudentHand = function () {
    state.live.handRaised = !state.live.handRaised;
    document.getElementById("dock-raise")?.classList.toggle("is-active", state.live.handRaised);
    if (socket) socket.emit("wb-sync", { type: "raise-hand", socketId: socket.id, raised: state.live.handRaised });
    showToast(state.live.handRaised ? "Hand raised." : "Hand lowered.");
  };
  window.toggleWhiteboard = function () {
    state.live.whiteboard = !state.live.whiteboard;
    document.getElementById("dock-whiteboard")?.classList.toggle("is-active", state.live.whiteboard);
    renderLiveStage();
  };

  async function stopScreenShare() {
    if (window.VargDeskScreenShare && typeof window.VargDeskScreenShare.stopScreenShare === "function") {
      try { window.VargDeskScreenShare.stopScreenShare(); } catch (e) { }
    }
    window.onNativeScreenFrame = null;
    if (screenStream) {
      screenStream.getTracks().forEach((t) => t.stop());
      screenStream = null;
    }
    state.live.sharing = false;
    updateShareButtonUI();
    if (socket) socket.emit("wb-sync", { type: "presenter", socketId: socket.id, active: false });
    if (presenterSocketId === socket?.id) presenterSocketId = null;
    if (state.user?.role === "teacher") await startLocalMedia();
    else await startStudentAudio();
    attachVideoStream();
    showToast("Screen sharing stopped.");
  }

  window.onNativeScreenShareStarted = function () {
    let cvs = document.getElementById("vd-native-screen-canvas");
    if (!cvs) {
      cvs = document.createElement("canvas");
      cvs.id = "vd-native-screen-canvas";
      cvs.width = 720;
      cvs.height = 1280;
    }
    const ctx = cvs.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#0F1115";
      ctx.fillRect(0, 0, cvs.width, cvs.height);
    }
    screenStream = cvs.captureStream(10);
    const screenTrack = screenStream.getVideoTracks()[0];
    if (screenTrack) replaceOutgoingVideoTrack(screenTrack);
    window.onNativeScreenFrame = function (b64) {
      const img = new Image();
      img.onload = () => {
        if (cvs.width !== img.width || cvs.height !== img.height) {
          cvs.width = img.width;
          cvs.height = img.height;
        }
        ctx && ctx.drawImage(img, 0, 0, cvs.width, cvs.height);
      };
      img.src = "data:image/jpeg;base64," + b64;
    };
    state.live.sharing = true;
    updateShareButtonUI();
    attachVideoStream();
    if (socket) socket.emit("wb-sync", { type: "presenter", socketId: socket.id, userName: state.user?.name, active: true });
    showToast("Phone screen sharing started.");
  };

  window.onNativeScreenShareStopped = function () {
    if (state.live.sharing) stopScreenShare();
  };

  function updateScreenSharePermUI() {
    const allowed = Boolean(state.live.allowStudentScreenShare);
    const txt = document.getElementById("dock-screenshare-perm-text");
    const btn = document.getElementById("dock-screenshare-perm-btn");
    if (txt) txt.textContent = allowed ? "Screen Share: Everyone" : "Screen Share: Teacher Only";
    if (btn) btn.classList.toggle("is-active", allowed);
    const shareBtn = document.getElementById("dock-share");
    if (shareBtn && state.user?.role !== "teacher") {
      shareBtn.classList.toggle("hidden", !allowed);
    }
  }

  window.toggleStudentScreenSharePerm = function () {
    if (state.user?.role !== "teacher") return;
    state.live.allowStudentScreenShare = !state.live.allowStudentScreenShare;
    updateScreenSharePermUI();
    if (socket) socket.emit("wb-sync", { type: "screen-share-perm", allowed: Boolean(state.live.allowStudentScreenShare) });
    showToast(state.live.allowStudentScreenShare ? "Everyone can share screen now." : "Only teacher can share screen now.");
  };

  window.toggleScreenShare = async function () {
    if (state.live.sharing) {
      await stopScreenShare();
      return;
    }
    if (state.user?.role !== "teacher" && !state.live.allowStudentScreenShare) {
      showToast("Only the teacher can share screen right now.");
      return;
    }
    if (window.VargDeskScreenShare && typeof window.VargDeskScreenShare.startScreenShare === "function") {
      try {
        window.VargDeskScreenShare.startScreenShare();
      } catch (e) {
        showToast("Could not start phone screen share.");
      }
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== "function") {
      showToast("Screen share works on Desktop/Laptop or inside the VargDesk Android APK.");
      return;
    }
    try {
      screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = screenStream.getVideoTracks()[0];
      if (screenTrack) {
        screenTrack.onended = () => {
          if (state.live.sharing) stopScreenShare();
        };
        replaceOutgoingVideoTrack(screenTrack);
      }
      state.live.sharing = true;
      updateShareButtonUI();
      attachVideoStream();
      if (socket) socket.emit("wb-sync", { type: "presenter", socketId: socket.id, userName: state.user?.name, active: true });
      showToast("Screen sharing started.");
    } catch (e) {
      showToast("Screen share cancelled.");
    }
  };

  window.muteAll = function () {
    if (socket) socket.emit("teacher-control", { action: "muteAll" });
    showToast("All students muted.");
  };
  function createFallbackRecordStream() {
    const c = document.createElement("canvas");
    c.width = 640;
    c.height = 360;
    const ctx = c.getContext("2d");
    const startedAt = Date.now();
    const drawFrame = () => {
      const secs = Math.floor((Date.now() - startedAt) / 1000);
      ctx.fillStyle = "#181B20";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 22px sans-serif";
      ctx.fillText("VargDesk Live Class Recording", 32, 60);
      ctx.fillStyle = "#9CA3AF";
      ctx.font = "16px monospace";
      ctx.fillText("Elapsed: " + secs + "s", 32, 98);
    };
    drawFrame();
    if (window._vdFallbackTimer) clearInterval(window._vdFallbackTimer);
    window._vdFallbackTimer = setInterval(drawFrame, 500);
    const s = c.captureStream ? c.captureStream(10) : null;
    window._vdFallbackStream = s;
    return s;
  }

  function setRecordingUi(on) {
    state.live.recording = on;
    document.getElementById("live-rec-badge")?.classList.toggle("hidden", !on);
    document.getElementById("dock-rec")?.classList.toggle("is-active", on);
  }

  window.toggleRecording = function () {
    if (!state.live.recording) {
      const wbCanvas = document.getElementById("vargdesk-wb-canvas");
      const stream = (state.live.sharing && screenStream)
        ? screenStream
        : localStream || (wbCanvas && wbCanvas.captureStream ? wbCanvas.captureStream(15) : createFallbackRecordStream());
      if (!stream || typeof MediaRecorder === "undefined") {
        showToast("Recording is not supported on this device.");
        return;
      }
      try {
        const chunks = [];
        recordedChunks = chunks;
        const sessionId = "s" + Date.now();
        recSessionId = sessionId;
        recChunkSeq = 0;
        const activeBatch = state.batches.find((x) => x.id === state.selectedBatchId) || state.batches[0];
        const meta = {
          title: (activeBatch ? activeBatch.name : "Live Class") + " Recording",
          batch_id: activeBatch ? activeBatch.id : "",
          batch_name: activeBatch ? activeBatch.name : "Live Class",
          startedAt: Date.now()
        };
        recDbPut("chunks", sessionId + "|meta", meta).catch(() => { });
        if (navigator.locks && navigator.locks.request) {
          navigator.locks.request("vd-rec-" + sessionId, () => new Promise((resolve) => { window._vdRecRelease = resolve; })).catch(() => { });
        }
        const rec = new MediaRecorder(stream);
        mediaRecorder = rec;
        rec.ondataavailable = (e) => {
          if (!e.data || e.data.size <= 0) return;
          chunks.push(e.data);
          const key = sessionId + "|" + String(recChunkSeq++).padStart(6, "0");
          recDbPut("chunks", key, e.data).catch(() => { });
        };
        rec.onstop = async () => {
          if (window._vdFallbackTimer) { clearInterval(window._vdFallbackTimer); window._vdFallbackTimer = null; }
          if (window._vdFallbackStream) { window._vdFallbackStream.getTracks().forEach((t) => t.stop()); window._vdFallbackStream = null; }
          try {
            if (!chunks.length) {
              showToast("Recording too short \u2014 record for at least 2 seconds.");
              recDbOpen().then(() => recDbKeys("chunks")).then((ks) => recDbDeleteMany("chunks", ks.filter((k) => String(k).startsWith(sessionId + "|")))).catch(() => { });
              return;
            }
            const entry = await finalizeRecording(sessionId, chunks, rec.mimeType || "video/webm", meta);
            if (entry) showToast("Recording saved to Recordings tab.");
          } finally {
            if (window._vdRecRelease) { window._vdRecRelease(); window._vdRecRelease = null; }
          }
        };
        rec.start(1000);
        setRecordingUi(true);
        showToast("Recording started.");
      } catch (e) {
        setRecordingUi(false);
        showToast("Recording error: " + (e.message || "Unsupported browser"));
      }
      return;
    }
    setRecordingUi(false);
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      try {
        if (mediaRecorder.state === "recording") mediaRecorder.requestData();
        mediaRecorder.stop();
      } catch (e) { }
    } else {
      showToast("Recording stopped.");
    }
  };
  window.toggleRoomLock = function () {
    state.live.locked = !state.live.locked;
    if (socket) socket.emit("teacher-control", { action: "lock" });
    const t = document.getElementById("room-lock-text");
    if (t) t.textContent = state.live.locked ? "Room: Locked" : "Room: Open";
  };
  window.updateVideoQuality = async function (v) {
    const key = LIVE_QUALITY_LEVELS[String(v)] ? String(v) : "1080";
    state.live.videoQuality = key;
    saveState();
    const q = LIVE_QUALITY_LEVELS[key];
    if (state.user?.role !== "teacher") return;
    sfuForceRepublish = true;
    if (!state.live.open || state.live.sharing) {
      showToast("Camera quality set to " + q.label + ".");
      return;
    }
    showToast("Switching camera to " + q.label + "...");
    await startLocalMedia();
    retuneTeacherSenders();
    try {
      const st = localStream && localStream.getVideoTracks()[0] ? localStream.getVideoTracks()[0].getSettings() : null;
      if (st && st.width && st.height) showToast("Camera: " + st.width + "x" + st.height + (key !== "1080" ? ". Needs a fast upload connection." : ""));
    } catch (e) { }
  };
  window.updateRoomLimit = function (v) {
    state.live.capacity = Math.min(100, Math.max(1, Number(v) || 70));
    if (socket) socket.emit("teacher-control", { action: "cap", capacity: state.live.capacity });
  };

  window.openRecordings = function (ev) {
    if (typeof window.goHome === "function") window.goHome(ev);
  };

  function safeHttpUrl(u) {
    try {
      const x = new URL(String(u || ""));
      return x.protocol === "https:" ? x.toString() : "";
    } catch (e) { return ""; }
  }

  function youtubeId(u) {
    try {
      const x = new URL(u);
      const h = x.hostname.replace(/^www\./, "").replace(/^m\./, "");
      let id = "";
      if (h === "youtu.be") id = x.pathname.slice(1).split("/")[0] || "";
      else if (h === "youtube.com" || h === "youtube-nocookie.com") {
        if (x.pathname === "/watch") id = x.searchParams.get("v") || "";
        else {
          const m = x.pathname.match(/^\/(shorts|live|embed)\/([\w-]+)/);
          if (m) id = m[2];
        }
      }
      return /^[\w-]{6,20}$/.test(id) ? id : "";
    } catch (e) { return ""; }
  }

  async function syncRecordings() {
    isSyncingRecordings = true;
    if (state.user && (!Array.isArray(state.serverRecordings) || !state.serverRecordings.length) && !document.getElementById("screen-recordings")?.classList.contains("hidden")) {
      renderRecordingsContent();
    }
    try {
      const res = await apiFetch("/api/recordings");
      state.serverRecordings = Array.isArray(res.recordings) ? res.recordings : [];
      if (state.user && state.user.role === "teacher" && state.user.id) {
        const legacy = state.recordings.filter((r) => !r.local);
        if (legacy.length) {
          let allOk = true;
          for (const r of legacy) {
            const link = safeHttpUrl(r.url);
            if (!link) continue;
            try {
              await apiFetch("/api/recordings", {
                method: "POST",
                body: JSON.stringify({ teacher_id: state.user.id, title: r.title, url: link, batch_id: r.batch_id || "", batch_name: r.batch_name || "" })
              });
            } catch (e) { allOk = false; break; }
          }
          if (allOk) {
            state.recordings = state.recordings.filter((r) => r.local);
            const again = await apiFetch("/api/recordings");
            state.serverRecordings = Array.isArray(again.recordings) ? again.recordings : state.serverRecordings;
          }
        }
      }
      saveState();
      return true;
    } catch (e) { return false; }
    finally {
      isSyncingRecordings = false;
      if (state.user && !document.getElementById("screen-recordings")?.classList.contains("hidden")) {
        renderRecordingsContent();
      }
    }
  }

  function renderRecordingsContent() {
    const el = document.getElementById("screen-recordings");
    if (!el || !state.user) return;
    const isTeacher = state.user.role === "teacher";
    const shared = Array.isArray(state.serverRecordings) ? state.serverRecordings : [];
    const local = isTeacher ? state.recordings.filter((r) => r.local) : [];
    const fmtDate = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" }); };

    const sharedCard = (r) => {
      const link = safeHttpUrl(r.url);
      return `
        <div class="card rec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span class="assign-type-badge">${escapeHtml(r.batch_name || "Class")}</span>
            <span style="font-size:11.5px;color:var(--muted);">${escapeHtml(fmtDate(r.created_at))}</span>
          </div>
          <h4>${escapeHtml(r.title)}</h4>
          <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--border);">
            <button type="button" class="btn-primary btn-sm" onclick="playRecording('${escapeHtml(r.id)}')">Watch</button>
            ${link ? `<a href="${escapeHtml(link)}" target="_blank" rel="noopener" class="btn-outline btn-sm" style="text-decoration:none;">Open Link</a>` : ""}
            ${isTeacher ? `<button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="deleteSharedRecording('${escapeHtml(r.id)}')">Delete</button>` : ""}
          </div>
        </div>`;
    };

    const localCard = (r) => `
        <div class="card rec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span class="assign-type-badge">${escapeHtml(r.batch_name || "Class")}</span>
            <span style="font-size:11.5px;color:var(--muted);">${escapeHtml(r.date || "")}</span>
          </div>
          <h4>${escapeHtml(r.title)}</h4>
          <div style="font-size:11.5px;color:var(--muted);">Saved on this device \u00b7 ${formatRecSize(r.size)} \u00b7 ${r.shared ? "Shared with students \u2713" : "Students cannot see this yet"}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--border);">
            <button type="button" class="btn-primary btn-sm" onclick="playRecording('${escapeHtml(r.id)}')">Watch</button>
            <button type="button" class="btn-outline btn-sm" onclick="downloadRecording('${escapeHtml(r.id)}')">Download</button>
            ${r.shared ? "" : `<button type="button" class="btn-outline btn-sm" onclick="shareLocalRecording('${escapeHtml(r.id)}')">Share with students</button>`}
            <button type="button" class="btn-outline btn-sm" style="color:var(--brick);" onclick="deleteRecording('${escapeHtml(r.id)}')">Delete</button>
          </div>
        </div>`;

    const empty = !shared.length && !local.length;
    el.innerHTML = `
      <div class="card banner">
        <div>
          <h2>Class Recordings</h2>
          <p style="font-size:13px;color:var(--muted);">Watch recorded lectures and revision sessions.</p>
        </div>
        ${isTeacher ? `<button type="button" class="btn-primary btn-sm" onclick="openAddRecordingModal()">+ Add Recording</button>` : ""}
      </div>

      ${empty && isSyncingRecordings ? `
        <div class="rec-grid">${renderSkeleton("recordings", 4)}</div>
      ` : empty ? `
        <div class="card" style="padding:28px;text-align:center;color:var(--muted);">
          ${isTeacher ? "No recordings yet. Record a live class, download it, upload it to YouTube as <strong>Unlisted</strong>, then share the link here with <strong>+ Add Recording</strong>." : "No class recordings available yet."}
        </div>
      ` : ""}

      ${shared.length ? `
        ${isTeacher ? `<div style="font-weight:600;font-size:13px;margin:6px 2px;">Shared with students</div>` : ""}
        <div class="rec-grid">${shared.map(sharedCard).join("")}</div>
      ` : ""}

      ${local.length ? `
        <div style="font-weight:600;font-size:13px;margin:14px 2px 6px;">Recorded on this device <span style="font-weight:400;color:var(--muted);">(only you can see these)</span></div>
        <div class="rec-grid">${local.map(localCard).join("")}</div>
      ` : ""}
    `;
  }

  window.openAddRecordingModal = function (prefill) {
    const pre = prefill && typeof prefill === "object" && !prefill.target ? prefill : {};
    window._vdShareLocalId = pre.localId || null;
    let modal = document.getElementById("modal-add-recording");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modal-add-recording";
      modal.className = "modal-backdrop";
      document.body.appendChild(modal);
    }
    const batchOptions = state.batches.length
      ? state.batches.map((b) => `<option value="${escapeHtml(b.id)}" ${b.id === pre.batch_id ? "selected" : ""}>${escapeHtml(b.name)}</option>`).join("")
      : `<option value="">General Class</option>`;
    modal.innerHTML = `
      <div class="card modal-box">
        <div class="modal-head">
          <h3>${pre.localId ? "Share Recording with Students" : "Add Class Recording"}</h3>
          <button type="button" class="close-modal" onclick="closeModal('modal-add-recording')">&times;</button>
        </div>
        <p style="font-size:12.5px;color:var(--muted);line-height:1.5;margin:0 0 10px;">
          ${pre.localId ? "1. Download the video below. 2. Upload it to YouTube and set visibility to <strong>Unlisted</strong>. 3. Paste the YouTube link here. Students will watch it inside VargDesk." : "Upload the video to YouTube as <strong>Unlisted</strong> and paste the link here. Students will watch it inside VargDesk."}
        </p>
        ${pre.localId ? `<button type="button" class="btn-outline btn-sm" style="margin-bottom:10px;" onclick="downloadRecording('${escapeHtml(pre.localId)}')">Download video</button>` : ""}
        <div class="form-group">
          <label>Title</label>
          <input id="rec-new-title" type="text" maxlength="120" value="${escapeHtml(pre.title || "")}" placeholder="e.g. Quadratic Equations Lecture 1" />
        </div>
        <div class="form-group">
          <label>Batch</label>
          <select id="rec-new-batch" style="padding:9px 12px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);color:var(--text);">
            ${batchOptions}
          </select>
        </div>
        <div class="form-group">
          <label>Video Link (YouTube, or any https:// video link)</label>
          <input id="rec-new-url" type="url" placeholder="https://youtu.be/..." />
        </div>
        <div class="modal-actions">
          <button type="button" class="btn-outline btn-sm" onclick="closeModal('modal-add-recording')">Cancel</button>
          <button id="rec-save-btn" type="button" class="btn-primary btn-sm" onclick="saveNewRecording()">Save Recording</button>
        </div>
      </div>
    `;
    modal.classList.remove("hidden");
  };

  window.shareLocalRecording = function (id) {
    const rec = state.recordings.find((r) => r.id === id);
    if (!rec) return;
    window.openAddRecordingModal({ localId: rec.id, title: rec.title, batch_id: rec.batch_id });
  };

  window.saveNewRecording = async function () {
    const title = (document.getElementById("rec-new-title")?.value || "").trim();
    const url = safeHttpUrl((document.getElementById("rec-new-url")?.value || "").trim());
    const batchId = document.getElementById("rec-new-batch")?.value || "";
    const batch = state.batches.find((b) => b.id === batchId);
    if (!title) { showToast("Enter a title."); return; }
    if (!url) { showToast("Enter a valid https:// video link."); return; }
    if (!state.user || !state.user.id) { showToast("Please sign in again."); return; }
    const btn = document.getElementById("rec-save-btn");
    if (btn) { btn.disabled = true; btn.textContent = "Saving..."; }
    try {
      const res = await apiFetch("/api/recordings", {
        method: "POST",
        body: JSON.stringify({ teacher_id: state.user.id, title, url, batch_id: batchId, batch_name: batch ? batch.name : "General Class" })
      });
      if (!Array.isArray(state.serverRecordings)) state.serverRecordings = [];
      state.serverRecordings.unshift(res.recording);
      const lid = window._vdShareLocalId;
      if (lid) {
        const lr = state.recordings.find((r) => r.id === lid);
        if (lr) lr.shared = true;
        window._vdShareLocalId = null;
      }
      saveState();
      closeModal("modal-add-recording");
      renderRecordingsContent();
      showToast("Recording shared with students.");
    } catch (e) {
      showToast(e.message || "Could not save. Check your internet and try again.");
      if (btn) { btn.disabled = false; btn.textContent = "Save Recording"; }
    }
  };

  window.deleteSharedRecording = async function (id) {
    if (!confirm("Delete this recording for all students?")) return;
    try {
      await apiFetch(`/api/recordings/${encodeURIComponent(id)}?teacher_id=${encodeURIComponent(state.user.id)}`, { method: "DELETE" });
      state.serverRecordings = (state.serverRecordings || []).filter((r) => r.id !== id);
      saveState();
      renderRecordingsContent();
      showToast("Recording deleted.");
    } catch (e) {
      showToast(e.message || "Could not delete.");
    }
  };

  window.closePlayRecording = function () {
    const modal = document.getElementById("modal-play-recording");
    if (modal) {
      const v = modal.querySelector("video");
      if (v) { try { v.pause(); } catch (e) { } }
      modal.innerHTML = "";
      modal.classList.add("hidden");
    }
    if (window._vdPlayUrl) { URL.revokeObjectURL(window._vdPlayUrl); window._vdPlayUrl = null; }
  };

  window.playRecording = async function (id) {
    const rec = state.recordings.find((r) => r.id === id) || (state.serverRecordings || []).find((r) => r.id === id);
    if (!rec) return;
    let media = "";
    let externalLink = "";
    if (rec.local) {
      let blob = null;
      try { blob = await recDbGet("videos", rec.id); } catch (e) { }
      if (!blob) { showToast("This recording's video file is not available on this device."); return; }
      if (window._vdPlayUrl) URL.revokeObjectURL(window._vdPlayUrl);
      window._vdPlayUrl = URL.createObjectURL(blob);
      media = `<video src="${escapeHtml(window._vdPlayUrl)}" controls autoplay playsinline style="width:100%;max-height:60vh;border-radius:10px;background:#0F1115;"></video>`;
    } else {
      const link = safeHttpUrl(rec.url);
      if (!link) { showToast("This recording has an invalid link."); return; }
      externalLink = link;
      const yt = youtubeId(link);
      if (yt) {
        media = `<div style="position:relative;padding-top:56.25%;border-radius:10px;overflow:hidden;background:#0F1115;"><iframe src="https://www.youtube-nocookie.com/embed/${yt}?rel=0&playsinline=1" title="${escapeHtml(rec.title)}" style="position:absolute;inset:0;width:100%;height:100%;border:0;" allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
      } else if (/\.(mp4|webm|ogg)(\?|$)/i.test(link)) {
        media = `<video src="${escapeHtml(link)}" controls autoplay playsinline style="width:100%;max-height:60vh;border-radius:10px;background:#0F1115;"></video>`;
      } else {
        media = `<p style="font-size:13px;color:var(--muted);">Tap below to open this class recording.</p>`;
      }
    }
    let modal = document.getElementById("modal-play-recording");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modal-play-recording";
      modal.className = "modal-backdrop";
      document.body.appendChild(modal);
    }
    modal.innerHTML = `
      <div class="card modal-box" style="max-width:640px;">
        <div class="modal-head">
          <h3>${escapeHtml(rec.title)}</h3>
          <button type="button" class="close-modal" onclick="closePlayRecording()">&times;</button>
        </div>
        ${media}
        <div class="modal-actions">
          ${rec.local
        ? `<button type="button" class="btn-outline btn-sm" onclick="downloadRecording('${escapeHtml(rec.id)}')">Download</button>`
        : `<a href="${escapeHtml(externalLink)}" target="_blank" rel="noopener" class="btn-outline btn-sm" style="text-decoration:none;">${youtubeId(externalLink) ? "Open in YouTube" : "Open Link"}</a>`}
          <button type="button" class="btn-primary btn-sm" onclick="closePlayRecording()">Close</button>
        </div>
      </div>
    `;
    modal.classList.remove("hidden");
  };

  window.downloadRecording = async function (id) {
    const rec = state.recordings.find((r) => r.id === id);
    if (!rec) return;
    let blob = null;
    try { blob = await recDbGet("videos", rec.id); } catch (e) { }
    if (!blob) { showToast("This recording's video file is not available on this device."); return; }
    downloadBlob(blob, rec.title);
  };

  window.deleteRecording = function (id) {
    const rec = state.recordings.find((r) => r.id === id);
    if (rec && rec.local) recDbDelete("videos", rec.id).catch(() => { });
    state.recordings = state.recordings.filter((r) => r.id !== id);
    saveState();
    renderRecordingsContent();
    showToast("Recording deleted.");
  };

  window.switchLiveSidebar = function (tab) {
    state.live.sidebarTab = tab;
    if (tab === "chat") state.live.unreadChat = 0;
    document.getElementById("tab-roster-students")?.classList.toggle("active", tab === "students");
    document.getElementById("tab-roster-chat")?.classList.toggle("active", tab === "chat");
    document.getElementById("roster-students-pane")?.classList.toggle("hidden", tab !== "students");
    document.getElementById("live-chat-panel")?.classList.toggle("hidden", tab !== "chat");
    document.getElementById("dock-chat")?.classList.toggle("is-active", tab === "chat");
    renderLiveChat();
  };

  window.openLiveChatTab = function () {
    const win = document.getElementById("live-window");
    if (win && win.classList.contains("stage-fullscreen")) {
      win.classList.toggle("fs-sidebar-open");
      return;
    }
    const next = state.live.sidebarTab === "chat" ? "students" : "chat";
    window.switchLiveSidebar(next);
  };

  window.toggleLiveChatEnabled = function () {
    if (state.user?.role !== "teacher") return;
    state.live.chatEnabled = !state.live.chatEnabled;
    if (socket) socket.emit("wb-sync", { type: "chat-toggle", enabled: state.live.chatEnabled });
    renderLiveChat();
    showToast(state.live.chatEnabled ? "Live chat enabled." : "Live chat disabled for students.");
  };

  function appendLiveChatMessage(msg) {
    state.live.chatMessages.push({
      sender: msg.sender || "User",
      role: msg.role || "student",
      text: msg.text || "",
      time: msg.time || new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    });
    if (state.live.sidebarTab !== "chat") state.live.unreadChat += 1;
    renderLiveChat();
  }

  window.sendLiveChat = function (e) {
    if (e) e.preventDefault();
    if (!state.live.chatEnabled && state.user?.role !== "teacher") {
      showToast("Chat is currently disabled by the teacher.");
      return;
    }
    const inp = document.getElementById("live-chat-input");
    const text = (inp?.value || "").trim();
    if (!text) return;
    const payload = {
      type: "chat",
      sender: state.user?.name || "User",
      role: state.user?.role || "student",
      text,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    };
    appendLiveChatMessage(payload);
    if (socket) socket.emit("wb-sync", payload);
    if (inp) inp.value = "";
  };

  function renderLiveChat() {
    const isTeacher = state.user?.role === "teacher";
    const enabled = state.live.chatEnabled !== false;
    const pill = document.getElementById("live-chat-status-pill");
    const toggleBtn = document.getElementById("chat-enable-toggle-btn");
    const dockToggle = document.getElementById("dock-chat-toggle");
    const dockToggleText = document.getElementById("dock-chat-toggle-text");
    const inp = document.getElementById("live-chat-input");
    const sendBtn = document.getElementById("live-chat-send-btn");
    const unreadBadge = document.getElementById("chat-unread-badge");
    const box = document.getElementById("live-chat-messages");

    if (pill) {
      pill.textContent = enabled ? "Chat Enabled" : "Chat Disabled by Teacher";
      pill.classList.toggle("disabled", !enabled);
    }
    if (toggleBtn) {
      toggleBtn.classList.toggle("hidden", !isTeacher);
      toggleBtn.textContent = enabled ? "Disable Chat" : "Enable Chat";
    }
    if (dockToggle) dockToggle.classList.toggle("is-active", enabled);
    if (dockToggleText) dockToggleText.textContent = enabled ? "Chat: On" : "Chat: Off";

    const blockedForStudent = !enabled && !isTeacher;
    if (inp) {
      inp.disabled = blockedForStudent;
      inp.placeholder = blockedForStudent ? "Chat disabled by teacher" : "Type a message...";
    }
    if (sendBtn) sendBtn.disabled = blockedForStudent;

    if (unreadBadge) {
      unreadBadge.textContent = String(state.live.unreadChat || 0);
      unreadBadge.classList.toggle("hidden", !state.live.unreadChat || state.live.sidebarTab === "chat");
    }

    if (box) {
      if (!state.live.chatMessages.length) {
        box.innerHTML = `<div style="padding:12px;font-size:12px;color:#8E98A4;text-align:center;">No messages yet.</div>`;
      } else {
        box.innerHTML = state.live.chatMessages.map((m) => `
          <div class="live-chat-msg">
            <div class="live-chat-msg-head">
              <strong>${escapeHtml(m.sender)}${m.role === "teacher" ? " (Teacher)" : ""}</strong>
              <span>${escapeHtml(m.time)}</span>
            </div>
            <div>${escapeHtml(m.text)}</div>
          </div>
        `).join("");
        box.scrollTop = box.scrollHeight;
      }
    }
  }

  window.openCoachingSetupModal = function () {
    let modal = document.getElementById("modal-coaching-setup");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modal-coaching-setup";
      modal.className = "modal-backdrop";
      document.body.appendChild(modal);
    }
    modal.innerHTML = `
      <div class="card modal-box" style="max-width:440px;">
        <div class="modal-head">
          <h3>Set Up Your Coaching</h3>
          <button type="button" class="close-modal" onclick="skipCoachingSetup()">&times;</button>
        </div>
        <p style="font-size:13px;color:var(--muted);line-height:1.5;">
          Enter your Coaching or Academy name. Students will see this name at the top of the app.
        </p>
        <div class="form-group">
          <label>Coaching / Institute Name</label>
          <input id="setup-coaching-input" type="text" placeholder="e.g. Sharma Maths Academy" value="${escapeHtml(state.coachingName === "VargDesk Coaching" ? "" : state.coachingName)}" />
        </div>
        <div class="modal-actions">
          <button type="button" class="btn-outline btn-sm" onclick="skipCoachingSetup()">Skip</button>
          <button type="button" class="btn-primary btn-sm" onclick="saveCoachingSetup()">Save &amp; Continue</button>
        </div>
      </div>
    `;
    modal.classList.remove("hidden");
  };

  window.skipCoachingSetup = function () {
    state.needsCoachingSetup = false;
    saveState();
    closeModal("modal-coaching-setup");
  };

  window.saveCoachingSetup = function () {
    const val = (document.getElementById("setup-coaching-input")?.value || "").trim();
    if (!val) { showToast("Please enter your coaching name."); return; }
    state.coachingName = val;
    state.needsCoachingSetup = false;
    saveState();
    updateHeader();
    closeModal("modal-coaching-setup");
    showToast(`Welcome to ${val}! Click + New Batch to create your first batch.`);
  };

  window.deleteBatch = async function (batchId, ev, skipConfirm) {
    if (ev) ev.stopPropagation();
    if (state.user?.role !== "teacher") return;
    if (!skipConfirm && !confirm("Delete this batch? This cannot be undone.")) return;
    try {
      await apiFetch(`/api/batches/${encodeURIComponent(batchId)}`, { method: "DELETE" });
    } catch (e) { }
    state.batches = state.batches.filter((b) => b.id !== batchId);
    if (state.selectedBatchId === batchId) {
      state.selectedBatchId = state.batches[0] ? state.batches[0].id : "";
    }
    saveState();
    if (!document.getElementById("screen-batch")?.classList.contains("hidden")) {
      window.goHome();
    } else {
      renderHomeContent();
    }
    showToast("Batch deleted.");
  };

  window.openVideoGuide = function () {
    let modal = document.getElementById("modal-video-guide");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modal-video-guide";
      modal.className = "modal-backdrop";
      modal.innerHTML = `
        <div class="card modal-box" style="max-width:600px;">
          <div class="modal-head">
            <h3>App Overview &amp; APK Install Guide</h3>
            <button type="button" class="close-modal" onclick="closeVideoGuide()">&times;</button>
          </div>
          <video id="vargdesk-guide-video" src="${GUIDE_VIDEO_URL}" controls playsinline style="width:100%;max-height:55vh;border-radius:10px;background:#0F1115;"></video>
          <div id="vargdesk-guide-fallback" class="hidden" style="font-size:12.5px;color:var(--muted);padding:10px;border:1px solid var(--border);border-radius:8px;background:var(--bg-page);">
            Video will play here once <strong>vargdesk-guide.mp4</strong> is uploaded to GitHub Releases.
          </div>
          <div style="font-size:12px;color:var(--muted);line-height:1.5;">
            Android Play Protect tip: Tap <strong>More details</strong> &rarr; <strong>Install anyway</strong> after downloading <strong>vargdesk.apk</strong>.
          </div>
          <div class="modal-actions">
            <a href="${GUIDE_VIDEO_URL}" target="_blank" rel="noopener" class="btn-outline btn-sm" style="text-decoration:none;">Open Video Link</a>
            <button type="button" class="btn-primary btn-sm" onclick="closeVideoGuide()">Close</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      const vid = document.getElementById("vargdesk-guide-video");
      if (vid) {
        vid.onerror = () => {
          vid.classList.add("hidden");
          document.getElementById("vargdesk-guide-fallback")?.classList.remove("hidden");
        };
      }
    } else {
      modal.classList.remove("hidden");
    }
  };

  window.closeVideoGuide = function () {
    const vid = document.getElementById("vargdesk-guide-video");
    if (vid && !vid.paused) vid.pause();
    document.getElementById("modal-video-guide")?.classList.add("hidden");
  };

  window.openModal = function (id) { document.getElementById(id)?.classList.remove("hidden"); };
  window.closeModal = function (id) { document.getElementById(id)?.classList.add("hidden"); };

  function escapeHtml(str) {
    return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  const deadBefore = state.recordings.length;
  state.recordings = state.recordings.filter((r) => r.local || !String(r.url || "").startsWith("blob:"));
  if (state.recordings.length !== deadBefore) saveState();
  recoverOrphanRecordings();

  window.onApkDownloadProgress = function (pct) {
    const bar = document.getElementById("apk-update-progress-bar");
    const txt = document.getElementById("apk-update-progress-text");
    if (bar) bar.style.width = Math.min(100, Math.max(0, Number(pct) || 0)) + "%";
    if (txt) txt.textContent = "Downloading update... " + Math.min(100, Math.max(0, Number(pct) || 0)) + "%";
  };

  window.onApkDownloadStatus = function (status) {
    const txt = document.getElementById("apk-update-progress-text");
    const btn = document.getElementById("btn-apk-update-now");
    if (status === "installing") {
      if (txt) txt.textContent = "Download complete! Tap Update on the system prompt.";
      if (btn) { btn.disabled = false; btn.textContent = "Install Update"; }
    } else if (status === "permission") {
      if (txt) txt.textContent = "Allow 'Install unknown apps' in Settings, then tap Update Now again.";
      if (btn) { btn.disabled = false; btn.textContent = "Update Now"; }
    }
  };

  window.onApkDownloadError = function (msg) {
    const txt = document.getElementById("apk-update-progress-text");
    const btn = document.getElementById("btn-apk-update-now");
    if (txt) txt.textContent = "In-app download failed (" + (msg || "error") + "). Opening browser...";
    if (btn) { btn.disabled = false; btn.textContent = "Update Now"; }
    window.open(APK_DOWNLOAD_URL, "_blank", "noopener");
  };

  window.startInAppApkUpdate = function () {
    if (window.VargDeskUpdater && typeof window.VargDeskUpdater.downloadAndInstall === "function") {
      const wrap = document.getElementById("apk-update-progress-wrap");
      const btn = document.getElementById("btn-apk-update-now");
      const txt = document.getElementById("apk-update-progress-text");
      if (wrap) wrap.classList.remove("hidden");
      if (txt) txt.textContent = "Downloading update... 0%";
      if (btn) { btn.disabled = true; btn.textContent = "Downloading..."; }
      window.VargDeskUpdater.downloadAndInstall(APK_DOWNLOAD_URL);
    } else {
      window.open(APK_DOWNLOAD_URL, "_blank", "noopener");
    }
  };

  window.checkForAppUpdate = async function (manual) {
    if (!manual && (!isCapacitorApp() || !APP_BUILD_NUMBER)) return;
    try {
      const res = await fetch("https://api.github.com/repos/vargdesk/vargdesk-app/releases/latest", {
        cache: "no-store",
        headers: { "Accept": "application/vnd.github+json" }
      });
      if (!res.ok) {
        if (manual) showToast("Could not check updates (GitHub status " + res.status + ").");
        return;
      }
      const rel = await res.json();
      const tag = String(rel.tag_name || "");
      const m = tag.match(/(\d+)$/);
      const latestBuild = m ? Number(m[1]) : 0;
      if (latestBuild > APP_BUILD_NUMBER) {
        let modal = document.getElementById("modal-app-update");
        if (!modal) {
          modal = document.createElement("div");
          modal.id = "modal-app-update";
          modal.className = "modal-backdrop";
          modal.style.zIndex = "9999";
          document.body.appendChild(modal);
        }
        modal.innerHTML = `
          <div class="card modal-box" style="max-width:420px;">
            <div class="modal-head">
              <h3>Update Available (${escapeHtml(tag)})</h3>
              <button type="button" class="close-modal" onclick="closeModal('modal-app-update')">&times;</button>
            </div>
            <p style="font-size:13px;color:var(--muted);line-height:1.5;">
              A newer version of VargDesk is ready (Installed: #${APP_BUILD_NUMBER}, Latest: #${latestBuild}). Tap <strong>Update Now</strong> to download and install inside the app.
            </p>
            <div id="apk-update-progress-wrap" class="hidden" style="display:grid;gap:6px;margin-bottom:10px;">
              <div style="height:8px;border-radius:99px;background:var(--border);overflow:hidden;">
                <div id="apk-update-progress-bar" style="height:100%;width:0%;background:var(--primary);transition:width 0.2s;"></div>
              </div>
              <div id="apk-update-progress-text" style="font-size:12px;color:var(--muted);">Starting download...</div>
            </div>
            <div class="modal-actions">
              <button type="button" class="btn-outline btn-sm" onclick="closeModal('modal-app-update')">Later</button>
              <button type="button" class="btn-primary btn-sm" id="btn-apk-update-now" onclick="startInAppApkUpdate()">Update Now</button>
            </div>
          </div>
        `;
        modal.classList.remove("hidden");
      } else if (manual) {
        showToast("You are on the latest build (#" + APP_BUILD_NUMBER + ").");
      }
    } catch (e) {
      if (manual) showToast("Update check failed: " + (e.message || "Network error"));
    }
  };

  applyTheme();
  initAutoBugDetector();
  initNetworkGuard();
  bindSilentFocusObserver();
  showIntroSplash(() => {
    try {
      if (state.user) {
        window.goHome();
        syncFromBackend().then(() => {
          if (state.user && !document.getElementById("screen-home")?.classList.contains("hidden")) {
            const joinInp = document.getElementById("join-batch-code-input");
            const typedCode = joinInp ? joinInp.value : "";
            const hadFocus = joinInp && document.activeElement === joinInp;
            updateHeader();
            renderHomeContent();
            const newInp = document.getElementById("join-batch-code-input");
            if (newInp && typedCode) {
              newInp.value = typedCode;
              if (hadFocus) newInp.focus();
            }
          }
        }).catch(() => { });
      } else {
        renderAuthScreen();
      }
    } catch (e) {
      renderAuthScreen();
    }
    initCookieConsent();
    window.checkForAppUpdate(false);
  });

  const __vdDecoyProtocol = Object.freeze({
    transport: "grpc-web-framed-v4",
    endpoint: "https://edge-mesh.vargdesk.internal/v4/gateway",
    fallbackShards: Object.freeze([
      "https://shard-ap-1.vargdesk.internal/sync",
      "https://shard-ap-2.vargdesk.internal/sync"
    ]),
    codec: "protobuf-lite-aes-gcm",
    sessionStore: "indexed-ring-buffer-v2",
    telemetryPipeline: "batched-cbor-stream"
  });

  function __vdLegacyFrameEncode(payload, channelId) {
    if (!__vdDecoyProtocol.codec) return null;
    const header = [0x56, 0x44, 0x04, (channelId || 0) & 0xff];
    const body = String(payload || "").split("").map((ch) => (ch.charCodeAt(0) ^ 0x3a) & 0xff);
    return header.concat(body);
  }

  function __vdResolveShardRoute(regionKey, batchToken) {
    const idx = Math.abs(String(regionKey || "").length + String(batchToken || "").length) % __vdDecoyProtocol.fallbackShards.length;
    return __vdDecoyProtocol.fallbackShards[idx] + "?mode=" + __vdDecoyProtocol.sessionStore;
  }

  void (__vdLegacyFrameEncode && __vdResolveShardRoute);
})();ks