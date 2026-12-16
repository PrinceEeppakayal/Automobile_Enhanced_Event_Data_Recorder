"use strict";
// ===========================================================================
//  eEDR Evidence & Telematics Views (Data Frame, Forensic, Report, Profile)
// ===========================================================================

function renderFSM(state) {
  const nodes = ["Boot", "Monitoring", "Event capture", "Analysis", "Locked"];
  const order = { idle: 0, monitoring: 1, crash: 2, analyze: 3, locked: 4 };
  const cur = order[state] != null ? order[state] : 0;
  if ($("fsm")) {
    $("fsm").innerHTML = nodes.map((n, i) => {
      const cls = i < cur ? "done" : (i === cur ? "active" : "");
      return `<div class="node ${cls}"><span class="ic"></span>${n}</div>` + (i < nodes.length - 1 ? '<div class="line"></div>' : "");
    }).join("");
  }
  if (typeof syncOverviewMirrors === "function") syncOverviewMirrors();
}

function renderTriggers(active) {
  const T = [["imu", "IMU G-spike"], ["speed", "Speed delta"], ["ecu", "ECU flag"], ["power", "Power-fail"]];
  if ($("triggers")) {
    $("triggers").innerHTML = T.map(([k, label]) =>
      `<div class="trig ${active && active[k] ? "fired" : ""}"><span>${label}</span><span class="led"></span></div>`
    ).join("");
  }
  if (typeof syncOverviewMirrors === "function") syncOverviewMirrors();
}

function renderForensicStepper(doneCount, activeIdx, errorIdx = -1) {
  const host = $("forensicStepper");
  if (!host) return;
  const steps = ["Boot", "Monitoring", "Trigger", "Freeze", "Analyze", "Write", "Lock"];
  host.innerHTML = steps.map((lbl, idx) => {
    const state = idx === errorIdx ? "error" : idx < doneCount ? "done" : idx === activeIdx ? "active" : "pending";
    const marker = state === "error" ? "!" : state === "done" ? "✓" : String(idx + 1);
    const title = state === "error" ? `${lbl}: Tamper detected` : `${lbl}: ${state}`;
    return `
      <div class="step-item" data-state="${state}" aria-label="${title}" title="${title}">
        <span class="step-node">${marker}</span>
        <span class="step-label">${lbl}</span>
      </div>
    `;
  }).join("");
}

function renderSegHash(hashStr) {
  const el = $("fHash");
  if (!el) return;
  if (!hashStr || hashStr === "—") {
    el.textContent = "—";
    return;
  }
  const chunks = [];
  for (let i = 0; i < hashStr.length; i += 8) {
    chunks.push(`<span class="hblk">${hashStr.slice(i, i + 8)}</span>`);
  }
  el.innerHTML = chunks.join("");
}

function syncReportActionStates() {
  const hasCrash = Boolean(RS.captured);
  const hasProfile = Boolean(RS.profileData);
  const hasReport = hasCrash || hasProfile;
  if ($("btnPrintReport")) $("btnPrintReport").disabled = !hasReport;
  if ($("btnDownloadReport")) $("btnDownloadReport").disabled = !hasReport;
  if ($("btnPrintProfileReport")) $("btnPrintProfileReport").disabled = !hasProfile;
  if ($("btnExportProfileReport")) $("btnExportProfileReport").disabled = !hasProfile;
}

function renderIntegrityBanner({ state, lockLabel, verifyLabel, bannerText, noteText }) {
  const sealCard = $("forensicSealCard");
  const banner = $("fSealBanner");
  const sealText = $("fSealText");
  const fVerify = $("fVerify");
  const rVerify = $("rVerify");
  const fLock = $("fLock");
  const rLock = $("rLock");
  const note = $("forensicNote");

  if (sealCard) {
    sealCard.classList.toggle("tampered", state === "tampered");
  }
  if (banner) {
    banner.className = "seal-banner" + (state === "sealed" ? " sealed" : state === "tampered" ? " tampered" : "");
  }
  if (sealText) sealText.textContent = bannerText || "W25Q128 Unlocked";

  const sevCls = state === "sealed" || state === "log" ? "badge-minor" : state === "tampered" ? "badge-severe" : "";
  if (fVerify) {
    fVerify.textContent = state === "tampered" ? "fail" : (state === "sealed" || state === "log") ? "pass" : (verifyLabel || "—");
    fVerify.className = "badge" + (sevCls ? ` ${sevCls}` : "");
  }
  if (rVerify) {
    rVerify.textContent = state === "tampered" ? "fail" : (state === "sealed" || state === "log") ? "pass" : (verifyLabel || "—");
    rVerify.className = "badge" + (sevCls ? ` ${sevCls}` : "");
  }
  if (fLock) {
    fLock.textContent = lockLabel || "Unlocked";
    fLock.className = "lock" + (state === "sealed" ? " eng" : state === "tampered" ? " bad" : "");
  }
  if (rLock) {
    rLock.textContent = lockLabel || "Unlocked";
    rLock.className = "lock" + (state === "sealed" ? " eng" : state === "tampered" ? " bad" : "");
  }
  if (note && noteText) note.textContent = noteText;

  if (state === "sealed") renderForensicStepper(7, -1);
  else if (state === "tampered") renderForensicStepper(6, -1, 6);
  else if (state === "log") renderForensicStepper(2, 1);
  else renderForensicStepper(0, 0);

  const hasRecord = state === "sealed" || state === "tampered" || state === "log";
  const isCrash = state === "sealed" || state === "tampered";
  if ($("btnCopyDigest")) $("btnCopyDigest").disabled = !hasRecord;
  if ($("btnVerify")) $("btnVerify").disabled = !hasRecord;
  if ($("btnReport")) $("btnReport").disabled = !hasRecord;
  if ($("btnTamper")) $("btnTamper").disabled = !isCrash;

  syncReportActionStates();
  if (typeof syncOverviewMirrors === "function") syncOverviewMirrors();
}

function renderEventLog() {
  if (!$("evlog")) return;
  if (!RS.events.length) {
    $("evlog").innerHTML = '<div class="empty">No events captured.</div>';
  } else {
    $("evlog").innerHTML = RS.events.map((e, i) => `
      <div class="evrow ${i === RS.events.length - 1 ? "sel" : ""}">
        <div class="evrow-top">
          <span class="eid">${e.id}</span>
          <span class="badge ${e.a.sev === "Severe" ? "badge-severe" : e.a.sev === "Moderate" ? "badge-moderate" : "badge-minor"}">${e.a.sev}</span>
        </div>
        <div class="em">${e.a.dir} · Δv ${e.a.dv} km/h · HIC ${e.a.hic}</div>
      </div>
    `).join("");
  }
  if (typeof syncOverviewMirrors === "function") syncOverviewMirrors();
}

function renderCsvEventLog(profile) {
  if (!$("evlog")) return;
  if (!profile.harshEvents.length) {
    $("evlog").innerHTML = '<div class="empty">No harsh events recorded.</div>';
  } else {
    $("evlog").innerHTML = profile.harshEvents.map((e, i) => {
      const sevCls = (e.type === "brake" || e.type === "crash") ? "badge-severe" : "badge-moderate";
      return `
        <div class="evrow ${i === 0 ? "sel" : ""}">
          <div class="evrow-top">
            <span class="eid">${e.title}</span>
            <span class="badge ${sevCls}">${e.type === "brake" ? "Brake" : e.type === "crash" ? "Impact" : "Accel"}</span>
          </div>
          <div class="em">${e.tFormatted} · ${e.speed.toFixed(0)} km/h · ${e.detail}</div>
        </div>
      `;
    }).join("");
  }
  if (typeof syncOverviewMirrors === "function") syncOverviewMirrors();
}

function ensureDataFrameEmptyOverlay(pb) {
  if (!pb) return null;
  let el = $("emptyDataFrame");
  if (!el) {
    el = document.createElement("div");
    el.id = "emptyDataFrame";
    el.className = "empty-overlay";
    el.innerHTML = `
      <div class="empty-msg">Open a .json crash dump to inspect the live telemetry channels.</div>
      <div class="empty-actions">
        <button type="button" class="btn btn-primary" data-df-action="open-file">Open file</button>
        <button type="button" class="btn btn-secondary" data-df-action="open-profile" style="display:none">Open Driver profile</button>
      </div>
    `;
    pb.appendChild(el);
    const openBtn = el.querySelector('[data-df-action="open-file"]');
    if (openBtn) openBtn.addEventListener("click", () => $("fileInput") && $("fileInput").click());
    const profBtn = el.querySelector('[data-df-action="open-profile"]');
    if (profBtn) profBtn.addEventListener("click", () => typeof selectTab === "function" && selectTab("driver_profile"));
  }
  return el;
}

function buildDataGroups(s, f, none) {
  const groups = [
    {
      key: "kinematics",
      title: "Kinematics",
      rows: [
        ["Speed", f(s.speed_kmph, v => Number(v).toFixed(1) + " km/h")],
        ["Throttle", f(s.throttle_pct, v => v + " %")],
        ["Brake pedal", f(s.brake_pedal_pct, v => v + " %")],
        ["Brake switch", (none ? "—" : (s.brake_active ? "Engaged" : "Idle"))],
        ["Steering", f(s.steering_angle_deg, v => Number(v).toFixed(0) + "°")],
        ["Gear", f(s.gear, v => String(v))],
        ["RPM", f(s.engine_rpm, v => String(v))],
        ["ABS", (none ? "—" : (s.abs_active ? "Active" : "Idle"))],
        ["Skid ratio", f(s.skid, v => Number(v).toFixed(2))],
        ["ECU crash", (none ? "—" : (s.crash_flag_ecu ? "Set" : "Clear"))]
      ]
    },
    {
      key: "imu",
      title: "Accelerometer & IMU",
      rows: [
        ["Frame time", f(s.timestamp_ms, v => Number(v).toFixed(0) + " ms")],
        ["ax", f(s.accel_x_g, v => Number(v).toFixed(2) + " g")],
        ["ay", f(s.accel_y_g, v => Number(v).toFixed(2) + " g")],
        ["az", f(s.accel_z_g, v => Number(v).toFixed(2) + " g")],
        ["|a|", f(Math.hypot(s.accel_x_g || 0, s.accel_y_g || 0), v => Number(v).toFixed(2) + " g")],
        ["gyro x", f(s.gyro_x_dps, v => v + " °/s")],
        ["gyro y", f(s.gyro_y_dps, v => v + " °/s")],
        ["gyro z", f(s.gyro_z_dps, v => v + " °/s")]
      ]
    },
    {
      key: "gps",
      title: "GPS & Navigation",
      rows: [
        ["Latitude", f(s.latitude, v => Number(v).toFixed(5))],
        ["Longitude", f(s.longitude, v => Number(v).toFixed(5))],
        ["Altitude", f(s.altitude_m, v => v + " m")],
        ["GPS speed", f(s.gps_speed_kmph, v => Number(v).toFixed(1) + " km/h")],
        ["GPS fix", f(s.gps_fix, v => String(v) + "D")],
        ["Satellites", f(s.satellites, v => String(v))],
        ["Planar X", f(s.xm, v => Number(v).toFixed(2) + " m")],
        ["Planar Y", f(s.ym, v => Number(v).toFixed(2) + " m")]
      ]
    },
    {
      key: "power",
      title: "System & Power",
      rows: [
        ["Supply", f(s.supply_voltage_v, v => Number(v).toFixed(2) + " V")],
        ["5V rail", f(s.rail_5v_v, v => v + " V")],
        ["Supercap", f(s.supercap_voltage_v, v => Number(v).toFixed(2) + " V")],
        ["Power-fail", (none ? "—" : (s.power_fail ? "True" : "False"))],
        ["CPU temp", f(s.cpu_temp_c, v => v + " °C")],
        ["RTC epoch", f(s.rtc_epoch, v => String(v))],
        ["Seatbelt", (none ? "—" : (s.seatbelt_driver ? "Engaged" : "Unbuckled"))],
        ["Faults", f(s.fault_flags, v => v ? "Active (" + v + ")" : "None")]
      ]
    },
    {
      key: "attitude",
      title: "Vehicle Attitude",
      rows: [
        ["Roll", f(s.roll_deg, v => Number(v).toFixed(1) + "°")],
        ["Pitch", f(s.pitch_deg, v => Number(v).toFixed(1) + "°")],
        ["Yaw", f(s.yaw_deg, v => Number(v).toFixed(1) + "°")],
        ["Heading", f(s.heading_deg, v => v + "°")]
      ]
    }
  ];

  if (RS.hasForzaWorldCoords && !none) {
    groups.push({
      key: "forza",
      title: "Forza world coordinates",
      rows: [
        ["World X", Number(s.xm).toFixed(2) + " m"],
        ["World Z", Number(s.ym).toFixed(2) + " m"],
        ["elev y", (s.pos_y != null ? Number(s.pos_y).toFixed(2) : Number(s.altitude_m).toFixed(1)) + " m"]
      ]
    });
  }

  return groups;
}

function drawData(s) {
  const host = $("dataTbl");
  if (!host) return;

  const hasFrame = RS.sourceFileType === "json" && Array.isArray(RS.eventWin) && RS.eventWin.length > 0 && !!s;
  const seg = $("dataFilterSeg");
  if (seg) {
    let forzaBtn = seg.querySelector('[data-group="forza"]');
    if (!forzaBtn) {
      forzaBtn = document.createElement("button");
      forzaBtn.type = "button";
      forzaBtn.className = "segmented-opt";
      forzaBtn.dataset.group = "forza";
      if (!$("btnFilterForza")) forzaBtn.id = "btnFilterForza";
      forzaBtn.setAttribute("role", "radio");
      forzaBtn.setAttribute("aria-checked", "false");
      forzaBtn.setAttribute("tabindex", "-1");
      forzaBtn.textContent = "Forza";
      forzaBtn.hidden = true;
      seg.appendChild(forzaBtn);
      forzaBtn.addEventListener("click", () => {
        RS.dataGroupFilter = "forza";
        seg.querySelectorAll(".segmented-opt").forEach(o => {
          const on = o === forzaBtn;
          o.classList.toggle("on", on);
          o.setAttribute("aria-checked", on ? "true" : "false");
          o.setAttribute("tabindex", on ? "0" : "-1");
        });
        const sample = (RS.eventWin && RS.replayIdx != null) ? RS.eventWin[RS.replayIdx] : makeBlank();
        drawData(sample);
      });
    }

    const showForza = hasFrame && !!RS.hasForzaWorldCoords;
    forzaBtn.hidden = !showForza;
    forzaBtn.style.display = showForza ? "" : "none";
    if (!showForza && RS.dataGroupFilter === "forza") {
      RS.dataGroupFilter = "all";
    }

    const segBtns = [...seg.querySelectorAll('[role="radio"]')];
    segBtns.forEach(b => {
      b.disabled = !hasFrame || (b === forzaBtn && !showForza);
      const isCur = (b.dataset.group || "all") === (RS.dataGroupFilter || "all");
      b.classList.toggle("on", isCur);
      b.setAttribute("aria-checked", isCur ? "true" : "false");
    });

    if (!seg.dataset.kbdBound) {
      seg.dataset.kbdBound = "1";
      segBtns.forEach(btn => {
        btn.addEventListener("keydown", (e) => {
          const enabled = [...seg.querySelectorAll('[role="radio"]')].filter(o => !o.disabled && !o.hidden);
          if (!enabled.length) return;
          const idx = enabled.indexOf(btn);
          let next = null;
          if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (idx + 1) % enabled.length;
          else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (idx - 1 + enabled.length) % enabled.length;
          else if (e.key === "Home") next = 0;
          else if (e.key === "End") next = enabled.length - 1;
          if (next !== null) {
            e.preventDefault();
            enabled[next].focus();
            enabled[next].click();
          }
        });
      });
    }
  }

  const pb = host.parentElement;
  const emptyEl = ensureDataFrameEmptyOverlay(pb);
  const titleSpan = pb && pb.parentElement ? pb.parentElement.querySelector(".ph > span:first-child") : null;

  if (!hasFrame) {
    // None state: still render the channel schema with dash placeholders so the
    // operator sees the full telemetry layout before loading a dump.
    const dashF = () => "—";
    host.innerHTML = buildDataGroups(makeBlank(), dashF, true).map(g => `
      <div class="dtbl-group">
        <div class="grp">${g.title}</div>
        ${g.rows.map(([k, v]) => `<div class="kv"><span class="k">${k}</span><span class="v">${v}</span></div>`).join("")}
      </div>
    `).join("");
    if (titleSpan) titleSpan.textContent = "Live parameter frame · " + buildDataGroups(makeBlank(), dashF, true).reduce((a, g) => a + g.rows.length, 0) + " channels";
    if (emptyEl) {
      emptyEl.classList.add("show");
      const msgEl = emptyEl.querySelector(".empty-msg");
      const profBtn = emptyEl.querySelector('[data-df-action="open-profile"]');
      if (RS.sourceFileType === "csv") {
        if (msgEl) msgEl.textContent = "This view needs a .json crash dump.";
        if (profBtn) profBtn.style.display = "inline-flex";
      } else {
        if (msgEl) msgEl.textContent = "Open a .json crash dump to inspect the live telemetry channels.";
        if (profBtn) profBtn.style.display = "none";
      }
    }
    return;
  }

  if (emptyEl) emptyEl.classList.remove("show");
  const f = (v, fn) => (v != null && (!Number.isNaN(v) || typeof v === "string" || typeof v === "boolean")) ? fn(v) : "—";

  const filter = RS.dataGroupFilter || "all";
  const groups = buildDataGroups(s, f, !hasFrame);

  const totalChannels = groups.reduce((acc, g) => acc + g.rows.length, 0);
  if (titleSpan) titleSpan.textContent = `Live parameter frame · ${totalChannels} channels`;

  const shown = filter === "all" ? groups : groups.filter(g => g.key === filter);
  host.innerHTML = shown.map(g => `
    <div class="dtbl-group">
      <div class="grp">${g.title}</div>
      ${g.rows.map(([k, v]) => `<div class="kv"><span class="k">${k}</span><span class="v">${v}</span></div>`).join("")}
    </div>
  `).join("");
}

function renderDriverProfile() {
  const container = $("driverProfileMetrics");
  const riskArc = $("driverRiskArc");
  const riskValText = $("driverRiskGaugeVal");

  if (!RS.profileData) {
    if (container && typeof metricCells === "function") {
      container.innerHTML = metricCells([
        ["Total driving time", "—", ""],
        ["Average speed", "—", ""],
        ["Top speed", "—", ""],
        ["Aggressive braking", "—", ""],
        ["Aggressive accel", "—", ""],
        ["Driver risk score", "—", ""]
      ]);
    }
    if ($("driverRiskMarker")) $("driverRiskMarker").style.left = "0%";
    if (riskArc) {
      riskArc.style.strokeDashoffset = "263.9";
      riskArc.setAttribute("data-sev", "minor");
    }
    if ($("driverRiskTick")) $("driverRiskTick").setAttribute("transform", "rotate(0 56 56)");
    if (riskValText) riskValText.textContent = "—";
    if ($("riskVerdictBadge")) {
      $("riskVerdictBadge").className = "lock";
      $("riskVerdictBadge").textContent = "Standby";
    }
    if ($("driverRiskText")) $("driverRiskText").innerHTML = '<span class="empty">Open a .csv trip log to compute driver risk profiling.</span>';
    if ($("profileChartMeta")) $("profileChartMeta").textContent = "—";
    if ($("harshEventsList")) $("harshEventsList").innerHTML = '<div class="empty">Awaiting CSV trip log.</div>';
    if ($("driverProfileReportCard")) {
      $("driverProfileReportCard").innerHTML = '<div class="empty">Open a long-term CSV log to generate the telematics investigation narrative.</div>';
    }
    renderDriverProfileChart(null);
    syncReportActionStates();
    return;
  }
  renderDriverProfileMetrics(RS.profileData);
  renderDriverProfileChart(RS.profileData);
  buildDriverProfileReport(RS.profileData);
  syncReportActionStates();
}

function renderDriverProfileMetrics(profile) {
  const container = $("driverProfileMetrics");
  if (container && typeof metricCells === "function") {
    const sevRisk = profile.riskScore >= 50 ? "severe" : profile.riskScore >= 25 ? "moderate" : "minor";
    const metrics = [
      ["Total driving time", profile.durationFormatted, "", null],
      ["Distance logged", (profile.totalDistKm != null ? profile.totalDistKm.toFixed(2) : "—"), "km", "minor"],
      ["Average speed", profile.avgSpeed.toFixed(1), "km/h", null],
      ["Top speed", profile.topSpeed.toFixed(1), "km/h", null],
      ["Harsh maneuvers", `${profile.harshBrakeCount} HB · ${profile.harshAccelCount} HA`, "", profile.harshBrakeCount > 0 ? "moderate" : null],
      ["Driver risk score", profile.riskScore, "/ 100", sevRisk]
    ];
    container.innerHTML = metricCells(metrics);
  }

  if ($("driverRiskMarker")) $("driverRiskMarker").style.left = Math.min(100, Math.max(0, profile.riskScore)) + "%";

  const riskArc = $("driverRiskArc");
  const riskValText = $("driverRiskGaugeVal");
  const frac = Math.min(1, Math.max(0, profile.riskScore / 100));
  if (riskArc) {
    const circ = 263.9;
    const offset = circ * (1 - frac);
    riskArc.style.strokeDashoffset = offset.toFixed(1);
    riskArc.setAttribute("data-sev", profile.riskScore >= 50 ? "severe" : profile.riskScore >= 25 ? "moderate" : "minor");
  }
  if ($("driverRiskTick")) $("driverRiskTick").setAttribute("transform", `rotate(${(frac * 360).toFixed(1)} 56 56)`);
  if (riskValText) riskValText.textContent = String(profile.riskScore);

  let badgeClass = "opn";
  let badgeText = "Low risk";
  let textCls = "risk-text-minor";
  let explanation = "";

  if (profile.riskScore < 25) {
    badgeClass = "eng";
    badgeText = "Low risk";
    textCls = "risk-text-minor";
    explanation = `<span class="${textCls}">Low risk profile:</span> Telemetry reflects consistent speed regulation, gentle throttle inputs, and smooth deceleration.`;
  } else if (profile.riskScore < 50) {
    badgeClass = "warn";
    badgeText = "Moderate risk";
    textCls = "risk-text-moderate";
    explanation = `<span class="${textCls}">Moderate risk profile:</span> Isolated incidents of sudden brake onset or throttle surge recorded.`;
  } else if (profile.riskScore < 75) {
    badgeClass = "bad";
    badgeText = "High risk";
    textCls = "risk-text-severe";
    explanation = `<span class="${textCls}">High risk profile:</span> Multiple sharp braking spikes and rapid throttle applications observed throughout trip duration.`;
  } else {
    badgeClass = "bad";
    badgeText = "Critical risk";
    textCls = "risk-text-severe";
    explanation = `<span class="${textCls}">Critical risk profile:</span> High frequency of hazardous maneuvers, excessive velocity, or collision impact flags present.`;
  }

  if ($("riskVerdictBadge")) {
    $("riskVerdictBadge").className = `lock ${badgeClass}`;
    $("riskVerdictBadge").textContent = badgeText;
  }
  if ($("driverRiskText")) $("driverRiskText").innerHTML = explanation;
  if ($("profileChartMeta")) $("profileChartMeta").textContent = `${profile.rows.length} records · Sampled to 1000 points · ${profile.durationFormatted}`;

  const listEl = $("harshEventsList");
  if (!listEl) return;
  if (profile.harshEvents.length === 0) {
    listEl.innerHTML = '<div class="empty">No harsh driving events detected.</div>';
    if ($("harshEventsCount")) $("harshEventsCount").textContent = "0 events";
  } else {
    if ($("harshEventsCount")) $("harshEventsCount").textContent = `${profile.harshEvents.length} events`;
    listEl.innerHTML = profile.harshEvents.map(ev => {
      const sevCls = (ev.type === "brake" || ev.type === "crash") ? "badge-severe" : "badge-moderate";
      return `
        <div class="evrow">
          <div class="evrow-top">
            <span class="eid">${ev.title}</span>
            <span class="badge ${sevCls}">${ev.tFormatted}</span>
          </div>
          <div class="em">
            t = ${formatDuration(ev.tSeconds)} · Speed: ${ev.speed.toFixed(1)} km/h · ${ev.detail}
          </div>
        </div>
      `;
    }).join("");
  }
}
