"use strict";
// ===========================================================================
//  eEDR Deterministic Motion (8 DESIGN.md §7 Behaviors + Reduced-Motion)
// ===========================================================================

const _REDUCED_MOTION_MQ = window.matchMedia
  ? window.matchMedia("(prefers-reduced-motion: reduce)")
  : { matches: false };

function prefersReducedMotion() {
  return !!_REDUCED_MOTION_MQ.matches;
}

function setScrubbingMotionState(active) {
  RS.isScrubbing = !!active;
  document.body.classList.toggle("is-scrubbing", RS.isScrubbing);
}

function _easeStandard(t) {
  // Deterministic approximation of cubic-bezier(0.2, 0, 0, 1)
  return 1 - Math.pow(1 - t, 3.5);
}

function animateHeroPulseReveal() {
  if (prefersReducedMotion()) return;
  const cv = $("heroPulseCv");
  const wrap = cv ? cv.closest(".hero-trace-wrap") : null;
  if (!wrap) return;
  wrap.classList.remove("is-revealing");
  void wrap.offsetWidth;
  wrap.classList.add("is-revealing");
  wrap.addEventListener("animationend", () => {
    wrap.classList.remove("is-revealing");
  }, { once: true });
}

function triggerImpactMoment(sevKey) {
  if (prefersReducedMotion()) return;
  const ring = $("impactRingOverlay");
  const card = $("verdictCard");

  if (ring && RS.curView === "overview" && RS.heroT0Anchor) {
    ring.style.setProperty("--imp-x", `${RS.heroT0Anchor.x.toFixed(1)}px`);
    ring.style.setProperty("--imp-y", `${RS.heroT0Anchor.y.toFixed(1)}px`);
    ring.setAttribute("data-sev", sevKey || "severe");
    ring.classList.remove("is-pulsing");
    void ring.offsetWidth;
    ring.classList.add("is-pulsing");
    ring.addEventListener("animationend", () => {
      ring.classList.remove("is-pulsing");
    }, { once: true });
  }

  if (card) {
    card.classList.remove("impact-flash");
    void card.offsetWidth;
    card.classList.add("impact-flash");
    card.addEventListener("animationend", () => {
      card.classList.remove("impact-flash");
    }, { once: true });
  }
}

function maybeTriggerImpactCrossing(prevIdx, currIdx) {
  if (!RS.isPlaying || RS.isScrubbing || !RS.captured) return;
  const t0Idx = RS.captured.peakIdx;
  if (prevIdx != null && prevIdx < t0Idx && currIdx >= t0Idx) {
    const sevKey = RS.captured.rollover ? "rollover" : RS.captured.sev.toLowerCase();
    triggerImpactMoment(sevKey);
  }
}

function animateMetricsEntrance() {
  const a = RS.captured;
  if (!a) return;

  // The entrance effect must be visual only. KPI readouts are forensic evidence:
  // they must show the true computed value the instant analysis completes.
  // Counting up from zero would briefly display a fabricated intermediate
  // peak/Δv that was never measured, so no numeric tween is performed here.
  animateHeroPulseReveal();

  if ($("ovHeroPeak") && Number.isFinite(a.peakG)) {
    $("ovHeroPeak").textContent = a.peakG;
  }
}
