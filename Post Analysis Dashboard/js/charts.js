"use strict";
// ===========================================================================
//  eEDR Charts, Canvas Renderers & Token Theme Bridge
// ===========================================================================

// @theme-bridge-start
const _THEME_FALLBACK_DARK = {
  bg: "#06080b",
  surface: "#0e1318",
  surfaceRaised: "#151c23",
  surfaceContrast: "#000000",
  border: "rgba(255,255,255,0.08)",
  borderStrong: "rgba(255,255,255,0.40)",
  grid: "#26303a",
  text1: "#eef2f5",
  text2: "#b0bac3",
  text3: "#8795a2",
  accent: "#d6ff3d",
  onAccent: "#0a0d05",
  focus: "#d6ff3d",
  playhead: "#d6ff3d",
  severityMinor: "#4cc9f0",
  severityModerate: "#f5a524",
  severitySevere: "#ff5470",
  seriesA: "#8ea2ff",
  seriesB: "#c792ff",
  seriesC: "#8fb8a8",
  glassSurface: "rgba(14,19,24,0.78)",
  glassBorder: "rgba(255,255,255,0.12)",
  blackShadow: "rgba(0,0,0,0.55)",
  tintOverlay: "rgba(6,8,11,0.42)",
  headlightTint: "rgba(255,255,220,0.12)",
  skidTint: "rgba(10,10,14,0.85)",
  motorwayCasing: "rgba(30,41,59,0.95)",
  motorwayCenter: "#0f172a",
  airstrip: "rgba(148,163,184,0.35)",
  mapEmptyBg: "#0b1622",
  splineEmptyBg: "#0c0d10",
  asphaltShoulder: "#15161c",
  asphaltLane: "#1b1c23",
  roadEdge: "rgba(255,255,255,0.65)"
};

const _THEME_FALLBACK_LIGHT = {
  bg: "#e9eaec",
  surface: "#f7f7f8",
  surfaceRaised: "#ffffff",
  surfaceContrast: "#0b0c0e",
  border: "rgba(0,0,0,0.08)",
  borderStrong: "rgba(0,0,0,0.45)",
  grid: "#d3d6da",
  text1: "#0b0c0e",
  text2: "#444b53",
  text3: "#5d656e",
  accent: "#d6ff3d",
  onAccent: "#0a0d05",
  focus: "#0b0c0e",
  playhead: "#0b0c0e",
  severityMinor: "#06708f",
  severityModerate: "#8f5400",
  severitySevere: "#a30b2c",
  seriesA: "#3d56d6",
  seriesB: "#8a3fe0",
  seriesC: "#3f7a68",
  glassSurface: "rgba(247,247,248,0.88)",
  glassBorder: "rgba(0,0,0,0.10)",
  blackShadow: "rgba(11,12,14,0.28)",
  tintOverlay: "rgba(233,234,236,0.22)",
  headlightTint: "rgba(245,165,36,0.18)",
  skidTint: "rgba(15,23,42,0.72)",
  motorwayCasing: "rgba(71,85,105,0.80)",
  motorwayCenter: "#e9eaec",
  airstrip: "rgba(71,85,105,0.45)",
  mapEmptyBg: "#dbe6f0",
  splineEmptyBg: "#eef1f4",
  asphaltShoulder: "#cbd5e1",
  asphaltLane: "#94a3b8",
  roadEdge: "rgba(255,255,255,0.85)"
};

function colorWithAlpha(cssColor, alpha) {
  const a = Math.max(0, Math.min(1, Number(alpha) || 0));
  if (!cssColor || typeof cssColor !== "string") return `rgba(128,128,128,${a})`;
  const s = cssColor.trim();
  if (s.startsWith("#")) {
    let hex = s.slice(1);
    if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    const r = parseInt(hex.slice(0, 2), 16) || 0;
    const g = parseInt(hex.slice(2, 4), 16) || 0;
    const b = parseInt(hex.slice(4, 6), 16) || 0;
    return `rgba(${r},${g},${b},${a})`;
  }
  const m = s.match(/rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (m) return `rgba(${m[1]},${m[2]},${m[3]},${a})`;
  return s;
}

const THEME = {
  isLight: false,
  fontUi: "'Inter', 'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
  fontMono: "'Geist Mono', 'SFMono-Regular', Consolas, monospace",
  alpha: colorWithAlpha,
  landmarks: {},
  map: {},
  terrain: {}
};

function readTheme() {
  const root = document.documentElement;
  const themeName = root.getAttribute("data-theme") || "dark";
  const isLight = themeName === "light";
  const fb = isLight ? _THEME_FALLBACK_LIGHT : _THEME_FALLBACK_DARK;
  const cs = getComputedStyle(root);
  const v = (prop, fallback) => {
    const val = cs.getPropertyValue(prop).trim();
    return val || fallback;
  };

  THEME.isLight = isLight;
  THEME.fontUi = v("--font-ui", "'Inter', 'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif");
  THEME.fontMono = v("--font-mono", "'Geist Mono', 'SFMono-Regular', Consolas, monospace");

  Object.assign(THEME, {
    bg: v("--color-bg", fb.bg),
    surface: v("--color-surface", fb.surface),
    surfaceRaised: v("--color-surface-raised", fb.surfaceRaised),
    surfaceContrast: v("--color-surface-contrast", fb.surfaceContrast),
    border: v("--color-border", fb.border),
    borderStrong: v("--color-border-strong", fb.borderStrong),
    grid: v("--color-grid", fb.grid),
    text1: v("--color-text-1", fb.text1),
    text2: v("--color-text-2", fb.text2),
    text3: v("--color-text-3", fb.text3),
    accent: v("--color-accent", fb.accent),
    onAccent: v("--color-on-accent", fb.onAccent),
    focus: v("--color-focus", fb.focus),
    playhead: v("--color-playhead", fb.playhead),
    severityMinor: v("--color-severity-minor", fb.severityMinor),
    severityModerate: v("--color-severity-moderate", fb.severityModerate),
    severitySevere: v("--color-severity-severe", fb.severitySevere),
    seriesA: v("--color-series-a", fb.seriesA),
    seriesB: v("--color-series-b", fb.seriesB),
    seriesC: v("--color-series-c", fb.seriesC),
    glassSurface: v("--color-glass-surface", fb.glassSurface),
    glassBorder: v("--color-glass-border", fb.glassBorder),
    blackShadow: fb.blackShadow,
    tintOverlay: fb.tintOverlay,
    headlightTint: fb.headlightTint,
    skidTint: fb.skidTint,
    motorwayCasing: fb.motorwayCasing,
    motorwayCenter: fb.motorwayCenter,
    airstrip: fb.airstrip,
    mapEmptyBg: fb.mapEmptyBg,
    splineEmptyBg: fb.splineEmptyBg,
    asphaltShoulder: fb.asphaltShoulder,
    asphaltLane: fb.asphaltLane,
    roadEdge: fb.roadEdge
  });

  THEME.landmarks = {
    cyan: v("--color-landmark-cyan", isLight ? "#0284c7" : "#38bdf8"),
    amber: v("--color-landmark-amber", isLight ? "#b45309" : "#f59e0b"),
    blue: v("--color-landmark-blue", isLight ? "#2563eb" : "#60a5fa"),
    emerald: v("--color-landmark-emerald", isLight ? "#047857" : "#10b981"),
    violet: v("--color-landmark-violet", isLight ? "#7c3aed" : "#a78bfa"),
    rose: v("--color-landmark-rose", isLight ? "#be123c" : "#fb7185"),
    slate: v("--color-landmark-slate", isLight ? "#475569" : "#94a3b8")
  };

  THEME.map = {
    sea: v("--color-map-sea", fb.mapEmptyBg),
    land: v("--color-map-land", isLight ? "#eef1f4" : "#10141b"),
    landStroke: v("--color-map-land-stroke", isLight ? "#8ca4ba" : "#1d354d"),
    waterStroke: v("--color-map-water-stroke", isLight ? "#7da1c4" : "#1c3852"),
    river: v("--color-map-river", isLight ? "#7ca3c7" : "#162d44"),
    road: v("--color-map-road", isLight ? "rgba(71,85,105,0.34)" : "rgba(148,163,184,0.28)"),
    roadCore: v("--color-map-road-core", isLight ? "rgba(255,255,255,0.85)" : "rgba(226,232,240,0.36)"),
    motorway: v("--color-map-motorway", isLight ? "rgba(180,83,9,0.78)" : "rgba(245,158,11,0.72)"),
    dirt: v("--color-map-dirt", isLight ? "rgba(146,94,46,0.42)" : "rgba(180,120,60,0.32)")
  };

  THEME.terrain = {
    forest: v("--color-terrain-forest", isLight ? "rgba(187,214,198,0.45)" : "rgba(18,28,24,0.55)"),
    moor: v("--color-terrain-moor", isLight ? "rgba(218,205,188,0.45)" : "rgba(26,22,18,0.45)"),
    highlands: v("--color-terrain-highlands", isLight ? "rgba(198,206,220,0.45)" : "rgba(22,26,36,0.55)"),
    seat: v("--color-terrain-seat", isLight ? "rgba(202,210,224,0.42)" : "rgba(22,26,36,0.50)")
  };

  return THEME;
}
// @theme-bridge-end

readTheme();

let _driverProfileChartInstance = null;
const _canvasRectCache = new WeakMap();
const _staticLayerCache = new Map();
let _memoDataWin = null;
let _memoDataCap = null;
let _memoFftRes = null;
let _memoHicRes = null;

function _arrMin(arr, fallback) {
  if (!arr || !arr.length) return fallback;
  let m = arr[0];
  for (let i = 1; i < arr.length; i++) if (arr[i] < m) m = arr[i];
  return m;
}

function _arrMax(arr, fallback) {
  if (!arr || !arr.length) return fallback;
  let m = arr[0];
  for (let i = 1; i < arr.length; i++) if (arr[i] > m) m = arr[i];
  return m;
}

function _themeCacheKey() {
  return `${THEME.isLight ? "L" : "D"}|${THEME.grid}|${THEME.text1}|${THEME.seriesA}`;
}

function getStaticLayer(id, key, w, h, drawFn) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pw = Math.max(2, Math.round(w * dpr));
  const ph = Math.max(2, Math.round(h * dpr));
  let entry = _staticLayerCache.get(id);
  if (entry && entry.key === key && entry.pw === pw && entry.ph === ph) {
    return entry.cv;
  }
  const off = (entry && entry.cv) ? entry.cv : document.createElement("canvas");
  if (off.width !== pw || off.height !== ph) {
    off.width = pw;
    off.height = ph;
  }
  const oc = off.getContext("2d");
  oc.setTransform(dpr, 0, 0, dpr, 0, 0);
  oc.clearRect(0, 0, w, h);
  drawFn(oc, w, h);
  _staticLayerCache.set(id, { key, pw, ph, cv: off });
  return off;
}

function destroyDriverProfileChart() {
  if (_driverProfileChartInstance) {
    _driverProfileChartInstance.destroy();
    _driverProfileChartInstance = null;
  }
}

function fit(cv) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cached = _canvasRectCache.get(cv);
  let w, h;
  if (cached && !cached.dirty && RS.isPlaying && cached.w > 2 && cached.h > 2 && cached.dpr === dpr) {
    w = cached.w;
    h = cached.h;
  } else {
    const r = cv.getBoundingClientRect();
    w = Math.max(2, r.width);
    h = Math.max(2, r.height);
    _canvasRectCache.set(cv, { w, h, dpr, dirty: false });
  }
  const targetW = Math.round(w * dpr);
  const targetH = Math.round(h * dpr);
  if (cv.width !== targetW || cv.height !== targetH) {
    cv.width = targetW;
    cv.height = targetH;
  }
  const c = cv.getContext("2d");
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { c, w, h };
}

function clearCv(id) {
  _staticLayerCache.delete(id);
  const cv = $(id);
  if (!cv) return;
  const c = cv.getContext("2d");
  c.clearRect(0, 0, cv.width, cv.height);
}

function niceStep(t) {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(1e-6, t))));
  const f = t / p;
  let n;
  if (f < 1.5) n = 1;
  else if (f < 3) n = 2;
  else if (f < 7) n = 5;
  else n = 10;
  return n * p;
}

function grid(c, w, h, pad, ymin, ymax, yt, xlabel) {
  c.clearRect(0, 0, w, h);
  c.strokeStyle = THEME.grid;
  c.fillStyle = THEME.text3;
  c.font = `11px ${THEME.fontMono}`;
  c.lineWidth = 1;
  for (const v of yt) {
    const y = pad.t + (1 - (v - ymin) / (ymax - ymin)) * (h - pad.t - pad.b);
    c.beginPath();
    c.moveTo(pad.l, y);
    c.lineTo(w - pad.r, y);
    c.stroke();
    c.textAlign = "right";
    c.fillText(String(v), pad.l - 6, y + 4);
  }
  if (xlabel) {
    c.textAlign = "right";
    c.fillText(xlabel, w - pad.r, h - 4);
  }
}

function drawTZeroMarker(c, x, pad, w, h) {
  c.save();
  c.strokeStyle = THEME.severitySevere;
  c.setLineDash([4, 4]);
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(x, pad.t);
  c.lineTo(x, h - pad.b);
  c.stroke();
  c.setLineDash([]);

  c.font = `600 11px ${THEME.fontMono}`;
  const lbl = "T=0";
  const lw = c.measureText(lbl).width + 10;
  const bx = Math.max(pad.l + 2, Math.min(w - pad.r - lw - 2, x + 4));
  const by = pad.t + 6;
  c.fillStyle = THEME.surfaceRaised;
  c.strokeStyle = THEME.alpha(THEME.severitySevere, 0.6);
  c.lineWidth = 1;
  c.beginPath();
  c.roundRect(bx, by, lw, 16, 4);
  c.fill();
  c.stroke();

  c.fillStyle = THEME.severitySevere;
  c.textAlign = "left";
  c.fillText(lbl, bx + 5, by + 12);
  c.restore();
}

function series(c, data, key, ymin, ymax, w, h, pad, color, n, evIdx, lw, xTimeMeta) {
  if (!data || !data.length) return;
  const start = Math.max(0, data.length - n), sl = data.slice(start), span = Math.max(1, n - 1);
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;
  const useTime = !!(xTimeMeta && xTimeMeta.win && xTimeMeta.win.length === data.length && xTimeMeta.tMax > xTimeMeta.tMin);
  const tSpan = useTime ? (xTimeMeta.tMax - xTimeMeta.tMin) : 1;

  c.strokeStyle = color;
  c.lineWidth = lw || 1.6;
  c.lineJoin = "round";
  c.beginPath();
  sl.forEach((d, i) => {
    const x = useTime
      ? pad.l + (((xTimeMeta.win[start + i].timestamp_ms - xTimeMeta.tZeroMs) / 1000 - xTimeMeta.tMin) / tSpan) * plotW
      : pad.l + i / span * plotW;
    const y = pad.t + (1 - (d[key] - ymin) / (ymax - ymin)) * plotH;
    i ? c.lineTo(x, y) : c.moveTo(x, y);
  });
  c.stroke();
  if (evIdx != null) {
    const ei = evIdx - start;
    if (ei >= 0 && ei < n) {
      const x = useTime
        ? pad.l + (((xTimeMeta.win[evIdx].timestamp_ms - xTimeMeta.tZeroMs) / 1000 - xTimeMeta.tMin) / tSpan) * plotW
        : pad.l + ei / span * plotW;
      drawTZeroMarker(c, Math.min(w - pad.r - 4, Math.max(pad.l, x)), pad, w, h);
    }
  }
}

function drawArrow(c, x0, y0, x1, y1, col) {
  c.strokeStyle = col;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
  const a = Math.atan2(y1 - y0, x1 - x0);
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x1 - 8 * Math.cos(a - 0.4), y1 - 8 * Math.sin(a - 0.4));
  c.lineTo(x1 - 8 * Math.cos(a + 0.4), y1 - 8 * Math.sin(a + 0.4));
  c.closePath();
  c.fill();
}

function drawCarTopdown(c, cx, cy, Lp, ang, crashed, dmg, rollflag, crush, rollDeg) {
  crush = (crush == null) ? (crashed ? 1 : 0) : crush;
  rollDeg = rollDeg || 0;
  const isRolled = rollflag || Math.abs(rollDeg) >= 50;

  const Wp = Lp * 0.42;
  const L = Lp, W = Wp, hl = L / 2, hw = W / 2;

  c.save();
  c.translate(cx, cy);

  if (isRolled) {
    c.rotate(ang);
    c.fillStyle = THEME.blackShadow;
    c.fillRect(-hl * 0.9, -hw * 0.8, hl * 1.8, hw * 1.6);

    c.save();
    c.scale(1.0, 0.62);
    c.beginPath();
    c.roundRect(-hl * 0.95, -hw, hl * 1.9, hw * 2, 6);
    c.fillStyle = THEME.alpha(THEME.severitySevere, 0.16);
    c.fill();
    c.strokeStyle = THEME.severitySevere;
    c.lineWidth = 1.8;
    c.stroke();

    c.strokeStyle = THEME.severityModerate;
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(-hl * 0.6, -hw * 0.5); c.lineTo(hl * 0.5, -hw * 0.4);
    c.moveTo(-hl * 0.5, 0);          c.lineTo(hl * 0.6, 0.1);
    c.moveTo(-hl * 0.7, hw * 0.4);  c.lineTo(hl * 0.4, hw * 0.5);
    c.stroke();

    c.fillStyle = THEME.borderStrong;
    c.fillRect(-hl * 0.8, -hw * 0.9, hl * 0.35, hw * 0.4);
    c.fillRect(hl * 0.45, -hw * 0.9, hl * 0.35, hw * 0.4);
    c.restore();

    c.fillStyle = THEME.severitySevere;
    c.font = `600 11px ${THEME.fontUi}`;
    c.textAlign = "center";
    c.fillText("Overturned", 0, 4);

    c.restore();
    return;
  }

  c.rotate(ang);

  c.fillStyle = THEME.blackShadow;
  c.beginPath();
  c.ellipse(0, 2, hl * 1.05, hw * 1.1, 0, 0, 2 * Math.PI);
  c.fill();

  const stroke = crashed ? THEME.severitySevere : THEME.seriesA;

  const drawWheel = (wx, wy) => {
    c.fillStyle = THEME.surfaceContrast;
    c.strokeStyle = THEME.borderStrong;
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(wx - 5, wy - 3, 10, 6, 2);
    c.fill();
    c.stroke();
  };
  drawWheel(hl * 0.62, -hw * 0.96);
  drawWheel(hl * 0.62, hw * 0.96);
  drawWheel(-hl * 0.62, -hw * 0.96);
  drawWheel(-hl * 0.62, hw * 0.96);

  c.beginPath();
  c.moveTo(hl, 0);
  c.bezierCurveTo(hl, -hw * 0.55, hl * 0.82, -hw, hl * 0.5, -hw);
  c.lineTo(-hl * 0.5, -hw);
  c.bezierCurveTo(-hl * 0.82, -hw, -hl, -hw * 0.55, -hl, 0);
  c.bezierCurveTo(-hl, hw * 0.55, -hl * 0.82, hw, -hl * 0.5, hw);
  c.lineTo(hl * 0.5, hw);
  c.bezierCurveTo(hl * 0.82, hw, hl, hw * 0.55, hl, 0);
  c.closePath();

  c.fillStyle = crashed ? THEME.alpha(THEME.severitySevere, 0.14) : THEME.alpha(THEME.seriesA, 0.10);
  c.fill();
  c.lineWidth = Math.max(1.5, Lp * 0.03);
  c.strokeStyle = stroke;
  c.stroke();

  if (Lp > 26) {
    c.lineWidth = Math.max(0.8, Lp * 0.012);
    c.strokeStyle = THEME.borderStrong;
    c.fillStyle = THEME.surfaceRaised;

    c.beginPath();
    c.moveTo(hl * 0.42, -hw * 0.65);
    c.lineTo(hl * 0.42, hw * 0.65);
    c.lineTo(hl * 0.16, hw * 0.58);
    c.lineTo(hl * 0.16, -hw * 0.58);
    c.closePath();
    c.fill();
    c.stroke();

    c.fillStyle = THEME.alpha(THEME.text1, 0.04);
    c.beginPath();
    c.roundRect(-hl * 0.16, -hw * 0.65, hl * 0.34, hw * 1.3, 3);
    c.fill();
    c.stroke();

    c.fillStyle = THEME.surfaceRaised;
    c.beginPath();
    c.moveTo(-hl * 0.42, -hw * 0.65);
    c.lineTo(-hl * 0.42, hw * 0.65);
    c.lineTo(-hl * 0.20, hw * 0.58);
    c.lineTo(-hl * 0.20, -hw * 0.58);
    c.closePath();
    c.fill();
    c.stroke();

    c.fillStyle = crashed ? THEME.severitySevere : THEME.text1;
    c.fillRect(hl * 0.70, -hw * 0.65, hl * 0.12, hw * 0.24);
    c.fillRect(hl * 0.70, hw * 0.41, hl * 0.12, hw * 0.24);

    c.fillStyle = THEME.severitySevere;
    c.fillRect(-hl * 0.82, -hw * 0.65, hl * 0.10, hw * 0.24);
    c.fillRect(-hl * 0.82, hw * 0.41, hl * 0.10, hw * 0.24);
  }

  if (dmg && crashed) {
    c.strokeStyle = THEME.severitySevere;
    c.lineWidth = Math.max(2.5, Lp * 0.05);
    c.lineCap = "round";
    c.beginPath();
    if (dmg === "front") {
      c.moveTo(hl * 0.5, -hw);
      c.bezierCurveTo(hl * 0.82, -hw, hl, -hw * 0.55, hl, 0);
      c.bezierCurveTo(hl, hw * 0.55, hl * 0.82, hw, hl * 0.5, hw);
    } else if (dmg === "rear") {
      c.moveTo(-hl * 0.5, -hw);
      c.bezierCurveTo(-hl * 0.82, -hw, -hl, -hw * 0.55, -hl, 0);
      c.bezierCurveTo(-hl, hw * 0.55, -hl * 0.82, hw, -hl * 0.5, hw);
    } else if (dmg === "left") {
      c.moveTo(-hl * 0.5, -hw);
      c.lineTo(hl * 0.5, -hw);
    } else if (dmg === "right") {
      c.moveTo(-hl * 0.5, hw);
      c.lineTo(hl * 0.5, hw);
    }
    c.stroke();
    c.lineCap = "butt";

    if (crush > 0) {
      c.strokeStyle = THEME.severitySevere;
      c.lineWidth = Math.max(1.2, Lp * 0.02);
      const d = crush * Lp * 0.14, segs = 6;
      c.beginPath();
      for (let i = 0; i <= segs; i++) {
        const tt = i / segs, zig = (i % 2 ? d : 0);
        if (dmg === "front") {
          const y = -hw + tt * 2 * hw, x = hl - zig;
          i ? c.lineTo(x, y) : c.moveTo(x, y);
        } else if (dmg === "rear") {
          const y = -hw + tt * 2 * hw, x = -hl + zig;
          i ? c.lineTo(x, y) : c.moveTo(x, y);
        } else if (dmg === "left") {
          const x = -hl * 0.5 + tt * hl, y = -hw + zig;
          i ? c.lineTo(x, y) : c.moveTo(x, y);
        } else if (dmg === "right") {
          const x = -hl * 0.5 + tt * hl, y = hw - zig;
          i ? c.lineTo(x, y) : c.moveTo(x, y);
        }
      }
      c.stroke();
    }
  }

  c.restore();
}

function drawCalibratedTimeAxis(c, w, h, pad, tMin, tMax, unit) {
  const plotW = w - pad.l - pad.r;
  const span = (tMax - tMin) || 1;
  const targetTicks = Math.max(3, Math.min(7, Math.floor(plotW / 68)));
  const step = niceStep(span / targetTicks);
  const first = Math.ceil(tMin / step) * step;

  c.font = `11px ${THEME.fontMono}`;
  c.lineWidth = 1;
  for (let t = first; t <= tMax + step * 0.001; t += step) {
    const frac = (t - tMin) / span;
    if (frac < -0.001 || frac > 1.001) continue;
    const x = pad.l + frac * plotW;
    const isZero = Math.abs(t) < step * 0.05;
    c.strokeStyle = isZero ? THEME.alpha(THEME.severitySevere, 0.35) : THEME.grid;
    c.beginPath();
    c.moveTo(x, pad.t);
    c.lineTo(x, h - pad.b);
    c.stroke();

    c.fillStyle = isZero ? THEME.severitySevere : THEME.text3;
    c.textAlign = "center";
    const lbl = isZero ? ("T=0" + (unit === "ms" ? "ms" : "s")) : ((t > 0 ? "+" : "") + (Math.abs(t) >= 10 || step >= 1 ? t.toFixed(0) : t.toFixed(1)) + unit);
    c.fillText(lbl, Math.max(pad.l + 18, Math.min(w - pad.r - 18, x)), h - 5);
  }
}

function drawPlaybackCursorAtX(c, w, h, pad, x) {
  if (x == null || !Number.isFinite(x)) return;
  const cx = Math.max(pad.l, Math.min(w - pad.r, x));

  c.save();
  c.strokeStyle = THEME.playhead;
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(cx, pad.t);
  c.lineTo(cx, h - pad.b);
  c.stroke();

  c.fillStyle = THEME.accent;
  c.strokeStyle = THEME.onAccent;
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(cx, pad.t + 6);
  c.lineTo(cx - 5, pad.t);
  c.lineTo(cx + 5, pad.t);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
}

function drawPlaybackCursor(c, w, h, pad, idx, startIdx, spanLen) {
  if (idx == null || spanLen <= 1) return;
  const rel = idx - startIdx;
  if (rel < 0 || rel >= spanLen) return;
  const x = pad.l + (rel / (spanLen - 1)) * (w - pad.l - pad.r);
  drawPlaybackCursorAtX(c, w, h, pad, x);
}

function drawHoverCrosshair(c, w, h, pad, hover, lines) {
  if (!hover || !lines || !lines.length) return;
  const { mx, my } = hover;
  if (mx < pad.l || mx > w - pad.r || my < pad.t || my > h - pad.b) return;

  c.save();
  c.strokeStyle = THEME.borderStrong;
  c.setLineDash([3, 3]);
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(mx, pad.t); c.lineTo(mx, h - pad.b);
  c.moveTo(pad.l, my); c.lineTo(w - pad.r, my);
  c.stroke();
  c.setLineDash([]);

  c.font = `11px ${THEME.fontMono}`;
  let maxLineW = 0;
  for (let i = 0; i < lines.length; i++) {
    const tw = c.measureText(lines[i]).width;
    if (tw > maxLineW) maxLineW = tw;
  }
  const boxW = maxLineW + 20;
  const boxH = lines.length * 16 + 12;
  const bx = (mx + 12 + boxW > w - pad.r) ? (mx - boxW - 10) : (mx + 10);
  const by = Math.max(pad.t + 4, Math.min(h - pad.b - boxH - 4, my - boxH / 2));

  c.fillStyle = THEME.surfaceRaised;
  c.strokeStyle = THEME.borderStrong;
  c.lineWidth = 1;
  c.beginPath();
  c.roundRect(bx, by, boxW, boxH, 8);
  c.fill();
  c.stroke();

  c.textAlign = "left";
  lines.forEach((txt, i) => {
    c.fillStyle = i === 0 ? THEME.seriesA : THEME.text1;
    c.fillText(txt, bx + 10, by + 16 + i * 16);
  });
  c.restore();
}

function getOverviewWindowBounds() {
  const total = RS.hist.length;
  const n = total > 0 ? total : CFG.BUFFER;
  const start = Math.max(0, total - n);
  const span = Math.max(1, n - 1);
  const win = RS.eventWin || RS.raw || [];
  const ev = RS.eventIdx;
  const tZeroMs = (ev != null && win[ev]) ? win[ev].timestamp_ms : (win.length ? win[0].timestamp_ms : 0);
  const tMin = win.length ? (win[start].timestamp_ms - tZeroMs) / 1000 : -20;
  const tMax = win.length ? (win[total - 1].timestamp_ms - tZeroMs) / 1000 : 20;
  return { n, start, span, ev, tZeroMs, tMin, tMax, win };
}

function _nearestIdxByRelMs(win, lo, hi, tZeroMs, targetRelMs) {
  let l = lo, r = hi - 1;
  while (l < r) {
    const mid = (l + r) >> 1;
    if ((win[mid].timestamp_ms - tZeroMs) < targetRelMs) l = mid + 1;
    else r = mid;
  }
  if (l > lo) {
    const d0 = Math.abs((win[l - 1].timestamp_ms - tZeroMs) - targetRelMs);
    const d1 = Math.abs((win[l].timestamp_ms - tZeroMs) - targetRelMs);
    if (d0 < d1) return l - 1;
  }
  return l;
}

function _xFromSec(sec, tMin, tMax, pad, w) {
  const span = (tMax - tMin) || 1;
  return pad.l + ((sec - tMin) / span) * (w - pad.l - pad.r);
}

function _getMemoHicWindow(a, win, tZeroMs) {
  if (_memoDataWin === win && _memoDataCap === a && _memoHicRes) return _memoHicRes;
  const pki = a.peakIdx;
  const hLo = Math.max(0, pki - 20), hHi = Math.min(win.length, pki + 20);
  const hSeg = win.slice(hLo, hHi);
  let res = null;
  if (hSeg.length >= 3) {
    const up = [];
    for (let i = 0; i < hSeg.length - 1; i++) {
      const a0 = Math.hypot(hSeg[i].accel_x_g, hSeg[i].accel_y_g, hSeg[i].accel_z_g);
      const a1 = Math.hypot(hSeg[i + 1].accel_x_g, hSeg[i + 1].accel_y_g, hSeg[i + 1].accel_z_g);
      const t0 = hSeg[i].timestamp_ms - tZeroMs;
      const t1 = hSeg[i + 1].timestamp_ms - tZeroMs;
      for (let k = 0; k < 10; k++) {
        up.push({ a: a0 + (a1 - a0) * k / 10, t: t0 + (t1 - t0) * k / 10 });
      }
    }
    let bestVal = -1, bestI = 0, bestJ = Math.min(up.length - 1, 1);
    const dt = 0.001;
    for (let i = 0; i < up.length; i++) {
      for (let j = i + 1; j < Math.min(up.length, i + 36); j++) {
        let sum = 0;
        for (let k = i; k < j; k++) sum += up[k].a * dt;
        const T = (j - i) * dt;
        const val = Math.pow(sum / T, 2.5) * T;
        if (val > bestVal) { bestVal = val; bestI = i; bestJ = j; }
      }
    }
    res = { tStart: up[bestI].t, tEnd: up[bestJ].t };
  }
  _memoDataWin = win;
  _memoDataCap = a;
  _memoHicRes = res;
  _memoFftRes = null;
  return res;
}

function drawHeroPulse() {
  const cv = $("heroPulseCv");
  if (!cv) return;
  const { n, start, span, ev, tZeroMs, tMin, tMax, win } = getOverviewWindowBounds();
  const { c, w, h } = fit(cv);
  const pad = { l: 40, r: 16, t: 22, b: 24 };
  const useTime = win.length === RS.hist.length && win.length > 1 && tMax > tMin;
  const xMeta = useTime ? { win, tZeroMs, tMin, tMax } : null;

  const peakMag = RS.captured ? Math.max(12, RS.captured.peakG * 1.15) : 35;
  const ymin = -Math.min(12, Math.round(peakMag * 0.35));
  const ymax = Math.ceil(peakMag / 5) * 5;
  const yt = [0, Math.round(ymax * 0.5), ymax];

  const layerKey = `${_themeCacheKey()}|${RS.hist.length}|${RS.captured ? RS.captured.peakAt : 0}|${RS.sourceFileName}`;
  const staticCv = getStaticLayer("heroPulseCv", layerKey, w, h, (oc) => {
    grid(oc, w, h, pad, ymin, ymax, yt, null);
    drawCalibratedTimeAxis(oc, w, h, pad, tMin, tMax, "s");

    const yT = pad.t + (1 - (CFG.ACCEL_G - ymin) / (ymax - ymin)) * (h - pad.t - pad.b);
    oc.strokeStyle = THEME.severityModerate;
    oc.setLineDash([4, 4]);
    oc.lineWidth = 1.25;
    oc.beginPath();
    oc.moveTo(pad.l, yT);
    oc.lineTo(w - pad.r, yT);
    oc.stroke();
    oc.setLineDash([]);
    oc.fillStyle = THEME.severityModerate;
    oc.font = `11px ${THEME.fontMono}`;
    oc.textAlign = "left";
    oc.fillText("4 g trigger", pad.l + 6, yT - 5);

    if (RS.hist.length > 1) {
      series(oc, RS.hist, "ax", ymin, ymax, w, h, pad, THEME.seriesA, n, null, 1, xMeta);
      series(oc, RS.hist, "ay", ymin, ymax, w, h, pad, THEME.seriesB, n, null, 1, xMeta);
      series(oc, RS.hist, "az", ymin, ymax, w, h, pad, THEME.seriesC, n, null, 1, xMeta);
      series(oc, RS.hist, "net", ymin, ymax, w, h, pad, THEME.text1, n, ev, 2, xMeta);
    }

    oc.font = `11px ${THEME.fontMono}`;
    oc.textAlign = "right";
    oc.fillStyle = THEME.seriesA; oc.fillText("ax", w - 108, 14);
    oc.fillStyle = THEME.seriesB; oc.fillText("ay", w - 78, 14);
    oc.fillStyle = THEME.seriesC; oc.fillText("az", w - 48, 14);
    oc.fillStyle = THEME.text1; oc.fillText("|a|", w - 16, 14);
  });

  c.clearRect(0, 0, w, h);
  c.drawImage(staticCv, 0, 0, w, h);

  if (RS.hist.length > 1 && ev != null && RS.hist[ev]) {
    const t0X = useTime
      ? _xFromSec((win[ev].timestamp_ms - tZeroMs) / 1000, tMin, tMax, pad, w)
      : pad.l + ((ev - start) / span) * (w - pad.l - pad.r);
    const t0Y = pad.t + (1 - (RS.hist[ev].net - ymin) / (ymax - ymin)) * (h - pad.t - pad.b);
    RS.heroT0Anchor = { x: t0X, y: t0Y };
  } else {
    RS.heroT0Anchor = null;
  }

  if (RS.replayIdx != null && RS.hist.length > 1) {
    const cx = useTime && win[RS.replayIdx]
      ? _xFromSec((win[RS.replayIdx].timestamp_ms - tZeroMs) / 1000, tMin, tMax, pad, w)
      : pad.l + ((RS.replayIdx - start) / span) * (w - pad.l - pad.r);
    drawPlaybackCursorAtX(c, w, h, pad, cx);
  }

  const hv = (RS.scopeHover || {}).heroPulseCv;
  if (hv && RS.hist.length > 1) {
    const idx = useTime
      ? _nearestIdxByRelMs(win, start, RS.hist.length, tZeroMs, (tMin + ((hv.mx - pad.l) / Math.max(1, w - pad.l - pad.r)) * (tMax - tMin)) * 1000)
      : Math.max(start, Math.min(RS.hist.length - 1, Math.round(start + ((hv.mx - pad.l) / Math.max(1, w - pad.l - pad.r)) * span)));
    const d = RS.hist[idx];
    const rt = win[idx] ? ((win[idx].timestamp_ms - tZeroMs) / 1000).toFixed(2) : "0.00";
    drawHoverCrosshair(c, w, h, pad, hv, [
      `T = ${+rt >= 0 ? "+" : ""}${rt} s`,
      `|a| = ${d.net.toFixed(2)} g`
    ]);
  }
}

function drawOverview() {
  drawHeroPulse();
  const { n, start, span, ev, tZeroMs, tMin, tMax, win } = getOverviewWindowBounds();
  const hoverMap = RS.scopeHover || {};
  const useTime = win.length === RS.hist.length && win.length > 1 && tMax > tMin;
  const xMeta = useTime ? { win, tZeroMs, tMin, tMax } : null;
  const layerKey = `${_themeCacheKey()}|${RS.hist.length}|${RS.captured ? RS.captured.peakAt : 0}|${RS.sourceFileName}`;

  drawOverviewTrajectory(hoverMap, layerKey);

  if ($("velScope")) {
    const { c, w, h } = fit($("velScope"));
    const pad = { l: 42, r: 44, t: 22, b: 24 };
    let maxV = 0, maxAbsSteer = 0;
    for (let i = 0; i < RS.hist.length; i++) {
      const d = RS.hist[i];
      if ((d.v || 0) > maxV) maxV = d.v || 0;
      const sa = Math.abs(d.steer || 0);
      if (sa > maxAbsSteer) maxAbsSteer = sa;
    }
    const velMax = Math.max(120, Math.ceil(maxV / 40) * 40);
    const steerMax = maxAbsSteer > 45 ? Math.min(180, Math.ceil(maxAbsSteer / 45) * 45) : 45;
    const plotH = h - pad.t - pad.b;
    const velBot = pad.t + plotH * 0.52;
    const steerTop = pad.t + plotH * 0.58;
    const steerBot = h - pad.b;

    const staticVel = getStaticLayer("velScope", layerKey, w, h, (oc) => {
      oc.clearRect(0, 0, w, h);
      oc.font = `11px ${THEME.fontMono}`;
      oc.lineWidth = 1;

      // Upper 52% lane: speed (0..velMax)
      const velTicks = [0, Math.round(velMax * 0.5), velMax];
      for (const v of velTicks) {
        const y = pad.t + (1 - v / velMax) * (velBot - pad.t);
        oc.strokeStyle = THEME.grid;
        oc.beginPath();
        oc.moveTo(pad.l, y);
        oc.lineTo(w - pad.r, y);
        oc.stroke();
        oc.fillStyle = THEME.text3;
        oc.textAlign = "right";
        oc.fillText(String(v), pad.l - 6, y + 4);
      }

      // Lower 42% lane: steering (-steerMax..+steerMax)
      for (const deg of [-steerMax, 0, steerMax]) {
        const y = steerTop + (1 - (deg + steerMax) / (steerMax * 2)) * (steerBot - steerTop);
        oc.strokeStyle = deg === 0 ? THEME.borderStrong : THEME.grid;
        oc.beginPath();
        oc.moveTo(pad.l, y);
        oc.lineTo(w - pad.r, y);
        oc.stroke();
        oc.fillStyle = THEME.seriesB;
        oc.textAlign = "left";
        oc.fillText((deg > 0 ? "+" : "") + deg + "°", w - pad.r + 6, y + 4);
      }

      drawCalibratedTimeAxis(oc, w, h, pad, tMin, tMax, "s");

      if (RS.hist.length > 1) {
        const plotW = w - pad.l - pad.r;
        const sl = RS.hist.slice(start);
        const tSpan = (tMax - tMin) || 1;
        const xAt = (i) => useTime
          ? pad.l + (((win[start + i].timestamp_ms - tZeroMs) / 1000 - tMin) / tSpan) * plotW
          : pad.l + (i / span) * plotW;

        oc.strokeStyle = THEME.seriesA;
        oc.lineWidth = 2.0;
        oc.lineJoin = "round";
        oc.beginPath();
        for (let i = 0; i < sl.length; i++) {
          const x = xAt(i);
          const y = pad.t + (1 - (sl[i].v || 0) / velMax) * (velBot - pad.t);
          i ? oc.lineTo(x, y) : oc.moveTo(x, y);
        }
        oc.stroke();

        oc.strokeStyle = THEME.seriesB;
        oc.lineWidth = 1.25;
        oc.beginPath();
        for (let i = 0; i < sl.length; i++) {
          const clampedSteer = Math.max(-steerMax, Math.min(steerMax, sl[i].steer || 0));
          const x = xAt(i);
          const y = steerTop + (1 - (clampedSteer + steerMax) / (steerMax * 2)) * (steerBot - steerTop);
          i ? oc.lineTo(x, y) : oc.moveTo(x, y);
        }
        oc.stroke();

        if (ev != null && ev >= start && ev < start + n) {
          const tx = xAt(ev - start);
          drawTZeroMarker(oc, Math.min(w - pad.r - 4, Math.max(pad.l, tx)), pad, w, h);
        }
      }

      oc.font = `11px ${THEME.fontMono}`;
      oc.textAlign = "right";
      oc.fillStyle = THEME.seriesA; oc.fillText("v km/h", w - 76, 14);
      oc.fillStyle = THEME.seriesB; oc.fillText("steer °", w - 14, 14);
    });

    c.clearRect(0, 0, w, h);
    c.drawImage(staticVel, 0, 0, w, h);

    if (RS.replayIdx != null && RS.hist.length > 1) {
      const cx = useTime && win[RS.replayIdx]
        ? _xFromSec((win[RS.replayIdx].timestamp_ms - tZeroMs) / 1000, tMin, tMax, pad, w)
        : pad.l + ((RS.replayIdx - start) / span) * (w - pad.l - pad.r);
      drawPlaybackCursorAtX(c, w, h, pad, cx);
    }

    if ($("velMeta")) {
      $("velMeta").textContent = RS.hist.length ? `Peak ${maxV.toFixed(0)} km/h · 0–${velMax}` : "—";
    }

    const hv = hoverMap.velScope;
    if (hv && RS.hist.length > 1) {
      const idx = useTime
        ? _nearestIdxByRelMs(win, start, RS.hist.length, tZeroMs, (tMin + ((hv.mx - pad.l) / Math.max(1, w - pad.l - pad.r)) * (tMax - tMin)) * 1000)
        : Math.max(start, Math.min(RS.hist.length - 1, Math.round(start + ((hv.mx - pad.l) / Math.max(1, w - pad.l - pad.r)) * span)));
      const d = RS.hist[idx];
      const rt = win[idx] ? ((win[idx].timestamp_ms - tZeroMs) / 1000).toFixed(2) : "0.00";
      drawHoverCrosshair(c, w, h, pad, hv, [
        `T = ${+rt >= 0 ? "+" : ""}${rt} s`,
        `v = ${d.v.toFixed(1)} km/h`,
        `steer = ${d.steer.toFixed(1)}°`
      ]);
    }
  }
  if ($("ovTrajMeta")) {
    const winAll = RS.eventWin || RS.raw;
    if (!winAll || winAll.length < 2) $("ovTrajMeta").textContent = "—";
  }
}

function drawOverviewTrajectory(hoverMap, layerKey) {
  const cv = $("ovTrajCv");
  if (!cv) return;
  const win = RS.eventWin || RS.raw;
  const { c, w, h } = fit(cv);
  c.clearRect(0, 0, w, h);

  if (!win || win.length < 2) {
    if ($("ovTrajMeta")) {
      $("ovTrajMeta").textContent = RS.sourceFileType === "csv" ? "Trip log" : "—";
    }
    return;
  }

  const useWorld = !!RS.hasForzaWorldCoords;
  const lat0 = win[0].latitude || 0;
  const lon0 = win[0].longitude || 0;
  const cosLat = Math.cos((lat0 * Math.PI) / 180) || 1;
  const pts = new Array(win.length);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let totalDist = 0;

  for (let i = 0; i < win.length; i++) {
    const s = win[i];
    const x = useWorld ? s.xm : (s.longitude - lon0) * 111320 * cosLat;
    const y = useWorld ? s.ym : (s.latitude - lat0) * 111320;
    pts[i] = { x, y };
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (i > 0) totalDist += Math.hypot(x - pts[i - 1].x, y - pts[i - 1].y);
  }

  const padL = 16, padR = 16, padT = 22, padB = 22;
  const spanX = Math.max(maxX - minX, 20);
  const spanY = Math.max(maxY - minY, 20);
  const scale = Math.min((w - padL - padR) / spanX, (h - padT - padB) / spanY);
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const sx = (x) => w * 0.5 + (x - cx) * scale;
  const sy = (y) => h * 0.5 - (y - cy) * scale;

  const peakIdx = RS.captured ? Math.max(0, Math.min(win.length - 1, RS.captured.peakIdx)) : win.length - 1;
  const netDisp = Math.hypot(pts[win.length - 1].x - pts[0].x, pts[win.length - 1].y - pts[0].y);
  if ($("ovTrajMeta")) {
    $("ovTrajMeta").textContent = `${totalDist.toFixed(0)} m · Δ ${netDisp.toFixed(0)} m`;
  }

  const staticTraj = getStaticLayer("ovTrajCv", `${layerKey}|${win.length}|${peakIdx}`, w, h, (oc) => {
    oc.strokeStyle = THEME.grid;
    oc.lineWidth = 1;
    for (let gx = 1; gx <= 5; gx++) {
      const px = Math.round((w * gx) / 6) + 0.5;
      oc.beginPath(); oc.moveTo(px, 8); oc.lineTo(px, h - 8); oc.stroke();
    }
    for (let gy = 1; gy <= 3; gy++) {
      const py = Math.round((h * gy) / 4) + 0.5;
      oc.beginPath(); oc.moveTo(10, py); oc.lineTo(w - 10, py); oc.stroke();
    }

    const strokeSegment = (from, to, color, haloAlpha) => {
      if (to <= from) return;
      oc.lineCap = "round";
      oc.lineJoin = "round";
      oc.strokeStyle = THEME.alpha(color, haloAlpha);
      oc.lineWidth = 5;
      oc.beginPath();
      for (let i = from; i <= to; i++) {
        const px = sx(pts[i].x), py = sy(pts[i].y);
        i === from ? oc.moveTo(px, py) : oc.lineTo(px, py);
      }
      oc.stroke();

      oc.strokeStyle = color;
      oc.lineWidth = 2.2;
      oc.beginPath();
      for (let i = from; i <= to; i++) {
        const px = sx(pts[i].x), py = sy(pts[i].y);
        i === from ? oc.moveTo(px, py) : oc.lineTo(px, py);
      }
      oc.stroke();
      oc.lineCap = "butt";
    };

    strokeSegment(0, peakIdx, THEME.seriesA, 0.22);
    if (peakIdx < win.length - 1) strokeSegment(peakIdx, win.length - 1, THEME.severitySevere, 0.22);

    // Start marker
    const stX = sx(pts[0].x), stY = sy(pts[0].y);
    oc.fillStyle = THEME.seriesC;
    oc.beginPath(); oc.arc(stX, stY, 4.5, 0, Math.PI * 2); oc.fill();
    oc.font = `11px ${THEME.fontMono}`;
    oc.textAlign = stX > w * 0.78 ? "right" : "left";
    oc.fillStyle = THEME.text2;
    oc.fillText("Start", stX + (stX > w * 0.78 ? -8 : 8), Math.max(14, stY - 6));

    // Rest marker
    const endX = sx(pts[pts.length - 1].x), endY = sy(pts[pts.length - 1].y);
    oc.fillStyle = THEME.text2;
    oc.fillRect(endX - 3.5, endY - 3.5, 7, 7);
    const restNearStart = Math.hypot(endX - stX, endY - stY) < 42;
    oc.textAlign = endX > w * 0.78 ? "right" : "left";
    oc.fillText("Rest", endX + (endX > w * 0.78 ? -8 : 8), Math.min(h - 10, endY + (restNearStart ? 15 : 13)));

    // T=0 Impact pin
    if (RS.captured) {
      const ix = sx(pts[peakIdx].x), iy = sy(pts[peakIdx].y);
      oc.strokeStyle = THEME.severitySevere;
      oc.lineWidth = 1.8;
      oc.beginPath(); oc.arc(ix, iy, 6.5, 0, Math.PI * 2); oc.stroke();
      oc.beginPath(); oc.moveTo(ix - 9, iy); oc.lineTo(ix + 9, iy); oc.stroke();
      oc.beginPath(); oc.moveTo(ix, iy - 9); oc.lineTo(ix, iy + 9); oc.stroke();
      oc.fillStyle = THEME.severitySevere;
      oc.font = `600 11px ${THEME.fontMono}`;
      oc.textAlign = ix > w * 0.78 ? "right" : "left";
      oc.fillText("T=0", ix + (ix > w * 0.78 ? -11 : 11), Math.max(14, iy - 6));
    }

    // Top-right legend
    oc.font = `11px ${THEME.fontMono}`;
    oc.textAlign = "right";
    oc.fillStyle = THEME.seriesA; oc.fillText("Pre-impact", w - 98, 14);
    oc.fillStyle = THEME.severitySevere; oc.fillText("Post-impact", w - 14, 14);

    // Bottom-left metric scale bar
    const rawM = 48 / Math.max(scale, 1e-4);
    const niceSteps = [5, 10, 20, 25, 50, 100, 200, 500];
    const barM = niceSteps.find(v => v >= rawM * 0.6) || Math.max(1, Math.round(rawM));
    const barPx = Math.min(w * 0.25, Math.max(24, barM * scale));
    const bx = 14, by = h - 12;
    oc.strokeStyle = THEME.text2;
    oc.lineWidth = 1.5;
    oc.beginPath();
    oc.moveTo(bx, by - 4); oc.lineTo(bx, by);
    oc.lineTo(bx + barPx, by);
    oc.lineTo(bx + barPx, by - 4);
    oc.stroke();
    oc.fillStyle = THEME.text2;
    oc.textAlign = "left";
    oc.font = `11px ${THEME.fontMono}`;
    oc.fillText(`${barM} m`, bx + barPx + 6, by + 1);
  });

  c.drawImage(staticTraj, 0, 0, w, h);

  // Live playhead dot
  if (RS.replayIdx != null && RS.replayIdx >= 0 && RS.replayIdx < win.length) {
    const cur = pts[RS.replayIdx];
    const curSample = win[RS.replayIdx];
    const vx = sx(cur.x), vy = sy(cur.y);
    c.save();
    c.fillStyle = THEME.alpha(THEME.playhead, 0.25);
    c.beginPath(); c.arc(vx, vy, 8.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = THEME.playhead;
    c.beginPath(); c.arc(vx, vy, 4.2, 0, Math.PI * 2); c.fill();
    if (Number.isFinite(curSample.heading_deg)) {
      const rad = (curSample.heading_deg * Math.PI) / 180;
      c.strokeStyle = THEME.playhead;
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(vx, vy);
      c.lineTo(vx + Math.sin(rad) * 11, vy - Math.cos(rad) * 11);
      c.stroke();
    }
    c.restore();
  }

  // Hover nearest point readout
  const hv = hoverMap.ovTrajCv;
  if (hv) {
    let bestI = 0, bestD = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.hypot(sx(pts[i].x) - hv.mx, sy(pts[i].y) - hv.my);
      if (d < bestD) { bestD = d; bestI = i; }
    }
    if (bestD <= 36) {
      const hp = pts[bestI];
      const hs = win[bestI];
      const px = sx(hp.x), py = sy(hp.y);
      const tZeroMs = (win[peakIdx] || win[0]).timestamp_ms;
      const rt = ((hs.timestamp_ms - tZeroMs) / 1000).toFixed(2);
      const gNet = Math.hypot(hs.accel_x_g, hs.accel_y_g).toFixed(2);
      c.save();
      c.strokeStyle = THEME.text1;
      c.lineWidth = 1.5;
      c.beginPath(); c.arc(px, py, 5.5, 0, Math.PI * 2); c.stroke();

      const lines = [
        `T = ${+rt >= 0 ? "+" : ""}${rt} s · ${hs.speed_kmph.toFixed(1)} km/h`,
        `|a| = ${gNet} g`,
        useWorld ? `X ${hs.xm.toFixed(0)}m · Z ${hs.ym.toFixed(0)}m` : `${hp.x.toFixed(0)}m, ${hp.y.toFixed(0)}m`
      ];
      c.font = `11px ${THEME.fontMono}`;
      const bw = Math.max(...lines.map(l => c.measureText(l).width)) + 16;
      const bh = lines.length * 15 + 10;
      const bx = Math.min(w - bw - 8, Math.max(8, px + 12));
      const by = Math.min(h - bh - 8, Math.max(8, py - bh * 0.5));
      c.fillStyle = THEME.glassSurface;
      c.strokeStyle = THEME.borderStrong;
      c.lineWidth = 1;
      c.beginPath(); c.roundRect(bx, by, bw, bh, 6); c.fill(); c.stroke();
      c.fillStyle = THEME.text1;
      c.textAlign = "left";
      lines.forEach((l, li) => c.fillText(l, bx + 8, by + 16 + li * 15));
      c.restore();
    }
  }
}

function drawPulse() {
  const a = RS.captured;
  if (!a) {
    clearCv("pulseCv"); clearCv("pulseVel");
    if (typeof metricCells === "function" && $("pulseMetrics")) {
      $("pulseMetrics").innerHTML = metricCells([["Peak |a|", "—", ""], ["Δv", "—", ""], ["Duration", "—", ""], ["Mean |a|", "—", ""]]);
    }
    return;
  }
  const win = RS.eventWin, pki = a.peakIdx;
  const lo = Math.max(0, pki - 30), hi = Math.min(win.length, pki + 40);
  const seg = win.slice(lo, hi);
  const net = seg.map(s => Math.hypot(s.accel_x_g, s.accel_y_g));
  const tZeroMs = win[pki] ? win[pki].timestamp_ms : 0;
  const tMinMs = seg.length ? (seg[0].timestamp_ms - tZeroMs) : -300;
  const tMaxMs = seg.length ? (seg[seg.length - 1].timestamp_ms - tZeroMs) : 400;
  const useTime = seg.length > 1 && tMaxMs > tMinMs;
  const hoverMap = RS.scopeHover || {};
  const pulseKey = `${_themeCacheKey()}|${a.peakAt}|${win.length}`;

  const { c, w, h } = fit($("pulseCv"));
  const pad = { l: 42, r: 16, t: 20, b: 24 };
  const ymax = Math.max(10, a.peakG * 1.15);
  const xAtSeg = (i, pw, p) => useTime
    ? _xFromSec(seg[i].timestamp_ms - tZeroMs, tMinMs, tMaxMs, p, pw)
    : p.l + (i / Math.max(1, seg.length - 1)) * (pw - p.l - p.r);

  const staticPulse = getStaticLayer("pulseCv", pulseKey, w, h, (oc) => {
    grid(oc, w, h, pad, 0, ymax, [0, Math.round(ymax / 3), Math.round(2 * ymax / 3), Math.round(ymax)], null);
    drawCalibratedTimeAxis(oc, w, h, pad, tMinMs, tMaxMs, "ms");

    if (ymax >= CFG.ACCEL_G) {
      const yTrig = pad.t + (1 - CFG.ACCEL_G / ymax) * (h - pad.t - pad.b);
      oc.strokeStyle = THEME.severityModerate;
      oc.setLineDash([4, 4]);
      oc.lineWidth = 1.2;
      oc.beginPath();
      oc.moveTo(pad.l, yTrig);
      oc.lineTo(w - pad.r, yTrig);
      oc.stroke();
      oc.setLineDash([]);
      oc.fillStyle = THEME.severityModerate;
      oc.font = `11px ${THEME.fontMono}`;
      oc.textAlign = "left";
      oc.fillText("4 g trigger", pad.l + 6, yTrig - 5);
    }

    oc.fillStyle = THEME.alpha(THEME.severitySevere, 0.14);
    oc.beginPath();
    oc.moveTo(xAtSeg(0, w, pad), h - pad.b);
    net.forEach((v, i) => {
      const x = xAtSeg(i, w, pad);
      const y = pad.t + (1 - v / ymax) * (h - pad.t - pad.b);
      oc.lineTo(x, y);
    });
    oc.lineTo(xAtSeg(net.length - 1, w, pad), h - pad.b);
    oc.closePath();
    oc.fill();

    oc.strokeStyle = THEME.severitySevere;
    oc.lineWidth = 2;
    oc.beginPath();
    net.forEach((v, i) => {
      const x = xAtSeg(i, w, pad);
      const y = pad.t + (1 - v / ymax) * (h - pad.t - pad.b);
      i ? oc.lineTo(x, y) : oc.moveTo(x, y);
    });
    oc.stroke();

    if (seg.length > 1) {
      const tx = useTime ? _xFromSec(0, tMinMs, tMaxMs, pad, w) : xAtSeg(pki - lo, w, pad);
      drawTZeroMarker(oc, Math.min(w - pad.r - 4, Math.max(pad.l, tx)), pad, w, h);
    }
  });

  c.clearRect(0, 0, w, h);
  c.drawImage(staticPulse, 0, 0, w, h);

  if (RS.replayIdx != null && RS.replayIdx >= lo && RS.replayIdx < hi && seg.length > 1) {
    const cx = useTime
      ? _xFromSec(win[RS.replayIdx].timestamp_ms - tZeroMs, tMinMs, tMaxMs, pad, w)
      : xAtSeg(RS.replayIdx - lo, w, pad);
    drawPlaybackCursorAtX(c, w, h, pad, cx);
  }

  if (hoverMap.pulseCv && seg.length > 1) {
    const hv = hoverMap.pulseCv;
    const si = useTime
      ? _nearestIdxByRelMs(seg, 0, seg.length, tZeroMs, tMinMs + ((hv.mx - pad.l) / Math.max(1, w - pad.l - pad.r)) * (tMaxMs - tMinMs))
      : Math.max(0, Math.min(seg.length - 1, Math.round(((hv.mx - pad.l) / Math.max(1, w - pad.l - pad.r)) * (seg.length - 1))));
    const dtMs = (seg[si].timestamp_ms - tZeroMs).toFixed(0);
    drawHoverCrosshair(c, w, h, pad, hv, [
      `Δt = ${+dtMs >= 0 ? "+" : ""}${dtMs} ms`,
      `|a| = ${net[si].toFixed(2)} g`
    ]);
  }

  const meanG = net.reduce((s, v) => s + v, 0) / net.length;
  if (typeof renderPulseSidebar === "function") {
    renderPulseSidebar(a, meanG);
  }

  const { c: c2, w: w2, h: h2 } = fit($("pulseVel"));
  const pad2 = { l: 42, r: 16, t: 18, b: 24 };
  let segMaxSpd = Math.max(40, a.speed * 1.15);
  for (let i = 0; i < seg.length; i++) if (seg[i].speed_kmph > segMaxSpd) segMaxSpd = seg[i].speed_kmph;

  const staticVel = getStaticLayer("pulseVel", pulseKey, w2, h2, (oc2) => {
    grid(oc2, w2, h2, pad2, 0, segMaxSpd, [0, Math.round(segMaxSpd / 2), Math.round(segMaxSpd)], null);
    drawCalibratedTimeAxis(oc2, w2, h2, pad2, tMinMs, tMaxMs, "ms");

    oc2.strokeStyle = THEME.seriesA;
    oc2.lineWidth = 2;
    oc2.beginPath();
    seg.forEach((s, i) => {
      const x = useTime ? _xFromSec(s.timestamp_ms - tZeroMs, tMinMs, tMaxMs, pad2, w2) : pad2.l + i / Math.max(1, seg.length - 1) * (w2 - pad2.l - pad2.r);
      const y = pad2.t + (1 - s.speed_kmph / segMaxSpd) * (h2 - pad2.t - pad2.b);
      i ? oc2.lineTo(x, y) : oc2.moveTo(x, y);
    });
    oc2.stroke();
  });

  c2.clearRect(0, 0, w2, h2);
  c2.drawImage(staticVel, 0, 0, w2, h2);

  if (RS.replayIdx != null && RS.replayIdx >= lo && RS.replayIdx < hi && seg.length > 1) {
    const cx2 = useTime
      ? _xFromSec(win[RS.replayIdx].timestamp_ms - tZeroMs, tMinMs, tMaxMs, pad2, w2)
      : pad2.l + ((RS.replayIdx - lo) / Math.max(1, seg.length - 1)) * (w2 - pad2.l - pad2.r);
    drawPlaybackCursorAtX(c2, w2, h2, pad2, cx2);
  }

  if (hoverMap.pulseVel && seg.length > 1) {
    const hv = hoverMap.pulseVel;
    const si = useTime
      ? _nearestIdxByRelMs(seg, 0, seg.length, tZeroMs, tMinMs + ((hv.mx - pad2.l) / Math.max(1, w2 - pad2.l - pad2.r)) * (tMaxMs - tMinMs))
      : Math.max(0, Math.min(seg.length - 1, Math.round(((hv.mx - pad2.l) / Math.max(1, w2 - pad2.l - pad2.r)) * (seg.length - 1))));
    const dtMs = (seg[si].timestamp_ms - tZeroMs).toFixed(0);
    drawHoverCrosshair(c2, w2, h2, pad2, hv, [
      `Δt = ${+dtMs >= 0 ? "+" : ""}${dtMs} ms`,
      `v = ${seg[si].speed_kmph.toFixed(1)} km/h`
    ]);
  }
}

function drawBiomech() {
  const a = RS.captured;
  if (!a) {
    clearCv("hicCv");
    if (typeof renderBiomechSidebar === "function") renderBiomechSidebar(null, null, null);
    return;
  }
  const win = RS.eventWin, pki = a.peakIdx;
  const lo = Math.max(0, pki - 25), hi = Math.min(win.length, pki + 35);
  const seg = win.slice(lo, hi);
  const res = seg.map(s => Math.hypot(s.accel_x_g, s.accel_y_g, s.accel_z_g));
  const tZeroMs = win[pki] ? win[pki].timestamp_ms : 0;
  const tMinMs = seg.length ? (seg[0].timestamp_ms - tZeroMs) : -250;
  const tMaxMs = seg.length ? (seg[seg.length - 1].timestamp_ms - tZeroMs) : 350;
  const useTime = seg.length > 1 && tMaxMs > tMinMs;
  const hoverMap = RS.scopeHover || {};
  const bioKey = `${_themeCacheKey()}|${a.peakAt}|${win.length}`;

  const { c, w, h } = fit($("hicCv"));
  const pad = { l: 42, r: 16, t: 20, b: 24 };
  const maxRes = _arrMax(res, 0);
  const ymax = Math.max(10, maxRes * 1.15);
  const hicWin = _getMemoHicWindow(a, win, tZeroMs);

  const staticHic = getStaticLayer("hicCv", bioKey, w, h, (oc) => {
    grid(oc, w, h, pad, 0, ymax, [0, Math.round(ymax / 2), Math.round(ymax)], null);
    drawCalibratedTimeAxis(oc, w, h, pad, tMinMs, tMaxMs, "ms");

    if (hicWin) {
      const spanMs = (tMaxMs - tMinMs) || 1;
      const wx0 = pad.l + ((hicWin.tStart - tMinMs) / spanMs) * (w - pad.l - pad.r);
      const wx1 = pad.l + ((hicWin.tEnd - tMinMs) / spanMs) * (w - pad.l - pad.r);
      const bx0 = Math.max(pad.l, Math.min(w - pad.r, wx0));
      const bx1 = Math.max(bx0 + 4, Math.min(w - pad.r, wx1));
      oc.fillStyle = THEME.alpha(THEME.severityModerate, 0.16);
      oc.fillRect(bx0, pad.t, bx1 - bx0, h - pad.t - pad.b);
      oc.strokeStyle = THEME.alpha(THEME.severityModerate, 0.55);
      oc.lineWidth = 1;
      oc.strokeRect(bx0, pad.t, bx1 - bx0, h - pad.t - pad.b);
      oc.fillStyle = THEME.severityModerate;
      oc.font = `11px ${THEME.fontMono}`;
      oc.textAlign = "left";
      oc.fillText("36 ms HIC window", Math.min(w - pad.r - 122, bx0 + 4), pad.t + 14);
    }

    oc.strokeStyle = THEME.severitySevere;
    oc.lineWidth = 2;
    oc.beginPath();
    res.forEach((v, i) => {
      const x = useTime ? _xFromSec(seg[i].timestamp_ms - tZeroMs, tMinMs, tMaxMs, pad, w) : pad.l + i / Math.max(1, res.length - 1) * (w - pad.l - pad.r);
      const y = pad.t + (1 - v / ymax) * (h - pad.t - pad.b);
      i ? oc.lineTo(x, y) : oc.moveTo(x, y);
    });
    oc.stroke();
  });

  c.clearRect(0, 0, w, h);
  c.drawImage(staticHic, 0, 0, w, h);

  if (RS.replayIdx != null && RS.replayIdx >= lo && RS.replayIdx < hi && seg.length > 1) {
    const cx = useTime
      ? _xFromSec(win[RS.replayIdx].timestamp_ms - tZeroMs, tMinMs, tMaxMs, pad, w)
      : pad.l + ((RS.replayIdx - lo) / Math.max(1, seg.length - 1)) * (w - pad.l - pad.r);
    drawPlaybackCursorAtX(c, w, h, pad, cx);
  }

  if (hoverMap.hicCv && seg.length > 1) {
    const hv = hoverMap.hicCv;
    const si = useTime
      ? _nearestIdxByRelMs(seg, 0, seg.length, tZeroMs, tMinMs + ((hv.mx - pad.l) / Math.max(1, w - pad.l - pad.r)) * (tMaxMs - tMinMs))
      : Math.max(0, Math.min(seg.length - 1, Math.round(((hv.mx - pad.l) / Math.max(1, w - pad.l - pad.r)) * (seg.length - 1))));
    const dtMs = (seg[si].timestamp_ms - tZeroMs).toFixed(0);
    drawHoverCrosshair(c, w, h, pad, hv, [
      `Δt = ${+dtMs >= 0 ? "+" : ""}${dtMs} ms`,
      `Head |a| = ${res[si].toFixed(2)} g`
    ]);
  }

  const peakHead = maxRes.toFixed(1);
  const risk = (1 / (1 + Math.exp(3.39 + 200 / a.hic - 0.00372 * a.hic)) * 100);
  if (typeof renderBiomechSidebar === "function") {
    renderBiomechSidebar(a, peakHead, risk);
  }
}

function drawKinematics() {
  const a = RS.captured;
  const win = RS.eventWin;
  const curSample = (win && RS.replayIdx != null) ? win[Math.min(RS.replayIdx, win.length - 1)] : (win && a ? win[a.peakIdx] : null);
  const beltOn = curSample ? curSample.seatbelt_driver : true;
  const svg = $("vehSvg");
  if (svg) {
    const dmg = a ? a.axis : null;
    const staticKey = `${_themeCacheKey()}|${a ? `${a.axis}|${a.pdof}|${a.rollover}` : (RS.sourceFileType || "none")}`;
    const beltCol = beltOn ? THEME.seriesC : THEME.severitySevere;

    if (svg._kinStaticKey !== staticKey) {
      svg._kinStaticKey = staticKey;
      svg._kinBelt = beltOn;
      let s = `<defs>
        <marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M1 1 L9 5 L1 9" fill="none" stroke="${THEME.severitySevere}" stroke-width="1.8"/>
        </marker>
      </defs>`;
      s += `<rect x="0" y="0" width="340" height="340" fill="none"/>`;

      for (let i = 0; i <= 340; i += 20) {
        const major = (i - 170) % 60 === 0;
        s += `<line x1="${i}" y1="0" x2="${i}" y2="340" stroke="${major ? THEME.grid : THEME.border}" stroke-width="1"/>`;
        s += `<line x1="0" y1="${i}" x2="340" y2="${i}" stroke="${major ? THEME.grid : THEME.border}" stroke-width="1"/>`;
      }

      s += `<g transform="translate(170,170)">`;
      s += `<circle cx="0" cy="0" r="140" fill="none" stroke="${THEME.border}" stroke-width="1"/>`;
      s += `<circle cx="0" cy="0" r="116" fill="none" stroke="${THEME.grid}" stroke-width="1" stroke-dasharray="3 3"/>`;

      for (let deg = 0; deg < 360; deg += 10) {
        const rad = deg * Math.PI / 180;
        const isMajor = deg % 30 === 0;
        const r0 = isMajor ? 130 : 135;
        const r1 = 140;
        const x0 = Math.sin(rad) * r0, y0 = -Math.cos(rad) * r0;
        const x1 = Math.sin(rad) * r1, y1 = -Math.cos(rad) * r1;
        s += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${isMajor ? THEME.borderStrong : THEME.grid}" stroke-width="${isMajor ? 1.4 : 0.8}"/>`;

        if (isMajor) {
          const rx0 = Math.sin(rad) * (deg % 90 === 0 ? 126 : 86), ry0 = -Math.cos(rad) * (deg % 90 === 0 ? 126 : 86);
          s += `<line x1="${rx0.toFixed(1)}" y1="${ry0.toFixed(1)}" x2="${x0.toFixed(1)}" y2="${y0.toFixed(1)}" stroke="${THEME.border}" stroke-width="0.8"/>`;
          const hr = (deg / 30) || 12;
          const tx = Math.sin(rad) * 154, ty = -Math.cos(rad) * 154 + 4;
          s += `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" font-size="11" font-family="${THEME.fontMono}" fill="${THEME.text3}" text-anchor="middle">${hr}</text>`;
          if (deg % 90 === 0) {
            const dTxt = deg === 0 ? "0°" : deg === 90 ? "-90°" : deg === 180 ? "180°" : "+90°";
            const dx2 = Math.sin(rad) * 126, dy2 = -Math.cos(rad) * 126;
            s += `<rect x="${(dx2 - 17).toFixed(1)}" y="${(dy2 - 8).toFixed(1)}" width="34" height="16" rx="4" fill="${THEME.surface}"/>`;
            s += `<text x="${dx2.toFixed(1)}" y="${(dy2 + 4).toFixed(1)}" font-size="11" font-family="${THEME.fontMono}" fill="${THEME.seriesA}" text-anchor="middle">${dTxt}</text>`;
          }
        }
      }

      s += `<g transform="scale(1.12) translate(0, -9)">`;

      // Flat vector crush contour envelope (DESIGN.md §1/§3: no decorative radial glows)
      const zoneFill = THEME.alpha(THEME.severitySevere, 0.08);
      const zoneStroke = THEME.alpha(THEME.severitySevere, 0.35);
      if (dmg === "front") s += `<path d="M-38 -56 C-34 -88 -18 -96 0 -96 C18 -96 34 -88 38 -56 Z" fill="${zoneFill}" stroke="${zoneStroke}" stroke-width="1" stroke-dasharray="4 3"/>`;
      if (dmg === "rear")  s += `<path d="M-38 72 L38 72 C34 102 18 114 0 114 C-18 114 -34 102 -38 72 Z" fill="${zoneFill}" stroke="${zoneStroke}" stroke-width="1" stroke-dasharray="4 3"/>`;
      if (dmg === "left")  s += `<rect x="-48" y="-56" width="20" height="148" rx="8" fill="${zoneFill}" stroke="${zoneStroke}" stroke-width="1" stroke-dasharray="4 3"/>`;
      if (dmg === "right") s += `<rect x="28" y="-56" width="20" height="148" rx="8" fill="${zoneFill}" stroke="${zoneStroke}" stroke-width="1" stroke-dasharray="4 3"/>`;

      s += `<line x1="-38" y1="-48" x2="38" y2="-48" stroke="${THEME.borderStrong}" stroke-width="2"/>`;
      s += `<line x1="-38" y1="54" x2="38" y2="54" stroke="${THEME.borderStrong}" stroke-width="2"/>`;
      s += `<line x1="0" y1="-48" x2="0" y2="54" stroke="${THEME.grid}" stroke-width="1.5" stroke-dasharray="3 2"/>`;

      const wh = (x, y) => `<rect x="${x - 5}" y="${y - 12}" width="10" height="24" rx="2.5" fill="${THEME.surfaceRaised}" stroke="${THEME.borderStrong}" stroke-width="1.1"/>`;
      s += wh(-38, -48) + wh(38, -48) + wh(-38, 54) + wh(38, 54);

      s += `<path d="M-20 -82 L-20 -52 M20 -82 L20 -52 M-24 -76 L24 -76" stroke="${THEME.seriesA}" stroke-width="1.4" fill="none"/>`;
      s += `<path d="M-20 60 L-20 88 M20 60 L20 88 M-24 84 L24 84" stroke="${THEME.seriesA}" stroke-width="1.4" fill="none"/>`;

      s += `<path d="M0 -92 C20 -92 33 -81 35 -58 L37 -18 C39 14 39 44 37 74 L35 96 C33 106 20 110 0 110 C-20 110 -33 106 -35 96 L-37 74 C-39 44 -39 14 -37 -18 L-35 -58 C-33 -81 -20 -92 0 -92 Z" fill="${THEME.alpha(THEME.seriesA, 0.08)}" stroke="${THEME.seriesA}" stroke-width="1.6" stroke-linejoin="round"/>`;

      s += `<path d="M-24 -32 L24 -32 L18 -8 L-18 -8 Z" fill="${THEME.surfaceRaised}" stroke="${THEME.borderStrong}" stroke-width="1"/>`;
      s += `<rect x="-23" y="-8" width="46" height="56" rx="4" fill="${THEME.surface}" stroke="${THEME.border}" stroke-width="1"/>`;
      s += `<path d="M-18 48 L18 48 L24 72 L-24 72 Z" fill="${THEME.surfaceRaised}" stroke="${THEME.borderStrong}" stroke-width="1"/>`;

      s += `<rect x="-27" y="-87" width="12" height="5" rx="1.5" fill="${THEME.text1}" opacity="0.85"/><rect x="15" y="-87" width="12" height="5" rx="1.5" fill="${THEME.text1}" opacity="0.85"/>`;
      s += `<rect x="-27" y="101" width="12" height="5" rx="1.5" fill="${THEME.severitySevere}" opacity="0.85"/><rect x="15" y="101" width="12" height="5" rx="1.5" fill="${THEME.severitySevere}" opacity="0.85"/>`;

      s += `<circle id="kinBeltRing" cx="-12" cy="18" r="9" fill="${THEME.surface}" stroke="${beltCol}" stroke-width="1.6"/>`;
      s += `<line id="kinBeltLine" x1="-18" y1="12" x2="-6" y2="24" stroke="${beltCol}" stroke-width="1.5"/>`;
      s += `<text x="-12" y="22" font-size="11" fill="${THEME.text1}" text-anchor="middle" font-family="${THEME.fontMono}">D</text>`;
      s += `<circle cx="12" cy="18" r="9" fill="none" stroke="${THEME.borderStrong}" stroke-width="1.1"/>`;
      s += `<text x="12" y="22" font-size="11" fill="${THEME.text3}" text-anchor="middle" font-family="${THEME.fontMono}">P</text>`;

      if (dmg === "front") s += `<path d="M0 -92 C20 -92 33 -81 35 -58 L-35 -58 C-33 -81 -20 -92 0 -92 Z" fill="${THEME.alpha(THEME.severitySevere, 0.28)}" stroke="${THEME.severitySevere}" stroke-width="2.5"/>`;
      if (dmg === "rear")  s += `<path d="M-35 96 C-33 106 -20 110 0 110 C20 110 33 106 35 96 L37 74 L-37 74 Z" fill="${THEME.alpha(THEME.severitySevere, 0.28)}" stroke="${THEME.severitySevere}" stroke-width="2.5"/>`;
      if (dmg === "left")  s += `<path d="M-37 -50 L-37 90" stroke="${THEME.severitySevere}" stroke-width="4.5" stroke-linecap="round"/>`;
      if (dmg === "right") s += `<path d="M37 -50 L37 90" stroke="${THEME.severitySevere}" stroke-width="4.5" stroke-linecap="round"/>`;
      if (a && a.rollover) s += `<rect x="-28" y="-12" width="56" height="64" rx="4" fill="${THEME.alpha(THEME.severityModerate, 0.25)}" stroke="${THEME.severityModerate}" stroke-width="2"/>`;

      s += `<text x="0" y="-36" font-size="11" fill="${THEME.text2}" font-family="${THEME.fontMono}" text-anchor="middle">Front</text>`;
      s += `</g>`;

      if (a) {
        const ang = a.pdof * Math.PI / 180;
        const dx = -Math.sin(ang), dy = -Math.cos(ang);
        const ox = dx * 124, oy = dy * 124;
        const tx = dx * 28, ty = dy * 28;
        s += `<line x1="${ox.toFixed(1)}" y1="${oy.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="${THEME.severitySevere}" stroke-width="2.6" marker-end="url(#ah)"/>`;
        const lx = dx * 76, ly = dy * 76 - 6;
        s += `<rect x="${(lx - 42).toFixed(1)}" y="${(ly - 13).toFixed(1)}" width="84" height="18" rx="4" fill="${THEME.surfaceRaised}" stroke="${THEME.severitySevere}" stroke-width="1"/>`;
        s += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="11" font-weight="600" font-family="${THEME.fontMono}" fill="${THEME.severitySevere}" text-anchor="middle">PDOF ${a.pdof}°</text>`;
      }
      s += `</g>`;
      svg.innerHTML = s;
    } else if (svg._kinBelt !== beltOn) {
      svg._kinBelt = beltOn;
      const ringEl = svg.querySelector("#kinBeltRing");
      const lineEl = svg.querySelector("#kinBeltLine");
      if (ringEl) ringEl.setAttribute("stroke", beltCol);
      if (lineEl) lineEl.setAttribute("stroke", beltCol);
    }
  }
  if ($("kClock")) {
    $("kClock").textContent = a
      ? `Impact ${a.clock} · Belt ${beltOn ? "on" : "off"}`
      : (RS.sourceFileType === "csv" ? "No impact vector" : "No event");
  }

  if ($("dvCv")) {
    const { c, w, h } = fit($("dvCv"));
    const dvKey = `${_themeCacheKey()}|${a ? `${a.dv}|${a.pdof}` : "none"}`;
    const staticDv = getStaticLayer("dvCv", dvKey, w, h, (oc) => {
      oc.clearRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2 - 8;
      const R = Math.max(40, Math.min(w / 2 - 58, h / 2 - 46));
      const rawMax = Math.max(80, (a ? a.dv : 60) * 1.15);
      const ringStep = rawMax <= 80 ? 20 : rawMax <= 160 ? 40 : 50;
      const maxRing = Math.ceil(rawMax / ringStep) * ringStep;

      oc.font = `11px ${THEME.fontMono}`;
      for (let v = ringStep; v <= maxRing; v += ringStep) {
        const r = (v / maxRing) * R;
        oc.strokeStyle = v === maxRing ? THEME.borderStrong : THEME.grid;
        oc.lineWidth = 1;
        oc.beginPath();
        oc.arc(cx, cy, r, 0, 2 * Math.PI);
        oc.stroke();

        oc.fillStyle = THEME.text3;
        oc.textAlign = "left";
        oc.fillText(`${v}`, cx + r * 0.707 + 4, cy - r * 0.707 + 4);
      }
      oc.fillStyle = THEME.text3;
      oc.textAlign = "left";
      oc.fillText("km/h", cx + R * 0.707 + 4, cy - R * 0.707 - 10);

      oc.strokeStyle = THEME.grid;
      oc.beginPath();
      oc.moveTo(cx - R, cy); oc.lineTo(cx + R, cy);
      oc.moveTo(cx, cy - R); oc.lineTo(cx, cy + R);
      oc.stroke();

      oc.fillStyle = THEME.text2;
      oc.font = `11px ${THEME.fontMono}`;
      oc.textAlign = "center";
      oc.fillText("Front · 12h", cx, cy - R - 10);
      oc.fillText("Rear · 6h", cx, cy + R + 16);
      oc.textAlign = "right";
      oc.fillText("L · 9h", cx - R - 8, cy + 4);
      oc.textAlign = "left";
      oc.fillText("R · 3h", cx + R + 8, cy + 4);

      if (a) {
        const mag = Math.min(R, (a.dv / maxRing) * R);
        const ang = a.pdof * Math.PI / 180;
        const dx = -Math.sin(ang) * mag, dy = -Math.cos(ang) * mag;
        drawArrow(oc, cx, cy, cx + dx, cy + dy, THEME.severitySevere);

        oc.fillStyle = THEME.severitySevere;
        oc.font = `600 12px ${THEME.fontMono}`;
        oc.textAlign = dx >= 0 ? "right" : "left";
        const lblX = dx >= 0 ? cx - 12 : cx + 12;
        const lblY = dy <= 0 ? cy + 18 : cy - 12;
        oc.fillText(`Δv = ${a.dv} km/h`, lblX, lblY);
        oc.fillStyle = THEME.text2;
        oc.font = `11px ${THEME.fontMono}`;
        oc.textAlign = "center";
        oc.fillText(`Δvx ${a.dvx} km/h  ·  Δvy ${a.dvy} km/h`, cx, h - 8);
      }
    });
    c.clearRect(0, 0, w, h);
    c.drawImage(staticDv, 0, 0, w, h);
  }
}

function _getMemoFft(a, win) {
  if (_memoDataWin === win && _memoDataCap === a && _memoFftRes) return _memoFftRes;
  const pki = a.peakIdx;
  const N = 256;
  const lo = Math.max(0, pki - N / 2);
  const sig = [];
  for (let i = 0; i < N; i++) {
    const s = win[lo + i];
    sig.push(s ? Math.hypot(s.accel_x_g, s.accel_y_g) : 0);
  }
  let sum = 0;
  for (let i = 0; i < N; i++) sum += sig[i];
  const mean = sum / N;
  const re = new Array(N);
  for (let i = 0; i < N; i++) re[i] = sig[i] - mean;
  const mag = fft(re);
  const mmax = Math.max(_arrMax(mag, 0), 1e-6);
  let pi = 1, pm = 0;
  for (let i = 1; i < mag.length; i++) if (mag[i] > pm) { pm = mag[i]; pi = i; }
  const fmax = CFG.RATE / 2;
  const domF = (pi / mag.length * fmax).toFixed(1);
  _memoDataWin = win;
  _memoDataCap = a;
  _memoFftRes = { N, mag, mmax, pi, domF, fmax };
  return _memoFftRes;
}

function drawSpectrum() {
  const cv = $("fftCv");
  if (!cv) return;
  const a = RS.captured;
  const { c, w, h } = fit(cv);
  const pad = { l: 46, r: 16, t: 22, b: 26 };
  if (!a) {
    grid(c, w, h, pad, 0, 1, [0, 0.5, 1], "f [Hz]");
    if ($("fftMeta")) $("fftMeta").textContent = "—";
    return;
  }
  const win = RS.eventWin;
  const { N, mag, mmax, pi, domF, fmax } = _getMemoFft(a, win);
  const fftKey = `${_themeCacheKey()}|${a.peakAt}|${win.length}`;

  const staticFft = getStaticLayer("fftCv", fftKey, w, h, (oc) => {
    grid(oc, w, h, pad, 0, 1, [0, 0.5, 1], null);

    oc.font = `11px ${THEME.fontMono}`;
    oc.textAlign = "center";
    for (let f = 0; f <= fmax; f += 10) {
      const x = pad.l + f / fmax * (w - pad.l - pad.r);
      oc.strokeStyle = THEME.grid;
      oc.beginPath(); oc.moveTo(x, pad.t); oc.lineTo(x, h - pad.b); oc.stroke();
      oc.fillStyle = THEME.text3;
      oc.fillText(f + " Hz", x, h - 6);
    }

    oc.fillStyle = THEME.alpha(THEME.seriesB, 0.14);
    oc.beginPath();
    oc.moveTo(pad.l, h - pad.b);
    mag.forEach((m, i) => {
      const x = pad.l + i / Math.max(1, mag.length - 1) * (w - pad.l - pad.r);
      const y = pad.t + (1 - m / mmax) * (h - pad.t - pad.b);
      oc.lineTo(x, y);
    });
    oc.lineTo(w - pad.r, h - pad.b);
    oc.closePath();
    oc.fill();

    oc.strokeStyle = THEME.seriesB;
    oc.lineWidth = 2;
    oc.beginPath();
    mag.forEach((m, i) => {
      const x = pad.l + i / Math.max(1, mag.length - 1) * (w - pad.l - pad.r);
      const y = pad.t + (1 - m / mmax) * (h - pad.t - pad.b);
      i ? oc.lineTo(x, y) : oc.moveTo(x, y);
    });
    oc.stroke();

    const domX = pad.l + pi / Math.max(1, mag.length - 1) * (w - pad.l - pad.r);
    oc.strokeStyle = THEME.seriesA;
    oc.setLineDash([3, 3]);
    oc.beginPath(); oc.moveTo(domX, pad.t); oc.lineTo(domX, h - pad.b); oc.stroke();
    oc.setLineDash([]);
    oc.fillStyle = THEME.seriesA;
    oc.textAlign = "left";
    oc.fillText(`Dominant ${domF} Hz`, Math.min(w - pad.r - 120, domX + 6), pad.t + 14);
  });

  c.clearRect(0, 0, w, h);
  c.drawImage(staticFft, 0, 0, w, h);

  const hv = (RS.scopeHover || {}).fftCv;
  if (hv) {
    const bi = Math.max(0, Math.min(mag.length - 1, Math.round(((hv.mx - pad.l) / Math.max(1, w - pad.l - pad.r)) * (mag.length - 1))));
    const freq = (bi / mag.length * fmax).toFixed(1);
    drawHoverCrosshair(c, w, h, pad, hv, [
      `f = ${freq} Hz`,
      `|A(f)| = ${(mag[bi] / mmax).toFixed(3)} norm`
    ]);
  }

  if ($("fftMeta")) $("fftMeta").textContent = `N=${N} · fs=100 Hz · dominant ≈ ${domF} Hz`;
}

function drawTimeline() {
  const cv = $("timelineCv");
  if (!cv) return;
  const { c, w, h } = fit(cv);
  c.clearRect(0, 0, w, h);

  const a = RS.captured;
  const win = RS.eventWin;
  const padL = 24, padR = 24;
  const barW = Math.max(40, w - padL - padR);
  const barY = Math.round(h * 0.36);
  const barH = 12;

  if (a && win && win.length > 1) {
    const t0 = win[0].timestamp_ms;
    const tPk = (win[a.peakIdx] || win[0]).timestamp_ms;
    const tEnd = win[win.length - 1].timestamp_ms;
    const totalMs = Math.max(1, tEnd - t0);
    const preMs = Math.max(0, tPk - t0);
    const postMs = Math.max(0, tEnd - tPk);
    const preFrac = Math.max(0.08, Math.min(0.92, preMs / totalMs));
    const t0X = padL + preFrac * barW;

    // Pre-trigger circular ring span
    c.fillStyle = THEME.alpha(THEME.seriesA, 0.28);
    c.strokeStyle = THEME.seriesA;
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(padL, barY, Math.max(4, t0X - padL), barH, [6, 0, 0, 6]);
    c.fill();
    c.stroke();

    // Post-trigger frozen capture span
    c.fillStyle = THEME.alpha(THEME.seriesC, 0.28);
    c.strokeStyle = THEME.seriesC;
    c.beginPath();
    c.roundRect(t0X, barY, Math.max(4, padL + barW - t0X), barH, [0, 6, 6, 0]);
    c.fill();
    c.stroke();

    // T=0 trigger marker & dedicated top label tier
    c.strokeStyle = THEME.severitySevere;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(t0X, barY - 12);
    c.lineTo(t0X, barY + barH + 10);
    c.stroke();

    c.fillStyle = THEME.severitySevere;
    c.font = `600 11px ${THEME.fontMono}`;
    c.textAlign = "center";
    c.fillText(`T=0 · ${(tPk / 1000).toFixed(2)} s`, Math.max(padL + 54, Math.min(w - padR - 54, t0X)), barY - 18);

    // Phase sample counts & timestamps cleanly separated below bar
    c.font = `11px ${THEME.fontMono}`;
    c.fillStyle = THEME.text2;
    c.textAlign = "left";
    c.fillText(`Pre ${a.peakIdx} smp`, padL, barY + barH + 22);
    c.fillStyle = THEME.text3;
    c.fillText(`-${(preMs / 1000).toFixed(2)} s`, padL, barY + barH + 38);

    c.fillStyle = THEME.text2;
    c.textAlign = "right";
    c.fillText(`Post ${win.length - a.peakIdx} smp`, padL + barW, barY + barH + 22);
    c.fillStyle = THEME.text3;
    c.fillText(`+${(postMs / 1000).toFixed(2)} s`, padL + barW, barY + barH + 38);

    // Bottom summary strip: pulse width, sample count, seal state
    const sealTxt = RS.tampered ? "Tampered" : "Sealed";
    c.fillStyle = RS.tampered ? THEME.severitySevere : THEME.seriesC;
    c.textAlign = "center";
    c.fillText(`${a.durMs} ms pulse · ${win.length} @ 100 Hz · ${sealTxt}`, w / 2, Math.min(h - 10, barY + barH + 60));
    return;
  }

  // Standby or CSV trip-log timeline
  const isCsv = !!(RS.profileData && RS.sourceFileType === "csv");
  c.fillStyle = THEME.alpha(isCsv ? THEME.seriesA : THEME.grid, 0.35);
  c.strokeStyle = isCsv ? THEME.seriesA : THEME.borderStrong;
  c.lineWidth = 1;
  c.beginPath();
  c.roundRect(padL, barY, barW, barH, 6);
  c.fill();
  c.stroke();

  c.font = `11px ${THEME.fontMono}`;
  c.fillStyle = THEME.text2;
  c.textAlign = "center";
  if (isCsv) {
    c.fillText(`Trip log · ${RS.profileData.rows.length} rows · ${RS.profileData.durationFormatted}`, w / 2, barY - 14);
    c.fillStyle = THEME.text3;
    c.fillText("Monitoring mode (no W25Q128 impact freeze)", w / 2, barY + barH + 22);
  } else {
    c.fillText("Boot · Standby ring buffer awaiting trigger", w / 2, barY - 14);
    c.fillStyle = THEME.text3;
    c.fillText("Open a .json crash dump to inspect pre/post trigger timings", w / 2, barY + barH + 22);
  }
}

function drawSequence() {
  const cv = $("seqCv");
  if (!cv) return;
  const a = RS.captured, win = RS.eventWin;
  const { c, w, h } = fit(cv);
  c.clearRect(0, 0, w, h);
  if (!a || !win) {
    c.fillStyle = THEME.text3;
    c.font = `11px ${THEME.fontMono}`;
    c.textAlign = "center";
    c.fillText(RS.sourceFileType === "csv" ? "Trip log profile active" : "No event captured", w / 2, h / 2);
    if ($("seqMeta")) $("seqMeta").textContent = "—";
    return;
  }
  const pki = a.peakIdx;
  const frames = [
    { off: -45, crush: 0.0, lbl: "Approach" },
    { off: -6,  crush: 0.2, lbl: "Contact" },
    { off: 2,   crush: 0.7, lbl: "Peak crush" },
    { off: 16,  crush: 0.95, lbl: "Max deform" },
    { off: 55,  crush: 1.0, lbl: "Rest" }
  ];
  const cw = w / frames.length;
  const dirMap = { front: [0, -1], rear: [0, 1], left: [-1, 0], right: [1, 0] };
  const baseSample = win[Math.max(0, pki - 45)] || win[0];
  const baseHeading = baseSample.heading_deg;
  const topPad = 24;
  const botPad = 30;
  const innerH = Math.max(60, h - topPad - botPad);

  frames.forEach((f, i) => {
    const idx = Math.max(0, Math.min(win.length - 1, pki + f.off));
    const s = win[idx];
    const cxp = cw * i + cw / 2;
    const cyp = topPad + innerH * 0.52;
    const Lp = Math.min(cw * 0.48, innerH * 0.45);

    const isContact = f.off >= -6;
    const isPost = f.off >= 0;

    if (i > 0) {
      c.strokeStyle = THEME.grid;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(cw * i, 12);
      c.lineTo(cw * i, h - 18);
      c.stroke();
    }

    let dHeading = (s.heading_deg - baseHeading);
    dHeading = ((dHeading + 540) % 360) - 180;
    const screenAng = -Math.PI / 2 + (dHeading * Math.PI / 180);

    let latShiftM = 0;
    if (s.xm != null && baseSample.xm != null) {
      const dx = s.xm - baseSample.xm;
      const dy = s.ym - baseSample.ym;
      const rad = baseHeading * Math.PI / 180;
      latShiftM = dx * Math.cos(rad) - dy * Math.sin(rad);
    }
    const maxShiftPx = cw * 0.16;
    const shiftPx = Math.max(-maxShiftPx, Math.min(maxShiftPx, latShiftM * 3.5));

    drawCarTopdown(
      c, cxp + shiftPx, cyp, Lp, screenAng, isPost,
      isPost ? a.axis : null, a.rollover && isPost, f.crush, s.roll_deg
    );

    if (isContact && f.off <= 16) {
      const [ex, ey] = dirMap[a.axis] || [0, -1];
      const ax0 = cxp + shiftPx + ex * Lp * 0.90;
      const ay0 = Math.max(topPad + 2, Math.min(h - botPad - 2, cyp + ey * Lp * 0.90));
      const ax1 = cxp + shiftPx + ex * Lp * 0.34;
      const ay1 = Math.max(topPad + 2, Math.min(h - botPad - 2, cyp + ey * Lp * 0.34));
      drawArrow(c, ax0, ay0, ax1, ay1, THEME.severitySevere);
    }

    c.fillStyle = THEME.text2;
    c.font = `500 11px ${THEME.fontUi}`;
    c.textAlign = "center";
    c.fillText(f.lbl, cxp, 16);

    const dt = f.off * CFG.DT * 1000;
    c.font = `11px ${THEME.fontMono}`;
    c.fillStyle = THEME.text3;
    c.fillText((dt >= 0 ? "+" : "") + dt.toFixed(0) + " ms", cxp, h - 18);
    c.fillStyle = THEME.text1;
    c.fillText(s.speed_kmph.toFixed(0) + " km/h", cxp, h - 4);
  });

  if ($("seqMeta")) $("seqMeta").textContent = `${a.dir} · Peak ${Number(a.peakG).toFixed(1)} g · HIC ${a.hic}`;
}

function drawScrubSparkline() {
  const cv = $("scrubTrackCv");
  if (!cv) return;
  const win = RS.eventWin;
  if (!win || win.length < 2) {
    clearCv("scrubTrackCv");
    return;
  }
  const { c, w, h } = fit(cv);
  if (w < 8 || h < 8) return;

  const n = win.length;
  const pki = RS.captured ? Math.max(0, Math.min(n - 1, RS.captured.peakIdx)) : 0;
  const ix = (pki / (n - 1)) * w;

  c.fillStyle = THEME.alpha(THEME.seriesA, 0.08);
  c.fillRect(0, 0, ix, h);
  c.fillStyle = THEME.alpha(THEME.severitySevere, 0.08);
  c.fillRect(ix, 0, Math.max(0, w - ix), h);

  let maxG = 1;
  for (let i = 0; i < n; i++) {
    const g = Math.hypot(win[i].accel_x_g || 0, win[i].accel_y_g || 0);
    if (g > maxG) maxG = g;
  }

  const step = Math.max(1, Math.floor(n / Math.max(40, w * 0.75)));
  const barW = Math.max(1, Math.ceil((w / n) * step));
  for (let i = 0; i < n; i += step) {
    let peakSlice = 0;
    for (let j = i; j < Math.min(n, i + step); j++) {
      const g = Math.hypot(win[j].accel_x_g || 0, win[j].accel_y_g || 0);
      if (g > peakSlice) peakSlice = g;
    }
    const frac = Math.min(1, peakSlice / Math.max(2, maxG));
    const bh = Math.max(2, frac * (h - 6));
    const x = (i / (n - 1)) * (w - barW);
    c.fillStyle = peakSlice >= 10
      ? THEME.alpha(THEME.severitySevere, 0.85)
      : peakSlice >= 4
      ? THEME.alpha(THEME.severityModerate, 0.75)
      : THEME.alpha(THEME.seriesC, 0.55);
    c.fillRect(x, h - bh, barW, bh);
  }

  c.save();
  c.strokeStyle = THEME.severitySevere;
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(ix, 0);
  c.lineTo(ix, h);
  c.stroke();
  c.fillStyle = THEME.severitySevere;
  c.beginPath();
  c.moveTo(ix - 4, 0);
  c.lineTo(ix + 4, 0);
  c.lineTo(ix, 5);
  c.closePath();
  c.fill();
  c.restore();
}

function renderDriverProfileChart(profileData) {
  const cv = $("driverProfileChart");
  if (!cv) return;

  destroyDriverProfileChart();

  if (!profileData || !profileData.rows || !profileData.rows.length) {
    clearCv("driverProfileChart");
    return;
  }

  const rows = profileData.rows;
  const step = Math.max(1, Math.floor(rows.length / 1000));
  const sampled = [];
  for (let i = 0; i < rows.length; i += step) {
    sampled.push(rows[i]);
  }
  if (sampled[sampled.length - 1] !== rows[rows.length - 1]) {
    sampled.push(rows[rows.length - 1]);
  }

  const labels = sampled.map(r => formatDuration(r.tSeconds));
  const speeds = sampled.map(r => r.speed);
  const throttles = sampled.map(r => r.throttle);
  const brakes = sampled.map(r => (r.brake ? 100 : 0));

  if (typeof window.Chart !== "undefined") {
    try {
      const ctx = cv.getContext("2d");
      _driverProfileChartInstance = new Chart(ctx, {
        type: "line",
        data: {
          labels,
          datasets: [
            {
              label: "Speed (km/h)",
              data: speeds,
              borderColor: THEME.seriesA,
              backgroundColor: THEME.alpha(THEME.seriesA, 0.10),
              fill: true,
              borderWidth: 2,
              pointRadius: 0,
              pointHoverRadius: 4,
              tension: 0.2,
              yAxisID: "y"
            },
            {
              label: "Throttle (%)",
              data: throttles,
              borderColor: THEME.seriesB,
              borderWidth: 1.2,
              borderDash: [3, 3],
              fill: false,
              pointRadius: 0,
              tension: 0.2,
              yAxisID: "y1"
            },
            {
              label: "Brake active",
              data: brakes,
              borderColor: THEME.severitySevere,
              backgroundColor: THEME.alpha(THEME.severitySevere, 0.14),
              fill: true,
              borderWidth: 1,
              pointRadius: 0,
              stepped: true,
              yAxisID: "y1"
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: {
              display: true,
              position: "top",
              align: "end",
              labels: {
                boxWidth: 12,
                boxHeight: 2,
                color: THEME.text2,
                font: { family: THEME.fontMono, size: 11 }
              }
            },
            tooltip: {
              backgroundColor: THEME.surfaceRaised,
              titleColor: THEME.text1,
              bodyColor: THEME.text2,
              borderColor: THEME.borderStrong,
              borderWidth: 1,
              padding: 10,
              titleFont: { family: THEME.fontMono, size: 11 },
              bodyFont: { family: THEME.fontMono, size: 11 }
            }
          },
          scales: {
            x: {
              grid: { color: THEME.grid },
              ticks: {
                color: THEME.text3,
                font: { family: THEME.fontMono, size: 11 },
                maxTicksLimit: 10
              }
            },
            y: {
              type: "linear",
              display: true,
              position: "left",
              title: {
                display: true,
                text: "Speed (km/h)",
                color: THEME.text3,
                font: { family: THEME.fontMono, size: 11 }
              },
              grid: { color: THEME.grid },
              ticks: {
                color: THEME.text3,
                font: { family: THEME.fontMono, size: 11 }
              },
              min: 0
            },
            y1: {
              type: "linear",
              display: true,
              position: "right",
              title: {
                display: true,
                text: "Pedals (%)",
                color: THEME.text3,
                font: { family: THEME.fontMono, size: 11 }
              },
              min: 0,
              max: 100,
              grid: { drawOnChartArea: false },
              ticks: {
                color: THEME.text3,
                font: { family: THEME.fontMono, size: 11 }
              }
            }
          }
        }
      });
    } catch (_) {
      _driverProfileChartInstance = null;
      renderDriverProfileCanvasFallback(sampled, profileData);
    }
  } else {
    renderDriverProfileCanvasFallback(sampled, profileData);
  }
}

function renderDriverProfileCanvasFallback(sampled, profileData) {
  const cv = $("driverProfileChart");
  if (!cv || !sampled.length) return;
  const { c, w, h } = fit(cv);
  c.clearRect(0, 0, w, h);

  const pad = { l: 48, r: 44, t: 24, b: 28 };
  const maxSpd = Math.max(40, profileData.topSpeed * 1.15);
  grid(c, w, h, pad, 0, maxSpd, [0, Math.round(maxSpd / 3), Math.round(2 * maxSpd / 3), Math.round(maxSpd)], null);

  const spanX = Math.max(1, sampled.length - 1);
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;

  // Right axis ticks for pedals (0..100%)
  c.font = `11px ${THEME.fontMono}`;
  c.fillStyle = THEME.seriesB;
  c.textAlign = "left";
  for (const pct of [0, 50, 100]) {
    const y = pad.t + (1 - pct / 100) * plotH;
    c.fillText(`${pct}%`, w - pad.r + 6, y + 4);
  }

  // Bottom time ticks
  const tTicks = Math.max(3, Math.min(7, Math.floor(plotW / 80)));
  c.fillStyle = THEME.text3;
  c.textAlign = "center";
  for (let t = 0; t <= tTicks; t++) {
    const si = Math.min(sampled.length - 1, Math.round((t / tTicks) * (sampled.length - 1)));
    const x = pad.l + (si / spanX) * plotW;
    c.fillText(formatDuration(sampled[si].tSeconds), Math.max(pad.l + 18, Math.min(w - pad.r - 18, x)), h - 6);
  }

  // Brake active band (stepped)
  c.fillStyle = THEME.alpha(THEME.severitySevere, 0.16);
  const barW = Math.max(2, plotW / sampled.length);
  for (let i = 0; i < sampled.length; i++) {
    if (!sampled[i].brake) continue;
    const x = pad.l + (i / spanX) * plotW;
    c.fillRect(x, pad.t, barW, plotH);
  }

  // Throttle % trace (dashed)
  c.strokeStyle = THEME.seriesB;
  c.lineWidth = 1.2;
  c.setLineDash([3, 3]);
  c.beginPath();
  for (let i = 0; i < sampled.length; i++) {
    const x = pad.l + (i / spanX) * plotW;
    const y = pad.t + (1 - (sampled[i].throttle || 0) / 100) * plotH;
    i ? c.lineTo(x, y) : c.moveTo(x, y);
  }
  c.stroke();
  c.setLineDash([]);

  // Speed area + stroke
  c.fillStyle = THEME.alpha(THEME.seriesA, 0.10);
  c.beginPath();
  c.moveTo(pad.l, h - pad.b);
  sampled.forEach((d, i) => {
    const x = pad.l + (i / spanX) * plotW;
    const y = pad.t + (1 - d.speed / maxSpd) * plotH;
    c.lineTo(x, y);
  });
  c.lineTo(pad.l + plotW, h - pad.b);
  c.closePath();
  c.fill();

  c.strokeStyle = THEME.seriesA;
  c.lineWidth = 2;
  c.beginPath();
  sampled.forEach((d, i) => {
    const x = pad.l + (i / spanX) * plotW;
    const y = pad.t + (1 - d.speed / maxSpd) * plotH;
    i ? c.lineTo(x, y) : c.moveTo(x, y);
  });
  c.stroke();

  if (profileData.harshEvents && profileData.harshEvents.length) {
    profileData.harshEvents.forEach(ev => {
      let closestIdx = 0;
      let minDiff = Infinity;
      sampled.forEach((s, idx) => {
        const diff = Math.abs(s.tSeconds - ev.tSeconds);
        if (diff < minDiff) { minDiff = diff; closestIdx = idx; }
      });
      const x = pad.l + (closestIdx / spanX) * plotW;
      const y = pad.t + (1 - sampled[closestIdx].speed / maxSpd) * plotH;
      const col = (ev.type === "brake" || ev.type === "crash") ? THEME.severitySevere : THEME.severityModerate;

      c.fillStyle = col;
      c.beginPath();
      c.arc(x, y, 4, 0, 2 * Math.PI);
      c.fill();
    });
  }

  c.font = `11px ${THEME.fontMono}`;
  c.textAlign = "left";
  c.fillStyle = THEME.seriesA; c.fillText("Speed (km/h)", pad.l + 8, 16);
  c.fillStyle = THEME.seriesB; c.fillText("Throttle (%)", pad.l + 108, 16);
  c.fillStyle = THEME.severitySevere; c.fillText("Brake / Harsh", pad.l + 206, 16);
}

function updateChartAriaLabels() {
  const a = RS.captured;
  const win = RS.eventWin;
  const setLabel = (id, label) => {
    const el = $(id);
    if (el) {
      el.setAttribute("role", "img");
      el.setAttribute("aria-label", label);
    }
  };

  if (a && win && win.length) {
    const spanS = ((win[win.length - 1].timestamp_ms - win[0].timestamp_ms) / 1000).toFixed(1);
    const pkStr = Number(a.peakG).toFixed(1);
    setLabel("heroPulseCv", `Resultant acceleration pulse over ${spanS} seconds; peak ${pkStr} g at T=0.`);
    setLabel("ovTrajCv", `2D vehicle trajectory path over ${spanS} seconds with start, impact at T=0, and rest positions.`);
    setLabel("velScope", `Speed and steering angle scope; entry speed ${a.speed} km/h.`);
    setLabel("pulseCv", `Crash pulse deceleration wave; peak ${pkStr} g, delta-v ${a.dv} km/h.`);
    setLabel("pulseVel", `Integrated vehicle velocity during impact pulse; delta-v ${a.dv} km/h.`);
    setLabel("hicCv", `Head resultant acceleration curve; HIC36 ${a.hic}.`);
    setLabel("dvCv", `Delta-v polar vector at PDOF ${a.pdof} degrees, magnitude ${a.dv} km/h.`);
    setLabel("fftCv", `256-point FFT acceleration frequency spectrum.`);
    setLabel("reconCv", `Top-down spatial crash reconstruction view; ${RS.hasForzaWorldCoords ? "Forza coordinates" : "planar dead-reckoning"}.`);
    setLabel("trajCv", `Spatial vehicle trajectory plot with start and impact points marked.`);
    setLabel("timelineCv", `Seven-step flash acquisition pipeline timeline; ${RS.tampered ? "tampered" : "sealed"}.`);
    setLabel("seqCv", `Five-frame crash sequence strip from approach to rest posture.`);
  } else {
    setLabel("heroPulseCv", "Impact pulse chart awaiting a crash dump.");
    setLabel("ovTrajCv", "2D spatial trajectory preview awaiting telemetry.");
    setLabel("velScope", "Speed and steering chart awaiting telemetry.");
    setLabel("pulseCv", "Crash pulse chart awaiting a crash dump.");
    setLabel("pulseVel", "Velocity curve awaiting a crash dump.");
    setLabel("hicCv", "Head injury criterion chart awaiting a crash dump.");
    setLabel("dvCv", "Delta-v polar diagram awaiting a crash dump.");
    setLabel("fftCv", "Frequency spectrum chart awaiting a crash dump.");
    setLabel("reconCv", "Spatial reconstruction map awaiting a crash dump.");
    setLabel("trajCv", "Trajectory plot awaiting a crash dump.");
    setLabel("timelineCv", "Acquisition timeline in boot state.");
    setLabel("seqCv", "Crash sequence strip awaiting a crash dump.");
  }

  if (RS.profileData) {
    setLabel("driverProfileChart", `Trip speed and pedal profile over ${RS.profileData.durationFormatted}; driver risk score ${RS.profileData.riskScore} of 100.`);
  } else {
    setLabel("driverProfileChart", "Driver profile chart awaiting a CSV trip log.");
  }
}

function initChartObservers() {
  if (typeof ResizeObserver === "undefined") return;
  let rafScheduled = false;
  const lastSizes = new WeakMap();

  const scheduleVisibleRedraw = (entries) => {
    let changed = false;
    if (Array.isArray(entries)) {
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const el = entry.target;
        const cw = Math.round(entry.contentRect.width);
        const ch = Math.round(entry.contentRect.height);
        if (cw <= 0 || ch <= 0) continue;
        const prev = lastSizes.get(el);
        if (prev && prev.w === cw && prev.h === ch) continue;
        lastSizes.set(el, { w: cw, h: ch });
        changed = true;
        const canvases = el.querySelectorAll("canvas");
        for (let j = 0; j < canvases.length; j++) {
          const cached = _canvasRectCache.get(canvases[j]);
          if (cached) cached.dirty = true;
        }
      }
    } else {
      changed = true;
    }
    if (!changed || rafScheduled) return;
    rafScheduled = true;
    requestAnimationFrame(() => {
      rafScheduled = false;
      const dockCanvas = $("scrubTrackCv");
      if (dockCanvas && dockCanvas.offsetWidth > 0 && RS.eventWin && RS.eventWin.length > 1) {
        drawScrubSparkline();
      }
      const activePanel = document.querySelector("#views .view.on");
      if (!activePanel || activePanel.offsetWidth === 0 || activePanel.offsetHeight === 0) return;
      if (typeof refreshView === "function") {
        refreshView(RS.eventWin ? RS.eventWin[RS.replayIdx != null ? RS.replayIdx : 0] : makeBlank());
      }
    });
  };

  const ro = new ResizeObserver(scheduleVisibleRedraw);
  document.querySelectorAll(".chart-frame, .hero-trace-wrap").forEach(el => ro.observe(el));
  const dockEl = $("scrubTrackCv");
  if (dockEl && dockEl.parentElement) ro.observe(dockEl.parentElement);
}
