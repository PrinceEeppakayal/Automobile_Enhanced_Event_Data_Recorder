"use strict";
// ===========================================================================
//  eEDR Spatial Views — Forza Horizon 4 Map Engine, Reconstruction & Trajectory
// ===========================================================================

function _reconMin(arr) {
  if (!arr || !arr.length) return 0;
  let m = arr[0];
  for (let i = 1; i < arr.length; i++) if (arr[i] < m) m = arr[i];
  return m;
}

function _reconMax(arr) {
  if (!arr || !arr.length) return 0;
  let m = arr[0];
  for (let i = 1; i < arr.length; i++) if (arr[i] > m) m = arr[i];
  return m;
}

function drawMetricGrid(c, w, h, cx, cy, mppx, sx, sy) {
  const step = niceStep(mppx * 80);
  c.strokeStyle = THEME.alpha(THEME.text1, THEME.isLight ? 0.12 : 0.08);
  c.font = `11px ${THEME.fontMono}`;
  c.lineWidth = 1;

  const drawTickPill = (lbl, tx, ty) => {
    const tw = c.measureText(lbl).width;
    c.save();
    c.fillStyle = THEME.glassSurface;
    c.beginPath();
    c.roundRect(tx - 4, ty - 11, tw + 8, 15, 3);
    c.fill();
    c.fillStyle = THEME.text1;
    c.textAlign = "left";
    c.fillText(lbl, tx, ty);
    c.restore();
  };

  const gx0 = Math.ceil((cx - w / 2 * mppx) / step) * step;
  const gx1 = cx + w / 2 * mppx;
  for (let g = gx0; g <= gx1; g += step) {
    const px = sx(g);
    c.beginPath(); c.moveTo(px, 0); c.lineTo(px, h); c.stroke();
    if (px < w - 160 && px > 48) {
      drawTickPill(g.toFixed(0) + "m", px + 4, h - 7);
    }
  }
  const gy0 = Math.ceil((cy - h / 2 * mppx) / step) * step;
  const gy1 = cy + h / 2 * mppx;
  for (let g = gy0; g <= gy1; g += step) {
    const py = sy(g);
    c.beginPath(); c.moveTo(0, py); c.lineTo(w, py); c.stroke();
    if (py > 142 && py < h - 26) {
      drawTickPill(g.toFixed(0) + "m", 6, py - 4);
    }
  }
  return step;
}

function drawVectorFh4Map(c, sx, sy, mppx, bounds) {
  const toScreen = (u, v) => {
    const [wx, wz] = uvToWorld(u, v, bounds);
    return [sx(wx), sy(wz)];
  };
  const strokePoly = (pts, close) => {
    c.beginPath();
    pts.forEach(([u, v], i) => {
      const [px, py] = toScreen(u, v);
      i ? c.lineTo(px, py) : c.moveTo(px, py);
    });
    if (close) c.closePath();
  };

  strokePoly(FH4_VECTOR_DATA.landmass, true);
  c.fillStyle = THEME.map.land;
  c.fill();
  c.strokeStyle = THEME.map.landStroke;
  c.lineWidth = Math.max(1.2, 20 / Math.max(1, mppx));
  c.stroke();

  for (const z of FH4_VECTOR_DATA.terrainZones) {
    strokePoly(z.pts, true);
    c.fillStyle = THEME.terrain[z.terrainKey] || THEME.surfaceRaised;
    c.fill();
  }

  for (const wp of FH4_VECTOR_DATA.waterPolygons) {
    strokePoly(wp, true);
    c.fillStyle = THEME.map.sea;
    c.fill();
    c.strokeStyle = THEME.map.waterStroke;
    c.lineWidth = 1.2;
    c.stroke();
  }

  for (const isl of FH4_VECTOR_DATA.islands) {
    strokePoly(isl, true);
    c.fillStyle = THEME.map.land;
    c.fill();
    c.strokeStyle = THEME.map.waterStroke;
    c.lineWidth = 0.8;
    c.stroke();
  }

  c.strokeStyle = THEME.map.river;
  c.lineWidth = Math.max(1.2, Math.min(4, 8 / Math.max(0.4, mppx)));
  c.lineCap = "round";
  for (const rv of FH4_VECTOR_DATA.rivers) {
    strokePoly(rv, false);
    c.stroke();
  }

  c.strokeStyle = THEME.map.dirt;
  c.lineWidth = Math.max(1, Math.min(3, 5 / Math.max(0.4, mppx)));
  c.setLineDash([4, 4]);
  for (const dr of FH4_VECTOR_DATA.dirtRoads) {
    strokePoly(dr, false);
    c.stroke();
  }
  c.setLineDash([]);

  strokePoly(FH4_VECTOR_DATA.airstrip, false);
  c.strokeStyle = THEME.airstrip;
  c.lineWidth = Math.max(3, Math.min(14, 24 / Math.max(0.4, mppx)));
  c.stroke();

  c.lineJoin = "round";
  c.lineCap = "round";
  c.strokeStyle = THEME.map.road;
  c.lineWidth = Math.max(1.4, Math.min(7, 10 / Math.max(0.3, mppx)));
  for (const rd of FH4_VECTOR_DATA.primaryRoads) {
    strokePoly(rd, false);
    c.stroke();
  }
  c.strokeStyle = THEME.map.roadCore;
  c.lineWidth = Math.max(0.8, Math.min(3.2, 4 / Math.max(0.3, mppx)));
  for (const rd of FH4_VECTOR_DATA.primaryRoads) {
    strokePoly(rd, false);
    c.stroke();
  }

  for (const mw of FH4_VECTOR_DATA.motorways) {
    strokePoly(mw, false);
    c.strokeStyle = THEME.motorwayCasing;
    c.lineWidth = Math.max(3.5, Math.min(14, 22 / Math.max(0.3, mppx)));
    c.stroke();

    c.strokeStyle = THEME.map.motorway;
    c.lineWidth = Math.max(1.6, Math.min(7, 11 / Math.max(0.3, mppx)));
    c.stroke();

    c.strokeStyle = THEME.motorwayCenter;
    c.lineWidth = Math.max(0.7, Math.min(2, 2.5 / Math.max(0.3, mppx)));
    c.stroke();
  }
  c.lineCap = "butt";
}

function drawFh4Landmarks(c, w, h, sx, sy, mppx, bounds) {
  const placedBoxes = [];
  const showTier2 = mppx < 6.5;
  c.font = `600 11px ${THEME.fontMono}`;

  for (const lm of FH4_VECTOR_DATA.landmarks) {
    if (lm.tier === 2 && !showTier2) continue;
    const [wx, wz] = uvToWorld(lm.u, lm.v, bounds);
    const px = sx(wx), py = sy(wz);
    if (px < -100 || px > w + 100 || py < -40 || py > h + 40) continue;

    const col = THEME.landmarks[lm.colKey] || THEME.seriesA;
    c.save();
    c.translate(px, py);
    c.rotate(Math.PI / 4);
    c.fillStyle = col;
    c.fillRect(-3.5, -3.5, 7, 7);
    c.strokeStyle = THEME.bg;
    c.lineWidth = 1;
    c.strokeRect(-3.5, -3.5, 7, 7);
    c.restore();

    const tw = c.measureText(lm.name).width;
    const bx = px + 9, by = py - 10, bw = tw + 12, bh = 20;

    if (bx < 316 && by < 136) continue;
    const overlaps = placedBoxes.some(b => !(bx + bw + 4 < b.x || bx > b.x + b.w + 4 || by + bh + 3 < b.y || by > b.y + b.h + 3));
    if (overlaps) continue;
    placedBoxes.push({ x: bx, y: by, w: bw, h: bh });

    c.fillStyle = THEME.glassSurface;
    c.strokeStyle = THEME.borderStrong;
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(bx, by, bw, bh, 4);
    c.fill();
    c.stroke();

    c.fillStyle = THEME.text1;
    c.textAlign = "left";
    c.fillText(lm.name, bx + 6, py + 4);
  }
}

function drawFh4Backdrop(c, w, h, cx, cy, mppx, sx, sy, opts) {
  const cal = RS.fh4Cal || FH4_DEFAULT_CAL;
  const bounds = getFh4MapBoundsWorld(cal);
  const showMap = opts.showMap !== false;
  const showGrid = opts.showGrid !== false;
  const showLandmarks = opts.showLandmarks !== false;

  c.fillStyle = showMap ? THEME.mapEmptyBg : THEME.splineEmptyBg;
  c.fillRect(0, 0, w, h);

  const img = RS.fh4MapImg;
  if (showMap && !cal.useVectorOnly && !img) {
    ensureFh4MapLoaded();
  }
  const rasterReady = !!(img && img.complete && img.naturalWidth > 0 && !cal.useVectorOnly);

  if (showMap) {
    if (rasterReady) {
      const visLeftX = cx - (w * 0.5) * mppx;
      const visRightX = cx + (w * 0.5) * mppx;
      const visTopZ = cy + (h * 0.5) * mppx;
      const visBottomZ = cy - (h * 0.5) * mppx;
      const clipLeftX = Math.max(bounds.leftX, visLeftX);
      const clipRightX = Math.min(bounds.rightX, visRightX);
      const clipBottomZ = Math.max(bounds.bottomZ, visBottomZ);
      const clipTopZ = Math.min(bounds.topZ, visTopZ);

      if (clipRightX > clipLeftX && clipTopZ > clipBottomZ) {
        const spanWX = (bounds.rightX - bounds.leftX) || 1;
        const spanWZ = (bounds.topZ - bounds.bottomZ) || 1;
        const srcX = ((clipLeftX - bounds.leftX) / spanWX) * img.width;
        const srcW = ((clipRightX - clipLeftX) / spanWX) * img.width;
        const srcY = ((bounds.topZ - clipTopZ) / spanWZ) * img.height;
        const srcH = ((clipTopZ - clipBottomZ) / spanWZ) * img.height;
        const dstX = sx(clipLeftX), dstY = sy(clipTopZ);
        const dstW = sx(clipRightX) - dstX, dstH = sy(clipBottomZ) - dstY;

        try {
          if (srcW > 0.01 && srcH > 0.01 && dstW > 0.5 && dstH > 0.5) {
            c.save();
            c.imageSmoothingEnabled = true;
            c.imageSmoothingQuality = "high";
            c.globalAlpha = Math.max(0.05, Math.min(1, cal.opacity));
            const effBright = THEME.isLight ? Math.min(1.15, cal.brightness + 0.35) : cal.brightness;
            const effSat = THEME.isLight ? 0.42 : 0.55;
            c.filter = `brightness(${effBright}) contrast(1.15) saturate(${effSat})`;
            c.drawImage(img, srcX, srcY, srcW, srcH, dstX, dstY, dstW, dstH);
            c.filter = "none";
            c.restore();

            const veilAlpha = THEME.isLight
              ? Math.max(0.28, 0.58 - cal.brightness * 0.25)
              : Math.max(0.08, 0.48 - cal.brightness * 0.35);
            c.fillStyle = THEME.alpha(THEME.bg, veilAlpha);
            c.fillRect(0, 0, w, h);
          }
        } catch (_) {
          drawVectorFh4Map(c, sx, sy, mppx, bounds);
        }
      }
    } else {
      drawVectorFh4Map(c, sx, sy, mppx, bounds);
    }
  }

  let step = niceStep(mppx * 80);
  if (showGrid) {
    step = drawMetricGrid(c, w, h, cx, cy, mppx, sx, sy);
  }
  if (showLandmarks) {
    drawFh4Landmarks(c, w, h, sx, sy, mppx, bounds);
  }
  return { step, rasterReady, bounds };
}

function buildDynamicRoadSpline(arr, anchorX, anchorZ) {
  const pts = [];
  let lastP = null;
  let lastDir = null;

  for (let i = 0; i < arr.length; i++) {
    const px = arr[i].xm + anchorX;
    const py = arr[i].ym + anchorZ;
    if (!lastP) {
      lastP = [px, py];
      pts.push(lastP);
      continue;
    }
    const dx = px - lastP[0], dy = py - lastP[1];
    const dist = Math.hypot(dx, dy);
    if (dist < 2.5) continue;

    const dirX = dx / dist, dirY = dy / dist;
    if (lastDir && (dirX * lastDir[0] + dirY * lastDir[1] < -0.25)) break;
    lastDir = [dirX, dirY];
    lastP = [px, py];
    pts.push(lastP);
  }

  if (pts.length < 2) {
    const hRad = (arr[0].heading_deg || 0) * Math.PI / 180;
    const fx = Math.sin(hRad), fy = Math.cos(hRad);
    const x0 = arr[0].xm + anchorX, y0 = arr[0].ym + anchorZ;
    return [[x0 - fx * 35, y0 - fy * 35], [x0, y0], [x0 + fx * 35, y0 + fy * 35]];
  }

  const sdx = pts[1][0] - pts[0][0], sdy = pts[1][1] - pts[0][1];
  const sl = Math.hypot(sdx, sdy) || 1;
  pts.unshift([pts[0][0] - (sdx / sl) * 32, pts[0][1] - (sdy / sl) * 32]);

  const n = pts.length;
  const edx = pts[n - 1][0] - pts[n - 2][0], edy = pts[n - 1][1] - pts[n - 2][1];
  const el = Math.hypot(edx, edy) || 1;
  pts.push([pts[n - 1][0] + (edx / el) * 36, pts[n - 1][1] + (edy / el) * 36]);

  let cur = pts;
  for (let pass = 0; pass < 2; pass++) {
    const next = [cur[0]];
    for (let i = 0; i < cur.length - 1; i++) {
      const a = cur[i], b = cur[i + 1];
      next.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
      next.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    next.push(cur[cur.length - 1]);
    cur = next;
  }
  return cur;
}

function drawDynamicRoadSpline(c, arr, sx, sy, mppx, anchorX, anchorZ) {
  const spine = buildDynamicRoadSpline(arr, anchorX, anchorZ);
  if (spine.length < 2) return;

  const leftSh = [], rightSh = [], leftEd = [], rightEd = [];
  for (let i = 0; i < spine.length; i++) {
    const p0 = spine[Math.max(0, i - 1)];
    const p1 = spine[Math.min(spine.length - 1, i + 1)];
    const tx = p1[0] - p0[0], ty = p1[1] - p0[1];
    const tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl, ny = tx / tl;

    leftSh.push([sx(spine[i][0] - nx * 6.2), sy(spine[i][1] - ny * 6.2)]);
    rightSh.push([sx(spine[i][0] + nx * 6.2), sy(spine[i][1] + ny * 6.2)]);
    leftEd.push([sx(spine[i][0] - nx * 4.5), sy(spine[i][1] - ny * 4.5)]);
    rightEd.push([sx(spine[i][0] + nx * 4.5), sy(spine[i][1] + ny * 4.5)]);
  }

  const fillRibbon = (L, R, fill) => {
    c.beginPath();
    L.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    for (let i = R.length - 1; i >= 0; i--) c.lineTo(R[i][0], R[i][1]);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  };

  fillRibbon(leftSh, rightSh, THEME.asphaltShoulder);
  fillRibbon(leftEd, rightEd, THEME.asphaltLane);

  const edgeLineW = Math.max(1.5, Math.min(4, 0.14 / mppx));
  const strokeStrip = (pts) => {
    c.beginPath();
    pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    c.stroke();
  };

  c.strokeStyle = THEME.roadEdge;
  c.lineWidth = edgeLineW;
  strokeStrip(leftEd);
  strokeStrip(rightEd);

  c.strokeStyle = THEME.severityModerate;
  c.setLineDash([10, 8]);
  c.beginPath();
  spine.forEach(([wx, wy], i) => {
    const px = sx(wx), py = sy(wy);
    i ? c.lineTo(px, py) : c.moveTo(px, py);
  });
  c.stroke();
  c.setLineDash([]);
}

function drawCanvasLabelPill(c, text, x, y, textColor, borderColor, maxW, maxH, anchorX) {
  c.save();
  c.font = `600 11px ${THEME.fontMono}`;
  c.textAlign = "left";
  const tw = c.measureText(text).width;
  const bw = tw + 12;
  const bh = 20;
  let bx = x;
  if (maxW && bx + bw + 8 > maxW) {
    if (anchorX != null && anchorX - 12 - bw >= 8) {
      bx = anchorX - 12 - bw;
    } else {
      bx = Math.max(8, maxW - bw - 8);
    }
  }
  bx = Math.max(8, bx);
  let by = y - 14;
  if (maxH) {
    by = Math.max(8, Math.min(maxH - bh - 8, by));
  }
  c.fillStyle = THEME.glassSurface;
  c.strokeStyle = borderColor || THEME.borderStrong;
  c.lineWidth = 1;
  c.beginPath();
  c.roundRect(bx, by, bw, bh, 4);
  c.fill();
  c.stroke();
  c.fillStyle = textColor || THEME.text1;
  c.fillText(text, bx + 6, by + 14);
  c.restore();
}

function drawTrajectory() {
  const cv = $("trajCv");
  if (!cv) return;
  const win = RS.eventWin || RS.raw;
  const { c, w, h } = fit(cv);
  c.clearRect(0, 0, w, h);
  const titleEl = $("trajTitle");
  if (!win || !win.length) {
    if (RS.sourceFileType === "csv") {
      if (titleEl) titleEl.textContent = "Spatial trajectory · Requires crash dump";
      if ($("trajMeta")) $("trajMeta").textContent = "CSV trip log active";
    } else {
      if (titleEl) titleEl.textContent = "GPS trajectory · WGS-84 · impact point marked";
      if ($("trajMeta")) $("trajMeta").textContent = "—";
    }
    return;
  }

  if (RS.hasForzaWorldCoords) {
    if (titleEl) titleEl.textContent = "FH4 world trajectory · Forza geospatial (X, Z) · impact point marked";

    const xs = win.map(s => s.xm), ys = win.map(s => s.ym);
    const xmin = _reconMin(xs), xmax = _reconMax(xs);
    const ymin = _reconMin(ys), ymax = _reconMax(ys);
    const cx = (xmin + xmax) * 0.5;
    const cy = (ymin + ymax) * 0.5;
    const pad = 54;
    const spanX = Math.max(xmax - xmin, 180);
    const spanY = Math.max(ymax - ymin, 180);
    const mppx = Math.max(spanX / Math.max(80, w - 2 * pad), spanY / Math.max(80, h - 2 * pad));

    const sx = x => w / 2 + (x - cx) / mppx;
    const sy = y => h / 2 - (y - cy) / mppx;

    const layers = RS.reconLayers || { map: true, landmarks: true, grid: true };
    drawFh4Backdrop(c, w, h, cx, cy, mppx, sx, sy, {
      showMap: layers.map,
      showGrid: layers.grid,
      showLandmarks: layers.landmarks
    });

    c.lineCap = "round";
    c.lineJoin = "round";
    c.strokeStyle = THEME.alpha(THEME.seriesA, 0.28);
    c.lineWidth = 5;
    c.beginPath();
    win.forEach((s, i) => {
      const x = sx(s.xm), y = sy(s.ym);
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    });
    c.stroke();

    c.strokeStyle = THEME.seriesA;
    c.lineWidth = 2.4;
    c.beginPath();
    win.forEach((s, i) => {
      const x = sx(s.xm), y = sy(s.ym);
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    });
    c.stroke();
    c.lineCap = "butt";

    const stX = sx(win[0].xm), stY = sy(win[0].ym);
    c.fillStyle = THEME.seriesC;
    c.beginPath(); c.arc(stX, stY, 5, 0, 2 * Math.PI); c.fill();
    drawCanvasLabelPill(c, `Start (${win[0].xm.toFixed(0)}m, ${win[0].ym.toFixed(0)}m)`, stX + 10, stY + 4, THEME.text1, THEME.seriesC, w, h, stX);

    let impCoords = "";
    if (RS.captured) {
      const s = win[Math.min(RS.captured.peakIdx, win.length - 1)];
      const x = sx(s.xm), y = sy(s.ym);
      c.strokeStyle = THEME.severitySevere;
      c.lineWidth = 2;
      c.beginPath(); c.arc(x, y, 8, 0, 2 * Math.PI); c.stroke();
      c.beginPath(); c.moveTo(x - 12, y); c.lineTo(x + 12, y); c.stroke();
      c.beginPath(); c.moveTo(x, y - 12); c.lineTo(x, y + 12); c.stroke();
      drawCanvasLabelPill(c, `Impact (${s.xm.toFixed(0)}m, ${s.ym.toFixed(0)}m)`, x + 12, y - 8, THEME.severitySevere, THEME.severitySevere, w, h, x);
      impCoords = ` · Impact X=${s.xm.toFixed(1)}m Z=${s.ym.toFixed(1)}m`;
    }

    if ($("trajMeta")) $("trajMeta").textContent = `${win.length} fixes · Start X=${win[0].xm.toFixed(1)}m Z=${win[0].ym.toFixed(1)}m${impCoords}`;
    return;
  }

  if (titleEl) titleEl.textContent = "GPS trajectory · WGS-84 · impact point marked";
  const lats = win.map(s => s.latitude), lons = win.map(s => s.longitude);
  const la0 = _reconMin(lats), la1 = _reconMax(lats), lo0 = _reconMin(lons), lo1 = _reconMax(lons);
  const pad = 42;
  const sx = v => pad + (v - lo0) / ((lo1 - lo0) || 1e-6) * (w - 2 * pad);
  const sy = v => h - pad - (v - la0) / ((la1 - la0) || 1e-6) * (h - 2 * pad);

  c.strokeStyle = THEME.grid;
  c.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const x = pad + i / 4 * (w - 2 * pad), y = pad + i / 4 * (h - 2 * pad);
    c.beginPath(); c.moveTo(x, pad); c.lineTo(x, h - pad); c.stroke();
    c.beginPath(); c.moveTo(pad, y); c.lineTo(w - pad, y); c.stroke();
  }

  c.strokeStyle = THEME.seriesA;
  c.lineWidth = 2;
  c.beginPath();
  win.forEach((s, i) => {
    const x = sx(s.longitude), y = sy(s.latitude);
    i ? c.lineTo(x, y) : c.moveTo(x, y);
  });
  c.stroke();

  c.fillStyle = THEME.seriesC;
  c.beginPath();
  c.arc(sx(win[0].longitude), sy(win[0].latitude), 5, 0, 2 * Math.PI);
  c.fill();
  const stX0 = sx(win[0].longitude), stY0 = sy(win[0].latitude);
  drawCanvasLabelPill(c, "Start", stX0 + 8, stY0 + 4, THEME.text1, THEME.seriesC, w, h, stX0);

  if (RS.captured) {
    const s = win[Math.min(RS.captured.peakIdx, win.length - 1)];
    const x = sx(s.longitude), y = sy(s.latitude);
    c.strokeStyle = THEME.severitySevere;
    c.lineWidth = 2;
    c.beginPath(); c.arc(x, y, 7, 0, 2 * Math.PI); c.stroke();
    c.beginPath(); c.moveTo(x - 10, y); c.lineTo(x + 10, y); c.stroke();
    c.beginPath(); c.moveTo(x, y - 10); c.lineTo(x, y + 10); c.stroke();
    drawCanvasLabelPill(c, "Impact", x + 10, y - 6, THEME.severitySevere, THEME.severitySevere, w, h, x);
  }
  if ($("trajMeta")) $("trajMeta").textContent = `${win.length} fixes · ${win[0].latitude.toFixed(4)}, ${win[0].longitude.toFixed(4)}`;
}

function drawReconNorthAndScale(c, w, h, mppx, step) {
  const sbpx = step / mppx, x0 = w - 24 - sbpx, yb = h - 24;
  const label = step >= 1000 ? (step / 1000).toFixed(step % 1000 === 0 ? 0 : 1) + " km" : step + " m";
  c.save();
  c.fillStyle = THEME.glassSurface;
  c.strokeStyle = THEME.glassBorder;
  c.lineWidth = 1;
  c.beginPath();
  c.roundRect(x0 - 8, yb - 24, sbpx + 16, 32, 6);
  c.fill();
  c.stroke();

  c.strokeStyle = THEME.text1;
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(x0, yb); c.lineTo(x0 + sbpx, yb);
  c.moveTo(x0, yb - 4); c.lineTo(x0, yb + 4);
  c.moveTo(x0 + sbpx, yb - 4); c.lineTo(x0 + sbpx, yb + 4);
  c.stroke();
  c.fillStyle = THEME.text1;
  c.font = `11px ${THEME.fontMono}`;
  c.textAlign = "center";
  c.fillText(label, x0 + sbpx / 2, yb - 8);

  const nx = w - 28, ny = 28;
  c.fillStyle = THEME.glassSurface;
  c.strokeStyle = THEME.glassBorder;
  c.lineWidth = 1;
  c.beginPath();
  c.roundRect(nx - 14, ny - 16, 28, 44, 6);
  c.fill();
  c.stroke();

  c.strokeStyle = THEME.text1;
  c.fillStyle = THEME.text1;
  c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(nx, ny + 8); c.lineTo(nx, ny - 8); c.stroke();
  c.beginPath(); c.moveTo(nx, ny - 8); c.lineTo(nx - 4, ny - 2); c.lineTo(nx + 4, ny - 2); c.closePath(); c.fill();
  c.font = `11px ${THEME.fontMono}`;
  c.textAlign = "center";
  c.fillText("N", nx, ny + 22);
  c.restore();
}

function ensureReconOverlays() {
  const host = $("reconPaneBody");
  if (!host) return { standby: null, empty: null };

  let standby = $("reconStandbyBanner");
  if (!standby) {
    standby = document.createElement("div");
    standby.id = "reconStandbyBanner";
    standby.className = "recon-standby-banner";
    standby.innerHTML = `
      <div class="recon-standby-title">FH4 geospatial engine ready</div>
      <div class="recon-standby-sub">Open a .json crash dump or drag map to explore.</div>
      <div class="recon-standby-actions">
        <button type="button" class="btn btn-primary" data-recon-action="open-file">Open file</button>
      </div>
    `;
    host.appendChild(standby);
    const btn = standby.querySelector('[data-recon-action="open-file"]');
    if (btn) btn.addEventListener("click", () => $("fileInput") && $("fileInput").click());
  }

  let empty = $("emptyReconOverlay");
  if (!empty) {
    empty = document.createElement("div");
    empty.id = "emptyReconOverlay";
    empty.className = "recon-empty-overlay";
    empty.innerHTML = `
      <div class="empty-msg">This view needs a .json crash dump.</div>
      <div class="empty-actions">
        <button type="button" class="btn btn-primary" data-recon-action="open-file">Open file</button>
        <button type="button" class="btn btn-secondary" data-recon-action="open-profile">Open Driver profile</button>
      </div>
    `;
    host.appendChild(empty);
    const openBtn = empty.querySelector('[data-recon-action="open-file"]');
    if (openBtn) openBtn.addEventListener("click", () => $("fileInput") && $("fileInput").click());
    const profBtn = empty.querySelector('[data-recon-action="open-profile"]');
    if (profBtn) profBtn.addEventListener("click", () => typeof selectTab === "function" && selectTab("driver_profile"));
  }
  return { standby, empty };
}

function syncReconEmptyState(state, mapMode) {
  const { standby, empty } = ensureReconOverlays();
  const legend = $("reconLegendPill");
  const showLogEmpty = state === "log";
  const showSplineEmpty = state === "none" && mapMode !== "fh4";
  const showStandbyFh4 = state === "none" && mapMode === "fh4";

  if (standby) standby.classList.toggle("show", showStandbyFh4);
  if (empty) {
    const showOverlay = showLogEmpty || showSplineEmpty;
    empty.classList.toggle("show", showOverlay);
    const msgEl = empty.querySelector(".empty-msg");
    const profBtn = empty.querySelector('[data-recon-action="open-profile"]');
    if (showLogEmpty) {
      if (msgEl) msgEl.textContent = "This view needs a .json crash dump.";
      if (profBtn) profBtn.style.display = "inline-flex";
    } else if (showSplineEmpty) {
      if (msgEl) msgEl.textContent = "Open a .json crash dump to run kinematic reconstruction.";
      if (profBtn) profBtn.style.display = "none";
    }
  }
  if (legend) legend.classList.toggle("is-hidden", showLogEmpty || showSplineEmpty);

  const overlayActive = showLogEmpty || showSplineEmpty;
  if (overlayActive && $("reconCalDrawer") && $("reconCalDrawer").classList.contains("open")) {
    $("reconCalDrawer").classList.remove("open");
    if ($("btnCalibrateMap")) $("btnCalibrateMap").classList.remove("cal-on");
  }
  ["btnToggleReconCam", "btnOverviewCam", "btnFreeCam", "btnLoadFh4Map", "btnCalibrateMap"].forEach(id => {
    if ($(id)) $(id).disabled = overlayActive;
  });
  if ($("reconMapMode")) $("reconMapMode").disabled = showLogEmpty;
}

function drawRecon() {
  const cv = $("reconCv");
  if (!cv) return;
  const arr = RS.eventWin || RS.raw;
  const { c, w, h } = fit(cv);
  c.clearRect(0, 0, w, h);

  const layers = RS.reconLayers || { map: true, landmarks: true, skids: true, vectors: true, grid: true };
  const mapMode = RS.reconMapMode || (RS.hasForzaWorldCoords ? "fh4" : "spline");
  const mode = RS.reconCamMode || "track";
  const useAnchor = !RS.hasForzaWorldCoords && mapMode === "fh4";
  const anchorX = useAnchor ? (RS.legacyAnchor ? RS.legacyAnchor.x : 0) : 0;
  const anchorZ = useAnchor ? (RS.legacyAnchor ? RS.legacyAnchor.z : 0) : 0;
  const state = RS.sourceFileType === "csv" ? "log" : (arr && arr.length >= 2) ? "crash" : "none";

  updateReconAnchorUI();
  syncReconEmptyState(state, mapMode);

  if (state === "log") {
    RS.reconLastView = null;
    if ($("reconMeta")) $("reconMeta").textContent = "CSV trip log active · Standby";
    return;
  }

  if (state === "none") {
    if (mapMode === "fh4") {
      const cal = RS.fh4Cal || FH4_DEFAULT_CAL;
      let cx, cy, mppx;
      if (mode === "free" && RS.reconCam) {
        cx = RS.reconCam.cx;
        cy = RS.reconCam.cy;
        mppx = Math.max(0.05, Math.min(35.0, RS.reconCam.mppx));
      } else {
        cx = (cal.worldMinX + cal.worldMaxX) * 0.5;
        cy = (cal.worldMinZ + cal.worldMaxZ) * 0.5;
        const spanX = cal.worldMaxX - cal.worldMinX;
        const spanZ = cal.worldMaxZ - cal.worldMinZ;
        mppx = Math.max(0.05, Math.min(35.0, Math.max(spanX / Math.max(120, w - 60), spanZ / Math.max(120, h - 60))));
      }
      RS.reconLastView = { cx, cy, mppx, w, h, anchorX, anchorZ };
      const sx = x => w / 2 + (x - cx) / mppx;
      const sy = y => h / 2 - (y - cy) / mppx;
      const info = drawFh4Backdrop(c, w, h, cx, cy, mppx, sx, sy, {
        showMap: layers.map,
        showGrid: layers.grid,
        showLandmarks: layers.landmarks
      });
      drawReconNorthAndScale(c, w, h, mppx, info.step);

      if ($("reconMeta")) $("reconMeta").textContent = `${info.rasterReady ? "FH4 raster" : "FH4 vector"} · 1px ≈ ${mppx.toFixed(2)}m · Standby`;
    } else {
      RS.reconLastView = null;
      c.fillStyle = THEME.splineEmptyBg;
      c.fillRect(0, 0, w, h);
      if ($("reconMeta")) $("reconMeta").textContent = "Spline · Standby";
    }
    return;
  }

  const cap = RS.captured;
  const upto = (RS.eventWin && RS.replayIdx != null) ? RS.replayIdx : (arr.length - 1);
  const cur = arr[Math.min(upto, arr.length - 1)];

  let cx, cy, mppx;
  if (mode === "track") {
    cx = cur.xm + anchorX;
    cy = cur.ym + anchorZ + 6.0;
    const spanY = 76.0;
    mppx = spanY / Math.max(120, h - 30);
  } else if (mode === "overview") {
    const xs = arr.map(s => (s.xm || 0) + anchorX);
    const ys = arr.map(s => (s.ym || 0) + anchorZ);
    const xmin = _reconMin(xs), xmax = _reconMax(xs), ymin = _reconMin(ys), ymax = _reconMax(ys);
    cx = (xmin + xmax) / 2;
    cy = (ymin + ymax) / 2;
    const pad = 56;
    const spanX = Math.max(xmax - xmin, 45), spanY = Math.max(ymax - ymin, 45);
    mppx = Math.max(0.05, Math.min(35.0, Math.max(spanX / Math.max(80, w - 2 * pad), spanY / Math.max(80, h - 2 * pad))));
  } else {
    if (!RS.reconCam) {
      RS.reconCam = { cx: cur.xm + anchorX, cy: cur.ym + anchorZ, mppx: 0.25 };
    }
    cx = RS.reconCam.cx;
    cy = RS.reconCam.cy;
    mppx = Math.max(0.05, Math.min(35.0, RS.reconCam.mppx));
  }

  RS.reconLastView = { cx, cy, mppx, w, h, anchorX, anchorZ };

  const sx = x => w / 2 + (x - cx) / mppx;
  const sy = y => h / 2 - (y - cy) / mppx;

  let step = niceStep(mppx * 80);
  let backdropTag = "Spline";

  if (mapMode === "fh4") {
    const info = drawFh4Backdrop(c, w, h, cx, cy, mppx, sx, sy, {
      showMap: layers.map,
      showGrid: layers.grid,
      showLandmarks: layers.landmarks
    });
    step = info.step;
    backdropTag = info.rasterReady ? "FH4 raster" : "FH4 vector";
  } else {
    c.fillStyle = THEME.splineEmptyBg;
    c.fillRect(0, 0, w, h);
    if (layers.grid) {
      step = drawMetricGrid(c, w, h, cx, cy, mppx, sx, sy);
    }
    if (layers.map) {
      drawDynamicRoadSpline(c, arr, sx, sy, mppx, anchorX, anchorZ);
    }
  }

  if (useAnchor) {
    const axp = sx(anchorX), ayp = sy(anchorZ);
    c.save();
    c.strokeStyle = THEME.severityModerate;
    c.fillStyle = THEME.alpha(THEME.severityModerate, 0.22);
    c.lineWidth = 1.6;
    c.beginPath(); c.arc(axp, ayp, 10, 0, 2 * Math.PI); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(axp - 14, ayp); c.lineTo(axp + 14, ayp); c.stroke();
    c.beginPath(); c.moveTo(axp, ayp - 14); c.lineTo(axp, ayp + 14); c.stroke();
    c.fillStyle = THEME.severityModerate;
    c.font = `600 11px ${THEME.fontMono}`;
    c.textAlign = "left";
    c.fillText("Anchor (drag)", axp + 14, ayp - 8);
    c.restore();
  }

  const hasCrash = cap && cap.isRealCrash;

  if (layers.skids) {
    c.lineWidth = Math.max(mppx < 0.8 ? 2.5 : 1.1, Math.min(5, 0.22 / mppx));
    c.lineCap = "round";
    for (let i = 1; i <= upto && i < arr.length; i++) {
      const s0 = arr[i - 1], s1 = arr[i];
      if (s1.skid > 0.12) {
        const headRad = s1.heading_deg * Math.PI / 180;
        const rgtE = Math.cos(headRad), rgtN = -Math.sin(headRad);
        const hw = 0.82;
        const alpha = Math.min(0.90, s1.skid * 0.95);
        c.strokeStyle = THEME.alpha(THEME.skidTint, alpha);

        c.beginPath();
        c.moveTo(sx(s0.xm + anchorX - hw * rgtE), sy(s0.ym + anchorZ - hw * rgtN));
        c.lineTo(sx(s1.xm + anchorX - hw * rgtE), sy(s1.ym + anchorZ - hw * rgtN));
        c.stroke();

        c.beginPath();
        c.moveTo(sx(s0.xm + anchorX + hw * rgtE), sy(s0.ym + anchorZ + hw * rgtN));
        c.lineTo(sx(s1.xm + anchorX + hw * rgtE), sy(s1.ym + anchorZ + hw * rgtN));
        c.stroke();
      }
    }
    c.lineCap = "butt";
  }

  c.lineWidth = Math.max(2, Math.min(4.5, 0.18 / mppx));
  c.lineCap = "round";
  for (let i = 1; i <= upto && i < arr.length; i++) {
    const a = arr[i - 1], b = arr[i];
    const spd = b.speed_kmph;
    c.strokeStyle = spd > 60 ? THEME.seriesA : spd > 25 ? THEME.seriesC : spd > 5 ? THEME.severityModerate : THEME.severitySevere;
    c.beginPath();
    c.moveTo(sx(a.xm + anchorX), sy(a.ym + anchorZ));
    c.lineTo(sx(b.xm + anchorX), sy(b.ym + anchorZ));
    c.stroke();
  }
  c.lineCap = "butt";

  let poiX = null, poiY = null;
  if (hasCrash && cap && upto >= cap.peakIdx) {
    const ip = arr[Math.min(cap.peakIdx, arr.length - 1)];
    poiX = sx(ip.xm + anchorX);
    poiY = sy(ip.ym + anchorZ);
  }

  c.font = `11px ${THEME.fontMono}`;
  c.textAlign = "left";
  for (let i = 0; i <= upto && i < arr.length; i += 100) {
    const p = arr[i];
    const bx = sx(p.xm + anchorX), by = sy(p.ym + anchorZ);
    c.fillStyle = THEME.borderStrong;
    c.beginPath(); c.arc(bx, by, 2.5, 0, 2 * Math.PI); c.fill();
    if (mppx < 0.45) {
      const nearPoi = poiX !== null && (Math.hypot(bx - poiX, by - poiY) < 48 || (bx >= poiX - 24 && bx <= poiX + 240 && by >= poiY - 36 && by <= poiY + 14));
      if (!nearPoi) {
        c.fillStyle = THEME.text2;
        c.fillText(`${(p.timestamp_ms / 1000).toFixed(0)}s`, bx + 7, by + 4);
      }
    }
  }

  if (poiX !== null) {
    const ip = arr[Math.min(cap.peakIdx, arr.length - 1)];
    const ix = poiX, iy = poiY;

    const rippleAge = Math.min(30, upto - cap.peakIdx);
    const r1 = 12 + rippleAge * 0.9;
    const r2 = 6 + rippleAge * 0.45;
    c.strokeStyle = THEME.alpha(THEME.severitySevere, Math.max(0, 0.65 - rippleAge * 0.02));
    c.lineWidth = 2;
    c.beginPath(); c.arc(ix, iy, r1, 0, 2 * Math.PI); c.stroke();
    c.beginPath(); c.arc(ix, iy, r2, 0, 2 * Math.PI); c.stroke();

    c.fillStyle = THEME.alpha(THEME.severityModerate, 0.78);
    for (let d = 0; d < 12; d++) {
      const dAng = d * 0.52 + 0.3;
      const dDist = (8 + ((d * 17) % 20)) * Math.min(1.5, 0.2 + rippleAge * 0.05);
      c.fillRect(ix + Math.cos(dAng) * dDist, iy + Math.sin(dAng) * dDist, 2.5, 2.5);
    }

    c.strokeStyle = THEME.severitySevere;
    c.lineWidth = 1.8;
    c.beginPath(); c.arc(ix, iy, 8, 0, 2 * Math.PI); c.stroke();
    c.beginPath(); c.moveTo(ix - 12, iy); c.lineTo(ix + 12, iy); c.stroke();
    c.beginPath(); c.moveTo(ix, iy - 12); c.lineTo(ix, iy + 12); c.stroke();

    drawCanvasLabelPill(c, `POI · t=${(ip.timestamp_ms / 1000).toFixed(2)}s · |a|=${cap.peakG}g · Δv=${cap.dv}km/h`, ix + 14, iy - 10, THEME.severitySevere, THEME.severitySevere, w, h, ix);
  }

  if (upto >= arr.length - 2) {
    const endP = arr[arr.length - 1];
    const ex = sx(endP.xm + anchorX), ey = sy(endP.ym + anchorZ);
    drawCanvasLabelPill(c, `Rest posture · v=${endP.speed_kmph.toFixed(0)} km/h`, ex + 18, ey + 14, THEME.text1, THEME.seriesA, w, h, ex);
  }

  const px = sx(cur.xm + anchorX), py = sy(cur.ym + anchorZ);
  const headRad = cur.heading_deg * Math.PI / 180;
  const fsx = Math.sin(headRad), fsy = -Math.cos(headRad);
  const ang = Math.atan2(fsy, fsx);
  const Lp = Math.max(mppx < 0.8 ? 34 : 18, 4.6 / mppx);
  const crashed = hasCrash && upto >= cap.peakIdx;
  const crush = crashed && cap ? Math.max(0, Math.min(1, (upto - cap.peakIdx) / 15)) : 0;

  if (cur.speed_kmph > 1.0 && mppx < 2.0) {
    const beamLen = Math.min(85, Lp * 2.3);
    const beamSpr = beamLen * 0.38;
    c.save();
    c.translate(px, py);
    c.rotate(ang);
    c.fillStyle = THEME.headlightTint;
    c.beginPath();
    c.moveTo(Lp * 0.45, -Lp * 0.16);
    c.lineTo(Lp * 0.45 + beamLen, -Lp * 0.16 - beamSpr);
    c.lineTo(Lp * 0.45 + beamLen, -Lp * 0.16 + beamSpr * 0.38);
    c.closePath(); c.fill();
    c.beginPath();
    c.moveTo(Lp * 0.45, Lp * 0.16);
    c.lineTo(Lp * 0.45 + beamLen, Lp * 0.16 - beamSpr * 0.38);
    c.lineTo(Lp * 0.45 + beamLen, Lp * 0.16 + beamSpr);
    c.closePath(); c.fill();
    c.restore();
  }

  if (cur.brake_pedal_pct > 15) {
    c.save();
    c.translate(px, py);
    c.rotate(ang);
    c.fillStyle = THEME.severitySevere;
    c.fillRect(-Lp * 0.52, -Lp * 0.20, 3, 5);
    c.fillRect(-Lp * 0.52, Lp * 0.20 - 5, 3, 5);
    c.restore();
  }

  drawCarTopdown(c, px, py, Lp, ang, crashed, crashed && cap ? cap.axis : null, cap && cap.rollover && crashed, crush, cur.roll_deg);

  const ax = cur.accel_x_g, ay = cur.accel_y_g, mag = Math.hypot(ax, ay);
  if (layers.vectors) {
    const spd = cur.speed_kmph / 3.6;
    if (spd > 0.3) {
      const vlen = Math.min(110, spd * 2.8 + 10);
      drawArrow(c, px, py, px + fsx * vlen, py + fsy * vlen, THEME.seriesC);
    }

    if (mag > 0.06) {
      const lsx = fsy, lsy = -fsx;
      const wx = ax * fsx + ay * lsx, wy = ax * fsy + ay * lsy;
      const wm = Math.hypot(wx, wy) || 1;
      const alen = Math.min(100, mag * 10 + 8);
      const col = mag >= CFG.ACCEL_G ? THEME.severitySevere : THEME.severityModerate;
      drawArrow(c, px, py, px + (wx / wm) * alen, py + (wy / wm) * alen, col);
    }
  }

  const hudW = 316, hudH = 114;
  c.fillStyle = THEME.glassSurface;
  c.strokeStyle = THEME.borderStrong;
  c.lineWidth = 1;
  c.beginPath();
  c.roundRect(14, 14, hudW, hudH, 10);
  c.fill();
  c.stroke();

  let statusBadge = "Nominal cruise", statusCol = THEME.seriesC;
  if (crashed) {
    statusBadge = cap.rollover ? "Overturned" : "Collision impact";
    statusCol = THEME.severitySevere;
  } else if (cur.skid > 0.5 || cur.abs_active) {
    statusBadge = "Hard braking (ABS)";
    statusCol = THEME.severityModerate;
  } else if (cur.speed_kmph < 1.0) {
    statusBadge = "Stationary";
    statusCol = THEME.seriesA;
  }

  c.font = `11px ${THEME.fontMono}`;
  c.textAlign = "left";
  c.fillStyle = THEME.text2;
  c.fillText(`Kinematic · t=${(cur.timestamp_ms / 1000).toFixed(2)} s`, 24, 34);

  c.fillStyle = statusCol;
  c.textAlign = "right";
  c.fillText(statusBadge, 14 + hudW - 12, 34);

  c.textAlign = "left";
  c.fillStyle = THEME.text1;
  c.fillText(`Speed   : ${cur.speed_kmph.toFixed(1)} km/h  Steer: ${cur.steering_angle_deg.toFixed(1)}°`, 24, 54);
  c.fillText(`Accel   : ax=${cur.accel_x_g.toFixed(2)}g ay=${cur.accel_y_g.toFixed(2)}g |a|=${mag.toFixed(2)}g`, 24, 72);
  c.fillText(`Attitude: h=${cur.heading_deg.toFixed(1)}° r=${cur.roll_deg.toFixed(1)}° p=${cur.pitch_deg.toFixed(1)}°`, 24, 90);
  c.fillText(`Pos     : X=${cur.xm.toFixed(1)}m Z=${cur.ym.toFixed(1)}m (${upto + 1}/${arr.length})`, 24, 108);

  drawReconNorthAndScale(c, w, h, mppx, step);

  const camLbl = mode === "track" ? "Tracking" : (mode === "overview" ? "Overview" : "Free");
  if ($("reconMeta")) $("reconMeta").textContent = `${camLbl} · ${backdropTag} · 1px ≈ ${mppx.toFixed(2)}m · ${upto + 1}/${arr.length}`;
}

function updateReconCamButtons() {
  const m = RS.reconCamMode || "track";
  [
    ["btnToggleReconCam", "track"],
    ["btnOverviewCam", "overview"],
    ["btnFreeCam", "free"]
  ].forEach(([id, modeVal]) => {
    const el = $(id);
    if (!el) return;
    const active = m === modeVal;
    el.classList.toggle("on", active);
    el.setAttribute("aria-checked", active ? "true" : "false");
    el.setAttribute("aria-pressed", active ? "true" : "false");
  });
  if ($("reconCv")) $("reconCv").style.cursor = (m === "free" || RS.reconMapMode === "fh4") ? "grab" : "default";
}

function updateReconLayerChips() {
  document.querySelectorAll("#reconLegendPill .layer-chip").forEach(ch => {
    const key = ch.dataset.layer;
    const on = !!RS.reconLayers[key];
    ch.classList.toggle("on", on);
    ch.setAttribute("aria-pressed", on ? "true" : "false");
  });
}

function updateReconAnchorUI() {
  const showAnchor = (!RS.hasForzaWorldCoords && RS.raw && RS.raw.length >= 2 && RS.reconMapMode === "fh4");
  const pill = $("reconAnchorPill");
  if (pill) pill.classList.toggle("show", showAnchor);
  const legSec = $("calLegacySection");
  if (legSec) legSec.style.display = (!RS.hasForzaWorldCoords && RS.raw && RS.raw.length >= 2) ? "flex" : "none";

  const preset = RS.legacyAnchor ? RS.legacyAnchor.preset : "m68";
  document.querySelectorAll(".anchor-btn[data-anchor]").forEach(b => {
    b.classList.toggle("on", b.dataset.anchor === preset);
  });
  if ($("anchorCoordTxt") && RS.legacyAnchor) {
    $("anchorCoordTxt").textContent = `(${RS.legacyAnchor.x.toFixed(0)}m, ${RS.legacyAnchor.z.toFixed(0)}m · drag pin)`;
  }
}

function syncCalDrawerUI() {
  const cal = RS.fh4Cal || FH4_DEFAULT_CAL;
  if ($("calMinX")) $("calMinX").value = cal.worldMinX;
  if ($("calMaxX")) $("calMaxX").value = cal.worldMaxX;
  if ($("calMinZ")) $("calMinZ").value = cal.worldMinZ;
  if ($("calMaxZ")) $("calMaxZ").value = cal.worldMaxZ;
  if ($("calOffsetX")) $("calOffsetX").value = cal.offsetX;
  if ($("calOffsetZ")) $("calOffsetZ").value = cal.offsetZ;
  if ($("calScaleX")) $("calScaleX").value = cal.scaleX;
  if ($("calScaleZ")) $("calScaleZ").value = cal.scaleZ;
  if ($("calBrightness")) $("calBrightness").value = cal.brightness;
  if ($("calOpacity")) $("calOpacity").value = cal.opacity;

  if ($("valOffsetX")) $("valOffsetX").textContent = `${Math.round(cal.offsetX)} m`;
  if ($("valOffsetZ")) $("valOffsetZ").textContent = `${Math.round(cal.offsetZ)} m`;
  if ($("valScaleX")) $("valScaleX").textContent = Number(cal.scaleX).toFixed(3);
  if ($("valScaleZ")) $("valScaleZ").textContent = Number(cal.scaleZ).toFixed(3);
  if ($("valBrightness")) $("valBrightness").textContent = Number(cal.brightness).toFixed(2);
  if ($("valOpacity")) $("valOpacity").textContent = Number(cal.opacity).toFixed(2);

  const hasRaster = !!(RS.fh4MapImg && RS.fh4MapImg.complete && RS.fh4MapImg.naturalWidth > 0);
  if ($("calMapSourceLabel")) {
    if (hasRaster && !cal.useVectorOnly) {
      $("calMapSourceLabel").textContent = RS.fh4MapSourceName || "Raster image";
      $("calMapSourceLabel").setAttribute("data-source", "raster");
    } else {
      $("calMapSourceLabel").textContent = "Vector fallback";
      $("calMapSourceLabel").setAttribute("data-source", "vector");
    }
  }
  if ($("btnToggleBackdropSource")) {
    $("btnToggleBackdropSource").style.display = hasRaster ? "inline-flex" : "none";
    $("btnToggleBackdropSource").textContent = cal.useVectorOnly ? "Use raster" : "Use vector";
  }
}

function syncReconUI() {
  if ($("reconMapMode")) $("reconMapMode").value = RS.reconMapMode || "fh4";
  updateReconCamButtons();
  updateReconLayerChips();
  updateReconAnchorUI();
  syncCalDrawerUI();
}

let _fh4LoadPromise = null;

function tryLoadImageUrl(url) {
  return new Promise(resolve => {
    const img = new Image();
    img.decoding = "async";
    img.onload = async () => {
      if (typeof img.decode === "function") {
        try { await img.decode(); } catch (_) {}
      }
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function ensureFh4MapLoaded() {
  if (RS.fh4MapImg) return RS.fh4MapImg;
  if (_fh4LoadPromise) return _fh4LoadPromise;

  _fh4LoadPromise = (async () => {
    const inDist = /\/dist(?:\/|$)/i.test(window.location.pathname || "");
    const basePrefix = inDist ? "../" : "./";
    let candidates = [`${basePrefix}fh4_map.png`, `${basePrefix}fh4_map.jpg`];

    if (window.location.protocol.startsWith("http") && !inDist) {
      try {
        const resp = await fetch("./", { method: "GET" });
        if (resp.ok) {
          const html = await resp.text();
          const isSPAIndex = /<title>\s*eEDR\b/i.test(html);
          if (!isSPAIndex && (html.includes("Directory listing") || html.includes("edr_forensic_workstation") || /<a\s+href=/i.test(html))) {
            const found = [];
            if (/href=["']?\.?\/?fh4_map\.png["']?/i.test(html)) found.push("./fh4_map.png");
            if (/href=["']?\.?\/?fh4_map\.jpg["']?/i.test(html)) found.push("./fh4_map.jpg");
            candidates = found;
          }
        }
      } catch (_) {}
    }

    for (const url of candidates) {
      const img = await tryLoadImageUrl(url);
      if (img && img.naturalWidth > 0) {
        RS.fh4MapImg = img;
        RS.fh4MapSourceName = url.split("/").pop();
        syncCalDrawerUI();
        if (RS.curView === "recon") drawRecon();
        else if (RS.curView === "trajectory") drawTrajectory();
        return img;
      }
    }
    syncCalDrawerUI();
    return null;
  })();

  return _fh4LoadPromise;
}

async function initFh4MapAutoLoad() {
  const cal = RS.fh4Cal || FH4_DEFAULT_CAL;
  // The FH4 raster is a shared bundled asset used by both the recon and
  // trajectory views, so preload it at boot rather than waiting for the user
  // to switch to a spatial view (which would otherwise leave a blank map).
  if (!cal.useVectorOnly) {
    return ensureFh4MapLoaded();
  }
  syncCalDrawerUI();
  return null;
}

function loadFh4MapFromFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      RS.fh4MapImg = img;
      RS.fh4MapSourceName = file.name;
      RS.fh4Cal.useVectorOnly = false;
      saveFh4Calibration();
      RS.reconMapMode = "fh4";
      RS.reconLayers.map = true;
      syncReconUI();
      drawRecon();
      if (RS.curView === "trajectory") drawTrajectory();
    };
    img.onerror = () => {};
    img.src = ev.target.result;
  };
  reader.onerror = () => {};
  reader.readAsDataURL(file);
}

function initReconPointerInteractions() {
  const calDrawer = $("reconCalDrawer");
  const calBtn = $("btnCalibrateMap");
  if (calBtn) {
    calBtn.setAttribute("aria-expanded", calDrawer && calDrawer.classList.contains("open") ? "true" : "false");
  }
  if (calDrawer && !calDrawer.dataset.ariaObserverBound) {
    calDrawer.dataset.ariaObserverBound = "1";
    let wasOpen = calDrawer.classList.contains("open");
    const obs = new MutationObserver(() => {
      const isOpen = calDrawer.classList.contains("open");
      if (isOpen === wasOpen) return;
      wasOpen = isOpen;
      if (calBtn) calBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      if (isOpen) {
        if (!RS.fh4MapImg) ensureFh4MapLoaded();
        requestAnimationFrame(() => {
          const firstTarget = $("btnCloseCalDrawer") || calDrawer.querySelector("button, input, select");
          if (firstTarget) firstTarget.focus();
        });
      } else if (calBtn && !calBtn.disabled && (calDrawer.contains(document.activeElement) || document.activeElement === document.body)) {
        calBtn.focus();
      }
    });
    obs.observe(calDrawer, { attributes: true, attributeFilter: ["class"] });
  }

  const camSeg = $("btnToggleReconCam") ? $("btnToggleReconCam").closest(".segmented") : null;
  if (camSeg && !camSeg.dataset.reconArrowsBound) {
    camSeg.dataset.reconArrowsBound = "1";
    const camBtns = [...camSeg.querySelectorAll('[role="radio"]')];
    camBtns.forEach(btn => {
      btn.addEventListener("keydown", (e) => {
        const enabled = camBtns.filter(b => !b.disabled);
        if (!enabled.length) return;
        const idx = enabled.indexOf(btn);
        let nextBtn = null;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") nextBtn = enabled[(idx + 1) % enabled.length];
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") nextBtn = enabled[(idx - 1 + enabled.length) % enabled.length];
        if (nextBtn) {
          e.preventDefault();
          camBtns.forEach(b => b.setAttribute("tabindex", b === nextBtn ? "0" : "-1"));
          nextBtn.focus();
          nextBtn.click();
        }
      });
    });
  }

  const cv = $("reconCv");
  if (!cv) return;

  let dragState = null;

  cv.addEventListener("wheel", (e) => {
    e.preventDefault();
    const lv = RS.reconLastView;
    if (!lv) return;
    const rect = cv.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    const wx = lv.cx + (mx - lv.w / 2) * lv.mppx;
    const wy = lv.cy - (my - lv.h / 2) * lv.mppx;

    const factor = e.deltaY > 0 ? 1.16 : (1 / 1.16);
    const newMppx = Math.max(0.05, Math.min(35.0, lv.mppx * factor));
    const newCx = wx - (mx - lv.w / 2) * newMppx;
    const newCy = wy + (my - lv.h / 2) * newMppx;

    RS.reconCamMode = "free";
    RS.reconCam = { cx: newCx, cy: newCy, mppx: newMppx };
    updateReconCamButtons();
    drawRecon();
  }, { passive: false });

  cv.addEventListener("mousedown", (e) => {
    if (e.button !== 0 || !RS.reconLastView) return;
    const lv = RS.reconLastView;
    const rect = cv.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    const canAnchor = (!RS.hasForzaWorldCoords && RS.raw && RS.raw.length >= 2 && RS.reconMapMode === "fh4");
    if (canAnchor) {
      const axp = lv.w / 2 + (lv.anchorX - lv.cx) / lv.mppx;
      const ayp = lv.h / 2 - (lv.anchorZ - lv.cy) / lv.mppx;
      if (Math.hypot(mx - axp, my - ayp) <= 20) {
        dragState = { kind: "anchor", startX: e.clientX, startY: e.clientY, startAnchorX: lv.anchorX, startAnchorZ: lv.anchorZ, mppx: lv.mppx };
        cv.style.cursor = "grabbing";
        return;
      }
    }

    dragState = { kind: "pan", startX: e.clientX, startY: e.clientY, startCx: lv.cx, startCy: lv.cy, mppx: lv.mppx, moved: false };
    cv.style.cursor = "grabbing";
  });

  window.addEventListener("mousemove", (e) => {
    if (!dragState) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (dragState.kind === "anchor") {
      RS.legacyAnchor = {
        x: dragState.startAnchorX + dx * dragState.mppx,
        z: dragState.startAnchorZ - dy * dragState.mppx,
        preset: "custom"
      };
      updateReconAnchorUI();
      drawRecon();
    } else if (dragState.kind === "pan") {
      if (!dragState.moved && Math.hypot(dx, dy) < 2) return;
      dragState.moved = true;
      RS.reconCamMode = "free";
      RS.reconCam = {
        cx: dragState.startCx - dx * dragState.mppx,
        cy: dragState.startCy + dy * dragState.mppx,
        mppx: dragState.mppx
      };
      updateReconCamButtons();
      drawRecon();
    }
  });

  window.addEventListener("mouseup", () => {
    if (!dragState) return;
    dragState = null;
    updateReconCamButtons();
  });
}
