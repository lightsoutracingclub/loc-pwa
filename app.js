/* =========================================================
   判車助手 — LightsOUT Steward Tools PWA Application Logic
   Full parity with desktop steward_helper.py + mobile UX
   ========================================================= */

(() => {
  "use strict";

  const STORAGE_KEY = "loc_steward_pwa_state_v1";
  const SETTINGS_VERSION = 3;
  const MIN_TURNS = 1;
  const MAX_TURNS = 40;

  // Exact defaults matching constants.py + steward_helper.py
  const DEFAULT_CLASSES = [
    "Performance Class",
    "Development Class",
    "Class A",
    "Class B",
    "Class C +",
    "Class C",
    "200CC 娛樂車",
    "GX270",
    "Rotax",
  ];

  const DEFAULT_SESSIONS = ["練習", "排位", "初賽", "決賽"];

  // State
  let state = {
    events: [], // [{ id, time, class_name, session, turn, kart, summary, note, steward, investigated }]
    classes: [...DEFAULT_CLASSES],
    selectedClass: DEFAULT_CLASSES[0],
    sessions: [...DEFAULT_SESSIONS],
    selectedSession: DEFAULT_SESSIONS[0],
    stewardName: "",
    turnCount: 12,
    theme: "dark",
    sortNewestFirst: true,
    filterClass: "ALL",
    filterSession: "ALL",
    trackCollapsed: false,
  };

  const TRACK_MAP_KEY = "loc_steward_trackmap_v1";
  const DEFAULT_TURN = "T1";

  let selectedTurns = [];
  let viewerZoom = 1;

  let isLiveTime = true;
  let clockTimer = null;
  let toastTimer = null;
  let undoAction = null;
  let deferredInstallPrompt = null;

  // DOM references
  const $ = (id) => document.getElementById(id);

  const els = {
    metaThemeColor: $("metaThemeColor"),
    networkDot: $("networkDot"),
    headerStewardBtn: $("headerStewardBtn"),
    headerStewardName: $("headerStewardName"),
    headerClockBtn: $("headerClockBtn"),
    headerClock: $("headerClock"),
    themeToggleBtn: $("themeToggleBtn"),
    themeIcon: $("themeIcon"),
    settingsBtn: $("settingsBtn"),

    installBanner: $("installBanner"),
    installPromptBtn: $("installPromptBtn"),
    dismissInstallBtn: $("dismissInstallBtn"),
    settingsInstallBtn: $("settingsInstallBtn"),

    classSelect: $("classSelect"),
    quickAddClassBtn: $("quickAddClassBtn"),
    sessionSelect: $("sessionSelect"),
    quickAddSessionBtn: $("quickAddSessionBtn"),
    timeInput: $("timeInput"),
    timeModeTag: $("timeModeTag"),
    refreshTimeBtn: $("refreshTimeBtn"),
    kartInput: $("kartInput"),
    clearKartBtn: $("clearKartBtn"),

    turnGrid: $("turnGrid"),
    turnCountBadge: $("turnCountBadge"),
    clearTurnsBtn: $("clearTurnsBtn"),
    turnConfigShortcutBtn: $("turnConfigShortcutBtn"),

    // Track map
    trackUploadLabel: $("trackUploadLabel"),
    trackUploadInput: $("trackUploadInput"),
    trackViewBtn: $("trackViewBtn"),
    trackRemoveBtn: $("trackRemoveBtn"),
    trackToggleBtn: $("trackToggleBtn"),
    trackBody: $("trackBody"),
    trackEmpty: $("trackEmpty"),
    trackMapFrame: $("trackMapFrame"),
    trackMapImg: $("trackMapImg"),

    // Track map viewer
    viewerModal: $("viewerModal"),
    viewerScroll: $("viewerScroll"),
    viewerImg: $("viewerImg"),
    viewerZoomIn: $("viewerZoomIn"),
    viewerZoomOut: $("viewerZoomOut"),
    viewerZoomLabel: $("viewerZoomLabel"),
    viewerTurnGrid: $("viewerTurnGrid"),

    recordPreview: $("recordPreview"),
    eventGrid: $("eventGrid"),
    customEventBtn: $("customEventBtn"),

    eventCountBadge: $("eventCountBadge"),
    filterClassSelect: $("filterClassSelect"),
    filterSessionSelect: $("filterSessionSelect"),
    sortToggleBtn: $("sortToggleBtn"),
    exportCsvBtn: $("exportCsvBtn"),
    shareLogBtn: $("shareLogBtn"),
    clearAllBtn: $("clearAllBtn"),
    timelineList: $("timelineList"),

    toast: $("toast"),
    toastMsg: $("toastMsg"),
    toastUndoBtn: $("toastUndoBtn"),

    // Edit Modal
    editModal: $("editModal"),
    editEventId: $("editEventId"),
    editTime: $("editTime"),
    editClass: $("editClass"),
    editSession: $("editSession"),
    editSteward: $("editSteward"),
    editTurn: $("editTurn"),
    editKart: $("editKart"),
    editSummary: $("editSummary"),
    editNote: $("editNote"),
    editDeleteBtn: $("editDeleteBtn"),
    editSaveBtn: $("editSaveBtn"),

    // Custom Event Modal
    customEventModal: $("customEventModal"),
    customPresetChips: $("customPresetChips"),
    customSummaryInput: $("customSummaryInput"),
    customNoteInput: $("customNoteInput"),
    confirmCustomEventBtn: $("confirmCustomEventBtn"),

    // Settings Modal
    settingsModal: $("settingsModal"),
    settingsStewardInput: $("settingsStewardInput"),
    saveStewardBtn: $("saveStewardBtn"),
    turnMinusBtn: $("turnMinusBtn"),
    turnPlusBtn: $("turnPlusBtn"),
    turnCountInput: $("turnCountInput"),
    turnCountOptions: $("turnCountOptions"),
    newClassInput: $("newClassInput"),
    addClassBtn: $("addClassBtn"),
    classTagList: $("classTagList"),
    resetClassesBtn: $("resetClassesBtn"),
    importJsonInput: $("importJsonInput"),
    exportJsonBtn: $("exportJsonBtn"),

    // Steward Welcome Modal
    stewardModal: $("stewardModal"),
    welcomeStewardInput: $("welcomeStewardInput"),
    confirmStewardBtn: $("confirmStewardBtn"),
  };

  // ---------------- Utilities ----------------
  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function nowTimeStr() {
    const d = new Date();
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }

  function todayStamp() {
    const d = new Date();
    return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
  }

  function genId() {
    return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function clampTurnCount(val) {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n)) return 12;
    return Math.min(MAX_TURNS, Math.max(MIN_TURNS, n));
  }

  function normalizeTurn(raw) {
    const cleaned = (raw || "").trim().toUpperCase();
    if (!cleaned || cleaned === "T") {
      return "T1";
    }
    if (/^\d+$/.test(cleaned)) {
      return `T${cleaned}`;
    }
    return cleaned;
  }

  function normalizeKart(raw) {
    const cleaned = (raw || "").trim();
    return cleaned || "N/A";
  }

  function classifyEventType(summary) {
    const s = (summary || "").toLowerCase();
    if (s.includes("起步") || s.includes("starting") || s.includes("jump")) return "start";
    if (s.includes("碰撞") || s.includes("collision")) return "collision";
    if (s.includes("危險") || s.includes("dangerous")) return "danger";
    if (s.includes("旗號") || s.includes("flag")) return "flag";
    if (s.includes("賽道範圍") || s.includes("track limit")) return "track";
    return "custom";
  }

  function haptic(pattern = 25) {
    if (navigator.vibrate) {
      try {
        navigator.vibrate(pattern);
      } catch (_) {}
    }
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function csvEscape(val) {
    const s = String(val ?? "");
    if (/[",\r\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  // ---------------- Persistence ----------------
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.events)) {
        state.events = parsed.events.map((ev) => ({
          id: ev.id || genId(),
          time: ev.time || "",
          class_name: ev.class_name || DEFAULT_CLASSES[0],
          session: ev.session || DEFAULT_SESSIONS[0],
          turn: ev.turn || "T1",
          kart: ev.kart || "N/A",
          summary: ev.summary || "",
          note: ev.note || "",
          steward: ev.steward || "",
          investigated: Boolean(ev.investigated),
        }));
      }
      if (Array.isArray(parsed.classes) && parsed.classes.length > 0) {
        state.classes = parsed.classes;
      }
      if (parsed.selectedClass && state.classes.includes(parsed.selectedClass)) {
        state.selectedClass = parsed.selectedClass;
      } else {
        state.selectedClass = state.classes[0];
      }
      if (Array.isArray(parsed.sessions) && parsed.sessions.length > 0) {
        state.sessions = parsed.sessions;
      }
      if (parsed.selectedSession && state.sessions.includes(parsed.selectedSession)) {
        state.selectedSession = parsed.selectedSession;
      } else {
        state.selectedSession = state.sessions[0];
      }
      if (typeof parsed.stewardName === "string") {
        state.stewardName = parsed.stewardName.trim();
      }
      if (parsed.settingsVersion === SETTINGS_VERSION && typeof parsed.turnCount === "number") {
        state.turnCount = clampTurnCount(parsed.turnCount);
      }
      if (parsed.theme === "light" || parsed.theme === "dark") {
        state.theme = parsed.theme;
      }
      if (typeof parsed.sortNewestFirst === "boolean") {
        state.sortNewestFirst = parsed.sortNewestFirst;
      }
      if (typeof parsed.trackCollapsed === "boolean") {
        state.trackCollapsed = parsed.trackCollapsed;
      }
    } catch (e) {
      console.warn("Failed to load state:", e);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, settingsVersion: SETTINGS_VERSION }));
    } catch (e) {
      console.warn("Failed to save state:", e);
    }
  }

  // ---------------- Theme & Network ----------------
  function applyTheme() {
    document.body.setAttribute("data-theme", state.theme);
    els.themeIcon.textContent = state.theme === "dark" ? "☀️" : "🌙";
    els.metaThemeColor.setAttribute("content", state.theme === "dark" ? "#0B0D12" : "#D9161F");
  }

  function updateNetworkStatus() {
    const online = navigator.onLine;
    els.networkDot.classList.toggle("offline", !online);
    els.networkDot.title = online ? "已連線 · 可離線使用" : "離線模式 · 本機自動存檔";
  }

  function renderStewardIdentity() {
    els.headerStewardName.textContent = state.stewardName || "點此設定名稱";
    if (document.activeElement !== els.settingsStewardInput) {
      els.settingsStewardInput.value = state.stewardName || "";
    }
  }

  function renderSessionSelects() {
    const optionsHtml = state.sessions
      .map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`)
      .join("");

    els.sessionSelect.innerHTML = optionsHtml;
    if (!state.sessions.includes(state.selectedSession)) {
      state.selectedSession = state.sessions[0] || DEFAULT_SESSIONS[0];
    }
    els.sessionSelect.value = state.selectedSession;
    els.editSession.innerHTML = optionsHtml;

    const filterSessions = Array.from(
      new Set([...state.sessions, ...state.events.map((e) => e.session).filter(Boolean)])
    );
    els.filterSessionSelect.innerHTML =
      `<option value="ALL">全部節數</option>` +
      filterSessions.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");
    if (state.filterSession !== "ALL" && !filterSessions.includes(state.filterSession)) {
      state.filterSession = "ALL";
    }
    els.filterSessionSelect.value = state.filterSession;
  }

  // ---------------- Live Clock ----------------
  function setLiveMode(live) {
    isLiveTime = live;
    els.headerClockBtn.classList.toggle("manual", !live);
    els.timeModeTag.classList.toggle("manual", !live);
    els.timeModeTag.textContent = live ? "即時" : "手動";
    if (live) {
      const t = nowTimeStr();
      els.timeInput.value = t;
      els.headerClock.textContent = t;
    }
  }

  function startClock() {
    const tick = () => {
      const t = nowTimeStr();
      els.headerClock.textContent = t;
      if (isLiveTime && document.activeElement !== els.timeInput) {
        els.timeInput.value = t;
      }
    };
    tick();
    clockTimer = setInterval(tick, 500);
  }

  // ---------------- Render Helpers ----------------
  function renderClassSelects() {
    const optionsHtml = state.classes
      .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
      .join("");

    els.classSelect.innerHTML = optionsHtml;
    if (!state.classes.includes(state.selectedClass)) {
      state.selectedClass = state.classes[0] || "Performance Class";
    }
    els.classSelect.value = state.selectedClass;

    els.editClass.innerHTML = optionsHtml;

    const filterClasses = Array.from(
      new Set([...state.classes, ...state.events.map((e) => e.class_name).filter(Boolean)])
    );
    els.filterClassSelect.innerHTML =
      `<option value="ALL">全部組別</option>` +
      filterClasses.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
    if (state.filterClass !== "ALL" && !filterClasses.includes(state.filterClass)) {
      state.filterClass = "ALL";
    }
    els.filterClassSelect.value = state.filterClass;
  }

  function turnSortKey(t) {
    const m = /^T(\d+)$/.exec(t);
    if (m) return Number(m[1]);
    if (t === "PIT") return 9999;
    return 5000;
  }

  function formatSelectedTurns() {
    if (selectedTurns.length === 0) return DEFAULT_TURN;
    return [...selectedTurns].sort((a, b) => turnSortKey(a) - turnSortKey(b)).join("-");
  }

  function renderTurnGrid() {
    const maxNum = state.turnCount;
    els.turnCountBadge.textContent = String(maxNum);

    // Drop any selected turn that exceeds the new turnCount
    selectedTurns = selectedTurns.filter((t) => {
      const m = /^T(\d+)$/.exec(t);
      return !m || Number(m[1]) <= maxNum;
    });

    let html = "";
    for (let i = 1; i <= maxNum; i++) {
      const label = `T${i}`;
      const isActive = selectedTurns.includes(label);
      html += `<button type="button" class="turn-btn${isActive ? " active" : ""}" data-turn="${label}">${label}</button>`;
    }
    html += `<button type="button" class="turn-btn${selectedTurns.includes("PIT") ? " active" : ""}" data-turn="PIT">Pit</button>`;

    els.turnGrid.innerHTML = html;
    els.viewerTurnGrid.innerHTML = html;
    syncTurnSelectionUI();
  }

  function syncTurnSelectionUI() {
    [els.turnGrid, els.viewerTurnGrid].forEach((container) => {
      container.querySelectorAll(".turn-btn").forEach((btn) => {
        btn.classList.toggle("active", selectedTurns.includes(btn.dataset.turn));
      });
    });
    els.clearTurnsBtn.classList.toggle("hidden", selectedTurns.length === 0);
    updateRecordPreview();
  }

  function toggleTurn(turnStr) {
    if (!turnStr) return;
    const idx = selectedTurns.indexOf(turnStr);
    if (idx >= 0) {
      selectedTurns.splice(idx, 1);
    } else {
      selectedTurns.push(turnStr);
    }
    syncTurnSelectionUI();
  }

  function clearSelectedTurns() {
    selectedTurns = [];
    syncTurnSelectionUI();
  }

  function applyTurnCount(newCount) {
    state.turnCount = clampTurnCount(newCount);
    saveState();
    renderTurnGrid();
    renderSettingsModal();
  }

  function updateRecordPreview() {
    const turn = formatSelectedTurns();
    const kart = normalizeKart(els.kartInput.value);
    const kartDisplay = kart === "N/A" ? "N/A" : `#${kart}`;
    els.recordPreview.textContent = `將記錄：${turn} · ${kartDisplay}`;
  }

  function renderTimeline() {
    const total = state.events.length;
    els.eventCountBadge.textContent = String(total);
    els.sortToggleBtn.textContent = state.sortNewestFirst ? "最新 ↓" : "順序 ↑";

    let items = state.events.map((ev, idx) => ({ ...ev, seq: idx + 1 }));
    if (state.filterClass !== "ALL") {
      items = items.filter((ev) => ev.class_name === state.filterClass);
    }
    if (state.filterSession !== "ALL") {
      items = items.filter((ev) => (ev.session || DEFAULT_SESSIONS[0]) === state.filterSession);
    }
    if (state.sortNewestFirst) {
      items.reverse();
    }

    if (items.length === 0) {
      els.timelineList.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🏁</div>
          <p>${total === 0 ? "尚未記錄任何事件，點擊上方事件按鈕即可即時記時存檔。" : "此篩選條件目前沒有事件記錄。"}</p>
        </div>
      `;
      return;
    }

    els.timelineList.innerHTML = items
      .map((ev) => {
        const type = classifyEventType(ev.summary);
        const kartDisplay = ev.kart && ev.kart !== "N/A" ? `#${ev.kart}` : "N/A";
        const sessionHtml = ev.session
          ? `<span class="pill pill-session">${escapeHtml(ev.session)}</span>`
          : "";
        const stewardHtml = ev.steward
          ? `<span class="pill pill-steward">👤 ${escapeHtml(ev.steward)}</span>`
          : "";
        const noteHtml = ev.note
          ? `<div class="event-card-note">📝 ${escapeHtml(ev.note)}</div>`
          : "";
        const doneClass = ev.investigated ? " investigated" : "";
        const invBtnClass = ev.investigated ? " done" : "";
        const invBtnText = ev.investigated ? "✓ 已調查" : "已調查";

        return `
          <article class="event-card${doneClass}" data-id="${escapeHtml(ev.id)}" data-type="${type}">
            <div class="event-card-top">
              <div class="event-meta-left">
                <span class="ev-seq mono">#${ev.seq}</span>
                <span class="ev-time mono">${escapeHtml(ev.time)}</span>
                <span class="pill pill-turn mono">${escapeHtml(ev.turn)}</span>
                <span class="pill pill-kart mono">${escapeHtml(kartDisplay)}</span>
                ${sessionHtml}
                <span class="pill pill-class">${escapeHtml(ev.class_name)}</span>
                ${stewardHtml}
              </div>
              <div class="event-card-actions">
                <button type="button" class="investigated-btn${invBtnClass}" data-action="toggle-investigated" data-id="${escapeHtml(ev.id)}" aria-pressed="${ev.investigated ? "true" : "false"}">${invBtnText}</button>
                <button type="button" class="card-icon-btn" data-action="edit" data-id="${escapeHtml(ev.id)}" title="編輯" aria-label="編輯">✏️</button>
                <button type="button" class="card-icon-btn" data-action="delete" data-id="${escapeHtml(ev.id)}" title="刪除" aria-label="刪除">🗑️</button>
              </div>
            </div>
            <div class="event-card-summary">${escapeHtml(ev.summary)}</div>
            ${noteHtml}
          </article>
        `;
      })
      .join("");
  }

  function renderSettingsModal() {
    renderStewardIdentity();
    if (document.activeElement !== els.turnCountInput) {
      els.turnCountInput.value = String(state.turnCount);
    }
    els.turnCountOptions.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.turns) === state.turnCount);
    });

    els.classTagList.innerHTML = state.classes
      .map(
        (c, idx) => `
        <span class="class-tag">
          ${escapeHtml(c)}
          ${state.classes.length > 1 ? `<button type="button" data-remove-class="${idx}" aria-label="移除 ${escapeHtml(c)}">✕</button>` : ""}
        </span>
      `
      )
      .join("");
  }

  // ---------------- Toast ----------------
  function showToast(message, onUndo = null) {
    clearTimeout(toastTimer);
    els.toastMsg.textContent = message;
    undoAction = onUndo;
    els.toastUndoBtn.classList.toggle("hidden", !onUndo);
    els.toast.classList.remove("hidden");
    toastTimer = setTimeout(() => {
      els.toast.classList.add("hidden");
      undoAction = null;
    }, onUndo ? 5000 : 2800);
  }

  // ---------------- Core Actions ----------------
  function recordEvent(summary, note = "", triggerBtn = null) {
    const tStr = isLiveTime ? nowTimeStr() : (els.timeInput.value.trim() || nowTimeStr());
    if (isLiveTime) {
      els.timeInput.value = tStr;
    }

    const clsStr = els.classSelect.value.trim() || state.classes[0] || "";
    const sessionStr = els.sessionSelect.value.trim() || state.sessions[0] || DEFAULT_SESSIONS[0];
    const kartStr = normalizeKart(els.kartInput.value);
    const turnStr = formatSelectedTurns();

    const ev = {
      id: genId(),
      time: tStr,
      class_name: clsStr,
      session: sessionStr,
      turn: turnStr,
      kart: kartStr,
      summary: summary.trim(),
      note: (note || "").trim(),
      steward: state.stewardName || "未命名",
      investigated: false,
    };

    state.events.push(ev);
    saveState();
    renderClassSelects();
    renderSessionSelects();
    renderTimeline();

    // Reset kart and turn matching desktop steward_helper.py behavior
    els.kartInput.value = "";
    clearSelectedTurns();

    // Subtle button flash + haptic (no bottom toast bar blocking timeline)
    haptic(28);
    if (triggerBtn) {
      triggerBtn.classList.remove("flash");
      void triggerBtn.offsetWidth;
      triggerBtn.classList.add("flash");
    }
  }

  function toggleInvestigated(id) {
    const ev = state.events.find((e) => e.id === id);
    if (!ev) return;
    ev.investigated = !ev.investigated;
    saveState();
    renderTimeline();
    haptic(15);
  }

  function deleteEventById(id) {
    const idx = state.events.findIndex((e) => e.id === id);
    if (idx === -1) return;
    const removed = state.events.splice(idx, 1)[0];
    saveState();
    renderTimeline();
    haptic(18);
    showToast(`已刪除 ${removed.time} · ${removed.turn} 記錄`, () => {
      state.events.splice(idx, 0, removed);
      saveState();
      renderTimeline();
      showToast("已還原該筆記錄");
    });
  }

  function clearAllEvents() {
    if (state.events.length === 0) {
      showToast("目前沒有任何事件記錄");
      return;
    }
    if (!confirm(`確定要清空全部 ${state.events.length} 筆事件記錄嗎？`)) {
      return;
    }
    const backup = [...state.events];
    state.events = [];
    saveState();
    renderClassSelects();
    renderTimeline();
    showToast("已清空全部記錄", () => {
      state.events = backup;
      saveState();
      renderClassSelects();
      renderTimeline();
      showToast("已還原全部記錄");
    });
  }

  // ---------------- Modals ----------------
  function openModal(modalEl) {
    modalEl.classList.remove("hidden");
  }

  function closeModal(modalEl) {
    modalEl.classList.add("hidden");
  }

  function openEditModal(id) {
    const ev = state.events.find((e) => e.id === id);
    if (!ev) return;

    if (ev.class_name && !state.classes.includes(ev.class_name)) {
      const opt = document.createElement("option");
      opt.value = ev.class_name;
      opt.textContent = ev.class_name;
      els.editClass.appendChild(opt);
    }
    const evSession = ev.session || DEFAULT_SESSIONS[0];
    if (evSession && !state.sessions.includes(evSession)) {
      const opt = document.createElement("option");
      opt.value = evSession;
      opt.textContent = evSession;
      els.editSession.appendChild(opt);
    }

    els.editEventId.value = ev.id;
    els.editTime.value = ev.time;
    els.editClass.value = ev.class_name;
    els.editSession.value = evSession;
    els.editSteward.value = ev.steward || "";
    els.editTurn.value = ev.turn;
    els.editKart.value = ev.kart === "N/A" ? "" : ev.kart;
    els.editSummary.value = ev.summary;
    els.editNote.value = ev.note || "";
    openModal(els.editModal);
  }

  function saveEditedEvent() {
    const id = els.editEventId.value;
    const ev = state.events.find((e) => e.id === id);
    if (!ev) return;

    const summary = els.editSummary.value.trim();
    if (!summary) {
      alert("請填寫違規事件類型！");
      return;
    }

    ev.time = els.editTime.value.trim() || ev.time;
    ev.class_name = els.editClass.value.trim() || ev.class_name;
    ev.session = els.editSession.value.trim() || ev.session || DEFAULT_SESSIONS[0];
    ev.steward = els.editSteward.value.trim();
    ev.turn = normalizeTurn(els.editTurn.value);
    ev.kart = normalizeKart(els.editKart.value);
    ev.summary = summary;
    ev.note = els.editNote.value.trim();

    saveState();
    renderClassSelects();
    renderSessionSelects();
    renderTimeline();
    closeModal(els.editModal);
    showToast("已更新事件記錄");
  }

  // ---------------- Export & Share ----------------
  function exportCsv() {
    if (state.events.length === 0) {
      showToast("目前沒有任何事件記錄可供導出！");
      return;
    }

    const hasNotes = state.events.some((ev) => ev.note && ev.note.trim() !== "");
    const headers = [
      "發生時間",
      "賽事組別",
      "比賽節數",
      "彎道號碼 (Turn)",
      "涉及車號",
      "違規事件類型",
      "記錄人 (Steward)",
      "調查狀態",
    ];
    if (hasNotes) headers.push("備註");

    const rows = [headers.map(csvEscape).join(",")];
    for (const ev of state.events) {
      const row = [
        ev.time || "",
        ev.class_name || "",
        ev.session || "",
        ev.turn || "",
        ev.kart || "N/A",
        ev.summary || "",
        ev.steward || "",
        ev.investigated ? "已調查" : "待調查",
      ];
      if (hasNotes) row.push(ev.note || "");
      rows.push(row.map(csvEscape).join(","));
    }

    const csvContent = "\uFEFF" + rows.join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const filename = `CCTV_Log_${todayStamp()}.csv`;

    triggerDownload(blob, filename);
    showToast(`已導出 ${filename}`);
  }

  async function shareOrCopySummary() {
    if (state.events.length === 0) {
      showToast("目前沒有任何事件記錄可分享！");
      return;
    }

    const lines = [
      `【LightsOUT 判車助手 事件記錄】(${todayStamp()})`,
      `共 ${state.events.length} 筆事件：`,
      "",
    ];

    state.events.forEach((ev, idx) => {
      const kart = ev.kart && ev.kart !== "N/A" ? `#${ev.kart}` : "N/A";
      const sessPart = ev.session ? `[${ev.session}] ` : "";
      const stewardPart = ev.steward ? ` (記錄: ${ev.steward})` : "";
      const invPart = ev.investigated ? " [已調查]" : "";
      const notePart = ev.note ? ` | 備註: ${ev.note}` : "";
      lines.push(
        `${idx + 1}. [${ev.time}] ${ev.class_name} ${sessPart}| ${ev.turn} | ${kart} — ${ev.summary}${stewardPart}${invPart}${notePart}`
      );
    });

    const text = lines.join("\n");

    if (navigator.share) {
      try {
        await navigator.share({
          title: `判車助手 事件記錄 (${todayStamp()})`,
          text,
        });
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      showToast("已複製事件清單文字，可直接貼上 WhatsApp / 群組！");
    } catch (_) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      showToast("已複製事件清單文字！");
    }
  }

  function exportJsonBackup() {
    const payload = {
      exported_at: new Date().toISOString(),
      source: "LightsOUT Steward Tools PWA",
      steward: state.stewardName,
      classes: state.classes,
      sessions: state.sessions,
      steward_state: {
        events_data: state.events.map(({ time, class_name, session, turn, kart, summary, note, steward, investigated }) => ({
          time,
          class_name,
          session: session || "",
          turn,
          kart,
          summary,
          steward: steward || "",
          investigated: Boolean(investigated),
          ...(note ? { note } : {}),
        })),
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const filename = `LightsOUT_Steward_Backup_${todayStamp()}.json`;
    triggerDownload(blob, filename);
    showToast(`已匯出備份 ${filename}`);
  }

  function importJsonFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || "{}"));
        let importedClasses = [];
        let importedEvents = [];

        if (Array.isArray(data.ballast_tabs)) {
          data.ballast_tabs.forEach((t) => {
            if (t && t.tab_title && !importedClasses.includes(t.tab_title)) {
              importedClasses.push(t.tab_title.trim());
            }
          });
        }
        if (Array.isArray(data.classes)) {
          data.classes.forEach((c) => {
            if (c && !importedClasses.includes(c)) importedClasses.push(String(c).trim());
          });
        }

        const rawEvents =
          (data.steward_state && Array.isArray(data.steward_state.events_data) && data.steward_state.events_data) ||
          (Array.isArray(data.events_data) && data.events_data) ||
          (Array.isArray(data.events) && data.events) ||
          [];

        importedEvents = rawEvents.map((ev) => ({
          id: genId(),
          time: ev.time || "",
          class_name: ev.class_name || state.selectedClass,
          session: ev.session || state.selectedSession || DEFAULT_SESSIONS[0],
          turn: ev.turn || "T1",
          kart: ev.kart || "N/A",
          summary: ev.summary || "",
          note: ev.note || "",
          steward: ev.steward || data.steward || "",
          investigated: Boolean(ev.investigated),
        }));

        if (Array.isArray(data.sessions) && data.sessions.length > 0) {
          state.sessions = Array.from(new Set([...state.sessions, ...data.sessions.map((s) => String(s).trim()).filter(Boolean)]));
        }

        if (importedClasses.length > 0) {
          state.classes = Array.from(new Set([...importedClasses, ...state.classes]));
          state.selectedClass = importedClasses[0];
        }

        if (importedEvents.length > 0) {
          const replace =
            state.events.length === 0 ||
            confirm(
              `偵測到 ${importedEvents.length} 筆事件記錄。\n按「確定」覆蓋現有記錄，按「取消」附加合併到現有記錄後方。`
            );
          state.events = replace ? importedEvents : [...state.events, ...importedEvents];
        }

        saveState();
        renderClassSelects();
        renderSessionSelects();
        renderSettingsModal();
        renderTimeline();
        showToast(
          `同步完成：${importedClasses.length > 0 ? `已載入 ${importedClasses.length} 個組別` : ""}${
            importedClasses.length > 0 && importedEvents.length > 0 ? "、" : ""
          }${importedEvents.length > 0 ? `${importedEvents.length} 筆事件` : importedClasses.length === 0 ? "未發現可匯入資料" : ""}`
        );
      } catch (err) {
        alert("JSON 檔案格式無效，請確認是否為 LOC 狀態檔或備份檔。");
      }
    };
    reader.readAsText(file, "utf-8");
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 300);
  }

  // ---------------- Event Listeners ----------------
  function bindEvents() {
    window.addEventListener("online", updateNetworkStatus);
    window.addEventListener("offline", updateNetworkStatus);

    // Theme toggle
    els.themeToggleBtn.addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      applyTheme();
      saveState();
    });

    // Header clock toggle live/manual
    els.headerClockBtn.addEventListener("click", () => {
      setLiveMode(!isLiveTime);
      showToast(isLiveTime ? "已恢復自動即時時間" : "已鎖定手動時間（方便事後翻查輸入）");
    });

    els.timeInput.addEventListener("focus", () => {
      if (isLiveTime) {
        setLiveMode(false);
      }
      els.timeInput.select();
    });

    els.refreshTimeBtn.addEventListener("click", () => {
      setLiveMode(true);
      haptic(15);
      showToast(`時間已刷新為 ${els.timeInput.value}`);
    });

    // Class selection
    els.classSelect.addEventListener("change", () => {
      state.selectedClass = els.classSelect.value;
      saveState();
    });

    els.quickAddClassBtn.addEventListener("click", () => {
      const name = prompt("請輸入新賽事組別名稱 (例：X30 / 200CC / Class D)：");
      if (name && name.trim()) {
        const cleaned = name.trim();
        if (!state.classes.includes(cleaned)) {
          state.classes.unshift(cleaned);
        }
        state.selectedClass = cleaned;
        saveState();
        renderClassSelects();
        showToast(`已切換至組別：${cleaned}`);
      }
    });

    // Session selection
    els.sessionSelect.addEventListener("change", () => {
      state.selectedSession = els.sessionSelect.value;
      saveState();
    });

    els.quickAddSessionBtn.addEventListener("click", () => {
      const name = prompt("請輸入新比賽節數名稱 (例：熱身、反跑決賽、衝刺賽)：");
      if (name && name.trim()) {
        const cleaned = name.trim();
        if (!state.sessions.includes(cleaned)) {
          state.sessions.push(cleaned);
        }
        state.selectedSession = cleaned;
        saveState();
        renderSessionSelects();
        showToast(`已切換至比賽節數：${cleaned}`);
      }
    });

    // Kart controls — keep cursor at end so "," and "/" never select existing digits on mobile
    els.kartInput.addEventListener("input", updateRecordPreview);

    document.querySelectorAll(".sep-btn").forEach((btn) => {
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", () => {
        const sep = btn.dataset.append || ", ";
        const cur = els.kartInput.value.trim();
        if (cur && !cur.endsWith(",") && !cur.endsWith("/")) {
          els.kartInput.value = cur + sep;
        }
        const end = els.kartInput.value.length;
        els.kartInput.focus();
        try {
          els.kartInput.setSelectionRange(end, end);
        } catch (_) {}
        updateRecordPreview();
      });
    });

    els.clearKartBtn.addEventListener("mousedown", (e) => e.preventDefault());
    els.clearKartBtn.addEventListener("click", () => {
      els.kartInput.value = "";
      els.kartInput.focus();
      updateRecordPreview();
    });

    // Turn button grids (multi-select: e.g. T1 + T2 => T1-T2)
    const onTurnBtnClick = (e) => {
      const btn = e.target.closest(".turn-btn");
      if (!btn) return;
      toggleTurn(btn.dataset.turn);
      haptic(12);
    };
    els.turnGrid.addEventListener("click", onTurnBtnClick);
    els.viewerTurnGrid.addEventListener("click", onTurnBtnClick);

    els.clearTurnsBtn.addEventListener("click", () => {
      clearSelectedTurns();
      haptic(10);
    });

    // Shortcut to configure turn count
    els.turnConfigShortcutBtn.addEventListener("click", () => {
      renderSettingsModal();
      openModal(els.settingsModal);
      setTimeout(() => els.turnCountInput.select(), 80);
    });

    // Track map
    els.trackUploadInput.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) handleTrackMapUpload(file);
      e.target.value = "";
    });
    els.trackToggleBtn.addEventListener("click", () => {
      state.trackCollapsed = !state.trackCollapsed;
      saveState();
      renderTrackMap();
    });
    els.trackRemoveBtn.addEventListener("click", () => {
      if (!confirm("確定要移除目前的賽道圖嗎？")) return;
      localStorage.removeItem(TRACK_MAP_KEY);
      renderTrackMap();
      showToast("已移除賽道圖");
    });
    els.trackViewBtn.addEventListener("click", openViewer);
    els.trackMapFrame.addEventListener("click", openViewer);
    els.viewerZoomIn.addEventListener("click", () => setViewerZoom(viewerZoom + 0.5));
    els.viewerZoomOut.addEventListener("click", () => setViewerZoom(viewerZoom - 0.5));
    els.viewerImg.addEventListener("dblclick", () => setViewerZoom(viewerZoom > 1 ? 1 : 2));

    // Quick Event buttons
    els.eventGrid.addEventListener("click", (e) => {
      const btn = e.target.closest(".ev-btn");
      if (!btn) return;
      if (btn.id === "customEventBtn") {
        els.customSummaryInput.value = "";
        els.customNoteInput.value = "";
        openModal(els.customEventModal);
        setTimeout(() => els.customSummaryInput.focus(), 80);
        return;
      }
      const desc = btn.dataset.event;
      if (desc) {
        recordEvent(desc, "", btn);
      }
    });

    // Custom event modal
    els.customPresetChips.addEventListener("click", (e) => {
      const chip = e.target.closest(".chip-btn");
      if (!chip) return;
      els.customSummaryInput.value = chip.dataset.preset || chip.textContent;
      els.customSummaryInput.focus();
    });

    els.confirmCustomEventBtn.addEventListener("click", () => {
      const desc = els.customSummaryInput.value.trim();
      if (!desc) {
        alert("請選擇或輸入事件描述！");
        return;
      }
      const note = els.customNoteInput.value.trim();
      closeModal(els.customEventModal);
      recordEvent(desc, note);
    });

    // Timeline interactions
    els.filterClassSelect.addEventListener("change", () => {
      state.filterClass = els.filterClassSelect.value;
      renderTimeline();
    });

    els.filterSessionSelect.addEventListener("change", () => {
      state.filterSession = els.filterSessionSelect.value;
      renderTimeline();
    });

    els.sortToggleBtn.addEventListener("click", () => {
      state.sortNewestFirst = !state.sortNewestFirst;
      saveState();
      renderTimeline();
    });

    els.exportCsvBtn.addEventListener("click", exportCsv);
    els.shareLogBtn.addEventListener("click", shareOrCopySummary);
    els.clearAllBtn.addEventListener("click", clearAllEvents);

    els.timelineList.addEventListener("click", (e) => {
      const actionBtn = e.target.closest("[data-action]");
      if (actionBtn) {
        e.stopPropagation();
        const { action, id } = actionBtn.dataset;
        if (action === "toggle-investigated") toggleInvestigated(id);
        if (action === "delete") deleteEventById(id);
        if (action === "edit") openEditModal(id);
        return;
      }
      const card = e.target.closest(".event-card");
      if (card) {
        openEditModal(card.dataset.id);
      }
    });

    // Toast undo
    els.toastUndoBtn.addEventListener("click", () => {
      if (typeof undoAction === "function") {
        const fn = undoAction;
        undoAction = null;
        els.toast.classList.add("hidden");
        fn();
      }
    });

    // Edit Modal actions
    els.editSaveBtn.addEventListener("click", saveEditedEvent);
    els.editDeleteBtn.addEventListener("click", () => {
      const id = els.editEventId.value;
      closeModal(els.editModal);
      deleteEventById(id);
    });

    // Steward name prompt & settings
    const openStewardPrompt = () => {
      els.welcomeStewardInput.value = state.stewardName || "";
      openModal(els.stewardModal);
      setTimeout(() => els.welcomeStewardInput.focus(), 80);
    };

    const submitStewardName = () => {
      const name = els.welcomeStewardInput.value.trim();
      if (!name) {
        alert("請先輸入你的名稱，方便在事件時間軸中標記記錄人！");
        els.welcomeStewardInput.focus();
        return;
      }
      state.stewardName = name;
      saveState();
      renderStewardIdentity();
      closeModal(els.stewardModal);
    };

    els.headerStewardBtn.addEventListener("click", openStewardPrompt);
    els.confirmStewardBtn.addEventListener("click", submitStewardName);
    els.welcomeStewardInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitStewardName();
      }
    });

    els.saveStewardBtn.addEventListener("click", () => {
      const name = els.settingsStewardInput.value.trim();
      if (!name) {
        alert("使用者名稱不能為空！");
        return;
      }
      state.stewardName = name;
      saveState();
      renderStewardIdentity();
      showToast(`已更新使用者名稱：${name}`);
    });

    els.settingsStewardInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        els.saveStewardBtn.click();
      }
    });

    // Settings Modal actions
    els.settingsBtn.addEventListener("click", () => {
      renderSettingsModal();
      openModal(els.settingsModal);
    });

    els.turnMinusBtn.addEventListener("click", () => {
      applyTurnCount(state.turnCount - 1);
      els.turnCountInput.value = String(state.turnCount);
    });

    els.turnPlusBtn.addEventListener("click", () => {
      applyTurnCount(state.turnCount + 1);
      els.turnCountInput.value = String(state.turnCount);
    });

    els.turnCountInput.addEventListener("change", () => {
      applyTurnCount(els.turnCountInput.value);
      els.turnCountInput.value = String(state.turnCount);
    });

    els.turnCountInput.addEventListener("input", () => {
      const v = Number(els.turnCountInput.value);
      if (Number.isFinite(v) && v >= MIN_TURNS && v <= MAX_TURNS) {
        applyTurnCount(v);
      }
    });

    els.turnCountOptions.addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      applyTurnCount(Number(btn.dataset.turns));
      els.turnCountInput.value = String(state.turnCount);
    });

    els.addClassBtn.addEventListener("click", () => {
      const name = els.newClassInput.value.trim();
      if (!name) return;
      if (!state.classes.includes(name)) {
        state.classes.push(name);
        saveState();
        renderClassSelects();
        renderSettingsModal();
        showToast(`已新增組別：${name}`);
      }
      els.newClassInput.value = "";
    });

    els.newClassInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        els.addClassBtn.click();
      }
    });

    els.classTagList.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-remove-class]");
      if (!btn || state.classes.length <= 1) return;
      const idx = Number(btn.dataset.removeClass);
      state.classes.splice(idx, 1);
      saveState();
      renderClassSelects();
      renderSettingsModal();
    });

    els.resetClassesBtn.addEventListener("click", () => {
      if (confirm("確定要還原為預設賽事組別清單嗎？")) {
        state.classes = [...DEFAULT_CLASSES];
        state.selectedClass = state.classes[0];
        saveState();
        renderClassSelects();
        renderSettingsModal();
        showToast("已還原預設組別");
      }
    });

    els.exportJsonBtn.addEventListener("click", exportJsonBackup);
    els.importJsonInput.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) {
        importJsonFile(file);
        e.target.value = "";
      }
    });

    // Generic modal close
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal($(btn.dataset.closeModal)));
    });
    [els.editModal, els.customEventModal, els.settingsModal, els.viewerModal].forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closeModal(backdrop);
      });
    });

    // PWA Install prompt handling
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (!sessionStorage.getItem("loc_install_dismissed")) {
        els.installBanner.classList.remove("hidden");
      }
      els.settingsInstallBtn.classList.remove("hidden");
    });

    const triggerInstall = async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      els.installBanner.classList.add("hidden");
      els.settingsInstallBtn.classList.add("hidden");
      if (outcome === "accepted") {
        showToast("🎉 已開始安裝判車助手！");
      }
    };

    els.installPromptBtn.addEventListener("click", triggerInstall);
    els.settingsInstallBtn.addEventListener("click", triggerInstall);
    els.dismissInstallBtn.addEventListener("click", () => {
      sessionStorage.setItem("loc_install_dismissed", "1");
      els.installBanner.classList.add("hidden");
    });

    window.addEventListener("appinstalled", () => {
      els.installBanner.classList.add("hidden");
      els.settingsInstallBtn.classList.add("hidden");
      showToast("✅ 判車助手已安裝至主畫面！");
    });
  }

  // ---------------- Track Map ----------------
  function renderTrackMap() {
    let dataUrl = null;
    try {
      dataUrl = localStorage.getItem(TRACK_MAP_KEY);
    } catch (_) {}
    const has = Boolean(dataUrl);

    if (has) {
      els.trackMapImg.src = dataUrl;
      els.viewerImg.src = dataUrl;
    } else {
      els.trackMapImg.removeAttribute("src");
      els.viewerImg.removeAttribute("src");
    }

    els.trackMapFrame.classList.toggle("hidden", !has);
    els.trackEmpty.classList.toggle("hidden", has);
    els.trackViewBtn.classList.toggle("hidden", !has);
    els.trackRemoveBtn.classList.toggle("hidden", !has);
    els.trackUploadLabel.textContent = has ? "📷 更換" : "📷 上傳";

    els.trackBody.classList.toggle("hidden", state.trackCollapsed);
    els.trackToggleBtn.textContent = state.trackCollapsed ? "展開 ▾" : "收起 ▴";
  }

  function compressImage(file, maxSide, quality) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("無法讀取圖片"));
      };
      img.src = url;
    });
  }

  async function handleTrackMapUpload(file) {
    if (!file.type.startsWith("image/")) {
      alert("請選擇圖片檔案 (JPG / PNG)。");
      return;
    }
    const attempts = [
      [1800, 0.88],
      [1400, 0.8],
      [1000, 0.72],
    ];
    for (const [maxSide, quality] of attempts) {
      try {
        const dataUrl = await compressImage(file, maxSide, quality);
        localStorage.setItem(TRACK_MAP_KEY, dataUrl);
        state.trackCollapsed = false;
        saveState();
        renderTrackMap();
        showToast("✓ 賽道圖已儲存，離線也能查看");
        return;
      } catch (err) {
        if (err && err.message === "無法讀取圖片") {
          alert("無法讀取此圖片，請改用 JPG 或 PNG 格式。");
          return;
        }
      }
    }
    alert("圖片太大無法儲存，請先裁切或改用較小的圖片。");
  }

  function setViewerZoom(z) {
    viewerZoom = Math.min(4, Math.max(1, z));
    els.viewerImg.style.width = `${viewerZoom * 100}%`;
    els.viewerZoomLabel.textContent = `${Math.round(viewerZoom * 100)}%`;
  }

  function openViewer() {
    if (!els.viewerImg.getAttribute("src")) return;
    setViewerZoom(1);
    openModal(els.viewerModal);
    const activeBtn = els.viewerTurnGrid.querySelector(".turn-btn.active");
    if (activeBtn) {
      activeBtn.scrollIntoView({ block: "nearest", inline: "center" });
    }
  }

  // ---------------- Service Worker ----------------
  function registerServiceWorker() {
    if ("serviceWorker" in navigator) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let reloaded = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!hadController || reloaded) return;
        reloaded = true;
        window.location.reload();
      });
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch((err) => {
          console.warn("SW registration failed:", err);
        });
      });
    }
  }

  // ---------------- Init ----------------
  function init() {
    loadState();
    applyTheme();
    updateNetworkStatus();
    renderStewardIdentity();
    renderClassSelects();
    renderSessionSelects();
    renderTurnGrid();
    renderTrackMap();
    updateRecordPreview();
    renderTimeline();
    setLiveMode(true);
    startClock();
    bindEvents();
    registerServiceWorker();

    // Ask for steward name on first use
    if (!state.stewardName) {
      els.welcomeStewardInput.value = "";
      openModal(els.stewardModal);
      setTimeout(() => els.welcomeStewardInput.focus(), 120);
    }
  }

  init();
})();
