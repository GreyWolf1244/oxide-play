// Torque opening sequence (Web Animations API).
// playIntro({ el, firstName, items, onReveal }) -> Promise that resolves when the overlay is gone.
// items: [{ title, meta: [{ text, dot? }], chip?: true }]

const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_IN_OUT = "cubic-bezier(0.65, 0, 0.35, 1)";
const EASE_IN = "cubic-bezier(0.55, 0, 1, 0.45)";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const prefersReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Orbit slots: offsets from the centre in px, plus a depth (1 = front, smaller = further back).
function orbitSlots(n, vw, vh) {
  const narrow = vw < 640;
  let slots;
  if (narrow) {
    const x = Math.min(vw * 0.2, 90);
    slots = [
      [-x, -vh * 0.25, 0.95], [x, vh * 0.25, 0.92],
      [x * 0.95, -vh * 0.36, 0.72], [-x * 0.95, vh * 0.35, 0.74],
      [x * 1.05, -vh * 0.15, 0.82], [-x * 1.05, vh * 0.16, 0.84],
    ];
  } else {
    const rx = Math.min(vw * 0.34, 470);
    const ry = Math.min(vh * 0.31, 290);
    // Angles picked to frame the text rather than sit on it.
    const spec = [[-38, 0.98], [142, 0.95], [-142, 0.78], [38, 0.8], [-90, 0.68], [90, 0.7]];
    slots = spec.map(([deg, d]) => {
      const a = (deg * Math.PI) / 180;
      return [Math.cos(a) * rx, Math.sin(a) * ry, d];
    });
  }
  return slots.slice(0, n);
}

function buildCard(item) {
  const card = document.createElement("div");
  card.className = "orbit-card" + (item.chip ? " chip-only" : "");
  const inner = document.createElement("div");
  inner.className = "oc-bob";
  if (item.chip) {
    inner.innerHTML = `${item.icon || ""}<span>${esc(item.title)}</span>`;
    inner.style.display = "flex";
    inner.style.alignItems = "center";
    inner.style.gap = "8px";
  } else {
    const meta = (item.meta || [])
      .map((m) => (m.dot ? `<span class="dot dot-${esc(m.dot)}"></span>` : "") + (m.text ? `<span>${esc(m.text)}</span>` : ""))
      .join('<span style="opacity:.4">·</span>');
    inner.innerHTML = `<div class="oc-title">${esc(item.title)}</div><div class="oc-meta">${meta}</div>`;
  }
  card.appendChild(inner);
  return card;
}

export function playIntro({ el, firstName, items = [], onReveal, onLand, target }) {
  return new Promise((resolve) => {
    const reduced = prefersReducedMotion();
    el.hidden = false;
    el.style.opacity = "1";
    el.innerHTML = `
      <div class="intro-bg"></div>
      <div class="intro-stage">
        <div class="intro-glow"></div>
        <div class="intro-text">
          <div class="intro-hello">Welcome back,</div>
          <div class="intro-name">${esc(firstName)}</div>
        </div>
      </div>
      <div class="intro-skip">Click or press any key to skip</div>`;
    const stage = el.querySelector(".intro-stage");
    const text = el.querySelector(".intro-text");
    const hello = el.querySelector(".intro-hello");
    const name = el.querySelector(".intro-name");
    const glow = el.querySelector(".intro-glow");
    const skipHint = el.querySelector(".intro-skip");
    const bg = el.querySelector(".intro-bg");

    const anims = [];
    const timers = [];
    let revealed = false;
    let finished = false;
    const A = (node, kf, opts) => { const a = node.animate(kf, { fill: "both", ...opts }); anims.push(a); return a; };
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));

    let landed = false;
    const reveal = (gliding = false) => { if (!revealed) { revealed = true; onReveal && onReveal(gliding); } };
    const land = () => { if (!landed) { landed = true; onLand && onLand(); } };
    const cleanup = () => {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      window.removeEventListener("keydown", skip, true);
      el.removeEventListener("click", skip);
      anims.forEach((a) => { try { a.cancel(); } catch (_) {} });
      el.hidden = true;
      el.innerHTML = "";
      el.style.opacity = "";
      land();
      resolve();
    };
    function skip(e) {
      if (finished) return;
      if (e && e.type === "keydown") { e.preventDefault(); e.stopPropagation(); }
      timers.forEach(clearTimeout);
      reveal();
      const out = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: "ease-out", fill: "forwards" });
      out.onfinish = cleanup;
    }
    window.addEventListener("keydown", skip, true);
    el.addEventListener("click", skip);

    // ---- Reduced motion: a simple, calm fade ----
    if (reduced) {
      A(hello, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 100 });
      A(name, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 100 });
      at(1400, () => { reveal(); const o = A(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 400 }); o.onfinish = cleanup; });
      return;
    }

    // ---- Phase 1: greeting (0.15s – 1.5s) ----
    A(glow, [{ opacity: 0, transform: "scale(0.6)" }, { opacity: 1, transform: "scale(1)" }], { duration: 1600, delay: 150, easing: EASE_OUT });
    A(hello, [
      { opacity: 0, filter: "blur(16px)", transform: "translateY(14px) scale(0.97)" },
      { opacity: 1, filter: "blur(0px)", transform: "translateY(0) scale(1)" },
    ], { duration: 900, delay: 200, easing: EASE_OUT });
    A(name, [
      { opacity: 0, filter: "blur(16px)", transform: "translateY(14px) scale(0.97)" },
      { opacity: 1, filter: "blur(0px)", transform: "translateY(0) scale(1)" },
    ], { duration: 900, delay: 650, easing: EASE_OUT });
    A(skipHint, [{ opacity: 0 }, { opacity: 0.8 }], { duration: 600, delay: 1200 });

    // ---- Phase 2: task cards emerge from behind the text and orbit (1.45s – 3.35s) ----
    const vw = window.innerWidth, vh = window.innerHeight;
    const list = items.slice(0, 6);
    const slots = orbitSlots(list.length, vw, vh);
    const OUT_START = 1450, GATHER = 3350;
    list.forEach((item, i) => {
      const card = buildCard(item);
      stage.appendChild(card);
      const [x, y, depth] = slots[i];
      // Chips are auto-width, so centre them by measuring.
      let cx = 0, cy = 0;
      if (item.chip) { cx = -card.offsetWidth / 2; cy = -card.offsetHeight / 2; }
      const blur = ((1 - depth) * 9).toFixed(1);
      const op = (0.55 + depth * 0.45).toFixed(2);
      card.style.zIndex = String(Math.round(depth * 5));
      const start = `translate(${cx}px, ${cy}px) scale(0.3)`;
      const mid = `translate(${cx + x}px, ${cy + y}px) scale(${depth})`;
      const drift = `translate(${cx + x * 1.04 + (i % 2 ? 6 : -6)}px, ${cy + y * 1.03}px) scale(${depth})`;
      const delay = OUT_START + i * 90;
      const outDur = 900;
      const holdDur = GATHER - (delay + outDur);
      // Out
      const out = A(card, [
        { transform: start, opacity: 0, filter: `blur(6px)` },
        { transform: mid, opacity: op, filter: `blur(${blur}px)` },
      ], { duration: outDur, delay, easing: EASE_OUT });
      // Gentle outward drift while orbiting
      out.onfinish = () => {
        if (finished) return;
        A(card, [
          { transform: mid, opacity: op, filter: `blur(${blur}px)` },
          { transform: drift, opacity: op, filter: `blur(${blur}px)` },
        ], { duration: Math.max(200, holdDur), easing: "ease-in-out" });
      };
      // Bob on the inner element (independent of the positional transform)
      const bobAmp = 5 + (i % 3) * 2;
      A(card.firstElementChild, [
        { transform: "translateY(0) rotate(0deg)" },
        { transform: `translateY(${-bobAmp}px) rotate(${i % 2 ? 0.8 : -0.8}deg)` },
        { transform: "translateY(0) rotate(0deg)" },
      ], { duration: 1500 + i * 130, delay: delay, iterations: Infinity, easing: "ease-in-out", fill: "none" });
      // Back to centre, behind the text, shrink away
      at(GATHER + i * 40, () => {
        A(card, [
          { transform: drift, opacity: op, filter: `blur(${blur}px)` },
          { transform: `translate(${cx}px, ${cy}px) scale(0.18)`, opacity: 0, filter: "blur(8px)" },
        ], { duration: 650, easing: EASE_IN });
      });
    });

    // ---- Phase 3: the greeting glides into the welcome plate while the dashboard drifts in ----
    const EXIT = list.length ? 3800 : 2600;
    at(EXIT, () => {
      const tgt = target && target();
      const r = tgt && tgt.getBoundingClientRect();
      if (r && r.width && r.top < window.innerHeight && r.bottom > 0) {
        el.style.cursor = "default";
        reveal(true);
        const tr = text.getBoundingClientRect();
        const fsT = parseFloat(getComputedStyle(tgt).fontSize) || 32;
        const fsI = parseFloat(getComputedStyle(hello).fontSize) || 64;
        const s = Math.max(0.2, Math.min(1.2, fsT / fsI));
        // Land the text block's left edge / centre line on the heading.
        const alignLeft = getComputedStyle(tgt).textAlign !== "center";
        const dx = alignLeft ? r.left + (tr.width * s) / 2 - (tr.left + tr.width / 2) : r.left + r.width / 2 - (tr.left + tr.width / 2);
        const dy = r.top + r.height / 2 - (tr.top + tr.height / 2);
        A(bg, [{ opacity: 1 }, { opacity: 0 }], { duration: 820, easing: "ease-out" });
        A(glow, [{ opacity: 1 }, { opacity: 0 }], { duration: 500 });
        A(skipHint, [{ opacity: 0.8 }, { opacity: 0 }], { duration: 300 });
        A(text, [
          { transform: "translate(-50%, -50%) scale(1)", opacity: 1 },
          { transform: `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px)) scale(${s.toFixed(3)})`, opacity: 1, offset: 0.82 },
          { transform: `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px)) scale(${s.toFixed(3)})`, opacity: 0 },
        ], { duration: 1150, easing: EASE_IN_OUT });
        at(900, land);
        at(1160, cleanup);
        return;
      }
      A(text, [
        { transform: "translate(-50%, -50%) scale(1)", opacity: 1, filter: "blur(0px)" },
        { transform: "translate(-50%, -50%) scale(1.08)", opacity: 0, filter: "blur(6px)" },
      ], { duration: 560, easing: EASE_IN_OUT });
      A(skipHint, [{ opacity: 0.8 }, { opacity: 0 }], { duration: 300 });
      A(glow, [{ opacity: 1 }, { opacity: 0 }], { duration: 500 });
    });
    at(EXIT + 260, () => reveal());
    at(EXIT + 320, () => {
      if (el.style.cursor === "default") return;
      const fade = A(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: "ease-out" });
      fade.onfinish = cleanup;
    });
  });
}
