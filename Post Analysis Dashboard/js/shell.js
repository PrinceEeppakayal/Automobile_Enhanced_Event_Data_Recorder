"use strict";
// ===========================================================================
//  eEDR Shell — Rail Tablist, Theme Toggle, Session Drawer, Inspector & Dock
// ===========================================================================

const THEME_STORAGE_KEY = "eedr_theme_v1";

function initTheme() {
  let saved = "dark";
  try {
    const t = localStorage.getItem(THEME_STORAGE_KEY);
    if (t === "light" || t === "dark") saved = t;
  } catch (_) {}
  applyTheme(saved, false);
}

function applyTheme(theme, redraw = true) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  const metaCs = document.querySelector('meta[name="color-scheme"]');
  if (metaCs) metaCs.setAttribute("content", next);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch (_) {}

  const btn = $("btnThemeToggle");
  if (btn) {
    btn.setAttribute("aria-pressed", next === "light" ? "true" : "false");
    btn.setAttribute("title", next === "light" ? "Switch to dark theme" : "Switch to light theme");
    const lbl = btn.querySelector(".theme-toggle-lbl");
    if (lbl) lbl.textContent = next === "light" ? "Light" : "Dark";
  }

  readTheme();
  if (redraw) {
    if (RS.eventWin && RS.eventWin.length > 1) drawScrubSparkline();
    if (RS.curView === "driver_profile") {
      if (typeof renderDriverProfile === "function") renderDriverProfile();
    } else {
      refreshView(RS.eventWin ? RS.eventWin[RS.replayIdx != null ? RS.replayIdx : 0] : makeBlank());
    }
  }
}

let _printPrevTheme = null;

function setPrintTheme(active) {
  const root = document.documentElement;
  if (active) {
    if (_printPrevTheme === null) {
      _printPrevTheme = root.getAttribute("data-theme") || "dark";
    }
    if (_printPrevTheme !== "light") {
      root.setAttribute("data-theme", "light");
    }
  } else if (_printPrevTheme !== null) {
    const restore = _printPrevTheme;
    _printPrevTheme = null;
    if (root.getAttribute("data-theme") !== restore) {
      root.setAttribute("data-theme", restore);
    }
  } else {
    return;
  }

  if (typeof readTheme === "function") readTheme();
  if (RS.eventWin && RS.eventWin.length > 1 && typeof drawScrubSparkline === "function") {
    drawScrubSparkline();
  }
  if (RS.curView === "driver_profile" && typeof renderDriverProfile === "function") {
    renderDriverProfile();
  } else if (typeof refreshView === "function") {
    refreshView(RS.eventWin ? RS.eventWin[RS.replayIdx != null ? RS.replayIdx : 0] : makeBlank());
  }
}

function setupPrintThemeSync() {
  window.addEventListener("beforeprint", () => setPrintTheme(true));
  window.addEventListener("afterprint", () => setPrintTheme(false));
  if (typeof window.matchMedia === "function") {
    const mq = window.matchMedia("print");
    const onChange = (e) => setPrintTheme(Boolean(e.matches));
    if (typeof mq.addEventListener === "function") mq.addEventListener("change", onChange);
    else if (typeof mq.addListener === "function") mq.addListener(onChange);
  }
}

function triggerPrintReport() {
  setPrintTheme(true);
  requestAnimationFrame(() => {
    window.print();
    setTimeout(() => setPrintTheme(false), 300);
  });
}

function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme") || "dark";
  applyTheme(cur === "dark" ? "light" : "dark", true);
}

function showInlineError(msg) {
  const banner = $("inlineErrorBanner");
  const textEl = $("inlineErrorText");
  if (!banner || !textEl) {
    if (msg) console.warn(msg);
    return;
  }
  if (!msg) {
    banner.style.display = "none";
    banner.removeAttribute("role");
    textEl.textContent = "";
    return;
  }
  textEl.textContent = msg;
  banner.setAttribute("role", "alert");
  banner.style.display = "flex";
}

function updateHeaderFilePill(filename, fileType) {
  const app = document.querySelector(".app");
  if (app) app.setAttribute("data-source", fileType || "none");
  const tag = $("fileTypePill"), lbl = $("fileNamePill"), pill = $("headerFilePill");
  if (tag) {
    tag.className = "file-type-tag" + (fileType === "json" ? " json" : fileType === "csv" ? " csv" : "");
    tag.textContent = fileType === "json" ? "Crash dump" : fileType === "csv" ? "Trip log" : "Standby";
  }
  if (lbl) {
    lbl.textContent = filename || "No file loaded";
    lbl.title = filename || "No file loaded";
  }
  if (pill) {
    pill.title = filename || "No file loaded";
  }
}

function setFileLoadingState(loading) {
  const isBusy = !!loading;
  const browse = $("btnBrowse");
  if (browse) browse.classList.toggle("is-loading", isBusy);
  const hero = document.querySelector(".ov-hero");
  if (hero) hero.classList.toggle("is-skeleton", isBusy);
}

function setStatus(c, t, fsm) {
  if ($("status")) $("status").className = "stat " + c;
  if ($("statusText")) $("statusText").textContent = t;
  setFileLoadingState(!!RS.isLoadingFile || (typeof t === "string" && t.startsWith("Reading ")));
  if (typeof renderFSM === "function") renderFSM(fsm);
}

function setVerdictCard(sevKey, badgeText) {
  const card = $("verdictCard"), badge = $("verdictBadge");
  if (card) card.setAttribute("data-sev", sevKey || "standby");
  if (badge) {
    badge.textContent = badgeText || "Standby";
    const norm = (sevKey === "rollover" || sevKey === "severe") ? "severe"
      : sevKey === "moderate" ? "moderate"
      : sevKey === "minor" ? "minor" : "";
    badge.className = "verdict-tag" + (norm ? ` badge-${norm}` : "");
    badge.setAttribute("data-sev", sevKey || "standby");
  }
}

function renderVerdict({ sevKey, verdictLabel, badgeText, impactLine, liveAnnouncement, isClipped, integratedDv, kinematicDv }) {
  setVerdictCard(sevKey, badgeText);
  if ($("verdict")) {
    $("verdict").textContent = verdictLabel || "No event";
    $("verdict").className = "verdict " + (sevKey || "none");
  }
  if ($("impactLine")) {
    $("impactLine").textContent = impactLine || "";
  }
  const clipBadge = $("dvClipBadge");
  if (clipBadge) {
    if (isClipped) {
      clipBadge.style.display = "inline-flex";
      clipBadge.title = `IMU saturated (${integratedDv} km/h integrated); Delta-v derived from wheel/ECU kinematics (${kinematicDv} km/h).`;
    } else {
      clipBadge.style.display = "none";
    }
  }
  const live = $("liveAnnouncement");
  if (live && liveAnnouncement) {
    live.textContent = liveAnnouncement;
  }
}

function markVerdictAltered() {
  if ($("impactLine")) {
    const prev = $("impactLine").textContent || "";
    if (!prev.includes("Record altered")) {
      $("impactLine").textContent = prev ? `${prev} · Record altered` : "Record altered";
    }
  }
  setVerdictCard("severe", "Tampered");
}

function renderVitals(s) {
  if ($("lSpeed")) $("lSpeed").textContent = s.speed_kmph.toFixed(1) + " km/h";
  const net = Math.hypot(s.accel_x_g, s.accel_y_g);
  if ($("lAcc")) {
    $("lAcc").textContent = net.toFixed(2) + " g";
    $("lAcc").className = "v" + (net >= CFG.ACCEL_G ? " bad" : "");
  }
  if ($("lVolt")) {
    $("lVolt").textContent = s.supply_voltage_v.toFixed(1) + " V";
    $("lVolt").className = "v " + (s.supply_voltage_v < CFG.VOLT_FAIL ? "bad" : "on");
  }
  if ($("lRoll")) {
    $("lRoll").textContent = s.roll_deg.toFixed(1) + "°";
    $("lRoll").className = "v" + (Math.abs(s.roll_deg) >= 45 ? " bad" : "");
  }

  const thr = Math.max(0, Math.min(100, +s.throttle_pct || 0));
  const brk = Math.max(0, Math.min(100, +s.brake_pedal_pct || 0));
  const steer = +s.steering_angle_deg || 0;
  const rpm = Math.round(+s.engine_rpm || 900);

  if ($("barThrottle")) $("barThrottle").style.width = thr + "%";
  if ($("valThrottle")) $("valThrottle").textContent = Math.round(thr) + "%";
  if ($("barBrake")) $("barBrake").style.width = brk + "%";
  if ($("valBrake")) $("valBrake").textContent = Math.round(brk) + "%";
  if ($("indAbs")) $("indAbs").classList.toggle("on", !!s.abs_active);
  if ($("steerWheelGrp")) $("steerWheelGrp").setAttribute("transform", `rotate(${steer.toFixed(1)} 28 28)`);
  if ($("valSteer")) $("valSteer").textContent = steer.toFixed(1) + "°";
  if ($("valGear")) $("valGear").textContent = s.gear || "P";
  if ($("valRpm")) $("valRpm").textContent = String(rpm);
  if ($("barRpm")) $("barRpm").style.width = Math.max(5, Math.min(100, (rpm / 8000) * 100)).toFixed(1) + "%";

  if (typeof syncOverviewLiveVitals === "function") {
    syncOverviewLiveVitals(s);
  }
}

function toggleNavRail(forceExpanded) {
  const app = document.querySelector(".app");
  const btn = $("btnToggleNavRail");
  if (!app) return;
  const wasExpanded = app.classList.contains("rail-expanded");
  const expanded = typeof forceExpanded === "boolean" ? forceExpanded : !wasExpanded;
  app.classList.toggle("rail-expanded", expanded);
  if (btn) {
    btn.setAttribute("aria-expanded", expanded ? "true" : "false");
    btn.title = expanded ? "Collapse sidebar" : "Expand sidebar";
    const lbl = btn.querySelector(".tab-lbl");
    if (lbl) lbl.textContent = expanded ? "Collapse" : "Sidebar";
  }
  setTimeout(() => {
    const s = RS.eventWin ? RS.eventWin[RS.replayIdx != null ? RS.replayIdx : 0] : makeBlank();
    refreshView(s);
  }, 240);
}

function toggleSessionDrawer(forceState) {
  const drawer = $("sessionDrawer");
  const btn = $("btnToggleSessionDrawer");
  if (!drawer) return;
  const wasOpen = drawer.classList.contains("open");
  const open = typeof forceState === "boolean" ? forceState : !wasOpen;
  drawer.classList.toggle("open", open);
  drawer.setAttribute("aria-hidden", open ? "false" : "true");
  if (open) {
    drawer.removeAttribute("inert");
  } else {
    drawer.setAttribute("inert", "");
  }
  if (btn) btn.setAttribute("aria-expanded", open ? "true" : "false");

  if (open && !wasOpen) {
    requestAnimationFrame(() => {
      const target = $("btnCloseSessionDrawer") || drawer.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (target) target.focus();
    });
  } else if (!open && wasOpen && btn) {
    btn.focus();
  }
}

function refreshView(s) {
  const v = RS.curView;
  if (v === "overview") drawOverview();
  else if (v === "recon" && typeof drawRecon === "function") drawRecon();
  else if (v === "pulse") drawPulse();
  else if (v === "biomech") drawBiomech();
  else if (v === "kinematics") drawKinematics();
  else if (v === "spectrum") drawSpectrum();
  else if (v === "trajectory" && typeof drawTrajectory === "function") drawTrajectory();
  else if (v === "data" && s && typeof drawData === "function") drawData(s);
  else if (v === "report") {
    if (RS.sourceFileType === "csv" && RS.profileData) {
      buildDriverProfileReport(RS.profileData);
    } else {
      drawSequence();
    }
  }
  else if (v === "forensic") drawTimeline();
  else if (v === "driver_profile" && typeof renderDriverProfile === "function") renderDriverProfile();
}

function selectTab(v, focusTab = false) {
  const tabBtns = [...document.querySelectorAll('#tabs [role="tab"][data-v]')];
  tabBtns.forEach(x => {
    const on = x.dataset.v === v;
    x.classList.toggle("on", on);
    x.setAttribute("aria-selected", on ? "true" : "false");
    x.setAttribute("tabindex", on ? "0" : "-1");
    if (on) {
      if (focusTab) x.focus();
      if (window.innerWidth < 1100 && typeof x.scrollIntoView === "function") {
        x.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    }
  });

  document.querySelectorAll('#views .view[data-v]').forEach(p => {
    const on = p.dataset.v === v;
    p.classList.toggle("on", on);
    p.hidden = !on;
  });

  RS.curView = v;
  const appEl = document.querySelector(".app");
  if (appEl) appEl.setAttribute("data-active-view", v);
  if (document.body) document.body.setAttribute("data-active-view", v);
  const ws = document.querySelector(".workspace-scroll");
  if (ws) ws.scrollTop = 0;
  const sb = document.querySelector(".shell-body");
  if (sb) sb.scrollTop = 0;
  if (window.innerWidth < 1100) window.scrollTo(0, 0);
  requestAnimationFrame(() => {
    if (v === "driver_profile") {
      if (typeof renderDriverProfile === "function") renderDriverProfile();
    } else {
      refreshView(RS.eventWin ? RS.eventWin[+$("scrub").value || 0] : makeBlank());
    }
  });
}

function syncRailOrientation() {
  const tablist = $("tabs");
  if (!tablist) return;
  tablist.setAttribute("aria-orientation", window.innerWidth < 1100 ? "horizontal" : "vertical");
}

function initRailKeyboardNav() {
  const tablist = $("tabs");
  if (!tablist) return;
  syncRailOrientation();
  const tabs = [...tablist.querySelectorAll('[role="tab"][data-v]')];
  tabs.forEach((btn, idx) => {
    btn.addEventListener("click", (e) => {
      selectTab(btn.dataset.v);
      if (e.detail > 0) {
        btn.classList.add("tooltip-suppressed");
        btn.blur();
      }
    });
    btn.addEventListener("mouseleave", () => btn.classList.remove("tooltip-suppressed"));
    btn.addEventListener("pointerup", () => {
      btn.blur();
    });
    btn.addEventListener("keydown", e => {
      const compact = window.innerWidth < 1100;
      const nextKey = compact ? "ArrowRight" : "ArrowDown";
      const prevKey = compact ? "ArrowLeft" : "ArrowUp";
      let targetIdx = null;
      if (e.key === nextKey) targetIdx = (idx + 1) % tabs.length;
      else if (e.key === prevKey) targetIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") targetIdx = 0;
      else if (e.key === "End") targetIdx = tabs.length - 1;
      else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectTab(btn.dataset.v, true);
        return;
      }
      if (targetIdx !== null) {
        e.preventDefault();
        tabs.forEach((t, ti) => t.setAttribute("tabindex", ti === targetIdx ? "0" : "-1"));
        tabs[targetIdx].focus();
      }
    });
  });
}

function initSegmentedControls() {
  document.querySelectorAll('.segmented[role="radiogroup"]').forEach(group => {
    const opts = [...group.querySelectorAll('.segmented-opt[role="radio"]')];
    if (!opts.length) return;
    const hasExternalArrows = !!group.querySelector("#btnToggleReconCam");
    if (!hasExternalArrows) {
      if (group.dataset.kbdBound === "1") return;
      group.dataset.kbdBound = "1";
    }
    const syncRoving = () => {
      let activeIdx = opts.findIndex(o => o.getAttribute("aria-checked") === "true" || o.classList.contains("on"));
      if (activeIdx === -1) activeIdx = 0;
      opts.forEach((o, i) => o.setAttribute("tabindex", i === activeIdx ? "0" : "-1"));
    };
    syncRoving();
    opts.forEach(opt => {
      opt.addEventListener("click", () => {
        opts.forEach(o => o.setAttribute("tabindex", o === opt ? "0" : "-1"));
      });
      opt.addEventListener("keydown", e => {
        const enabled = opts.filter(o => !o.disabled && !o.hidden);
        if (!enabled.length) return;
        const curPos = enabled.indexOf(opt);
        let nextOpt = null;
        if (!hasExternalArrows && (e.key === "ArrowRight" || e.key === "ArrowDown")) {
          nextOpt = enabled[(curPos + 1) % enabled.length];
        } else if (!hasExternalArrows && (e.key === "ArrowLeft" || e.key === "ArrowUp")) {
          nextOpt = enabled[(curPos - 1 + enabled.length) % enabled.length];
        } else if (e.key === "Home") {
          nextOpt = enabled[0];
        } else if (e.key === "End") {
          nextOpt = enabled[enabled.length - 1];
        }
        if (nextOpt) {
          e.preventDefault();
          opts.forEach(o => o.setAttribute("tabindex", o === nextOpt ? "0" : "-1"));
          nextOpt.focus();
          nextOpt.click();
        }
      });
    });
  });
}

// Replay Dock & Segmented Speed Control
let _replayAnchorPerf = 0;
let _replayAnchorIdx = 0;
let _replayAnchorDataMs = 0;

function syncSpeedSegmented(rate) {
  const sel = $("replaySpeed");
  if (sel && String(sel.value) !== String(rate)) {
    sel.value = String(rate);
  }
  document.querySelectorAll("#replaySpeedSeg .segmented-opt").forEach(opt => {
    const active = Number(opt.dataset.rate) === Number(rate);
    opt.classList.toggle("on", active);
    opt.setAttribute("aria-checked", active ? "true" : "false");
    opt.setAttribute("tabindex", active ? "0" : "-1");
  });
}

function setTransportEnabled(enabled) {
  ["scrub", "btnPlayPause", "btnStepPrev", "btnStepNext", "btnJumpImpact", "replaySpeed"].forEach(id => {
    const el = $(id);
    if (el) el.disabled = !enabled;
  });
  document.querySelectorAll("#replaySpeedSeg .segmented-opt").forEach(opt => {
    opt.disabled = !enabled;
  });
  const dock = document.querySelector(".scrub.dock");
  if (dock) dock.classList.toggle("is-disabled", !enabled);
  const appEl = document.querySelector(".app");
  if (appEl) appEl.classList.toggle("no-replay-data", !enabled);
  if (!enabled && $("btnPlayPause")) {
    $("btnPlayPause").textContent = "Play";
    $("btnPlayPause").classList.remove("playing");
    $("btnPlayPause").setAttribute("aria-pressed", "false");
  }
}

function stopReplayLoop() {
  if (RS.rafId) {
    cancelAnimationFrame(RS.rafId);
    RS.rafId = null;
  }
  RS.isPlaying = false;
  if ($("btnPlayPause")) {
    $("btnPlayPause").textContent = "Play";
    $("btnPlayPause").classList.remove("playing");
    $("btnPlayPause").setAttribute("aria-pressed", "false");
  }
  if (typeof updateChartAriaLabels === "function") updateChartAriaLabels();
}

function _anchorReplayClock() {
  const win = RS.eventWin;
  if (!win || !win.length) return;
  const idx = Math.max(0, Math.min(win.length - 1, RS.replayIdx != null ? RS.replayIdx : 0));
  _replayAnchorPerf = performance.now();
  _replayAnchorIdx = idx;
  _replayAnchorDataMs = win[idx].timestamp_ms;
}

function _replayStepFrame(now) {
  if (!RS.isPlaying) return;
  const win = RS.eventWin;
  if (!win || win.length < 2) {
    stopReplayLoop();
    return;
  }
  const rate = RS.playbackRate || 1;
  const elapsedSimMs = (now - _replayAnchorPerf) * rate;
  const targetDataMs = _replayAnchorDataMs + elapsedSimMs;

  let nextIdx = _replayAnchorIdx;
  const lastTs = win[win.length - 1].timestamp_ms;
  if (lastTs > _replayAnchorDataMs) {
    while (nextIdx + 1 < win.length && win[nextIdx + 1].timestamp_ms <= targetDataMs) {
      nextIdx++;
    }
  } else {
    nextIdx = Math.min(win.length - 1, _replayAnchorIdx + Math.floor(elapsedSimMs / 10));
  }

  if (nextIdx !== RS.replayIdx) {
    const prevIdx = RS.replayIdx;
    updateReplay(nextIdx);
    if (typeof maybeTriggerImpactCrossing === "function") {
      maybeTriggerImpactCrossing(prevIdx, nextIdx);
    }
  }
  if (nextIdx >= win.length - 1) {
    stopReplayLoop();
    return;
  }
  RS.rafId = requestAnimationFrame(_replayStepFrame);
}

function startReplayLoop() {
  const win = RS.eventWin;
  if (!win || win.length < 2) return;
  if (RS.replayIdx == null || RS.replayIdx >= win.length - 1) {
    updateReplay(0);
  }
  stopReplayLoop();
  RS.isPlaying = true;
  if ($("btnPlayPause")) {
    $("btnPlayPause").textContent = "Pause";
    $("btnPlayPause").classList.add("playing");
    $("btnPlayPause").setAttribute("aria-pressed", "true");
  }
  _anchorReplayClock();
  RS.rafId = requestAnimationFrame(_replayStepFrame);
}

function toggleReplay() {
  if (!RS.eventWin || RS.eventWin.length < 2) return;
  if (RS.isPlaying) stopReplayLoop();
  else startReplayLoop();
}

function stepReplay(delta) {
  const win = RS.eventWin;
  if (!win || !win.length) return;
  stopReplayLoop();
  const curIdx = RS.replayIdx != null ? RS.replayIdx : 0;
  const nextIdx = Math.max(0, Math.min(win.length - 1, curIdx + delta));
  updateReplay(nextIdx);
  if (typeof updateChartAriaLabels === "function") updateChartAriaLabels();
}

function jumpToImpact() {
  const win = RS.eventWin;
  if (!win || !win.length) return;
  stopReplayLoop();
  const pki = RS.captured ? Math.max(0, Math.min(win.length - 1, RS.captured.peakIdx)) : 0;
  updateReplay(pki);
  if (typeof updateChartAriaLabels === "function") updateChartAriaLabels();
}

function updateReplay(i) {
  const s = RS.eventWin && RS.eventWin[i];
  if (!s) return;
  s._idx = i + 1;
  RS.replayIdx = i;
  const sc = $("scrub");
  if (sc && +sc.value !== i) sc.value = i;
  if ($("rNow")) $("rNow").textContent = (s.timestamp_ms / 1000).toFixed(2) + " s";
  if ($("rRelTime")) {
    const pki = RS.captured ? RS.captured.peakIdx : 0;
    const t0 = (RS.eventWin[pki] || s).timestamp_ms;
    const rel = (s.timestamp_ms - t0) / 1000;
    const sign = rel >= 0 ? "+" : "-";
    $("rRelTime").textContent = "T = " + (Math.abs(rel) < 0.005 ? "+0.00" : sign + Math.abs(rel).toFixed(2)) + " s";
  }
  renderVitals(s);
  refreshView(s);
}
