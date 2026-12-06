/* Tiny Kaiju v0.1 — idle tycoon loop, shop, save, PWA boot. */
(function (global) {
  "use strict";

  const SAVE_KEY = "tiny-kaiju-v1";
  const OFFLINE_CAP_MS = 3 * 60 * 60 * 1000;
  const HATCH_NEEDED = 5;

  const FORM_NAMES = {
    nature: { hatchling: "Hatchling", juvenile: "Sproutling", giant: "Forest Giant", mega: "Verdant Titan" },
    fire:   { hatchling: "Hatchling", juvenile: "Emberwyrm", giant: "Inferno Beast", mega: "Magma Mega" },
    ice:    { hatchling: "Hatchling", juvenile: "Frostling", giant: "Glacier Beast", mega: "Iceberg Mega" },
    robo:   { hatchling: "Hatchling", juvenile: "Boltbit", giant: "Mechasaur", mega: "Titan-X" },
  };

  const STAGE_XP = { hatchling: 0, juvenile: 70, giant: 280, mega: 1100 };
  const STAGE_ORDER = ["egg", "hatchling", "juvenile", "giant", "mega"];

  const CITIES = [
    { id: "village", name: "Village", cost: 0, stageReq: "hatchling", pay: 1, hp: 1, military: 0, build: 7 },
    { id: "town", name: "Town", cost: 360, stageReq: "juvenile", pay: 2.2, hp: 2.1, military: 0.12, build: 8 },
    { id: "city", name: "City", cost: 4200, stageReq: "giant", pay: 5.2, hp: 4.2, military: 0.55, build: 9 },
    { id: "metro", name: "Metropolis", cost: 28000, stageReq: "mega", pay: 13, hp: 8.5, military: 1, build: 10 },
  ];

  const FOODS = [
    { id: "berries", name: "Berries", desc: "A sweet little snack.", cost: 8, belly: 30, xp: 6, aff: null },
    { id: "fish", name: "Fish", desc: "Fills the belly fast.", cost: 22, belly: 55, xp: 12, aff: null },
    { id: "chili", name: "Chili", desc: "Spicy. Nudges a fire path.", cost: 32, belly: 36, xp: 10, aff: "fire", cls: "aff-fire" },
    { id: "icepop", name: "Ice Pop", desc: "Chilly. Nudges an ice path.", cost: 32, belly: 36, xp: 10, aff: "ice", cls: "aff-ice" },
    { id: "scrap", name: "Scrap", desc: "Crunchy. Nudges a robo path.", cost: 32, belly: 36, xp: 10, aff: "robo", cls: "aff-robo" },
    { id: "feast", name: "Feast", desc: "A huge meal. Big growth.", cost: 160, belly: 100, xp: 48, aff: null },
  ];

  const UPGRADES = [
    { id: "stomp", tab: "train", name: "Stomp Power", desc: "Harder taps, fatter payouts.", base: 16, scale: 1.36, max: 40 },
    { id: "tail", tab: "train", name: "Tail Swipe", desc: "Hits several buildings at once.", base: 75, scale: 1.4, max: 25, needStage: "juvenile" },
    { id: "breath", tab: "train", name: "Element Breath", desc: "A roaring blast of your element.", base: 150, scale: 1.44, max: 20, needStage: "juvenile" },
    { id: "aftershock", tab: "crew", name: "Aftershocks", desc: "The ground keeps rumbling.", base: 36, scale: 1.4, max: 40 },
    { id: "minions", tab: "crew", name: "Mini Minions", desc: "Tiny helpers stomp for you.", base: 110, scale: 1.44, max: 25 },
    { id: "horde", tab: "crew", name: "Stomp Horde", desc: "A crowd of little kaiju.", base: 520, scale: 1.5, max: 15, needUp: ["minions", 2] },
  ];

  const BUILDING_COLORS = {
    0: { bodies: ["#f0c27a", "#e8a87c", "#d9896a", "#c9d6a3", "#f3e2c0"], roofs: ["#b33c2a", "#6b3e1f", "#4a6b3a"] },
    1: { bodies: ["#d9c4a0", "#c27a5a", "#8fa4c8", "#e8d5a3", "#b0a090"], roofs: ["#6b3030", "#3a4a6b", "#4a3a28"] },
    2: { bodies: ["#7a8aa0", "#c4b8a0", "#5a6a80", "#9aa8b8", "#706070"], roofs: ["#3a3a48", "#2a2a30"] },
    3: { bodies: ["#2a3148", "#3a2858", "#1a2840", "#243048", "#402848"], roofs: ["#12141c"] },
  };

  let state;
  let tab = "snack";
  let hudDirty = true;
  let shopDirty = true;
  let saveTimer = 0;
  let hintTimer = 0;
  let cashFrac = 0;
  let tailCd = 0;
  let breathCd = 0;
  let breathAuto = 0;
  let minionCd = 0;
  let unitSpawnCd = 8;
  let pityCd = 0;
  let comboT = 0;
  let lastHudCash = -1;
  let suppressMsgT = 0;
  let started = false;

  const $ = (id) => document.getElementById(id);

  function freshState() {
    return {
      v: 1,
      cash: 0,
      totalEarned: 0,
      lifetimeEarned: 0,
      xp: 0,
      belly: 80,
      stage: "egg",
      hatchTaps: 0,
      hatchNeeded: HATCH_NEEDED,
      path: "nature",
      pathLocked: false,
      aff: { fire: 0, ice: 0, robo: 0 },
      city: 0,
      upgrades: { stomp: 0, tail: 0, breath: 0, aftershock: 0, minions: 0, horde: 0 },
      prestigeCount: 0,
      prestigeMult: 1,
      muted: false,
      lastSeen: Date.now(),
      totalStomps: 0,
      buildingsDestroyed: 0,
      hints: {},
      combo: 0,
      suppressed: 0,
      breathFx: 0,
      formName: "Egg",
      buildings: [],
      units: [],
    };
  }

  function formNameOf(st) {
    if (st.stage === "egg") return "Egg";
    const table = FORM_NAMES[st.path] || FORM_NAMES.nature;
    return table[st.stage] || st.stage;
  }

  function sizeMult(st) {
    return { egg: 0, hatchling: 1, juvenile: 1.55, giant: 2.5, mega: 4.0 }[st.stage] || 1;
  }

  function bellyMult(st) {
    if (st.stage === "egg") return 1;
    if (st.belly <= 0) return 0.35;
    if (st.belly < 22) return 0.65;
    return 1;
  }

  function cityPay(st) {
    return CITIES[st.city].pay;
  }

  function upEff(level, coeff) {
    const n = level || 0;
    if (n <= 5) return coeff * n;
    return coeff * (5 + Math.sqrt(n - 5) * 2.15);
  }

  function stompDamage(st) {
    return (5.5 + upEff(st.upgrades.stomp, 2.0)) * sizeMult(st) * bellyMult(st);
  }

  function stompPayout(st, destroyed) {
    const combo = 1 + Math.min(st.combo, 10) * 0.08;
    const base = (2.15 + upEff(st.upgrades.stomp, 0.3)) * cityPay(st) * st.prestigeMult * sizeMult(st) * bellyMult(st);
    let cash = base * combo;
    if (destroyed) cash += (7.5 + upEff(st.upgrades.stomp, 0.5)) * cityPay(st) * st.prestigeMult;
    return cash;
  }

  function passivePerSec(st) {
    if (st.stage === "egg") return 0;
    const u = st.upgrades;
    const raw =
      0.14 * sizeMult(st) +
      upEff(u.aftershock, 0.24) +
      upEff(u.minions, 0.36) +
      upEff(u.horde, 1.05) +
      upEff(u.tail, 0.08) +
      upEff(u.breath, 0.1);
    let rate = raw * cityPay(st) * st.prestigeMult * bellyMult(st);
    if (st.suppressed > 0) rate *= 0.6;
    return rate;
  }

  function upgradeCost(def, level) {
    return Math.floor(def.base * Math.pow(def.scale, level));
  }

  function nextStage(stage) {
    const i = STAGE_ORDER.indexOf(stage);
    return STAGE_ORDER[Math.min(STAGE_ORDER.length - 1, i + 1)];
  }

  function xpForNext(st) {
    if (st.stage === "egg") return 1;
    if (st.stage === "mega") return STAGE_XP.mega;
    const nxt = nextStage(st.stage);
    return STAGE_XP[nxt];
  }

  function xpProgress(st) {
    if (st.stage === "egg") return st.hatchTaps / st.hatchNeeded;
    if (st.stage === "mega") return 1;
    const cur = STAGE_XP[st.stage] || 0;
    const nxt = xpForNext(st);
    return clamp((st.xp - cur) / Math.max(1, nxt - cur), 0, 1);
  }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function fmt(n) {
    const sign = n < 0 ? "-" : "";
    n = Math.abs(n);
    if (n < 1000) {
      const r = n < 10 && n % 1 > 0.05 ? n.toFixed(1) : Math.floor(n).toString();
      return sign + "$" + r;
    }
    const units = ["K", "M", "B", "T"];
    let u = -1;
    while (n >= 1000 && u < units.length - 1) {
      n /= 1000;
      u++;
    }
    const digits = n >= 100 ? 0 : n >= 10 ? 1 : 2;
    return sign + "$" + n.toFixed(digits) + units[u];
  }

  function fmtRate(n) {
    return fmt(n) + "/s";
  }

  function grantCash(n) {
    if (!n || n <= 0) return 0;
    cashFrac += n;
    const cents = Math.floor(cashFrac * 100 + 1e-9);
    if (cents >= 1) {
      const add = cents / 100;
      state.cash = Math.round((state.cash + add) * 100) / 100;
      state.totalEarned = Math.round((state.totalEarned + add) * 100) / 100;
      state.lifetimeEarned = Math.round((state.lifetimeEarned + add) * 100) / 100;
      cashFrac -= add;
      hudDirty = true;
    }
    return n;
  }

  function spend(n) {
    if (state.cash < n) return false;
    state.cash -= n;
    hudDirty = true;
    shopDirty = true;
    return true;
  }

  function dominantPath(st) {
    const a = st.aff;
    const entries = [
      ["fire", a.fire],
      ["ice", a.ice],
      ["robo", a.robo],
    ].sort((x, y) => y[1] - x[1]);
    if (entries[0][1] >= 2 && entries[0][1] > entries[1][1]) return entries[0][0];
    return st.path === "nature" ? "nature" : st.path;
  }

  function maybeLockPath(st) {
    if (st.pathLocked) return;
    const d = dominantPath(st);
    if (d !== "nature") st.path = d;
    if (st.stage === "giant" || st.stage === "mega") {
      if (st.path !== "nature") st.pathLocked = true;
    }
  }

  function checkEvolve() {
    if (state.stage === "egg" || state.stage === "mega") return;
    const nxt = nextStage(state.stage);
    if (state.xp >= STAGE_XP[nxt]) {
      state.stage = nxt;
      maybeLockPath(state);
      state.formName = formNameOf(state);
      TKRender.playEvolveAnim();
      TKAudio.sfx.evolve();
      TKRender.burst(TKRender.size.kaijuX, TKRender.size.groundY - 60, TKRender.palettes[state.path].glow, 28, 180, 0.7);
      toast("Evolved into " + state.formName + "!");
      showHint("evolved-" + nxt, state.formName + " unlocked! New training may be ready.");
      if (nxt === "juvenile") showHint("path", "Snacks like Chili, Ice Pops, or Scrap can change your path.");
      shopDirty = true;
      hudDirty = true;
    }
  }

  function addXp(n) {
    if (state.stage === "egg") return;
    state.xp += n;
    checkEvolve();
    hudDirty = true;
  }

  /* ——— World ——— */
  function seedFor() {
    return (Math.random() * 1000) | 0;
  }

  function spawnBuildings(st) {
    const city = CITIES[st.city];
    const pack = BUILDING_COLORS[st.city];
    const count = city.build;
    const list = [];
    const margin = 8;
    const avail = Math.max(280, (TKRender.size.w || 360) - margin * 2);
    let x = margin;
    for (let i = 0; i < count; i++) {
      const w = 26 + Math.random() * (20 + st.city * 8);
      const h = 34 + Math.random() * (26 + st.city * 36) + (i % 3 === 0 ? 16 : 0);
      const hp = Math.round((11 + Math.random() * 9) * city.hp);
      const kinds = st.city === 0
        ? ["cottage", "shop", "cottage", "tower"]
        : st.city === 1
        ? ["shop", "cottage", "tower"]
        : ["office", "office", "tower"];
      list.push({
        x, w, h, hp, maxHp: hp, alive: true, rubble: 0, shake: 0, flash: 0,
        dropping: 1,
        color: pack.bodies[(Math.random() * pack.bodies.length) | 0],
        roof: pack.roofs[(Math.random() * pack.roofs.length) | 0],
        kind: kinds[(Math.random() * kinds.length) | 0],
        seed: seedFor(),
        respawn: 0,
      });
      x += w + 6 + Math.random() * 8;
    }
    // scale to fit
    const used = x - 6;
    const scale = used > avail ? avail / used : 1;
    if (scale < 1) {
      for (const b of list) {
        b.x *= scale;
        b.w *= scale;
      }
    }
    // nudge to the right so kaiju has some space on the left but still overlaps city
    const shift = Math.max(0, ((TKRender.size.w || 360) - (list.length ? list[list.length - 1].x + list[list.length - 1].w : 0) - margin) * 0.35);
    for (const b of list) b.x += shift;
    st.buildings = list;
    st.units = [];
  }

  function respawnBuilding(b, st) {
    const city = CITIES[st.city];
    const pack = BUILDING_COLORS[st.city];
    b.hp = b.maxHp = Math.round((11 + Math.random() * 9) * city.hp);
    b.alive = true;
    b.rubble = 0;
    b.shake = 0;
    b.flash = 0;
    b.dropping = 0.01;
    b.color = pack.bodies[(Math.random() * pack.bodies.length) | 0];
    b.roof = pack.roofs[(Math.random() * pack.roofs.length) | 0];
    b.h = 34 + Math.random() * (26 + st.city * 36);
  }

  function hitBuilding(b, dmg, st, source) {
    if (!b || !b.alive) return 0;
    b.hp -= dmg;
    b.shake = 5;
    b.flash = 0.12;
    const size = TKRender.size;
    const cx = b.x + b.w / 2;
    const cy = size.groundY - b.h * 0.5;
    if (b.hp <= 0) {
      b.alive = false;
      b.hp = 0;
      b.rubble = 0.9;
      b.respawn = (st.buildings.filter((x) => x.alive).length <= 1 ? 0.8 : 2.2) + Math.random() * 1.2;
      st.buildingsDestroyed += 1;
      const pay = stompPayout(st, true);
      grantCash(pay);
      if (source !== "auto") {
        TKRender.floater(cx, cy, "+" + fmt(pay), "#ffe08a");
        TKRender.coins(cx, cy, source === "tap" ? 5 : 3);
        TKAudio.sfx.collapse();
        TKAudio.sfx.coin();
      }
      TKRender.dust(cx, size.groundY, source === "auto" ? 3 : 8);
      TKRender.burst(cx, cy, "#d9c4a0", source === "auto" ? 4 : 10, 90, 0.4);
      TKRender.shake(source === "tap" ? 5 : 3);
      return pay;
    }
    return 0;
  }

  function pickBuildingNear(x) {
    const list = state.buildings.filter((b) => b.alive);
    if (!list.length) return null;
    if (x == null) return list[(Math.random() * list.length) | 0];
    let best = list[0], bestD = 1e9;
    for (const b of list) {
      const cx = b.x + b.w / 2;
      const d = Math.abs(cx - x);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }

  function doStomp(x, auto) {
    if (state.stage === "egg") return;
    const dmg = stompDamage(state) * (auto ? 0.45 : 1);
    const target = pickBuildingNear(x);
    if (!target) return;
    if (!auto) {
      state.totalStomps += 1;
      state.combo = Math.min(12, state.combo + 1);
      comboT = 1.15;
      TKRender.playStompAnim(state.combo >= 6 || state.stage === "mega");
      TKAudio.sfx.stomp(state.combo >= 6 || state.stage === "giant" || state.stage === "mega");
      const size = TKRender.size;
      TKRender.dust(size.kaijuX + 20, size.groundY, 6);
      TKRender.fx.kaiju.lookX = x != null && x > size.kaijuX ? 2 : -1;
      addXp(0.2 * bellyMult(state));
    }
    const destroyed = hitBuilding(target, dmg, state, auto ? "auto" : "tap");
    if (!destroyed) {
      const pay = stompPayout(state, false) * (auto ? 0.4 : 1);
      grantCash(pay);
      if (!auto) {
        TKRender.floater(target.x + target.w / 2, TKRender.size.groundY - target.h - 8, "+" + fmt(pay), "#fff6e8");
      }
    }
    // splash damage with tail while tapping sometimes
    if (!auto && state.upgrades.tail > 0 && Math.random() < 0.12 + state.upgrades.tail * 0.02) {
      doTail(true);
    }
    // stomp military if nearby
    stompUnits(x, dmg * 0.8);
    hudDirty = true;
  }

  function doTail(fromTap) {
    if (state.upgrades.tail <= 0 || state.stage === "egg") return;
    const dmg = stompDamage(state) * (0.7 + state.upgrades.tail * 0.08);
    const live = state.buildings.filter((b) => b.alive).slice(0, 3 + Math.min(3, state.upgrades.tail >> 2));
    let got = 0;
    for (const b of live) got += hitBuilding(b, dmg, state, "tail") || stompPayout(state, false) * 0.5;
    if (!fromTap && got >= 0) {
      TKRender.playStompAnim(false);
      TKAudio.sfx.stomp(false);
    }
    if (live.length) {
      const mid = live[(live.length / 2) | 0];
      TKRender.floater(mid.x, TKRender.size.groundY - mid.h - 20, "SWIPE!", "#ffc857");
    }
  }

  function breathName(st) {
    return { nature: "Gust Breath", fire: "Fire Breath", ice: "Frost Breath", robo: "Laser Breath" }[st.path] || "Element Breath";
  }

  function doBreath(manual) {
    if (state.upgrades.breath <= 0 || state.stage === "egg") return false;
    if (breathCd > 0) return false;
    const dmg = stompDamage(state) * (1.6 + state.upgrades.breath * 0.15);
    for (const b of state.buildings) {
      if (b.alive) hitBuilding(b, dmg, state, "breath");
    }
    for (const u of state.units) {
      if (u.alive) {
        u.hp -= dmg;
        u.flash = 0.15;
        if (u.hp <= 0) killUnit(u);
      }
    }
    state.breathFx = 0.45;
    breathCd = Math.max(5.5, 10 - state.upgrades.breath * 0.25);
    breathAuto = breathCd;
    TKRender.playRoarAnim();
    TKAudio.sfx.breath(state.path);
    TKAudio.sfx.roar(state.path);
    TKRender.shake(7);
    TKRender.floater(TKRender.size.kaijuX + 40, TKRender.size.groundY - 100, breathName(state) + "!", TKRender.palettes[state.path].glow);
    shopDirty = true;
    return true;
  }

  function killUnit(u) {
    u.alive = false;
    u.fade = 0.7;
    const pay = 18 * cityPay(state) * state.prestigeMult;
    grantCash(pay);
    TKRender.floater(u.x, (u.y || TKRender.size.groundY) - 24, "+" + fmt(pay), "#ff6b4a");
    TKRender.burst(u.x, u.y || TKRender.size.groundY - 10, "#ffc857", 12, 140, 0.45);
    TKAudio.sfx.boom();
  }

  function stompUnits(x, dmg) {
    for (const u of state.units) {
      if (!u.alive) continue;
      const ux = u.x;
      const px = x == null ? TKRender.size.kaijuX : x;
      if (Math.abs(ux - px) < 70 || x == null) {
        u.hp -= dmg;
        u.flash = 0.12;
        if (u.hp <= 0) killUnit(u);
      }
    }
  }

  function spawnUnit() {
    const mil = CITIES[state.city].military;
    if (mil <= 0) return;
    const w = TKRender.size.w || 360;
    const kind = state.city >= 3 && Math.random() < 0.5 ? "jet" : "tank";
    const fromLeft = Math.random() < 0.5;
    state.units.push({
      kind,
      x: fromLeft ? -30 : w + 30,
      y: kind === "jet" ? (TKRender.size.h * 0.28 + Math.random() * 40) : TKRender.size.groundY,
      vx: (fromLeft ? 1 : -1) * (kind === "jet" ? 70 : 28),
      hp: 18 * CITIES[state.city].hp,
      maxHp: 18 * CITIES[state.city].hp,
      alive: true,
      fade: 0,
      fireCd: 1.2 + Math.random(),
      flash: 0,
    });
  }

  /* ——— Actions ——— */
  function hatchTap() {
    if (state.stage !== "egg") return;
    state.hatchTaps += 1;
    TKAudio.sfx.crack();
    TKRender.shake(3);
    const size = TKRender.size;
    TKRender.burst(size.w * 0.5, size.groundY - 50, "#ffe9b8", 8, 80, 0.4);
    hudDirty = true;
    if (state.hatchTaps >= state.hatchNeeded) {
      state.stage = "hatchling";
      state.formName = formNameOf(state);
      state.belly = 80;
      state.xp = 0;
      grantCash(6);
      TKRender.playHatchAnim();
      TKAudio.sfx.hatch();
      TKRender.burst(size.w * 0.5, size.groundY - 40, "#5cdb6f", 24, 160, 0.7);
      $("title-card").classList.add("hide");
      toast("It's a kaiju!");
      showHint("stomp", "Tap the village to stomp! Earn cash for snacks and training.");
      shopDirty = true;
    } else {
      const left = state.hatchNeeded - state.hatchTaps;
      showHint("hatch", left === 1 ? "One more tap!" : "Keep tapping the egg…");
    }
  }

  function onStagePointer(ev) {
    ev.preventDefault();
    TKAudio.unlock();
    const pt = TKRender.localToCanvas(ev.clientX, ev.clientY);
    if (state.stage === "egg") {
      hatchTap();
      return;
    }
    doStomp(pt.x, false);
    maybeHintsAfterStomp();
  }

  function maybeHintsAfterStomp() {
    if (!state.hints.feed && state.cash >= 8 && state.belly < 70) {
      showHint("feed", "Buy a snack to keep your kaiju strong.");
    }
    if (!state.hints.train && state.cash >= 14 && state.upgrades.stomp === 0) {
      showHint("train", "Train Stomp Power to earn more from every tap.");
    }
    if (!state.hints.crew && state.cash >= 28 && state.upgrades.aftershock === 0) {
      showHint("crew", "Aftershocks earn cash even while you watch.");
    }
  }

  function buyFood(id) {
    if (state.stage === "egg") { deny(); return; }
    const food = FOODS.find((f) => f.id === id);
    if (!food) return;
    if (!spend(food.cost)) { deny(); return; }
    state.belly = clamp(state.belly + food.belly, 0, 100);
    addXp(food.xp);
    if (food.aff) {
      if (state.pathLocked && food.aff !== state.path) {
        // still feeds, small affinity only if not locked
      } else {
        state.aff[food.aff] += 1;
        maybeLockPath(state);
        state.formName = formNameOf(state);
      }
    }
    TKAudio.sfx.eat();
    TKAudio.sfx.buy();
    TKRender.playEatAnim();
    toast(food.aff ? ("Mmm, " + food.name.toLowerCase() + "… " + pathHint()) : "Yum!");
    showHint("feed", null, true);
    shopDirty = true;
    hudDirty = true;
  }

  function pathHint() {
    const d = dominantPath(state);
    if (d === "nature") return "A path is forming.";
    const names = { fire: "Fire", ice: "Ice", robo: "Robo" };
    return names[d] + " path is leading!";
  }

  function upgradeUnlocked(def) {
    if (state.stage === "egg") return false;
    if (def.needStage && STAGE_ORDER.indexOf(state.stage) < STAGE_ORDER.indexOf(def.needStage)) return false;
    if (def.needUp) {
      const [id, lvl] = def.needUp;
      if ((state.upgrades[id] || 0) < lvl) return false;
    }
    return true;
  }

  function buyUpgrade(id) {
    const def = UPGRADES.find((u) => u.id === id);
    if (!def) return;
    if (!upgradeUnlocked(def)) { deny(); return; }
    const lvl = state.upgrades[id] || 0;
    if (lvl >= def.max) return;
    const cost = upgradeCost(def, lvl);
    if (!spend(cost)) { deny(); return; }
    state.upgrades[id] = lvl + 1;
    TKAudio.sfx.buy();
    toast(def.name + " +" + (lvl + 1) + "!");
    if (id === "stomp") showHint("train", null, true);
    if (id === "aftershock") showHint("crew", null, true);
    if (id === "breath") {
      breathCd = 0.4;
      shopDirty = true;
    }
    shopDirty = true;
    hudDirty = true;
  }

  function cityUnlocked(i) {
    const c = CITIES[i];
    if (i <= state.city) return false;
    if (i !== state.city + 1) return false;
    return STAGE_ORDER.indexOf(state.stage) >= STAGE_ORDER.indexOf(c.stageReq);
  }

  function migrate(i) {
    if (!cityUnlocked(i)) { deny(); return; }
    const c = CITIES[i];
    if (!spend(c.cost)) { deny(); return; }
    state.city = i;
    spawnBuildings(state);
    TKAudio.sfx.migrate();
    TKRender.playRoarAnim();
    TKAudio.sfx.roar(state.path);
    toast("The kaiju marches to " + c.name + "!");
    showHint("map-" + c.id, c.name + " has tougher buildings and bigger payouts.");
    if (c.military > 0.3) showHint("army", "The military is fighting back. Stomp tanks and jets for bonus cash!");
    shopDirty = true;
    hudDirty = true;
  }

  function prestigeReady() {
    return state.stage === "mega" && state.totalEarned >= 8000;
  }

  function prestigeGain(st) {
    const stageBonus = { egg: 0, hatchling: 0.05, juvenile: 0.15, giant: 0.3, mega: 0.5 }[st.stage] || 0;
    const cityBonus = st.city * 0.15;
    return Math.round((0.3 + stageBonus + cityBonus) * 100) / 100;
  }

  function doPrestige() {
    if (!prestigeReady()) return;
    const gain = prestigeGain(state);
    const keepMult = state.prestigeMult + gain;
    const keepCount = state.prestigeCount + 1;
    const keepLife = state.lifetimeEarned;
    const muted = state.muted;
    state = freshState();
    state.prestigeMult = keepMult;
    state.prestigeCount = keepCount;
    state.lifetimeEarned = keepLife;
    state.muted = muted;
    spawnBuildings(state);
    $("title-card").classList.remove("hide");
    $("title-sub").textContent = "A new egg, stronger than before";
    TKAudio.sfx.prestige();
    toast("A new egg… multiplier x" + keepMult.toFixed(2));
    shopDirty = true;
    hudDirty = true;
    saveNow();
  }

  function deny() {
    TKAudio.sfx.deny();
    const wrap = $("cash-wrap");
    wrap.classList.remove("pop");
    void wrap.offsetWidth;
    wrap.classList.add("pop");
  }

  /* ——— UI ——— */
  function toast(msg) {
    showHint("toast-" + Date.now(), msg, false, 2.1);
  }

  function showHint(id, msg, dismiss, ttl) {
    if (dismiss) {
      if (state.hints[id]) return;
      state.hints[id] = true;
      const el = $("hint");
      if (el.dataset.id === id) el.classList.add("hidden");
      return;
    }
    if (!msg) return;
    if (id && !id.startsWith("toast-") && state.hints[id]) return;
    const el = $("hint");
    el.textContent = msg;
    el.dataset.id = id || "";
    el.classList.remove("hidden");
    hintTimer = ttl || 4.5;
    if (id && !id.startsWith("toast-")) state.hints[id] = true;
  }

  function renderShop() {
    const shop = $("shop");
    shop.dataset.tab = tab;
    const bits = [];
    if (state.stage === "egg") {
      bits.push(`<div class="empty-note">Hatch your kaiju to shop for snacks, training, and a crew.</div>`);
      shop.innerHTML = bits.join("");
      shopDirty = false;
      return;
    }
    if (tab === "snack") {
      for (const f of FOODS) {
        const can = state.cash >= f.cost;
        bits.push(`<button type="button" class="item ${can ? "" : "cant"} ${f.cls || ""}" data-buy="food:${f.id}">
          <span class="name">${esc(f.name)}</span>
          <span class="desc">${esc(f.desc)}</span>
          <span class="price">${fmt(f.cost)}</span>
        </button>`);
      }
    } else if (tab === "train" || tab === "crew") {
      const rows = UPGRADES.filter((u) => u.tab === tab);
      for (const u of rows) {
        const lvl = state.upgrades[u.id] || 0;
        const open = upgradeUnlocked(u);
        const maxed = lvl >= u.max;
        const cost = maxed ? 0 : upgradeCost(u, lvl);
        const can = open && !maxed && state.cash >= cost;
        let lock = "";
        if (!open && u.needStage) lock = "Need " + u.needStage;
        if (!open && u.needUp) lock = "Need Minions " + u.needUp[1];
        const name = u.id === "breath" ? breathName(state) : u.name;
        bits.push(`<button type="button" class="item ${can ? "" : "cant"} ${open ? "" : "locked"}" data-buy="up:${u.id}" ${open && !maxed ? "" : "disabled"}>
          <span class="name">${esc(name)}</span>
          <span class="desc">${esc(open ? u.desc : lock)}</span>
          <span class="price">${maxed ? "MAX" : fmt(cost)}</span>
          ${lvl ? `<span class="badge">Lv ${lvl}</span>` : ""}
        </button>`);
      }
    } else if (tab === "map") {
      for (let i = 0; i < CITIES.length; i++) {
        const c = CITIES[i];
        if (i === state.city) {
          bits.push(`<button type="button" class="item special" disabled>
            <span class="name">${esc(c.name)}</span>
            <span class="desc">You are stomping here.</span>
            <span class="price">Current home</span>
          </button>`);
          continue;
        }
        const stageOk = STAGE_ORDER.indexOf(state.stage) >= STAGE_ORDER.indexOf(c.stageReq);
        const next = i === state.city + 1;
        const can = next && stageOk && state.cash >= c.cost;
        let desc = "Pay " + fmt(c.cost) + " to march here.";
        if (!next && i > state.city) desc = "Unlock the city before this first.";
        if (!stageOk) desc = "Need " + cap(c.stageReq) + " form.";
        if (i < state.city) desc = "Already stomped through.";
        bits.push(`<button type="button" class="item ${can ? "" : "cant"} ${i < state.city ? "locked" : ""}" data-buy="city:${i}" ${can ? "" : "disabled"}>
          <span class="name">${esc(c.name)}</span>
          <span class="desc">${esc(desc)}</span>
          <span class="price">${i < state.city ? "Done" : fmt(c.cost)}</span>
        </button>`);
      }
      if (prestigeReady()) {
        const g = prestigeGain(state);
        bits.push(`<button type="button" class="item special" data-buy="prestige">
          <span class="name">Lay a New Egg</span>
          <span class="desc">Start over with a permanent +${(g * 100) | 0}% multiplier. Now x${state.prestigeMult.toFixed(2)}.</span>
          <span class="price">Prestige</span>
        </button>`);
      } else if (state.stage === "mega") {
        bits.push(`<div class="empty-note">Keep stomping — lay a new egg after earning ${fmt(8000)} in this life (${fmt(state.totalEarned)} so far).</div>`);
      } else {
        bits.push(`<div class="empty-note">Reach Mega form to lay a new egg and keep a permanent multiplier.</div>`);
      }
    }
    shop.innerHTML = bits.join("");
    shopDirty = false;
  }

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function updateHUD() {
    const cashEl = $("cash");
    const shown = fmt(state.cash);
    if (shown !== cashEl.textContent) {
      cashEl.textContent = shown;
      const wrap = $("cash-wrap");
      wrap.classList.remove("pop");
      void wrap.offsetWidth;
      wrap.classList.add("pop");
    }
    $("city-chip").textContent = CITIES[state.city].name;
    $("growth-label").textContent = state.formName || formNameOf(state);
    $("growth-fill").style.width = (xpProgress(state) * 100).toFixed(1) + "%";
    const belly = $("belly-fill");
    belly.style.width = (state.stage === "egg" ? 0 : state.belly).toFixed(1) + "%";
    belly.classList.toggle("low", state.stage !== "egg" && state.belly < 22);
    $("btn-mute").textContent = state.muted ? "🔇" : "🔊";
    $("btn-mute").setAttribute("aria-label", state.muted ? "Unmute sound" : "Mute sound");

    const rate = passivePerSec(state);
    const inc = $("income-chip");
    if (state.stage !== "egg" && rate > 0.15) {
      inc.classList.remove("hidden");
      $("income-rate").textContent = fmtRate(rate);
    } else inc.classList.add("hidden");

    const combo = $("combo");
    if (state.combo >= 3 && state.stage !== "egg") {
      combo.classList.remove("hidden");
      combo.textContent = "x" + (1 + Math.min(state.combo, 10) * 0.08).toFixed(2);
    } else combo.classList.add("hidden");

    const breathBtn = $("btn-breath");
    if (state.upgrades.breath > 0 && state.stage !== "egg") {
      breathBtn.classList.remove("hidden");
      breathBtn.textContent = breathCd > 0 ? breathName(state) + " " + Math.ceil(breathCd) + "s" : breathName(state);
      breathBtn.classList.toggle("ready", breathCd <= 0);
      breathBtn.classList.toggle("cooling", breathCd > 0);
    } else breathBtn.classList.add("hidden");

    $("belly-meter").style.opacity = state.stage === "egg" ? "0.35" : "1";
    hudDirty = false;
    lastHudCash = state.cash;
  }

  /* ——— Tick ——— */
  function tick(dt) {
    state.breathFx = Math.max(0, state.breathFx - dt);
    state.suppressed = Math.max(0, state.suppressed - dt);
    if (comboT > 0) {
      comboT -= dt;
      if (comboT <= 0) state.combo = 0;
    }
    if (hintTimer > 0) {
      hintTimer -= dt;
      if (hintTimer <= 0) $("hint").classList.add("hidden");
    }

    if (state.stage !== "egg") {
      // belly drain
      const drain = 0.42 * dt;
      state.belly = clamp(state.belly - drain, 0, 100);

      // passive income
      grantCash(passivePerSec(state) * dt);

      // auto skills
      if (state.upgrades.tail > 0) {
        tailCd -= dt;
        if (tailCd <= 0) {
          doTail(false);
          tailCd = Math.max(3.2, 5.4 - state.upgrades.tail * 0.12);
        }
      }
      if (state.upgrades.breath > 0) {
        breathCd = Math.max(0, breathCd - dt);
        breathAuto -= dt;
        if (breathAuto <= 0 && breathCd <= 0) doBreath(false);
      }
      const minionRate = state.upgrades.minions + state.upgrades.horde * 3;
      if (minionRate > 0) {
        minionCd -= dt;
        const interval = Math.max(0.35, 1.4 / Math.sqrt(minionRate));
        if (minionCd <= 0) {
          doStomp(null, true);
          minionCd = interval;
        }
      }

      // buildings
      for (const b of state.buildings) {
        if (b.flash > 0) b.flash -= dt;
        if (b.shake > 0) b.shake = Math.max(0, b.shake - dt * 18);
        if (b.dropping < 1) b.dropping = clamp(b.dropping + dt * 4, 0, 1);
        if (!b.alive) {
          b.rubble = Math.max(0, b.rubble - dt * 0.25);
          b.respawn -= dt;
          if (b.respawn <= 0) respawnBuilding(b, state);
        }
      }

      // military
      const mil = CITIES[state.city].military;
      if (mil > 0) {
        unitSpawnCd -= dt * (0.6 + mil);
        if (unitSpawnCd <= 0 && state.units.filter((u) => u.alive).length < 1 + (state.city >= 3 ? 2 : 1)) {
          spawnUnit();
          unitSpawnCd = 9 / (0.5 + mil);
        }
      }
      const w = TKRender.size.w || 360;
      for (const u of state.units) {
        if (u.flash > 0) u.flash -= dt;
        if (!u.alive) {
          u.fade -= dt;
          continue;
        }
        u.x += u.vx * dt;
        if (u.kind === "jet") u.y += Math.sin(u.x / 40) * 0.4;
        if (u.x < -80 || u.x > w + 80) {
          u.alive = false;
          u.fade = 0;
        }
        u.fireCd -= dt;
        if (u.fireCd <= 0) {
          u.fireCd = 2.2 + Math.random() * 1.2;
          u.flash = 0.15;
          state.suppressed = Math.max(state.suppressed, 2.4);
          TKAudio.sfx.boom();
          if (suppressMsgT <= 0) {
            TKRender.floater(u.x, (u.y || TKRender.size.groundY) - 30, "Incoming!", "#ff6b4a");
            suppressMsgT = 3;
          }
        }
      }
      state.units = state.units.filter((u) => u.alive || u.fade > 0);
      if (suppressMsgT > 0) suppressMsgT -= dt;

      // pity snack
      const cheapest = FOODS[0].cost;
      if (state.belly < 12 && state.cash < cheapest) {
        pityCd += dt;
        if (pityCd > 38) {
          pityCd = 0;
          state.belly = clamp(state.belly + 32, 0, 100);
          toast("Your kaiju found a snack in the rubble!");
          TKAudio.sfx.eat();
        }
      } else pityCd = 0;

      if (state.belly < 18 && !state.hints.hungry) {
        showHint("hungry", "Your kaiju is hungry — stomps get weaker until it eats.");
      }
    }

    saveTimer += dt;
    if (saveTimer > 2) {
      saveTimer = 0;
      saveNow();
    }
  }

  /* ——— Save / offline ——— */
  function serialize() {
    const copy = {
      v: 1,
      cash: state.cash,
      totalEarned: state.totalEarned,
      lifetimeEarned: state.lifetimeEarned,
      xp: state.xp,
      belly: state.belly,
      stage: state.stage,
      hatchTaps: state.hatchTaps,
      hatchNeeded: state.hatchNeeded,
      path: state.path,
      pathLocked: state.pathLocked,
      aff: state.aff,
      city: state.city,
      upgrades: state.upgrades,
      prestigeCount: state.prestigeCount,
      prestigeMult: state.prestigeMult,
      muted: state.muted,
      lastSeen: state.lastSeen || Date.now(),
      totalStomps: state.totalStomps,
      buildingsDestroyed: state.buildingsDestroyed,
      hints: state.hints,
    };
    return JSON.stringify(copy);
  }

  function persist() {
    try {
      localStorage.setItem(SAVE_KEY, serialize());
    } catch (err) {
      /* private mode etc. */
    }
  }

  function saveNow() {
    state.lastSeen = Date.now();
    persist();
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (err) {
      return null;
    }
  }

  function applySave(data) {
    const s = freshState();
    if (!data || typeof data !== "object") return s;
    const keys = ["cash","totalEarned","lifetimeEarned","xp","belly","stage","hatchTaps","hatchNeeded","path","pathLocked","city","prestigeCount","prestigeMult","muted","totalStomps","buildingsDestroyed"];
    for (const k of keys) if (data[k] != null) s[k] = data[k];
    if (data.aff) s.aff = { fire: data.aff.fire || 0, ice: data.aff.ice || 0, robo: data.aff.robo || 0 };
    if (data.upgrades) s.upgrades = Object.assign(s.upgrades, data.upgrades);
    if (data.hints) s.hints = data.hints;
    s.lastSeen = data.lastSeen || Date.now();
    s.formName = formNameOf(s);
    s.cash = Math.max(0, +s.cash || 0);
    s.belly = clamp(+s.belly || 0, 0, 100);
    if (!STAGE_ORDER.includes(s.stage)) s.stage = "egg";
    if (!CITIES[s.city]) s.city = 0;
    return s;
  }

  function applyOffline(st, now) {
    const elapsed = Math.min(Math.max(0, now - (st.lastSeen || now)), OFFLINE_CAP_MS);
    if (elapsed < 15_000 || st.stage === "egg") return { earned: 0, elapsed };
    const rate = passivePerSec(st);
    // Discount: belly would drain after a while
    const seconds = elapsed / 1000;
    const full = Math.min(seconds, st.belly > 0 ? st.belly / 0.42 : 0);
    const rest = Math.max(0, seconds - full);
    const earned = rate * full * 0.9 + rate * 0.35 * rest * 0.9;
    if (earned >= 1) {
      st.cash += earned;
      st.totalEarned += earned;
      st.lifetimeEarned += earned;
    }
    // belly after offline
    st.belly = clamp(st.belly - 0.42 * seconds, 0, 100);
    return { earned, elapsed };
  }

  function showOffline(earned, elapsed) {
    const hours = elapsed / 3600000;
    const timeLabel = hours >= 1
      ? hours.toFixed(1) + " hours"
      : Math.max(1, Math.round(elapsed / 60000)) + " minutes";
    openModal({
      title: "While you were away…",
      body: `<p>Your kaiju kept stomping for ${esc(timeLabel)}.</p><div class="big-cash">${esc(fmt(earned))}</div>`,
      actions: [{ label: "Nice", primary: true, id: "ok" }],
    });
  }

  function openModal({ title, body, actions }) {
    $("modal-title").textContent = title;
    $("modal-body").innerHTML = body;
    const box = $("modal-actions");
    box.innerHTML = "";
    for (const a of actions) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = a.primary ? "btn-primary" : "btn-ghost";
      b.textContent = a.label;
      b.dataset.act = a.id;
      box.appendChild(b);
    }
    $("overlay").classList.remove("hidden");
  }

  function closeModal() {
    $("overlay").classList.add("hidden");
  }

  function openSettings() {
    openModal({
      title: "Tiny Kaiju",
      body: `<div class="settings-list">
        <p>Raise a baby monster from egg to city-stomper. Feed it, train it, and watch it grow.</p>
        <p><strong>Add to Home Screen (iPhone)</strong><br>
        1. Open this page in Safari<br>
        2. Tap the Share button<br>
        3. Tap Add to Home Screen<br>
        4. Tap Add</p>
        <p>Sound is ${state.muted ? "off" : "on"}. Prestiges: ${state.prestigeCount}. Lifetime: ${fmt(state.lifetimeEarned)}.</p>
      </div>`,
      actions: [
        { label: state.muted ? "Unmute sound" : "Mute sound", id: "mute", primary: true },
        { label: "Close", id: "ok" },
        { label: "Reset save", id: "reset" },
      ],
    });
  }

  function confirmReset() {
    openModal({
      title: "Reset this world?",
      body: "<p>This wipes your kaiju, cash, and prestige. You can't undo it.</p>",
      actions: [
        { label: "Cancel", id: "ok", primary: true },
        { label: "Reset everything", id: "reset-yes" },
      ],
    });
  }

  function confirmPrestige() {
    const g = prestigeGain(state);
    openModal({
      title: "Lay a New Egg?",
      body: `<p>Your kaiju will start over as an egg. You'll keep a permanent multiplier of <strong>x${(state.prestigeMult + g).toFixed(2)}</strong> (now x${state.prestigeMult.toFixed(2)}).</p>`,
      actions: [
        { label: "Lay the egg", id: "prestige-yes", primary: true },
        { label: "Not yet", id: "ok" },
      ],
    });
  }

  function hardReset() {
    state = freshState();
    spawnBuildings(state);
    $("title-card").classList.remove("hide");
    $("title-sub").textContent = "Tap the egg to hatch";
    TKAudio.setMuted(false);
    shopDirty = true;
    hudDirty = true;
    saveNow();
    toast("A fresh egg appears.");
  }

  /* ——— Loop / boot ——— */
  let lastTs = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
    lastTs = ts;
    tick(dt);
    TKRender.render(state, dt);
    if (hudDirty || Math.abs(state.cash - lastHudCash) > 0.05) updateHUD();
    if (shopDirty) renderShop();
  }

  function bind() {
    const canvas = $("stage");
    canvas.addEventListener("pointerdown", onStagePointer);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    $("btn-mute").addEventListener("click", () => {
      TKAudio.unlock();
      state.muted = !state.muted;
      TKAudio.setMuted(state.muted);
      hudDirty = true;
      saveNow();
    });
    $("btn-settings").addEventListener("click", () => {
      TKAudio.unlock();
      openSettings();
    });
    $("btn-breath").addEventListener("click", (e) => {
      e.stopPropagation();
      TKAudio.unlock();
      if (!doBreath(true)) deny();
      hudDirty = true;
    });
    $("tabs").addEventListener("click", (e) => {
      const btn = e.target.closest(".tab");
      if (!btn) return;
      TKAudio.unlock();
      tab = btn.dataset.tab;
      for (const t of document.querySelectorAll(".tab")) t.classList.toggle("on", t === btn);
      shopDirty = true;
      renderShop();
    });
    $("shop").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-buy]");
      if (!btn) return;
      TKAudio.unlock();
      const [kind, id] = btn.dataset.buy.split(":");
      if (kind === "food") buyFood(id);
      else if (kind === "up") buyUpgrade(id);
      else if (kind === "city") migrate(+id);
      else if (kind === "prestige") confirmPrestige();
    });
    $("overlay").addEventListener("click", (e) => {
      if (e.target.id === "overlay") closeModal();
      const btn = e.target.closest("[data-act]");
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === "ok") closeModal();
      if (act === "mute") {
        state.muted = !state.muted;
        TKAudio.setMuted(state.muted);
        hudDirty = true;
        closeModal();
      }
      if (act === "reset") confirmReset();
      if (act === "reset-yes") {
        closeModal();
        hardReset();
      }
      if (act === "prestige-yes") {
        closeModal();
        doPrestige();
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) saveNow();
      else {
        const off = applyOffline(state, Date.now());
        state.lastSeen = Date.now();
        if (off.earned >= 1) {
          hudDirty = true;
          showOffline(off.earned, off.elapsed);
        }
      }
    });
    global.addEventListener("pagehide", saveNow);
  }

  function registerSW() {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  function boot() {
    if (started) return;
    started = true;
    TKRender.mount($("stage"));
    const saved = loadSave();
    let offline = { earned: 0, elapsed: 0 };
    if (saved) {
      state = applySave(saved);
      offline = applyOffline(state, Date.now());
      state.lastSeen = Date.now();
    } else {
      state = freshState();
    }
    TKAudio.setMuted(!!state.muted);
    spawnBuildings(state);
    if (state.stage !== "egg") $("title-card").classList.add("hide");
    bind();
    renderShop();
    updateHUD();
    requestAnimationFrame(frame);
    registerSW();
    if (offline.earned >= 1) {
      // delay a tick so the canvas is up
      setTimeout(() => showOffline(offline.earned, offline.elapsed), 350);
    } else if (state.stage === "egg") {
      showHint("hatch", "Tap the egg to hatch!");
    }
  }

  /* ——— QA / debug hooks ——— */
  function snapshot() {
    return {
      cash: state.cash,
      stage: state.stage,
      path: state.path,
      city: state.city,
      xp: state.xp,
      belly: state.belly,
      upgrades: { ...state.upgrades },
      prestigeMult: state.prestigeMult,
      prestigeCount: state.prestigeCount,
      totalEarned: state.totalEarned,
      totalStomps: state.totalStomps,
      buildingsDestroyed: state.buildingsDestroyed,
      passive: passivePerSec(state),
      formName: state.formName,
    };
  }

  function simulate(seconds, opts) {
    const o = Object.assign({ tapsPerSec: 2.2, dt: 0.1, buy: true }, opts || {});
    const steps = Math.ceil(seconds / o.dt);
    const log = [];
    let lastStage = state.stage;
    let lastCity = state.city;
    let stalled = 0;
    let cashWas = state.cash;
    for (let i = 0; i < steps; i++) {
      if (state.stage === "egg") hatchTap();
      else {
        const taps = o.tapsPerSec * o.dt;
        let acc = (simulate._frac || 0) + taps;
        while (acc >= 1) {
          doStomp(null, false);
          acc -= 1;
        }
        simulate._frac = acc;
        if (o.buy) autoBuy();
      }
      tick(o.dt);
      if (state.stage !== lastStage) {
        log.push({ t: (i + 1) * o.dt, event: "evolve", stage: state.stage, form: state.formName, cash: state.cash });
        lastStage = state.stage;
      }
      if (state.city !== lastCity) {
        log.push({ t: (i + 1) * o.dt, event: "migrate", city: CITIES[state.city].name, cash: state.cash });
        lastCity = state.city;
      }
      if (state.stage !== "egg") {
        if (state.cash <= cashWas + 0.001 && passivePerSec(state) < 0.05 && state.belly <= 0) stalled += o.dt;
        else stalled = 0;
      }
      cashWas = state.cash;
      if (stalled > 20) {
        log.push({ t: (i + 1) * o.dt, event: "stall", cash: state.cash, belly: state.belly });
        break;
      }
    }
    simulate._frac = 0;
    return { seconds, snap: snapshot(), log, stalled: stalled > 20 };
  }

  function autoBuy() {
    if (state.stage === "egg") return;
    // keep belly up
    if (state.belly < 45) {
      const options = FOODS.filter((f) => state.cash >= f.cost).sort((a, b) => a.cost - b.cost);
      // prefer affinity foods once we can afford them and are heading toward a path, else cheapest filling
      if (options.length) {
        let pick = options[0];
        if (state.belly < 70) {
          const fish = options.find((f) => f.id === "fish");
          if (fish && state.cash >= fish.cost * 1.1) pick = fish;
        }
        if (state.stage !== "hatchling" || state.xp > 20) {
          const spicy = options.find((f) => f.aff === "fire");
          if (spicy && state.aff.fire + state.aff.ice + state.aff.robo < 3 && state.cash > spicy.cost + 20) pick = spicy;
        }
        if (state.cash >= pick.cost) buyFood(pick.id);
      }
    }
    // migrate if possible
    for (let i = state.city + 1; i < CITIES.length; i++) {
      if (cityUnlocked(i) && state.cash >= CITIES[i].cost * 1.05) {
        migrate(i);
        break;
      }
    }
    // upgrades: prefer aftershock early, then stomp, then minions, etc.
    const order = ["aftershock", "stomp", "minions", "tail", "breath", "horde"];
    for (const id of order) {
      const def = UPGRADES.find((u) => u.id === id);
      if (!upgradeUnlocked(def)) continue;
      const lvl = state.upgrades[id] || 0;
      if (lvl >= def.max) continue;
      const cost = upgradeCost(def, lvl);
      // don't spend last snack money if hungry
      const reserve = state.belly < 40 ? 22 : 8;
      if (state.cash >= cost + reserve) buyUpgrade(id);
    }
  }

  global.TinyKaiju = {
    get state() { return state; },
    CITIES, FOODS, UPGRADES, STAGE_XP, FORM_NAMES, SAVE_KEY, OFFLINE_CAP_MS,
    boot, snapshot, simulate, autoBuy,
    hatchTap, doStomp, doBreath, doTail, buyFood, buyUpgrade, migrate, doPrestige, hardReset,
    saveNow, persist, loadSave, applyOffline, applySave, passivePerSec, stompDamage, stompPayout,
    fmt, prestigeReady, prestigeGain, spawnBuildings, grantCash,
    setTab(t) { tab = t; shopDirty = true; renderShop(); },
    setLastSeen(ms) { state.lastSeen = ms; persist(); },
    showOffline, closeModal, openSettings,
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window);
