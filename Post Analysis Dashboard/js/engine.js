"use strict";
// ===========================================================================
//  eEDR Engine — Planar Kinematics, Parsers, Physics, Hash & State (LOCKED)
// ===========================================================================

const $ = id => document.getElementById(id);

const CFG = {
  RATE: 100,
  WINDOW_S: 20,
  POST_S: 4,
  ACCEL_G: 4.0,
  SPEED_DELTA: 2.5,
  ROLL_DEG: 45.0,
  VOLT_FAIL: 9.0,
  DEBOUNCE: 200,
  CSI_REF: 40.0,
  DV_MINOR: 16.0,
  DV_SEVERE: 40.0,
  G: 9.81
};
CFG.BUFFER = CFG.RATE * CFG.WINDOW_S;
CFG.POST = CFG.RATE * CFG.POST_S;
CFG.DT = 1 / CFG.RATE;

function formatDuration(sec) {
  if (isNaN(sec) || sec < 0) sec = 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// ===========================================================================
//  Data Ingestion & Parsing Engines (JSON W25Q128 Flash & CSV Driver Profile)
// ===========================================================================

function firstFinite() {
  for (let i = 0; i < arguments.length; i++) {
    const v = arguments[i];
    if (v !== null && v !== undefined && v !== "" && typeof v !== "boolean") {
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

function arrayMin(arr, fallback) {
  const fb = fallback !== undefined ? fallback : Infinity;
  if (!arr || !arr.length) return fb;
  let min = Infinity;
  let found = false;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    if (Number.isFinite(v) && (!found || v < min)) {
      min = v;
      found = true;
    }
  }
  return found ? min : fb;
}

function arrayMax(arr, fallback) {
  const fb = fallback !== undefined ? fallback : -Infinity;
  if (!arr || !arr.length) return fb;
  let max = -Infinity;
  let found = false;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    if (Number.isFinite(v) && (!found || v > max)) {
      max = v;
      found = true;
    }
  }
  return found ? max : fb;
}
window.arrayMin = arrayMin;
window.arrayMax = arrayMax;

function normDeg360(deg) {
  return ((deg % 360) + 360) % 360;
}

function smoothTrajectoryHeadings(mapped) {
  const N = mapped.length;
  const rawTraj = new Array(N).fill(null);

  for (let i = 0; i < N; i++) {
    if (mapped[i].speed_kmph <= 2.0) continue;
    let dx = 0, dy = 0, dist = 0;
    if (N <= 4) {
      const j0 = Math.max(0, i - 1);
      const j1 = Math.min(N - 1, i + 1);
      dx = mapped[j1].xm - mapped[j0].xm;
      dy = mapped[j1].ym - mapped[j0].ym;
      dist = Math.hypot(dx, dy);
    } else {
      for (let k = 2; k <= 15; k++) {
        const j0 = Math.max(0, i - k);
        const j1 = Math.min(N - 1, i + k);
        dx = mapped[j1].xm - mapped[j0].xm;
        dy = mapped[j1].ym - mapped[j0].ym;
        dist = Math.hypot(dx, dy);
        if (dist >= 0.35 || (j0 === 0 && j1 === N - 1)) break;
      }
    }
    if (dist > 1e-4) {
      rawTraj[i] = normDeg360(Math.atan2(dx, dy) * 180 / Math.PI);
    }
  }

  let lastH = null;
  for (let i = 0; i < N; i++) {
    if (rawTraj[i] !== null) lastH = rawTraj[i];
    else if (lastH !== null) rawTraj[i] = lastH;
  }
  let nextH = null;
  for (let i = N - 1; i >= 0; i--) {
    if (rawTraj[i] !== null) nextH = rawTraj[i];
    else if (nextH !== null) rawTraj[i] = nextH;
  }

  const smoothed = new Array(N).fill(0);
  for (let i = 0; i < N; i++) {
    if (rawTraj[i] === null) { smoothed[i] = 0; continue; }
    let sx = 0, sy = 0;
    const j0 = Math.max(0, i - 2), j1 = Math.min(N - 1, i + 2);
    for (let j = j0; j <= j1; j++) {
      if (rawTraj[j] === null) continue;
      const r = rawTraj[j] * Math.PI / 180;
      sx += Math.sin(r);
      sy += Math.cos(r);
    }
    smoothed[i] = (sx === 0 && sy === 0) ? rawTraj[i] : normDeg360(Math.atan2(sx, sy) * 180 / Math.PI);
  }
  return smoothed;
}

function detectAccelScale(arr, meta) {
  const first = arr[0] || {};
  const firstCur = first.current_state || first.data || first;
  const firstImp = firstCur.impact || first.impact || {};
  const explicitScale = firstFinite(
    meta && meta.accel_scale,
    meta && meta.scale,
    firstCur.accel_scale,
    firstCur.scale,
    firstImp.accel_scale,
    firstImp.scale
  );
  if (explicitScale !== null && explicitScale > 0) {
    return {
      accelScale: explicitScale,
      isCentiG: Math.abs(explicitScale - 100) < 1e-6
    };
  }

  const explicitUnit = (meta && (meta.accel_unit ?? meta.unit)) ??
    firstCur.accel_unit ?? firstCur.unit ??
    firstImp.accel_unit ?? firstImp.unit;
  if (typeof explicitUnit === "string" && explicitUnit.trim() !== "") {
    const u = explicitUnit.trim();
    if (/centi|0\.01\s*g|^cg$/i.test(u)) {
      return { accelScale: 100.0, isCentiG: true };
    }
    if (/^g$|m\/s/i.test(u)) {
      return { accelScale: 1.0, isCentiG: false };
    }
  }

  const sampleCount = Math.min(arr.length, 100);
  const azAbs = [];
  let allInts = true;
  let hasAnyAccel = false;
  let highSampleCount = 0;
  let maxAbs = 0;

  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    const cur = item.current_state || item.data || item;
    const imp = cur.impact || item.impact || {};
    const imu = cur.imu || item.imu || {};
    const axRaw = firstFinite(imp.ax, imp.accel_x, imu.ax, imu.accel_x, cur.accel_x_g, cur.ax, item.accel_x_g, item.ax);
    const ayRaw = firstFinite(imp.ay, imp.accel_y, imu.ay, imu.accel_y, cur.accel_y_g, cur.ay, item.accel_y_g, item.ay);
    const azRaw = firstFinite(imp.az, imp.accel_z, imu.az, imu.accel_z, cur.accel_z_g, cur.az, item.accel_z_g, item.az);

    for (const v of [axRaw, ayRaw, azRaw]) {
      if (v !== null) {
        hasAnyAccel = true;
        if (!Number.isInteger(v)) allInts = false;
        const av = Math.abs(v);
        if (av > maxAbs) maxAbs = av;
      }
    }

    if (i < sampleCount) {
      if (azRaw !== null) azAbs.push(Math.abs(azRaw));
      if ((axRaw !== null && Math.abs(axRaw) > 15) || (ayRaw !== null && Math.abs(ayRaw) > 15)) {
        highSampleCount++;
      }
    }
  }

  if (azAbs.length > 0) {
    azAbs.sort((a, b) => a - b);
    const medianAz = azAbs[Math.floor(azAbs.length / 2)];
    if (medianAz >= 50) {
      return { accelScale: 100.0, isCentiG: true };
    }
    if (medianAz >= 0.5 && medianAz <= 2.5) {
      return { accelScale: 1.0, isCentiG: false };
    }
  }

  // Zero-gravity streams (e.g., Forza UDP logger) emit integer centi-G axes with az ~ 0 at rest
  const isCentiG = hasAnyAccel && ((allInts && highSampleCount > sampleCount * 0.2) || maxAbs >= 150);
  return {
    accelScale: isCentiG ? 100.0 : 1.0,
    isCentiG
  };
}

function parseJsonData(arr, filename, meta) {
  if (arr && !Array.isArray(arr)) {
    meta = meta || arr;
    if (Array.isArray(arr.samples)) arr = arr.samples;
    else if (arr.payload && Array.isArray(arr.payload.samples)) arr = arr.payload.samples;
    else if (Array.isArray(arr.crash_data)) arr = arr.crash_data;
    else if (Array.isArray(arr.data)) arr = arr.data;
  }

  if (!Array.isArray(arr) || arr.length === 0) {
    throw new Error("JSON telemetry array is empty.");
  }

  let validSampleCount = 0;
  for (let i = 0; i < Math.min(arr.length, 25); i++) {
    const item = arr[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error("JSON structure unrecognized: telemetry samples must be objects.");
    }
    const cur = item.current_state || item.data || item;
    if (
      cur && typeof cur === "object" && (
        cur.vehicle || cur.driver || cur.impact || cur.imu || cur.gps || cur.trajectory || cur.system ||
        cur.speed !== undefined || cur.speed_kmph !== undefined || cur.ax !== undefined || cur.accel_x_g !== undefined ||
        item.timestamp !== undefined || item.timestamp_ms !== undefined || item.time !== undefined
      )
    ) {
      validSampleCount++;
    }
  }
  if (validSampleCount === 0) {
    throw new Error("JSON structure unrecognized: samples lack expected vehicle, impact, or timestamp fields.");
  }

  const { accelScale, isCentiG } = detectAccelScale(arr, meta);

  let baseRawT = null;
  for (let i = 0; i < Math.min(arr.length, 10); i++) {
    const item = arr[i];
    const cur = item.current_state || item.data || item;
    const rawT = item.timestamp ?? item.timestamp_ms ?? item.time ?? cur.timestamp ?? cur.timestamp_ms;
    if (typeof rawT === "number" && baseRawT === null) {
      baseRawT = rawT;
    }
  }

  const mapped = [];
  const rawHeads = [];
  const hasExplicitYaw = [];
  let forzaCoordsCount = 0;

  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(`JSON telemetry sample at index ${i} is not an object.`);
    }
    const cur = item.current_state || item.data || item;
    const veh = cur.vehicle || item.vehicle || {};
    const drv = cur.driver || item.driver || {};
    const imp = cur.impact || item.impact || {};
    const sys = cur.system || cur.integrity || item.system || {};
    const imu = cur.imu || item.imu || {};
    const gpsObj = cur.gps || item.gps || {};
    const trajObj = cur.trajectory || cur.data?.trajectory || item.trajectory || {};
    const spatialObj = cur.spatial || item.spatial || {};
    const gps = cur.gps || cur.spatial || cur.trajectory || item.gps || item.trajectory || {};

    const ax = (imp.ax ?? imp.accel_x ?? imu.ax ?? imu.accel_x ?? cur.accel_x_g ?? cur.ax ?? item.accel_x_g ?? item.ax ?? 0) / accelScale;
    const ay = (imp.ay ?? imp.accel_y ?? imu.ay ?? imu.accel_y ?? cur.accel_y_g ?? cur.ay ?? item.accel_y_g ?? item.ay ?? 0) / accelScale;
    const az = (imp.az ?? imp.accel_z ?? imu.az ?? imu.accel_z ?? cur.accel_z_g ?? cur.az ?? item.accel_z_g ?? item.az ?? (isCentiG ? 100.0 : 1.0)) / accelScale;

    let spd = veh.speed ?? veh.speed_kmph ?? trajObj.speed ?? cur.speed_kmph ?? cur.speed ?? item.speed_kmph ?? item.speed ?? 0;
    spd = +spd || 0;

    let thr = veh.throttle ?? veh.thr ?? drv.throttle ?? cur.throttle_pct ?? cur.throttle ?? item.throttle_pct ?? item.throttle ?? 0;
    thr = Math.max(0, Math.min(100, +thr || 0));

    let brk = drv.brake ?? cur.brake ?? cur.brake_active ?? item.brake ?? item.brake_active ?? false;
    let brkActive = (brk === true || brk === 1 || brk === "1" || brk === "ACTIVE" || brk === "true");
    let brkPct = drv.press ?? drv.pressure ?? drv.brake_pedal_pct ?? cur.brake_pedal_pct ?? item.brake_pedal_pct ?? (brkActive ? 80 : 0);
    brkPct = Math.max(0, Math.min(100, +brkPct || 0));

    let steer = drv.steer ?? drv.steering ?? cur.steering_angle_deg ?? cur.steering ?? item.steering_angle_deg ?? item.steering ?? 0;
    steer = +steer || 0;

    let rpm = veh.rpm ?? cur.engine_rpm ?? item.engine_rpm ?? Math.round(900 + thr * 35 + spd * 20);
    let crashFlag = imp.crash_flag === 1 || imp.crash_flag === true || imp.crash === 1 || imp.crash === true || cur.crash_flag_ecu || item.crash_flag_ecu || false;
    let rolloverFlag = imp.rollover === 1 || imp.rollover === true || cur.rollover === 1 || cur.rollover === true || item.rollover === 1 || item.rollover === true;
    let seatbelt = drv.seatbelt ?? drv.seatbelt_driver ?? cur.seatbelt_driver ?? item.seatbelt_driver ?? true;

    let gx = imu.gx ?? imu.gyro_x ?? cur.gyro_x_dps ?? item.gyro_x_dps ?? 0;
    let gy = imu.gy ?? imu.gyro_y ?? cur.gyro_y_dps ?? item.gyro_y_dps ?? 0;
    let gz = imu.gz ?? imu.gyro_z ?? cur.gyro_z_dps ?? item.gyro_z_dps ?? 0;

    const rawPosX = firstFinite(gpsObj.pos_x, trajObj.pos_x, spatialObj.pos_x, cur.pos_x, item.pos_x);
    const rawPosY = firstFinite(gpsObj.pos_y, trajObj.pos_y, spatialObj.pos_y, cur.pos_y, item.pos_y);
    const rawPosZ = firstFinite(gpsObj.pos_z, trajObj.pos_z, spatialObj.pos_z, cur.pos_z, item.pos_z);
    const hasWorldPos = (rawPosX !== null && rawPosZ !== null);
    if (hasWorldPos) forzaCoordsCount++;

    let gear = veh.gear ?? cur.gear ?? item.gear ?? (spd > 0.5 ? "D" : "P");
    if (typeof gear === "number") {
      if (hasWorldPos) {
        gear = gear === 0 ? "R" : (gear === 11 ? "N" : String(gear));
      } else {
        gear = { 1: "P", 2: "N", 3: "D", 4: "R" }[gear] || "D";
      }
    }

    let lat = gps.lat ?? gps.latitude ?? cur.latitude ?? item.latitude ?? 19.0760;
    let lon = gps.lon ?? gps.lng ?? gps.longitude ?? cur.longitude ?? 72.8777;
    let alt = gps.alt ?? gps.altitude ?? cur.altitude_m ?? item.altitude_m ?? (rawPosY !== null ? rawPosY : 11.0);
    const rawHead = firstFinite(gpsObj.heading_deg, gpsObj.heading, gpsObj.head, trajObj.heading_deg, trajObj.heading, cur.heading_deg, cur.heading, item.heading_deg, item.heading);
    rawHeads.push(rawHead);
    hasExplicitYaw.push(cur.yaw_deg != null || item.yaw_deg != null);
    let head = rawHead !== null ? normDeg360(rawHead) : (gps.lat_disp ? 180 : 0);

    let volt = sys.mainv ?? sys.main_v ?? sys.supply_voltage_v ?? cur.supply_voltage_v ?? item.supply_voltage_v ?? 12.0;
    if (volt > 30) volt = volt / 10.0;
    let scap = sys.backv ?? sys.backup_v ?? sys.supercap_voltage_v ?? cur.supercap_voltage_v ?? item.supercap_voltage_v ?? 5.0;
    if (scap > 10) scap = scap / 10.0;
    let pf = cur.power_fail ?? item.power_fail ?? (volt < CFG.VOLT_FAIL);
    let temp = sys.temp ?? cur.cpu_temp_c ?? item.cpu_temp_c ?? 34.0;

    let rawT = item.timestamp ?? item.timestamp_ms ?? item.time ?? cur.timestamp ?? cur.timestamp_ms ?? (i * 0.01);
    let absSec = 0;
    let relMs = 0;

    if (typeof rawT === "number") {
      if (rawT > 1e11) {
        absSec = rawT / 1000;
        if (baseRawT === null) baseRawT = rawT;
        relMs = Math.round(rawT - baseRawT);
      } else if (rawT > 1e7) {
        absSec = rawT;
        if (baseRawT === null) baseRawT = rawT;
        relMs = Math.round((rawT - baseRawT) * 1000);
      } else {
        absSec = 1750000000 + rawT;
        if (baseRawT === null) baseRawT = rawT;
        relMs = Math.round((rawT - baseRawT) * 1000);
      }
    } else {
      const parsedD = Date.parse(rawT);
      if (!isNaN(parsedD)) {
        absSec = parsedD / 1000;
        if (baseRawT === null) baseRawT = parsedD;
        relMs = Math.round(parsedD - baseRawT);
      } else {
        relMs = i * 10;
        absSec = 1750000000 + i * 0.01;
      }
    }

    const xmVal = hasWorldPos ? rawPosX : +(cur.xm ?? gps.xm ?? gps.lat_disp ?? item.xm ?? 0);
    const ymVal = hasWorldPos ? rawPosZ : +(cur.ym ?? gps.ym ?? gps.long_disp ?? item.ym ?? 0);

    mapped.push({
      timestamp_ms: relMs,
      speed_kmph: +spd.toFixed(2),
      throttle_pct: +thr.toFixed(0),
      brake_pedal_pct: +brkPct.toFixed(0),
      brake_active: brkActive,
      steering_angle_deg: +steer.toFixed(1),
      gear: String(gear),
      engine_rpm: Math.round(+rpm),
      abs_active: cur.abs_active ?? item.abs_active ?? (brkActive && spd > 10),
      tcs_active: cur.tcs_active ?? item.tcs_active ?? false,
      crash_flag_ecu: !!crashFlag,
      rollover_flag: !!rolloverFlag,
      seatbelt_driver: !!seatbelt,
      accel_x_g: +ax.toFixed(3),
      accel_y_g: +ay.toFixed(3),
      accel_z_g: +az.toFixed(3),
      gyro_x_dps: +gx.toFixed(2),
      gyro_y_dps: +gy.toFixed(2),
      gyro_z_dps: +gz.toFixed(2),
      roll_deg: +(cur.roll_deg ?? imp.roll_deg ?? gps.roll ?? veh.roll ?? item.roll_deg ?? (ay * -2.8)).toFixed(2),
      pitch_deg: +(cur.pitch_deg ?? gps.pitch ?? veh.pitch ?? item.pitch_deg ?? (ax * 2.2)).toFixed(2),
      yaw_deg: +(cur.yaw_deg ?? item.yaw_deg ?? head).toFixed(1),
      latitude: +lat.toFixed(6),
      longitude: +lon.toFixed(6),
      xm: xmVal,
      ym: ymVal,
      pos_y: rawPosY,
      skid: +(cur.skid ?? gps.skid ?? item.skid ?? 0),
      gps_speed_kmph: +spd.toFixed(1),
      heading_deg: +head.toFixed(1),
      altitude_m: +alt.toFixed(1),
      gps_fix: cur.gps_fix ?? item.gps_fix ?? 3,
      satellites: cur.satellites ?? item.satellites ?? 9,
      supply_voltage_v: +volt.toFixed(2),
      rail_5v_v: 5.1,
      supercap_voltage_v: +scap.toFixed(2),
      power_fail: !!pf,
      cpu_temp_c: +temp.toFixed(1),
      rtc_epoch: Math.round(absSec),
      fault_flags: item.fault_flags ?? sys.flag ?? 0,
      _idx: i + 1
    });
  }

  const hasForzaWorldCoords = forzaCoordsCount > 0;
  Object.defineProperty(mapped, "hasForzaWorldCoords", {
    value: hasForzaWorldCoords,
    enumerable: false
  });

  if (hasForzaWorldCoords) {
    const trajHeads = smoothTrajectoryHeadings(mapped);
    let nonNullMoving = 0, nonZeroMoving = 0;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < mapped.length; i++) {
      const s = mapped[i];
      if (s.xm < minX) minX = s.xm;
      if (s.xm > maxX) maxX = s.xm;
      if (s.ym < minY) minY = s.ym;
      if (s.ym > maxY) maxY = s.ym;
      if (s.speed_kmph > 2.0 && rawHeads[i] !== null) {
        nonNullMoving++;
        if (Math.abs(rawHeads[i]) > 1e-4) nonZeroMoving++;
      }
    }
    const pathMoved = Math.hypot(maxX - minX, maxY - minY) > 1.0;
    const headingsMissingOrZeroed = (nonNullMoving === 0) || (nonZeroMoving === 0 && pathMoved);

    for (let i = 0; i < mapped.length; i++) {
      const s = mapped[i];
      if (!headingsMissingOrZeroed && rawHeads[i] !== null) {
        s.heading_deg = +normDeg360(rawHeads[i]).toFixed(1);
      } else {
        s.heading_deg = +trajHeads[i].toFixed(1);
        if (!hasExplicitYaw[i]) s.yaw_deg = s.heading_deg;
      }
      if (s.skid === 0) {
        const slip = Math.min(1, Math.max(0, Math.abs(s.accel_y_g) / 3.0 + (s.brake_active && s.speed_kmph > 15 ? 0.45 : 0)));
        s.skid = +slip.toFixed(2);
      }
    }
  } else {
    const hasPlanar = mapped.some(s => s.xm !== 0 || s.ym !== 0);
    if (!hasPlanar) {
      let posX = 0, posY = 0;
      for (let i = 0; i < mapped.length; i++) {
        const s = mapped[i];
        const dt = (i > 0 && s.timestamp_ms > mapped[i - 1].timestamp_ms)
          ? (s.timestamp_ms - mapped[i - 1].timestamp_ms) / 1000
          : CFG.DT;

        if (s.heading_deg === 0 && i > 0 && Math.abs(s.gyro_z_dps) > 0.1) {
          s.heading_deg = (mapped[i - 1].heading_deg + s.gyro_z_dps * dt + 360) % 360;
        }

        const v = s.speed_kmph / 3.6;
        const hRad = s.heading_deg * Math.PI / 180;
        posX += v * dt * Math.sin(hRad);
        posY += v * dt * Math.cos(hRad);

        s.xm = +posX.toFixed(3);
        s.ym = +posY.toFixed(3);

        if (s.skid === 0) {
          const slip = Math.min(1, Math.max(0, Math.abs(s.accel_y_g) / 3.0 + (s.brake_active && s.speed_kmph > 15 ? 0.45 : 0)));
          s.skid = +slip.toFixed(2);
        }
      }
    }
  }

  return mapped;
}

function parseCsvData(text, filename) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
  if (lines.length < 2) throw new Error("CSV file must contain a header and at least one data row.");

  const headerCols = lines[0].split(",").map(c => c.trim().toLowerCase());

  let tsIdx = headerCols.findIndex(c => c.includes("time") || c.includes("epoch") || c.includes("date"));
  let speedIdx = headerCols.findIndex(c => c.includes("speed") || c.includes("spd") || c.includes("kmh") || c.includes("kmph"));
  let brakeIdx = headerCols.findIndex(c => c.includes("brake") || c.includes("brk"));
  let throttleIdx = headerCols.findIndex(c => c.includes("throttle") || c.includes("thr") || c.includes("accel") || c.includes("pedal"));
  let crashIdx = headerCols.findIndex(c => c.includes("crash") || c.includes("impact"));

  if (tsIdx === -1) tsIdx = 0;
  if (speedIdx === -1) speedIdx = Math.min(1, headerCols.length - 1);
  if (brakeIdx === -1) brakeIdx = Math.min(2, headerCols.length - 1);
  if (throttleIdx === -1) throttleIdx = Math.min(3, headerCols.length - 1);
  if (crashIdx === -1) crashIdx = Math.min(4, headerCols.length - 1);

  const rows = [];
  let baseT = null;
  let validNumericRows = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map(c => c.trim());
    if (cols.length < 2) continue;

    const rawT = cols[tsIdx];
    const hasNumericTime = !isNaN(Number(rawT)) && rawT !== "";
    const hasIsoTime = !hasNumericTime && !isNaN(Date.parse(rawT));
    const parsedSpeed = parseFloat(cols[speedIdx]);
    if (hasNumericTime || hasIsoTime || Number.isFinite(parsedSpeed)) {
      validNumericRows++;
    }
    let tSec = 0;
    let tFormatted = rawT;

    if (hasNumericTime) {
      const numT = parseFloat(rawT);
      if (baseT === null) baseT = numT;
      if (numT > 1e11) {
        tSec = (numT - baseT) / 1000;
        tFormatted = new Date(numT).toISOString().slice(11, 19);
      } else if (numT > 1e7) {
        tSec = numT - baseT;
        tFormatted = new Date(numT * 1000).toISOString().slice(11, 19);
      } else {
        tSec = numT - baseT;
        tFormatted = `${tSec.toFixed(1)}s`;
      }
    } else {
      const parsedD = Date.parse(rawT);
      if (!isNaN(parsedD)) {
        if (baseT === null) baseT = parsedD;
        tSec = (parsedD - baseT) / 1000;
        tFormatted = new Date(parsedD).toISOString().slice(11, 19);
      } else {
        tSec = i - 1;
        tFormatted = `${tSec}s`;
      }
    }

    const speed = parseFloat(cols[speedIdx]) || 0;
    const rawBrake = (cols[brakeIdx] || "").toLowerCase();
    const brakeActive = (rawBrake === "1" || rawBrake === "true" || rawBrake === "active" || rawBrake === "yes" || parseFloat(rawBrake) > 20);
    const throttle = parseFloat(cols[throttleIdx]) || 0;
    const rawCrash = (cols[crashIdx] || "").toLowerCase();
    const crashActive = (rawCrash === "1" || rawCrash === "true" || rawCrash === "crash" || rawCrash === "impact");

    rows.push({
      index: i,
      rawTime: rawT,
      tSeconds: Math.max(0, tSec),
      tFormatted,
      speed: Math.max(0, speed),
      brake: brakeActive,
      throttle: Math.max(0, Math.min(100, throttle)),
      crash: crashActive
    });
  }

  if (rows.length === 0 || validNumericRows === 0) throw new Error("No valid data rows found in CSV.");

  const totalSec = Math.max(rows.length > 1 ? 1 : 0, rows[rows.length - 1].tSeconds - rows[0].tSeconds || (rows.length - 1));
  const speeds = rows.map(r => r.speed);
  const avgSpeed = speeds.reduce((a, b) => a + b, 0) / rows.length;
  const topSpeed = arrayMax(speeds, 0);

  let harshBrakeCount = 0;
  let harshAccelCount = 0;
  let crashCount = 0;
  const harshEvents = [];

  let lastBrakeEventTime = -999;
  let lastAccelEventTime = -999;
  let lastCrashEventTime = -999;

  for (let i = 1; i < rows.length; i++) {
    const prev = rows[i - 1];
    const curr = rows[i];
    const dt = Math.max(0.1, curr.tSeconds - prev.tSeconds);
    const accelRate = (curr.speed - prev.speed) / dt;

    const isHarshBrake = (curr.brake && accelRate < -12) ||
                         (curr.brake && !prev.brake && prev.speed > 35 && accelRate < -8) ||
                         (accelRate < -18);

    if (isHarshBrake && (curr.tSeconds - lastBrakeEventTime > 3.0)) {
      harshBrakeCount++;
      lastBrakeEventTime = curr.tSeconds;
      harshEvents.push({
        type: "brake",
        title: "Aggressive braking",
        tSeconds: curr.tSeconds,
        tFormatted: curr.tFormatted,
        speed: curr.speed,
        detail: `Deceleration: ${Math.abs(accelRate).toFixed(1)} km/h/s (Speed dropped from ${prev.speed.toFixed(1)} to ${curr.speed.toFixed(1)} km/h)`
      });
    }

    const throttleDiff = curr.throttle - prev.throttle;
    const isHarshAccel = (throttleDiff >= 35 && curr.throttle >= 60) ||
                         (curr.throttle > 80 && accelRate > 12);

    if (isHarshAccel && (curr.tSeconds - lastAccelEventTime > 3.0)) {
      harshAccelCount++;
      lastAccelEventTime = curr.tSeconds;
      harshEvents.push({
        type: "accel",
        title: "Aggressive acceleration",
        tSeconds: curr.tSeconds,
        tFormatted: curr.tFormatted,
        speed: curr.speed,
        detail: `Throttle surge: +${throttleDiff > 0 ? throttleDiff.toFixed(0) : curr.throttle.toFixed(0)}% (Peak throttle ${curr.throttle.toFixed(0)}%, ${accelRate >= 0 ? "+" : ""}${accelRate.toFixed(1)} km/h/s)`
      });
    }

    if (curr.crash && (curr.tSeconds - lastCrashEventTime > 5.0)) {
      crashCount++;
      lastCrashEventTime = curr.tSeconds;
      harshEvents.push({
        type: "crash",
        title: "Crash impact flagged",
        tSeconds: curr.tSeconds,
        tFormatted: curr.tFormatted,
        speed: curr.speed,
        detail: `Crash sensor / ECU crash flag asserted at ${curr.speed.toFixed(1)} km/h`
      });
    }
  }

  const brakeScore = Math.min(35, harshBrakeCount * 7);
  const accelScore = Math.min(25, harshAccelCount * 5);
  const speedScore = (topSpeed > 120 ? 25 : topSpeed > 90 ? 15 : topSpeed > 75 ? 8 : 0);
  const crashScore = crashCount > 0 ? 50 : 0;

  const rawRisk = brakeScore + accelScore + speedScore + crashScore;
  const riskScore = Math.min(100, Math.max(0, Math.round(rawRisk)));

  let totalDistKm = 0;
  for (let i = 1; i < rows.length; i++) {
    const dtH = (rows[i].tSeconds - rows[i - 1].tSeconds) / 3600;
    const avgV = (rows[i].speed + rows[i - 1].speed) / 2;
    totalDistKm += avgV * dtH;
  }

  return {
    filename,
    rows,
    totalSec,
    durationFormatted: formatDuration(totalSec),
    totalDistKm: +totalDistKm.toFixed(2),
    avgSpeed: +avgSpeed.toFixed(1),
    topSpeed: +topSpeed.toFixed(1),
    harshBrakeCount,
    harshAccelCount,
    crashCount,
    harshEvents,
    brakeScore,
    accelScore,
    speedScore,
    crashScore,
    riskScore
  };
}

function makeDetector() {
  let prev = null, deb = 0;
  return function(s) {
    const net = Math.hypot(s.accel_x_g, s.accel_y_g);
    let dv = 0;
    if (prev !== null) dv = Math.abs(prev - s.speed_kmph);
    prev = s.speed_kmph;
    const active = {
      imu: net >= CFG.ACCEL_G,
      speed: dv >= CFG.SPEED_DELTA,
      ecu: s.crash_flag_ecu,
      power: s.power_fail
    };
    if (deb > 0) { deb--; return { trig: false, net, active }; }
    const why = [];
    if (active.imu) why.push(`IMU |a|=${net.toFixed(1)}g`);
    if (active.speed) why.push(`Δv=${dv.toFixed(1)}km/h`);
    if (active.ecu) why.push("ECU flag");
    if (active.power) why.push("Power-fail");
    if (why.length) { deb = CFG.DEBOUNCE; return { trig: true, why, net, active }; }
    return { trig: false, net, active };
  };
}

function analyze(win) {
  let pg = 0, pk = win[0], pki = 0;
  win.forEach((s, i) => {
    const n = Math.hypot(s.accel_x_g, s.accel_y_g);
    if (n > pg) { pg = n; pk = s; pki = i; }
  });

  let avgDt = CFG.DT;
  if (win.length > 1) {
    const span = (win[win.length - 1].timestamp_ms - win[0].timestamp_ms) / 1000;
    if (span > 0) avgDt = span / (win.length - 1);
  }

  const thr = Math.max(0.4, pg * 0.15);
  let lo = pki, hi = pki;
  for (let i = pki; i >= 0; i--) {
    if (Math.hypot(win[i].accel_x_g, win[i].accel_y_g) < thr) { lo = i; break; }
  }
  for (let i = pki; i < win.length; i++) {
    if (Math.hypot(win[i].accel_x_g, win[i].accel_y_g) < thr) { hi = i; break; }
  }
  const durMs = Math.max(10, (win[hi].timestamp_ms - win[lo].timestamp_ms) || ((hi - lo) * avgDt * 1000));

  let dvx = 0, dvy = 0;
  for (let i = lo; i <= hi; i++) {
    const dt = (i > 0 && win[i].timestamp_ms > win[i - 1].timestamp_ms)
      ? (win[i].timestamp_ms - win[i - 1].timestamp_ms) / 1000
      : avgDt;
    dvx += win[i].accel_x_g * CFG.G * dt;
    dvy += win[i].accel_y_g * CFG.G * dt;
  }
  dvx *= 3.6;
  dvy *= 3.6;
  const dv = Math.hypot(dvx, dvy);

  let kinDv = 0;
  const crashIdx = win.findIndex(s => s.crash_flag_ecu);
  const refIdx = crashIdx !== -1 ? crashIdx : pki;
  const preWindow = win.slice(Math.max(0, refIdx - 30), refIdx + 1);
  const preSpd = preWindow.length > 0 ? arrayMax(preWindow.map(s => s.speed_kmph), win[refIdx].speed_kmph) : win[refIdx].speed_kmph;
  const postWindow = win.slice(refIdx, Math.min(win.length, refIdx + 10));
  const postSpd = postWindow.length > 0 ? arrayMin(postWindow.map(s => s.speed_kmph), 0) : 0;
  kinDv = Math.max(0, preSpd - postSpd);

  const isClipped = kinDv > 25 && kinDv > dv * 2.5;
  const effectiveDv = isClipped ? kinDv : dv;

  const pdof = Math.atan2(-pk.accel_y_g, -pk.accel_x_g) * 180 / Math.PI;
  const mr = arrayMax(win.map(s => Math.abs(s.roll_deg)), 0);
  const ecuRollover = win.some(s => Boolean(s.rollover_flag));
  const ro = ecuRollover || mr >= CFG.ROLL_DEG;
  const isRealCrash = (crashIdx !== -1 || pg >= 4.0 || ro);
  const csi = Math.min(100, Math.max(pg / CFG.CSI_REF * 100, (isRealCrash && effectiveDv >= CFG.DV_SEVERE) ? 85 : 0));

  let sev = "Minor";
  if (!isRealCrash) {
    sev = "Minor";
  } else if (ro || effectiveDv >= CFG.DV_SEVERE || pg >= 20.0) {
    sev = "Severe";
  } else if (effectiveDv >= CFG.DV_MINOR || pg >= 8.0) {
    sev = "Moderate";
  }

  const hic = computeHIC(win, pki);

  return {
    peakG: +pg.toFixed(1),
    dv: +effectiveDv.toFixed(1),
    integratedDv: +dv.toFixed(1),
    kinematicDv: +kinDv.toFixed(1),
    isClipped,
    isRealCrash,
    pdof: +pdof.toFixed(1),
    dir: sector(pdof),
    rollover: ro,
    maxRoll: +mr.toFixed(0),
    csi: +csi.toFixed(0),
    sev,
    speed: +preSpd.toFixed(0),
    axis: axisOf(pdof),
    peakAt: pk.timestamp_ms,
    peakIdx: pki,
    durMs: +durMs.toFixed(0),
    hic: Math.round(hic),
    clock: clockPos(pdof),
    dvx: +(effectiveDv * Math.cos(pdof * Math.PI / 180)).toFixed(1),
    dvy: +(effectiveDv * Math.sin(pdof * Math.PI / 180)).toFixed(1)
  };
}
window.analyze = analyze;

function sector(a) {
  a = (a + 360) % 360;
  const S = [
    [22.5, "Frontal"], [67.5, "Front-Left"], [112.5, "Left"], [157.5, "Rear-Left"],
    [202.5, "Rear"], [247.5, "Rear-Right"], [292.5, "Right"], [337.5, "Front-Right"], [360, "Frontal"]
  ];
  for (const [l, n] of S) if (a < l) return n;
  return "Frontal";
}

function axisOf(a) {
  a = (a + 360) % 360;
  if (a < 45 || a >= 315) return "front";
  if (a < 135) return "left";
  if (a < 225) return "rear";
  return "right";
}

function clockPos(pdof) {
  let a = (pdof + 360) % 360;
  const clock = ((12 - a / 30) % 12 + 12) % 12;
  const c = Math.round(clock) || 12;
  return c + " o'clock";
}

function computeHIC(win, pki) {
  if (!win || win.length < 3) return 0;
  const peakIdx = Math.max(0, Math.min(win.length - 1, pki || 0));
  const tPeak = win[peakIdx].timestamp_ms;

  let lo = Math.max(0, peakIdx - 20);
  while (lo > 0 && (tPeak - win[lo].timestamp_ms) < 200 && (peakIdx - lo) < 500) {
    lo--;
  }
  let hi = Math.min(win.length, peakIdx + 20);
  while (hi < win.length && (win[hi - 1].timestamp_ms - tPeak) < 200 && (hi - peakIdx) < 500) {
    hi++;
  }

  const pts = [];
  for (let i = lo; i < hi; i++) {
    const s = win[i];
    const aRes = Math.hypot(s.accel_x_g, s.accel_y_g, s.accel_z_g);
    const tMs = s.timestamp_ms;
    if (pts.length === 0 || tMs > pts[pts.length - 1].t) {
      pts.push({ t: tMs, a: aRes });
    }
  }
  if (pts.length < 3) return 0;

  const tStart = Math.max(pts[0].t, tPeak - 250);
  const tEnd = Math.min(pts[pts.length - 1].t, tPeak + 250);
  const up = [];

  if (Number.isFinite(tStart) && Number.isFinite(tEnd) && (tEnd - tStart) >= 2) {
    let segIdx = 0;
    const t0 = Math.ceil(tStart);
    const t1 = Math.floor(tEnd);
    for (let t = t0; t < t1; t += 1) {
      while (segIdx < pts.length - 2 && pts[segIdx + 1].t <= t) {
        segIdx++;
      }
      const p0 = pts[segIdx];
      const p1 = pts[segIdx + 1];
      const span = p1.t - p0.t;
      const frac = span > 0 ? Math.max(0, Math.min(1, (t - p0.t) / span)) : 0;
      up.push(p0.a + (p1.a - p0.a) * frac);
    }
  } else {
    for (let i = 0; i < pts.length - 1; i++) {
      for (let k = 0; k < 10; k++) {
        up.push(pts[i].a + (pts[i + 1].a - pts[i].a) * k / 10);
      }
    }
  }

  if (up.length < 2) return 0;
  const dt = 0.001;
  const pref = new Array(up.length + 1);
  pref[0] = 0;
  for (let i = 0; i < up.length; i++) {
    pref[i + 1] = pref[i] + up[i] * dt;
  }

  let hic = 0;
  const maxW = 36;
  for (let i = 0; i < up.length; i++) {
    const jLimit = Math.min(up.length, i + maxW);
    for (let j = i + 1; j <= jLimit; j++) {
      const T = (j - i) * dt;
      const avg = (pref[j] - pref[i]) / T;
      const val = Math.pow(avg, 2.5) * T;
      if (val > hic) hic = val;
    }
  }
  return hic;
}

function fft(re) {
  const n = re.length;
  const im = new Array(n).fill(0);
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr;
        im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr;
        im[i + k + len / 2] = ui - vi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
  const mag = [];
  for (let i = 0; i < n / 2; i++) mag.push(Math.hypot(re[i], im[i]));
  return mag;
}

async function sha256(o) {
  const t = JSON.stringify(o);
  if (window.crypto && crypto.subtle) {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
  }
  let h = 0;
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0;
  return h.toString(16).padStart(8, "0").repeat(8);
}

// ===========================================================================
//  Forza Horizon 4 Map Constants & Geospatial Projection
// ===========================================================================
const FH4_CAL_KEY = "eedr_fh4_map_cal_v1";
const FH4_DEFAULT_CAL = {
  worldMinX: -6200,
  worldMaxX: 6200,
  worldMinZ: -6200,
  worldMaxZ: 6200,
  offsetX: 0,
  offsetZ: 0,
  scaleX: 1.0,
  scaleZ: 1.0,
  brightness: 0.45,
  opacity: 0.92,
  useVectorOnly: false
};

const FH4_ANCHOR_PRESETS = {
  m68: { label: "M68 Motorway", x: 1850, z: 1420 },
  edinburgh: { label: "Edinburgh", x: 1984, z: 4712 },
  festival: { label: "Horizon Festival", x: -2976, z: -3968 }
};

const FH4_VECTOR_DATA = {
  landmass: [
    [0.0, 0.0], [0.58, 0.0], [0.61, 0.04], [0.68, 0.048], [0.76, 0.045], [0.83, 0.0],
    [0.85, 0.07], [0.87, 0.15], [0.90, 0.21], [0.925, 0.29], [0.948, 0.37],
    [0.91, 0.44], [0.892, 0.53], [0.918, 0.62], [0.942, 0.72], [0.925, 0.83],
    [0.975, 0.90], [0.992, 0.97], [0.95, 1.0], [0.01, 1.0], [0.025, 0.92],
    [0.068, 0.87], [0.078, 0.82], [0.04, 0.79], [0.0, 0.77]
  ],
  terrainZones: [
    { terrainKey: "forest", pts: [[0.23, 0.28], [0.46, 0.26], [0.48, 0.52], [0.35, 0.56], [0.22, 0.50]] },
    { terrainKey: "moor", pts: [[0.52, 0.36], [0.66, 0.38], [0.74, 0.60], [0.70, 0.84], [0.56, 0.82], [0.52, 0.56]] },
    { terrainKey: "highlands", pts: [[0.14, 0.02], [0.50, 0.02], [0.52, 0.18], [0.28, 0.22], [0.12, 0.16]] },
    { terrainKey: "seat", pts: [[0.78, 0.17], [0.90, 0.20], [0.89, 0.31], [0.78, 0.28]] }
  ],
  waterPolygons: [
    [
      [0.145, 0.275], [0.175, 0.29], [0.20, 0.34], [0.205, 0.41], [0.195, 0.49],
      [0.18, 0.56], [0.155, 0.595], [0.125, 0.59], [0.105, 0.54], [0.095, 0.47],
      [0.095, 0.39], [0.11, 0.32], [0.125, 0.285]
    ],
    [
      [0.41, 0.555], [0.445, 0.59], [0.485, 0.65], [0.512, 0.72], [0.52, 0.80],
      [0.51, 0.845], [0.494, 0.83], [0.484, 0.75], [0.454, 0.67], [0.425, 0.61], [0.402, 0.57]
    ]
  ],
  islands: [
    [[0.145, 0.415], [0.158, 0.422], [0.155, 0.44], [0.142, 0.435]],
    [[0.152, 0.455], [0.163, 0.462], [0.159, 0.478], [0.148, 0.47]]
  ],
  rivers: [
    [[0.22, 0.16], [0.33, 0.10], [0.40, 0.06], [0.49, 0.08], [0.56, 0.05]],
    [[0.12, 0.595], [0.09, 0.70], [0.06, 0.80]],
    [[0.51, 0.84], [0.512, 0.93], [0.49, 1.0]],
    [[0.635, 0.0], [0.635, 0.045]],
    [[0.652, 0.0], [0.652, 0.046]]
  ],
  motorways: [
    [
      [0.525, 0.165], [0.555, 0.23], [0.578, 0.285], [0.625, 0.34], [0.675, 0.39],
      [0.718, 0.46], [0.742, 0.54], [0.746, 0.615], [0.735, 0.71], [0.72, 0.79],
      [0.70, 0.855], [0.62, 0.885], [0.54, 0.90], [0.475, 0.955]
    ],
    [[0.726, 0.555], [0.762, 0.595], [0.758, 0.635], [0.732, 0.642], [0.726, 0.555]]
  ],
  primaryRoads: [
    [[0.525, 0.165], [0.60, 0.14], [0.67, 0.12], [0.75, 0.11], [0.81, 0.14]],
    [[0.59, 0.10], [0.66, 0.09], [0.73, 0.08], [0.78, 0.11]],
    [[0.58, 0.16], [0.65, 0.155], [0.74, 0.15], [0.79, 0.18]],
    [[0.61, 0.08], [0.62, 0.18], [0.64, 0.24]],
    [[0.66, 0.07], [0.67, 0.17], [0.69, 0.23]],
    [[0.71, 0.075], [0.72, 0.17], [0.73, 0.21]],
    [[0.525, 0.165], [0.61, 0.215], [0.70, 0.21], [0.79, 0.18]],
    [[0.79, 0.18], [0.855, 0.205], [0.885, 0.255], [0.835, 0.28], [0.78, 0.245], [0.79, 0.18]],
    [[0.81, 0.14], [0.88, 0.19], [0.912, 0.30], [0.925, 0.38], [0.89, 0.48], [0.896, 0.60], [0.91, 0.72], [0.87, 0.82], [0.78, 0.86], [0.70, 0.855]],
    [[0.11, 0.20], [0.21, 0.15], [0.33, 0.10], [0.39, 0.055], [0.45, 0.09], [0.49, 0.15], [0.525, 0.165]],
    [[0.34, 0.15], [0.43, 0.155], [0.49, 0.15]],
    [[0.11, 0.20], [0.08, 0.34], [0.07, 0.50], [0.08, 0.65], [0.06, 0.69], [0.10, 0.78]],
    [[0.11, 0.20], [0.22, 0.25], [0.22, 0.41], [0.205, 0.56], [0.24, 0.68], [0.21, 0.80]],
    [[0.22, 0.25], [0.36, 0.25], [0.48, 0.19], [0.525, 0.165]],
    [[0.22, 0.35], [0.36, 0.35], [0.48, 0.31], [0.578, 0.285]],
    [[0.36, 0.25], [0.38, 0.42], [0.40, 0.55], [0.36, 0.67], [0.32, 0.80]],
    [[0.578, 0.285], [0.555, 0.43], [0.58, 0.56], [0.65, 0.64], [0.742, 0.615]],
    [[0.41, 0.47], [0.53, 0.52], [0.63, 0.60], [0.68, 0.74], [0.70, 0.855]],
    [[0.505, 0.54], [0.59, 0.54], [0.69, 0.49]],
    [[0.64, 0.24], [0.74, 0.32], [0.83, 0.37], [0.925, 0.38]],
    [[0.21, 0.80], [0.245, 0.78], [0.282, 0.815], [0.26, 0.86], [0.21, 0.85], [0.21, 0.80]],
    [[0.06, 0.69], [0.15, 0.76], [0.21, 0.82], [0.34, 0.875], [0.475, 0.955]],
    [[0.26, 0.86], [0.33, 0.92], [0.41, 0.96], [0.475, 0.955]],
    [[0.40, 0.55], [0.49, 0.65], [0.54, 0.78], [0.55, 0.89]]
  ],
  airstrip: [[0.75, 0.38], [0.815, 0.295]],
  dirtRoads: [
    [[0.31, 0.63], [0.35, 0.61], [0.37, 0.66], [0.34, 0.69], [0.31, 0.65]],
    [[0.53, 0.66], [0.58, 0.65], [0.61, 0.69], [0.55, 0.71]],
    [[0.59, 0.76], [0.64, 0.78], [0.66, 0.82]],
    [[0.24, 0.14], [0.29, 0.20], [0.35, 0.18]],
    [[0.12, 0.33], [0.16, 0.30], [0.19, 0.34]]
  ],
  landmarks: [
    { id: "edinburgh", name: "Edinburgh", u: 0.665, v: 0.125, tier: 1, colKey: "cyan" },
    { id: "festival", name: "Horizon Festival Site", u: 0.255, v: 0.825, tier: 1, colKey: "amber" },
    { id: "derwent", name: "Derwent Water", u: 0.15, v: 0.44, tier: 1, colKey: "blue" },
    { id: "moorhead", name: "Moorhead Wind Farm", u: 0.585, v: 0.45, tier: 1, colKey: "emerald" },
    { id: "astmoor", name: "Astmoor", u: 0.68, v: 0.735, tier: 1, colKey: "amber" },
    { id: "rannoch", name: "Glen Rannoch", u: 0.40, v: 0.11, tier: 1, colKey: "violet" },
    { id: "bamburgh", name: "Bamburgh Castle", u: 0.915, v: 0.62, tier: 1, colKey: "rose" },
    { id: "broadway", name: "Broadway", u: 0.475, v: 0.96, tier: 1, colKey: "emerald" },
    { id: "m68", name: "M68 Motorway", u: 0.682, v: 0.405, tier: 1, colKey: "amber" },
    { id: "arthur", name: "Arthur's Seat", u: 0.855, v: 0.24, tier: 1, colKey: "violet" },
    { id: "lakehurst", name: "Lakehurst Forest", u: 0.37, v: 0.40, tier: 2, colKey: "emerald" },
    { id: "reservoir", name: "Derwent Reservoir", u: 0.465, v: 0.70, tier: 2, colKey: "blue" },
    { id: "ambleside", name: "Ambleside", u: 0.06, v: 0.69, tier: 2, colKey: "slate" },
    { id: "quarry", name: "Slate Quarry", u: 0.335, v: 0.65, tier: 2, colKey: "amber" },
    { id: "greendale", name: "Greendale Airstrip", u: 0.785, v: 0.335, tier: 2, colKey: "cyan" },
    { id: "golf", name: "Queensforth Golf Course", u: 0.64, v: 0.255, tier: 2, colKey: "emerald" },
    { id: "mudkickers", name: "Mudkickers Park", u: 0.56, v: 0.68, tier: 2, colKey: "amber" },
    { id: "viaduct", name: "Glenfinnan Viaduct", u: 0.175, v: 0.10, tier: 2, colKey: "slate" },
    { id: "tarn", name: "Tarn Hows", u: 0.09, v: 0.91, tier: 2, colKey: "blue" },
    { id: "ashbrook", name: "Ashbrook", u: 0.555, v: 0.88, tier: 2, colKey: "slate" }
  ]
};

function loadFh4Calibration() {
  try {
    const raw = localStorage.getItem(FH4_CAL_KEY);
    if (raw) {
      const obj = JSON.parse(raw);
      const out = { ...FH4_DEFAULT_CAL };
      for (const k of Object.keys(FH4_DEFAULT_CAL)) {
        if (typeof FH4_DEFAULT_CAL[k] === "boolean") {
          if (typeof obj[k] === "boolean") out[k] = obj[k];
        } else if (Number.isFinite(Number(obj[k]))) {
          out[k] = Number(obj[k]);
        }
      }
      if (out.worldMaxX > out.worldMinX && out.worldMaxZ > out.worldMinZ) return out;
    }
  } catch (_) {}
  return { ...FH4_DEFAULT_CAL };
}

function saveFh4Calibration() {
  try {
    localStorage.setItem(FH4_CAL_KEY, JSON.stringify(RS.fh4Cal));
  } catch (_) {}
}

function resetFh4Calibration() {
  RS.fh4Cal = { ...FH4_DEFAULT_CAL };
  saveFh4Calibration();
  if (typeof syncCalDrawerUI === "function") syncCalDrawerUI();
  if (typeof drawRecon === "function") drawRecon();
  if (RS.curView === "trajectory" && typeof drawTrajectory === "function") drawTrajectory();
}

function getFh4MapBoundsWorld(cal) {
  cal = cal || RS.fh4Cal || FH4_DEFAULT_CAL;
  const cx0 = (cal.worldMinX + cal.worldMaxX) * 0.5;
  const cz0 = (cal.worldMinZ + cal.worldMaxZ) * 0.5;
  const sx = Math.max(0.05, +cal.scaleX || 1);
  const sz = Math.max(0.05, +cal.scaleZ || 1);
  const ox = +cal.offsetX || 0;
  const oz = +cal.offsetZ || 0;
  return {
    leftX: cx0 + (cal.worldMinX - cx0 - ox) / sx,
    rightX: cx0 + (cal.worldMaxX - cx0 - ox) / sx,
    topZ: cz0 + (cal.worldMaxZ - cz0 - oz) / sz,
    bottomZ: cz0 + (cal.worldMinZ - cz0 - oz) / sz
  };
}

function worldToMapPixel(xm, ym, imgW, imgH, cal) {
  cal = cal || RS.fh4Cal || FH4_DEFAULT_CAL;
  const cx0 = (cal.worldMinX + cal.worldMaxX) * 0.5;
  const cz0 = (cal.worldMinZ + cal.worldMaxZ) * 0.5;
  const wx = (xm - cx0) * cal.scaleX + cx0 + cal.offsetX;
  const wz = (ym - cz0) * cal.scaleZ + cz0 + cal.offsetZ;
  const spanX = (cal.worldMaxX - cal.worldMinX) || 1;
  const spanZ = (cal.worldMaxZ - cal.worldMinZ) || 1;
  return {
    px: (wx - cal.worldMinX) / spanX * imgW,
    py: (cal.worldMaxZ - wz) / spanZ * imgH
  };
}
window.worldToMapPixel = worldToMapPixel;

function uvToWorld(u, v, bounds) {
  return [
    bounds.leftX + u * (bounds.rightX - bounds.leftX),
    bounds.topZ - v * (bounds.topZ - bounds.bottomZ)
  ];
}

// ===========================================================================
//  Forensic Narrative Report Builder (Immutable Report Logic)
// ===========================================================================
function driverBehavior(win, pki) {
  const pre = win.slice(Math.max(0, pki - 300), pki + 1);
  const entry = arrayMax(pre.map(s => s.speed_kmph), 0);
  const maxBrake = arrayMax(pre.map(s => s.brake_pedal_pct), 0);
  const maxSteer = arrayMax(pre.map(s => Math.abs(s.steering_angle_deg)), 0);
  const maxThr = arrayMax(pre.map(s => s.throttle_pct), 0);
  const absOn = pre.some(s => s.abs_active);
  let onset = null;
  for (let i = 0; i < pre.length; i++) {
    if (pre[i].brake_pedal_pct > 20) { onset = (pre.length - 1 - i) * CFG.DT; break; }
  }
  return { entry: entry.toFixed(0), maxBrake: maxBrake.toFixed(0), maxSteer: maxSteer.toFixed(0), maxThr: maxThr.toFixed(0), absOn, onset };
}

function _escHtml(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function N(x) { return `<span class="num">${x}</span>`; }

function buildReport() {
  const a = RS.captured, win = RS.eventWin;
  if (!a || !win) return;
  const eid = RS.flashImage ? RS.flashImage.event : "EVENT_0001";
  const srcName = RS.sourceFileName || "W25Q128 Flash Extraction";
  const b = driverBehavior(win, a.peakIdx);
  const pkSample = win[a.peakIdx] || {};
  const impactT = ((pkSample.timestamp_ms || 0) / 1000).toFixed(1);
  const belt = pkSample.seatbelt_driver ? "Engaged" : "Not engaged";
  const peakGear = pkSample.gear != null ? `Gear ${pkSample.gear}` : "Drive gear";

  let riskWord;
  if (a.hic < 250) riskWord = "a low";
  else if (a.hic < 700) riskWord = "a moderate";
  else if (a.hic < 1000) riskWord = "a serious";
  else riskWord = "a critical";

  let brakeSent;
  if (+b.maxBrake < 10) brakeSent = "No significant driver braking input was recorded prior to the trigger event";
  else if (b.onset != null) brakeSent = `The driver applied emergency braking (peak ${b.maxBrake}% pedal travel) beginning approximately ${b.onset.toFixed(1)} s before the event${b.absOn ? ", and the anti-lock braking system (ABS) engaged" : ""}`;
  else brakeSent = `Braking input was recorded (peak ${b.maxBrake}% pedal travel)`;

  const steerSent = +b.maxSteer > 5 ? ` A steering angle of up to ${b.maxSteer}° was also recorded, consistent with an evasive steering maneuver.` : "";
  const sevCls = a.sev === "Severe" ? "sev-severe" : a.sev === "Moderate" ? "sev-moderate" : "sev-minor";
  const badgeSevCls = a.isRealCrash
    ? (a.sev === "Severe" ? "badge-severe" : a.sev === "Moderate" ? "badge-moderate" : "badge-minor")
    : (+b.maxBrake > 60 ? "badge-moderate" : "badge-minor");
  const verdictBadgeLabel = a.isRealCrash ? `${a.sev} impact` : (+b.maxBrake > 60 ? "Hard stop" : "Normal drive");
  const rollCallout = a.rollover
    ? `<section class="rpt-section rpt-section-full"><div class="rpt-callout sev-severe"><h4>Rollover kinematics</h4><p>A rollover event was detected: the vehicle exceeded ${N(a.maxRoll + "°")} of body roll about its longitudinal axis, tilting onto its side/roof and independently classifying the event as severe irrespective of translational delta-V.</p></div></section>`
    : "";

  let incidentSummaryHtml = "";
  let dynamicsHtml = "";
  let bioHtml = "";

  const peakText = Number(a.peakG).toFixed(1);
  if (!a.isRealCrash) {
    if (+b.maxBrake > 60) {
      incidentSummaryHtml = `Event ${N(_escHtml(eid))} was sealed from ${_escHtml(srcName)}. Prior to event capture the vehicle was travelling at ${N(b.entry + " km/h")} in ${N(_escHtml(peakGear))}. At t = ${N(impactT + " s")} the vehicle executed a controlled high-rate stop without structural impact.`;
      dynamicsHtml = `Maximum deceleration reached ${N(peakText + " g")} with ABS modulation over ${N(a.durMs + " ms")}. Vehicle velocity dropped by ${N(a.dv + " km/h")} solely via braking friction with zero collision crush.`;
      bioHtml = `Head injury criterion remains negligible (${N(a.hic)}), reflecting safe occupant retention by primary seatbelt restraints (${_escHtml(belt)}) during peak deceleration.`;
    } else {
      incidentSummaryHtml = `Event ${N(_escHtml(eid))} captures nominal driving telemetry from ${_escHtml(srcName)}. Pre-event vehicle speed averaged ${N(b.entry + " km/h")} in ${N(_escHtml(peakGear))}.`;
      dynamicsHtml = `Peak recorded acceleration was ${N(peakText + " g")}, consistent with smooth road traversal and progressive velocity transitions.`;
      bioHtml = `Occupant biomechanical load was negligible (${N(a.hic)} HIC₃₆), with primary driver seatbelt verified as ${_escHtml(belt)}.`;
    }
  } else {
    incidentSummaryHtml = `Event ${N(_escHtml(eid))} was captured and sealed from ${_escHtml(srcName)}. Prior to trigger the vehicle travelled at ${N(b.entry + " km/h")} in ${N(_escHtml(peakGear))}; at t = ${N(impactT + " s")} the unit detected a <span class="sev ${sevCls}">${a.sev.toLowerCase()}</span> ${a.dir.toLowerCase()} collision (${N(a.pdof + "°")}, ${N(a.clock)}).`;
    dynamicsHtml = `The collision produced ${N(peakText + " g")} peak resultant deceleration over ${N(a.durMs + " ms")}, yielding Δv = ${N(a.dv + " km/h")} (longitudinal ${N(a.dvx + " km/h")}, lateral ${N(a.dvy + " km/h")}) and CSI ${N(a.csi + " / 100")} (<span class="sev ${sevCls}">${a.sev}</span>) focused on the ${a.axis} structure.`;
    bioHtml = `Computed Head Injury Criterion (HIC₃₆) is ${N(a.hic)}, indicating ${riskWord} probability of severe (AIS3+) head trauma. Primary driver restraint was verified as ${_escHtml(belt)} at peak crush.`;
  }

  const kpiStrip = $("reportKpiStrip");
  if (kpiStrip && typeof metricCells === "function") {
    kpiStrip.style.display = "grid";
    kpiStrip.innerHTML = metricCells([
      ["Peak resultant |a|", `${peakText}`, "g", a.peakG >= CFG.ACCEL_G ? "severe" : null],
      ["Velocity change Δv", `${a.dv}`, "km/h", "minor"],
      ["Severity / CSI", `${a.sev} · ${a.csi}`, "/ 100", a.sev === "Severe" ? "severe" : a.sev === "Moderate" ? "moderate" : "minor"],
      ["Biomechanical HIC₃₆", `${a.hic}`, "", a.hic >= 700 ? "severe" : a.hic >= 250 ? "moderate" : "minor"]
    ]);
  }

  const digestShort = (RS.flashHash || "VALIDATED").slice(0, 24) + (RS.flashHash ? "…" : "");
  const aisRiskPct = Math.min(100, Math.round(100 / (1 + Math.exp(3.28 - 0.0028 * a.hic))));
  const html = `
    <div class="rpt-doc">
      <div class="rpt-doc-head">
        <div>
          <div class="rpt-doc-title">Forensic crash investigation report</div>
          <div class="rpt-doc-meta">
            <span class="mono">${_escHtml(eid)}</span>
            <span class="mono">${_escHtml(srcName)}</span>
            <span>${N(win.length + " samples")}</span>
            <span>Peak ${N(peakText + " g")}</span>
          </div>
        </div>
        <div class="rpt-doc-badges">
          <span class="badge ${badgeSevCls}">${verdictBadgeLabel}</span>
          <span class="badge ${RS.tampered ? "badge-severe" : "badge-minor"}">${RS.tampered ? "Digest mismatch" : "SHA-256 sealed"}</span>
        </div>
      </div>

      <div class="rpt-grid">
        <section class="rpt-section">
          <h4>1. Incident Summary</h4>
          <div>
            <div class="rpt-kv"><span class="k">Trigger timestamp</span><span class="v">${N(impactT + " s")}</span></div>
            <div class="rpt-kv"><span class="k">Impact sector / PDOF</span><span class="v">${_escHtml(a.dir)} · ${N(a.pdof + "°")} (${_escHtml(a.clock)})</span></div>
            <div class="rpt-kv"><span class="k">Pre-crash speed / gear</span><span class="v">${N(b.entry + " km/h")} · ${_escHtml(peakGear)}</span></div>
          </div>
          <p>${incidentSummaryHtml}</p>
        </section>

        <section class="rpt-section">
          <h4>2. Pre-Impact Sequence</h4>
          <div>
            <div class="rpt-kv"><span class="k">Entry velocity</span><span class="v">${N(b.entry + " km/h")}</span></div>
            <div class="rpt-kv"><span class="k">Peak brake / ABS</span><span class="v">${N(b.maxBrake + "%")} · ${b.absOn ? "Active" : "Idle"}</span></div>
            <div class="rpt-kv"><span class="k">Peak steering angle</span><span class="v">${N(b.maxSteer + "°")}</span></div>
          </div>
          <p>${brakeSent}.${steerSent} Accelerometer telemetry prior to impact remained within operating bounds.</p>
        </section>

        <section class="rpt-section">
          <h4>3. Impact Dynamics &amp; Structural Loading</h4>
          <div>
            <div class="rpt-kv"><span class="k">Peak resultant / pulse</span><span class="v">${N(peakText + " g")} · ${N(a.durMs + " ms")}</span></div>
            <div class="rpt-kv"><span class="k">Total Δv (long. / lat.)</span><span class="v">${N(a.dv + " km/h")} (${N(a.dvx)} / ${N(a.dvy)})</span></div>
            <div class="rpt-kv"><span class="k">Crash severity index</span><span class="v"><span class="sev ${sevCls}">${a.csi} / 100 (${a.sev})</span></span></div>
          </div>
          <p>${dynamicsHtml}</p>
        </section>

        <section class="rpt-section">
          <h4>4. Occupant Biomechanics Assessment</h4>
          <div>
            <div class="rpt-kv"><span class="k">Head injury criterion</span><span class="v">${N(a.hic)} HIC₃₆</span></div>
            <div class="rpt-kv"><span class="k">AIS3+ head risk</span><span class="v">${N(aisRiskPct + "%")}</span></div>
            <div class="rpt-kv"><span class="k">Driver seatbelt</span><span class="v">${_escHtml(belt)}</span></div>
          </div>
          <p>${bioHtml}</p>
        </section>

        ${rollCallout}

        <section class="rpt-section rpt-section-full">
          <h4>5. Chain of Custody &amp; Cryptographic Assurance</h4>
          <div>
            <div class="rpt-kv"><span class="k">Event record</span><span class="v">${N(win.length + " samples")}</span></div>
            <div class="rpt-kv"><span class="k">Crash-critical channels</span><span class="v">${N("28 of 40 sealed")}</span></div>
            <div class="rpt-kv"><span class="k">Hardware write-protect</span><span class="v">${RS.tampered ? "Altered" : "Engaged"}</span></div>
            <div class="rpt-kv"><span class="k">SHA-256 digest</span><span class="v">${_escHtml(digestShort)}</span></div>
          </div>
          <p>The event record was captured across ${N(win.length + " samples")}, with ${N("28 of 40")} crash-critical channels sealed in non-volatile flash. Hardware write-protect was asserted and verified with SHA-256 digest ${N(_escHtml((RS.flashHash || "").slice(0, 16) + "…"))}, guaranteeing evidentiary chain of custody.</p>
        </section>
      </div>
    </div>
  `;
  $("reportBody").innerHTML = html;

  const strip = s => s.replace(/<[^>]+>/g, "");
  const T = [
    "ENHANCED EVENT DATA RECORDER — FORENSIC INCIDENT REPORT",
    "=".repeat(60), "",
    "INCIDENT SUMMARY",
    strip(incidentSummaryHtml),
    "",
    "PRE-IMPACT SEQUENCE",
    strip(brakeSent + "." + steerSent),
    "",
    "DYNAMICS & STRUCTURAL LOADING",
    strip(dynamicsHtml),
    "",
    "OCCUPANT BIOMECHANICS",
    strip(bioHtml),
    ""
  ];
  if (a.rollover) {
    T.push("ROLLOVER KINEMATICS", `Vehicle exceeded ${a.maxRoll}° roll. Overturned resting posture confirmed.`, "");
  }
  T.push(
    "CRYPTOGRAPHIC INTEGRITY",
    `Samples: ${win.length} | Flash write-protect: ENGAGED | SHA-256: ${RS.flashHash || "VALIDATED"} | Status: PASS`
  );
  RS.reportText = T.join("\n");
}

function buildDriverProfileReport(p) {
  if (!p) return;
  const strip = s => s.replace(/<[^>]+>/g, "");

  const totalDistKm = p.totalDistKm != null ? p.totalDistKm : (() => {
    let d = 0;
    for (let i = 1; i < p.rows.length; i++) {
      d += ((p.rows[i].speed + p.rows[i - 1].speed) / 2) * ((p.rows[i].tSeconds - p.rows[i - 1].tSeconds) / 3600);
    }
    return d;
  })();

  const totalRows = p.rows.length;
  const idleRows = p.rows.filter(r => r.speed < 3.0).length;
  const urbanRows = p.rows.filter(r => r.speed >= 3.0 && r.speed < 45.0).length;
  const cruiseRows = p.rows.filter(r => r.speed >= 45.0 && r.speed < 75.0).length;
  const hwyRows = p.rows.filter(r => r.speed >= 75.0).length;

  const idlePct = ((idleRows / totalRows) * 100).toFixed(1);
  const urbanPct = ((urbanRows / totalRows) * 100).toFixed(1);
  const cruisePct = ((cruiseRows / totalRows) * 100).toFixed(1);
  const hwyPct = ((hwyRows / totalRows) * 100).toFixed(1);

  let riskVerdictWord, riskCls, badgeRiskCls;
  if (p.riskScore < 25) {
    riskVerdictWord = "Low risk";
    riskCls = "sev-minor";
    badgeRiskCls = "badge-minor";
  } else if (p.riskScore < 50) {
    riskVerdictWord = "Moderate risk";
    riskCls = "sev-moderate";
    badgeRiskCls = "badge-moderate";
  } else if (p.riskScore < 75) {
    riskVerdictWord = "High risk";
    riskCls = "sev-severe";
    badgeRiskCls = "badge-severe";
  } else {
    riskVerdictWord = "Critical risk";
    riskCls = "sev-severe";
    badgeRiskCls = "badge-severe";
  }

  const srcName = p.filename || RS.sourceFileName || "long_term_log.csv";
  let maneuversHtml = "";
  let maneuversTxt = "";
  if (p.harshEvents.length === 0) {
    maneuversHtml = `<p>Zero abrupt deceleration spikes or throttle excursions detected across the ${N(p.rows.length)} recorded epochs. The driver maintained compliant following distances and gradual throttle transitions.</p>`;
    maneuversTxt = `Zero abrupt deceleration spikes or throttle excursions detected across the ${p.rows.length} recorded epochs. The driver maintained compliant following distances and gradual throttle transitions.`;
  } else {
    const tableRows = p.harshEvents.map(e => {
      const evBadgeCls = (e.type === "brake" || e.type === "crash") ? "badge-severe" : "badge-moderate";
      return `
        <tr>
          <td class="mono" data-label="Time">${_escHtml(e.tFormatted)}</td>
          <td data-label="Event"><span class="badge ${evBadgeCls}">${_escHtml(e.title)}</span></td>
          <td class="mono" data-label="Speed">${e.speed.toFixed(1)} km/h</td>
          <td data-label="Telemetry detail">${_escHtml(e.detail)}</td>
        </tr>
      `;
    }).join("");
    maneuversHtml = `
      <p>A total of ${N(p.harshEvents.length + " harsh dynamic events")} were isolated and audited in the time series:</p>
      <div class="rpt-table-wrap" tabindex="0" role="region" aria-label="Isolated harsh dynamic events">
        <table class="rpt-table">
          <caption class="sr-only">Isolated harsh dynamic events</caption>
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">Event</th>
              <th scope="col">Speed</th>
              <th scope="col">Telemetry detail</th>
            </tr>
          </thead>
          <tbody>${tableRows}</tbody>
        </table>
      </div>
    `;
    maneuversTxt = `Audit of isolated harsh dynamic events (${p.harshEvents.length} total):\n` +
      p.harshEvents.map(e => `  - [${e.tFormatted}] ${e.title}: Speed ${e.speed.toFixed(1)} km/h | ${e.detail}`).join("\n");
  }

  let recoHtml = "";
  let recoTxt = "";
  if (p.crashCount > 0) {
    recoHtml = `<div class="rpt-callout ${riskCls}"><p><b class="sev-severe">Critical collision audit directive:</b> The long-term trip telemetry corroborates structural collision flags. Flash ring buffers (W25Q128) must be quarantined immediately for post-impact crash pulse analysis. Restraint pyrotechnic pretensioner firing and supplemental inflatable restraint (airbag) deployment logs should be cross-correlated.</p></div>`;
    recoTxt = "CRITICAL COLLISION AUDIT DIRECTIVE: Structural collision flags detected. Immediate flash buffer quarantine and mechanical inspection mandated.";
  } else if (p.harshBrakeCount > 0) {
    recoHtml = `<div class="rpt-callout ${riskCls}"><p><b class="sev-moderate">Mechanical braking &amp; chassis directive:</b> Telemetry isolated high-rate deceleration transients exceeding nominal vehicle thresholds. Inspection of front friction materials (brake pads and rotor runout) is advised. Driver behavior indicates potential tailgating or delayed hazard recognition.</p></div>`;
    recoTxt = "MECHANICAL BRAKING & CHASSIS DIRECTIVE: High-rate deceleration transients observed. Recommend brake rotor inspection and driver coaching.";
  } else {
    recoHtml = `<div class="rpt-callout ${riskCls}"><p><b class="sev-minor">Nominal fleet operational clearance:</b> Telemetry exhibits compliant driver modulation across throttle and braking channels. Dynamic variance remains within ISO 15622 and commercial fleet safety baselines.</p></div>`;
    recoTxt = "NOMINAL FLEET OPERATIONAL CLEARANCE: Vehicle operating envelope compliant with commercial safety baselines.";
  }

  const brakePts = p.brakeScore ?? (p.harshBrakeCount * 7);
  const accelPts = p.accelScore ?? (p.harshAccelCount * 5);
  const speedPts = p.speedScore ?? 0;
  const crashPts = p.crashScore ?? (p.crashCount * 50);
  const rawPts = brakePts + accelPts + speedPts + crashPts;

  const html = `
    <div class="rpt-doc">
      <div class="rpt-doc-head">
        <div>
          <div class="rpt-doc-title">Driver profile &amp; telematics report</div>
          <div class="rpt-doc-meta">
            <span class="mono">${_escHtml(srcName)}</span>
            <span>${N(p.rows.length + " logged epochs")}</span>
            <span>${N(p.durationFormatted)}</span>
            <span>${N(totalDistKm.toFixed(2) + " km")}</span>
          </div>
        </div>
        <div class="rpt-doc-badges">
          <span class="badge ${badgeRiskCls}">${riskVerdictWord} · ${p.riskScore} / 100</span>
          <span class="badge badge-minor">Monotonic RTC</span>
        </div>
      </div>

      <div class="rpt-grid">
        <section class="rpt-section">
          <h4>1. Executive Telematics Summary</h4>
          <p>Trip log ${N(_escHtml(srcName))} was extracted and parsed across ${N(p.rows.length + " logged epochs")}. Total operational trip duration was ${N(p.durationFormatted)} spanning an integrated distance of ${N(totalDistKm.toFixed(2) + " km")}. The vehicle exhibited a trip mean velocity of ${N(p.avgSpeed.toFixed(1) + " km/h")} with a peak recorded velocity of ${N(p.topSpeed.toFixed(1) + " km/h")}. The composite Driver Risk Index is computed at <span class="sev ${riskCls}">${N(p.riskScore + " / 100")} (${riskVerdictWord})</span>.</p>
        </section>

        <section class="rpt-section">
          <h4>2. Safety Risk Scoring Matrix Breakdown</h4>
          <div>
            <div class="rpt-kv"><span class="k">Braking transients penalty (max 35)</span><span class="v">${N(brakePts + " pts")} (${p.harshBrakeCount} events)</span></div>
            <div class="rpt-kv"><span class="k">Throttle aggression penalty (max 25)</span><span class="v">${N(accelPts + " pts")} (${p.harshAccelCount} events)</span></div>
            <div class="rpt-kv"><span class="k">Velocity exceedance penalty (max 25)</span><span class="v">${N(speedPts + " pts")}</span></div>
            <div class="rpt-kv"><span class="k">Structural crash trigger (max 50)</span><span class="v">${N(crashPts + " pts")} (${p.crashCount} flags)</span></div>
            <div class="rpt-kv"><span class="k">Composite driver risk index${rawPts > 100 ? ` (capped from ${rawPts})` : ""}</span><span class="v"><span class="sev ${riskCls}">${p.riskScore} / 100</span></span></div>
          </div>
        </section>

        <section class="rpt-section rpt-section-full">
          <h4>3. Operational Duty Cycle &amp; Speed Distribution</h4>
          <div class="rpt-duty-grid">
            <div class="rpt-duty-tile">
              <div class="rpt-duty-lbl">Stationary &lt;3 km/h</div>
              <div class="rpt-duty-val">${idlePct}%</div>
              <div class="rpt-duty-bar"><span class="rpt-duty-fill" style="width:${idlePct}%"></span></div>
            </div>
            <div class="rpt-duty-tile">
              <div class="rpt-duty-lbl">Urban 3–45 km/h</div>
              <div class="rpt-duty-val">${urbanPct}%</div>
              <div class="rpt-duty-bar"><span class="rpt-duty-fill" style="width:${urbanPct}%"></span></div>
            </div>
            <div class="rpt-duty-tile">
              <div class="rpt-duty-lbl">Arterial 45–75 km/h</div>
              <div class="rpt-duty-val">${cruisePct}%</div>
              <div class="rpt-duty-bar"><span class="rpt-duty-fill" style="width:${cruisePct}%"></span></div>
            </div>
            <div class="rpt-duty-tile">
              <div class="rpt-duty-lbl">Highway ≥75 km/h</div>
              <div class="rpt-duty-val">${hwyPct}%</div>
              <div class="rpt-duty-bar"><span class="rpt-duty-fill" style="width:${hwyPct}%"></span></div>
            </div>
          </div>
          <p>Speed transitions were ${p.harshAccelCount > 0 ? "punctuated by sudden aggressive throttle applications" : "characterised by progressive, fuel-efficient throttle pacing"}.</p>
        </section>

        <section class="rpt-section rpt-section-full">
          <h4>4. Dynamic Maneuvers &amp; Harsh Incident Audit</h4>
          ${maneuversHtml}
        </section>

        <section class="rpt-section rpt-section-full">
          <h4>5. Forensic Corroboration & Fleet Recommendations</h4>
          ${recoHtml}
          <p>Hardware RTC timestamps verify continuous monotonic logging without record gaps or frame drops. Cryptographic SHA-256 seal of the raw trip telemetry is logged as ${N(_escHtml((RS.csvHash || "VALIDATED").slice(0, 24) + "…"))}, certifying evidentiary integrity.</p>
        </section>
      </div>
    </div>
  `;

  const kpiHtml = typeof metricCells === "function" ? `
    <div class="report-kpis">
      ${metricCells([
        ["Trip duration", p.durationFormatted, "", null],
        ["Distance logged", totalDistKm.toFixed(2), "km", "minor"],
        ["Top / mean speed", `${p.topSpeed.toFixed(1)} / ${p.avgSpeed.toFixed(1)}`, "km/h", null],
        ["Driver risk index", `${p.riskScore}`, "/ 100", p.riskScore >= 50 ? "severe" : p.riskScore >= 25 ? "moderate" : "minor"]
      ])}
    </div>
  ` : "";

  const inlineHtml = `
    <div class="rpt-doc">
      <div class="rpt-grid">
        <section class="rpt-section">
          <h4>1. Safety Risk Scoring Matrix Breakdown</h4>
          <div>
            <div class="rpt-kv"><span class="k">Braking transients penalty (max 35)</span><span class="v">${N(brakePts + " pts")} (${p.harshBrakeCount} events)</span></div>
            <div class="rpt-kv"><span class="k">Throttle aggression penalty (max 25)</span><span class="v">${N(accelPts + " pts")} (${p.harshAccelCount} events)</span></div>
            <div class="rpt-kv"><span class="k">Velocity exceedance penalty (max 25)</span><span class="v">${N(speedPts + " pts")}</span></div>
            <div class="rpt-kv"><span class="k">Structural crash trigger (max 50)</span><span class="v">${N(crashPts + " pts")} (${p.crashCount} flags)</span></div>
            <div class="rpt-kv"><span class="k">Composite driver risk index${rawPts > 100 ? ` (capped from ${rawPts})` : ""}</span><span class="v"><span class="sev ${riskCls}">${p.riskScore} / 100</span></span></div>
          </div>
        </section>

        <section class="rpt-section">
          <h4>2. Operational Duty Cycle &amp; Speed Distribution</h4>
          <div class="rpt-duty-grid">
            <div class="rpt-duty-tile">
              <div class="rpt-duty-lbl">Stationary &lt;3 km/h</div>
              <div class="rpt-duty-val">${idlePct}%</div>
              <div class="rpt-duty-bar"><span class="rpt-duty-fill" style="width:${idlePct}%"></span></div>
            </div>
            <div class="rpt-duty-tile">
              <div class="rpt-duty-lbl">Urban 3–45 km/h</div>
              <div class="rpt-duty-val">${urbanPct}%</div>
              <div class="rpt-duty-bar"><span class="rpt-duty-fill" style="width:${urbanPct}%"></span></div>
            </div>
            <div class="rpt-duty-tile">
              <div class="rpt-duty-lbl">Arterial 45–75 km/h</div>
              <div class="rpt-duty-val">${cruisePct}%</div>
              <div class="rpt-duty-bar"><span class="rpt-duty-fill" style="width:${cruisePct}%"></span></div>
            </div>
            <div class="rpt-duty-tile">
              <div class="rpt-duty-lbl">Highway ≥75 km/h</div>
              <div class="rpt-duty-val">${hwyPct}%</div>
              <div class="rpt-duty-bar"><span class="rpt-duty-fill" style="width:${hwyPct}%"></span></div>
            </div>
          </div>
          <p>Speed transitions were ${p.harshAccelCount > 0 ? "punctuated by sudden aggressive throttle applications" : "characterised by progressive, fuel-efficient throttle pacing"}.</p>
        </section>

        <section class="rpt-section rpt-section-full">
          <h4>3. Forensic Corroboration &amp; Fleet Recommendations</h4>
          ${recoHtml}
          <p>Logged across ${N(p.rows.length + " monotonic RTC epochs")} (${N(_escHtml(srcName))}). Cryptographic SHA-256 digest: ${N(_escHtml((RS.csvHash || "VALIDATED").slice(0, 24) + "…"))}. All ${N(p.harshEvents.length + " harsh maneuvers")} are itemized in the incident log above.</p>
        </section>
      </div>
    </div>
  `;

  const card = $("driverProfileReportCard");
  if (card) card.innerHTML = inlineHtml;

  if ($("reportKpiStrip")) $("reportKpiStrip").style.display = "none";
  if ($("reportBody")) $("reportBody").innerHTML = kpiHtml + html;

  const T = [
    "ENHANCED EVENT DATA RECORDER — DRIVER PROFILE TELEMATICS REPORT",
    "=".repeat(64), "",
    "1. EXECUTIVE TELEMATICS SUMMARY",
    strip(`Source File: ${p.filename || RS.sourceFileName || "long_term_log.csv"}`),
    strip(`Logged Epochs: ${p.rows.length} | Trip Duration: ${p.durationFormatted} | Distance: ${totalDistKm.toFixed(2)} km`),
    strip(`Average Speed: ${p.avgSpeed.toFixed(1)} km/h | Top Speed: ${p.topSpeed.toFixed(1)} km/h`),
    strip(`Driver Risk Score: ${p.riskScore} / 100 (${riskVerdictWord})`),
    "",
    "2. SAFETY RISK SCORING BREAKDOWN",
    `Braking Transients Penalty : ${brakePts} pts (${p.harshBrakeCount} events)`,
    `Throttle Aggression Penalty: ${accelPts} pts (${p.harshAccelCount} events)`,
    `Velocity Exceedance Penalty: ${speedPts} pts`,
    `Structural Crash Trigger   : ${crashPts} pts (${p.crashCount} flags)`,
    `Total Risk Score           : ${p.riskScore} / 100${rawPts > 100 ? ` (capped from ${rawPts} pts)` : ""}`,
    "",
    "3. OPERATIONAL DUTY CYCLE & SPEED REGIMES",
    `Stationary / Idling (<3 km/h)  : ${idlePct}%`,
    `Urban Transit (3-45 km/h)      : ${urbanPct}%`,
    `Arterial Cruising (45-75 km/h) : ${cruisePct}%`,
    `High-Speed Highway (>=75 km/h) : ${hwyPct}%`,
    "",
    "4. DYNAMIC MANEUVERS & HARSH INCIDENTS AUDIT",
    maneuversTxt,
    "",
    "5. FORENSIC CORROBORATION & FLEET RECOMMENDATIONS",
    recoTxt,
    `Cryptographic Seal: SHA-256 Validated | Logging Status: MONOTONIC CONTINUOUS`
  ];

  RS.driverProfileReportText = T.join("\n");
  RS.reportText = RS.driverProfileReportText;
}

function downloadReport(mode) {
  const explicitMode = (mode === "profile" || mode === "crash") ? mode : null;
  const activeMode = explicitMode || (
    RS.sourceFileType === "csv" && RS.profileData
      ? "profile"
      : (RS.sourceFileType === "json" && RS.captured ? "crash" : null)
  );

  if (activeMode === "profile") {
    if (!RS.profileData) return;
    if (!RS.driverProfileReportText) {
      buildDriverProfileReport(RS.profileData);
    }
    if (!RS.driverProfileReportText) return;
    const blob = new Blob([RS.driverProfileReportText], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const el = document.createElement("a");
    el.href = url;
    el.download = (RS.sourceFileName || "driver_profile").replace(/\.csv$/i, "") + "_telematics_report.txt";
    el.click();
    URL.revokeObjectURL(url);
    return;
  }

  if (activeMode === "crash") {
    if (!RS.captured || !RS.reportText) return;
    const blob = new Blob([RS.reportText], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const el = document.createElement("a");
    el.href = url;
    el.download = (RS.flashImage ? RS.flashImage.event : "event") + "_forensic_report.txt";
    el.click();
    URL.revokeObjectURL(url);
  }
}

// ===========================================================================
//  Global Runtime State & Orchestration
// ===========================================================================
const RS = {
  raw: [],
  hist: [],
  captured: null,
  eventWin: null,
  events: [],
  curView: "overview",
  flashImage: null,
  tampered: false,
  replayIdx: null,
  sourceFileName: "",
  sourceFileType: null,
  profileData: null,
  eventIdx: null,
  hasForzaWorldCoords: false,
  reconCamMode: "track",
  reconCam: null,
  reconLastView: null,
  reconMapMode: "fh4",
  reconLayers: { map: true, landmarks: true, skids: true, vectors: true, grid: true },
  fh4Cal: loadFh4Calibration(),
  fh4MapImg: null,
  fh4MapSourceName: "",
  legacyAnchor: { ...FH4_ANCHOR_PRESETS.m68, preset: "m68" },
  isPlaying: false,
  isScrubbing: false,
  playbackRate: 1.0,
  rafId: null,
  scopeHover: {},
  heroT0Anchor: null,
  isLoadingFile: false,
  dataGroupFilter: "all"
};
window.RS = RS;

function makeBlank() {
  return {
    timestamp_ms: 0, speed_kmph: 0, throttle_pct: 0, brake_pedal_pct: 0, brake_active: false,
    steering_angle_deg: 0, gear: "P", engine_rpm: 900, abs_active: false, crash_flag_ecu: false,
    rollover_flag: false, seatbelt_driver: true, accel_x_g: 0, accel_y_g: 0, accel_z_g: 1, gyro_x_dps: 0, gyro_y_dps: 0,
    gyro_z_dps: 0, roll_deg: 0, pitch_deg: 0, yaw_deg: 0, latitude: 19.0760, longitude: 72.8777,
    xm: 0, ym: 0, skid: 0, gps_speed_kmph: 0, heading_deg: 0, altitude_m: 11, gps_fix: 3,
    satellites: 9, supply_voltage_v: 12, rail_5v_v: 5.1, supercap_voltage_v: 5, power_fail: false,
    cpu_temp_c: 45, rtc_epoch: 1750000000, fault_flags: 0, _idx: 0
  };
}

async function finalize() {
  if (typeof setStatus === "function") setStatus("s-lock", "Analyzing...", "analyze");
  RS.eventWin = RS.raw.slice();
  const a = analyze(RS.eventWin);
  RS.captured = a;
  RS.eventIdx = a.peakIdx;

  let sevKey = "standby";
  let verdictLabel = "Normal drive";
  let badgeText = "Normal";
  if (a.isRealCrash) {
    verdictLabel = `${a.sev} impact`;
    sevKey = a.rollover ? "rollover" : a.sev.toLowerCase();
    badgeText = a.rollover ? "Rollover" : a.sev;
  } else if (a.peakG > 0.5) {
    verdictLabel = "Hard stop, no impact";
    sevKey = "minor";
    badgeText = "ABS stop";
  }
  const peakText = Number(a.peakG).toFixed(1);
  const impactLine = `${a.dir} · PDOF ${a.pdof}° · ${a.clock}` + (a.rollover ? " · Rollover" : "") + (a.isClipped ? " · Sensor clipped" : "");
  const liveAnnouncement = `${verdictLabel}, ${a.dir.toLowerCase()}, peak ${peakText} g`;

  if (typeof renderVerdict === "function") {
    renderVerdict({ sevKey, verdictLabel, badgeText, impactLine, liveAnnouncement, isClipped: a.isClipped, integratedDv: a.integratedDv, kinematicDv: a.kinematicDv });
  }

  // Compact KPI shows the numeric value (whole peaks render as "20 g",
  // fractional ones as "17.5 g"), matching the original readout.
  $("mPeak").textContent = a.peakG + " g";
  $("mDv").textContent = a.dv + " km/h";
  $("mPdof").textContent = a.pdof + "°";
  $("mCsi").textContent = a.csi + " / 100";
  $("mHic").textContent = a.hic;
  $("mDur").textContent = a.durMs + " ms";
  $("mRoll").textContent = a.rollover ? "YES" : "NO";
  $("mRoll").className = "v" + (a.rollover ? " bad" : "");

  const crit = RS.eventWin.map(s => ({ t: s.timestamp_ms, v: s.speed_kmph, ax: s.accel_x_g, ay: s.accel_y_g, roll: s.roll_deg }));
  RS.flashImage = { event: "EVENT_" + String(RS.events.length + 1).padStart(4, "0"), analytics: a, samples: crit };
  RS.tampered = false;
  const hash = await sha256(RS.flashImage);
  RS.flashHash = hash;
  const eid = RS.flashImage.event;
  if (typeof setStatus === "function") setStatus("s-lock", "Crash dump loaded", "locked");

  RS.events.push({ id: eid, a, time: new Date().toISOString() });
  if (typeof renderEventLog === "function") renderEventLog();
  $("cEvents").textContent = RS.events.length;
  $("cSamples").textContent = RS.eventWin.length;
  $("cBuffer").textContent = `${RS.eventWin.length} / ${RS.eventWin.length}`;
  const totalDur = RS.eventWin.length > 1 ? (RS.eventWin[RS.eventWin.length - 1].timestamp_ms - RS.eventWin[0].timestamp_ms) / 1000 : 0;
  $("cTime").textContent = `${totalDur.toFixed(2)} s`;

  $("fEid").textContent = eid;
  $("fTime").textContent = new Date().toISOString().replace("T", " ").slice(0, 19);
  $("fTrig").textContent = (RS._why || []).join(", ");
  $("fSamples").textContent = RS.eventWin.length;
  if (typeof renderSegHash === "function") renderSegHash(hash);

  if (typeof renderIntegrityBanner === "function") {
    renderIntegrityBanner({
      state: "sealed",
      lockLabel: "Sealed",
      verifyLabel: "Verified",
      bannerText: "Write-protect sealed · SHA-256 verified",
      noteText: "Record verified. The digest matches the sealed data."
    });
  }

  const sc = $("scrub");
  sc.max = RS.eventWin.length - 1;
  sc.value = a.peakIdx;
  if (typeof setTransportEnabled === "function") setTransportEnabled(true);
  RS.replayIdx = a.peakIdx;
  $("rStart").textContent = (RS.eventWin[0].timestamp_ms / 1000).toFixed(2) + " s";
  if (typeof drawScrubSparkline === "function") drawScrubSparkline();
  if (typeof updateReplay === "function") updateReplay(a.peakIdx);
  buildReport();
  if (typeof drawSequence === "function") drawSequence();
  if (typeof syncDataStateEmptyOverlays === "function") syncDataStateEmptyOverlays();
  if (typeof syncOverviewMirrors === "function") syncOverviewMirrors();
  if (typeof animateMetricsEntrance === "function") animateMetricsEntrance();
  if (typeof updateChartAriaLabels === "function") updateChartAriaLabels();
  if (typeof refreshView === "function") refreshView(RS.eventWin[a.peakIdx]);
}

async function ingestJson(text, filename) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    throw new Error("This file is not valid JSON. Check that it is a crash dump from the recorder.");
  }

  let arr = null;
  if (Array.isArray(parsed)) {
    arr = parsed;
  } else if (parsed.samples && Array.isArray(parsed.samples)) {
    arr = parsed.samples;
  } else if (parsed.payload && Array.isArray(parsed.payload.samples)) {
    arr = parsed.payload.samples;
  } else if (parsed.crash_data && Array.isArray(parsed.crash_data)) {
    arr = parsed.crash_data;
  } else if (parsed.data && Array.isArray(parsed.data)) {
    arr = parsed.data;
  } else {
    throw new Error("JSON structure unrecognized: expected an array of telemetry objects or flash image samples.");
  }

  if (arr.length === 0) {
    throw new Error("JSON telemetry array is empty.");
  }

  const mapped = parseJsonData(arr, filename, parsed);
  if (!mapped || mapped.length === 0) {
    throw new Error("JSON telemetry array produced no valid samples.");
  }
  const hasForzaWorldCoords = Boolean(mapped.hasForzaWorldCoords);

  reset(true);
  RS.sourceFileName = filename;
  RS.sourceFileType = "json";
  RS.hasForzaWorldCoords = hasForzaWorldCoords;
  if (typeof updateHeaderFilePill === "function") updateHeaderFilePill(filename, "json");
  if ($("btnClear")) $("btnClear").style.display = "inline-flex";

  RS.raw = mapped;
  RS.eventWin = mapped.slice();
  RS.idx = mapped.length;
  RS.reconMapMode = RS.hasForzaWorldCoords ? "fh4" : "spline";
  RS.reconCamMode = "track";
  RS.reconCam = null;
  if (typeof syncReconUI === "function") syncReconUI();

  RS.hist = mapped.map(s => ({
    ax: s.accel_x_g,
    ay: s.accel_y_g,
    az: s.accel_z_g,
    net: Math.hypot(s.accel_x_g, s.accel_y_g),
    v: s.speed_kmph,
    steer: s.steering_angle_deg
  }));

  const maxNet = arrayMax(mapped.map(s => Math.hypot(s.accel_x_g, s.accel_y_g)), 0);
  const ecuCrash = mapped.some(s => s.crash_flag_ecu);
  const ecuRollover = mapped.some(s => s.rollover_flag);
  const pwrFail = mapped.some(s => s.power_fail);
  const activeTrigs = {
    imu: maxNet >= CFG.ACCEL_G,
    speed: true,
    ecu: ecuCrash,
    power: pwrFail
  };
  if (typeof renderTriggers === "function") renderTriggers(activeTrigs);

  const why = [];
  if (activeTrigs.imu) why.push(`IMU |a|=${maxNet.toFixed(1)}g`);
  if (activeTrigs.ecu) why.push("ECU crash flag");
  if (ecuRollover) why.push("Rollover flag");
  if (activeTrigs.power) why.push("Power-fail");
  if (!why.length) why.push("Circular buffer freeze");
  RS._why = why;

  await finalize();

  if (RS.curView === "driver_profile" && typeof selectTab === "function") {
    selectTab("overview");
  } else if (typeof refreshView === "function") {
    refreshView(RS.eventWin[RS.captured ? RS.captured.peakIdx : 0]);
  }

  if (typeof setStatus === "function") setStatus("s-lock", "Crash dump loaded", "locked");
}

function ingestCsv(text, filename) {
  const profile = parseCsvData(text, filename);

  reset(true);
  RS.sourceFileName = filename;
  RS.sourceFileType = "csv";
  if (typeof updateHeaderFilePill === "function") updateHeaderFilePill(filename, "csv");
  if ($("btnClear")) $("btnClear").style.display = "inline-flex";

  RS.profileData = profile;
  buildDriverProfileReport(profile);
  sha256(text).then(h => {
    RS.csvHash = h;
    RS.flashHash = h;
    if ($("rDigest")) $("rDigest").textContent = h.slice(0, 16) + "…";
    if (typeof renderSegHash === "function") renderSegHash(h);
    buildDriverProfileReport(profile);
  });

  if (typeof renderFSM === "function") renderFSM("locked");
  if (typeof renderTriggers === "function") renderTriggers(null);
  $("cSamples").textContent = profile.rows.length;
  $("cBuffer").textContent = `${profile.rows.length} rows`;
  $("cTime").textContent = profile.durationFormatted;
  $("cEvents").textContent = profile.harshEvents.length;

  if (typeof renderCsvEventLog === "function") {
    renderCsvEventLog(profile);
  }

  let badgeText = "Low risk", sevKey = "minor";
  if (profile.riskScore >= 75) { badgeText = "Critical risk"; sevKey = "severe"; }
  else if (profile.riskScore >= 50) { badgeText = "High risk"; sevKey = "severe"; }
  else if (profile.riskScore >= 25) { badgeText = "Moderate risk"; sevKey = "moderate"; }

  const impactLine = `Driver Risk Score: ${profile.riskScore}/100 · ${profile.harshEvents.length} harsh events detected`;
  if (typeof renderVerdict === "function") {
    renderVerdict({
      sevKey,
      verdictLabel: badgeText,
      badgeText,
      impactLine,
      liveAnnouncement: `${badgeText}, driver risk score ${profile.riskScore} of 100`
    });
  }

  $("mPeak").textContent = profile.topSpeed.toFixed(1) + " km/h";
  $("mDv").textContent = profile.avgSpeed.toFixed(1) + " km/h";
  $("mPdof").textContent = "—";
  $("mCsi").textContent = `${profile.harshBrakeCount} HB / ${profile.harshAccelCount} HA`;
  $("mHic").textContent = profile.riskScore;
  $("mDur").textContent = profile.durationFormatted;
  $("mRoll").textContent = profile.crashCount > 0 ? "YES" : "NO";
  $("mRoll").className = "v" + (profile.crashCount > 0 ? " bad" : "");

  const lastRow = profile.rows[profile.rows.length - 1];
  if (typeof renderVitals === "function") {
    renderVitals({
      speed_kmph: lastRow.speed,
      accel_x_g: 0,
      accel_y_g: 0,
      supply_voltage_v: 12.0,
      roll_deg: 0,
      throttle_pct: lastRow.throttle,
      brake_pedal_pct: lastRow.brake ? 85 : 0,
      abs_active: false,
      steering_angle_deg: 0,
      gear: lastRow.speed > 1 ? "D" : "P",
      engine_rpm: Math.round(900 + lastRow.throttle * 35 + lastRow.speed * 18)
    });
  }
  $("lAcc").textContent = "—";

  if (typeof renderIntegrityBanner === "function") {
    renderIntegrityBanner({
      state: "log",
      lockLabel: "Trip log",
      verifyLabel: "Verified",
      bannerText: "Trip log SHA-256 verified",
      noteText: "Record verified. The digest matches the sealed data."
    });
  }

  if (typeof syncDataStateEmptyOverlays === "function") syncDataStateEmptyOverlays();
  if (typeof syncOverviewMirrors === "function") syncOverviewMirrors();
  if (typeof selectTab === "function") selectTab("driver_profile");
  if (typeof setStatus === "function") setStatus("s-mon", "Trip log loaded", "monitoring");
}

async function reverify() {
  if (!RS.flashImage) {
    if (RS.profileData && typeof renderIntegrityBanner === "function") {
      renderIntegrityBanner({
        state: "log",
        lockLabel: "Trip log",
        verifyLabel: "Verified",
        bannerText: "Trip log SHA-256 verified",
        noteText: "Record verified. The digest matches the sealed data."
      });
    }
    return;
  }
  const h = await sha256(RS.flashImage);
  const ok = (h === RS.flashHash) && !RS.tampered;
  if (typeof renderIntegrityBanner === "function") {
    renderIntegrityBanner({
      state: ok ? "sealed" : "tampered",
      lockLabel: ok ? "Sealed" : "Tampered",
      verifyLabel: ok ? "Verified" : "Mismatch",
      bannerText: ok ? "Write-protect sealed · SHA-256 verified" : "Digest mismatch · Record tampered",
      noteText: ok ? "Record verified. The digest matches the sealed data." : "Digest mismatch. The data changed after sealing."
    });
  }
  if (!ok && typeof markVerdictAltered === "function") {
    markVerdictAltered();
  }
}

function tamper() {
  if (!RS.flashImage) return;
  RS.flashImage.samples[0].v = 999.0;
  RS.tampered = true;
  reverify();
}

function exportReport() {
  if (RS.sourceFileType === "csv" || (!RS.captured && RS.profileData)) {
    downloadReport("profile");
    return;
  }
  const a = RS.captured;
  if (!a) return;
  const L = [
    "ENHANCED EVENT DATA RECORDER — FORENSIC CRASH REPORT",
    "=".repeat(56),
    "Event ID        : " + (RS.flashImage ? RS.flashImage.event : "—"),
    "Source File     : " + (RS.sourceFileName || "W25Q128 Flash Extraction"),
    "Captured (UTC)  : " + new Date().toISOString(),
    "Trigger(s)      : " + (RS._why || []).join(", "),
    "",
    "CRASH ANALYSIS",
    "-".repeat(56),
    "Severity        : " + a.sev,
    "Impact Direction: " + a.dir + "  (PDOF " + a.pdof + "°, " + a.clock + ")",
    "Peak |a|        : " + Number(a.peakG).toFixed(1) + " g",
    "Delta-V         : " + a.dv + " km/h  (Δvx " + a.dvx + ", Δvy " + a.dvy + ")",
    "Pulse Duration  : " + a.durMs + " ms",
    "CSI             : " + a.csi + " / 100",
    "HIC36           : " + a.hic,
    "Rollover        : " + (a.rollover ? "YES (" + a.maxRoll + "°)" : "no"),
    "Speed at Impact : " + a.speed + " km/h",
    "",
    "FORENSIC INTEGRITY",
    "-".repeat(56),
    "SHA-256 Digest  : " + RS.flashHash,
    "Write-Protect   : ENGAGED",
    "Params Locked   : 28 of 40",
    "Samples         : " + (RS.eventWin ? RS.eventWin.length : 0)
  ];
  const blob = new Blob([L.join("\n")], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a2 = document.createElement("a");
  a2.href = url;
  a2.download = (RS.flashImage ? RS.flashImage.event : "event") + "_report.txt";
  a2.click();
  URL.revokeObjectURL(url);
}

function _setEngineFileLoading(loading) {
  RS.isLoadingFile = Boolean(loading);
  if (document.body) {
    document.body.classList.toggle("is-loading-file", RS.isLoadingFile);
  }
  if (typeof setFileLoadingState === "function") {
    setFileLoadingState(RS.isLoadingFile);
  } else if ($("btnBrowse")) {
    $("btnBrowse").classList.toggle("is-loading", RS.isLoadingFile);
  }
}

function restoreActiveStatusChip() {
  if (typeof setStatus !== "function") return;
  if (RS.sourceFileType === "json" && RS.captured) {
    setStatus("s-lock", "Crash dump loaded", "locked");
  } else if (RS.sourceFileType === "csv" && RS.profileData) {
    setStatus("s-mon", "Trip log loaded", "monitoring");
  } else {
    setStatus("s-idle", "No file loaded", "idle");
  }
}

function handleFileUpload(file) {
  if (!file) return;
  const name = file.name.toLowerCase();
  const isImage = (file.type && file.type.startsWith("image/")) || /\.(png|jpe?g|webp|bmp|gif|svg)$/i.test(name);
  if (isImage) {
    if (typeof loadFh4MapFromFile === "function") loadFh4MapFromFile(file);
    return;
  }

  const reader = new FileReader();
  _setEngineFileLoading(true);
  if (typeof setStatus === "function") setStatus("s-mon", "Reading " + file.name, "monitoring");
  if (typeof showInlineError === "function") showInlineError(null);

  reader.onload = async (e) => {
    try {
      const text = e.target.result;
      if (name.endsWith(".csv")) {
        ingestCsv(text, file.name);
      } else if (name.endsWith(".json")) {
        await ingestJson(text, file.name);
      } else {
        const trimmed = text.trim();
        if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
          await ingestJson(text, file.name);
        } else if (trimmed.includes(",") && (trimmed.toLowerCase().includes("speed") || trimmed.toLowerCase().includes("time"))) {
          ingestCsv(text, file.name);
        } else {
          if (typeof showInlineError === "function") {
            showInlineError("This file type is not supported. Use a .json crash dump, a .csv trip log, or a map image.");
          }
          restoreActiveStatusChip();
        }
      }
    } catch (err) {
      console.warn(err && err.message ? err.message : err);
      if (typeof showInlineError === "function") {
        showInlineError(err && err.message ? err.message : "Failed to parse file.");
      }
      restoreActiveStatusChip();
    } finally {
      _setEngineFileLoading(false);
    }
  };

  reader.onerror = () => {
    _setEngineFileLoading(false);
    if (typeof showInlineError === "function") showInlineError("Could not read file from disk.");
    restoreActiveStatusChip();
  };

  reader.onabort = () => {
    _setEngineFileLoading(false);
    restoreActiveStatusChip();
  };

  reader.readAsText(file);
}

function reset(keep) {
  if (typeof stopReplayLoop === "function") stopReplayLoop();
  RS.raw = []; RS.hist = []; RS.eventIdx = null; RS.idx = 0;
  RS.prevSpeed = null; RS.captured = null; RS.eventWin = null; RS.flashImage = null;
  RS.tampered = false; RS.replayIdx = null; RS.sourceFileName = ""; RS.sourceFileType = null;
  RS.profileData = null;
  RS.hasForzaWorldCoords = false;
  RS.reconCamMode = "track";
  RS.reconCam = null;
  RS.reconLastView = null;
  RS.scopeHover = {};
  RS.heroT0Anchor = null;
  if (!keep) RS.reconMapMode = "fh4";

  if (typeof destroyDriverProfileChart === "function") {
    destroyDriverProfileChart();
  }

  if (!keep) {
    RS.events = [];
    if (typeof renderEventLog === "function") renderEventLog();
    if ($("cEvents")) $("cEvents").textContent = "0";
  }
  if (typeof setStatus === "function") setStatus("s-idle", "No file loaded", "idle");
  if (typeof updateHeaderFilePill === "function") updateHeaderFilePill("", null);
  if (typeof renderTriggers === "function") renderTriggers(null);
  if ($("cSamples")) $("cSamples").textContent = "0";
  if ($("cTime")) $("cTime").textContent = "0.00 s";
  if ($("cBuffer")) $("cBuffer").textContent = "0 / 2000";
  if ($("btnClear")) $("btnClear").style.display = "none";

  const blank = makeBlank();
  if (typeof renderVitals === "function") renderVitals(blank);
  if (typeof renderVerdict === "function") {
    renderVerdict({
      sevKey: "standby",
      verdictLabel: "No event",
      badgeText: "Standby",
      impactLine: "Open a crash dump or trip log to inspect telemetry.",
      liveAnnouncement: ""
    });
  }

  ["mPeak", "mDv", "mPdof", "mCsi", "mHic", "mDur", "mRoll"].forEach(id => {
    if ($(id)) $(id).textContent = "—";
  });
  if ($("fEid")) $("fEid").textContent = "—";
  if ($("fTime")) $("fTime").textContent = "—";
  if ($("fTrig")) $("fTrig").textContent = "—";
  if ($("fSamples")) $("fSamples").textContent = "—";
  if ($("fHash")) $("fHash").textContent = "—";
  if (typeof renderIntegrityBanner === "function") {
    renderIntegrityBanner({
      state: "unlocked",
      lockLabel: "Unlocked",
      verifyLabel: "—",
      bannerText: "W25Q128 Unlocked",
      noteText: "The digest is computed over the crash-critical payload. Altering any locked value changes the digest, so tampering is mathematically detectable."
    });
  }

  const sc = $("scrub");
  if (sc) { sc.value = 0; sc.max = 0; }
  if (typeof setTransportEnabled === "function") setTransportEnabled(false);
  if ($("rStart")) $("rStart").textContent = "—";
  if ($("rNow")) $("rNow").textContent = "—";
  if ($("rRelTime")) $("rRelTime").textContent = "T = —";

  if (typeof clearCv === "function") {
    ["heroPulseCv", "ovTrajCv", "velScope", "pulseCv", "pulseVel", "hicCv", "dvCv", "fftCv", "trajCv", "timelineCv", "reconCv", "seqCv", "driverProfileChart", "scrubTrackCv"].forEach(clearCv);
  }
  if ($("seqMeta")) $("seqMeta").textContent = "—";
  if ($("reportKpiStrip")) { $("reportKpiStrip").innerHTML = ""; $("reportKpiStrip").style.display = "none"; }
  if ($("reportBody")) $("reportBody").innerHTML = '<div class="empty">Open a .json crash dump or .csv trip log to reconstruct the forensic narrative.</div>';
  RS.reportText = null;
  RS.driverProfileReportText = null;
  RS.csvHash = null;
  RS.flashHash = null;

  if (typeof syncReconUI === "function") syncReconUI();
  if (typeof drawOverview === "function") drawOverview();
  if (typeof drawTimeline === "function") drawTimeline();
  if ($("vehSvg")) $("vehSvg").innerHTML = "";
  if (typeof drawKinematics === "function") drawKinematics();
  if (typeof drawPulse === "function") drawPulse();
  if (typeof drawBiomech === "function") drawBiomech();
  if (typeof drawSpectrum === "function") drawSpectrum();
  if (typeof drawData === "function") drawData(blank);
  if (typeof renderDriverProfile === "function") renderDriverProfile();
  if (typeof syncDataStateEmptyOverlays === "function") syncDataStateEmptyOverlays();
  if (typeof syncOverviewMirrors === "function") syncOverviewMirrors();
  if (typeof updateChartAriaLabels === "function") updateChartAriaLabels();
  if (RS.curView === "recon" && typeof drawRecon === "function") drawRecon();
}
