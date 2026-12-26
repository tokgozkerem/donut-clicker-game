// One editable pair at a time. Only startBreeding commits a purchase.
class FarmNursery {
  constructor(game, capacity, escapeHTML) {
    this.capacity = capacity;
    this.escapeHTML = escapeHTML;
    this.game = game;
    this.root = document.getElementById("farm-breeding-slots");
    this.root.onclick = event => {
      const button = event.target.closest("button");
      if (button && !button.disabled) this.choose(button);
    };
  }

  get draft() { return this.game._breedSelection?.[this.slot]; }

  reset() {
    this.game._breedSelection = {};
    this.key = null;
  }

  groups() {
    const game = this.game;
    return Object.entries(game.farmAnimalDefs).map(([type, def]) => {
      const animals = game.farmState.animals.filter(a => a.type === type);
      const ready = animals.filter(a => !a.breedCooldown && !game.isAnimalBreeding(a.id));
      const occupied = game.barnOccupancy(type, animals);
      const limit = this.capacity;
      const reason = game.getFarmCount() < def.unlockFC ? "Need " + def.unlockFC + " farms" :
        occupied >= limit ? "Barn full" : animals.length < 2 ? "Need two animals" :
        ready.length < 2 ? "Not enough ready parents" : "";
      return {type, def, animals, ready, occupied, limit, reason};
    });
  }

  suggest(group) {
    const draft = this.draft;
    const pair = FarmPairing.recommend(this.game, group.ready, draft.program, draft.goal);
    draft.a = pair[0]?.id || null;
    draft.b = pair[1]?.id || null;
  }

  choose(button) {
    const game = this.game;
    const data = button.dataset;
    const draft = this.draft;
    let focus;
    if (data.new !== undefined) {
      this.slot = Number(data.new);
      game._breedSelection = {[this.slot]: {program:"quick", goal:"recommended", type:null}};
      focus = "[data-species]:enabled, [data-barn]";
    } else if (data.barn !== undefined) {
      game.selectFarmTab("barn");
      document.querySelector('.farm-tab[data-tab="barn"]').focus();
      return;
    } else if (!draft) return;
    else if (data.back !== undefined) {
      if (draft.type) {
        focus = '[data-species="' + draft.type + '"]';
        Object.assign(draft, {a:null, b:null, type:null});
      } else {
        this.reset();
        focus = '[data-new="' + this.slot + '"]';
      }
    } else if (data.start !== undefined) {
      if (game.startBreedingFromUI(this.slot)) {
        this.root.closest(".farm-content").scrollTop = 0;
        this.root.querySelector("[data-nursery-title]")?.focus({preventScroll:true});
      } else this.update();
      return;
    } else {
      const group = this.groups().find(g => g.type === (data.species || draft.type));
      if (!group || group.reason) return this.update();
      if (data.species) {
        Object.assign(draft, {type:group.type, goal:"recommended", program:"quick"});
        this.suggest(group);
        focus = "[data-back]";
      } else if (data.goal) {
        draft.goal = data.goal;
        if (draft.goal === "manual") draft.a = draft.b = null;
        else this.suggest(group);
      } else if (data.program) {
        draft.program = data.program;
        if (draft.goal !== "manual") this.suggest(group);
      } else if (data.parent && draft.goal === "manual") {
        const id = data.parent;
        if (!group.ready.some(a => a.id === id)) return;
        if (id === draft.a) {
          draft.a = draft.b;
          draft.b = null;
        } else if (id === draft.b) draft.b = null;
        else if (!draft.a) draft.a = id;
        else draft.b = id;
      }
    }
    const content = this.root.closest(".farm-content");
    const scroll = focus ? 0 : content.scrollTop;
    const keyboard = button.matches(":focus-visible");
    const id = button.id;
    this.key = null;
    this.update();
    content.scrollTop = scroll;
    const target = focus ? this.root.querySelector(focus) : document.getElementById(id);
    if (target && (keyboard || !focus)) target.focus({preventScroll:true});
  }

  update() {
    const game = this.game;
    const fs = game.farmState;
    const slots = fs.breeding.slots;
    const groups = this.groups();
    let draft = this.draft;
    if (draft && slots[this.slot].active) {
      this.reset();
      draft = null;
    }
    const group = groups.find(g => g.type === draft?.type);
    // Refresh on eligibility changes, never reroll a selected pair on a timer tick.
    const key = [GameText.language, game.getFarmCount(), this.slot, !!draft, draft?.type,
      ...slots.map(s => s.active ? s.parentA + "/" + s.parentB : "-"),
      ...groups.map(g => [g.occupied, g.animals.length, g.ready.length].join("/")),
      group && fs.feedPlans[group.type]].join(":");
    if (key !== this.key) {
      const focused = this.root.contains(document.activeElement) ? document.activeElement : null;
      const pickerScroll = this.root.querySelector(".nursery-picker")?.scrollTop;
      const expanded = this.root.querySelector("details")?.open;
      this.key = key;
      const html = !draft ? this.home(groups, slots) : !group ? this.species(groups) : this.pairing(group);
      GameText.html(this.root, html);
      for (const canvas of this.root.querySelectorAll("canvas")) this.paint(canvas);
      const picker = this.root.querySelector(".nursery-picker");
      if (picker && pickerScroll) picker.scrollTop = pickerScroll;
      const details = this.root.querySelector("details");
      if (details && expanded) details.open = true;
      if (focused?.id) document.getElementById(focused.id)?.focus({preventScroll:true});
    }
    if (!draft) {
      slots.forEach((s,i) => {
        if (!s.active) return;
        const card = this.root.querySelector('[data-breed-slot="' + i + '"]');
        const left = Math.ceil(s.duration - s.progress);
        GameText.text(card.querySelector("[data-time]"), left > 0 ?
          game.formatDuration(left) + " remaining" : "Free a barn space to deliver");
        const meter = card.querySelector("progress");
        meter.value = s.progress;
      });
    } else if (group) {
      const reason = game.breedingBlocker(this.slot, draft.a, draft.b, draft.program);
      const start = this.root.querySelector("[data-start]");
      if (start.disabled !== !!reason) start.disabled = !!reason;
      GameText.text(this.root.querySelector("[data-blocker]"), reason);
    }
    for (const timer of this.root.querySelectorAll("[data-rest]")) {
      const animal = fs.animals.find(a => a.id === timer.dataset.rest);
      if (animal) GameText.text(timer, "Resting · " + game.formatDuration(Math.ceil(animal.breedCooldown)));
    }
  }

  home(groups, slots) {
    const game = this.game;
    const ready = groups.filter(g => !g.reason).length;
    const active = slots.filter(s => s.active).length;
    const unlocked = game.breedingSlotUnlocks.filter(n => game.getFarmCount() >= n).length;
    const full = groups.every(g => g.occupied >= g.limit);
    const cards = slots.map((s,i) => {
      const required = game.breedingSlotUnlocks[i];
      const title = "Slot " + (i+1);
      const locked = game.getFarmCount() < required;
      let body;
      if (locked) body = '<strong>' + title + '</strong><span>Need ' + required + ' farms</span>';
      else if (s.active) {
        const parents = [s.parentA,s.parentB].map(id => game.farmState.animals.find(a => a.id === id));
        body = `<strong>${title} · ${game.farmBreedPrograms[s.program].name}</strong>
          <div class="nursery-family">${parents.map(a => '<span class="breed-active-name">' + this.escapeHTML(a?.name || "?") + '</span>').join(" ♥ ")}</div>
          <progress aria-label="${title}" max="${s.duration}" value="${s.progress}"></progress>
          <span data-time></span>`;
      } else body = `<strong>${title}</strong><span>${ready ? "Ready" : full ? "Barn full" : "Not enough ready parents"}</span>
          <button class="nursery-primary" data-new="${i}">${ready ? "+ New Baby" : "View animals"}</button>`;
      return `<section class="nursery-slot ${locked ? "locked" : s.active ? "active" : ""}" data-breed-slot="${i}">${body}</section>`;
    }).join("");
    return `<div class="nursery-banner">
      <canvas width="252" height="106" aria-hidden="true"></canvas>
      <div><h3 tabindex="-1" data-nursery-title>Nursery</h3>
      ${unlocked ? `<b>${active} / ${unlocked} · Breeding</b>` : ""}
      <p>Babies join your Barn automatically, even while away.</p></div></div>
      <div class="nursery-slots">${cards}</div>`;
  }

  paint(canvas) {
    const ctx = canvas.getContext("2d");
    if (canvas.dataset.animalType) {
      FarmAnimals.draw(ctx, canvas.dataset.animalType, 20, 30, canvas.closest(".nursery-pair > div").previousElementSibling ? -1 : 1, 0);
      return;
    }
    const fs = this.game.farmState;
    const types = Object.keys(this.game.farmAnimalDefs);
    const families = fs.breeding.slots.map(slot => slot.active &&
      fs.animals.find(a => a.id === slot.parentA)?.type).filter(Boolean);
    const type = families[0] || fs.animals[0]?.type || "chicken";
    ctx.translate(-10,-48);
    FarmLandscape.draw(ctx, fs.decor);
    FarmHabitats.draw(ctx, type, 72, 120, fs.habitats[type].level,
      canvas.cloneNode().getContext("2d"), fs.decor.houses[types.indexOf(type)]);
    FarmAnimals.draw(ctx, type, 136, 136, 1, 0);
    FarmAnimals.draw(ctx, type, 181, 136, -1, 0);
    ctx.fillStyle = "#ff5571";
    ["0110110","1111111","1111111","0111110","0011100","0001000"].forEach((line,y) => {
      for (let x=0;x<line.length;x++) if (line[x]==="1") ctx.fillRect(152+x*2,94+y*2,2,2);
    });
  }

  heading(text) {
    return `<header><button data-back>‹ Back</button><strong>${text}</strong><span>Slot ${this.slot+1}</span></header>`;
  }

  species(groups) {
    return this.heading("Choose an animal") + `<div class="nursery-species">${groups.map(g => {
      const resting = g.animals.filter(a => a.breedCooldown > 0).sort((a,b) => a.breedCooldown-b.breedCooldown);
      const next = resting[0];
      return `<button data-species="${g.type}" ${g.reason ? "disabled" : ""}>
        <img alt="" src="img/farm${g.type[0].toUpperCase()+g.type.slice(1)}.webp">
        <strong>${g.def.name}</strong><span>${g.occupied}/${g.limit}</span>
        <span>${g.reason || (g.ready.length + " · Ready")}${next ? `<small data-rest="${this.escapeHTML(next.id)}"></small>` : ""}</span>
      </button>`;
    }).join("")}</div><button data-barn>Barn</button>`;
  }

  pairing(group) {
    const game = this.game, draft = this.draft;
    const {type, def, animals, ready} = group;
    const pair = [draft.a,draft.b].map(id => ready.find(a => a.id === id));
    const goals = {recommended:"Recommended", production:"Production", rare:"Rare traits", variant:"Variant", manual:"Manual"};
    const programs = {quick:"Fast and affordable", standard:"Chance of new traits", long:"Keeps rare parent traits"};
    const tags = a => a.traits.map(id => game.farmTraitDefs.find(t => t.id === id)).filter(Boolean)
      .map(t => `<span class="farm-trait-badge ${t.rarity}">${t.name}</span>`).join(" ");
    const name = a => `<strong class="breed-card-name">${this.escapeHTML(a.name)}</strong>` +
      (a.favorite ? " ★" : "") + (a.variant ? ` <span class="farm-variant-tag">${this.escapeHTML(a.variant)}</span>` : "");
    const cost = game.breedingQuote(type, draft.program).cost;
    const manual = draft.goal === "manual";
    const detail = pair.every(Boolean) ? game.getBreedingPreview(draft.a,draft.b,draft.program) : "";
    const reason = manual ? "Choose two parents" : detail ? FarmPairing.reason(game,pair,draft.program,draft.goal) : "";
    return this.heading(def.name) + `
      <div class="nursery-goals">${Object.entries(goals).map(([id,label]) =>
        `<button data-goal="${id}" id="goal-${id}" aria-pressed="${draft.goal===id}">${label}</button>`).join("")}</div>
      <div class="nursery-pair">${pair.map((a,i) =>
        `<div><canvas width="40" height="34" data-animal-type="${type}" aria-hidden="true"></canvas>
          <div>${a ? name(a) + '<div>' + tags(a) + '</div>' : i ? "Parent B" : "Parent A"}</div></div>`).join("<b>♥</b>")}</div>
      <div class="nursery-reason">${reason}</div>
      ${manual ? `<div class="nursery-picker">${animals.map((a,i) =>
        `<button id="pick-${i}" data-parent="${this.escapeHTML(a.id)}" aria-pressed="${pair.includes(a)}" ${ready.includes(a) ? "" : "disabled"}>
        <div>${name(a)}</div><div>${a.breedCooldown ? `<span data-rest="${this.escapeHTML(a.id)}"></span>` :
          game.isAnimalBreeding(a.id) ? "Breeding" : tags(a) || "No traits"}</div></button>`).join("")}</div>` : ""}
      <div class="nursery-programs">${Object.entries(programs).map(([id,label]) => {
        const program = game.farmBreedPrograms[id];
        const locked = game.getFarmCount() < (program.unlockFC ?? 0);
        return `<button id="program-${id}" data-program="${id}" aria-pressed="${draft.program===id}" ${locked ? "disabled" : ""}>
          <strong>${program.name}</strong><b>${program.duration < 3600 ? program.duration / 60 + "m" : program.duration / 3600 + "h"}</b>
          <span>${locked ? "Need " + program.unlockFC + " farms" : label}</span>
          ${locked ? "" : '<small>' + game.formatNumber(game.breedingQuote(type,id).cost) + ' donuts</small>'}</button>`;
      }).join("")}</div>
      <div class="nursery-blocker" data-blocker role="status"></div>
      <button data-start class="nursery-primary">Start Breeding · ${game.formatNumber(cost)} donuts</button>
      ${detail ? `<details><summary>Advanced details</summary>${detail}</details>` : ""}`;
  }
}
