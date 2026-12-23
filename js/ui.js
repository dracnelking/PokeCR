// Pokemon Clash Royale — UI Controller (Live Blurred Intro Demo, 6-Slot Deck Builder, Drag & Tap Battle Controls)
// ===============================================================================================================
(() => {
  const $ = id => document.getElementById(id);

  // Screens
  const scrIntro  = $('scrIntro');
  const scrSelect = $('scrSelect');
  const scrBattle = $('scrBattle');

  // Canvases
  const demoCv   = $('demoCv');
  const demoCtx  = demoCv.getContext('2d');
  const battleCv = $('battleCv');
  const battleCtx = battleCv.getContext('2d');

  // State
  let currentScreen = 'intro'; // 'intro' | 'select' | 'battle'
  let demoState = null;
  let battleState = null;
  let paused = false;
  let endShown = false;

  // Deck Builder state: 6 slots matching DECK_SLOTS = [10, 9, 7, 5, 3, 3]
  const playerDeckSlots = [null, null, null, null, null, null];
  let activeTier = 3; // start on 3-cost basics (2 needed)
  let filterGen = 0;
  let filterSearch = '';
  let previewMonId = null;

  // Battle interaction state
  let selectedHandIdx = -1;
  let draggingHandIdx = -1;
  let hoverArenaPos = null;
  let lastHandSignature = '';

  // Restore saved deck if valid
  try {
    const saved = JSON.parse(localStorage.getItem('pcr-deck-v1') || 'null');
    if (Array.isArray(saved) && saved.length === 6) {
      let ok = true;
      for (let i = 0; i < 6; i++) {
        const m = MON_BY_ID[saved[i]];
        if (!m || m.c !== DECK_SLOTS[i]) { ok = false; break; }
      }
      if (ok) {
        for (let i = 0; i < 6; i++) playerDeckSlots[i] = saved[i];
      }
    }
  } catch (e) {}

  function saveDeck() {
    if (playerDeckSlots.every(Boolean)) {
      try { localStorage.setItem('pcr-deck-v1', JSON.stringify(playerDeckSlots)); } catch (e) {}
    }
  }

  // Portrait helper with instant PokéAPI sprite fallback
  function imgWithFallbackAttrs(id) {
    return `src="${portraitUrlFor(id)}" onerror="if(!this.dataset.fb){this.dataset.fb=1;PORTRAIT_CACHE[${id}]='fallback';this.src=SPRITE_URL(${id});}"`;
  }

  function cardBgGradient(mon) {
    const c1 = (TYPES[mon.t[0]] && TYPES[mon.t[0]][1]) || '#6390F0';
    const c2 = (mon.t[1] && TYPES[mon.t[1]]) ? TYPES[mon.t[1]][1] : VFX.shadeHex(c1, 0.45);
    return `linear-gradient(180deg, ${c1} 0%, ${VFX.shadeHex(c2, 0.58)} 100%)`;
  }

  // ---------- Audio Buttons Sync ----------
  function syncAudioButtons() {
    $('btnIntroSfx').classList.toggle('muted', !AUDIO.pref.sfx);
    $('btnIntroMus').classList.toggle('muted', !AUDIO.pref.music);
    $('btnPauseSfx').textContent = `🔊 SFX: ${AUDIO.pref.sfx ? 'ON' : 'OFF'}`;
    $('btnPauseMus').textContent = `🎵 Música: ${AUDIO.pref.music ? 'ON' : 'OFF'}`;
  }

  $('btnIntroSfx').onclick = () => { AUDIO.unlock(); AUDIO.toggleSfx(); syncAudioButtons(); };
  $('btnIntroMus').onclick = () => { AUDIO.unlock(); AUDIO.toggleMusic(); syncAudioButtons(); };
  $('btnPauseSfx').onclick = () => { AUDIO.toggleSfx(); syncAudioButtons(); };
  $('btnPauseMus').onclick = () => { AUDIO.toggleMusic(); syncAudioButtons(); };
  syncAudioButtons();

  // ---------- Screen Transitions ----------
  function showScreen(name) {
    currentScreen = name;
    scrIntro.hidden  = name !== 'intro';
    scrSelect.hidden = name !== 'select';
    scrBattle.hidden = name !== 'battle';

    if (name === 'intro') {
      startIntroDemo();
      AUDIO.music('intro');
    } else if (name === 'select') {
      demoState = null;
      renderSelectAll();
      AUDIO.music('select');
    } else if (name === 'battle') {
      demoState = null;
      resizeBattleCanvas();
      AUDIO.music('battle', true);
    }
  }

  // =========================================================
  // SCREEN 1: LIVE BLURRED DEMO BATTLE FOR INTRO
  // =========================================================
  function resizeDemoCanvas() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    demoCv.width = Math.round(ARENA.W * dpr);
    demoCv.height = Math.round(ARENA.H * dpr);
  }

  function startIntroDemo() {
    resizeDemoCanvas();
    demoState = ENGINE.createMatch(randomValidDeck(), randomValidDeck(), { demo: true });
    // Pre-seed 2 initial skirmishes so action is visible on frame 1!
    ENGINE.playCard(demoState, 'p', 0, 114, 385);
    ENGINE.playCard(demoState, 'e', 0, 114, 245);
    ENGINE.playCard(demoState, 'p', 1, 336, 405);
    ENGINE.playCard(demoState, 'e', 1, 336, 225);
  }

  $('btnStartIntro').onclick = () => {
    AUDIO.unlock();
    AUDIO.ui('ok');
    showScreen('select');
  };

  // =========================================================
  // SCREEN 2: 6-POKÉMON STRICT STAMINA DECK BUILDER
  // =========================================================
  function countFilledForTier(tier) {
    let n = 0;
    for (let i = 0; i < 6; i++) {
      if (DECK_SLOTS[i] === tier && playerDeckSlots[i] != null) n++;
    }
    return n;
  }

  function renderDeckSlots() {
    const el = $('deckSlots');
    el.innerHTML = DECK_SLOTS.map((reqCost, idx) => {
      const id = playerDeckSlots[idx];
      const mon = id ? MON_BY_ID[id] : null;
      const isActive = reqCost === activeTier;
      if (mon) {
        return `
          <button type="button" class="deck-slot filled ${isActive ? 'active-tier' : ''}" data-slot="${idx}" style="background:${cardBgGradient(mon)}" title="Quitar a ${mon.n}">
            <span class="cost-drop"><b>${reqCost}</b></span>
            <img ${imgWithFallbackAttrs(mon.id)} alt="${mon.n}">
            <span class="slot-name">${mon.n}</span>
          </button>`;
      }
      return `
        <button type="button" class="deck-slot ${isActive ? 'active-tier' : ''}" data-slot="${idx}" title="Elegir Pokémon de coste ${reqCost}">
          <span class="cost-drop"><b>${reqCost}</b></span>
          <span class="slot-empty-plus">+</span>
          <span class="slot-empty-lbl">${TIER_META[reqCost].cost} pts</span>
        </button>`;
    }).join('');

    const filled = playerDeckSlots.filter(Boolean).length;
    const rem = 6 - filled;
    const st = $('deckStatusTxt');
    if (rem === 0) {
      st.textContent = '¡Mazo listo (6/6)!';
      st.classList.add('ready');
      $('btnLaunchBattle').disabled = false;
    } else {
      st.textContent = rem === 1 ? 'Falta 1 Pokémon' : `Faltan ${rem} Pokémon`;
      st.classList.remove('ready');
      $('btnLaunchBattle').disabled = true;
    }
  }

  function renderTierTabs() {
    const tiers = [3, 5, 7, 9, 10];
    $('tierTabs').innerHTML = tiers.map(cost => {
      const meta = TIER_META[cost];
      const have = countFilledForTier(cost);
      const done = have >= meta.req;
      return `
        <button type="button" class="tier-tab ${activeTier === cost ? 'active' : ''} ${done ? 'done' : ''}" data-tier="${cost}">
          <b>${cost}⚡ ${done ? '✓' : `${have}/${meta.req}`}</b>
          <small>${cost === 3 ? 'Básico' : cost === 5 ? '1ª / Único' : cost === 7 ? '2ª Evo' : cost === 9 ? 'Leg. Menor' : 'Leg. Mayor'}</small>
        </button>`;
    }).join('');
  }

  function renderPreview(id) {
    previewMonId = id;
    const mon = id ? MON_BY_ID[id] : null;
    const box = $('monPreview');
    if (!mon) {
      box.innerHTML = `<div class="mp-hint">Pulsa un hueco arriba o filtra por Stamina: <b>1×10 · 1×9 · 1×7 · 1×5 · 2×3</b></div>`;
      return;
    }
    const chips = mon.t.map(t => `<span class="type-chip" style="background:${TYPES[t][1]}">${t}</span>`).join('');
    const role = mon.rng > 65 ? `Distancia (${mon.rng})` : 'Cuerpo a cuerpo';
    const mov = mon.air ? '✈️ Volador' : '🦶 Terrestre';
    const area = mon.sp > 0 ? ' · 💥 Área' : '';
    box.innerHTML = `
      <img class="mp-pic" ${imgWithFallbackAttrs(mon.id)} alt="${mon.n}">
      <div class="mp-info">
        <div class="mp-top">
          <b>${mon.n}</b>
          ${chips}
          <span style="font-size:10px;color:#e8b4ff;font-weight:700">${mon.c}⚡ · ${TIER_META[mon.c].label}</span>
        </div>
        <div class="mp-stats">
          <span>PS <b>${mon.hp}</b></span>
          <span>Daño <b>${mon.dmg}</b></span>
          <span>${role} · ${mov}${area}</span>
        </div>
      </div>`;
  }

  function renderRosterGrid() {
    const q = filterSearch.trim().toLowerCase();
    const pool = MONS_BY_COST[activeTier].filter(m => {
      if (filterGen > 0 && m.g !== filterGen) return false;
      if (q && !m.n.toLowerCase().includes(q) && !String(m.id).includes(q)) return false;
      return true;
    });

    const pickedSet = new Set(playerDeckSlots.filter(Boolean));
    const grid = $('dexGrid');

    if (!pool.length) {
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:30px 10px;color:var(--mute);font-size:13px;">No se encontraron Pokémon en rango ${activeTier}⚡ con ese filtro.</div>`;
      return;
    }

    grid.innerHTML = pool.map(m => {
      const picked = pickedSet.has(m.id);
      const col = (TYPES[m.t[0]] && TYPES[m.t[0]][1]) || '#888';
      return `
        <button type="button" class="dex-card ${picked ? 'picked' : ''}" data-mon="${m.id}">
          <span class="dc-head"><span class="dc-num">#${m.id}</span>${m.air ? '<span class="dc-air" title="Aéreo">✈️</span>' : '<span></span>'}</span>
          <img loading="lazy" ${imgWithFallbackAttrs(m.id)} alt="${m.n}">
          <span class="dc-name">${m.n}</span>
          <span class="dc-meta"><span>❤️${m.hp}</span><span>⚔️${m.dmg}</span></span>
          <span class="dc-bar" style="background:${col}"></span>
        </button>`;
    }).join('');
  }

  function renderSelectAll() {
    renderDeckSlots();
    renderTierTabs();
    renderRosterGrid();
    renderPreview(previewMonId);
  }

  function selectPokemon(monId) {
    const mon = MON_BY_ID[monId];
    if (!mon) return;
    renderPreview(monId);

    // If already in deck, toggle it out
    const existingIdx = playerDeckSlots.indexOf(monId);
    if (existingIdx !== -1) {
      playerDeckSlots[existingIdx] = null;
      AUDIO.ui('back');
      renderDeckSlots();
      renderTierTabs();
      renderRosterGrid();
      return;
    }

    // Find an empty slot matching mon.c, or replace the slot for that tier if full
    let targetSlot = -1;
    for (let i = 0; i < 6; i++) {
      if (DECK_SLOTS[i] === mon.c && playerDeckSlots[i] === null) {
        targetSlot = i;
        break;
      }
    }
    if (targetSlot === -1) {
      // Replace the last slot of this tier
      for (let i = 5; i >= 0; i--) {
        if (DECK_SLOTS[i] === mon.c) { targetSlot = i; break; }
      }
    }
    if (targetSlot !== -1) {
      playerDeckSlots[targetSlot] = monId;
      AUDIO.ui('pick');
      AUDIO.cry(monId);
      saveDeck();

      // Auto-advance to the next unfilled tier for smooth UX!
      if (countFilledForTier(activeTier) >= TIER_META[activeTier].req) {
        const order = [3, 5, 7, 9, 10];
        const nextUnfilled = order.find(t => countFilledForTier(t) < TIER_META[t].req);
        if (nextUnfilled) {
          activeTier = nextUnfilled;
          $('dexScroll').scrollTop = 0;
        }
      }
      renderSelectAll();
    }
  }

  // Deck Builder Event Listeners
  $('btnBackIntro').onclick = () => { AUDIO.ui('back'); showScreen('intro'); };

  $('btnRandomDeck').onclick = () => {
    const randDeck = randomValidDeck();
    for (let i = 0; i < 6; i++) playerDeckSlots[i] = randDeck[i];
    saveDeck();
    AUDIO.ui('ok');
    renderPreview(playerDeckSlots[0]);
    renderSelectAll();
  };

  $('btnClearDeck').onclick = () => {
    playerDeckSlots.fill(null);
    activeTier = 3;
    AUDIO.ui('back');
    renderPreview(null);
    renderSelectAll();
  };

  $('deckSlots').addEventListener('click', e => {
    const btn = e.target.closest('[data-slot]');
    if (!btn) return;
    const idx = +btn.dataset.slot;
    const reqCost = DECK_SLOTS[idx];
    if (playerDeckSlots[idx] != null) {
      playerDeckSlots[idx] = null;
      AUDIO.ui('back');
    } else {
      AUDIO.ui('clic');
    }
    activeTier = reqCost;
    $('dexScroll').scrollTop = 0;
    renderSelectAll();
  });

  $('tierTabs').addEventListener('click', e => {
    const btn = e.target.closest('[data-tier]');
    if (!btn) return;
    activeTier = +btn.dataset.tier;
    AUDIO.ui('clic');
    $('dexScroll').scrollTop = 0;
    renderSelectAll();
  });

  $('dexGrid').addEventListener('click', e => {
    const card = e.target.closest('[data-mon]');
    if (!card) return;
    selectPokemon(+card.dataset.mon);
  });

  $('searchInput').addEventListener('input', e => {
    filterSearch = e.target.value;
    renderRosterGrid();
  });

  $('genSelect').addEventListener('change', e => {
    filterGen = +e.target.value;
    $('dexScroll').scrollTop = 0;
    renderRosterGrid();
  });

  $('btnLaunchBattle').onclick = () => {
    if (!playerDeckSlots.every(Boolean)) return;
    saveDeck();
    AUDIO.ui('ok');
    startRealBattle();
  };

  // =========================================================
  // SCREEN 3: BATTLE SCREEN, HUD & DRAG/TAP CONTROLS
  // =========================================================
  function resizeBattleCanvas() {
    const rect = $('arenaWrap').getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round((rect.width || ARENA.W) * dpr));
    const h = Math.max(1, Math.round((rect.height || ARENA.H) * dpr));
    if (battleCv.width !== w || battleCv.height !== h) {
      battleCv.width = w;
      battleCv.height = h;
    }
  }
  new ResizeObserver(() => {
    if (currentScreen === 'battle') resizeBattleCanvas();
  }).observe($('arenaWrap'));

  function clientToArena(clientX, clientY) {
    const rect = battleCv.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = ((clientX - rect.left) / rect.width) * ARENA.W;
    const y = ((clientY - rect.top) / rect.height) * ARENA.H;
    return { x, y };
  }

  function startRealBattle() {
    battleState = ENGINE.createMatch(playerDeckSlots, null, { demo: false });
    paused = false;
    endShown = false;
    selectedHandIdx = -1;
    draggingHandIdx = -1;
    hoverArenaPos = null;
    lastHandSignature = '';
    $('ovPause').hidden = true;
    $('ovEnd').hidden = true;
    $('emotePopover').hidden = true;

    $('hudRivalName').textContent = battleState.rivalName;
    $('hudRivalTrophies').textContent = String(battleState.rivalTrophies);

    showScreen('battle');
    renderBattleDock(true);
    updateBattleHUD();
  }

  function renderBattleDock(force = false) {
    if (!battleState) return;
    const tm = battleState.teams.p;
    const sig = tm.hand.join(',') + '|' + tm.next;
    const handEl = $('handCards');

    if (force || sig !== lastHandSignature) {
      lastHandSignature = sig;
      handEl.innerHTML = tm.hand.map((monId, idx) => {
        const m = MON_BY_ID[monId];
        return `
          <button type="button" class="hand-card tier-${m.c}" data-hidx="${idx}" style="background:${cardBgGradient(m)}">
            <span class="hc-name">${m.n}</span>
            <img ${imgWithFallbackAttrs(m.id)} alt="${m.n}">
            <span class="card-cost"><b>${m.c}</b></span>
          </button>`;
      }).join('');

      const nextMon = MON_BY_ID[tm.next];
      $('nextCard').style.background = cardBgGradient(nextMon);
      $('nextCard').innerHTML = `
        <img ${imgWithFallbackAttrs(nextMon.id)} alt="${nextMon.n}">
        <span class="card-cost"><b>${nextMon.c}</b></span>`;
    }

    // Update affordability & selection states without destroying DOM
    const cards = handEl.querySelectorAll('.hand-card');
    cards.forEach((card, idx) => {
      const m = MON_BY_ID[tm.hand[idx]];
      const canAfford = tm.elixir + 0.001 >= m.c;
      card.classList.toggle('unaffordable', !canAfford);
      card.classList.toggle('selected', selectedHandIdx === idx || draggingHandIdx === idx);
    });
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  function updateBattleHUD() {
    if (!battleState) return;
    const st = battleState;
    const tm = st.teams.p;

    // Timer & Elixir multiplier banner state
    $('hudTimerVal').textContent = formatTime(st.timeLeft);
    const tBox = $('hudTimerBox');
    tBox.classList.toggle('double', !st.overtime && st.elixirMult === 2);
    tBox.classList.toggle('overtime', st.overtime);
    $('hudTimerLabel').textContent = st.tiebreaker
      ? 'DESEMPATE'
      : st.overtime
        ? 'SUDDEN DEATH ×3'
        : st.elixirMult === 2
          ? 'ELIXIR ×2'
          : 'Time left:';

    // Crowns
    $('crownsE').textContent = String(st.teams.e.crowns);
    $('crownsP').textContent = String(st.teams.p.crowns);

    // Elixir bar
    const eInt = Math.floor(tm.elixir + 0.0001);
    $('elixirInt').textContent = String(eInt);
    $('elixirFill').style.width = `${Math.min(100, (tm.elixir / ENGINE.MAX_ELIXIR) * 100)}%`;
    $('elixirTrack').classList.toggle('full', tm.elixir >= ENGINE.MAX_ELIXIR - 0.02);

    renderBattleDock(false);

    // End modal trigger
    if (st.phase === 'end' && !endShown) {
      endShown = true;
      showEndModal(st);
    }
  }

  function showEndModal(st) {
    const win = st.winner === 'p';
    const draw = st.winner === 'draw';
    const title = $('endTitle');
    title.textContent = draw ? '¡EMPATE!' : win ? '¡VICTORIA!' : 'DERROTA';
    title.className = 'end-title ' + (draw ? '' : win ? 'win' : 'lose');
    $('endReason').textContent = st.endReason;
    $('endEnemyTag').textContent = st.rivalName;

    const crownsHTML = n => [1, 2, 3].map(i => `<span class="${i <= n ? '' : 'dim'}">👑</span>`).join('');
    $('endCrownsP').innerHTML = crownsHTML(st.teams.p.crowns);
    $('endCrownsE').innerHTML = crownsHTML(st.teams.e.crowns);

    const ps = st.teams.p.stats;
    $('endStats').innerHTML = `
      <div class="est-item"><b>${ps.deployed}</b><small>Invocados</small></div>
      <div class="est-item"><b>${ps.kos}</b><small>Derrotados</small></div>
      <div class="est-item"><b>${Math.round(ps.dmgDealt)}</b><small>Daño Total</small></div>`;

    $('endTeamP').innerHTML = st.teams.p.deck.map(id => `<img ${imgWithFallbackAttrs(id)} alt="">`).join('');
    $('ovEnd').hidden = false;
  }

  // ---------- Card Selection & Drag-and-Drop Deployment ----------
  function tryDeployAt(handIdx, clientX, clientY) {
    if (!battleState || paused || battleState.phase !== 'battle') return false;
    const pos = clientToArena(clientX, clientY);
    if (!pos) return false;
    const ok = ENGINE.playCard(battleState, 'p', handIdx, pos.x, pos.y);
    if (ok) {
      selectedHandIdx = -1;
      draggingHandIdx = -1;
      hoverArenaPos = null;
      renderBattleDock(true);
    } else {
      AUDIO.ui('err');
    }
    return ok;
  }

  $('handCards').addEventListener('pointerdown', e => {
    const card = e.target.closest('.hand-card');
    if (!card || !battleState || paused || battleState.phase !== 'battle') return;
    const idx = +card.dataset.hidx;
    const monId = battleState.teams.p.hand[idx];
    const mon = MON_BY_ID[monId];
    if (!mon) return;

    // Select card (and begin potential drag)
    if (selectedHandIdx === idx) {
      selectedHandIdx = -1;
    } else {
      selectedHandIdx = idx;
      AUDIO.ui('clic');
    }
    draggingHandIdx = idx;
    hoverArenaPos = null;
    $('emotePopover').hidden = true;
    renderBattleDock(false);
  });

  window.addEventListener('pointermove', e => {
    if (currentScreen !== 'battle' || !battleState || paused) return;
    const activeIdx = draggingHandIdx !== -1 ? draggingHandIdx : selectedHandIdx;
    if (activeIdx === -1) { hoverArenaPos = null; return; }

    const rect = battleCv.getBoundingClientRect();
    if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
      hoverArenaPos = clientToArena(e.clientX, e.clientY);
    } else {
      hoverArenaPos = null;
    }
  });

  window.addEventListener('pointerup', e => {
    if (currentScreen !== 'battle' || !battleState || paused) return;
    if (draggingHandIdx !== -1) {
      const idx = draggingHandIdx;
      draggingHandIdx = -1;
      const rect = battleCv.getBoundingClientRect();
      // If released inside the arena -> deploy immediately!
      if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
        tryDeployAt(idx, e.clientX, e.clientY);
      }
      renderBattleDock(false);
    }
  });

  // Tap-to-deploy on the arena when a card is selected
  battleCv.addEventListener('pointerdown', e => {
    if (!battleState || paused || battleState.phase !== 'battle') return;
    $('emotePopover').hidden = true;
    if (selectedHandIdx !== -1) {
      tryDeployAt(selectedHandIdx, e.clientX, e.clientY);
    }
  });

  // Keyboard shortcuts 1-5 for desktop players!
  window.addEventListener('keydown', e => {
    if (currentScreen !== 'battle' || !battleState) return;
    if (e.key === 'Escape') {
      if (selectedHandIdx !== -1) { selectedHandIdx = -1; hoverArenaPos = null; renderBattleDock(false); }
      else if (battleState.phase === 'battle') { paused = !paused; $('ovPause').hidden = !paused; }
    } else if (!paused && e.key >= '1' && e.key <= '5') {
      const idx = +e.key - 1;
      selectedHandIdx = selectedHandIdx === idx ? -1 : idx;
      AUDIO.ui('clic');
      renderBattleDock(false);
    }
  });

  // Emotes & Pause & End Modal Buttons
  $('btnEmote').onclick = () => {
    if (!battleState || paused) return;
    $('emotePopover').hidden = !$('emotePopover').hidden;
    AUDIO.ui('clic');
  };

  $('emotePopover').addEventListener('click', e => {
    const b = e.target.closest('[data-emote]');
    if (!b || !battleState) return;
    ENGINE.sendEmote(battleState, 'p', b.dataset.emote);
    $('emotePopover').hidden = true;
  });

  $('btnPause').onclick = () => {
    if (!battleState || battleState.phase !== 'battle') return;
    paused = true;
    $('ovPause').hidden = false;
    AUDIO.ui('clic');
  };

  $('btnResume').onclick = () => {
    paused = false;
    $('ovPause').hidden = true;
    AUDIO.ui('ok');
  };

  $('btnQuitToSelect').onclick = () => {
    paused = false;
    $('ovPause').hidden = true;
    AUDIO.ui('back');
    showScreen('select');
  };

  $('btnQuitToIntro').onclick = () => {
    paused = false;
    $('ovPause').hidden = true;
    AUDIO.ui('back');
    showScreen('intro');
  };

  $('btnRematch').onclick = () => {
    AUDIO.ui('ok');
    startRealBattle();
  };

  $('btnChangeDeck').onclick = () => {
    AUDIO.ui('back');
    showScreen('select');
  };

  // =========================================================
  // MAIN 60 FPS GAME & DEMO ANIMATION LOOP
  // =========================================================
  let lastNow = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;

    if (currentScreen === 'intro' && demoState) {
      ENGINE.step(demoState, dt);
      if (demoState.phase === 'end' || demoState.t > 75) {
        startIntroDemo();
      }
      const scaleX = demoCv.width / ARENA.W;
      const scaleY = demoCv.height / ARENA.H;
      demoCtx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
      ARENA.render(demoCtx, demoState, null, null);
    } else if (currentScreen === 'battle' && battleState) {
      if (!paused) ENGINE.step(battleState, dt);
      const scaleX = battleCv.width / ARENA.W;
      const scaleY = battleCv.height / ARENA.H;
      battleCtx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

      const activeIdx = draggingHandIdx !== -1 ? draggingHandIdx : selectedHandIdx;
      const selMon = activeIdx !== -1 ? MON_BY_ID[battleState.teams.p.hand[activeIdx]] : null;
      ARENA.render(battleCtx, battleState, hoverArenaPos, selMon);
      updateBattleHUD();
    }

    requestAnimationFrame(frame);
  }

  // Expose minimal debug hooks for automated tests if needed
  window.__PCR__ = {
    get battleState() { return battleState; },
    get demoState() { return demoState; },
    get playerDeckSlots() { return playerDeckSlots; },
    showScreen,
    startRealBattle
  };

  showScreen('intro');
  requestAnimationFrame(frame);
})();
