"use strict";
// ===========================================================================
//  eEDR Bootstrap — Event Bindings, Scope Hover & Lifecycle Initialization
// ===========================================================================

function attachScopeHover(canvasId, redrawFn) {
  const cv = $(canvasId);
  if (!cv) return;
  cv.addEventListener("mousemove", (e) => {
    const r = cv.getBoundingClientRect();
    RS.scopeHover[canvasId] = { mx: e.clientX - r.left, my: e.clientY - r.top };
    redrawFn();
  });
  cv.addEventListener("mouseleave", () => {
    if (RS.scopeHover[canvasId]) {
      delete RS.scopeHover[canvasId];
      redrawFn();
    }
  });
}

function initEventBindings() {
  initTheme();
  if (typeof setupPrintThemeSync === "function") setupPrintThemeSync();
  initRailKeyboardNav();
  initSegmentedControls();
  initReconPointerInteractions();
  initChartObservers();

  if ($("btnThemeToggle")) $("btnThemeToggle").addEventListener("click", toggleTheme);
  if ($("btnToggleNavRail")) {
    const railBtn = $("btnToggleNavRail");
    railBtn.addEventListener("click", (e) => {
      if (typeof toggleNavRail === "function") toggleNavRail();
      if (e.detail > 0) {
        railBtn.classList.add("tooltip-suppressed");
        railBtn.blur();
      }
    });
    railBtn.addEventListener("mouseleave", () => railBtn.classList.remove("tooltip-suppressed"));
  }
  if ($("btnToggleSessionDrawer")) {
    const drawerBtn = $("btnToggleSessionDrawer");
    drawerBtn.addEventListener("click", (e) => {
      toggleSessionDrawer();
      if (e.detail > 0) {
        drawerBtn.blur();
      }
    });
  }
  if ($("btnCloseSessionDrawer")) $("btnCloseSessionDrawer").addEventListener("click", () => toggleSessionDrawer(false));

  attachScopeHover("heroPulseCv", drawOverview);
  attachScopeHover("ovTrajCv", drawOverview);
  attachScopeHover("velScope", drawOverview);
  attachScopeHover("pulseCv", drawPulse);
  attachScopeHover("pulseVel", drawPulse);
  attachScopeHover("hicCv", drawBiomech);
  attachScopeHover("fftCv", drawSpectrum);

  // Full-page Drag & Drop
  window.addEventListener("dragenter", e => {
    e.preventDefault();
    e.stopPropagation();
    if ($("dragOverlay")) $("dragOverlay").classList.add("active");
  });
  window.addEventListener("dragover", e => {
    e.preventDefault();
    e.stopPropagation();
    if ($("dragOverlay")) $("dragOverlay").classList.add("active");
  });
  window.addEventListener("dragleave", e => {
    e.preventDefault();
    e.stopPropagation();
    if (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight) {
      if ($("dragOverlay")) $("dragOverlay").classList.remove("active");
    }
  });
  window.addEventListener("drop", e => {
    e.preventDefault();
    e.stopPropagation();
    if ($("dragOverlay")) $("dragOverlay").classList.remove("active");
    const files = e.dataTransfer && e.dataTransfer.files;
    if (files && files.length > 0) {
      handleFileUpload(files[0]);
    }
  });

  // Topbar / Empty-state Open File bindings
  if ($("dropZone")) $("dropZone").addEventListener("click", () => $("fileInput") && $("fileInput").click());
  if ($("btnBrowse")) {
    $("btnBrowse").addEventListener("click", (e) => {
      e.stopPropagation();
      if ($("fileInput")) $("fileInput").click();
    });
  }
  document.querySelectorAll('[data-action="open-file"]').forEach(btn => {
    btn.addEventListener("click", () => $("fileInput") && $("fileInput").click());
  });
  document.querySelectorAll('[data-action="open-profile"]').forEach(btn => {
    btn.addEventListener("click", () => selectTab("driver_profile"));
  });

  if ($("fileInput")) {
    $("fileInput").addEventListener("change", (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handleFileUpload(e.target.files[0]);
        e.target.value = "";
      }
    });
  }
  if ($("btnClear")) $("btnClear").addEventListener("click", () => reset(false));

  // Overview Hero Action button
  if ($("btnOvOpenReport")) $("btnOvOpenReport").addEventListener("click", () => selectTab("report"));

  // Scrub & Dock Transport bindings
  const sc = $("scrub");
  if (sc) {
    const endScrub = () => {
      if (RS.isScrubbing && typeof setScrubbingMotionState === "function") {
        setScrubbingMotionState(false);
        if (typeof updateChartAriaLabels === "function") updateChartAriaLabels();
      }
    };
    sc.addEventListener("pointerdown", () => {
      if (typeof setScrubbingMotionState === "function") setScrubbingMotionState(true);
    });
    window.addEventListener("pointerup", endScrub);
    window.addEventListener("pointercancel", endScrub);
    sc.oninput = e => {
      stopReplayLoop();
      updateReplay(+e.target.value);
    };
  }

  if ($("btnPlayPause")) $("btnPlayPause").onclick = toggleReplay;
  if ($("btnStepPrev")) $("btnStepPrev").onclick = () => stepReplay(-1);
  if ($("btnStepNext")) $("btnStepNext").onclick = () => stepReplay(1);
  if ($("btnJumpImpact")) $("btnJumpImpact").onclick = jumpToImpact;

  if ($("replaySpeed")) {
    $("replaySpeed").addEventListener("change", (e) => {
      const val = parseFloat(e.target.value);
      RS.playbackRate = Number.isFinite(val) && val > 0 ? val : 1;
      syncSpeedSegmented(RS.playbackRate);
      if (RS.isPlaying) _anchorReplayClock();
    });
  }
  document.querySelectorAll("#replaySpeedSeg .segmented-opt").forEach(btn => {
    btn.addEventListener("click", () => {
      const val = parseFloat(btn.dataset.rate);
      if (!Number.isFinite(val)) return;
      RS.playbackRate = val;
      syncSpeedSegmented(val);
      if (RS.isPlaying) _anchorReplayClock();
    });
  });

  // Global Keyboard Shortcuts with INPUT/SELECT/TEXTAREA/BUTTON focus guard + Drawer Focus Trap
  document.addEventListener("keydown", (e) => {
    const sessionDrawer = $("sessionDrawer");
    if (e.key === "Tab" && sessionDrawer && sessionDrawer.classList.contains("open")) {
      const focusables = [...sessionDrawer.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')];
      if (focusables.length) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && (document.activeElement === first || !sessionDrawer.contains(document.activeElement))) {
          e.preventDefault();
          last.focus();
          return;
        }
        if (!e.shiftKey && (document.activeElement === last || !sessionDrawer.contains(document.activeElement))) {
          e.preventDefault();
          first.focus();
          return;
        }
      }
    }

    if (e.key === "Escape") {
      if (sessionDrawer && sessionDrawer.classList.contains("open")) {
        toggleSessionDrawer(false);
      }
      if ($("reconCalDrawer") && $("reconCalDrawer").classList.contains("open")) {
        $("reconCalDrawer").classList.remove("open");
        $("reconCalDrawer").setAttribute("aria-hidden", "true");
        if ($("btnCalibrateMap")) {
          $("btnCalibrateMap").classList.remove("cal-on");
          $("btnCalibrateMap").setAttribute("aria-expanded", "false");
          if ($("reconCalDrawer").contains(document.activeElement)) $("btnCalibrateMap").focus();
        }
      }
      return;
    }

    if (!RS.eventWin || RS.eventWin.length < 2) return;
    const active = document.activeElement;
    const tag = active ? active.tagName : "";
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || tag === "BUTTON" || (active && active.isContentEditable)) return;
    if (e.code === "Space") {
      e.preventDefault();
      toggleReplay();
    } else if (e.code === "ArrowLeft") {
      e.preventDefault();
      stepReplay(-1);
    } else if (e.code === "ArrowRight") {
      e.preventDefault();
      stepReplay(1);
    }
  });

  // Forensic & Report Actions
  if ($("btnCopyDigest")) {
    $("btnCopyDigest").onclick = async () => {
      const digest = RS.flashHash || ($("fHash") ? $("fHash").textContent.trim() : "");
      if (!digest || digest === "—") return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(digest);
        } else {
          throw new Error("clipboard fallback");
        }
      } catch (_) {
        const ta = document.createElement("textarea");
        ta.value = digest;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); } catch (__) {}
        document.body.removeChild(ta);
      }
      const btn = $("btnCopyDigest");
      const prev = btn.textContent;
      btn.textContent = "Copied";
      setTimeout(() => { if (btn.textContent === "Copied") btn.textContent = prev; }, 1400);
    };
  }

  if ($("btnPrintReport")) $("btnPrintReport").onclick = () => (typeof triggerPrintReport === "function" ? triggerPrintReport() : window.print());
  if ($("btnPrintProfileReport")) $("btnPrintProfileReport").onclick = () => (typeof triggerPrintReport === "function" ? triggerPrintReport() : window.print());
  if ($("btnVerify")) $("btnVerify").onclick = reverify;
  if ($("btnTamper")) $("btnTamper").onclick = tamper;
  if ($("btnReport")) $("btnReport").onclick = exportReport;
  if ($("btnDownloadReport")) $("btnDownloadReport").onclick = () => downloadReport(RS.sourceFileType === "csv" ? "profile" : "crash");
  if ($("btnExportProfileReport")) $("btnExportProfileReport").onclick = () => downloadReport("profile");

  // Data Frame Filter SegmentedControl
  document.querySelectorAll("#dataFilterSeg .segmented-opt").forEach(btn => {
    btn.addEventListener("click", () => {
      RS.dataGroupFilter = btn.dataset.group || "all";
      document.querySelectorAll("#dataFilterSeg .segmented-opt").forEach(o => {
        const on = o === btn;
        o.classList.toggle("on", on);
        o.setAttribute("aria-checked", on ? "true" : "false");
      });
      const sample = (RS.eventWin && RS.replayIdx != null) ? RS.eventWin[RS.replayIdx] : makeBlank();
      drawData(sample);
    });
  });

  // Reconstruction Map Mode, Camera Modes, Layer Filters & Calibration Bindings
  if ($("reconMapMode")) {
    $("reconMapMode").addEventListener("change", (e) => {
      RS.reconMapMode = e.target.value;
      if (RS.reconCamMode === "free") RS.reconCam = null;
      syncReconUI();
      drawRecon();
    });
  }

  if ($("btnToggleReconCam")) {
    $("btnToggleReconCam").onclick = () => {
      RS.reconCamMode = "track";
      RS.reconCam = null;
      updateReconCamButtons();
      drawRecon();
    };
  }
  if ($("btnOverviewCam")) {
    $("btnOverviewCam").onclick = () => {
      RS.reconCamMode = "overview";
      RS.reconCam = null;
      updateReconCamButtons();
      drawRecon();
    };
  }
  if ($("btnFreeCam")) {
    $("btnFreeCam").onclick = () => {
      if (RS.reconLastView) {
        RS.reconCam = { cx: RS.reconLastView.cx, cy: RS.reconLastView.cy, mppx: RS.reconLastView.mppx };
      }
      RS.reconCamMode = "free";
      updateReconCamButtons();
      drawRecon();
    };
  }

  if ($("btnLoadFh4Map") && $("fh4MapInput")) {
    $("btnLoadFh4Map").onclick = () => $("fh4MapInput").click();
    $("fh4MapInput").addEventListener("change", (e) => {
      if (e.target.files && e.target.files.length > 0) {
        loadFh4MapFromFile(e.target.files[0]);
        e.target.value = "";
      }
    });
  }

  if ($("btnCalibrateMap") && $("reconCalDrawer")) {
    $("btnCalibrateMap").onclick = () => {
      const drawer = $("reconCalDrawer");
      const btn = $("btnCalibrateMap");
      const open = !drawer.classList.contains("open");
      drawer.classList.toggle("open", open);
      drawer.setAttribute("aria-hidden", open ? "false" : "true");
      btn.classList.toggle("cal-on", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) {
        syncCalDrawerUI();
        requestAnimationFrame(() => {
          if ($("btnCloseCalDrawer")) $("btnCloseCalDrawer").focus();
        });
      }
    };
  }
  if ($("btnCloseCalDrawer") && $("reconCalDrawer")) {
    $("btnCloseCalDrawer").onclick = () => {
      const drawer = $("reconCalDrawer");
      drawer.classList.remove("open");
      drawer.setAttribute("aria-hidden", "true");
      if ($("btnCalibrateMap")) {
        $("btnCalibrateMap").classList.remove("cal-on");
        $("btnCalibrateMap").setAttribute("aria-expanded", "false");
        $("btnCalibrateMap").focus();
      }
    };
  }
  if ($("btnCalReset")) $("btnCalReset").onclick = resetFh4Calibration;
  if ($("btnToggleBackdropSource")) {
    $("btnToggleBackdropSource").onclick = () => {
      RS.fh4Cal.useVectorOnly = !RS.fh4Cal.useVectorOnly;
      saveFh4Calibration();
      syncCalDrawerUI();
      drawRecon();
      if (RS.curView === "trajectory") drawTrajectory();
    };
  }

  [
    ["calMinX", "worldMinX", false],
    ["calMaxX", "worldMaxX", false],
    ["calMinZ", "worldMinZ", false],
    ["calMaxZ", "worldMaxZ", false],
    ["calOffsetX", "offsetX", true],
    ["calOffsetZ", "offsetZ", true],
    ["calScaleX", "scaleX", true],
    ["calScaleZ", "scaleZ", true],
    ["calBrightness", "brightness", true],
    ["calOpacity", "opacity", true]
  ].forEach(([id, key, live]) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener(live ? "input" : "change", () => {
      const val = parseFloat(el.value);
      if (!Number.isFinite(val)) return;
      if (key === "worldMaxX" && val <= RS.fh4Cal.worldMinX) return;
      if (key === "worldMinX" && val >= RS.fh4Cal.worldMaxX) return;
      if (key === "worldMaxZ" && val <= RS.fh4Cal.worldMinZ) return;
      if (key === "worldMinZ" && val >= RS.fh4Cal.worldMaxZ) return;
      RS.fh4Cal[key] = val;
      saveFh4Calibration();
      syncCalDrawerUI();
      drawRecon();
      if (RS.curView === "trajectory") drawTrajectory();
    });
  });

  document.querySelectorAll("#reconLegendPill .layer-chip").forEach(ch => {
    ch.addEventListener("click", () => {
      const key = ch.dataset.layer;
      RS.reconLayers[key] = !RS.reconLayers[key];
      updateReconLayerChips();
      drawRecon();
      if (RS.curView === "trajectory") drawTrajectory();
    });
  });

  document.querySelectorAll(".anchor-btn[data-anchor]").forEach(btn => {
    btn.addEventListener("click", () => {
      const preset = FH4_ANCHOR_PRESETS[btn.dataset.anchor];
      if (!preset) return;
      RS.legacyAnchor = { x: preset.x, z: preset.z, preset: btn.dataset.anchor };
      RS.reconMapMode = "fh4";
      if (RS.reconCamMode === "free") {
        RS.reconCam = { cx: preset.x, cy: preset.z, mppx: (RS.reconLastView ? RS.reconLastView.mppx : 0.4) };
      }
      syncReconUI();
      drawRecon();
    });
  });

  if ($("btnDismissError")) {
    $("btnDismissError").addEventListener("click", () => showInlineError(null));
  }
}

window.addEventListener("resize", () => {
  if (typeof syncRailOrientation === "function") syncRailOrientation();
  if (RS.eventWin && RS.eventWin.length > 1) drawScrubSparkline();
  if (RS.curView === "driver_profile") {
    renderDriverProfile();
  } else {
    refreshView(RS.eventWin ? RS.eventWin[+$("scrub").value || 0] : makeBlank());
  }
});

let _appBooted = false;
function bootWorkstation() {
  if (_appBooted) return;
  _appBooted = true;
  if ($("loading")) $("loading").style.display = "none";
  initEventBindings();
  reset(false);
  if (typeof initFh4MapAutoLoad === "function") initFh4MapAutoLoad();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootWorkstation);
} else {
  bootWorkstation();
}

window.addEventListener("load", () => {
  bootWorkstation();
  if (RS.curView === "driver_profile" && RS.profileData && typeof Chart !== "undefined" && typeof renderDriverProfile === "function") {
    renderDriverProfile();
  }
});
