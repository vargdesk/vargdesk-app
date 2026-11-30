```javascript
(function () {
  "use strict";

  const API_BASE_URL =
    window.location.protocol === "http:" && (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost") && !/Android/i.test(navigator.userAgent || "")
      ? "http://localhost:4000"
      : "https://vargdesk-server.onrender.com";

  const APK_DOWNLOAD_URL = "https://github.com/vargdesk/vargdesk-app/releases/latest/download/vargdesk.apk";
  const APP_BUILD_NUMBER = 0;
  const GUIDE_VIDEO_URL = "https://github.com/vargdesk/vargdesk-app/releases/latest/download/vargdesk-guide.mp4";
  const RATE_LIMIT_MAX = 100;
  const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
  const FEEDBACK_RL_MAX = 3;
  const FEEDBACK_RL_COOLDOWN_MS = 60 * 1000;
  const ICE_SERVERS = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }];

  const LEGAL_POLICY_HTML = `
    <p><strong>1. DPDP Act 2023 &amp; DPDP Rules 2025:</strong> VargDesk collects only your name, contact, batch, attendance, and assignment records solely for classroom operations.</p>
    <p><strong>2. Zero-Storage Notebook Photos:</strong> Photos uploaded for descriptive assignments stay in your active browser session only and are never saved in any permanent database.</p>
    <p><strong>3. Silent Focus &amp; Attendance:</strong> During live class, tab switches or split-screen exits are logged silently for the teacher's attendance report.</p>
    <p><strong>4. Under-18 Guardian Consent:</strong> Students under 18 years require verifiable Parent or Guardian details during registration.</p>
    <p><strong>5. Security, Retention &amp; Breach Notice:</strong> Access logs follow minimum 1-year retention (Rule 6(1)(e)) and any personal data breach is reportable within 72 hours (Rule 7).</p>
    <p><strong>6. Your Rights &amp; Grievance Officer:</strong> You can export your data (JSON) or withdraw consent and delete your account data anytime from Settings → Privacy &amp; Legal, or contact <strong>grievance@vargdesk.app</strong> (resolved within 90 days per Rule 14(3)).</p>
  `;

  const LEGAL_DICTATION_TEXT =
    "Welcome to VargDesk. Under India's Digital Personal Data Protection Act, 2023, " +
    "your name, contact, batch, attendance, and assignment records are used solely for classroom operations. " +
    "Notebook photos submitted in descriptive assignments stay in your active session only and are not stored in any permanent database. " +
    "Students under 18 require parent or guardian consent. " +
    "You may export or delete your data anytime from Settings, or contact our Grievance Officer at grievance@vargdesk.app.";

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
              <span>Download VargDesk APK</span>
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
    return;
  }

  function injectAuthStyles() {
    if (document.getElementById("vargdesk-auth-redesign-css")) return;
    const style = document.createElement("style");
    style.id = "vargdesk-auth-redesign-css";
    style.textContent = `
      .vd-auth-shell {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        background: radial-gradient(circle at 18% 20%, rgba(44, 74, 110, 0.14), transparent 45%),
                    radial-gradient(circle at 85% 80%, rgba(197, 139, 42, 0.08), transparent 40%);
      }
      .vd-auth-card {
        width: 100%;
        max-width: 820px;
        display: grid;
        grid-template-columns: 0.72fr 1.28fr;
        border-radius: 18px;
        overflow: hidden;
        background: var(--bg-card);
        border: 1px solid var(--border);
        box-shadow: 0 20px 54px rgba(0, 0, 0, 0.22);
      }
      .vd-auth-brand {
        padding: 28px 24px;
        background: linear-gradient(160deg, #213752 0%, #131E2D 100%);
        color: #FFFFFF;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        gap: 12px;
        border-right: 1px solid rgba(255, 255, 255, 0.08);
      }
      .vd-auth-logo-box {
        width: 64px;
        height: 64px;
        border-radius: 16px;
        background: #FFFFFF;
        padding: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.24);
      }
      .vd-auth-logo-box img {
        width: 44px;
        height: 44px;
        object-fit: contain;
      }
      .vd-auth-domain-tag {
        font-size: 11.5px;
        color: rgba(255, 255, 255, 0.8);
        background: rgba(255, 255, 255, 0.10);
        border: 1px solid rgba(255, 255, 255, 0.14);
        padding: 4px 12px;
        border-radius: 999px;
      }
      .vd-auth-form-panel {
        padding: 22px 28px;
        display: grid;
        gap: 10px;
        align-content: center;
      }
      .vd-auth-tabs {
        display: flex;
        gap: 20px;
        border-bottom: 1px solid var(--border);
      }
      .vd-auth-tab {
        background: transparent;
        color: var(--muted);
        border: none;
        padding: 6px 2px 8px;
        font-size: 13.5px;
        font-weight: 600;
        border-bottom: 2px solid transparent;
        border-radius: 0;
        cursor: pointer;
      }
      .vd-auth-tab.active {
        color: var(--text);
        border-bottom-color: var(--primary);
      }
      body.dark .vd-auth-tab.active {
        border-bottom-color: #7BA8DB;
      }
      .vd-inline-seg {
        display: inline-flex;
        background: var(--bg-page);
        border: 1px solid var(--border);
        border-radius: 7px;
        padding: 2px;
        gap: 2px;
      }
      .vd-inline-seg button {
        background: transparent;
        color: var(--muted);
        border: none;
        padding: 2px 8px;
        font-size: 11px;
        font-weight: 600;
        border-radius: 5px;
        cursor: pointer;
      }
      .vd-inline-seg button.active {
        background: var(--primary);
        color: #FFFFFF;
      }
      .vd-role-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
      .vd-role-chip {
        padding: 7px 10px;
        border-radius: 8px;
        border: 1px solid var(--border);
        background: var(--bg-page);
        color: var(--muted);
        font-size: 12.5px;
        font-weight: 600;
        cursor: pointer;
      }
      .vd-role-chip.active {
        border-color: var(--primary);
        background: rgba(44, 74, 110, 0.14);
        color: var(--text);
      }
      body.dark .vd-role-chip.active {
        border-color: #7BA8DB;
        background: rgba(123, 168, 219, 0.14);
      }
      .vd-two-col {
        display: grid;
        grid-template-columns: 0.85fr 1.15fr;
        gap: 10px;
      }
      .vd-auth-form-panel .form-group {
        gap: 4px;
      }
      .vd-auth-form-panel input {
        height: 36px;
        border-radius: 8px;
        font-size: 13px;
        padding: 6px 10px;
      }
      .vd-auth-form-panel input:focus {
        outline: none;
        border-color: var(--primary);
        box-shadow: 0 0 0 3px rgba(44, 74, 110, 0.18);
      }
      .vd-auth-form-panel input:-webkit-autofill,
      .vd-auth-form-panel input:-webkit-autofill:hover,
      .vd-auth-form-panel input:-webkit-autofill:focus {
        -webkit-box-shadow: 0 0 0 1000px var(--bg-page) inset !important;
        -webkit-text-fill-color: var(--text) !important;
        caret-color: var(--text);
        transition: background-color 5000s ease-in-out 0s;
      }
      .vd-auth-label-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      body.dark .vd-auth-form-panel .auth-link-btn {
        color: #7BA8DB;
      }
      .vd-auth-submit {
        width: 100%;
        height: 38px;
        border-radius: 9px;
        font-size: 13.5px;
        font-weight: 600;
      }
      @media (max-width: 720px) {
        .vd-auth-card {
          grid-template-columns: 1fr;
          max-width: 430px;
        }
        .vd-auth-brand {
          padding: 18px;
        }
        .vd-two-col {
          grid-template-columns: 1fr;
        }
        .vd-auth-form-panel {
          padding: 20px;
        }
      }
    `;
    document.head.appendChild(style);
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

  async function apiFetch(path, options) {
    const opts = Object.assign({ method: "GET" }, options || {});
    opts.headers = Object.assign({ "Content-Type": "application/json", "x-device-id": getDeviceId() }, opts.headers || {});
    const res = await fetch(`${API_BASE_URL}${path}`, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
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
      capacity: 50,
      camFacingMode: "environment",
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

  let state = loadState();
  state.live.students = [];
  window.state = state;

  let captchaCode = "";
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
  const peerConnections = new Map();
  let remoteWbHandler = null;
  let mediaRecorder = null;
  let recordedChunks = [];
  let recSessionId = null;
  let recChunkSeq = 0;

  /* ---- Recording storage: real video files live in IndexedDB (localStorage cannot hold video) ---- */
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
    rid-template-columns: 0.72fr 1.28fr;
        border-radius: 18px;
        overflow: hidden;
        background: var(--bg-card);
        border: 1px solid var(--border);
        box-shadow: 0 20px 54px rgba(0, 0, 0, 0.22);
      }
      .vd-auth-brand {
        padding: 28px 24px;
        background: linear-gradient(160deg, #213752 0%, #131E2D 100%);
        color: #FFFFFF;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        gap: 12px;
        border-right: 1px solid rgba(255, 255, 255, 0.08);
      }
      .vd-auth-logo-box {
        width: 64px;
        height: 64px;
        border-radius: 16px;
        background: #FFFFFF;
        padding: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.24);
      }
      .vd-auth-logo-box img {
        width: 44px;
        height: 44px;
        object-fit: contain;
      }
      .vd-auth-domain-tag {
        font-size: 11.5px;
        color: rgba(255, 255, 255, 0.8);
        background: rgba(255, 255, 255, 0.10);
        border: 1px solid rgba(255, 255, 255, 0.14);
        padding: 4px 12px;
        border-radius: 999px;
      }
      .vd-auth-form-panel {
        padding: 22px 28px;
        display: grid;
        gap: 10px;
        align-content: center;
      }
      .vd-auth-tabs {
        display: flex;
        gap: 20px;
        border-bottom: 1px solid var(--border);
      }
      .vd-auth-tab {
        background: transparent;
        color: var(--muted);
        border: none;
        padding: 6px 2px 8px;
        font-size: 13.5px;
        font-weight: 600;
        border-bottom: 2px solid transparent;
        border-radius: 0;
        cursor: pointer;
      }
      .vd-auth-tab.active {
        color: var(--text);
        border-bottom-color: var(--primary);
      }
      body.dark .vd-auth-tab.active {
        border-bottom-color: #7BA8DB;
      }
      .vd-inline-seg {
        display: inline-flex;
        background: var(--bg-page);
        border: 1px solid var(--border);
        border-radius: 7px;
        padding: 2px;
        gap: 2px;
      }
      .vd-inline-seg button {
        background: transparent;
        color: var(--muted);
        border: none;
        padding: 2px 8px;
        font-size: 11px;
        font-weight: 600;
        border-radius: 5px;
        cursor: pointer;
      }
      .vd-inline-seg button.active {
        background: var(--primary);
        color: #FFFFFF;
      }
      .vd-role-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
      .vd-role-chip {
        padding: 7px 10px;
        border-radius: 8px;
        border: 1px solid var(--border);
        background: var(--bg-page);
        color: var(--muted);
        font-size: 12.5px;
        font-weight: 600;
        cursor: pointer;
      }
      .vd-role-chip.active {
        border-color: var(--primary);
        background: rgba(44, 74, 110, 0.14);
        color: var(--text);
      }
      body.dark .vd-role-chip.active {
        border-color: #7BA8DB;
        background: rgba(123, 168, 219, 0.14);
      }
      .vd-two-col {
        display: grid;
        grid-template-columns: 0.85fr 1.15fr;
        gap: 10px;
      }
      .vd-auth-form-panel .form-group {
        gap: 4px;
      }
      .vd-auth-form-panel input {
        height: 36px;
        border-radius: 8px;
        font-size: 13px;
        padding: 6px 10px;
      }
      .vd-auth-form-panel input:focus {
        outline: none;
        border-color: var(--primary);
        box-shadow: 0 0 0 3px rgba(44, 74, 110, 0.18);
      }
      .vd-auth-form-panel input:-webkit-autofill,
      .vd-auth-form-panel input:-webkit-autofill:hover,
      .vd-auth-form-panel input:-webkit-autofill:focus {
        -webkit-box-shadow: 0 0 0 1000px var(--bg-page) inset !important;
        -webkit-text-fill-color: var(--text) !important;
        caret-color: var(--text);
        transition: background-color 5000s ease-in-out 0s;
      }
      .vd-auth-label-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      body.dark .vd-auth-form-panel .auth-link-btn {
        color: #7BA8DB;
      }
      .vd-auth-submit {
        width: 100%;
        height: 38px;
        border-radius: 9px;
        font-size: 13.5px;
        font-weight: 600;
      }
      @media (max-width: 720px) {
        .vd-auth-card {
          grid-template-columns: 1fr;
          max-width: 430px;
        }
        .vd-auth-brand {
          padding: 18px;
        }
        .vd-two-col {
          grid-template-columns: 1fr;
        }
        .vd-auth-form-panel {
          padding: 20px;
        }
      }
    `;
    document.head.appendChild(style);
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

  async function apiFetch(path, options) {
    const opts = Object.assign({ method: "GET" }, options || {});
    opts.headers = Object.assign({ "Content-Type": "application/json", "x-device-id": getDeviceId() }, opts.headers || {});
    const res = await fetch(`${API_BASE_URL}${path}`, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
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
      capacity: 50,
      camFacingMode: "environment",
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

  let state = loadState();
  state.live.students = [];
  window.state = state;

  let captchaCode = "";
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
  const peerConnections = new Map();
  let remoteWbHandler = null;
  let mediaRecorder = null;
  let recordedChunks = [];
  let recSessionId = null;
  let recChunkSeq = 0;

  /* ---- Recording storage: real video files live in IndexedDB (localStorage cannot hold video) ---- */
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
      // Storage blocked or full: never lose the class, hand the file to the teacher right now.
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

  // If the app was closed/reloaded/crashed in the middle of a recording, rebuild it from the saved chunks.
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
        const merged = Object.assign({}, DEFAULT_STATE, parsed);
        merged.live = Object.assign({}, DEFAULT_STATE.live, parsed.live || {}, { students: [] });
        return merged;
      }
    } catch (e) { }
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }

  function saveState() {
    try { localStorage.setItem("vargdesk_ui_state_v1", JSON.stringify(state)); } catch (e) { }
  }

  function runTransition(fn, ev, toDark, reverse) {
    if (state.nanoEnabled !== false && typeof window.triggerNano === "function") {
      window.triggerNano(ev || null, fn, Boolean(toDark), Boolean(reverse));
    } else {
      fn();
    }
  }

  function showIntroSplash(onDone) {
    const splash = document.createElement("div");
    splash.id = "vargdesk-intro-splash";
    const bg = state.dark ? "#121519" : "#F6F4EF";
    const text = state.dark ? "#E8EAE6" : "#1F2421";
    const muted = state.dark ? "#9CA3AF" : "#5E6560";
    const primary = state.accentColor || "#2C4A6E";

    splash.style.cssText = `
      position:fixed;inset:0;z-index:9998;background:${bg};color:${text};
      display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;
      transition:opacity 0.35s ease, transform 0.35s ease;
    `;
    splash.innerHTML = `
      <div style="width:76px;height:76px;border-radius:20px;background:#FFFFFF;padding:12px;box-shadow:0 12px 30px rgba(0,0,0,0.12);display:flex;align-items:center;justify-content:center;animation:vargSplashPop 0.55s ease;">
        <img src="logo.png" alt="VargDesk" style="width:52px;height:52px;object-fit:contain;" />
      </div>
      <div style="font-size:24px;font-weight:700;letter-spacing:-0.02em;color:${primary};">VargDesk</div>
      <div style="font-size:12.5px;color:${muted};">Online Classroom &amp; Attendance</div>
      <div style="width:160px;height:4px;background:rgba(128,128,128,0.2);border-radius:999px;overflow:hidden;margin-top:6px;">
        <div id="vargdesk-splash-bar" style="width:0%;height:100%;background:${primary};border-radius:999px;transition:width 1.15s cubic-bezier(0.22,1,0.36,1);"></div>
      </div>
      <style>
        @keyframes vargSplashPop {
          0% { opacity:0; transform:scale(0.84) translateY(8px); }
          100% { opacity:1; transform:scale(1) translateY(0); }
        }
      </style>
    `;
    document.body.appendChild(splash);

    requestAnimationFrame(() => {
      const bar = document.getElementById("vargdesk-splash-bar");
      if (bar) bar.style.width = "100%";
    });

    setTimeout(() => {
      if (onDone) onDone();
      splash.style.opacity = "0";
      splash.style.transform = "scale(1.02)";
      setTimeout(() => splash.remove(), 360);
    }, 1250);
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add("hidden"), 4000);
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
    const initials = (state.user.name || "U").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
    const avatarEl = document.getElementById("header-user-avatar");
    if (avatarEl) avatarEl.textContent = initials;
    const coachEl = document.getElementById("header-coaching");
    if (coachEl) coachEl.textContent = isAdmin ? "Admin Control" : state.coachingName;

    const navRec = document.getElementById("nav-btn-recordings");
    const navAtt = document.getElementById("nav-btn-attendance");
    if (navRec) navRec.classList.toggle("hidden", isAdmin);
    if (navAtt) navAtt.classList.toggle("hidden", state.user.role !== "teacher");
  }

  function setActiveDock(id) {
    document.querySelectorAll(".dock-nav-item").forEach((b) => b.classList.remove("active"));
    const target = document.getElementById(id);
    if (target) target.classList.add("active");
  }

  function showOnlyScreen(screenId) {
    ["screen-auth", "screen-home", "screen-batch", "screen-recordings", "screen-settings"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle("hidden", id !== screenId);
    });
  }

  async function syncFromBackend() {
    try {
      const [bRes, aRes, attRes, fbRes] = await Promise.all([
        apiFetch("/api/batches"),
        apiFetch("/api/assignments"),
        apiFetch("/api/attendance"),
        apiFetch("/api/feedback")
      ]);
      const colors = ["#2C4A6E", "#3B5B78", "#C58B2A", "#B04A3A"];
      state.batches = (bRes.batches || []).map((b, i) =>
        Object.assign({ color: colors[i % colors.length], join_code: b.join_code || DEFAULT_CODES[b.id] || String(b.id).toUpperCase() }, b)
      );
      if (state.batches.length && !state.batches.some((b) => b.id === state.selectedBatchId)) {
        state.selectedBatchId = state.batches[0].id;
      }
      state.assignments = aRes.assignments || [];
      state.attendanceLogs = attRes.logs || [];
      state.feedbackList = fbRes.feedback || [];
      saveState();
    } catch (e) { }
    await syncRecordings();
  }

  let signupRole = "student";
  let loginRole = "student";
  let contactChannel = "email";

  function drawCaptcha() {
    const canvas = document.getElementById("auth-captcha-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    captchaCode = "";
    for (let i = 0; i < 5; i++) captchaCode += chars.charAt(Math.floor(Math.random() * chars.length));

    const isDark = Boolean(state.dark);
    ctx.fillStyle = isDark ? "#1B212A" : "#F4F1EA";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = i % 2 === 0 ? "#C58B2A" : (isDark ? "#7BA8DB" : "#2C4A6E");
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.moveTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.lineTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.font = "bold 18px monospace";
    ctx.textBaseline = "middle";
    for (let i = 0; i < captchaCode.length; i++) {
      ctx.save();
      ctx.translate(15 + i * 24, 19);
      ctx.rotate((Math.random() - 0.5) * 0.35);
      ctx.fillStyle = isDark ? "#E8EAE6" : "#1F2421";
      ctx.fillText(captchaCode[i], 0, 0);
      ctx.restore();
    }
  }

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

  function renderAuthScreen() {
    injectAuthStyles();
    updateHeader();
    showOnlyScreen("screen-auth");
    const el = document.getElementById("screen-auth");
    if (!el) return;

    const isSignup = state.authMode === "signup";
    const isForgot = state.authMode === "forgot";

    el.innerHTML = `
      <div class="vd-auth-shell">
        <div class="vd-auth-card">
          <div class="vd-auth-brand">
            <div class="vd-auth-logo-box">
              <img src="logo.png" alt="VargDesk" />
            </div>
            <div style="font-size:22px;font-weight:700;letter-spacing:-0.01em;">VargDesk</div>
            <span class="vd-auth-domain-tag">vargdesk.app</span>
          </div>

          <form id="vargdesk-auth-form" class="vd-auth-form-panel" autocomplete="off">
            <h2 style="font-size:19px;font-weight:700;letter-spacing:-0.01em;margin:0;">
              ${isForgot ? "Reset your password" : isSignup ? "Create your account" : "Sign in to VargDesk"}
            </h2>

            ${!isForgot ? `
              <div class="vd-auth-tabs">
                <button type="button" class="vd-auth-tab ${!isSignup ? "active" : ""}" id="auth-tab-login">Sign In</button>
                <button type="button" class="vd-auth-tab ${isSignup ? "active" : ""}" id="auth-tab-signup">Sign Up</button>
              </div>
            ` : `
              <button type="button" class="btn-outline btn-sm" id="btn-back-login" style="width:fit-content;">&larr; Back to Sign In</button>
            `}

            ${isSignup ? `
              <div class="vd-role-row">
                <button type="button" class="vd-role-chip ${signupRole === "student" ? "active" : ""}" data-srole="student">Student</button>
                <button type="button" class="vd-role-chip ${signupRole === "teacher" ? "active" : ""}" data-srole="teacher">Teacher</button>
              </div>
              <div class="form-group">
                <label>Full Name</label>
                <input id="auth-name" type="text" required placeholder="e.g. Aarav Sharma" />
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
              <div class="vd-auth-label-row">
                <label>Email Address</label>
              </div>
              <div style="display:flex;gap:8px;">
                <input id="auth-identifier" type="email" required placeholder="name@gmail.com" />
                <button type="button" class="btn-outline btn-sm" id="btn-send-otp" style="white-space:nowrap;height:36px;">Send OTP</button>
              </div>
            </div>

            <div class="vd-two-col">
              <div class="form-group">
                <label>OTP Code</label>
                <input id="auth-otp" type="text" maxlength="6" placeholder="6-digit OTP" />
              </div>
              ${isForgot
        ? renderPasswordField("auth-password", "New Password", "Min 6 chars", false)
        : renderPasswordField("auth-password", "Password", "Enter password", !isSignup)}
            </div>

            ${!isForgot ? `
              <div class="captcha-row">
                <canvas id="auth-captcha-canvas" class="captcha-canvas" width="136" height="36" style="border-radius:8px;border:1px solid var(--border);"></canvas>
                <button type="button" class="captcha-refresh-btn" id="btn-captcha-refresh" title="Refresh Captcha" style="height:36px;border-radius:8px;">&#8635;</button>
                <input id="auth-captcha-input" type="text" required placeholder="Code" style="text-transform:uppercase;" />
              </div>

              <label class="auth-check-row">
                <input id="auth-terms-check" type="checkbox" ${state.legalAccepted ? "checked" : ""} />
                <span>I agree to the <button type="button" class="auth-link-btn" id="btn-open-legal">Terms &amp; DPDP Privacy Policy</button></span>
              </label>
            ` : ""}

            <button type="submit" class="btn-primary vd-auth-submit">
              ${isForgot ? "Reset Password" : isSignup ? "Create Account" : "Sign In"}
            </button>

            <div style="text-align:center;padding-top:2px;">
              <button type="button" class="auth-link-btn" id="btn-watch-guide-auth" style="font-size:12px;">
                Watch App Overview &amp; APK Install Guide
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    drawCaptcha();

    document.getElementById("auth-tab-login")?.addEventListener("click", () => { state.authMode = "login"; renderAuthScreen(); });
    document.getElementById("auth-tab-signup")?.addEventListener("click", () => { state.authMode = "signup"; renderAuthScreen(); });
    document.getElementById("btn-back-login")?.addEventListener("click", () => { state.authMode = "login"; renderAuthScreen(); });
    document.getElementById("btn-forgot-pass")?.addEventListener("click", () => { state.authMode = "forgot"; renderAuthScreen(); });
    document.getElementById("btn-captcha-refresh")?.addEventListener("click", drawCaptcha);
    document.getElementById("btn-open-legal")?.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); openLegalModal(); });
    document.getElementById("btn-watch-guide-auth")?.addEventListener("click", () => window.openVideoGuide());

    document.querySelectorAll("[data-srole]").forEach((b) => { b.onclick = () => { signupRole = b.getAttribute("data-srole"); renderAuthScreen(); }; });
    document.querySelectorAll("[data-lrole]").forEach((b) => { b.onclick = () => { loginRole = b.getAttribute("data-lrole"); renderAuthScreen(); }; });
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

    document.getElementById("btn-send-otp").onclick = async () => {
      if (!checkRateLimit("sending OTP")) return;
      const identifier = (document.getElementById("auth-identifier")?.value || "").trim();
      if (!identifier) { showToast("Enter your email address first."); return; }
      try {
        const res = await apiFetch("/api/auth/send-otp", {
          method: "POST",
          body: JSON.stringify({ identifier, channel: contactChannel, purpose: state.authMode })
        });
        showToast(res.devOtp ? `OTP sent (Test OTP: ${res.devOtp})` : "OTP sent.");
      } catch (err) {
        showToast(err.message);
      }
    };

    document.getElementById("vargdesk-auth-form").onsubmit = async (e) => {
      e.preventDefault();
      if (!checkRateLimit("authenticating")) return;

      const identifier = (document.getElementById("auth-identifier")?.value || "").trim();
      const password = document.getElementById("auth-password")?.value || "";
      const otp = (document.getElementById("auth-otp")?.value || "").trim();

      if (state.authMode === "forgot") {
        try {
          await apiFetch("/api/auth/reset-password", {
            method: "POST",
            body: JSON.stringify({ identifier, otp, newPassword: password })
          });
          showToast("Password reset! Please sign in.");
          state.authMode = "login";
          renderAuthScreen();
        } catch (err) {
          showToast(err.message);
        }
        return;
      }

      const cap = (document.getElementById("auth-captcha-input")?.value || "").trim().toUpperCase();
      if (cap !== captchaCode) {
        showToast("Incorrect CAPTCHA code.");
        drawCaptcha();
        return;
      }

      const proceedAuth = async () => {
        try {
          if (state.authMode === "login") {
            if (contactChannel === "email") {
              try {
                const adminRes = await apiFetch("/api/admin/login", {
                  method: "POST",
                  body: JSON.stringify({ email: identifier.toLowerCase(), password })
                });
                if (adminRes && adminRes.ok) {
                  state.user = adminRes.user;
                  saveState();
                  await syncFromBackend();
                  goHome();
                  return;
                }
              } catch (adminErr) {
                if (/failed to fetch|network|configured|rate limit/i.test(adminErr.message || "")) {
                  showToast(adminErr.message);
                  return;
                }
              }
            }

            if (!otp) { showToast("Please enter your 6-digit OTP (or check Admin email/password)."); return; }
            const res = await apiFetch("/api/auth/login", {
              method: "POST",
              body: JSON.stringify({ identifier, password, otp })
            });
            state.user = res.user;
            if (signupRole === "teacher") state.needsCoachingSetup = true;
            saveState();
            await syncFromBackend();
            goHome();
            if (signupRole === "teacher") openCoachingSetupModal();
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
                otp
              })
            });
            state.user = res.user;
            saveState();
            await syncFromBackend();
            goHome();
          }
        } catch (err) {
          showToast(err.message);
        }
      };

      const termsChecked = document.getElementById("auth-terms-check")?.checked;
      if (!state.legalAccepted || !termsChecked) {
        openLegalModal(proceedAuth);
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
      if (state.user?.role === "teacher" && state.needsCoachingSetup) openCoachingSetupModal();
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

  window.joinBatchByCode = async function () {
    if (!checkRateLimit("joining batch")) return;
    const input = document.getElementById("join-batch-code-input");
    const code = (input?.value || "").trim().toUpperCase();
    if (!code) { showToast("Enter a Batch ID first."); return; }
    await syncFromBackend();
    const found = state.batches.find(
      (b) => getBatchCode(b).toUpperCase() === code || String(b.id).toUpperCase() === code
    );
    if (!found) {
      showToast(`No batch found with ID "${code}".`);
      return;
    }
    try {
      await apiFetch("/api/batches/join", {
        method: "POST",
        body: JSON.stringify({ batchId: found.id, userId: state.user?.id, userName: state.user?.name })
      });
    } catch (e) { }
    if (state.user) state.user.batch_id = found.id;
    if (!Array.isArray(found.members)) found.members = [];
    if (state.user?.name && !found.members.some((m) => m.name === state.user.name)) {
      found.members.push({ id: state.user.id || Date.now(), name: state.user.name, role: state.user.role || "student" });
    }
    saveState();
    showToast(`Joined ${found.name}`);
    window.openBatch(found.id, "assignments");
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
      const rl = getRateLimitState();
      const totalStudents = state.batches.reduce((s, b) => s + (b.student_count || 0), 0);
      const minsLeft = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (Date.now() - rl.windowStart)) / 60000));
      el.innerHTML = `
        <div class="card banner">
          <div>
            <h2>Admin Control Center</h2>
            <p style="color:var(--muted);font-size:13px;">Device ID: <span class="mono-id">${escapeHtml(getDeviceId())}</span></p>
          </div>
          <button type="button" class="btn-primary" id="btn-reset-rl-admin">Reset Rate Limit</button>
        </div>

        <div class="stats-row">
          <div class="card stat-box"><div class="stat-label">Total Students</div><div class="stat-val">${totalStudents}</div></div>
          <div class="card stat-box"><div class="stat-label">Active Batches</div><div class="stat-val">${state.batches.length}</div></div>
          <div class="card stat-box"><div class="stat-label">User Reviews</div><div class="stat-val">${state.feedbackList.length}</div></div>
          <div class="card stat-box"><div class="stat-label">Rate Limit (15 min)</div><div class="stat-val">${rl.count} / ${RATE_LIMIT_MAX}</div><div style="font-size:11px;color:var(--muted);">Resets in ${minsLeft} min</div></div>
        </div>

        <div class="section-head">
          <h3>User Reviews &amp; Feedback (${state.feedbackList.length})</h3>
          <button type="button" class="btn-outline btn-sm" onclick="refreshAdminFeedback()">Refresh</button>
        </div>
        <div class="card">
          ${state.feedbackList.length === 0 ? `<div class="suggestion-card" style="color:var(--muted);">No reviews or feedback submitted yet.</div>` : state.feedbackList.map((f) => `
            <div class="suggestion-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
                <div>
                  <strong>${escapeHtml(f.sender_name || "User")}</strong>
                  <span style="font-size:11.5px;color:var(--muted);margin-left:8px;">${escapeHtml(formatReviewTime(f.created_at))}</span>
                </div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <span class="suggestion-type ${f.type === "bug" ? "type-bug" : "type-feature"}">${escapeHtml(f.type || "review")}</span>
                  <button type="button" class="btn-outline btn-sm" style="padding:3px 9px;font-size:11px;color:var(--brick);" onclick="deleteFeedback('${escapeHtml(f.id)}')">Delete</button>
                </div>
              </div>
              <p style="font-size:13px;color:var(--text);line-height:1.45;">${escapeHtml(f.message)}</p>
            </div>
          `).join("")}
        </div>
      `;
      const rstBtn = document.getElementById("btn-reset-rl-admin");
      if (rstBtn) {
        rstBtn.onclick = () => {
          localStorage.setItem("vargdesk_rl_window", JSON.stringify({ windowStart: Date.now(), count: 0, blockedCount: 0 }));
          showToast("Rate limit counter reset.");
          renderHomeContent();
        };
      }
      return;
    }

    const isTeacher = state.user.role === "teacher";
    el.innerHTML = `
      <div class="card banner">
        <div><h2>Live Classroom</h2></div>
        <button type="button" class="btn-primary" onclick="openLiveWindow(state.selectedBatchId, event)">
          ${isTeacher ? "Start Live Class" : "Join Live Class"}
        </button>
      </div>

      ${!isTeacher ? `
        <div class="card" style="padding:14px 18px;margin-bottom:20px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <strong style="font-size:13.5px;">Join Batch by ID:</strong>
          <input id="join-batch-code-input" type="text" placeholder="Enter Batch ID (e.g. VD-1201)" style="max-width:240px;text-transform:uppercase;" />
          <button type="button" class="btn-primary btn-sm" onclick="joinBatchByCode()">Join Batch</button>
        </div>
      ` : ""}

      <div class="section-head">
        <h3>Your Batches</h3>
        ${isTeacher ? `<button type="button" class="btn-primary btn-sm" onclick="openModal('modal-batch')">+ New Batch</button>` : ""}
      </div>

      <div class="batch-grid">
        ${state.batches.length === 0 ? `
          <div class="card" style="padding:24px;grid-column:1 / -1;text-align:center;color:var(--muted);">
            ${isTeacher ? "No batches yet. Click <strong>+ New Batch</strong> to create your first batch and generate a Batch ID." : "No batches available yet. Enter your teacher's Batch ID above to join."}
          </div>
        ` : state.batches.map((b) => {
      const code = getBatchCode(b);
      return `
            <div class="card batch-card" onclick="openBatch('${b.id}', 'assignments', event)">
              <div class="batch-strip" style="background:${b.color || "#2C4A6E"};"></div>
              <div class="batch-body">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <h4>${escapeHtml(b.name)}</h4>
                  <button type="button" class="id-badge mono-id" title="Click to copy Batch ID" onclick="copyBatchCode('${escapeHtml(code)}', event)" style="cursor:pointer;color:var(--primary);font-weight:700;">
                    ${escapeHtml(code)}
                  </button>
                </div>
                <p style="font-size:13px;color:var(--muted);">${escapeHtml(b.schedule)}</p>
                <div class="batch-meta">
                  <span>${b.student_count || 0} students</span>
                  <div style="display:flex;align-items:center;gap:10px;">
                    ${isTeacher ? `<button type="button" class="btn-outline btn-sm" style="padding:2px 8px;font-size:11px;color:var(--brick);" onclick="deleteBatch('${escapeHtml(b.id)}', event)">Delete</button>` : ""}
                    <span>Open Batch &rarr;</span>
                  </div>
                </div>
              </div>
            </div>
          `;
    }).join("")}
      </div>
    `;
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
          <button type="button" class="btn-primary btn-sm" onclick="openLiveWindow('${batch.id}', event)">${isTeacher ? "Start Live Class" : "Join Live Class"}</button>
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
        ? renderAttendanceSection()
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
      const ini = (m.name || "S").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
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

  function renderAttendanceSection() {
    const total = state.attendanceLogs.length;
    const distracted = state.attendanceLogs.filter((l) => l.status === "distracted").length;
    const present = total - distracted;
    return `
      <div class="stats-row">
        <div class="card stat-box"><div class="stat-label">Logged Students</div><div class="stat-val">${total}</div></div>
        <div class="card stat-box"><div class="stat-label">Attended</div><div class="stat-val">${present}</div></div>
        <div class="card stat-box"><div class="stat-label">Distracted</div><div class="stat-val">${distracted}</div></div>
      </div>
      <div class="card">
        ${total === 0 ? `<div class="att-row" style="color:var(--muted);">No attendance logs recorded yet.</div>` : state.attendanceLogs.map((l) => `
          <div class="att-row">
            <div class="att-grid">
              <strong>${escapeHtml(l.student_name)}</strong>
              <div class="timeline-track"><div class="timeline-seg" style="left:0%;width:${l.status === "distracted" ? "45%" : "100%"};"></div></div>
              <span class="status-pill ${l.status === "distracted" ? "status-absent" : "status-present"}">${l.status === "distracted" ? "Not Attended" : "Present"}</span>
              <span style="font-size:12px;color:var(--muted);">${escapeHtml(l.batch_name)}</span>
            </div>
            ${l.status === "distracted" ? `<div class="status-distracted">${escapeHtml(l.note || "Joined class but not attended — got distracted by another app")}</div>` : `<div class="att-log-detail">${escapeHtml(l.note || "Attended full class")}</div>`}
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
      color: "#2C4A6E"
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
    const initials = (state.user.name || "U").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
    const tab = state.settingsTab || "profile";
    const canDeleteAny = state.user.role === "admin" || state.user.role === "teacher";

    let panelHtml = "";

    if (tab === "appearance") {
      panelHtml = `
        <div class="card">
          <div class="setting-row">
            <div><strong>Dark Mode</strong><div style="font-size:12px;color:var(--muted);">Switch between Warm Stone &amp; Dark Slate</div></div>
            <div class="toggle-track ${state.dark ? "on" : ""}" onclick="toggleDarkMode()"><div class="toggle-thumb"></div></div>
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
            <div><strong>Grievance Officer</strong><div style="font-size:12px;color:var(--muted);">grievance@vargdesk.app · Resolution within 90 days (Rule 14(3))</div></div>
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
              <p style="font-size:12.5px;color:var(--muted);">Version 2.0 (Build #${APP_BUILD_NUMBER}) · Desktop Web &amp; Android APK</p>
            </div>
          </div>
          <p style="font-size:13px;color:var(--muted);">Built for focused live classes, inbuilt Jamboard whiteboard, 5-mode assignments, silent focus tracking, and DPDP Act 2023 compliance.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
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
          <div class="profile-avatar">${initials}</div>
          <div>
            <h3>${escapeHtml(state.user.name)}</h3>
            <p style="font-size:13px;color:var(--muted);">${escapeHtml(contactLabel)} · ${escapeHtml(roleLabel)}</p>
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
          <button type="button" class="settings-nav-btn ${tab === "profile" ? "active" : ""}" onclick="switchSettingsTab('profile', event)">Profile</button>
          <button type="button" class="settings-nav-btn ${tab === "appearance" ? "active" : ""}" onclick="switchSettingsTab('appearance', event)">Appearance</button>
          <button type="button" class="settings-nav-btn ${tab === "privacy" ? "active" : ""}" onclick="switchSettingsTab('privacy', event)">Privacy &amp; Legal</button>
          <button type="button" class="settings-nav-btn ${tab === "feedback" ? "active" : ""}" onclick="switchSettingsTab('feedback', event)">Feedback</button>
          <button type="button" class="settings-nav-btn ${tab === "about" ? "active" : ""}" onclick="switchSettingsTab('about', event)">About</button>
        </div>

        <div class="settings-panel">
          ${panelHtml}
        </div>
      </div>
    `;
  }

  window.switchSettingsTab = function (tab, ev) { state.settingsTab = tab; profilePassBoxOpen = false; profileVerifiedPass = ""; runTransition(renderSettingsContent, ev, false, false); };
  window.updateCoachingName = function (v) { state.coachingName = v || "VargDesk"; saveState(); updateHeader(); showToast("Coaching name updated."); };
  window.toggleDarkMode = function () { state.dark = !state.dark; saveState(); applyTheme(); renderSettingsContent(); };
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
    sessionPhotoUrls.forEach((u) => URL.revokeObjectURL(u));
    sessionPhotoUrls = [];
    profilePassBoxOpen = false;
    profileVerifiedPass = "";
    state.user = null;
    state.legalAccepted = false;
    state.live.open = false;
    saveState();
    renderAuthScreen();
  };

  function loadSocketIoScript() {
    return new Promise((resolve, reject) => {
      if (window.io) return resolve(window.io);
      const s = document.createElement("script");
      s.src = `${API_BASE_URL}/socket.io/socket.io.js`;
      s.onload = () => resolve(window.io);
      s.onerror = () => reject(new Error("Could not load live server socket."));
      document.head.appendChild(s);
    });
  }

  async function startLocalMedia() {
    try {
      if (localStream) localStream.getTracks().forEach((t) => t.stop());
      localStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: state.live.camFacingMode || "environment" } },
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      localStream.getAudioTracks().forEach((t) => (t.enabled = state.live.mic !== false));
      localStream.getVideoTracks().forEach((t) => (t.enabled = state.live.cam !== false));
      replaceOutgoingVideoTrack(localStream.getVideoTracks()[0]);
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

  async function startStudentAudio() {
    try {
      if (localStream) localStream.getTracks().forEach((t) => t.stop());
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      localStream.getAudioTracks().forEach((t) => (t.enabled = state.live.mic !== false));
    } catch (e) { }
  }

  function replaceOutgoingVideoTrack(newTrack) {
    if (!newTrack) return;
    peerConnections.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track && s.track.kind === "video");
      if (sender) sender.replaceTrack(newTrack);
    });
  }

  function showUnmuteButton(vid) {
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
      vid.muted = false;
      vid.volume = 1;
      vid.play().catch(() => { });
      btn.classList.add("hidden");
    };
  }

  function attachVideoStream() {
    const vid = document.getElementById("live-stage-video");
    if (!vid) return;
    if (state.live.sharing && screenStream) {
      vid.srcObject = screenStream;
      vid.muted = true;
      vid.play().catch(() => { });
    } else if (state.user?.role === "teacher" && localStream) {
      vid.srcObject = localStream;
      vid.muted = true;
      vid.play().catch(() => { });
    } else if (remoteStream) {
      vid.srcObject = remoteStream;
      vid.muted = false;
      vid.volume = 1;
      vid.play().then(() => {
        document.getElementById("vd-unmute-btn")?.classList.add("hidden");
      }).catch(() => {
        vid.muted = true;
        vid.play().catch(() => { });
        showUnmuteButton(vid);
      });
    }
  }

  function updateShareButtonUI() {
    const btn = document.getElementById("dock-share");
    if (!btn) return;
    btn.classList.toggle("is-active", state.live.sharing);
    const label = btn.querySelector("span");
    if (label) label.textContent = state.live.sharing ? "Stop Screen Share" : "Share";
  }

  async function connectLiveSocket() {
    try {
      const ioClient = await loadSocketIoScript();
      if (socket) socket.disconnect();
      socket = ioClient(API_BASE_URL, { transports: ["websocket", "polling"] });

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
            if (res && res.peers) {
              state.live.students = res.peers.filter((p) => p.role !== "teacher").map((p) => ({ id: p.socketId, name: p.userName, raised: false }));
              renderLiveRoster();
              if (state.user?.role === "teacher") {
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
        if (role !== "teacher" && !state.live.students.some((s) => s.id === socketId)) {
          state.live.students.push({ id: socketId, name: userName, raised: false });
          renderLiveRoster();
        }
        if (state.user?.role === "teacher") {
          await sendOfferToPeer(socketId);
        }
      });

      socket.on("webrtc-signal", async ({ from, signal }) => {
        let pc = peerConnections.get(from) || createPeerConnection(from);
        if (signal.type === "offer") {
          if (state.user?.role !== "teacher" && localStream) {
            const senders = pc.getSenders();
            localStream.getAudioTracks().forEach((t) => {
              if (!senders.some((s) => s.track === t)) pc.addTrack(t, localStream);
            });
          }
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          if (pc._iceQueue && pc._iceQueue.length) {
            for (const c of pc._iceQueue) { try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (e) { } }
            pc._iceQueue = [];
          }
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
        if (payload.type === "chat-toggle") {
          state.live.chatEnabled = Boolean(payload.enabled);
          renderLiveChat();
          showToast(state.live.chatEnabled ? "Chat enabled by teacher." : "Chat disabled by teacher.");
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
        state.live.students = state.live.students.filter((s) => s.id !== socketId);
        renderLiveRoster();
      });
    } catch (err) {
      showToast(err.message);
    }
  }

  async function sendOfferToPeer(socketId) {
    const activeStream = state.live.sharing && screenStream ? screenStream : localStream;
    if (!activeStream || !socket) return;
    const oldPc = peerConnections.get(socketId);
    if (oldPc) { oldPc.close(); peerConnections.delete(socketId); }
    const pc = createPeerConnection(socketId);
    activeStream.getTracks().forEach((track) => pc.addTrack(track, activeStream));
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit("webrtc-signal", { to: socketId, signal: { type: "offer", sdp: offer } });
  }

  function createPeerConnection(targetSocketId) {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pc._iceQueue = [];
    peerConnections.set(targetSocketId, pc);

    pc.onicecandidate = (e) => {
      if (e.candidate && socket) {
        socket.emit("webrtc-signal", { to: targetSocketId, signal: { candidate: e.candidate } });
      }
    };

    pc.ontrack = (e) => {
      if (state.user?.role === "teacher") {
        let aud = document.getElementById("remote-audio-" + targetSocketId);
        if (!aud) {
          aud = document.createElement("audio");
          aud.id = "remote-audio-" + targetSocketId;
          aud.autoplay = true;
          aud.playsInline = true;
          document.body.appendChild(aud);
        }
        aud.srcObject = (e.streams && e.streams[0]) ? e.streams[0] : new MediaStream([e.track]);
        aud.play().catch(() => { });
        return;
      }
      if (e.streams && e.streams[0]) {
        remoteStream = e.streams[0];
      } else {
        if (!remoteStream) remoteStream = new MediaStream();
        remoteStream.addTrack(e.track);
      }
      attachVideoStream();
    };
    return pc;
  }

  function bindSilentFocusObserver() {
    if (focusBound) return;
    focusBound = true;
    const logDistraction = async () => {
      if (!state.user || state.user.role !== "student" || !state.live.open) return;
      const t = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      distractionEvents.push(t);
      const note = `Joined class but not attended — got distracted by another app (${distractionEvents.join(", ")})`;
      try {
        await apiFetch("/api/attendance", {
          method: "POST",
          body: JSON.stringify({
            id: "att_" + (state.user.id || state.user.email || state.user.phone),
            student_name: state.user.name,
            batch_name: state.selectedBatchId,
            status: "distracted",
            note
          })
        });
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
    if (batchId) state.selectedBatchId = batchId;
    state.live.open = true;
    state.live.students = [];
    state.live.chatMessages = [];
    state.live.unreadChat = 0;
    state.live.chatEnabled = true;
    state.live.sidebarTab = "students";
    const activeBatch = state.batches.find((b) => b.id === state.selectedBatchId) || state.batches[0];
    const code = activeBatch ? getBatchCode(activeBatch) : "OPEN";

    runTransition(async () => {
      document.getElementById("live-window")?.classList.remove("hidden");
      const urlEl = document.getElementById("live-url");
      const dockCodeEl = document.getElementById("dock-batch-code");
      if (urlEl) urlEl.textContent = `vargdesk.app/live/${code}`;
      if (dockCodeEl) dockCodeEl.textContent = code;

      const isTeacher = state.user?.role === "teacher";
      document.getElementById("teacher-stage-actions")?.classList.toggle("hidden", !isTeacher);
      document.getElementById("teacher-dock-group")?.classList.toggle("hidden", !isTeacher);
      document.getElementById("dock-end")?.classList.toggle("hidden", !isTeacher);
      document.getElementById("dock-leave")?.classList.toggle("hidden", isTeacher);
      document.getElementById("dock-raise")?.classList.toggle("hidden", isTeacher);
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
      await connectLiveSocket();
    }, ev, true, false);
  };

  window.closeLiveWindow = function (ev) {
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
    remoteStream = null;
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

    stage.innerHTML = `
      <video id="live-stage-video" autoplay playsinline style="width:100%;height:100%;max-height:100%;object-fit:contain;border-radius:10px;background:#0F1115;"></video>
    `;
    attachVideoStream();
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
    rail.innerHTML = state.live.students.map((s) => `
      <div class="roster-item ${s.raised ? "raised" : ""}">
        <span>${escapeHtml(s.name)}</span>
        ${isTeacher ? `<button type="button" class="ban-btn" onclick="banStudent('${s.id}')">Ban 1d</button>` : ""}
      </div>
    `).join("");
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
  };
  window.toggleStudentHand = function () { state.live.handRaised = !state.live.handRaised; showToast(state.live.handRaised ? "Hand raised." : "Hand lowered."); };
  window.toggleWhiteboard = function () {
    state.live.whiteboard = !state.live.whiteboard;
    document.getElementById("dock-whiteboard")?.classList.toggle("is-active", state.live.whiteboard);
    renderLiveStage();
  };

  async function stopScreenShare() {
    if (screenStream) {
      screenStream.getTracks().forEach((t) => t.stop());
      screenStream = null;
    }
    state.live.sharing = false;
    updateShareButtonUI();
    if (state.user?.role === "teacher") await startLocalMedia();
    showToast("Screen sharing stopped.");
  }

  window.toggleScreenShare = async function () {
    if (state.live.sharing) {
      await stopScreenShare();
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
        // Hold a lock while this tab is recording, so recovery never touches a live session.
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
  window.updateRoomLimit = function (v) {
    state.live.capacity = Number(v) || 50;
    if (socket) socket.emit("teacher-control", { action: "cap", capacity: state.live.capacity });
  };


  window.openRecordings = function (ev) {
    if (!state.user) { renderAuthScreen(); return; }
    if (!checkRateLimit("opening recordings")) return;
    runTransition(() => {
      updateHeader();
      setActiveDock("nav-btn-recordings");
      showOnlyScreen("screen-recordings");
      renderRecordingsContent();
    }, ev, false, false);
    syncRecordings().then((ok) => {
      if (ok && !document.getElementById("screen-recordings")?.classList.contains("hidden")) renderRecordingsContent();
    });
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
    try {
      const res = await apiFetch("/api/recordings");
      state.serverRecordings = Array.isArray(res.recordings) ? res.recordings : [];
      if (state.user && state.user.role === "teacher" && state.user.id) {
        // One-time: link recordings an older app version kept only in this browser go to the server.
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

      ${empty ? `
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

  window.deleteBatch = async function (batchId, ev) {
    if (ev) ev.stopPropagation();
    if (state.user?.role !== "teacher") return;
    if (!confirm("Delete this batch? This cannot be undone.")) return;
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

  // Old recordings saved before this fix only had a temporary blob: link that dies on reload.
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
  bindSilentFocusObserver();
  showIntroSplash(() => {
    if (state.user) {
      syncFromBackend().then(() => window.goHome());
    } else {
      renderAuthScreen();
    }
    window.checkForAppUpdate(false);
  });
})();(function () {
  "use strict";

  const API_BASE_URL =
    window.location.protocol === "http:" && (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost") && !/Android/i.test(navigator.userAgent || "")
      ? "http://localhost:4000"
      : "https://vargdesk-server.onrender.com";

  const APK_DOWNLOAD_URL = "https://github.com/vargdesk/vargdesk-app/releases/latest/download/vargdesk.apk";
  const APP_BUILD_NUMBER = 0;
  const GUIDE_VIDEO_URL = "https://github.com/vargdesk/vargdesk-app/releases/latest/download/vargdesk-guide.mp4";
  const RATE_LIMIT_MAX = 100;
  const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
  const FEEDBACK_RL_MAX = 3;
  const FEEDBACK_RL_COOLDOWN_MS = 60 * 1000;
  const ICE_SERVERS = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }];

  const LEGAL_POLICY_HTML = `
    <p><strong>1. DPDP Act 2023 &amp; DPDP Rules 2025:</strong> VargDesk collects only your name, contact, batch, attendance, and assignment records solely for classroom operations.</p>
    <p><strong>2. Zero-Storage Notebook Photos:</strong> Photos uploaded for descriptive assignments stay in your active browser session only and are never saved in any permanent database.</p>
    <p><strong>3. Silent Focus &amp; Attendance:</strong> During live class, tab switches or split-screen exits are logged silently for the teacher's attendance report.</p>
    <p><strong>4. Under-18 Guardian Consent:</strong> Students under 18 years require verifiable Parent or Guardian details during registration.</p>
    <p><strong>5. Security, Retention &amp; Breach Notice:</strong> Access logs follow minimum 1-year retention (Rule 6(1)(e)) and any personal data breach is reportable within 72 hours (Rule 7).</p>
    <p><strong>6. Your Rights &amp; Grievance Officer:</strong> You can export your data (JSON) or withdraw consent and delete your account data anytime from Settings → Privacy &amp; Legal, or contact <strong>grievance@vargdesk.app</strong> (resolved within 90 days per Rule 14(3)).</p>
  `;

  const LEGAL_DICTATION_TEXT =
    "Welcome to VargDesk. Under India's Digital Personal Data Protection Act, 2023, " +
    "your name, contact, batch, attendance, and assignment records are used solely for classroom operations. " +
    "Notebook photos submitted in descriptive assignments stay in your active session only and are not stored in any permanent database. " +
    "Students under 18 require parent or guardian consent. " +
    "You may export or delete your data anytime from Settings, or contact our Grievance Officer at grievance@vargdesk.app.";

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
              <span>Download VargDesk APK</span>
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
    return;
  }

  function injectAuthStyles() {
    if (document.getElementById("vargdesk-auth-redesign-css")) return;
    const style = document.createElement("style");
    style.id = "vargdesk-auth-redesign-css";
    style.textContent = `
      .vd-auth-shell {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        background: radial-gradient(circle at 18% 20%, rgba(44, 74, 110, 0.14), transparent 45%),
                    radial-gradient(circle at 85% 80%, rgba(197, 139, 42, 0.08), transparent 40%);
      }
      .vd-auth-card {
        width: 100%;
        max-width: 820px;
        display: grid;
        grid-template-columns: 0.72fr 1.28fr;
        border-radius: 18px;
        overflow: hidden;
        background: var(--bg-card);
        border: 1px solid var(--border);
        box-shadow: 0 20px 54px rgba(0, 0, 0, 0.22);
      }
      .vd-auth-brand {
        padding: 28px 24px;
        background: linear-gradient(160deg, #213752 0%, #131E2D 100%);
        color: #FFFFFF;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        gap: 12px;
        border-right: 1px solid rgba(255, 255, 255, 0.08);
      }
      .vd-auth-logo-box {
        width: 64px;
        height: 64px;
        border-radius: 16px;
        background: #FFFFFF;
        padding: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.24);
      }
      .vd-auth-logo-box img {
        width: 44px;
        height: 44px;
        object-fit: contain;
      }
      .vd-auth-domain-tag {
        font-size: 11.5px;
        color: rgba(255, 255, 255, 0.8);
        background: rgba(255, 255, 255, 0.10);
        border: 1px solid rgba(255, 255, 255, 0.14);
        padding: 4px 12px;
        border-radius: 999px;
      }
      .vd-auth-form-panel {
        padding: 22px 28px;
        display: grid;
        gap: 10px;
        align-content: center;
      }
      .vd-auth-tabs {
        display: flex;
        gap: 20px;
        border-bottom: 1px solid var(--border);
      }
      .vd-auth-tab {
        background: transparent;
        color: var(--muted);
        border: none;
        padding: 6px 2px 8px;
        font-size: 13.5px;
        font-weight: 600;
        border-bottom: 2px solid transparent;
        border-radius: 0;
        cursor: pointer;
      }
      .vd-auth-tab.active {
        color: var(--text);
        border-bottom-color: var(--primary);
      }
      body.dark .vd-auth-tab.active {
        border-bottom-color: #7BA8DB;
      }
      .vd-inline-seg {
        display: inline-flex;
        background: var(--bg-page);
        border: 1px solid var(--border);
        border-radius: 7px;
        padding: 2px;
        gap: 2px;
      }
      .vd-inline-seg button {
        background: transparent;
        color: var(--muted);
        border: none;
        padding: 2px 8px;
        font-size: 11px;
        font-weight: 600;
        border-radius: 5px;
        cursor: pointer;
      }
      .vd-inline-seg button.active {
        background: var(--primary);
        color: #FFFFFF;
      }
      .vd-role-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
      .vd-role-chip {
        padding: 7px 10px;
        border-radius: 8px;
        border: 1px solid var(--border);
        background: var(--bg-page);
        color: var(--muted);
        font-size: 12.5px;
        font-weight: 600;
        cursor: pointer;
      }
      .vd-role-chip.active {
        border-color: var(--primary);
        background: rgba(44, 74, 110, 0.14);
        color: var(--text);
      }
      body.dark .vd-role-chip.active {
        border-color: #7BA8DB;
        background: rgba(123, 168, 219, 0.14);
      }
      .vd-two-col {
        display: grid;
        grid-template-columns: 0.85fr 1.15fr;
        gap: 10px;
      }
      .vd-auth-form-panel .form-group {
        gap: 4px;
      }
      .vd-auth-form-panel input {
        height: 36px;
        border-radius: 8px;
        font-size: 13px;
        padding: 6px 10px;
      }
      .vd-auth-form-panel input:focus {
        outline: none;
        border-color: var(--primary);
        box-shadow: 0 0 0 3px rgba(44, 74, 110, 0.18);
      }
      .vd-auth-form-panel input:-webkit-autofill,
      .vd-auth-form-panel input:-webkit-autofill:hover,
      .vd-auth-form-panel input:-webkit-autofill:focus {
        -webkit-box-shadow: 0 0 0 1000px var(--bg-page) inset !important;
        -webkit-text-fill-color: var(--text) !important;
        caret-color: var(--text);
        transition: background-color 5000s ease-in-out 0s;
      }
      .vd-auth-label-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      body.dark .vd-auth-form-panel .auth-link-btn {
        color: #7BA8DB;
      }
      .vd-auth-submit {
        width: 100%;
        height: 38px;
        border-radius: 9px;
        font-size: 13.5px;
        font-weight: 600;
      }
      @media (max-width: 720px) {
        .vd-auth-card {
          grid-template-columns: 1fr;
          max-width: 430px;
        }
        .vd-auth-brand {
          padding: 18px;
        }
        .vd-two-col {
          grid-template-columns: 1fr;
        }
        .vd-auth-form-panel {
          padding: 20px;
        }
      }
    `;
    document.head.appendChild(style);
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

  async function apiFetch(path, options) {
    const opts = Object.assign({ method: "GET" }, options || {});
    opts.headers = Object.assign({ "Content-Type": "application/json", "x-device-id": getDeviceId() }, opts.headers || {});
    const res = await fetch(`${API_BASE_URL}${path}`, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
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
      capacity: 50,
      camFacingMode: "environment",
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

  let state = loadState();
  state.live.students = [];
  window.state = state;

  let captchaCode = "";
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
  const peerConnections = new Map();
  let remoteWbHandler = null;
  let mediaRecorder = null;
  let recordedChunks = [];
  let recSessionId = null;
  let recChunkSeq = 0;

  /* ---- Recording storage: real video files live in IndexedDB (localStorage cannot hold video) ---- */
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
      // Storage blocked or full: never lose the class, hand the file to the teacher right now.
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

  // If the app was closed/reloaded/crashed in the middle of a recording, rebuild it from the saved chunks.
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
        const merged = Object.assign({}, DEFAULT_STATE, parsed);
        merged.live = Object.assign({}, DEFAULT_STATE.live, parsed.live || {}, { students: [] });
        return merged;
      }
    } catch (e) { }
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }

  function saveState() {
    try { localStorage.setItem("vargdesk_ui_state_v1", JSON.stringify(state)); } catch (e) { }
  }

  function runTransition(fn, ev, toDark, reverse) {
    if (state.nanoEnabled !== false && typeof window.triggerNano === "function") {
      window.triggerNano(ev || null, fn, Boolean(toDark), Boolean(reverse));
    } else {
      fn();
    }
  }

  function showIntroSplash(onDone) {
    const splash = document.createElement("div");
    splash.id = "vargdesk-intro-splash";
    const bg = state.dark ? "#121519" : "#F6F4EF";
    const text = state.dark ? "#E8EAE6" : "#1F2421";
    const muted = state.dark ? "#9CA3AF" : "#5E6560";
    const primary = state.accentColor || "#2C4A6E";

    splash.style.cssText = `
      position:fixed;inset:0;z-index:9998;background:${bg};color:${text};
      display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;
      transition:opacity 0.35s ease, transform 0.35s ease;
    `;
    splash.innerHTML = `
      <div style="width:76px;height:76px;border-radius:20px;background:#FFFFFF;padding:12px;box-shadow:0 12px 30px rgba(0,0,0,0.12);display:flex;align-items:center;justify-content:center;animation:vargSplashPop 0.55s ease;">
        <img src="logo.png" alt="VargDesk" style="width:52px;height:52px;object-fit:contain;" />
      </div>
      <div style="font-size:24px;font-weight:700;letter-spacing:-0.02em;color:${primary};">VargDesk</div>
      <div style="font-size:12.5px;color:${muted};">Online Classroom &amp; Attendance</div>
      <div style="width:160px;height:4px;background:rgba(128,128,128,0.2);border-radius:999px;overflow:hidden;margin-top:6px;">
        <div id="vargdesk-splash-bar" style="width:0%;height:100%;background:${primary};border-radius:999px;transition:width 1.15s cubic-bezier(0.22,1,0.36,1);"></div>
      </div>
      <style>
        @keyframes vargSplashPop {
          0% { opacity:0; transform:scale(0.84) translateY(8px); }
          100% { opacity:1; transform:scale(1) translateY(0); }
        }
      </style>
    `;
    document.body.appendChild(splash);

    requestAnimationFrame(() => {
      const bar = document.getElementById("vargdesk-splash-bar");
      if (bar) bar.style.width = "100%";
    });

    setTimeout(() => {
      if (onDone) onDone();
      splash.style.opacity = "0";
      splash.style.transform = "scale(1.02)";
      setTimeout(() => splash.remove(), 360);
    }, 1250);
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add("hidden"), 4000);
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
    const initials = (state.user.name || "U").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
    const avatarEl = document.getElementById("header-user-avatar");
    if (avatarEl) avatarEl.textContent = initials;
    const coachEl = document.getElementById("header-coaching");
    if (coachEl) coachEl.textContent = isAdmin ? "Admin Control" : state.coachingName;

    const navRec = document.getElementById("nav-btn-recordings");
    const navAtt = document.getElementById("nav-btn-attendance");
    if (navRec) navRec.classList.toggle("hidden", isAdmin);
    if (navAtt) navAtt.classList.toggle("hidden", state.user.role !== "teacher");
  }

  function setActiveDock(id) {
    document.querySelectorAll(".dock-nav-item").forEach((b) => b.classList.remove("active"));
    const target = document.getElementById(id);
    if (target) target.classList.add("active");
  }

  function showOnlyScreen(screenId) {
    ["screen-auth", "screen-home", "screen-batch", "screen-recordings", "screen-settings"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle("hidden", id !== screenId);
    });
  }

  async function syncFromBackend() {
    try {
      const [bRes, aRes, attRes, fbRes] = await Promise.all([
        apiFetch("/api/batches"),
        apiFetch("/api/assignments"),
        apiFetch("/api/attendance"),
        apiFetch("/api/feedback")
      ]);
      const colors = ["#2C4A6E", "#3B5B78", "#C58B2A", "#B04A3A"];
      state.batches = (bRes.batches || []).map((b, i) =>
        Object.assign({ color: colors[i % colors.length], join_code: b.join_code || DEFAULT_CODES[b.id] || String(b.id).toUpperCase() }, b)
      );
      if (state.batches.length && !state.batches.some((b) => b.id === state.selectedBatchId)) {
        state.selectedBatchId = state.batches[0].id;
      }
      state.assignments = aRes.assignments || [];
      state.attendanceLogs = attRes.logs || [];
      state.feedbackList = fbRes.feedback || [];
      saveState();
    } catch (e) { }
    await syncRecordings();
  }

  let signupRole = "student";
  let loginRole = "student";
  let contactChannel = "email";

  function drawCaptcha() {
    const canvas = document.getElementById("auth-captcha-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    captchaCode = "";
    for (let i = 0; i < 5; i++) captchaCode += chars.charAt(Math.floor(Math.random() * chars.length));

    const isDark = Boolean(state.dark);
    ctx.fillStyle = isDark ? "#1B212A" : "#F4F1EA";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = i % 2 === 0 ? "#C58B2A" : (isDark ? "#7BA8DB" : "#2C4A6E");
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.moveTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.lineTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.font = "bold 18px monospace";
    ctx.textBaseline = "middle";
    for (let i = 0; i < captchaCode.length; i++) {
      ctx.save();
      ctx.translate(15 + i * 24, 19);
      ctx.rotate((Math.random() - 0.5) * 0.35);
      ctx.fillStyle = isDark ? "#E8EAE6" : "#1F2421";
      ctx.fillText(captchaCode[i], 0, 0);
      ctx.restore();
    }
  }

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

  function renderAuthScreen() {
    injectAuthStyles();
    updateHeader();
    showOnlyScreen("screen-auth");
    const el = document.getElementById("screen-auth");
    if (!el) return;

    const isSignup = state.authMode === "signup";
    const isForgot = state.authMode === "forgot";

    el.innerHTML = `
      <div class="vd-auth-shell">
        <div class="vd-auth-card">
          <div class="vd-auth-brand">
            <div class="vd-auth-logo-box">
              <img src="logo.png" alt="VargDesk" />
            </div>
            <div style="font-size:22px;font-weight:700;letter-spacing:-0.01em;">VargDesk</div>
            <span class="vd-auth-domain-tag">vargdesk.app</span>
          </div>

          <form id="vargdesk-auth-form" class="vd-auth-form-panel" autocomplete="off">
            <h2 style="font-size:19px;font-weight:700;letter-spacing:-0.01em;margin:0;">
              ${isForgot ? "Reset your password" : isSignup ? "Create your account" : "Sign in to VargDesk"}
            </h2>

            ${!isForgot ? `
              <div class="vd-auth-tabs">
                <button type="button" class="vd-auth-tab ${!isSignup ? "active" : ""}" id="auth-tab-login">Sign In</button>
                <button type="button" class="vd-auth-tab ${isSignup ? "active" : ""}" id="auth-tab-signup">Sign Up</button>
              </div>
            ` : `
              <button type="button" class="btn-outline btn-sm" id="btn-back-login" style="width:fit-content;">&larr; Back to Sign In</button>
            `}

            ${isSignup ? `
              <div class="vd-role-row">
                <button type="button" class="vd-role-chip ${signupRole === "student" ? "active" : ""}" data-srole="student">Student</button>
                <button type="button" class="vd-role-chip ${signupRole === "teacher" ? "active" : ""}" data-srole="teacher">Teacher</button>
              </div>
              <div class="form-group">
                <label>Full Name</label>
                <input id="auth-name" type="text" required placeholder="e.g. Aarav Sharma" />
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
              <div class="vd-auth-label-row">
                <label>Email Address</label>
              </div>
              <div style="display:flex;gap:8px;">
                <input id="auth-identifier" type="email" required placeholder="name@gmail.com" />
                <button type="button" class="btn-outline btn-sm" id="btn-send-otp" style="white-space:nowrap;height:36px;">Send OTP</button>
              </div>
            </div>

            <div class="vd-two-col">
              <div class="form-group">
                <label>OTP Code</label>
                <input id="auth-otp" type="text" maxlength="6" placeholder="6-digit OTP" />
              </div>
              ${isForgot
        ? renderPasswordField("auth-password", "New Password", "Min 6 chars", false)
        : renderPasswordField("auth-password", "Password", "Enter password", !isSignup)}
            </div>

            ${!isForgot ? `
              <div class="captcha-row">
                <canvas id="auth-captcha-canvas" class="captcha-canvas" width="136" height="36" style="border-radius:8px;border:1px solid var(--border);"></canvas>
                <button type="button" class="captcha-refresh-btn" id="btn-captcha-refresh" title="Refresh Captcha" style="height:36px;border-radius:8px;">&#8635;</button>
                <input id="auth-captcha-input" type="text" required placeholder="Code" style="text-transform:uppercase;" />
              </div>

              <label class="auth-check-row">
                <input id="auth-terms-check" type="checkbox" ${state.legalAccepted ? "checked" : ""} />
                <span>I agree to the <button type="button" class="auth-link-btn" id="btn-open-legal">Terms &amp; DPDP Privacy Policy</button></span>
              </label>
            ` : ""}

            <button type="submit" class="btn-primary vd-auth-submit">
              ${isForgot ? "Reset Password" : isSignup ? "Create Account" : "Sign In"}
            </button>

            <div style="text-align:center;padding-top:2px;">
              <button type="button" class="auth-link-btn" id="btn-watch-guide-auth" style="font-size:12px;">
                Watch App Overview &amp; APK Install Guide
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    drawCaptcha();

    document.getElementById("auth-tab-login")?.addEventListener("click", () => { state.authMode = "login"; renderAuthScreen(); });
    document.getElementById("auth-tab-signup")?.addEventListener("click", () => { state.authMode = "signup"; renderAuthScreen(); });
    document.getElementById("btn-back-login")?.addEventListener("click", () => { state.authMode = "login"; renderAuthScreen(); });
    document.getElementById("btn-forgot-pass")?.addEventListener("click", () => { state.authMode = "forgot"; renderAuthScreen(); });
    document.getElementById("btn-captcha-refresh")?.addEventListener("click", drawCaptcha);
    document.getElementById("btn-open-legal")?.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); openLegalModal(); });
    document.getElementById("btn-watch-guide-auth")?.addEventListener("click", () => window.openVideoGuide());

    document.querySelectorAll("[data-srole]").forEach((b) => { b.onclick = () => { signupRole = b.getAttribute("data-srole"); renderAuthScreen(); }; });
    document.querySelectorAll("[data-lrole]").forEach((b) => { b.onclick = () => { loginRole = b.getAttribute("data-lrole"); renderAuthScreen(); }; });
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

    document.getElementById("btn-send-otp").onclick = async () => {
      if (!checkRateLimit("sending OTP")) return;
      const identifier = (document.getElementById("auth-identifier")?.value || "").trim();
      if (!identifier) { showToast("Enter your email address first."); return; }
      try {
        const res = await apiFetch("/api/auth/send-otp", {
          method: "POST",
          body: JSON.stringify({ identifier, channel: contactChannel, purpose: state.authMode })
        });
        showToast(res.devOtp ? `OTP sent (Test OTP: ${res.devOtp})` : "OTP sent.");
      } catch (err) {
        showToast(err.message);
      }
    };

    document.getElementById("vargdesk-auth-form").onsubmit = async (e) => {
      e.preventDefault();
      if (!checkRateLimit("authenticating")) return;

      const identifier = (document.getElementById("auth-identifier")?.value || "").trim();
      const password = document.getElementById("auth-password")?.value || "";
      const otp = (document.getElementById("auth-otp")?.value || "").trim();

      if (state.authMode === "forgot") {
        try {
          await apiFetch("/api/auth/reset-password", {
            method: "POST",
            body: JSON.stringify({ identifier, otp, newPassword: password })
          });
          showToast("Password reset! Please sign in.");
          state.authMode = "login";
          renderAuthScreen();
        } catch (err) {
          showToast(err.message);
        }
        return;
      }

      const cap = (document.getElementById("auth-captcha-input")?.value || "").trim().toUpperCase();
      if (cap !== captchaCode) {
        showToast("Incorrect CAPTCHA code.");
        drawCaptcha();
        return;
      }

      const proceedAuth = async () => {
        try {
          if (state.authMode === "login") {
            if (contactChannel === "email") {
              try {
                const adminRes = await apiFetch("/api/admin/login", {
                  method: "POST",
                  body: JSON.stringify({ email: identifier.toLowerCase(), password })
                });
                if (adminRes && adminRes.ok) {
                  state.user = adminRes.user;
                  saveState();
                  await syncFromBackend();
                  goHome();
                  return;
                }
              } catch (adminErr) {
                if (/failed to fetch|network|configured|rate limit/i.test(adminErr.message || "")) {
                  showToast(adminErr.message);
                  return;
                }
              }
            }

            if (!otp) { showToast("Please enter your 6-digit OTP (or check Admin email/password)."); return; }
            const res = await apiFetch("/api/auth/login", {
              method: "POST",
              body: JSON.stringify({ identifier, password, otp })
            });
            state.user = res.user;
            if (signupRole === "teacher") state.needsCoachingSetup = true;
            saveState();
            await syncFromBackend();
            goHome();
            if (signupRole === "teacher") openCoachingSetupModal();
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
                otp
              })
            });
            state.user = res.user;
            saveState();
            await syncFromBackend();
            goHome();
          }
        } catch (err) {
          showToast(err.message);
        }
      };

      const termsChecked = document.getElementById("auth-terms-check")?.checked;
      if (!state.legalAccepted || !termsChecked) {
        openLegalModal(proceedAuth);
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
      if (state.user?.role === "teacher" && state.needsCoachingSetup) openCoachingSetupModal();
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

  window.joinBatchByCode = async function () {
    if (!checkRateLimit("joining batch")) return;
    const input = document.getElementById("join-batch-code-input");
    const code = (input?.value || "").trim().toUpperCase();
    if (!code) { showToast("Enter a Batch ID first."); return; }
    await syncFromBackend();
    const found = state.batches.find(
      (b) => getBatchCode(b).toUpperCase() === code || String(b.id).toUpperCase() === code
    );
    if (!found) {
      showToast(`No batch found with ID "${code}".`);
      return;
    }
    try {
      await apiFetch("/api/batches/join", {
        method: "POST",
        body: JSON.stringify({ batchId: found.id, userId: state.user?.id, userName: state.user?.name })
      });
    } catch (e) { }
    if (state.user) state.user.batch_id = found.id;
    if (!Array.isArray(found.members)) found.members = [];
    if (state.user?.name && !found.members.some((m) => m.name === state.user.name)) {
      found.members.push({ id: state.user.id || Date.now(), name: state.user.name, role: state.user.role || "student" });
    }
    saveState();
    showToast(`Joined ${found.name}`);
    window.openBatch(found.id, "assignments");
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
      const rl = getRateLimitState();
      const totalStudents = state.batches.reduce((s, b) => s + (b.student_count || 0), 0);
      const minsLeft = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (Date.now() - rl.windowStart)) / 60000));
      el.innerHTML = `
        <div class="card banner">
          <div>
            <h2>Admin Control Center</h2>
            <p style="color:var(--muted);font-size:13px;">Device ID: <span class="mono-id">${escapeHtml(getDeviceId())}</span></p>
          </div>
          <button type="button" class="btn-primary" id="btn-reset-rl-admin">Reset Rate Limit</button>
        </div>

        <div class="stats-row">
          <div class="card stat-box"><div class="stat-label">Total Students</div><div class="stat-val">${totalStudents}</div></div>
          <div class="card stat-box"><div class="stat-label">Active Batches</div><div class="stat-val">${state.batches.length}</div></div>
          <div class="card stat-box"><div class="stat-label">User Reviews</div><div class="stat-val">${state.feedbackList.length}</div></div>
          <div class="card stat-box"><div class="stat-label">Rate Limit (15 min)</div><div class="stat-val">${rl.count} / ${RATE_LIMIT_MAX}</div><div style="font-size:11px;color:var(--muted);">Resets in ${minsLeft} min</div></div>
        </div>

        <div class="section-head">
          <h3>User Reviews &amp; Feedback (${state.feedbackList.length})</h3>
          <button type="button" class="btn-outline btn-sm" onclick="refreshAdminFeedback()">Refresh</button>
        </div>
        <div class="card">
          ${state.feedbackList.length === 0 ? `<div class="suggestion-card" style="color:var(--muted);">No reviews or feedback submitted yet.</div>` : state.feedbackList.map((f) => `
            <div class="suggestion-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
                <div>
                  <strong>${escapeHtml(f.sender_name || "User")}</strong>
                  <span style="font-size:11.5px;color:var(--muted);margin-left:8px;">${escapeHtml(formatReviewTime(f.created_at))}</span>
                </div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <span class="suggestion-type ${f.type === "bug" ? "type-bug" : "type-feature"}">${escapeHtml(f.type || "review")}</span>
                  <button type="button" class="btn-outline btn-sm" style="padding:3px 9px;font-size:11px;color:var(--brick);" onclick="deleteFeedback('${escapeHtml(f.id)}')">Delete</button>
                </div>
              </div>
              <p style="font-size:13px;color:var(--text);line-height:1.45;">${escapeHtml(f.message)}</p>
            </div>
          `).join("")}
        </div>
      `;
      const rstBtn = document.getElementById("btn-reset-rl-admin");
      if (rstBtn) {
        rstBtn.onclick = () => {
          localStorage.setItem("vargdesk_rl_window", JSON.stringify({ windowStart: Date.now(), count: 0, blockedCount: 0 }));
          showToast("Rate limit counter reset.");
          renderHomeContent();
        };
      }
      return;
    }

    const isTeacher = state.user.role === "teacher";
    el.innerHTML = `
      <div class="card banner">
        <div><h2>Live Classroom</h2></div>
        <button type="button" class="btn-primary" onclick="openLiveWindow(state.selectedBatchId, event)">
          ${isTeacher ? "Start Live Class" : "Join Live Class"}
        </button>
      </div>

      ${!isTeacher ? `
        <div class="card" style="padding:14px 18px;margin-bottom:20px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <strong style="font-size:13.5px;">Join Batch by ID:</strong>
          <input id="join-batch-code-input" type="text" placeholder="Enter Batch ID (e.g. VD-1201)" style="max-width:240px;text-transform:uppercase;" />
          <button type="button" class="btn-primary btn-sm" onclick="joinBatchByCode()">Join Batch</button>
        </div>
      ` : ""}

      <div class="section-head">
        <h3>Your Batches</h3>
        ${isTeacher ? `<button type="button" class="btn-primary btn-sm" onclick="openModal('modal-batch')">+ New Batch</button>` : ""}
      </div>

      <div class="batch-grid">
        ${state.batches.length === 0 ? `
          <div class="card" style="padding:24px;grid-column:1 / -1;text-align:center;color:var(--muted);">
            ${isTeacher ? "No batches yet. Click <strong>+ New Batch</strong> to create your first batch and generate a Batch ID." : "No batches available yet. Enter your teacher's Batch ID above to join."}
          </div>
        ` : state.batches.map((b) => {
      const code = getBatchCode(b);
      return `
            <div class="card batch-card" onclick="openBatch('${b.id}', 'assignments', event)">
              <div class="batch-strip" style="background:${b.color || "#2C4A6E"};"></div>
              <div class="batch-body">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <h4>${escapeHtml(b.name)}</h4>
                  <button type="button" class="id-badge mono-id" title="Click to copy Batch ID" onclick="copyBatchCode('${escapeHtml(code)}', event)" style="cursor:pointer;color:var(--primary);font-weight:700;">
                    ${escapeHtml(code)}
                  </button>
                </div>
                <p style="font-size:13px;color:var(--muted);">${escapeHtml(b.schedule)}</p>
                <div class="batch-meta">
                  <span>${b.student_count || 0} students</span>
                  <div style="display:flex;align-items:center;gap:10px;">
                    ${isTeacher ? `<button type="button" class="btn-outline btn-sm" style="padding:2px 8px;font-size:11px;color:var(--brick);" onclick="deleteBatch('${escapeHtml(b.id)}', event)">Delete</button>` : ""}
                    <span>Open Batch &rarr;</span>
                  </div>
                </div>
              </div>
            </div>
          `;
    }).join("")}
      </div>
    `;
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
          <button type="button" class="btn-primary btn-sm" onclick="openLiveWindow('${batch.id}', event)">${isTeacher ? "Start Live Class" : "Join Live Class"}</button>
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
        ? renderAttendanceSection()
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
      const ini = (m.name || "S").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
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

  function renderAttendanceSection() {
    const total = state.attendanceLogs.length;
    const distracted = state.attendanceLogs.filter((l) => l.status === "distracted").length;
    const present = total - distracted;
    return `
      <div class="stats-row">
        <div class="card stat-box"><div class="stat-label">Logged Students</div><div class="stat-val">${total}</div></div>
        <div class="card stat-box"><div class="stat-label">Attended</div><div class="stat-val">${present}</div></div>
        <div class="card stat-box"><div class="stat-label">Distracted</div><div class="stat-val">${distracted}</div></div>
      </div>
      <div class="card">
        ${total === 0 ? `<div class="att-row" style="color:var(--muted);">No attendance logs recorded yet.</div>` : state.attendanceLogs.map((l) => `
          <div class="att-row">
            <div class="att-grid">
              <strong>${escapeHtml(l.student_name)}</strong>
              <div class="timeline-track"><div class="timeline-seg" style="left:0%;width:${l.status === "distracted" ? "45%" : "100%"};"></div></div>
              <span class="status-pill ${l.status === "distracted" ? "status-absent" : "status-present"}">${l.status === "distracted" ? "Not Attended" : "Present"}</span>
              <span style="font-size:12px;color:var(--muted);">${escapeHtml(l.batch_name)}</span>
            </div>
            ${l.status === "distracted" ? `<div class="status-distracted">${escapeHtml(l.note || "Joined class but not attended — got distracted by another app")}</div>` : `<div class="att-log-detail">${escapeHtml(l.note || "Attended full class")}</div>`}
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
      color: "#2C4A6E"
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
    const initials = (state.user.name || "U").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
    const tab = state.settingsTab || "profile";
    const canDeleteAny = state.user.role === "admin" || state.user.role === "teacher";

    let panelHtml = "";

    if (tab === "appearance") {
      panelHtml = `
        <div class="card">
          <div class="setting-row">
            <div><strong>Dark Mode</strong><div style="font-size:12px;color:var(--muted);">Switch between Warm Stone &amp; Dark Slate</div></div>
            <div class="toggle-track ${state.dark ? "on" : ""}" onclick="toggleDarkMode()"><div class="toggle-thumb"></div></div>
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
            <div><strong>Grievance Officer</strong><div style="font-size:12px;color:var(--muted);">grievance@vargdesk.app · Resolution within 90 days (Rule 14(3))</div></div>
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
              <p style="font-size:12.5px;color:var(--muted);">Version 2.0 (Build #${APP_BUILD_NUMBER}) · Desktop Web &amp; Android APK</p>
            </div>
          </div>
          <p style="font-size:13px;color:var(--muted);">Built for focused live classes, inbuilt Jamboard whiteboard, 5-mode assignments, silent focus tracking, and DPDP Act 2023 compliance.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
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
          <div class="profile-avatar">${initials}</div>
          <div>
            <h3>${escapeHtml(state.user.name)}</h3>
            <p style="font-size:13px;color:var(--muted);">${escapeHtml(contactLabel)} · ${escapeHtml(roleLabel)}</p>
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
          <button type="button" class="settings-nav-btn ${tab === "profile" ? "active" : ""}" onclick="switchSettingsTab('profile', event)">Profile</button>
          <button type="button" class="settings-nav-btn ${tab === "appearance" ? "active" : ""}" onclick="switchSettingsTab('appearance', event)">Appearance</button>
          <button type="button" class="settings-nav-btn ${tab === "privacy" ? "active" : ""}" onclick="switchSettingsTab('privacy', event)">Privacy &amp; Legal</button>
          <button type="button" class="settings-nav-btn ${tab === "feedback" ? "active" : ""}" onclick="switchSettingsTab('feedback', event)">Feedback</button>
          <button type="button" class="settings-nav-btn ${tab === "about" ? "active" : ""}" onclick="switchSettingsTab('about', event)">About</button>
        </div>

        <div class="settings-panel">
          ${panelHtml}
        </div>
      </div>
    `;
  }

  window.switchSettingsTab = function (tab, ev) { state.settingsTab = tab; profilePassBoxOpen = false; profileVerifiedPass = ""; runTransition(renderSettingsContent, ev, false, false); };
  window.updateCoachingName = function (v) { state.coachingName = v || "VargDesk"; saveState(); updateHeader(); showToast("Coaching name updated."); };
  window.toggleDarkMode = function () { state.dark = !state.dark; saveState(); applyTheme(); renderSettingsContent(); };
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
    sessionPhotoUrls.forEach((u) => URL.revokeObjectURL(u));
    sessionPhotoUrls = [];
    profilePassBoxOpen = false;
    profileVerifiedPass = "";
    state.user = null;
    state.legalAccepted = false;
    state.live.open = false;
    saveState();
    renderAuthScreen();
  };

  function loadSocketIoScript() {
    return new Promise((resolve, reject) => {
      if (window.io) return resolve(window.io);
      const s = document.createElement("script");
      s.src = `${API_BASE_URL}/socket.io/socket.io.js`;
      s.onload = () => resolve(window.io);
      s.onerror = () => reject(new Error("Could not load live server socket."));
      document.head.appendChild(s);
    });
  }

  async function startLocalMedia() {
    try {
      if (localStream) localStream.getTracks().forEach((t) => t.stop());
      localStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: state.live.camFacingMode || "environment" } },
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      localStream.getAudioTracks().forEach((t) => (t.enabled = state.live.mic !== false));
      localStream.getVideoTracks().forEach((t) => (t.enabled = state.live.cam !== false));
      replaceOutgoingVideoTrack(localStream.getVideoTracks()[0]);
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

  async function startStudentAudio() {
    try {
      if (localStream) localStream.getTracks().forEach((t) => t.stop());
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      localStream.getAudioTracks().forEach((t) => (t.enabled = state.live.mic !== false));
    } catch (e) { }
  }

  function replaceOutgoingVideoTrack(newTrack) {
    if (!newTrack) return;
    peerConnections.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track && s.track.kind === "video");
      if (sender) sender.replaceTrack(newTrack);
    });
  }

  function showUnmuteButton(vid) {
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
      vid.muted = false;
      vid.volume = 1;
      vid.play().catch(() => { });
      btn.classList.add("hidden");
    };
  }

  function attachVideoStream() {
    const vid = document.getElementById("live-stage-video");
    if (!vid) return;
    if (state.live.sharing && screenStream) {
      vid.srcObject = screenStream;
      vid.muted = true;
      vid.play().catch(() => { });
    } else if (state.user?.role === "teacher" && localStream) {
      vid.srcObject = localStream;
      vid.muted = true;
      vid.play().catch(() => { });
    } else if (remoteStream) {
      vid.srcObject = remoteStream;
      vid.muted = false;
      vid.volume = 1;
      vid.play().then(() => {
        document.getElementById("vd-unmute-btn")?.classList.add("hidden");
      }).catch(() => {
        vid.muted = true;
        vid.play().catch(() => { });
        showUnmuteButton(vid);
      });
    }
  }

  function updateShareButtonUI() {
    const btn = document.getElementById("dock-share");
    if (!btn) return;
    btn.classList.toggle("is-active", state.live.sharing);
    const label = btn.querySelector("span");
    if (label) label.textContent = state.live.sharing ? "Stop Screen Share" : "Share";
  }

  async function connectLiveSocket() {
    try {
      const ioClient = await loadSocketIoScript();
      if (socket) socket.disconnect();
      socket = ioClient(API_BASE_URL, { transports: ["websocket", "polling"] });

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
            if (res && res.peers) {
              state.live.students = res.peers.filter((p) => p.role !== "teacher").map((p) => ({ id: p.socketId, name: p.userName, raised: false }));
              renderLiveRoster();
              if (state.user?.role === "teacher") {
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
        if (role !== "teacher" && !state.live.students.some((s) => s.id === socketId)) {
          state.live.students.push({ id: socketId, name: userName, raised: false });
          renderLiveRoster();
        }
        if (state.user?.role === "teacher") {
          await sendOfferToPeer(socketId);
        }
      });

      socket.on("webrtc-signal", async ({ from, signal }) => {
        let pc = peerConnections.get(from) || createPeerConnection(from);
        if (signal.type === "offer") {
          if (state.user?.role !== "teacher" && localStream) {
            const senders = pc.getSenders();
            localStream.getAudioTracks().forEach((t) => {
              if (!senders.some((s) => s.track === t)) pc.addTrack(t, localStream);
            });
          }
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          if (pc._iceQueue && pc._iceQueue.length) {
            for (const c of pc._iceQueue) { try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (e) { } }
            pc._iceQueue = [];
          }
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
        if (payload.type === "chat-toggle") {
          state.live.chatEnabled = Boolean(payload.enabled);
          renderLiveChat();
          showToast(state.live.chatEnabled ? "Chat enabled by teacher." : "Chat disabled by teacher.");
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
        state.live.students = state.live.students.filter((s) => s.id !== socketId);
        renderLiveRoster();
      });
    } catch (err) {
      showToast(err.message);
    }
  }

  async function sendOfferToPeer(socketId) {
    const activeStream = state.live.sharing && screenStream ? screenStream : localStream;
    if (!activeStream || !socket) return;
    const oldPc = peerConnections.get(socketId);
    if (oldPc) { oldPc.close(); peerConnections.delete(socketId); }
    const pc = createPeerConnection(socketId);
    activeStream.getTracks().forEach((track) => pc.addTrack(track, activeStream));
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit("webrtc-signal", { to: socketId, signal: { type: "offer", sdp: offer } });
  }

  function createPeerConnection(targetSocketId) {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pc._iceQueue = [];
    peerConnections.set(targetSocketId, pc);

    pc.onicecandidate = (e) => {
      if (e.candidate && socket) {
        socket.emit("webrtc-signal", { to: targetSocketId, signal: { candidate: e.candidate } });
      }
    };

    pc.ontrack = (e) => {
      if (state.user?.role === "teacher") {
        let aud = document.getElementById("remote-audio-" + targetSocketId);
        if (!aud) {
          aud = document.createElement("audio");
          aud.id = "remote-audio-" + targetSocketId;
          aud.autoplay = true;
          aud.playsInline = true;
          document.body.appendChild(aud);
        }
        aud.srcObject = (e.streams && e.streams[0]) ? e.streams[0] : new MediaStream([e.track]);
        aud.play().catch(() => { });
        return;
      }
      if (e.streams && e.streams[0]) {
        remoteStream = e.streams[0];
      } else {
        if (!remoteStream) remoteStream = new MediaStream();
        remoteStream.addTrack(e.track);
      }
      attachVideoStream();
    };
    return pc;
  }

  function bindSilentFocusObserver() {
    if (focusBound) return;
    focusBound = true;
    const logDistraction = async () => {
      if (!state.user || state.user.role !== "student" || !state.live.open) return;
      const t = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      distractionEvents.push(t);
      const note = `Joined class but not attended — got distracted by another app (${distractionEvents.join(", ")})`;
      try {
        await apiFetch("/api/attendance", {
          method: "POST",
          body: JSON.stringify({
            id: "att_" + (state.user.id || state.user.email || state.user.phone),
            student_name: state.user.name,
            batch_name: state.selectedBatchId,
            status: "distracted",
            note
          })
        });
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
    if (batchId) state.selectedBatchId = batchId;
    state.live.open = true;
    state.live.students = [];
    state.live.chatMessages = [];
    state.live.unreadChat = 0;
    state.live.chatEnabled = true;
    state.live.sidebarTab = "students";
    const activeBatch = state.batches.find((b) => b.id === state.selectedBatchId) || state.batches[0];
    const code = activeBatch ? getBatchCode(activeBatch) : "OPEN";

    runTransition(async () => {
      document.getElementById("live-window")?.classList.remove("hidden");
      const urlEl = document.getElementById("live-url");
      const dockCodeEl = document.getElementById("dock-batch-code");
      if (urlEl) urlEl.textContent = `vargdesk.app/live/${code}`;
      if (dockCodeEl) dockCodeEl.textContent = code;

      const isTeacher = state.user?.role === "teacher";
      document.getElementById("teacher-stage-actions")?.classList.toggle("hidden", !isTeacher);
      document.getElementById("teacher-dock-group")?.classList.toggle("hidden", !isTeacher);
      document.getElementById("dock-end")?.classList.toggle("hidden", !isTeacher);
      document.getElementById("dock-leave")?.classList.toggle("hidden", isTeacher);
      document.getElementById("dock-raise")?.classList.toggle("hidden", isTeacher);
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
      await connectLiveSocket();
    }, ev, true, false);
  };

  window.closeLiveWindow = function (ev) {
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
    remoteStream = null;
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

    stage.innerHTML = `
      <video id="live-stage-video" autoplay playsinline style="width:100%;height:100%;max-height:100%;object-fit:contain;border-radius:10px;background:#0F1115;"></video>
    `;
    attachVideoStream();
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
    rail.innerHTML = state.live.students.map((s) => `
      <div class="roster-item ${s.raised ? "raised" : ""}">
        <span>${escapeHtml(s.name)}</span>
        ${isTeacher ? `<button type="button" class="ban-btn" onclick="banStudent('${s.id}')">Ban 1d</button>` : ""}
      </div>
    `).join("");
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
  };
  window.toggleStudentHand = function () { state.live.handRaised = !state.live.handRaised; showToast(state.live.handRaised ? "Hand raised." : "Hand lowered."); };
  window.toggleWhiteboard = function () {
    state.live.whiteboard = !state.live.whiteboard;
    document.getElementById("dock-whiteboard")?.classList.toggle("is-active", state.live.whiteboard);
    renderLiveStage();
  };

  async function stopScreenShare() {
    if (screenStream) {
      screenStream.getTracks().forEach((t) => t.stop());
      screenStream = null;
    }
    state.live.sharing = false;
    updateShareButtonUI();
    if (state.user?.role === "teacher") await startLocalMedia();
    showToast("Screen sharing stopped.");
  }

  window.toggleScreenShare = async function () {
    if (state.live.sharing) {
      await stopScreenShare();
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
        // Hold a lock while this tab is recording, so recovery never touches a live session.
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
  window.updateRoomLimit = function (v) {
    state.live.capacity = Number(v) || 50;
    if (socket) socket.emit("teacher-control", { action: "cap", capacity: state.live.capacity });
  };


  window.openRecordings = function (ev) {
    if (!state.user) { renderAuthScreen(); return; }
    if (!checkRateLimit("opening recordings")) return;
    runTransition(() => {
      updateHeader();
      setActiveDock("nav-btn-recordings");
      showOnlyScreen("screen-recordings");
      renderRecordingsContent();
    }, ev, false, false);
    syncRecordings().then((ok) => {
      if (ok && !document.getElementById("screen-recordings")?.classList.contains("hidden")) renderRecordingsContent();
    });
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
    try {
      const res = await apiFetch("/api/recordings");
      state.serverRecordings = Array.isArray(res.recordings) ? res.recordings : [];
      if (state.user && state.user.role === "teacher" && state.user.id) {
        // One-time: link recordings an older app version kept only in this browser go to the server.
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

      ${empty ? `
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

  window.deleteBatch = async function (batchId, ev) {
    if (ev) ev.stopPropagation();
    if (state.user?.role !== "teacher") return;
    if (!confirm("Delete this batch? This cannot be undone.")) return;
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

  // Old recordings saved before this fix only had a temporary blob: link that dies on reload.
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
  bindSilentFocusObserver();
  showIntroSplash(() => {
    if (state.user) {
      syncFromBackend().then(() => window.goHome());
    } else {
      renderAuthScreen();
    }
    window.checkForAppUpdate(false);
  });
})();
