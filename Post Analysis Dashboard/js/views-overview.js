"use strict";
// ===========================================================================
//  eEDR Overview & Impact Views (Overview, Crash Pulse, Biomechanics)
// ===========================================================================

function metricCells(list) {
  return list.map(([k, v, u, sev]) => {
    const sevAttr = sev ? ` data-sev="${sev}"` : "";
    return `
      <div class="mcell kpi-tile"${sevAttr}>
        <div class="mk kpi-label">${k}</div>
        <div class="mv kpi-value">${v}${u ? `<span class="mu kpi-unit">${u}</span>` : ""}</div>
      </div>
    `;
  }).join("");
}

function syncOverviewMirrors() {
  const ovStats = $("ovSessionStats");
  if (ovStats) {
    const rawFsm = $("fsm") ? $("fsm").innerHTML : "";
    const fsmHtml = rawFsm
      .replace(/>Monitoring</g, ' title="Monitoring">Monitor<')
      .replace(/>Event capture</g, ' title="Event capture">Capture<');
    const samples = $("cSamples") ? $("cSamples").textContent : "0";
    const events = $("cEvents") ? $("cEvents").textContent : "0";
    const elapsed = $("cTime") ? $("cTime").textContent : "0.00 s";
    const rateLabel = RS.sourceFileType === "csv" ? "Trip log" : "100 Hz";
    ovStats.innerHTML = `
      <div class="fsm">${fsmHtml}</div>
      <div class="counter"><span>Sampling</span><b>${rateLabel}</b></div>
      <div class="counter"><span>Samples</span><b>${samples}</b></div>
      <div class="counter"><span>Elapsed</span><b>${elapsed}</b></div>
      <div class="counter"><span>Events</span><b>${events}</b></div>
    `;
  }

  const a = RS.captured;
  const heroPeak = $("ovHeroPeak");
  const heroUnit = document.querySelector(".hero-display-unit");
  const heroSub = $("ovHeroSub");
  const heroSamples = $("ovHeroSamples");
  const heroSeal = $("ovHeroSeal");

  if (a && RS.sourceFileType === "json") {
    if (heroPeak) {
      heroPeak.classList.remove("is-empty");
      heroPeak.textContent = a.peakG;
    }
    if (heroUnit) heroUnit.textContent = "g";
    if (heroSub) heroSub.textContent = "peak at T=0";
    if (heroSamples) heroSamples.textContent = `${(RS.eventWin || []).length} samples`;
    if (heroSeal) {
      heroSeal.textContent = RS.tampered ? "Tampered" : "Sealed";
      heroSeal.className = "badge " + (RS.tampered ? "badge-severe" : "badge-minor");
    }
  } else if (RS.profileData && RS.sourceFileType === "csv") {
    const p = RS.profileData;
    if (heroPeak) {
      heroPeak.classList.remove("is-empty");
      heroPeak.textContent = p.topSpeed.toFixed(0);
    }
    if (heroUnit) heroUnit.textContent = "km/h";
    if (heroSub) heroSub.textContent = `Avg ${p.avgSpeed.toFixed(0)} km/h · Risk ${p.riskScore}/100`;
    if (heroSamples) heroSamples.textContent = `${p.rows.length} rows · ${p.harshEvents.length} harsh`;
    if (heroSeal) {
      heroSeal.textContent = "Trip log";
      heroSeal.className = "badge";
    }
  } else {
    if (heroPeak) {
      heroPeak.classList.add("is-empty");
      heroPeak.textContent = "—";
    }
    if (heroUnit) heroUnit.textContent = "g";
    if (heroSub) heroSub.textContent = "peak at T=0";
    if (heroSamples) heroSamples.textContent = "0 samples";
    if (heroSeal) {
      heroSeal.textContent = "Unlocked";
      heroSeal.className = "badge";
    }
  }

  // Hero Open Report button state
  const hasJson = RS.sourceFileType === "json" && !!RS.eventWin;
  const hasAny = hasJson || (RS.sourceFileType === "csv" && !!RS.profileData);
  if ($("btnOvOpenReport")) $("btnOvOpenReport").disabled = !hasAny;

  syncOverviewChassis(a, RS.eventWin && RS.replayIdx != null ? RS.eventWin[RS.replayIdx] : null);
  let liveSample = makeBlank();
  if (RS.eventWin && RS.replayIdx != null && RS.eventWin[RS.replayIdx]) {
    liveSample = RS.eventWin[RS.replayIdx];
  } else if (RS.sourceFileType === "csv" && RS.profileData && RS.profileData.rows.length) {
    const lastRow = RS.profileData.rows[RS.profileData.rows.length - 1];
    liveSample = { speed_kmph: lastRow.speed, accel_x_g: 0, accel_y_g: 0 };
  }
  syncOverviewLiveVitals(liveSample);
}

function syncOverviewChassis(a, s) {
  const svg = $("ovChassisSvg");
  const meta = $("ovChassisMeta");
  if (!svg || !meta) return;

  const hasImpact = !!a;
  let arrowSvg = "";
  if (hasImpact) {
    const ang = a.pdof * Math.PI / 180;
    const dx = -Math.sin(ang), dy = -Math.cos(ang);
    const ox = (56 + dx * 48).toFixed(1), oy = (56 + dy * 48).toFixed(1);
    const tx = (56 + dx * 18).toFixed(1), ty = (56 + dy * 18).toFixed(1);
    arrowSvg = `
      <line x1="${ox}" y1="${oy}" x2="${tx}" y2="${ty}" class="chassis-pdof-line"/>
      <circle cx="${tx}" cy="${ty}" r="3" class="chassis-pdof-dot"/>
    `;
  }

  svg.innerHTML = `
    <title>${hasImpact ? `PDOF ${a.pdof}° (${a.dir}, ${a.clock})` : "Vehicle chassis resting outline"}</title>
    <circle cx="56" cy="56" r="46" class="dial-outer"/>
    <rect x="42" y="20" width="28" height="72" rx="10" class="chassis-body"/>
    <line x1="42" y1="36" x2="70" y2="36" class="dial-outer"/>
    <line x1="42" y1="74" x2="70" y2="74" class="dial-outer"/>
    ${arrowSvg}
  `;

  if (hasImpact) {
    meta.innerHTML = `
      <div class="kv"><span class="k">Sector</span><span class="v">${a.dir}</span></div>
      <div class="kv"><span class="k">Clock</span><span class="v">${a.clock}</span></div>
      <div class="kv"><span class="k">PDOF</span><span class="v">${a.pdof}°</span></div>
    `;
  } else {
    meta.innerHTML = `
      <div class="kv"><span class="k">Sector</span><span class="v">${RS.sourceFileType === "csv" ? "No impact vector" : "No vector"}</span></div>
      <div class="kv"><span class="k">Clock</span><span class="v">—</span></div>
      <div class="kv"><span class="k">PDOF</span><span class="v">—</span></div>
    `;
  }
}

function syncOverviewLiveVitals(s) {
  const gaugeSvg = $("ovLiveGaugeSvg");
  const spdEl = $("ovLiveSpeed");
  const accEl = $("ovLiveAcc");
  if (!s) s = makeBlank();

  const net = Math.hypot(s.accel_x_g || 0, s.accel_y_g || 0);
  const maxPeak = Math.max(8, RS.captured ? RS.captured.peakG : 8);
  const r = 42;
  const circ = 2 * Math.PI * r;
  const frac = Math.min(1, net / maxPeak);
  const offset = circ * (1 - frac);
  const trigAngle = (Math.min(1, CFG.ACCEL_G / maxPeak) * 360 - 90) * Math.PI / 180;
  const tx1 = (56 + (r - 6) * Math.cos(trigAngle)).toFixed(1);
  const ty1 = (56 + (r - 6) * Math.sin(trigAngle)).toFixed(1);
  const tx2 = (56 + (r + 6) * Math.cos(trigAngle)).toFixed(1);
  const ty2 = (56 + (r + 6) * Math.sin(trigAngle)).toFixed(1);

  const sev = net >= 20 ? "severe" : net >= CFG.ACCEL_G ? "moderate" : "minor";

  if (gaugeSvg) {
    const subTxt = net >= CFG.ACCEL_G ? "g · 4g+" : "g";
    gaugeSvg.innerHTML = `
      <title>Live resultant acceleration ${net.toFixed(1)} g (4 g trigger threshold marked)</title>
      <circle cx="56" cy="56" r="${r}" class="gauge-track" stroke-width="7"/>
      <circle cx="56" cy="56" r="${r}" class="gauge-arc" data-sev="${sev}" stroke-width="7"
        stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
        transform="rotate(-90 56 56)"/>
      <line x1="${tx1}" y1="${ty1}" x2="${tx2}" y2="${ty2}" class="gauge-tick"/>
      <text x="56" y="54" text-anchor="middle" class="gauge-val-big">${net.toFixed(1)}</text>
      <text x="56" y="70" text-anchor="middle" class="gauge-lbl gauge-sub">${subTxt}</text>
    `;
  }
  if (spdEl) spdEl.innerHTML = `${s.speed_kmph.toFixed(1)}<span class="kpi-unit">km/h</span>`;
  if (accEl) accEl.textContent = RS.sourceFileType === "csv" ? "Trip log active" : `${net.toFixed(2)} g net`;
}

function renderPulseSidebar(a, meanG) {
  const el = $("pulseMetrics");
  if (!el) return;
  if (!a) {
    el.innerHTML = metricCells([["Peak |a|", "—", ""], ["Δv", "—", ""], ["Duration", "—", ""], ["Mean |a|", "—", ""]]);
    return;
  }
  const peakSev = a.peakG >= 20 ? "severe" : a.peakG >= CFG.ACCEL_G ? "moderate" : null;
  el.innerHTML = metricCells([
    ["Peak |a|", Number(a.peakG).toFixed(1), "g", peakSev],
    ["Δv", a.dv, "km/h", null],
    ["Duration", a.durMs, "ms", null],
    ["Mean |a|", meanG.toFixed(1), "g", null]
  ]);
}

function renderBiomechSidebar(a, peakHead, risk) {
  const bioEl = $("bioMetrics");
  const arcEl = $("hicGaugeArc");
  const injEl = $("injuryText");
  const hicValEl = $("hicGaugeVal");
  const hicSubEl = $("hicGaugeSub");
  if (!a) {
    if (bioEl) bioEl.innerHTML = metricCells([["HIC₃₆", "—", ""], ["Peak head |a|", "—", ""], ["AIS3+ risk", "—", ""], ["Chest accel", "—", ""]]);
    if (injEl) {
      injEl.textContent = RS.sourceFileType === "csv"
        ? "Trip log loaded. Open a .json crash dump to compute HIC₃₆."
        : "Awaiting a .json crash dump to compute HIC₃₆.";
      injEl.classList.add("is-empty");
      injEl.removeAttribute("data-sev");
    }
    if ($("hicMarker")) $("hicMarker").style.left = "0%";
    if ($("hicMeta")) $("hicMeta").textContent = RS.sourceFileType === "csv" ? "Trip log" : "Standby";
    if (hicValEl) hicValEl.textContent = "—";
    if (hicSubEl) hicSubEl.textContent = RS.sourceFileType === "csv" ? "Trip log" : "Standby";
    if (arcEl) {
      arcEl.style.strokeDashoffset = "251.3";
      arcEl.setAttribute("data-sev", "minor");
    }
    if ($("hicGaugeTick")) $("hicGaugeTick").setAttribute("transform", "rotate(0 100 96)");
    return;
  }

  const chest = (a.peakG * 0.8).toFixed(0);
  const sev = a.hic >= 700 ? "severe" : a.hic >= 250 ? "moderate" : "minor";

  if (bioEl) {
    bioEl.innerHTML = metricCells([
      ["HIC₃₆", a.hic, "", sev],
      ["Peak head |a|", peakHead, "g", null],
      ["AIS3+ risk", isFinite(risk) ? risk.toFixed(0) + "%" : "—", "", sev],
      ["Chest accel", chest, "g", null]
    ]);
  }

  if ($("hicMarker")) $("hicMarker").style.left = Math.min(100, a.hic / 1500 * 100) + "%";
  if (hicValEl) hicValEl.textContent = String(a.hic);
  if (hicSubEl) hicSubEl.textContent = a.hic >= 700 ? "AIS3+" : a.hic >= 250 ? "AIS2" : "Nominal";

  const frac = Math.min(1, Math.max(0, a.hic / 1500));
  if (arcEl) {
    const semiLen = 251.3;
    arcEl.style.strokeDashoffset = (semiLen * (1 - frac)).toFixed(1);
    arcEl.setAttribute("data-sev", sev);
  }
  if ($("hicGaugeTick")) $("hicGaugeTick").setAttribute("transform", `rotate(${(frac * 180).toFixed(1)} 100 96)`);

  let lvl;
  if (a.hic < 250) lvl = "Low — minor or no head injury likely.";
  else if (a.hic < 700) lvl = "Moderate — concussion or AIS2 injury possible.";
  else if (a.hic < 1000) lvl = "Serious — AIS3 threshold reached; critical deceleration loading.";
  else lvl = "Critical — life-threatening head injury; HIC exceeds 1000 safety envelope.";

  if (injEl) {
    injEl.classList.remove("is-empty");
    injEl.textContent = lvl;
    injEl.setAttribute("data-sev", sev);
  }
  if ($("hicMeta")) $("hicMeta").textContent = `HIC₃₆ = ${a.hic}`;
}

function ensurePulseVelEmptyOverlay() {
  let el = $("emptyPulseVel");
  if (el) return el;
  const pv = $("pulseVel");
  if (!pv || !pv.parentElement) return null;
  el = document.createElement("div");
  el.className = "empty-overlay show";
  el.id = "emptyPulseVel";
  el.innerHTML = `<div class="empty-msg">Awaiting crash telemetry.</div>`;
  pv.parentElement.appendChild(el);
  return el;
}

function ensureKinematicsDvEmptyOverlay() {
  let el = $("emptyKinematicsDv");
  if (el) return el;
  const dvCv = $("dvCv");
  if (!dvCv || !dvCv.parentElement) return null;
  el = document.createElement("div");
  el.className = "empty-overlay show";
  el.id = "emptyKinematicsDv";
  el.innerHTML = `
    <div class="empty-msg">Open a .json crash dump to plot the Δv polar vector.</div>
    <div class="empty-actions">
      <button type="button" class="btn btn-primary" data-action="open-file">Open file</button>
      <button type="button" class="btn btn-secondary" data-action="open-profile" style="display:none">Open Driver profile</button>
    </div>
  `;
  const openBtn = el.querySelector('[data-action="open-file"]');
  if (openBtn) openBtn.addEventListener("click", () => $("fileInput") && $("fileInput").click());
  const profBtn = el.querySelector('[data-action="open-profile"]');
  if (profBtn) profBtn.addEventListener("click", () => typeof selectTab === "function" && selectTab("driver_profile"));
  dvCv.parentElement.appendChild(el);
  return el;
}

function syncDataStateEmptyOverlays() {
  const state = RS.sourceFileType === "json" ? "crash" : RS.sourceFileType === "csv" ? "log" : "none";
  ensureKinematicsDvEmptyOverlay();
  ensurePulseVelEmptyOverlay();

  const toggleEmpty = (id, show, msg, showProfileBtn = false) => {
    const el = $(id);
    if (!el) return;
    el.classList.toggle("show", !!show);
    const msgEl = el.querySelector(".empty-msg");
    if (msgEl && msg) msgEl.textContent = msg;
    const profBtn = el.querySelector('[data-action="open-profile"]');
    if (profBtn) profBtn.style.display = showProfileBtn ? "inline-flex" : "none";
  };

  if (state === "none") {
    toggleEmpty("emptyHero", true, "Open a crash dump to see the impact pulse.");
    toggleEmpty("emptyOvTraj", true, "Awaiting telemetry.");
    toggleEmpty("emptyVelScope", true, "Awaiting telemetry.");
    toggleEmpty("emptyPulse", true, "Open a .json crash dump to inspect the deceleration pulse.");
    toggleEmpty("emptyPulseVel", true, "Awaiting crash telemetry.");
    toggleEmpty("emptyBiomech", true, "Open a .json crash dump to compute HIC36.");
    toggleEmpty("emptyKinematicsDv", true, "Open a .json crash dump to plot the Δv polar vector.");
    toggleEmpty("emptySpectrum", true, "Open a .json crash dump to view the 256-pt FFT spectrum.");
    toggleEmpty("emptyTrajectory", true, "Open a .json crash dump to map the vehicle trajectory.");
    toggleEmpty("emptyDriverProfile", true, "Open a .csv trip log to analyze driver risk and harsh events.");
  } else if (state === "log") {
    toggleEmpty("emptyHero", true, "This is a trip log. Impact views need a .json crash dump.", true);
    toggleEmpty("emptyOvTraj", true, "2D crash path requires a .json crash dump.");
    toggleEmpty("emptyVelScope", true, "Impact scopes require a .json crash dump.");
    toggleEmpty("emptyPulse", true, "This view needs a .json crash dump.", true);
    toggleEmpty("emptyPulseVel", true, "Integrated velocity requires a .json crash dump.");
    toggleEmpty("emptyBiomech", true, "This view needs a .json crash dump.", true);
    toggleEmpty("emptyKinematicsDv", true, "This view needs a .json crash dump.", true);
    toggleEmpty("emptySpectrum", true, "This view needs a .json crash dump.", true);
    toggleEmpty("emptyTrajectory", true, "This view needs a .json crash dump.", true);
    toggleEmpty("emptyDriverProfile", false);
  } else {
    toggleEmpty("emptyHero", false);
    toggleEmpty("emptyOvTraj", false);
    toggleEmpty("emptyVelScope", false);
    toggleEmpty("emptyPulse", false);
    toggleEmpty("emptyPulseVel", false);
    toggleEmpty("emptyBiomech", false);
    toggleEmpty("emptyKinematicsDv", false);
    toggleEmpty("emptySpectrum", false);
    toggleEmpty("emptyTrajectory", false);
    toggleEmpty("emptyDriverProfile", true, "This view needs a .csv trip log.");
  }
}
