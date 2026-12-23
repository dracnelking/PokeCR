// Pokemon Clash Royale — Real-Time Battle Simulation Engine (Elixir, 5+1 Deck Cycle, Pathfinding, Towers & Smart AI)
// ==================================================================================================================
const ENGINE = (() => {
  const MAX_ELIXIR = 10;
  const START_ELIXIR = 5.0;
  const REGULAR_TIME = 180;  // 3:00
  const OVERTIME_LEN = 90;   // 1:30 Sudden Death
  const ELIXIR_RATE_1X = 0.50; // 1 elixir every 2.0s (approved Option B)
  const ELIXIR_RATE_2X = 1.00; // 1 elixir every 1.0s (last 60s)
  const ELIXIR_RATE_3X = 1.50; // 1 elixir every 0.67s (Overtime)

  let nextUid = 1;

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function createTeamState(deckIds, side, demo = false) {
    const ordered = shuffle(deckIds);
    const isBossAI = !demo && side === 'e';
    return {
      side,
      deck: deckIds.slice(),
      hand: ordered.slice(0, 5), // 5 cards visible in hand (approved Option B!)
      next: ordered[5],          // 1 Next preview card
      elixir: isBossAI ? 6.0 : START_ELIXIR,
      crowns: 0,
      aiTimer: isBossAI ? 0.35 : 0.9,
      stats: { deployed: 0, dmgDealt: 0, kos: 0 }
    };
  }

  // Generate a synergized random valid deck for the Inferno AI (always has anti-air, ranged/splash & tankiness)
  function smartRandomAIDeck() {
    let best = randomValidDeck(), bestScore = -1e9;
    for (let t = 0; t < 12; t++) {
      const cand = randomValidDeck();
      const mons = cand.map(id => MON_BY_ID[id]);
      const ranged = mons.filter(m => m.rng > 65).length;
      const splash = mons.filter(m => m.sp > 0).length;
      const airHit = mons.filter(m => m.ha).length;
      const tanks  = mons.filter(m => m.hp >= 1600).length;
      const types  = new Set(mons.flatMap(m => m.t)).size;
      const sc = ranged * 8 + splash * 10 + Math.min(4, airHit) * 12 + tanks * 7 + types * 3;
      if (sc > bestScore) { bestScore = sc; best = cand; }
    }
    return best;
  }

  function pickGuardianThemes() {
    const idx1 = Math.floor(Math.random() * GUARDIAN_THEMES.length);
    let idx2 = Math.floor(Math.random() * (GUARDIAN_THEMES.length - 1));
    if (idx2 >= idx1) idx2++;
    return { p: GUARDIAN_THEMES[idx1], e: GUARDIAN_THEMES[idx2] };
  }

  function createMatch(playerDeck, enemyDeck, opts = {}) {
    const isDemo = !!opts.demo;
    const pDeck = (playerDeck && playerDeck.length === 6) ? playerDeck.slice() : randomValidDeck();
    const eDeck = (enemyDeck && enemyDeck.length === 6)
      ? enemyDeck.slice()
      : (isDemo ? randomValidDeck() : smartRandomAIDeck());
    const themes = pickGuardianThemes();

    // Preload sprites for all 12 deck Pokémon + 6 tower guardians
    const preloadIds = new Set([
      ...pDeck, ...eDeck,
      themes.p.king, themes.p.left, themes.p.right,
      themes.e.king, themes.e.left, themes.e.right
    ]);
    for (const id of preloadIds) {
      ensureSprite(id);
      ensurePmd(id);
    }

    const towers = [];
    for (const side of ['e', 'p']) {
      const th = themes[side];
      const mapG = { king: th.king, left: th.left, right: th.right };
      for (const kind of ['king', 'left', 'right']) {
        // In demo mode keep both sides symmetric; in real battles AI towers keep their devastating boss firepower!
        const cfg = (isDemo && side === 'e') ? ARENA.PLAY.towers.p[kind] : ARENA.PLAY.towers[side][kind];
        const pos = ARENA.PLAY.towers[side][kind];
        const gid = mapG[kind];
        const gMon = MON_BY_ID[gid] || MON_BY_ID[25];
        towers.push({
          id: `${side}_${kind}`,
          team: side,
          kind,
          x: pos.x, y: pos.y,
          r: pos.r, w: pos.w, h: pos.h,
          hp: cfg.maxHp, maxHp: cfg.maxHp,
          dmg: cfg.dmg, cd: cfg.cd, rng: cfg.rng,
          atkTimer: 0.35,
          awake: kind !== 'king', // King Tower sleeps until damaged or a Side Tower falls!
          guardianId: gid,
          atkType: gMon.t[0],
          aimAngle: side === 'p' ? -Math.PI / 2 : Math.PI / 2,
          fireFx: 0,
          flash: 0
        });
      }
    }

    const rivalName = RIVAL_NAMES[Math.floor(Math.random() * RIVAL_NAMES.length)];
    const rivalTrophies = 40 + Math.floor(Math.random() * 140) * 5;

    return {
      demo: isDemo,
      phase: 'battle', // 'battle' | 'end'
      t: 0,
      timeLeft: REGULAR_TIME,
      overtime: false,
      tiebreaker: false,
      doubleElixirShown: false,
      elixirMult: 1,
      winner: null, // 'p' | 'e' | 'draw'
      endReason: '',
      rivalName,
      rivalTrophies,
      themes,
      teams: {
        p: createTeamState(pDeck, 'p', isDemo),
        e: createTeamState(eDeck, 'e', isDemo)
      },
      towers,
      units: [],
      projectiles: [],
      effects: [],
      shake: 0,
      banner: opts.demo ? null : { title: '¡A LUCHAR!', sub: `${themes.p.name} vs ${themes.e.name}`, col: '#ffd43b', t: 1.8, dur: 1.8 }
    };
  }

  function showBanner(state, title, sub, col = '#ffd43b', dur = 2.0) {
    if (state.demo) return;
    state.banner = { title, sub, col, t: dur, dur };
  }

  function spawnParticles(state, x, y, col, count = 8, spd = 110, sz = 3.2, grav = 0) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = spd * (0.35 + Math.random() * 0.85);
      state.effects.push({
        kind: 'particle',
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        col: i % 3 === 0 ? '#ffffff' : col,
        sz: sz * (0.7 + Math.random() * 0.6),
        grav,
        t: 0,
        dur: 0.25 + Math.random() * 0.22
      });
    }
  }

  function popText(state, x, y, txt, col = '#ffffff', size = 12) {
    if (state.demo) return;
    state.effects.push({ kind: 'text', x, y, txt, col, size, t: 0, dur: 0.72 });
  }

  function sendEmote(state, team, emoji) {
    const king = state.towers.find(tw => tw.team === team && tw.kind === 'king');
    const x = king ? king.x + (team === 'p' ? 38 : -38) : ARENA.W / 2;
    const y = king ? king.y - 38 : (team === 'p' ? 500 : 120);
    state.effects.push({ kind: 'emote', x, y, txt: emoji, t: 0, dur: 2.2 });
    if (!state.demo) AUDIO.ui('pick');
  }

  // Deploy a card from hand slot (0..4) onto (x, y)
  function playCard(state, teamSide, handIdx, x, y) {
    if (state.phase !== 'battle') return false;
    const tm = state.teams[teamSide];
    if (!tm || handIdx < 0 || handIdx >= tm.hand.length) return false;
    const monId = tm.hand[handIdx];
    const mon = MON_BY_ID[monId];
    if (!mon) return false;
    if (tm.elixir + 0.001 < mon.c) return false;
    if (!ARENA.isValidDeployPoint(state, teamSide, x, y)) return false;

    // Deduct elixir & cycle 5+1 hand (Option B: Next immediately enters slot, played card goes to Next!)
    tm.elixir = Math.max(0, tm.elixir - mon.c);
    tm.hand[handIdx] = tm.next;
    tm.next = monId;
    tm.stats.deployed++;

    const isBossUnit = !state.demo && teamSide === 'e';
    const statBoost = isBossUnit ? 1.08 : 1.0;
    const unitHp = Math.round(mon.hp * statBoost);
    const unitDmg = Math.round(mon.dmg * statBoost);

    const deployTime = isBossUnit ? (mon.c >= 9 ? 0.85 : 0.65) : (mon.c >= 9 ? 1.05 : 0.80);
    const unit = {
      uid: nextUid++,
      team: teamSide,
      mon,
      x, y,
      r: 13 * mon.sc,
      hp: unitHp,
      maxHp: unitHp,
      dmg: unitDmg,
      cd: mon.cd,
      rng: mon.rng,
      spd: mon.spd,
      isRanged: mon.rng > 65,
      air: !!mon.air,
      hitsAir: !!mon.ha,
      splash: mon.sp,
      atkTimer: 0.15,
      atkAnim: 0,
      deployT: deployTime,
      deployMax: deployTime,
      angle: teamSide === 'p' ? -Math.PI / 2 : Math.PI / 2,
      moving: false,
      flash: 0,
      seed: Math.random() * 100
    };
    state.units.push(unit);

    // Summon ring & beam VFX
    state.effects.push({ kind: 'deploy', x, y, r: unit.r * 1.4, team: teamSide, t: 0, dur: 0.45 });
    spawnParticles(state, x, y, teamSide === 'p' ? '#58d0ff' : '#ff6874', 10, 95, 3);
    if (!state.demo) {
      AUDIO.deploy(mon.c);
      AUDIO.cry(mon.id);
    }
    return true;
  }

  function applyDamageToTower(state, tw, dmg, attackerTeam) {
    if (tw.hp <= 0) return;
    tw.hp = Math.max(0, tw.hp - dmg);
    tw.flash = 0.14;
    if (state.teams[attackerTeam]) state.teams[attackerTeam].stats.dmgDealt += dmg;

    // Taking direct damage wakes up a sleeping King Tower!
    if (tw.kind === 'king' && !tw.awake) {
      tw.awake = true;
      popText(state, tw.x, tw.y - 34, '¡REY ACTIVADO!', '#ffd43b', 13);
    }

    if (tw.hp <= 0) {
      onTowerDestroyed(state, tw, attackerTeam);
    }
  }

  function onTowerDestroyed(state, tw, attackerTeam) {
    const isKing = tw.kind === 'king';
    state.shake = Math.max(state.shake, isKing ? 14 : 9);
    spawnParticles(state, tw.x, tw.y, '#c8c4cc', isKing ? 28 : 18, 175, 5, 220);
    spawnParticles(state, tw.x, tw.y, '#ff9933', isKing ? 22 : 14, 140, 4.5, 60);
    state.effects.push({ kind: 'ring', x: tw.x, y: tw.y, r: isKing ? 86 : 62, col: '#ffd43b', w: 8, t: 0, dur: 0.5 });

    if (!state.demo) AUDIO.towerFall(isKing);

    // Wake up defender's King Tower when either Side Tower falls
    const defKing = state.towers.find(t => t.team === tw.team && t.kind === 'king');
    if (defKing && !defKing.awake && defKing.hp > 0) {
      defKing.awake = true;
    }

    if (isKing) {
      // Destroying King Tower awards all 3 crowns & ends the battle instantly!
      state.teams[attackerTeam].crowns = 3;
      for (const other of state.towers) {
        if (other.team === tw.team) other.hp = 0;
      }
      finishMatch(state, attackerTeam, '¡Torre Principal destruida!');
    } else {
      state.teams[attackerTeam].crowns = Math.min(3, state.teams[attackerTeam].crowns + 1);
      const who = attackerTeam === 'p' ? '¡CORONA AZUL!' : '¡CORONA ROJA!';
      showBanner(state, who, attackerTeam === 'p' ? 'Zona de despliegue ampliada' : '¡Defiende tu Torre Principal!', attackerTeam === 'p' ? '#58c8ff' : '#ff5e6c', 1.7);

      // Sudden Death Overtime: first tower destroyed wins immediately!
      if (state.overtime) {
        finishMatch(state, attackerTeam, '¡Victoria en Muerte Súbita!');
      }
    }
  }

  function applyDamageToUnit(state, target, rawDmg, atkType, attackerTeam) {
    if (target.hp <= 0) return;
    const eff = typeEffectiveness(atkType, target.mon.t);
    const dmg = Math.max(1, Math.round(rawDmg * eff));
    target.hp = Math.max(0, target.hp - dmg);
    target.flash = 0.14;
    if (state.teams[attackerTeam]) state.teams[attackerTeam].stats.dmgDealt += dmg;

    if (eff > 1.1 && Math.random() < 0.35) {
      popText(state, target.x, target.y - 26, '¡Eficaz!', '#ffe45e', 11);
    }

    if (target.hp <= 0) {
      if (state.teams[attackerTeam]) state.teams[attackerTeam].stats.kos++;
      const col = (TYPES[target.mon.t[0]] && TYPES[target.mon.t[0]][1]) || '#ffffff';
      spawnParticles(state, target.x, target.y, col, 10, 120, 3.5);
      if (!state.demo) AUDIO.ko();
    }
  }

  function dealAttackImpact(state, attackerTeam, target, x, y, dmg, atkType, splash) {
    const col = (TYPES[atkType] && TYPES[atkType][1]) || '#ffffff';

    if (splash > 0) {
      state.effects.push({ kind: 'ring', x, y, r: splash, col, w: 5, t: 0, dur: 0.3 });
      spawnParticles(state, x, y, col, 9, 120, 3.2);
      // Splash hits all enemy units in radius
      for (const u of state.units) {
        if (u.team !== attackerTeam && u.hp > 0 && Math.hypot(u.x - x, u.y - y) <= splash + u.r * 0.65) {
          applyDamageToUnit(state, u, dmg, atkType, attackerTeam);
        }
      }
      // Splash also hits any enemy tower in radius
      for (const tw of state.towers) {
        if (tw.team !== attackerTeam && tw.hp > 0 && Math.hypot(tw.x - x, tw.y - y) <= splash + tw.r) {
          applyDamageToTower(state, tw, dmg, attackerTeam);
        }
      }
    } else if (target && target.hp > 0) {
      spawnParticles(state, target.x, target.y, col, 5, 85, 2.6);
      if (target.kind) applyDamageToTower(state, target, dmg, attackerTeam);
      else applyDamageToUnit(state, target, dmg, atkType, attackerTeam);
    }
  }

  function executeUnitAttack(state, u, target) {
    const atkType = u.mon.at;
    const col = (TYPES[atkType] && TYPES[atkType][1]) || '#ffffff';
    u.angle = Math.atan2(target.y - u.y, target.x - u.x);
    u.atkAnim = 0.28;
    u.atkTimer = u.cd;

    if (!state.demo) AUDIO.attack(atkType, u.mon.c >= 7);

    if (u.mon.as === 'beam') {
      // Instant elemental beam stream!
      state.effects.push({
        kind: 'beam',
        x1: u.x, y1: u.y - (u.air ? 10 : 4),
        x2: target.x, y2: target.y - (target.air ? 10 : 4),
        type: atkType,
        t: 0,
        dur: 0.26
      });
      dealAttackImpact(state, u.team, target, target.x, target.y, u.dmg, atkType, u.splash);
    } else if (u.isRanged) {
      // Launch elemental attack sprite projectile
      const speed = u.mon.as === 'aoe' ? 235 : 290;
      const sx = u.x + Math.cos(u.angle) * 10;
      const sy = u.y - (u.air ? 10 : 4) + Math.sin(u.angle) * 10;
      state.projectiles.push({
        team: u.team,
        type: atkType,
        x: sx, y: sy,
        vx: Math.cos(u.angle) * speed,
        vy: Math.sin(u.angle) * speed,
        speed,
        target,
        tx: target.x, ty: target.y,
        dmg: u.dmg,
        splash: u.splash,
        r: u.mon.c >= 9 ? 10 : (u.mon.c >= 7 ? 8.5 : 7),
        trail: [],
        seed: Math.random() * 10,
        life: 1.6
      });
    } else {
      // Melee / Cleave strike
      state.effects.push({
        kind: 'slash',
        x: u.x + Math.cos(u.angle) * (u.r * 0.6),
        y: u.y + Math.sin(u.angle) * (u.r * 0.6),
        ang: u.angle,
        r: u.r + 12,
        col,
        t: 0,
        dur: 0.20
      });
      dealAttackImpact(state, u.team, target, target.x, target.y, u.dmg, atkType, u.splash);
    }
  }

  function findTargetForUnit(state, u) {
    const aggroRange = Math.max(138, u.rng + 44);
    let bestUnit = null, bestUDist = aggroRange;

    for (const e of state.units) {
      if (e.team === u.team || e.hp <= 0) continue;
      if (e.air && !u.hitsAir) continue;
      const d = Math.hypot(e.x - u.x, e.y - u.y) - e.r;
      if (d < bestUDist) {
        bestUDist = d;
        bestUnit = e;
      }
    }
    if (bestUnit) return bestUnit;

    // Otherwise target the closest living enemy tower in our lane (Side Tower first, then King)
    const enemyTowers = state.towers.filter(tw => tw.team !== u.team && tw.hp > 0);
    if (!enemyTowers.length) return null;

    // Prefer same-lane side tower if alive
    const mySide = u.x < ARENA.W / 2 ? 'left' : 'right';
    const laneTower = enemyTowers.find(tw => tw.kind === mySide);
    if (laneTower) {
      // Unless we are already right next to King Tower!
      const king = enemyTowers.find(tw => tw.kind === 'king');
      if (king && Math.hypot(king.x - u.x, king.y - u.y) < Math.hypot(laneTower.x - u.x, laneTower.y - u.y) - 45) {
        return king;
      }
      return laneTower;
    }
    // Closest remaining tower (usually King Tower!)
    let bestT = enemyTowers[0], bestTD = 1e9;
    for (const tw of enemyTowers) {
      const d = Math.hypot(tw.x - u.x, tw.y - u.y);
      if (d < bestTD) { bestTD = d; bestT = tw; }
    }
    return bestT;
  }

  // Steer ground units cleanly across the Left or Right wooden bridge when crossing the river
  function steeringWaypoint(u, target) {
    if (u.air) return { x: target.x, y: target.y };

    const rY0 = ARENA.PLAY.riverY0;
    const rY1 = ARENA.PLAY.riverY1;
    const rMid = ARENA.PLAY.riverY;
    const uBelow = u.y > rMid;
    const tBelow = target.y > rMid;

    if (uBelow !== tBelow) {
      // Pick closest wooden bridge (unless already aligned inside one)
      const bL = ARENA.PLAY.bridgeL;
      const bR = ARENA.PLAY.bridgeR;
      const dL = Math.abs(u.x - bL.x) + Math.abs(target.x - bL.x) * 0.45;
      const dR = Math.abs(u.x - bR.x) + Math.abs(target.x - bR.x) * 0.45;
      const br = dL <= dR ? bL : bR;
      const inBridgeX = Math.abs(u.x - br.x) <= (br.w * 0.36);

      if (!inBridgeX) {
        // Walk to bridge entrance on our side of the river
        const entryY = uBelow ? (rY1 + 14) : (rY0 - 14);
        return { x: br.x, y: entryY };
      } else {
        // Cross straight across the wooden bridge!
        const exitY = uBelow ? (rY0 - 16) : (rY1 + 16);
        return { x: br.x, y: exitY };
      }
    }
    return { x: target.x, y: target.y };
  }

  function clampGroundPosition(u) {
    const P = ARENA.PLAY;
    u.x = Math.max(P.x0 + u.r * 0.6, Math.min(P.x1 - u.r * 0.6, u.x));
    u.y = Math.max(P.y0 + u.r * 0.6, Math.min(P.y1 - u.r * 0.6, u.y));

    if (!u.air) {
      // Prevent ground units from stepping into river water outside the two bridges
      const inL = Math.abs(u.x - P.bridgeL.x) <= P.bridgeL.w * 0.44;
      const inR = Math.abs(u.x - P.bridgeR.x) <= P.bridgeR.w * 0.44;
      if (!inL && !inR && u.y > P.riverY0 - u.r * 0.4 && u.y < P.riverY1 + u.r * 0.4) {
        if (u.y < P.riverY) u.y = P.riverY0 - u.r * 0.4;
        else u.y = P.riverY1 + u.r * 0.4;
      }
    }
  }

  function stepTowers(state, dt) {
    for (const tw of state.towers) {
      if (tw.flash > 0) tw.flash = Math.max(0, tw.flash - dt);
      if (tw.fireFx > 0) tw.fireFx = Math.max(0, tw.fireFx - dt);
      if (tw.hp <= 0 || !tw.awake) continue;

      tw.atkTimer -= dt;
      if (tw.atkTimer > 0) continue;

      // Pick closest living enemy unit within tower range (towers hit both ground & air!)
      let target = null, bestD = tw.rng;
      for (const u of state.units) {
        if (u.team === tw.team || u.hp <= 0) continue;
        const d = Math.hypot(u.x - tw.x, u.y - tw.y);
        if (d <= bestD) { bestD = d; target = u; }
      }

      if (target) {
        tw.atkTimer = tw.cd;
        tw.fireFx = 0.24;
        tw.aimAngle = Math.atan2(target.y - tw.y, target.x - tw.x);
        const fireY = tw.y - tw.h * 0.24;

        // Elemental tower beams (like Venusaur's green beam & Blastoise's blue beam in the reference image!)
        if (['Grass', 'Water', 'Fire', 'Electric', 'Psychic', 'Ice', 'Dragon'].includes(tw.atkType)) {
          state.effects.push({
            kind: 'beam',
            x1: tw.x, y1: fireY,
            x2: target.x, y2: target.y - (target.air ? 10 : 4),
            type: tw.atkType,
            t: 0,
            dur: 0.24
          });
          applyDamageToUnit(state, target, tw.dmg, tw.atkType, tw.team);
          const col = (TYPES[tw.atkType] && TYPES[tw.atkType][1]) || '#ffffff';
          spawnParticles(state, target.x, target.y, col, 6, 95, 2.8);
        } else {
          // Projectile tower attack
          const speed = 340;
          state.projectiles.push({
            team: tw.team,
            type: tw.atkType,
            x: tw.x, y: fireY,
            vx: Math.cos(tw.aimAngle) * speed,
            vy: Math.sin(tw.aimAngle) * speed,
            speed,
            target,
            tx: target.x, ty: target.y,
            dmg: tw.dmg,
            splash: 0,
            r: 7.5,
            trail: [],
            seed: Math.random() * 10,
            life: 1.2
          });
        }
        if (!state.demo) AUDIO.towerShot(tw.atkType);
      }
    }
  }

  function stepUnits(state, dt) {
    for (const u of state.units) {
      if (u.hp <= 0) continue;
      if (u.flash > 0) u.flash = Math.max(0, u.flash - dt);
      if (u.atkAnim > 0) u.atkAnim = Math.max(0, u.atkAnim - dt);

      if (u.deployT > 0) {
        u.deployT = Math.max(0, u.deployT - dt);
        u.moving = false;
        continue;
      }

      if (u.atkTimer > 0) u.atkTimer = Math.max(0, u.atkTimer - dt);

      const target = findTargetForUnit(state, u);
      if (!target) { u.moving = false; continue; }

      const distToTarget = Math.hypot(target.x - u.x, target.y - u.y);
      const effectiveRange = u.rng + (target.r || 14);

      if (distToTarget <= effectiveRange) {
        u.moving = false;
        u.angle = Math.atan2(target.y - u.y, target.x - u.x);
        if (u.atkTimer <= 0) {
          executeUnitAttack(state, u, target);
        }
      } else {
        const wp = steeringWaypoint(u, target);
        const dx = wp.x - u.x, dy = wp.y - u.y;
        const d = Math.hypot(dx, dy) || 1;
        u.x += (dx / d) * u.spd * dt;
        u.y += (dy / d) * u.spd * dt;
        u.angle = Math.atan2(dy, dx);
        u.moving = true;
      }
    }

    // Soft separation between units (same plane: ground vs ground, air vs air) + solid tower bounce
    const units = state.units;
    for (let i = 0; i < units.length; i++) {
      const a = units[i];
      if (a.hp <= 0) continue;
      for (let j = i + 1; j < units.length; j++) {
        const b = units[j];
        if (b.hp <= 0 || a.air !== b.air) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.01;
        const minD = (a.r + b.r) * 0.72;
        if (d < minD) {
          const push = (minD - d) * 0.32;
          const nx = dx / d, ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
        }
      }
      // Keep ground units from clipping inside living towers
      if (!a.air) {
        for (const tw of state.towers) {
          if (tw.hp <= 0) continue;
          const dx = a.x - tw.x, dy = a.y - tw.y;
          const d = Math.hypot(dx, dy) || 0.01;
          const minD = tw.r + a.r * 0.65;
          if (d < minD) {
            a.x = tw.x + (dx / d) * minD;
            a.y = tw.y + (dy / d) * minD;
          }
        }
      }
      clampGroundPosition(a);
    }

    // Remove fainted units
    state.units = state.units.filter(u => u.hp > 0);
  }

  function stepProjectiles(state, dt) {
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      p.life -= dt;
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 6) p.trail.shift();

      // Track target gently if still alive
      if (p.target && p.target.hp > 0) {
        p.tx = p.target.x;
        p.ty = p.target.y - (p.target.air ? 10 : 4);
      }

      const dx = p.tx - p.x, dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const step = p.speed * dt;

      if (dist <= step + 8 || p.life <= 0) {
        dealAttackImpact(state, p.team, p.target, p.tx, p.ty, p.dmg, p.type, p.splash);
        state.projectiles.splice(i, 1);
      } else {
        p.vx = (dx / dist) * p.speed;
        p.vy = (dy / dist) * p.speed;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }
  }

  // Master Tactical Clash Royale AI (stronger, faster, combo-building, center-kiting & counter-picking!)
  function stepAI(state, teamSide, dt) {
    const tm = state.teams[teamSide];
    const isHardEnemy = !state.demo && teamSide === 'e';
    const isBottom = teamSide === 'p';
    const enemySide = isBottom ? 'e' : 'p';

    // Immediate threats on our half (or attacking our towers)
    const enemyUnits = state.units.filter(u => u.team === enemySide && u.hp > 0);
    const threats = enemyUnits.filter(u =>
      isBottom ? u.y > ARENA.PLAY.riverY - 38 : u.y < ARENA.PLAY.riverY + 38
    );
    const emergency = threats.some(u => isBottom ? u.y > 410 : u.y < 235);

    tm.aiTimer -= dt * (emergency && isHardEnemy ? 3.2 : 1);
    if (tm.aiTimer > 0) return;

    const affordable = [];
    for (let i = 0; i < tm.hand.length; i++) {
      const mon = MON_BY_ID[tm.hand[i]];
      if (mon && tm.elixir >= mon.c) affordable.push({ idx: i, mon });
    }

    if (!affordable.length) {
      tm.aiTimer = isHardEnemy ? 0.18 : 0.5;
      return;
    }

    const allies = state.units.filter(u => u.team === teamSide && u.hp > 0);
    const nearMaxElixir = tm.elixir >= (isHardEnemy ? 8.6 : 9.35);

    // 1. Check if we can support an existing allied frontline tank with a ranged backline combo!
    const pushTanks = allies.filter(a =>
      (a.mon.hp >= 1000 || a.mon.c >= 7) &&
      (isBottom ? (a.y > 240 && a.y < 495) : (a.y < 395 && a.y > 135))
    );

    // Save up briefly for a big 9/10-cost legendary ONLY when completely safe & not leaking elixir
    const hasBigCard = tm.hand.some(id => MON_BY_ID[id] && MON_BY_ID[id].c >= 9);
    if (!threats.length && !pushTanks.length && !nearMaxElixir) {
      if (hasBigCard && tm.elixir < 9.0 && Math.random() < (isHardEnemy ? 0.45 : 0.7)) {
        tm.aiTimer = isHardEnemy ? 0.25 : 0.65;
        return;
      }
      if (tm.elixir < (isHardEnemy ? 5.2 : 5.8) && !state.overtime) {
        tm.aiTimer = isHardEnemy ? 0.28 : 0.75;
        return;
      }
    }

    let pick = null;
    let deployX = 114;
    let deployY = isBottom ? 410 : 222;

    if (threats.length > 0) {
      // Evaluate lane pressure (left vs right) and prioritize the most dangerous lane
      let leftDanger = 0, rightDanger = 0;
      for (const u of threats) {
        const urgency = isBottom ? Math.max(1, (u.y - 250) / 100) : Math.max(1, (380 - u.y) / 100);
        const val = (u.hp * 0.35 + u.dmg * 3.0) * urgency;
        if (u.x < ARENA.W / 2) leftDanger += val;
        else rightDanger += val;
      }
      const defendLeft = leftDanger >= rightDanger;
      const laneThreats = threats.filter(u => (u.x < ARENA.W / 2) === defendLeft);
      laneThreats.sort((a, b) => isBottom ? (b.y - a.y) : (a.y - b.y));
      const thr = laneThreats[0] || threats[0];

      // Check if there is a ranged support unit walking behind a tank on our half -> snipe it!
      const backlineRanged = laneThreats.find(u => u.isRanged && u !== thr && (isBottom ? u.y > 350 : u.y < 282));

      // Score affordable cards with strict tactical counter logic
      let bestScore = -1e9;
      for (const cand of affordable) {
        const m = cand.mon;
        let sc = 10 + Math.random() * (isHardEnemy ? 3 : 7);

        // Air counter priority
        if (thr.air && !m.ha) sc -= 65;
        if (thr.air && m.ha) sc += 24;

        // Offensive & defensive Pokémon type matchup!
        const atkEff = typeEffectiveness(m.at, thr.mon.t);
        const defEff = typeEffectiveness(thr.mon.at, m.t);
        if (atkEff > 1.1) sc += isHardEnemy ? 32 : 18;
        if (atkEff < 0.9) sc -= 16;
        if (defEff < 0.9) sc += isHardEnemy ? 18 : 8;
        if (defEff > 1.1) sc -= 14;

        // Splash AoE shreds multi-unit pushes!
        if (laneThreats.length >= 2 && m.sp > 0) sc += isHardEnemy ? 30 : 16;

        // Smart elixir matching: use heavy counters for big threats, nimble counters for cheap threats
        if (thr.mon.c >= 9 && m.c >= 7) sc += 18;
        else if (thr.mon.c >= 7 && m.c >= 5) sc += 14;
        else if (thr.mon.c <= 5 && m.c <= 5) sc += 12;

        // Bonus for melee assassin when sniping an exposed backline ranged threat
        if (backlineRanged && m.rng <= 65 && m.hp >= 850) sc += 14;

        if (sc > bestScore) { bestScore = sc; pick = cand; }
      }

      // Optimal defensive positioning:
      const isMeleeCounter = pick.mon.rng <= 65;
      if (isHardEnemy && backlineRanged && isMeleeCounter) {
        // Drop directly onto the player's ranged backline to delete their support!
        deployX = Math.max(54, Math.min(396, backlineRanged.x + (Math.random() - 0.5) * 18));
        deployY = isBottom ? Math.min(510, Math.max(352, backlineRanged.y + 18)) : Math.max(122, Math.min(280, backlineRanged.y - 18));
      } else if (isHardEnemy && !thr.isRanged && !emergency) {
        // Pro Clash Royale Center-Pull (kite melee threat into dual-tower crossfire!)
        deployX = defendLeft ? (178 + Math.random() * 24) : (248 + Math.random() * 24);
        deployY = isBottom ? 404 : 228;
      } else {
        const laneX = defendLeft ? 114 : 336;
        deployX = Math.max(56, Math.min(394, laneX + (Math.random() - 0.5) * 34));
        if (!isMeleeCounter) {
          // Place ranged defenders safely back near the side tower
          deployY = isBottom ? Math.min(522, Math.max(390, thr.y + 82)) : Math.max(118, Math.min(242, thr.y - 82));
        } else {
          // Place melee interceptor cleanly in front of the tower
          deployY = isBottom ? Math.min(508, Math.max(356, thr.y + 28)) : Math.max(126, Math.min(276, thr.y - 28));
        }
      }
    } else if (pushTanks.length > 0 && affordable.some(c => c.mon.rng > 65 || c.mon.sp > 0)) {
      // Combo Support! Drop a ranged or splash Pokémon right behind our advancing tank!
      const tank = pushTanks[0];
      const supports = affordable.filter(c => c.mon.rng > 65 || c.mon.sp > 0);
      supports.sort((a, b) => (b.mon.dmg + b.mon.sp * 3) - (a.mon.dmg + a.mon.sp * 3));
      pick = supports[0];
      deployX = Math.max(58, Math.min(392, tank.x + (Math.random() - 0.5) * 24));
      deployY = isBottom
        ? Math.min(530, Math.max(356, tank.y + 58))
        : Math.max(110, Math.min(278, tank.y - 58));
    } else {
      // Offensive Push! Target the opponent's weaker Side Tower (or punish opposite lane if player dropped a slow 9/10 back)
      const oppL = state.towers.find(t => t.team === enemySide && t.kind === 'left');
      const oppR = state.towers.find(t => t.team === enemySide && t.kind === 'right');
      const lDown = !oppL || oppL.hp <= 0;
      const rDown = !oppR || oppR.hp <= 0;

      let pushLeft;
      const slowPlayerBig = isHardEnemy && enemyUnits.find(u => u.mon.c >= 9 && (isBottom ? u.y < 190 : u.y > 440));
      const alliesLeft = allies.filter(a => a.x < ARENA.W / 2).length;
      const alliesRight = allies.filter(a => a.x >= ARENA.W / 2).length;

      if (slowPlayerBig && tm.elixir >= 5 && Math.random() < 0.72) {
        // Opposite-lane punish! Rush the lane where the player just spent 9/10 elixir elsewhere!
        pushLeft = slowPlayerBig.x >= ARENA.W / 2;
      } else if (isHardEnemy && state.elixirMult >= 2 && (alliesLeft >= 2) !== (alliesRight >= 2) && Math.random() < 0.6) {
        // Split-lane dual pressure during Double / Triple Elixir!
        pushLeft = alliesLeft < alliesRight;
      } else if (lDown !== rDown) {
        // Exploit the open lane directly toward the King Tower!
        pushLeft = lDown;
      } else if (oppL && oppR && oppL.hp !== oppR.hp) {
        // Focus-fire the more damaged Side Tower!
        pushLeft = oppL.hp < oppR.hp;
      } else if (allies.length) {
        pushLeft = allies[0].x < ARENA.W / 2;
      } else {
        pushLeft = Math.random() < 0.5;
      }

      // Prefer launching a heavy tank/legendary from the back, or aggressive bridge push when punishing
      affordable.sort((a, b) => b.mon.c - a.mon.c);
      if (slowPlayerBig) {
        const fastRush = affordable.find(c => c.mon.c <= 7 && c.mon.spd >= 46);
        pick = fastRush || affordable[0];
      } else {
        pick = Math.random() < (isHardEnemy ? 0.82 : 0.65) ? affordable[0] : affordable[Math.floor(Math.random() * affordable.length)];
      }

      const baseX = pushLeft ? 114 : 336;
      deployX = baseX + (Math.random() - 0.5) * 28;
      const pocketOpen = pushLeft ? lDown : rDown;

      if (pick.mon.c >= 7 && !slowPlayerBig && !pocketOpen) {
        // Slow beatdown push from behind our King/Side tower so we build elixir for combo support!
        deployY = isBottom ? 526 : 114;
      } else if (pocketOpen && Math.random() < 0.7) {
        // Drop aggressively in the opponent's pocket!
        deployY = isBottom ? 246 : 386;
      } else {
        // Bridge pressure!
        deployY = isBottom ? 356 : 276;
      }
    }

    if (pick) {
      let ok = playCard(state, teamSide, pick.idx, deployX, deployY);
      if (!ok) {
        const fbY = isBottom ? 372 : 260;
        ok = playCard(state, teamSide, pick.idx, deployX, fbY);
      }
      if (ok && pick.mon.c >= 9 && !state.demo && teamSide === 'e' && Math.random() < 0.5) {
        sendEmote(state, 'e', '🔥');
      }
    }

    // Relentless, tournament-grade reaction cadence for the Inferno Enemy AI!
    if (isHardEnemy) {
      const baseWait = emergency ? 0.16 : (threats.length ? 0.28 : 0.44);
      tm.aiTimer = (baseWait + Math.random() * 0.22) / Math.sqrt(state.elixirMult);
    } else {
      const baseWait = state.demo ? 0.85 : 1.35;
      tm.aiTimer = (baseWait + Math.random() * 0.85) / Math.sqrt(state.elixirMult);
    }
  }

  function finishMatch(state, winner, reason) {
    if (state.phase === 'end') return;
    state.phase = 'end';
    state.winner = winner;
    state.endReason = reason;
    if (!state.demo) {
      AUDIO.end(winner === 'p');
    }
  }

  function step(state, dt) {
    if (!state) return;
    dt = Math.min(0.05, Math.max(0, dt));
    state.t += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);

    if (state.banner && state.banner.t > 0) {
      state.banner.t = Math.max(0, state.banner.t - dt);
    }

    // Update effects even after match ends so victory rubble settles smoothly
    for (let i = state.effects.length - 1; i >= 0; i--) {
      state.effects[i].t += dt;
      if (state.effects[i].t >= state.effects[i].dur) state.effects.splice(i, 1);
    }

    if (state.phase !== 'battle') return;

    // 1. Match Clock, Double Elixir & Sudden Death Overtime
    state.timeLeft = Math.max(0, state.timeLeft - dt);

    if (!state.overtime) {
      if (state.timeLeft <= 60 && !state.doubleElixirShown) {
        state.doubleElixirShown = true;
        state.elixirMult = 2;
        showBanner(state, '⚡ ¡ELIXIR ×2!', '¡Últimos 60 segundos!', '#e170ff', 2.0);
        if (!state.demo) AUDIO.doubleElixir();
      }
      if (state.timeLeft <= 0) {
        const pC = state.teams.p.crowns;
        const eC = state.teams.e.crowns;
        if (pC !== eC) {
          finishMatch(state, pC > eC ? 'p' : 'e', `Victoria por coronas (${pC} - ${eC})`);
          return;
        }
        // Tied! Enter Sudden Death Overtime (Triple Elixir)
        state.overtime = true;
        state.timeLeft = OVERTIME_LEN;
        state.elixirMult = 3;
        showBanner(state, '👑 ¡MUERTE SÚBITA!', 'Elixir ×3 · ¡La próxima torre decide!', '#ff5e6c', 2.2);
        if (!state.demo) AUDIO.doubleElixir();
      }
    } else if (!state.tiebreaker && state.timeLeft <= 0) {
      // Tiebreaker: all towers rapidly drain HP to break deadlock!
      state.tiebreaker = true;
      showBanner(state, '⏱️ DESEMPATE', '¡Las torres pierden vida!', '#ff9248', 2.0);
    }

    if (state.tiebreaker) {
      const drain = 640 * dt;
      let pDead = false, eDead = false;
      for (const tw of state.towers) {
        if (tw.hp > 0) {
          tw.hp = Math.max(0, tw.hp - drain);
          if (tw.hp <= 0) {
            if (tw.team === 'p') pDead = true;
            else eDead = true;
          }
        }
      }
      if (pDead || eDead) {
        if (pDead && !eDead) finishMatch(state, 'e', 'Derrota en Desempate');
        else if (eDead && !pDead) finishMatch(state, 'p', '¡Victoria en Desempate!');
        else finishMatch(state, 'draw', '¡Empate total!');
        return;
      }
    }

    // 2. Elixir regeneration (Option B: 0.5/s normal, 1.0/s x2, 1.5/s x3; Inferno AI gets +20% mastery in real battles!)
    const rate = state.elixirMult === 3 ? ELIXIR_RATE_3X : (state.elixirMult === 2 ? ELIXIR_RATE_2X : ELIXIR_RATE_1X);
    state.teams.p.elixir = Math.min(MAX_ELIXIR, state.teams.p.elixir + rate * dt);
    const enemyRate = state.demo ? rate : rate * 1.20;
    state.teams.e.elixir = Math.min(MAX_ELIXIR, state.teams.e.elixir + enemyRate * dt);

    // 3. AI Decisions
    stepAI(state, 'e', dt);
    if (state.demo) stepAI(state, 'p', dt);

    // 4. Simulation: Towers, Units & Projectiles
    stepTowers(state, dt);
    stepUnits(state, dt);
    stepProjectiles(state, dt);
  }

  return {
    MAX_ELIXIR,
    createMatch,
    playCard,
    sendEmote,
    step
  };
})();
