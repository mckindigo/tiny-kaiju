/* Tiny Kaiju — canvas scene, monsters, cities, juice. */
(function (global) {
  "use strict";

  const palettes = {
    nature: {
      body: "#54d26c", bodyD: "#2e9a48", belly: "#d8ffb4", spike: "#247a38",
      horn: "#ffe08a", eye: "#241836", glow: "#9dff90", claw: "#2a6b38",
    },
    fire: {
      body: "#ff6a3b", bodyD: "#c83318", belly: "#ffd19a", spike: "#ffcf4d",
      horn: "#ffef8a", eye: "#3a1020", glow: "#ff8844", claw: "#8a1a10",
    },
    ice: {
      body: "#7fe3ff", bodyD: "#2f8fbe", belly: "#effcff", spike: "#e8f6ff",
      horn: "#f7fdff", eye: "#163048", glow: "#b8f0ff", claw: "#1d5a78",
    },
    robo: {
      body: "#8ea0b8", bodyD: "#4c5c72", belly: "#d5e4f2", spike: "#7ff0ff",
      horn: "#ff4dd2", eye: "#081018", glow: "#66f6ff", claw: "#2a3340",
    },
  };

  const citySkies = [
    { top: "#6ec4ef", mid: "#b9e7ff", bot: "#ffe7b0", sun: "#ffe566", sunY: 0.22, stars: 0, hill: "#7bc36a", hill2: "#5aa85a" },
    { top: "#4a9ad8", mid: "#87c8f0", bot: "#ffd6a0", sun: "#ffd24a", sunY: 0.18, stars: 0, hill: "#6aae62", hill2: "#4e8f54" },
    { top: "#3d5a90", mid: "#cf6b6b", bot: "#ffb07a", sun: "#ff8a4a", sunY: 0.28, stars: 0.25, hill: "#4a6a58", hill2: "#3a5548" },
    { top: "#0b1024", mid: "#1b2a4a", bot: "#3a2a58", sun: "#f4f0d8", sunY: 0.16, stars: 1, hill: "#1c2a34", hill2: "#152028" },
  ];

  const fx = {
    t: 0,
    shake: 0,
    flash: 0,
    kaiju: {
      squash: 1, stretch: 1, tilt: 0, blink: 0, lookX: 0,
      stompT: 0, eatT: 0, roarT: 0, evolveT: 0, hatchBurst: 0,
    },
    particles: [],
    floaters: [],
    clouds: [],
    stars: [],
    trails: [],
  };

  let canvas, ctx, dpr = 1, viewW = 0, viewH = 0, groundY = 0;
  let cloudsInit = false;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function resize() {
    if (!canvas) return;
    const wrap = canvas.parentElement;
    const w = Math.max(1, wrap.clientWidth);
    const h = Math.max(1, wrap.clientHeight);
    dpr = Math.min(global.devicePixelRatio || 1, 2);
    viewW = w;
    viewH = h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    groundY = h * 0.78;
    if (!cloudsInit || fx.clouds.length === 0) initSkyBits();
  }

  function initSkyBits() {
    cloudsInit = true;
    fx.clouds = [];
    for (let i = 0; i < 5; i++) {
      fx.clouds.push({
        x: Math.random() * 400,
        y: 16 + Math.random() * 70,
        s: 0.6 + Math.random() * 0.9,
        v: 4 + Math.random() * 10,
      });
    }
    fx.stars = [];
    for (let i = 0; i < 40; i++) {
      fx.stars.push({
        x: Math.random(),
        y: Math.random() * 0.6,
        r: 0.6 + Math.random() * 1.4,
        tw: Math.random() * Math.PI * 2,
      });
    }
  }

  function addParticle(p) {
    fx.particles.push(p);
    if (fx.particles.length > 180) fx.particles.splice(0, fx.particles.length - 180);
  }

  function burst(x, y, color, n, speed, life) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (Math.random() * 0.7 + 0.3) * (speed || 120);
      addParticle({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30,
        life: life || 0.5, max: life || 0.5,
        r: 2 + Math.random() * 4, color, g: 280, type: "dot",
      });
    }
  }

  function dust(x, y, n) {
    for (let i = 0; i < n; i++) {
      addParticle({
        x: x + (Math.random() - 0.5) * 30,
        y: y,
        vx: (Math.random() - 0.5) * 80,
        vy: -20 - Math.random() * 40,
        life: 0.45 + Math.random() * 0.25, max: 0.7,
        r: 3 + Math.random() * 6, color: "rgba(80,60,40,0.5)", g: 200, type: "smoke",
      });
    }
  }

  function coins(x, y, n) {
    for (let i = 0; i < n; i++) {
      addParticle({
        x, y,
        vx: (Math.random() - 0.5) * 60,
        vy: -80 - Math.random() * 80,
        life: 0.7, max: 0.7,
        r: 5, color: "#ffc857", g: 400, type: "coin",
      });
    }
  }

  function floater(x, y, text, color) {
    fx.floaters.push({ x, y, text, color: color || "#fff6e8", life: 0.9, max: 0.9, vy: -46 });
    if (fx.floaters.length > 24) fx.floaters.shift();
  }

  function shake(amt) { fx.shake = Math.max(fx.shake, amt); }
  function flash(amt) { fx.flash = Math.max(fx.flash, amt); }

  function playStompAnim(heavy) {
    const k = fx.kaiju;
    k.stompT = heavy ? 0.32 : 0.22;
    k.squash = heavy ? 1.25 : 1.18;
    k.stretch = heavy ? 0.78 : 0.86;
  }
  function playEatAnim() { fx.kaiju.eatT = 0.45; }
  function playRoarAnim() { fx.kaiju.roarT = 0.55; }
  function playEvolveAnim() { fx.kaiju.evolveT = 1.2; flash(0.85); shake(10); }
  function playHatchAnim() { fx.kaiju.hatchBurst = 0.8; flash(0.6); shake(8); }

  function rr(c, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.arcTo(x + w, y, x + w, y + h, rad);
    c.arcTo(x + w, y + h, x, y + h, rad);
    c.arcTo(x, y + h, x, y, rad);
    c.arcTo(x, y, x + w, y, rad);
    c.closePath();
  }

  function ellipse(c, x, y, rx, ry) {
    c.beginPath();
    c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
  }

  function drawSky(city, t) {
    const sky = citySkies[city] || citySkies[0];
    const g = ctx.createLinearGradient(0, 0, 0, viewH);
    g.addColorStop(0, sky.top);
    g.addColorStop(0.45, sky.mid);
    g.addColorStop(1, sky.bot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, viewW, viewH);

    if (sky.stars > 0) {
      for (const s of fx.stars) {
        const a = (0.4 + 0.6 * Math.abs(Math.sin(t * 2 + s.tw))) * sky.stars;
        ctx.fillStyle = `rgba(255,255,230,${a})`;
        ctx.beginPath();
        ctx.arc(s.x * viewW, s.y * viewH, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const sx = viewW * 0.82;
    const sy = viewH * sky.sunY;
    const sr = city === 3 ? 18 : 28;
    if (city === 3) {
      ctx.fillStyle = "#f4f0d8";
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = citySkies[3].mid;
      ctx.beginPath();
      ctx.arc(sx - 8, sy - 2, sr * 0.85, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "rgba(255,230,140,0.28)";
      ctx.beginPath();
      ctx.arc(sx, sy, sr * 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = sky.sun;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const cl of fx.clouds) {
      cl.x += cl.v * 0.016;
      if (cl.x > viewW + 80) cl.x = -80;
      const alpha = city === 3 ? 0.15 : 0.85;
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      const x = cl.x, y = cl.y, s = cl.s;
      ellipse(ctx, x, y, 22 * s, 12 * s); ctx.fill();
      ellipse(ctx, x + 16 * s, y + 2, 16 * s, 10 * s); ctx.fill();
      ellipse(ctx, x - 16 * s, y + 3, 14 * s, 9 * s); ctx.fill();
    }

    // hills
    ctx.fillStyle = sky.hill2;
    ctx.beginPath();
    ctx.moveTo(0, groundY - 36);
    ctx.quadraticCurveTo(viewW * 0.25, groundY - 70, viewW * 0.5, groundY - 34);
    ctx.quadraticCurveTo(viewW * 0.75, groundY - 8, viewW, groundY - 40);
    ctx.lineTo(viewW, groundY + 20);
    ctx.lineTo(0, groundY + 20);
    ctx.fill();
    ctx.fillStyle = sky.hill;
    ctx.beginPath();
    ctx.moveTo(0, groundY - 10);
    ctx.quadraticCurveTo(viewW * 0.3, groundY - 40, viewW * 0.55, groundY - 14);
    ctx.quadraticCurveTo(viewW * 0.8, groundY + 8, viewW, groundY - 18);
    ctx.lineTo(viewW, groundY + 40);
    ctx.lineTo(0, groundY + 40);
    ctx.fill();
  }

  function drawGround(city) {
    const cols = [
      ["#5dbe62", "#3e8f48"],
      ["#6aa05a", "#4a7a44"],
      ["#5a6570", "#3e464e"],
      ["#2a3140", "#1a202c"],
    ][city] || ["#5dbe62", "#3e8f48"];
    ctx.fillStyle = cols[1];
    ctx.fillRect(0, groundY, viewW, viewH - groundY + 20);
    ctx.fillStyle = cols[0];
    ctx.fillRect(0, groundY, viewW, 10);
    if (city <= 1) {
      ctx.fillStyle = "rgba(255,255,255,0.15)";
      for (let x = 6; x < viewW; x += 9) {
        ctx.fillRect(x, groundY + 3, 2, 2);
      }
    } else {
      ctx.strokeStyle = "rgba(0,0,0,0.15)";
      ctx.lineWidth = 1;
      for (let y = groundY + 16; y < viewH; y += 14) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(viewW, y);
        ctx.stroke();
      }
    }
  }

  function drawTree(x, y, s) {
    ctx.fillStyle = "#6b3e1f";
    ctx.fillRect(x - 3 * s, y - 16 * s, 6 * s, 16 * s);
    ctx.fillStyle = "#2f8a44";
    ellipse(ctx, x, y - 22 * s, 14 * s, 12 * s); ctx.fill();
    ctx.fillStyle = "#46b05c";
    ellipse(ctx, x + 6 * s, y - 20 * s, 10 * s, 9 * s); ctx.fill();
  }

  function drawBuilding(b, city) {
    if (!b.alive && b.rubble <= 0) return;
    const x = b.x + (b.shake ? (Math.random() - 0.5) * b.shake : 0);
    const y = groundY;
    if (!b.alive) {
      const k = clamp(b.rubble / 0.8, 0, 1);
      ctx.globalAlpha = k;
      ctx.fillStyle = "#6a5a4a";
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + b.w * 0.2, y - 10 * k);
      ctx.lineTo(x + b.w * 0.5, y - 6 * k);
      ctx.lineTo(x + b.w * 0.85, y - 12 * k);
      ctx.lineTo(x + b.w, y);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      return;
    }

    const h = b.h;
    const flashCol = b.flash > 0;
    ctx.save();
    if (b.dropping) {
      ctx.translate(0, (1 - b.dropping) * 20);
      ctx.globalAlpha = b.dropping;
    }

    // body
    const col = flashCol ? "#fff4d0" : b.color;
    rr(ctx, x, y - h, b.w, h, city <= 1 ? 6 : 3);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = "#241836";
    ctx.lineWidth = 2;
    ctx.stroke();

    // roof
    if (b.kind === "cottage" || b.kind === "shop") {
      ctx.beginPath();
      ctx.moveTo(x - 4, y - h + 6);
      ctx.lineTo(x + b.w / 2, y - h - 14);
      ctx.lineTo(x + b.w + 4, y - h + 6);
      ctx.closePath();
      ctx.fillStyle = flashCol ? "#fff" : b.roof;
      ctx.fill();
      ctx.stroke();
    } else if (b.kind === "tower") {
      ctx.fillStyle = b.roof;
      ctx.fillRect(x + b.w * 0.4, y - h - 16, b.w * 0.2, 16);
      ctx.beginPath();
      ctx.moveTo(x + b.w * 0.28, y - h - 16);
      ctx.lineTo(x + b.w * 0.5, y - h - 28);
      ctx.lineTo(x + b.w * 0.72, y - h - 16);
      ctx.fill();
      ctx.stroke();
    } else if (city >= 2) {
      // antenna / roof deck
      ctx.fillStyle = "#241836";
      ctx.fillRect(x + b.w * 0.7, y - h - 12, 2, 12);
      ctx.fillStyle = city === 3 ? "#ff4dd2" : "#ffc857";
      ctx.beginPath();
      ctx.arc(x + b.w * 0.7 + 1, y - h - 12, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // windows
    const wc = flashCol ? "#fff" : (city === 3 ? "#ffe08a" : city === 2 ? "#fff1c2" : "#bfe9ff");
    const off = city >= 2 ? 6 : 8;
    const ww = city >= 2 ? 5 : 7;
    const hh = city >= 2 ? 7 : 8;
    const cols = Math.max(1, Math.floor((b.w - 8) / (ww + off - 2)));
    const rows = Math.max(1, Math.floor((h - 16) / (hh + 6)));
    ctx.fillStyle = wc;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = x + 6 + c * (ww + 4);
        const wy = y - h + 10 + r * (hh + 5);
        if (wy + hh > y - 8) continue;
        if (city === 3 && (r + c + (b.seed | 0)) % 5 === 0) ctx.fillStyle = "#7ff0ff";
        else ctx.fillStyle = wc;
        rr(ctx, wx, wy, ww, hh, 1);
        ctx.fill();
      }
    }

    // door for small buildings
    if (h < 70 && city <= 1) {
      ctx.fillStyle = "#5a3a22";
      rr(ctx, x + b.w / 2 - 6, y - 16, 12, 16, 3);
      ctx.fill();
    }

    // hp pip
    if (b.hp < b.maxHp) {
      const pw = b.w;
      const ratio = clamp(b.hp / b.maxHp, 0, 1);
      ctx.fillStyle = "#241836";
      ctx.fillRect(x, y - h - 6, pw, 4);
      ctx.fillStyle = ratio < 0.3 ? "#ff6b4a" : "#4fd36a";
      ctx.fillRect(x, y - h - 6, pw * ratio, 4);
    }

    ctx.restore();
  }

  function drawMilitary(units, t) {
    for (const u of units) {
      if (!u.alive && u.fade <= 0) continue;
      ctx.save();
      ctx.globalAlpha = u.alive ? 1 : u.fade;
      if (u.kind === "tank") {
        const x = u.x, y = groundY - 2;
        ctx.fillStyle = "#4a5a3a";
        rr(ctx, x - 16, y - 14, 32, 14, 3);
        ctx.fill();
        ctx.strokeStyle = "#241836";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#3a4a2c";
        rr(ctx, x - 8, y - 22, 16, 10, 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = "#241836";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x + 8, y - 18);
        ctx.lineTo(x + 22, y - 20);
        ctx.stroke();
        // treads
        ctx.fillStyle = "#241836";
        ctx.fillRect(x - 16, y - 5, 32, 5);
        if (u.flash > 0) {
          ctx.fillStyle = "#ffe08a";
          ctx.beginPath();
          ctx.arc(x + 24, y - 20, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        const x = u.x, y = u.y;
        ctx.fillStyle = "#6a7380";
        ctx.beginPath();
        ctx.moveTo(x - 18, y);
        ctx.lineTo(x + 16, y - 4);
        ctx.lineTo(x + 18, y);
        ctx.lineTo(x + 8, y + 5);
        ctx.lineTo(x - 10, y + 5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#241836";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#7ff0ff";
        ctx.fillRect(x - 4, y - 2, 6, 3);
        if (u.flash > 0) {
          ctx.fillStyle = "#ff6b4a";
          ctx.beginPath();
          ctx.moveTo(x + 18, y);
          ctx.lineTo(x + 30, y + 2);
          ctx.lineTo(x + 18, y + 3);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  function drawEgg(x, y, hatchTaps, hatchNeeded, t) {
    const wob = Math.sin(t * 3) * 0.06 + (hatchTaps > 0 ? Math.sin(t * 20) * 0.03 : 0);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(wob);

    // nest
    ctx.fillStyle = "#6b3e1f";
    ctx.beginPath();
    ctx.ellipse(0, 10, 48, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8a5a2b";
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI + 0.2;
      ctx.save();
      ctx.translate(Math.cos(a) * 30, 6 + Math.sin(a) * 4);
      ctx.rotate(a);
      rr(ctx, -10, -3, 20, 6, 3);
      ctx.fill();
      ctx.restore();
    }

    // egg
    const grd = ctx.createLinearGradient(-30, -70, 30, 20);
    grd.addColorStop(0, "#fffaf0");
    grd.addColorStop(0.5, "#ffe9b8");
    grd.addColorStop(1, "#f0c878");
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.ellipse(0, -28, 32, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#241836";
    ctx.lineWidth = 3;
    ctx.stroke();

    // spots
    ctx.fillStyle = "rgba(200,120,60,0.28)";
    ellipse(ctx, -10, -40, 6, 8); ctx.fill();
    ellipse(ctx, 12, -30, 5, 6); ctx.fill();
    ellipse(ctx, -6, -16, 7, 5); ctx.fill();
    ellipse(ctx, 8, -50, 4, 5); ctx.fill();

    // shine
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ellipse(ctx, -12, -48, 7, 12); ctx.fill();

    // cracks
    const cracks = Math.min(hatchTaps, hatchNeeded);
    if (cracks > 0) {
      ctx.strokeStyle = "#241836";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, -60);
      ctx.lineTo(2, -40);
      ctx.lineTo(-8, -28);
      if (cracks >= 2) {
        ctx.moveTo(10, -54);
        ctx.lineTo(4, -36);
        ctx.lineTo(14, -22);
      }
      if (cracks >= 3) {
        ctx.moveTo(-16, -36);
        ctx.lineTo(-2, -24);
        ctx.lineTo(-14, -10);
      }
      if (cracks >= 4) {
        ctx.moveTo(0, -20);
        ctx.lineTo(8, -8);
        ctx.lineTo(-6, 2);
      }
      ctx.stroke();
    }

    ctx.restore();

    // leaf
    ctx.fillStyle = "#4fd36a";
    ctx.beginPath();
    ctx.ellipse(x + 36, y - 6, 10, 5, 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawKaiju(state, x, y, t) {
    const k = fx.kaiju;
    const pal = palettes[state.path] || palettes.nature;
    const stage = state.stage;
    const scaleMap = { hatchling: 0.68, juvenile: 0.98, giant: 1.26, mega: 1.58 };
    let scale = scaleMap[stage] || 0.62;
    if (k.evolveT > 0) scale *= 1 + Math.sin((1.2 - k.evolveT) * 8) * 0.08;

    const bob = Math.sin(t * 2.4) * 3;
    let squash = k.squash;
    let stretch = k.stretch;
    // idle breathe
    if (k.stompT <= 0) {
      squash = 1 + Math.sin(t * 2.4) * 0.03;
      stretch = 1 - Math.sin(t * 2.4) * 0.03;
    }
    const hungry = state.belly < 20;
    let tilt = k.tilt + (hungry ? Math.sin(t * 1.5) * 0.05 : 0);
    if (k.eatT > 0) tilt -= 0.12;
    if (k.roarT > 0) tilt -= 0.04;

    ctx.save();
    ctx.translate(x, y + bob);
    ctx.rotate(tilt);
    ctx.scale(scale * squash, scale * stretch);

    // shadow
    ctx.fillStyle = "rgba(20,16,30,0.28)";
    ellipse(ctx, 0, 6, 48, 10);
    ctx.fill();

    // glow aura
    if (stage === "mega" || state.path !== "nature") {
      ctx.fillStyle = pal.glow + "33";
      ellipse(ctx, 0, -40, 70, 70);
      ctx.fill();
    }

    // tail
    ctx.fillStyle = pal.body;
    ctx.strokeStyle = "#241836";
    ctx.lineWidth = 3;
    ctx.beginPath();
    const tailWag = Math.sin(t * 2.2 + 1) * 10;
    ctx.moveTo(-30, -20);
    ctx.quadraticCurveTo(-70, -30 + tailWag, -88, -10 + tailWag);
    ctx.quadraticCurveTo(-70, -8 + tailWag, -28, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (state.path === "fire") {
      ctx.fillStyle = "#ffcf4d";
      ctx.beginPath();
      ctx.moveTo(-84, -12 + tailWag);
      ctx.lineTo(-104, -18 + tailWag);
      ctx.lineTo(-86, -2 + tailWag);
      ctx.fill();
    } else if (state.path === "ice") {
      ctx.fillStyle = "#e8f6ff";
      ctx.beginPath();
      ctx.moveTo(-86, -14 + tailWag);
      ctx.lineTo(-100, -4 + tailWag);
      ctx.lineTo(-84, -2 + tailWag);
      ctx.fill();
      ctx.stroke();
    }

    // back spikes
    const spikes = stage === "hatchling" ? 3 : stage === "juvenile" ? 4 : stage === "giant" ? 5 : 6;
    for (let i = 0; i < spikes; i++) {
      const sx = -24 + i * 14;
      const sh = 18 + (i % 3) * 6 + (stage === "mega" ? 8 : 0);
      ctx.fillStyle = pal.spike;
      ctx.beginPath();
      ctx.moveTo(sx, -52);
      ctx.lineTo(sx + 8, -52 - sh);
      ctx.lineTo(sx + 16, -50);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#241836";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // back / body
    ctx.fillStyle = pal.body;
    ellipse(ctx, 4, -28, 42, 34);
    ctx.fill();
    ctx.strokeStyle = "#241836";
    ctx.lineWidth = 3;
    ctx.stroke();

    // belly
    ctx.fillStyle = pal.belly;
    ellipse(ctx, 10, -20, 24, 20);
    ctx.fill();

    // robo plate lines
    if (state.path === "robo") {
      ctx.strokeStyle = "#7ff0ff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-10, -28);
      ctx.lineTo(30, -28);
      ctx.moveTo(6, -40);
      ctx.lineTo(6, -8);
      ctx.stroke();
      ctx.fillStyle = "#ff4dd2";
      ctx.beginPath();
      ctx.arc(18, -32, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // arms
    ctx.fillStyle = pal.body;
    ctx.strokeStyle = "#241836";
    ctx.lineWidth = 3;
    const armLift = k.roarT > 0 || k.stompT > 0.1 ? -16 : Math.sin(t * 2.4) * 4;
    ellipse(ctx, 40, -24 + armLift * 0.3, 12, 8);
    ctx.fill(); ctx.stroke();
    ellipse(ctx, -22, -16, 11, 7);
    ctx.fill(); ctx.stroke();

    // feet
    const footDrop = k.stompT > 0 && k.stompT < 0.12 ? 6 : 0;
    ctx.fillStyle = pal.claw;
    ellipse(ctx, -16, 2, 16, 8);
    ctx.fill(); ctx.strokeStyle = "#241836"; ctx.lineWidth = 3; ctx.stroke();
    ellipse(ctx, 22, 2 + footDrop, 18, 9);
    ctx.fill(); ctx.stroke();

    // head
    const hx = 16, hy = -62;
    ctx.fillStyle = pal.body;
    ellipse(ctx, hx, hy, 32, 28);
    ctx.fill();
    ctx.strokeStyle = "#241836";
    ctx.lineWidth = 3;
    ctx.stroke();

    // snout
    ctx.fillStyle = pal.belly;
    ellipse(ctx, hx + 16, hy + 10, 18, 12);
    ctx.fill();
    ctx.strokeStyle = "#241836";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // horns / antenna
    if (state.path === "robo") {
      ctx.strokeStyle = "#241836";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(hx - 8, hy - 24);
      ctx.lineTo(hx - 8, hy - 42);
      ctx.stroke();
      ctx.fillStyle = pal.horn;
      ctx.beginPath();
      ctx.arc(hx - 8, hy - 44, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = pal.horn;
      ctx.beginPath();
      ctx.moveTo(hx - 16, hy - 16);
      ctx.lineTo(hx - 22, hy - 40);
      ctx.lineTo(hx - 4, hy - 22);
      ctx.closePath();
      ctx.fill(); ctx.strokeStyle = "#241836"; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = pal.horn;
      ctx.beginPath();
      ctx.moveTo(hx + 10, hy - 20);
      ctx.lineTo(hx + 22, hy - 42);
      ctx.lineTo(hx + 22, hy - 16);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }

    // cheeks if happy
    if (!hungry && state.belly > 50) {
      ctx.fillStyle = state.path === "ice" ? "#b8e0ff" : "#ff9aa0";
      ellipse(ctx, hx - 16, hy + 6, 6, 4); ctx.fill();
      ellipse(ctx, hx + 20, hy + 6, 6, 4); ctx.fill();
    }

    // eyes
    const blink = k.blink > 0 && k.blink < 0.12;
    const eyeH = blink ? 2 : 12;
    const look = k.lookX;
    ctx.fillStyle = "#fff";
    ellipse(ctx, hx - 6, hy - 4, 9, eyeH); ctx.fill();
    ellipse(ctx, hx + 14, hy - 6, 10, eyeH); ctx.fill();
    if (!blink) {
      if (state.path === "robo") {
        ctx.fillStyle = pal.glow;
        ellipse(ctx, hx - 6 + look, hy - 3, 5, 6); ctx.fill();
        ellipse(ctx, hx + 14 + look, hy - 5, 5, 6); ctx.fill();
      } else {
        ctx.fillStyle = pal.eye;
        ellipse(ctx, hx - 5 + look, hy - 3, 5, 7); ctx.fill();
        ellipse(ctx, hx + 15 + look, hy - 5, 5, 7); ctx.fill();
        ctx.fillStyle = "#fff";
        ellipse(ctx, hx - 7 + look, hy - 7, 2.2, 2.6); ctx.fill();
        ellipse(ctx, hx + 13 + look, hy - 9, 2.2, 2.6); ctx.fill();
      }
    }
    ctx.strokeStyle = "#241836";
    ctx.lineWidth = 2;
    ellipse(ctx, hx - 6, hy - 4, 9, eyeH); ctx.stroke();
    ellipse(ctx, hx + 14, hy - 6, 10, eyeH); ctx.stroke();

    // mouth
    ctx.strokeStyle = "#241836";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    if (k.roarT > 0 || k.eatT > 0.1) {
      ctx.fillStyle = "#3a1020";
      ellipse(ctx, hx + 14, hy + 14, 8, k.roarT > 0 ? 8 : 5);
      ctx.fill();
      ctx.stroke();
      if (k.roarT > 0) {
        ctx.fillStyle = "#ff8aa0";
        ellipse(ctx, hx + 14, hy + 18, 5, 3);
        ctx.fill();
      }
    } else if (hungry) {
      ctx.arc(hx + 12, hy + 16, 5, 0.15 * Math.PI, 0.85 * Math.PI, true);
      ctx.stroke();
    } else {
      ctx.arc(hx + 12, hy + 12, 7, 0.15 * Math.PI, 0.85 * Math.PI, false);
      ctx.stroke();
    }

    // nostrils
    ctx.fillStyle = pal.bodyD;
    ctx.beginPath();
    ctx.arc(hx + 20, hy + 8, 1.6, 0, Math.PI * 2);
    ctx.arc(hx + 26, hy + 8, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // path breath wisps
    if (state.path === "fire") {
      ctx.fillStyle = `rgba(255,140,40,${0.4 + 0.3 * Math.sin(t * 8)})`;
      ellipse(ctx, hx + 36, hy + 8, 6, 4); ctx.fill();
    } else if (state.path === "ice") {
      ctx.fillStyle = `rgba(200,240,255,${0.5 + 0.3 * Math.sin(t * 5)})`;
      ellipse(ctx, hx + 36, hy + 6, 7, 5); ctx.fill();
    }

    ctx.restore();

    // nameplate for mega / after evolve flash
    if (k.evolveT > 0.4) {
      ctx.save();
      ctx.globalAlpha = clamp((k.evolveT - 0.4) / 0.8, 0, 1);
      ctx.fillStyle = "#fff6e8";
      ctx.font = "700 22px 'Baloo 2', sans-serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#241836";
      ctx.lineWidth = 5;
      const label = (state.formName || "Evolved") + "!";
      ctx.strokeText(label, x, y - 120 * (scaleMap[stage] || 1));
      ctx.fillText(label, x, y - 120 * (scaleMap[stage] || 1));
      ctx.restore();
    }
  }

  function drawBreathBeam(state, originX, originY, tLeft) {
    const pal = palettes[state.path] || palettes.nature;
    const a = clamp(tLeft / 0.45, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    const grd = ctx.createLinearGradient(originX, originY, viewW, originY + 10);
    grd.addColorStop(0, pal.glow);
    grd.addColorStop(1, pal.glow + "00");
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(originX, originY - 8);
    ctx.lineTo(viewW, originY - 30 * a);
    ctx.lineTo(viewW, originY + 40 * a);
    ctx.lineTo(originX, originY + 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function tickFx(dt) {
    fx.t += dt;
    fx.shake = Math.max(0, fx.shake - dt * 18);
    fx.flash = Math.max(0, fx.flash - dt * 1.8);
    const k = fx.kaiju;
    if (k.stompT > 0) {
      k.stompT -= dt;
      k.squash = lerp(k.squash, 1, 8 * dt);
      k.stretch = lerp(k.stretch, 1, 8 * dt);
    } else {
      k.squash = lerp(k.squash, 1, 6 * dt);
      k.stretch = lerp(k.stretch, 1, 6 * dt);
    }
    k.eatT = Math.max(0, k.eatT - dt);
    k.roarT = Math.max(0, k.roarT - dt);
    k.evolveT = Math.max(0, k.evolveT - dt);
    k.hatchBurst = Math.max(0, k.hatchBurst - dt);
    k.tilt = lerp(k.tilt, 0, 6 * dt);
    k.lookX = lerp(k.lookX, 0, 3 * dt);
    if (k.blink > 0) k.blink -= dt;
    else if (Math.random() < dt * 0.35) k.blink = 0.15;

    for (const p of fx.particles) {
      p.vy += (p.g || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    fx.particles = fx.particles.filter((p) => p.life > 0);
    for (const f of fx.floaters) {
      f.y += f.vy * dt;
      f.life -= dt;
    }
    fx.floaters = fx.floaters.filter((f) => f.life > 0);
  }

  function drawParticles() {
    for (const p of fx.particles) {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      if (p.type === "coin") {
        ctx.fillStyle = "#ffc857";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#a86b00";
        ctx.lineWidth = 1;
        ctx.stroke();
      } else if (p.type === "smoke") {
        ctx.fillStyle = p.color;
        ellipse(ctx, p.x, p.y, p.r * (2 - a), p.r);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.font = "700 18px 'Baloo 2', sans-serif";
    ctx.textAlign = "center";
    for (const f of fx.floaters) {
      const a = clamp(f.life / f.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.strokeStyle = "#241836";
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  function render(state, dt) {
    if (!ctx) return;
    tickFx(dt);
    const t = fx.t;
    ctx.save();
    if (fx.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
    }
    drawSky(state.city, t);
    drawGround(state.city);

    if (state.city <= 1) {
      drawTree(18, groundY, 1);
      drawTree(viewW - 22, groundY, 0.85);
    }

    const buildings = state.buildings || [];
    // far to near already in x order; draw all
    for (const b of buildings) drawBuilding(b, state.city);

    drawMilitary(state.units || [], t);

    const kx = viewW * 0.36;
    const ky = groundY - 2;
    if (state.stage === "egg") {
      drawEgg(viewW * 0.5, groundY - 4, state.hatchTaps, state.hatchNeeded, t);
    } else {
      drawKaiju(state, kx, ky, t);
      if (state.breathFx > 0) {
        drawBreathBeam(state, kx + 50, ky - 70, state.breathFx);
      }
    }

    drawParticles();

    if (fx.flash > 0) {
      ctx.fillStyle = `rgba(255,255,240,${fx.flash * 0.7})`;
      ctx.fillRect(-20, -20, viewW + 40, viewH + 40);
    }
    ctx.restore();
  }

  function mount(el) {
    canvas = el;
    ctx = canvas.getContext("2d");
    resize();
    global.addEventListener("resize", resize);
    if (global.visualViewport) global.visualViewport.addEventListener("resize", resize);
  }

  function localToCanvas(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    return { x: clientX - r.left, y: clientY - r.top, w: viewW, h: viewH, groundY };
  }

  global.TKRender = {
    mount, resize, render, fx, palettes,
    burst, dust, coins, floater, shake, flash,
    playStompAnim, playEatAnim, playRoarAnim, playEvolveAnim, playHatchAnim,
    localToCanvas,
    get size() { return { w: viewW, h: viewH, groundY, kaijuX: viewW * 0.36 }; },
  };
})(window);
