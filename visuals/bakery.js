document.addEventListener("DOMContentLoaded", () => {
  const game = window._game;
  if (!game) return;

  const effectThresholds = [0, .1, 10, 1000, 50000, 1e6, 1e8];
  const byId = id => document.getElementById(id);
  const scene = new BakeryRenderer(byId("bakery-canvas"), document.querySelector(".donut-wrapper"));
  const footer = byId("footer-container");
  const production = byId("production-panel");
  function syncPanelVisibility() {
    scene.setPaused(footer.classList.contains("visible") || production.open);
  }
  const panels = new MutationObserver(syncPanelVisibility);
  panels.observe(footer, {attributeFilter: ["class"]});
  panels.observe(production, {attributeFilter: ["open"]});
  syncPanelVisibility();
  const rate = byId("per-second");
  const reward = byId("bakery-reward");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const prefs = byId("visual-settings");
  const controls = [...prefs.querySelectorAll("input, select")];
  const storageKey = "donut-clicker:visuals";
  const checked = name => byId("fx-" + name).checked;
  const normal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
  const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
  function rateText(value) {
    if (value >= 1e15) return value.toExponential(2);
    return value < 1e6 ? normal.format(value) : compact.format(value);
  }

  let storageError = false;
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey) || "{}");
    for (const control of controls) {
      const value = saved[control.id];
      if (control.type === "checkbox" && typeof value === "boolean") control.checked = value;
      if (control.type === "select-one" && ["low","auto","high"].includes(value)) control.value = value;
    }
  } catch { storageError = true; }

  let previous, audio, rewardTimer, pending = 0, lastAward = -Infinity, lastBuy, quantity;
  const hero = byId("donut");
  function enableAudio() {
    if (!window.AudioContext || !checked("sound") || !checked("enabled")) return;
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume().catch(() => {});
  }
  document.addEventListener("pointerdown", enableAudio);
  document.addEventListener("keydown", enableAudio);
  function chime() {
    if (audio?.state !== "running" || !checked("sound")) return;
    [523,659,784].forEach((frequency,i) => {
      const note = audio.createOscillator(), gain = audio.createGain();
      const start = audio.currentTime + i * .075;
      note.frequency.value = frequency;
      gain.gain.setValueAtTime(.055 * (game.clickSounds[0]?.volume ?? .1), start);
      gain.gain.exponentialRampToValueAtTime(.00001, start + .4);
      note.connect(gain).connect(audio.destination);
      note.start(start);
      note.stop(start + .42);
    });
  }

  function showGain(s, delta, milestone, buy) {
    const now = performance.now();
    const grouped = !milestone && now - lastAward < 450 && buy?.key === lastBuy;
    pending = grouped ? pending + delta : delta;
    quantity = (grouped ? quantity : 0) + (buy?.amount || 0);
    lastBuy = buy?.key;
    const label = buy ? game.items[buy.key].name + " ×" + quantity + "  ·  " : "";
    const gain = "+" + rateText(pending) + " / sec";
    reward.textContent = label + gain;
    clearTimeout(rewardTimer);
    rewardTimer = setTimeout(() => { reward.textContent = ""; }, 1450);
    if (milestone) chime();
    if (!grouped) lastAward = now;
    if (s.still || grouped) return;
    if (buy) {
      buy.row.animate([
        {boxShadow:"inset 4px 0 #ffe2a1, inset 0 0 0 100px #ffae4859"},
        {boxShadow:"inset 0 0 #ffe2a100, inset 0 0 0 100px #ffae4800"},
      ], {duration:560,easing:"ease-out"});
      buy.row.querySelector(".total").animate([{scale:1.35},{scale:1}], {duration:300});
    }
    rate.animate([{scale:1},{scale:1.11},{scale:1}], {duration:340});
    reward.animate([{opacity:0,translate:"0 6px"},{opacity:1,translate:"0 0"}], {duration:200});
    if (buy || milestone) {
      scene.purchase();
      hero.animate([
        {scale:"1 1"}, {scale:"1.05 .94", offset:.22},
        {scale:milestone ? "1.1 1.13" : "1.04 1.06", offset:.52}, {scale:"1 1"},
      ], {duration:420, easing:"ease-out"});
    }
  }

  function refresh(quiet = false, buy = null) {
    const p = game.getProductionBreakdown();
    // Standard production excludes temporary network specials and rush.
    // Flat cursor income is explicitly exempt from all multipliers.
    const permanent = p.standardCPS / p.temporaryMultiplier + p.flatCPS;
    const base = p.valid ? Number(permanent.toPrecision(14)) : 0;
    const stage = effectThresholds.findLastIndex(min => base >= min);
    const boost = p.temporaryMultiplier > 1 || p.specialCPS > 0;
    const enabled = checked("enabled");
    const still = reduced.matches || checked("motion");
    const s = {
      enabled, still, stage, boost, base, rate:p.effectiveCPS,
      quality: byId("fx-quality").value, particles:checked("particles"),
      power: Math.min(1, .10 + Math.log10(1 + p.effectiveCPS) / 9),
      // Liquid level reflects permanent growth. A boost only speeds up the flow.
      fill: stage ? .08 + .018 * stage + .006 * Math.min(9, Math.log10(1 + base)) : 0,
    };
    if (!quiet && !buy && previous && s.base === previous.base && s.rate === previous.rate && boost === previous.boost) return;
    rate.dataset.rate = (s.rate > 0 ? "+" : "") + rateText(s.rate) + " / sec";
    document.querySelector(".donut-wrapper").style.setProperty(
      "--heat", enabled && stage ? Math.min(1, s.power + (s.boost ? .25 : 0)) : 0
    );
    scene.set(s);
    if (!quiet && previous && enabled && (buy || s.base > previous.base) && s.rate > previous.rate && !document.hidden) {
      showGain(s, s.rate - previous.rate, stage > previous.stage, buy);
    }
    if (quiet) {
      reward.textContent = "";
      if (still || !enabled) {
        for (const element of [reward, rate, hero]) {
          for (const animation of element.getAnimations()) animation.cancel();
        }
      }
    }
    previous = s;
  }

  function settings() {
    const enabled = checked("enabled");
    for (const input of controls) input.disabled = input.id !== "fx-enabled" && !enabled;
    byId("fx-motion").disabled = reduced.matches || !enabled;
    byId("fx-particles").disabled = !enabled || reduced.matches || checked("motion");
    byId("fx-note").textContent = storageError ? "Settings apply only to this page." :
      !scene.ctx ? "Canvas unavailable. Motion effects are off." :
      !enabled ? "Bakery effects are off." :
      reduced.matches ? "Your device requests reduced motion." :
      "Auto lowers detail if frames slow down. Sounds play at milestones.";
    refresh(true);
  }
  prefs.addEventListener("change", () => {
    try {
      const values = controls.map(input => [input.id, input.type === "checkbox" ? input.checked : input.value]);
      window.localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(values)));
    } catch { storageError = true; }
    settings();
    enableAudio();
  });
  reduced.addEventListener("change", settings);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(true); });
  settings();
  // The game handles each store click synchronously on the row. Compare counts
  // on either side of that handler, including keyboard activation and bulk buys.
  const buildings = byId("buildings");
  let before;
  buildings.addEventListener("click", event => {
    const row = event.target.closest(".store-item");
    const key = row?.dataset.item;
    before = key ? {row, key, count:game.items[key].count} : null;
  }, true);
  buildings.addEventListener("click", () => {
    if (!before) return;
    const {row, key, count} = before;
    before = null;
    const amount = game.items[key].count - count;
    if (amount <= 0) return;
    if (!game.pinnedDetails && checked("enabled")) game._hideItemInfo?.();
    refresh(false, {row, key, amount});
  });
  // Other production changes (upgrades, boosts, automation) follow the HUD clock.
  new MutationObserver(() => refresh()).observe(rate, {childList:true, subtree:true, characterData:true});
});
