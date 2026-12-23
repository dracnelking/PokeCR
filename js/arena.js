// Pokemon Clash Royale — Arena Renderer (Faithful 3/4 Lush Grass, River, Bridges, Stone Pokéball Towers & PMD Units)
// ==================================================================================================================
const ARENA = (() => {
  const W = 450;
  const H = 632;

  // Playfield geometry (shared with Engine for collisions, pathfinding & deployment zones)
  const PLAY = {
    x0: 38, x1: 412,
    y0: 42, y1: 590,
    riverY0: 294, riverY1: 338, riverY: 316,
    bridgeL: { x: 114, w: 56, y0: 286, y1: 346 },
    bridgeR: { x: 336, w: 56, y0: 286, y1: 346 },
    towers: {
      e: {
        king:  { x: 225, y: 108, r: 36, w: 82, h: 74, maxHp: 9640, dmg: 165, cd: 0.95, rng: 174 },
        left:  { x: 114, y: 174, r: 29, w: 66, h: 60, maxHp: 6100, dmg: 125, cd: 0.88, rng: 176 },
        right: { x: 336, y: 174, r: 29, w: 66, h: 60, maxHp: 6100, dmg: 125, cd: 0.88, rng: 176 }
      },
      p: {
        king:  { x: 225, y: 540, r: 36, w: 82, h: 74, maxHp: 9640, dmg: 145, cd: 1.00, rng: 168 },
        left:  { x: 114, y: 472, r: 29, w: 66, h: 60, maxHp: 6100, dmg: 110, cd: 0.90, rng: 172 },
        right: { x: 336, y: 472, r: 29, w: 66, h: 60, maxHp: 6100, dmg: 110, cd: 0.90, rng: 172 }
      }
    }
  };

  // Pre-rendered static arena terrain canvas (cached once for buttery 60 FPS)
  let bgCanvas = null;

  function seededRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function drawBush(ctx, x, y, r, rGen) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(x + 2, y + r * 0.55, r * 1.05, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    const cols = ['#25592a', '#2e7231', '#42963a', '#5db647'];
    for (let i = 0; i < 4; i++) {
      const ox = (rGen() - 0.5) * r * 0.7;
      const oy = (rGen() - 0.5) * r * 0.5 - i * 1.4;
      ctx.fillStyle = cols[i];
      ctx.beginPath(); ctx.arc(x + ox, y + oy, r * (0.78 - i * 0.1), 0, Math.PI * 2); ctx.fill();
    }
    if (rGen() > 0.55) {
      ctx.fillStyle = rGen() > 0.5 ? '#ffef6b' : '#ff7ab6';
      ctx.fillRect(x - 3, y - 4, 3, 3);
      ctx.fillRect(x + 4, y + 1, 3, 3);
    }
  }

  function drawRockCluster(ctx, x, y, r, shade = 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath(); ctx.ellipse(x + 2, y + r * 0.5, r * 1.1, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = shade ? '#5d5364' : '#7a707e';
    ctx.beginPath(); ctx.roundRect(x - r, y - r * 0.7, r * 2, r * 1.4, r * 0.5); ctx.fill();
    ctx.fillStyle = shade ? '#7e7386' : '#a096a4';
    ctx.beginPath(); ctx.roundRect(x - r * 0.85, y - r * 0.62, r * 1.5, r * 0.72, r * 0.35); ctx.fill();
    ctx.strokeStyle = '#362e3a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function drawPokeballBanner(ctx, x, y, team) {
    ctx.save();
    ctx.translate(x, y);
    // Pole
    ctx.fillStyle = '#5a3a1e';
    ctx.fillRect(-2, -26, 4, 34);
    ctx.fillStyle = '#d9a441';
    ctx.beginPath(); ctx.arc(0, -27, 4, 0, Math.PI * 2); ctx.fill();
    // Cloth banner
    const main = team === 'p' ? '#3a7ce8' : '#d63b3b';
    const dark = team === 'p' ? '#204d9e' : '#8f2222';
    ctx.fillStyle = main;
    ctx.strokeStyle = '#1f1622';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-12, -20); ctx.lineTo(12, -20);
    ctx.lineTo(12, 8); ctx.lineTo(0, 16); ctx.lineTo(-12, 8);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Bottom edge shade
    ctx.fillStyle = dark;
    ctx.fillRect(-10, -20, 20, 4);
    // Mini Pokéball emblem
    ctx.fillStyle = '#f24444';
    ctx.beginPath(); ctx.arc(0, -5, 7, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#f8f8fc';
    ctx.beginPath(); ctx.arc(0, -5, 7, 0, Math.PI); ctx.fill();
    ctx.strokeStyle = '#1d1924';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, -5, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-7, -5); ctx.lineTo(7, -5); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, -5, 2.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function buildStaticBg() {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const r = seededRng(202604);

    // 1. Deep earthy cliff base
    ctx.fillStyle = '#5c452d';
    ctx.fillRect(0, 0, W, H);

    // 2. Checkered lush Clash Royale grass field
    const cols = 14, rows = 22;
    const tw = (PLAY.x1 - PLAY.x0) / cols;
    const th = (PLAY.y1 - PLAY.y0) / rows;

    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = PLAY.x0 + i * tw;
        const y = PLAY.y0 + j * th;
        const even = (i + j) % 2 === 0;
        ctx.fillStyle = even ? '#81c947' : '#75bd3d';
        ctx.fillRect(x, y, tw + 0.6, th + 0.6);

        // Subtle pixel grass tufts
        if (r() > 0.62) {
          ctx.fillStyle = even ? '#6bb234' : '#8ed453';
          const gx = x + 4 + r() * (tw - 8);
          const gy = y + 4 + r() * (th - 8);
          ctx.fillRect(gx, gy, 2.5, 4);
          ctx.fillRect(gx + 3, gy + 1, 2, 3);
        }
      }
    }

    // 3. Soft sunlit center glow + subtle stone paths leading through both lanes
    const drawPath = (x, y, w, h) => {
      ctx.fillStyle = 'rgba(225, 206, 152, 0.22)';
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill();
    };
    drawPath(96, 174, 36, 298);
    drawPath(318, 174, 36, 298);
    drawPath(114, 96, 222, 26);
    drawPath(114, 526, 222, 26);

    // Subtle field stone slabs under tower plots
    for (const side of ['e', 'p']) {
      for (const tk of ['king', 'left', 'right']) {
        const twr = PLAY.towers[side][tk];
        ctx.fillStyle = 'rgba(130, 128, 118, 0.38)';
        ctx.beginPath();
        ctx.roundRect(twr.x - twr.w * 0.62, twr.y - twr.h * 0.56, twr.w * 1.24, twr.h * 1.18, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(72, 66, 56, 0.35)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // 4. Riverbed trench (water surface itself animates live in render!)
    ctx.fillStyle = '#3b2b1d';
    ctx.fillRect(0, PLAY.riverY0 - 6, W, PLAY.riverY1 - PLAY.riverY0 + 12);
    ctx.fillStyle = '#5c462f';
    ctx.fillRect(0, PLAY.riverY0 - 3, W, 5);
    ctx.fillRect(0, PLAY.riverY1 - 2, W, 5);

    // 5. Left & Right rocky cliff embankments with layered depth
    const paintWall = (x0, w, isLeft) => {
      const grad = ctx.createLinearGradient(x0, 0, x0 + w, 0);
      if (isLeft) {
        grad.addColorStop(0, '#5e3d24');
        grad.addColorStop(0.65, '#8c613b');
        grad.addColorStop(1, '#4c321d');
      } else {
        grad.addColorStop(0, '#4c321d');
        grad.addColorStop(0.35, '#8c613b');
        grad.addColorStop(1, '#5e3d24');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x0, 0, w, PLAY.riverY0 - 5);
      ctx.fillRect(x0, PLAY.riverY1 + 5, w, H - (PLAY.riverY1 + 5));

      // Grass rim strip on inner edge
      ctx.fillStyle = '#4e8a2e';
      ctx.fillRect(isLeft ? x0 + w - 5 : x0, 0, 5, PLAY.riverY0 - 5);
      ctx.fillRect(isLeft ? x0 + w - 5 : x0, PLAY.riverY1 + 5, 5, H - (PLAY.riverY1 + 5));

      // Stone boulders & lush bushes along cliffs
      for (let y = 26; y < H - 30; y += 34) {
        if (y > PLAY.riverY0 - 24 && y < PLAY.riverY1 + 24) continue;
        const bx = isLeft ? x0 + 14 + r() * 14 : x0 + 10 + r() * 14;
        if (r() > 0.4) drawBush(ctx, bx, y, 13 + r() * 5, r);
        else drawRockCluster(ctx, bx, y, 9 + r() * 4, r() > 0.5);
      }
    };
    paintWall(0, PLAY.x0, true);
    paintWall(PLAY.x1, W - PLAY.x1, false);

    // 6. Top Arena Wall & Foliage (behind Enemy King Tower)
    const topGrad = ctx.createLinearGradient(0, 0, 0, PLAY.y0);
    topGrad.addColorStop(0, '#3a291b');
    topGrad.addColorStop(1, '#5c4128');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, PLAY.y0);
    for (let x = 22; x < W - 18; x += 36) {
      drawBush(ctx, x + (r() - 0.5) * 10, 18 + r() * 12, 14 + r() * 5, r);
    }

    // 7. Bottom Wooden Fence, Boulders & Pokéball Banners (exact match to reference image!)
    const botGrad = ctx.createLinearGradient(0, PLAY.y1, 0, H);
    botGrad.addColorStop(0, '#6e4e2e');
    botGrad.addColorStop(1, '#3e2918');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, PLAY.y1, W, H - PLAY.y1);

    // Wooden fence railing along bottom
    ctx.fillStyle = '#8b5c34';
    ctx.fillRect(28, PLAY.y1 + 2, W - 56, 7);
    ctx.fillStyle = '#5e3c1f';
    ctx.fillRect(28, PLAY.y1 + 9, W - 56, 3);
    for (let x = 36; x <= W - 36; x += 28) {
      ctx.fillStyle = '#a06c3e';
      ctx.fillRect(x - 3, PLAY.y1 - 4, 6, 22);
      ctx.strokeStyle = '#3b2412';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x - 3, PLAY.y1 - 4, 6, 22);
    }

    // Center stone boulders below Player King Tower
    drawRockCluster(ctx, 182, H - 14, 15, 0);
    drawRockCluster(ctx, 225, H - 12, 18, 1);
    drawRockCluster(ctx, 268, H - 14, 15, 0);

    // Bottom corner foliage + Pokéball banners
    drawBush(ctx, 56, PLAY.y1 - 4, 14, r);
    drawBush(ctx, W - 56, PLAY.y1 - 4, 14, r);
    drawPokeballBanner(ctx, 22, H - 22, 'e');
    drawPokeballBanner(ctx, W - 22, H - 22, 'p');

    // Subtle edge vignette
    const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.35, W / 2, H / 2, H * 0.65);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(10,8,20,0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    return bgCanvas = c;
  }

  function drawAnimatedRiverAndBridges(ctx, t) {
    const y0 = PLAY.riverY0, y1 = PLAY.riverY1, rh = y1 - y0;

    // Turquoise water gradient
    const wg = ctx.createLinearGradient(0, y0, 0, y1);
    wg.addColorStop(0, '#1e8bb0');
    wg.addColorStop(0.28, '#2dbad6');
    wg.addColorStop(0.72, '#34c8e2');
    wg.addColorStop(1, '#1c7ea1');
    ctx.fillStyle = wg;
    ctx.fillRect(0, y0, W, rh);

    // Animated water ripples & flow streaks
    ctx.save();
    ctx.fillStyle = 'rgba(215, 250, 255, 0.34)';
    for (let i = 0; i < 14; i++) {
      const rx = ((i * 53 + t * (22 + (i % 3) * 8)) % (W + 40)) - 20;
      const ry = y0 + 6 + (i * 19) % (rh - 12);
      const rw = 16 + (i % 4) * 7;
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, 2.5, 2);
      ctx.fill();
    }

    // Floating Lily Pads (matching the reference image!)
    const pads = [
      { x: 58, y: y0 + 16, r: 7 },
      { x: 184, y: y0 + 26, r: 8 },
      { x: 222, y: y0 + 13, r: 7 },
      { x: 266, y: y0 + 28, r: 6.5 },
      { x: 392, y: y0 + 17, r: 7.5 }
    ];
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      const bob = Math.sin(t * 2.2 + i * 1.3) * 1.4;
      ctx.fillStyle = 'rgba(10,60,75,0.28)';
      ctx.beginPath(); ctx.ellipse(p.x + 1, p.y + bob + 2, p.r, p.r * 0.65, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#47a842';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + bob, p.r, p.r * 0.65, 0, 0.25, Math.PI * 2 - 0.25);
      ctx.lineTo(p.x, p.y + bob);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#246624';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();

    // Two Wooden Plank Bridges
    for (const br of [PLAY.bridgeL, PLAY.bridgeR]) {
      const bx = br.x - br.w / 2;
      const bw = br.w;
      const by = br.y0;
      const bh = br.y1 - br.y0;

      // Shadow in water
      ctx.fillStyle = 'rgba(10, 35, 50, 0.42)';
      ctx.fillRect(bx + 3, by + 5, bw, bh);

      // Side rails
      ctx.fillStyle = '#633c1c';
      ctx.fillRect(bx - 3, by, bw + 6, bh);

      // Individual horizontal wooden planks
      const planks = 7;
      const ph = bh / planks;
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#c99357' : '#be874b';
        ctx.fillRect(bx + 2, by + i * ph + 1, bw - 4, ph - 2);
        // Wood grain highlight
        ctx.fillStyle = 'rgba(255, 232, 188, 0.25)';
        ctx.fillRect(bx + 4, by + i * ph + 2, bw - 8, 2);
        // Nail studs
        ctx.fillStyle = '#4a2b13';
        ctx.fillRect(bx + 5, by + i * ph + ph * 0.45, 2, 2);
        ctx.fillRect(bx + bw - 7, by + i * ph + ph * 0.45, 2, 2);
      }

      // Bridge border rails on left & right
      ctx.fillStyle = '#8b572a';
      ctx.fillRect(bx - 3, by - 1, 5, bh + 2);
      ctx.fillRect(bx + bw - 2, by - 1, 5, bh + 2);
      ctx.strokeStyle = '#3b210e';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(bx - 3, by - 1, bw + 6, bh + 2);
    }

    // Animated bottom torches (warm flickering fire!)
    for (const tx of [122, 328]) {
      const ty = PLAY.y1 + 2;
      ctx.fillStyle = '#4a2d15';
      ctx.fillRect(tx - 3, ty - 6, 6, 16);
      const flick = Math.sin(t * 22 + tx) * 1.8;
      const g = ctx.createRadialGradient(tx, ty - 10, 1, tx, ty - 10, 22 + flick);
      g.addColorStop(0, 'rgba(255,245,140,0.9)');
      g.addColorStop(0.4, 'rgba(255,140,30,0.45)');
      g.addColorStop(1, 'rgba(255,100,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(tx, ty - 10, 22 + flick, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff981a';
      ctx.beginPath(); ctx.arc(tx, ty - 9, 5 + flick * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff59c';
      ctx.beginPath(); ctx.arc(tx, ty - 10, 2.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Draw a Pokémon sprite (animated 8-dir PMD sheet if available, else PokéAPI PNG, else colored token)
  function drawMonSprite(ctx, id, x, y, scale, angleRad, animState, t, seed, flash = 0, air = false) {
    const pmd = ensurePmd(id);
    const mon = MON_BY_ID[id];
    const hover = air ? 11 + Math.sin(t * 5 + seed) * 3.5 : 0;

    // Ground shadow
    ctx.save();
    ctx.fillStyle = air ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.34)';
    const sr = 18 * scale * (air ? 0.85 : 1);
    ctx.beginPath();
    ctx.ellipse(x, y + 7 * scale, sr, sr * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const drawY = y - hover;
    ctx.save();
    if (flash > 0) {
      ctx.filter = 'brightness(2.05) contrast(1.1)';
    }

    if (pmd && pmd.st === 'ok') {
      const A = pmd.a[animState] || (animState === 'Shoot' && pmd.a.Attack) || pmd.a.Walk || pmd.a.Idle;
      if (A && A.img) {
        const loop = animState === 'Idle' || animState === 'Walk';
        const frame = pmdFrame(A, loop ? (t * 52 + seed * 30) : (t * 60), loop);
        const row = pmdRow(A, angleRad);
        // Extra-bold, unmistakable Pokémon sprites normalized across varying PMD frame sizes (32px..96px)
        const maxDim = Math.max(28, A.fw, A.fh);
        const targetPx = 84 * scale;
        const S = Math.min(2.75, Math.max(0.95, targetPx / maxDim));
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(
          A.img,
          frame * A.fw, row * A.fh, A.fw, A.fh,
          Math.round(x - (A.fw * S) / 2),
          Math.round(drawY - A.fh * S * 0.62),
          Math.round(A.fw * S),
          Math.round(A.fh * S)
        );
        ctx.restore();
        return drawY - A.fh * S * 0.56;
      }
    }

    // Fallback: PokéAPI sprite with bouncy walk/attack motion (generous size matching PMD scale)
    const spr = ensureSprite(id);
    const bob = animState === 'Walk' ? Math.abs(Math.sin(t * 10 + seed)) * 3.5 : Math.sin(t * 3 + seed) * 1.2;
    const sz = 92 * scale;
    if (spr && spr.ok) {
      ctx.translate(x, drawY - bob);
      // Slight horizontal flip if moving right
      if (Math.cos(angleRad) > 0.25) ctx.scale(-1, 1);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(spr.img, -sz / 2, -sz * 0.64, sz, sz);
      ctx.restore();
      return drawY - sz * 0.46;
    }

    // Final instant fallback token while sprites download
    const col = mon && TYPES[mon.t[0]] ? TYPES[mon.t[0]][1] : '#999';
    ctx.fillStyle = col;
    ctx.strokeStyle = '#181424';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, drawY - 12, 17 * scale, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(11 * scale)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(mon ? mon.n.slice(0, 3).toUpperCase() : 'PKM', x, drawY - 12);
    ctx.restore();
    return drawY - 30 * scale;
  }

  // Draw a Stone Crown Tower with Pokéball emblem, team drapes & perched Guardian Pokémon!
  function drawTower(ctx, tw, t) {
    const isP = tw.team === 'p';
    const isKing = tw.kind === 'king';
    const w = tw.w, h = tw.h;
    const x = tw.x, y = tw.y;

    // Destroyed rubble state
    if (tw.hp <= 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.ellipse(x, y + 6, w * 0.54, h * 0.36, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6f6b75';
      ctx.strokeStyle = '#2c2732';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(x - w * 0.44, y - h * 0.3, w * 0.88, h * 0.64, 6); ctx.fill(); ctx.stroke();
      // Broken rubble stones
      ctx.fillStyle = '#9994a0';
      ctx.fillRect(x - 14, y - 6, 11, 8);
      ctx.fillRect(x + 4, y - 10, 12, 9);
      ctx.fillRect(x - 6, y + 3, 14, 7);
      // Burnt crater center
      ctx.fillStyle = 'rgba(20,14,22,0.55)';
      ctx.beginPath(); ctx.ellipse(x, y, w * 0.25, h * 0.16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }

    ctx.save();
    // Tower shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.roundRect(x - w * 0.52 + 4, y - h * 0.35 + 8, w * 1.04, h * 0.9, 8);
    ctx.fill();

    // Stone base pedestal
    const stoneTop = '#e5e7ec';
    const stoneWall = '#b9bfc9';
    const stoneDark = '#7b8190';
    const teamCol = isP ? '#2d7ff9' : '#e63c46';
    const teamDark = isP ? '#1749a3' : '#961c24';

    // Lower beveled stone walls
    ctx.fillStyle = stoneWall;
    ctx.strokeStyle = '#2b2938';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h * 0.38, w, h * 0.88, 6);
    ctx.fill();
    ctx.stroke();

    // Stone brick lines
    ctx.fillStyle = stoneDark;
    ctx.fillRect(x - w / 2 + 2, y + h * 0.36, w - 4, 6);
    ctx.strokeStyle = 'rgba(40,42,58,0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - w / 2 + 2, y + h * 0.14); ctx.lineTo(x + w / 2 - 2, y + h * 0.14);
    ctx.moveTo(x - w * 0.18, y + h * 0.14); ctx.lineTo(x - w * 0.18, y + h * 0.44);
    ctx.moveTo(x + w * 0.18, y + h * 0.14); ctx.lineTo(x + w * 0.18, y + h * 0.44);
    ctx.stroke();

    // Team-colored side banners draped on tower corners
    ctx.fillStyle = teamCol;
    ctx.fillRect(x - w / 2 + 3, y - h * 0.32, 8, h * 0.46);
    ctx.fillRect(x + w / 2 - 11, y - h * 0.32, 8, h * 0.46);
    ctx.fillStyle = teamDark;
    ctx.fillRect(x - w / 2 + 3, y + h * 0.08, 8, 5);
    ctx.fillRect(x + w / 2 - 11, y + h * 0.08, 8, 5);

    // Top battlements platform
    ctx.fillStyle = stoneTop;
    ctx.strokeStyle = '#2b2938';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - w * 0.48, y - h * 0.48, w * 0.96, h * 0.56, 5);
    ctx.fill();
    ctx.stroke();

    // Inner dark pit where guardian stands
    ctx.fillStyle = '#4e5263';
    ctx.fillRect(x - w * 0.34, y - h * 0.36, w * 0.68, h * 0.34);

    // Corner stone merlons (castle teeth)
    ctx.fillStyle = '#f2f4f8';
    for (const mx of [-w * 0.46, w * 0.32]) {
      for (const my of [-h * 0.48, -h * 0.04]) {
        ctx.fillRect(x + mx, y + my, w * 0.14, 9);
        ctx.strokeRect(x + mx, y + my, w * 0.14, 9);
      }
    }

    // Pokéball emblem on front stone wall (exact detail from reference image!)
    const pbY = y + h * 0.23;
    const pbR = isKing ? 12 : 9;
    ctx.fillStyle = '#eb3b42';
    ctx.beginPath(); ctx.arc(x, pbY, pbR, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, pbY, pbR, 0, Math.PI); ctx.fill();
    ctx.strokeStyle = '#1e1b29';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, pbY, pbR, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - pbR, pbY); ctx.lineTo(x + pbR, pbY); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, pbY, pbR * 0.33, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Bigger Guardian Pokémon perched clearly on top of the tower!
    const faceAngle = isP ? -Math.PI / 2 : Math.PI / 2;
    const gAnim = tw.fireFx > 0 ? 'Attack' : 'Idle';
    const gScale = isKing ? 1.28 : 1.08;
    const gAnchorY = y - h * 0.22;
    const gTopY = drawMonSprite(ctx, tw.guardianId, x, gAnchorY, gScale, tw.aimAngle !== undefined ? tw.aimAngle : faceAngle, gAnim, t, tw.x, tw.flash > 0 ? 1 : 0, false);

    // Dormant Zzz indicator tucked neatly to the right of inactive King Guardian
    if (isKing && !tw.awake) {
      const zOff = (t * 14) % 14;
      ctx.font = '700 10px "Chakra Petch", sans-serif';
      ctx.fillStyle = '#fff8c4';
      ctx.strokeStyle = '#1a1426';
      ctx.lineWidth = 2.5;
      ctx.textAlign = 'left';
      ctx.strokeText('zZz', x + 22, gAnchorY - 18 - zOff * 0.45);
      ctx.fillText('zZz', x + 22, gAnchorY - 18 - zOff * 0.45);
    }

    // Tower HP Bar + Gold Crown Badge — ALWAYS positioned strictly ABOVE the Guardian's head!
    const barW = isKing ? 68 : 54;
    const barH = 8.5;
    const bx = x - barW / 2;
    const by = Math.max(19, Math.min(y - h * 0.62, gTopY - 12));
    const pct = Math.max(0, tw.hp / tw.maxHp);

    ctx.fillStyle = '#161124';
    ctx.beginPath(); ctx.roundRect(bx - 2, by - 2, barW + 4, barH + 4, 4); ctx.fill();
    ctx.fillStyle = '#332944';
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = isP ? '#44b6ff' : '#ff4d5a';
    ctx.fillRect(bx, by, barW * pct, barH);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(bx, by, barW * pct, barH * 0.42);

    // Mini gold crown icon on left of bar
    ctx.fillStyle = '#ffd43b';
    ctx.strokeStyle = '#3a2204';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bx - 12, by + 7.5);
    ctx.lineTo(bx - 13, by - 2);
    ctx.lineTo(bx - 9, by + 2);
    ctx.lineTo(bx - 6, by - 3);
    ctx.lineTo(bx - 3, by + 2);
    ctx.lineTo(bx + 1, by - 2);
    ctx.lineTo(bx, by + 7.5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Crisp numeric HP label right above the bar
    ctx.font = '800 11.5px "Chakra Petch", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = '#120d1e';
    const labelY = by - 2;
    ctx.strokeText(String(Math.ceil(tw.hp)), x, labelY);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(Math.ceil(tw.hp)), x, labelY);

    ctx.restore();
  }

  // Draw a living Pokémon unit on the battlefield
  function drawUnit(ctx, u, t) {
    ctx.save();
    // Deploying summon ring & countdown animation
    if (u.deployT > 0) {
      const k = 1 - (u.deployT / u.deployMax);
      ctx.globalAlpha = 0.55 + 0.45 * k;
      ctx.strokeStyle = u.team === 'p' ? '#4ecbff' : '#ff5a66';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(u.x, u.y + 4, u.r * 1.15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
      ctx.stroke();
    }

    const animState = u.atkAnim > 0 ? (u.isRanged ? 'Shoot' : 'Attack') : (u.moving ? 'Walk' : 'Idle');
    const topY = drawMonSprite(ctx, u.mon.id, u.x, u.y, u.mon.sc, u.angle, animState, t, u.seed, u.flash, !!u.mon.air);

    // Floating Unit HP Bar + Cost/Tier Badge cleanly above larger Pokémon sprite!
    const barW = 30 + u.mon.c * 2.2;
    const barH = 6;
    const bx = u.x - barW / 2;
    const by = Math.max(12, Math.min(u.y - 28 * u.mon.sc, topY - 7));
    const pct = Math.max(0, u.hp / u.maxHp);

    ctx.globalAlpha = 1;
    ctx.fillStyle = '#161124';
    ctx.beginPath(); ctx.roundRect(bx - 1.5, by - 1.5, barW + 3, barH + 3, 3); ctx.fill();
    ctx.fillStyle = '#332944';
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = u.team === 'p' ? '#45b8ff' : '#ff4d5a';
    ctx.fillRect(bx, by, barW * pct, barH);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(bx, by, barW * pct, barH * 0.42);

    // Stamina Tier Badge to the left of the HP bar
    const badgeX = bx - 8;
    const badgeY = by + barH / 2;
    ctx.fillStyle = u.team === 'p' ? '#1c6ce0' : '#cc2936';
    ctx.strokeStyle = '#140f1e';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(badgeX - 7, badgeY - 7, 14, 14, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 9px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(u.mon.c), badgeX, badgeY + 0.5);

    ctx.restore();
  }

  // Draw red forbidden zone & glowing placement cursor while dragging / selecting a card!
  function drawPlacementOverlay(ctx, state, hoverPos, selectedMon, t) {
    const eL = state.towers.find(tw => tw.team === 'e' && tw.kind === 'left');
    const eR = state.towers.find(tw => tw.team === 'e' && tw.kind === 'right');
    const leftOpen = !eL || eL.hp <= 0;
    const rightOpen = !eR || eR.hp <= 0;

    ctx.save();
    // Red forbidden overlay across enemy territory (retracts cleanly when a Side Tower falls!)
    const drawRedRect = (x, y, w, h) => {
      ctx.fillStyle = 'rgba(225, 42, 54, 0.28)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(255, 76, 86, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    };

    const pocketY = 216;
    const midX = W / 2;
    // Top enemy king territory always forbidden
    drawRedRect(PLAY.x0, PLAY.y0, PLAY.x1 - PLAY.x0, pocketY - PLAY.y0);
    // Left enemy half forbidden unless Left Side Tower is down
    if (!leftOpen) {
      drawRedRect(PLAY.x0, pocketY, midX - PLAY.x0, PLAY.riverY1 - pocketY);
    }
    // Right enemy half forbidden unless Right Side Tower is down
    if (!rightOpen) {
      drawRedRect(midX, pocketY, PLAY.x1 - midX, PLAY.riverY1 - pocketY);
    }

    // Subtle pulsing white grid over allowed player side
    ctx.strokeStyle = `rgba(255,255,255,${0.12 + Math.sin(t * 6) * 0.05})`;
    ctx.lineWidth = 1;
    ctx.strokeRect(PLAY.x0 + 2, PLAY.riverY1 + 2, PLAY.x1 - PLAY.x0 - 4, PLAY.y1 - PLAY.riverY1 - 4);

    // Live cursor ghost preview when hovering or dragging over arena
    if (hoverPos && selectedMon) {
      const ok = isValidDeployPoint(state, 'p', hoverPos.x, hoverPos.y);
      ctx.fillStyle = ok ? 'rgba(84, 232, 168, 0.22)' : 'rgba(255, 68, 84, 0.28)';
      ctx.strokeStyle = ok ? '#54f0aa' : '#ff4c5b';
      ctx.lineWidth = 2.4;
      // Attack range indicator
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.arc(hoverPos.x, hoverPos.y, selectedMon.rng, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      // Footprint circle
      ctx.beginPath(); ctx.arc(hoverPos.x, hoverPos.y, 18 * selectedMon.sc, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Ghost Pokémon sprite
      ctx.globalAlpha = ok ? 0.86 : 0.45;
      drawMonSprite(ctx, selectedMon.id, hoverPos.x, hoverPos.y, selectedMon.sc, -Math.PI / 2, 'Idle', t, 0, 0, !!selectedMon.air);
    }
    ctx.restore();
  }

  function isValidDeployPoint(state, team, x, y) {
    if (x < PLAY.x0 + 10 || x > PLAY.x1 - 10 || y < PLAY.y0 + 10 || y > PLAY.y1 - 10) return false;
    // Prevent dropping directly inside the river
    if (y > PLAY.riverY0 - 6 && y < PLAY.riverY1 + 6) return false;

    // Prevent dropping directly on top of a living tower
    for (const tw of state.towers) {
      if (tw.hp > 0 && Math.hypot(x - tw.x, y - tw.y) < tw.r + 12) return false;
    }

    if (team === 'p') {
      if (y >= PLAY.riverY1 + 6) return true;
      const eL = state.towers.find(tw => tw.team === 'e' && tw.kind === 'left');
      const eR = state.towers.find(tw => tw.team === 'e' && tw.kind === 'right');
      if (y >= 216 && y <= PLAY.riverY0 - 6) {
        if (x < W / 2 && (!eL || eL.hp <= 0)) return true;
        if (x >= W / 2 && (!eR || eR.hp <= 0)) return true;
      }
      return false;
    } else {
      if (y <= PLAY.riverY0 - 6) return true;
      const pL = state.towers.find(tw => tw.team === 'p' && tw.kind === 'left');
      const pR = state.towers.find(tw => tw.team === 'p' && tw.kind === 'right');
      if (y >= PLAY.riverY1 + 6 && y <= 418) {
        if (x < W / 2 && (!pL || pL.hp <= 0)) return true;
        if (x >= W / 2 && (!pR || pR.hp <= 0)) return true;
      }
      return false;
    }
  }

  function render(ctx, state, hoverPos, selectedMon) {
    if (!bgCanvas) buildStaticBg();
    ctx.save();

    // Subtle screen shake on big hits & tower falls
    if (state.shake > 0.2) {
      const sx = (Math.random() * 2 - 1) * state.shake;
      const sy = (Math.random() * 2 - 1) * state.shake;
      ctx.translate(sx, sy);
    }

    // 1. Static terrain
    if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0);

    // 2. Animated river, lily pads, bridges & torches
    drawAnimatedRiverAndBridges(ctx, state.t);

    // 3. Placement zone overlay when selecting/dragging a card
    if (selectedMon && state.phase === 'battle' && !state.demo) {
      drawPlacementOverlay(ctx, state, hoverPos, selectedMon, state.t);
    }

    // 4. Depth-sorted entities (Towers + Ground Units, then Air Units on top!)
    const groundItems = [];
    for (const tw of state.towers) groundItems.push({ y: tw.y + 8, kind: 'tower', obj: tw });
    for (const u of state.units) {
      if (!u.mon.air) groundItems.push({ y: u.y, kind: 'unit', obj: u });
    }
    groundItems.sort((a, b) => a.y - b.y);

    for (const item of groundItems) {
      if (item.kind === 'tower') drawTower(ctx, item.obj, state.t);
      else drawUnit(ctx, item.obj, state.t);
    }

    // Air/flying Pokémon rendered above ground & towers with floating shadows
    const airUnits = state.units.filter(u => u.mon.air).sort((a, b) => a.y - b.y);
    for (const u of airUnits) drawUnit(ctx, u, state.t);

    // 5. Projectiles & attack VFX
    for (const p of state.projectiles) VFX.drawProjectile(ctx, p, state.t);
    for (const fx of state.effects) VFX.drawEffect(ctx, fx, state.t);

    // 6. Center Clash Royale Banners (x2 Elixir, Overtime, Crown Scored!)
    if (state.banner && state.banner.t > 0) {
      const b = state.banner;
      const k = Math.min(1, (b.dur - b.t) / 0.18);
      const fade = Math.min(1, b.t / 0.28);
      const sc = 0.72 + 0.28 * k;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(W / 2, H * 0.44);
      ctx.scale(sc, sc);
      ctx.fillStyle = 'rgba(18, 13, 32, 0.84)';
      ctx.strokeStyle = b.col || '#ffd43b';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(-152, -32, 304, 64, 14); ctx.fill(); ctx.stroke();
      ctx.font = '800 22px "Chakra Petch", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#120c1e';
      ctx.strokeText(b.title, 0, b.sub ? -7 : 0);
      ctx.fillStyle = b.col || '#ffd43b';
      ctx.fillText(b.title, 0, b.sub ? -7 : 0);
      if (b.sub) {
        ctx.font = '700 12px "Barlow", system-ui, sans-serif';
        ctx.fillStyle = '#f2ecff';
        ctx.fillText(b.sub, 0, 15);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  return { W, H, PLAY, render, isValidDeployPoint };
})();
