window.FarmPairing = (() => {
  function variantOutcomes(game, a, b, program) {
    if (a.variant && a.variant === b.variant) return [[a.variant, 1]];
    if (a.variant || b.variant) return [[a.variant || null, 0.5], [b.variant || null, 0.5]];

    const variants = game.farmVariants[a.type] || [];
    if (!variants.length) return [[null, 1]];
    const chance = program === "long" ? 0.15 : 0.08;
    return [[null, 1 - chance], ...variants.map(({ name }) => [name, chance / variants.length])];
  }

  function traitProfiles(game, type) {
    const herdSize = game.farmState.animals.filter((animal) => animal.type === type).length + 1;
    return game.farmTraitDefs.map(({ id, rarity, effect }) => ({
      id,
      rarity,
      weight: game._getTraitRarityWeight(id),
      production: game.traitProductionBonus(effect, herdSize),
      sale: game.traitSellPriceBonus(effect),
      rare: rarity === "epic" ? 2 : Number(rarity === "rare"),
    }));
  }

  function estimateTraits(game, profiles, a, b, program, slots) {
    const prog = game.farmBreedPrograms[program];
    const parentTraits = new Set([...a.traits, ...b.traits]);
    const preferred = new Set();
    if (program === "long") {
      preferred.add(game._getBestTrait(a.traits));
      preferred.add(game._getBestTrait(b.traits.filter((id) => !preferred.has(id))));
    }
    // Approximate Scholar's post-roll replacement by reserving its best trait.
    for (const parent of [a, b]) {
      if (parent.passport === "scholar") preferred.add(game._getBestTrait(parent.traits));
    }
    preferred.delete(null);

    const effects = { production: 0, sale: 0, rare: 0 };
    const remaining = profiles.map(({ id }) => Number(!preferred.has(id)));
    for (const trait of profiles) {
      if (!preferred.has(trait.id)) continue;
      effects.production += trait.production;
      effects.sale += trait.sale;
      effects.rare += trait.rare;
    }

    const inheritRate = program === "quick" ? 0.8 : program === "standard" ? 0.6 : 0;
    const epicChance = program === "quick" ? 0 : game.farmEpicChance;
    const rareChance = program === "quick" ? 0 : game.farmRareChance + prog.rareBonus +
      (game.breedingQuote(a.type, program).feed === "premium" ? 0.05 : 0);

    // Keep an expected availability per trait so shared or previously rolled
    // traits cannot contribute as if each slot had a fresh parent pool.
    for (let slot = preferred.size; slot < slots; slot++) {
      let parentCount = 0;
      let parentWeight = 0;
      const available = { common: 0, rare: 0, epic: 0 };
      for (let i = 0; i < profiles.length; i++) {
        const trait = profiles[i];
        available[trait.rarity] += remaining[i];
        if (parentTraits.has(trait.id)) {
          parentCount += remaining[i];
          parentWeight += remaining[i] * trait.weight;
        }
      }
      const inherit = inheritRate * Math.min(parentCount, 1);
      const epicRoll = epicChance * Math.min(available.epic, 1);
      const rareRoll = (epicChance + rareChance - epicRoll) * Math.min(available.rare, 1);
      const mutation = { epic: epicRoll, rare: rareRoll, common: 1 - epicRoll - rareRoll };
      for (let i = 0; i < profiles.length; i++) {
        const trait = profiles[i];
        const inherited = parentWeight && parentTraits.has(trait.id)
          ? inherit * remaining[i] * trait.weight / parentWeight : 0;
        const rolled = available[trait.rarity]
          ? (1 - inherit) * mutation[trait.rarity] * remaining[i] / available[trait.rarity] : 0;
        const chance = Math.min(remaining[i], inherited + rolled);
        remaining[i] -= chance;
        effects.production += chance * trait.production;
        effects.sale += chance * trait.sale;
        effects.rare += chance * trait.rare;
      }
    }
    return effects;
  }

  function score(game, profiles, a, b, program, goal) {
    let production = 0;
    let sale = 0;
    let rare = 0;
    let variant = 0;
    let slots = 0;
    const estimates = new Map();
    const prog = game.farmBreedPrograms[program];
    const variants = game.farmVariants[a.type] || [];

    for (const [name, chance] of variantOutcomes(game, a, b, program)) {
      const capacity = game.getBreedingTraitCapacity(a, b, prog, name);
      if (!estimates.has(capacity)) {
        estimates.set(capacity, estimateTraits(game, profiles, a, b, program, capacity));
      }
      const effects = estimates.get(capacity);
      const effect = variants.find((entry) => entry.name === name)?.effect;
      slots += chance * capacity;
      production += chance * (effects.production + (effect?.prodSpeed || 0));
      sale += chance * (effects.sale + (effect?.sellPrice || 0));
      rare += chance * effects.rare;
      variant += name ? chance : 0;
    }

    const balanced = production * 4 + sale * 2 + rare * 0.35 + variant * 0.55 + slots * 0.1;
    const priority = { production, rare, variant }[goal] ?? balanced;
    return { priority, balanced };
  }

  function recommend(game, animals, program, goal) {
    if (animals.length < 2 || !Object.hasOwn(game.farmBreedPrograms, program)) return [];
    const sorted = [...animals].sort((a, b) => a.id < b.id ? -1 : Number(a.id > b.id));
    const profiles = traitProfiles(game, sorted[0].type);
    let bestPair = [];
    let best = { priority: -Infinity, balanced: -Infinity };
    for (let i = 0; i < sorted.length - 1; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const a = sorted[i];
        const b = sorted[j];
        if (a.id === b.id) continue;
        // Long resolves Parent A's top trait first, so order can change the result.
        const orders = program === "long" ? [[a, b], [b, a]] : [[a, b]];
        for (const pair of orders) {
          const rating = score(game, profiles, ...pair, program, goal);
          if (rating.priority > best.priority + 1e-9 ||
              (Math.abs(rating.priority - best.priority) < 1e-9 && rating.balanced > best.balanced + 1e-9)) {
            bestPair = pair;
            best = rating;
          }
        }
      }
    }
    return bestPair;
  }

  function reason(game, pair, program, goal) {
    if (pair.length < 2) return "";
    const [a, b] = pair;
    const ids = new Set([...a.traits, ...b.traits]);
    const profiles = traitProfiles(game, a.type).filter(({ id }) => ids.has(id));
    const variantReason = a.variant && b.variant ? "Both parents have a variant" :
      a.variant || b.variant ? "One parent has a variant" : "";
    if (goal === "variant" && variantReason) return variantReason;
    if (goal === "production" && profiles.some(({ production }) => production > 0)) {
      return "Production traits in the parent pool";
    }
    if (goal === "rare" && profiles.some(({ rare }) => rare > 0)) {
      return "Rare traits in the parent pool";
    }
    if (ids.has("mentor")) return "Mentor adds an offspring trait slot";
    if ([a, b].some((parent) => parent.passport === "scholar" && parent.traits.length)) {
      return "A Scholar parent can pass down a trait";
    }
    if (variantReason) return variantReason;
    return ids.size > 1 ? "Multiple traits in the parent pool" : "Best available pair";
  }

  return { recommend, reason };
})();
