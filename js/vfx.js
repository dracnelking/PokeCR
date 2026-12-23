// Pokemon Clash Royale — 18-Type Attack Sprites (Showdown FX + Pixel-Art Outlined Sprites) & VFX System
// ======================================================================================================
const VFX = (() => {
  const TAU = Math.PI * 2;

  // External Pokémon Showdown attack FX sprites (loaded opportunistically with instant pixel-art fallback!)
  const SHOWDOWN_FX = {
    Fire:     'https://play.pokemonshowdown.com/fx/fireball.png',
    Electric: 'https://play.pokemonshowdown.com/fx/lightning.png',
    Ghost:    'https://play.pokemonshowdown.com/fx/blackwisp.png',
    Dragon:   'https://play.pokemonshowdown.com/fx/bluefireball.png',
    Fairy:    'https://play.pokemonshowdown.com/fx/wisp.png',
    Psychic:  'https://play.pokemonshowdown.com/fx/flareball.png'
  };
  const FX_IMG = Object.create(null);
  function initExternalFx() {
    if (typeof Image === 'undefined') return;
    for (const [type, url] of Object.entries(SHOWDOWN_FX)) {
      const img = new Image();
      const rec = FX_IMG[type] = { img, ok: false };
      img.onload = () => { rec.ok = true; };
      img.src = url;
    }
  }
  initExternalFx();

  function shadeHex(hex, k) {
    const h = (hex || '#6390F0').replace('#', '');
    const r = Math.max(0, Math.min(255, Math.round(parseInt(h.slice(0, 2), 16) * k)));
    const g = Math.max(0, Math.min(255, Math.round(parseInt(h.slice(2, 4), 16) * k)));
    const b = Math.max(0, Math.min(255, Math.round(parseInt(h.slice(4, 6), 16) * k)));
    return `rgb(${r},${g},${b})`;
  }

  // Crisp outlined 16x16 pixel-art attack sprites cached once per type/shape (reusing PokeBatalla's arcade style)
  const PX_CACHE = Object.create(null);
  function makePx(key, rows, pal) {
    if (PX_CACHE[key]) return PX_CACHE[key];
    if (typeof document === 'undefined') return null;
    const sz = rows.length;
    const c = document.createElement('canvas');
    c.width = c.height = sz;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    for (let j = 0; j < sz; j++) {
      for (let i = 0; i < sz; i++) {
        const ch = rows[j][i];
        if (pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(i, j, 1, 1); }
      }
    }
    return PX_CACHE[key] = c;
  }

  const SHAPE_FIRE = [
    '......oooo......',
    '....oorrrroo....',
    '...orrrrrrrro...',
    '..orrrooooorro..',
    '.orrrroooooorro.',
    '.orroyyyyyyorro.',
    'orrrooywwyoorrro',
    'orroyywwwwyyorro',
    'orroyywwwwyyorro',
    'orroyyyyyyyyorro',
    '.orroyyyyyyorro.',
    '.orrrooooooorro.',
    '..orrrrooorrro..',
    '...oorrrrrroo...',
    '.....oooooo.....',
    '................'
  ];
  const SHAPE_ORB = [
    '.....oooooo.....',
    '...oobbbbbboo...',
    '..obbbllllbbbo..',
    '.obbllwwwwllbbo.',
    '.obllwwllbbllbo.',
    'obllwwbbbbbbllbo',
    'obllwbbbbbbbblbo',
    'obbbbbbbbbbbbbbo',
    'obbbbbbbbbbbbbbo',
    'obbbbbbbbbbdddbo',
    '.obbbbbbbbdddbo.',
    '.obddddbbddddbo.',
    '..ooddddddbboo..',
    '...ooddddddoo...',
    '.....oooooo.....',
    '................'
  ];
  const SHAPE_LEAF = [
    '..........oooo..',
    '........oollllo.',
    '.......olllllllo',
    '......olllwwlllo',
    '.....olllwllllbo',
    '....olllwlllbbbo',
    '...olllwlllbbbbo',
    '..olllwlllbbbbbo',
    '.olllwlllbbbbbbo',
    '.olllwllbbbbbbo.',
    '.olllwlbbbbbbo..',
    '..olllbbbbbbo...',
    '..olbbbbbbbo....',
    '.oobbbbbbbo.....',
    'oo..oooooo......',
    '................'
  ];
  const SHAPE_ICE = [
    '.......oo.......',
    '......owwo......',
    '.....owllwo.....',
    '....owllllwo....',
    '...owllbbllwo...',
    '..owllbbbbllwo..',
    '.owllbbbbbbllwo.',
    'owllbbwwwwbbllwo',
    'owllbbwwwwbbllwo',
    '.owllbbbbbbllwo.',
    '..owllbbbbllwo..',
    '...owllbbllwo...',
    '....owllllwo....',
    '.....owllwo.....',
    '......owwo......',
    '.......oo.......'
  ];
  const SHAPE_ROCK = [
    '....oooooooo....',
    '..oolllllllloo..',
    '.olllbbbbbbbbbo.',
    '.ollbbbbbbbbddo.',
    'olbbbbbbbbbbdddo',
    'olbbwwbbbbbbdddo',
    'olbbwbbbbbbbdddo',
    'obbbbbbbbbbbdddo',
    'obbbbbbbbbbbdddo',
    'obbbbbbbbbbddddo',
    '.obddddbbbddddo.',
    '.odddddddddbbdo.',
    '..oodddddddddo..',
    '...ooodddddoo...',
    '.....oooooo.....',
    '................'
  ];
  const SHAPE_STAR = [
    '.......oo.......',
    '......oyyo......',
    '......oyyo......',
    '.....oywwyo.....',
    '....oywwwwyo....',
    '.oooywwwwwwyooo.',
    'oyyywwwwwwwwyyyo',
    '.ooywwwwwwwwyoo.',
    '..oywwwwwwwwyo..',
    '...oywwwwwwyo...',
    '..oyywwyywwyyo..',
    '..oyyoo..ooyyo..',
    '.oyyo......oyyo.',
    '.ooo........ooo.',
    '................',
    '................'
  ];

  function getSpriteForType(type) {
    const col = (TYPES[type] && TYPES[type][1]) || '#A8A77A';
    if (type === 'Fire') {
      return makePx('Fire', SHAPE_FIRE, { o: '#461212', r: '#e84414', y: '#ff9e1c', w: '#fff275' });
    }
    if (type === 'Grass' || type === 'Bug') {
      return makePx(type, SHAPE_LEAF, { o: '#163812', l: '#a8f06a', b: col, w: '#ffffff' });
    }
    if (type === 'Ice') {
      return makePx('Ice', SHAPE_ICE, { o: '#14384c', w: '#ffffff', l: '#c8f6ff', b: '#59c9e8' });
    }
    if (type === 'Rock' || type === 'Ground') {
      return makePx(type, SHAPE_ROCK, { o: '#2a1e10', l: '#e8d098', b: col, d: shadeHex(col, 0.58), w: '#fff4d6' });
    }
    if (type === 'Electric' || type === 'Fairy') {
      return makePx(type, SHAPE_STAR, { o: '#2c1808', y: col, w: '#ffffff' });
    }
    return makePx('orb_' + type, SHAPE_ORB, {
      o: '#161224',
      l: type === 'Water' ? '#8ce2ff' : '#ffffff',
      b: col,
      d: shadeHex(col, 0.55),
      w: '#ffffff'
    });
  }

  function boltPath(x1, y1, x2, y2, jag = 10) {
    const pts = [[x1, y1]];
    const steps = 7;
    const dx = x2 - x1, dy = y2 - y1;
    const L = Math.hypot(dx, dy) || 1;
    const px = -dy / L, py = dx / L;
    for (let i = 1; i < steps; i++) {
      const k = i / steps;
      const off = (Math.random() * 2 - 1) * jag * Math.sin(k * Math.PI);
      pts.push([x1 + dx * k + px * off, y1 + dy * k + py * off]);
    }
    pts.push([x2, y2]);
    return pts;
  }

  function drawBolt(ctx, pts, col, w = 2.6) {
    if (!pts || pts.length < 2) return;
    ctx.save();
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'round';
    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    };
    ctx.strokeStyle = 'rgba(20,16,8,0.85)';
    ctx.lineWidth = w * 2.5 + 2;
    trace();
    ctx.strokeStyle = col;
    ctx.lineWidth = w * 1.45;
    trace();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.2, w * 0.55);
    trace();
    ctx.restore();
  }

  // Draw an energetic continuous elemental beam (like Venusaur's Solar/Leaf beam & Blastoise's Hydro Pump in the reference image!)
  function drawBeam(ctx, x1, y1, x2, y2, type, alpha, t) {
    const col = (TYPES[type] && TYPES[type][1]) || '#6390F0';
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

    if (type === 'Electric') {
      drawBolt(ctx, boltPath(x1, y1, x2, y2, 13), '#ffe44d', 3.0);
      drawBolt(ctx, boltPath(x1, y1, x2, y2, 8), '#7ee8ff', 1.6);
      ctx.restore();
      return;
    }

    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);

    ctx.translate(x1, y1);
    ctx.rotate(ang);

    // Outer luminous aura
    ctx.lineCap = 'round';
    ctx.strokeStyle = col;
    ctx.globalAlpha = alpha * 0.34;
    ctx.lineWidth = 22 + Math.sin(t * 35) * 3;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke();

    // Main saturated stream
    ctx.globalAlpha = alpha * 0.88;
    ctx.lineWidth = 10.5 + Math.sin(t * 42) * 2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke();

    // Bright white core
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = alpha * 0.95;
    ctx.lineWidth = 4.2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke();

    // Travelling elemental droplets/leaves/sparks along the beam
    const spr = getSpriteForType(type);
    const count = Math.max(3, Math.floor(len / 26));
    for (let i = 0; i < count; i++) {
      const p = ((t * 4.5 + i / count) % 1);
      const bx = p * len;
      const by = Math.sin(p * 14 + t * 18 + i) * 5.5;
      const sz = 11 + Math.sin(p * Math.PI) * 5;
      if (spr) {
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = alpha * 0.95;
        ctx.drawImage(spr, bx - sz / 2, by - sz / 2, sz, sz);
      }
    }

    // Impact flare at endpoint
    const flareR = 14 + Math.sin(t * 40) * 3;
    const g = ctx.createRadialGradient(len, 0, 1, len, 0, flareR);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, col);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(len, 0, flareR, 0, TAU); ctx.fill();

    ctx.restore();
  }

  // Draw a travelling attack projectile sprite
  function drawProjectile(ctx, p, t) {
    const col = (TYPES[p.type] && TYPES[p.type][1]) || '#A8A77A';
    ctx.save();

    // Glowing trail
    if (p.trail && p.trail.length > 1) {
      for (let i = 0; i < p.trail.length; i++) {
        const pt = p.trail[i];
        const k = (i + 1) / p.trail.length;
        ctx.globalAlpha = k * 0.42;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, p.r * (0.35 + k * 0.55), 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Electric bolt line tail
    if (p.type === 'Electric' && p.trail && p.trail.length >= 2) {
      const tail = p.trail[0];
      drawBolt(ctx, boltPath(tail.x, tail.y, p.x, p.y, 7), '#ffe44d', 2.0);
    }

    // Subtle soft glow behind projectile
    const glow = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.r * 2.1);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.4, col);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 2.1, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;

    // Sprite render (Showdown FX sprite if loaded & matching, else crisp pixel-art sprite!)
    const ang = Math.atan2(p.vy, p.vx);
    const sz = p.r * 2.55;
    const ext = FX_IMG[p.type];
    ctx.translate(p.x, p.y);
    ctx.rotate(p.type === 'Grass' || p.type === 'Ice' || p.type === 'Rock' ? t * 10 + p.seed : ang);

    if (ext && ext.ok && p.r >= 7) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(ext.img, -sz * 0.58, -sz * 0.58, sz * 1.16, sz * 1.16);
    } else {
      const spr = getSpriteForType(p.type);
      if (spr) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(spr, -sz * 0.5, -sz * 0.5, sz, sz);
      } else {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(0, 0, p.r, 0, TAU); ctx.fill();
      }
    }

    ctx.restore();
  }

  // Draw transient effects (impacts, melee slashes, AoE rings, rubble, floating text)
  function drawEffect(ctx, fx, t) {
    const k = Math.min(1, fx.t / fx.dur);
    const alpha = 1 - k;
    ctx.save();

    if (fx.kind === 'beam') {
      drawBeam(ctx, fx.x1, fx.y1, fx.x2, fx.y2, fx.type, alpha, t);
    } else if (fx.kind === 'ring') {
      const r = fx.r * (0.25 + 0.85 * Math.sqrt(k));
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = fx.col;
      ctx.lineWidth = Math.max(1.5, (fx.w || 6) * alpha);
      ctx.beginPath(); ctx.arc(fx.x, fx.y, r, 0, TAU); ctx.stroke();
      ctx.fillStyle = fx.col;
      ctx.globalAlpha = alpha * 0.22;
      ctx.fill();
    } else if (fx.kind === 'slash') {
      ctx.translate(fx.x, fx.y);
      ctx.rotate(fx.ang);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#181424';
      ctx.lineWidth = 9 * alpha + 2;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, fx.r, -0.9, 0.9); ctx.stroke();
      ctx.strokeStyle = fx.col;
      ctx.lineWidth = 5.5 * alpha + 1;
      ctx.beginPath(); ctx.arc(0, 0, fx.r, -0.9, 0.9); ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2 * alpha;
      ctx.beginPath(); ctx.arc(0, 0, fx.r, -0.7, 0.7); ctx.stroke();
    } else if (fx.kind === 'deploy') {
      const r = fx.r * (0.4 + 0.7 * (1 - k));
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = fx.team === 'p' ? '#56d1ff' : '#ff6b6b';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, r, 0, TAU); ctx.stroke();
      // Vertical Pokéball summon beam
      const grad = ctx.createLinearGradient(fx.x, fx.y - 75, fx.x, fx.y);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, fx.team === 'p' ? 'rgba(92,208,255,0.75)' : 'rgba(255,105,105,0.75)');
      ctx.fillStyle = grad;
      ctx.fillRect(fx.x - 10 * alpha, fx.y - 75, 20 * alpha, 75);
    } else if (fx.kind === 'particle') {
      const px = fx.x + fx.vx * fx.t;
      const py = fx.y + fx.vy * fx.t + (fx.grav ? 0.5 * fx.grav * fx.t * fx.t : 0);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#181424';
      ctx.beginPath(); ctx.arc(px, py, fx.sz + 1.2, 0, TAU); ctx.fill();
      ctx.fillStyle = fx.col;
      ctx.beginPath(); ctx.arc(px, py, fx.sz, 0, TAU); ctx.fill();
    } else if (fx.kind === 'text') {
      const py = fx.y - k * 26;
      ctx.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
      ctx.font = `800 ${fx.size || 13}px "Chakra Petch", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#140e1f';
      ctx.strokeText(fx.txt, fx.x, py);
      ctx.fillStyle = fx.col || '#ffffff';
      ctx.fillText(fx.txt, fx.x, py);
    } else if (fx.kind === 'emote') {
      const pop = fx.t < 0.14 ? 0.5 + 0.6 * (fx.t / 0.14) : (fx.t < 0.24 ? 1.1 - 0.1 * ((fx.t - 0.14) / 0.1) : 1);
      const al = fx.t > fx.dur - 0.3 ? Math.max(0, (fx.dur - fx.t) / 0.3) : 1;
      ctx.globalAlpha = al;
      ctx.translate(fx.x, fx.y - Math.sin(fx.t * 4) * 3);
      ctx.scale(pop, pop);
      // Speech bubble
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1e1a2e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-24, -22, 48, 38, 12);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6, 16); ctx.lineTo(0, 24); ctx.lineTo(6, 16);
      ctx.fill(); ctx.stroke();
      ctx.font = '24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fx.txt, 0, -2);
    }
    ctx.restore();
  }

  return { drawBeam, drawProjectile, drawEffect, getSpriteForType, shadeHex };
})();
