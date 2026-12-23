// Pokemon Clash Royale — Audio Engine (Works 100% on both http:// AND direct file:// index.html!)
// =================================================================================================
const AUDIO = (() => {
  const pref = { sfx: true, music: true };
  try { Object.assign(pref, JSON.parse(localStorage.getItem('pcr-audio') || '{}')); } catch (e) {}
  const savePref = () => { try { localStorage.setItem('pcr-audio', JSON.stringify(pref)); } catch (e) {} };

  const IS_FILE = typeof location !== 'undefined' && location.protocol === 'file:';
  const CAN_OGG = (() => {
    try { return typeof Audio !== 'undefined' && new Audio().canPlayType('audio/ogg; codecs="vorbis"') !== ''; }
    catch (e) { return false; }
  })();

  let ac = null, sfxBus = null, noiseBuf = null;
  let trackEl = null, wantMusic = null, activeMusic = null, unlocked = false;
  const SND = Object.create(null);
  const HTML_SFX_POOL = Object.create(null);
  const last = Object.create(null);

  const SFX_FILES = [
    'coup-lourd-1','coup-lourd-2','coup-lourd-3','coup-1','coup-2','coup-3',
    'ko-choc','ko-cri','metal','roche','glace','dash-1','tranche-1','tranche-2',
    'sort-1','sort-2','feu-1','feu-2','soin','lame','ui-clic','ui-choix',
    'ui-valider','ui-retour','echange','mega','decompte','erreur','rugissement'
  ];

  const TRACKS = {
    intro:  ['musique/15%20Battle%21%20%28Trainer%29.mp3'],
    select: ['musique/13%20Choose%20Your%20Poke%CC%81mon%21.mp3'],
    battle: [
      'musique/16%20Battle%21%20%28Trainer%29%20%5BPoke%CC%81mon%20Red%20%26%20Poke%CC%81mon%20Green%5D.mp3',
      'musique/17%20Battle%21%20%28Trainer%20-%20Johto%20Version%29%20%5BPoke%CC%81mon%20Gold%20%26%20Poke%CC%81mon%20Silver%5D.mp3',
      'musique/18%20Battle%21%20%28Trainer%29%20%5BPoke%CC%81mon%20Ruby%20%26%20Poke%CC%81mon%20Sapphire%5D.mp3',
      'musique/19%20Battle%21%20%28Trainer%29%20%5BPoke%CC%81mon%20FireRed%20%26%20Poke%CC%81mon%20LeafGreen%5D.mp3',
      'musique/20%20Battle%21%20%28Trainer%29%20%5BPoke%CC%81mon%20Diamond%20%26%20Poke%CC%81mon%20Pearl%5D.mp3'
    ]
  };

  const MUS_VOL = 0.42;

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function ensureWebAudio() {
    if (ac) return;
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return;
    ac = new AC();
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 4;
    comp.connect(ac.destination);
    sfxBus = ac.createGain();
    sfxBus.gain.value = pref.sfx ? 0.50 : 0;
    sfxBus.connect(comp);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Only fetch local .ogg into Web Audio buffers over http(s); on file:// HTML5 Audio + Web Audio synth handle SFX cleanly!
    if (!IS_FILE) loadSounds();
  }

  function unlock() {
    unlocked = true;
    ensureWebAudio();
    if (ac && ac.state === 'suspended') {
      ac.resume().catch(() => {});
    }
    if (wantMusic && (!activeMusic || (trackEl && trackEl.paused)) && pref.music) {
      startTrack(wantMusic);
    }
  }

  for (const ev of ['pointerdown', 'click', 'keydown', 'touchend']) {
    if (typeof addEventListener === 'function') {
      addEventListener(ev, unlock, { capture: true, passive: true });
    }
  }

  function loadSounds() {
    if (typeof fetch !== 'function' || !ac) return;
    for (const n of SFX_FILES) {
      fetch('sons/' + n + '.ogg')
        .then(r => r.ok ? r.arrayBuffer() : Promise.reject())
        .then(b => ac.decodeAudioData(b))
        .then(buf => { SND[n] = buf; })
        .catch(() => {});
    }
  }

  const on = () => ac && ac.state === 'running' && pref.sfx;
  const gate = (k, ms) => {
    const now = performance.now();
    if (last[k] && now - last[k] < ms) return false;
    last[k] = now;
    return true;
  };

  // HTML5 <audio> fallback for local SFX files when running directly via file:// (where fetch() is CORS-blocked)
  function playHtmlSfx(name, vol = 0.5) {
    if (!pref.sfx || !CAN_OGG || typeof Audio === 'undefined') return false;
    try {
      let pool = HTML_SFX_POOL[name];
      if (!pool) pool = HTML_SFX_POOL[name] = [];
      let el = pool.find(a => a.paused || a.ended);
      if (!el && pool.length < 3) {
        el = new Audio('sons/' + name + '.ogg');
        el.preload = 'auto';
        pool.push(el);
      }
      if (!el) return false;
      el.volume = Math.max(0, Math.min(1, vol * 0.55));
      el.currentTime = 0;
      const p = el.play();
      if (p && p.catch) p.catch(() => {});
      return true;
    } catch (e) {
      return false;
    }
  }

  function playBuf(names, vol = 1, rate = 1, at = 0) {
    if (!pref.sfx) return false;
    const list = Array.isArray(names) ? names : [names];
    const picked = list[Math.floor(Math.random() * list.length)];
    const b = SND[picked];
    if (b && on()) {
      const src = ac.createBufferSource();
      const g = ac.createGain();
      src.buffer = b;
      src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
      g.gain.value = vol;
      src.connect(g);
      g.connect(sfxBus);
      src.start(ac.currentTime + at);
      return true;
    }
    if (IS_FILE && at === 0) {
      return playHtmlSfx(picked, vol);
    }
    return false;
  }

  function tone({ f = 440, f2, dur = 0.14, type = 'square', vol = 0.25, at = 0 }) {
    if (!on()) return;
    const t = ac.currentTime + Math.max(0, at);
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(25, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(sfxBus);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  function noise({ dur = 0.18, vol = 0.25, freq = 1200, freq2, q = 1, type = 'lowpass', at = 0 }) {
    if (!on() || !noiseBuf) return;
    const t = ac.currentTime + Math.max(0, at);
    const s = ac.createBufferSource();
    const fl = ac.createBiquadFilter();
    const g = ac.createGain();
    s.buffer = noiseBuf;
    s.loop = true;
    fl.type = type;
    fl.Q.value = q;
    fl.frequency.setValueAtTime(freq, t);
    if (freq2) fl.frequency.exponentialRampToValueAtTime(Math.max(40, freq2), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl);
    fl.connect(g);
    g.connect(sfxBus);
    s.start(t, Math.random() * 0.4);
    s.stop(t + dur + 0.03);
  }

  // Native HTML5 <audio> playback (NO MediaElementAudioSourceNode, so file:// is NEVER silently muted by CORS!)
  let lastTrackSrc = '';
  function startTrack(key) {
    const list = TRACKS[key] || TRACKS.battle;
    if (!list.length || typeof Audio === 'undefined') return;
    const candidates = list.length > 1 ? list.filter(s => s !== lastTrackSrc) : list;
    const src = candidates[Math.floor(Math.random() * candidates.length)];
    lastTrackSrc = src;

    if (!trackEl) {
      trackEl = new Audio();
      trackEl.loop = true;
      trackEl.preload = 'auto';
      // Automatic NFC/NFD accent fallback in case OS/browser normalizes "Pokémon" differently
      trackEl.addEventListener('error', () => {
        const cur = trackEl.dataset.src || '';
        if (cur.includes('Poke%CC%81mon') && !trackEl.dataset.nfcTried) {
          trackEl.dataset.nfcTried = '1';
          const alt = cur.replace(/Poke%CC%81mon/g, 'Pok%C3%A9mon');
          trackEl.src = alt;
          trackEl.load();
          if (pref.music) trackEl.play().catch(() => {});
        }
      });
    }

    if (trackEl.dataset.src !== src) {
      trackEl.dataset.src = src;
      trackEl.dataset.nfcTried = '';
      trackEl.src = src;
      trackEl.load();
      trackEl.currentTime = 0;
    }

    trackEl.volume = pref.music ? MUS_VOL : 0;
    activeMusic = key;
    if (pref.music) {
      const playPromise = trackEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => { activeMusic = null; });
      }
    }
  }

  function stopMusic() {
    wantMusic = null;
    activeMusic = null;
    if (trackEl) trackEl.pause();
  }

  return {
    pref,
    unlock,
    toggleSfx() {
      pref.sfx = !pref.sfx;
      savePref();
      if (sfxBus) sfxBus.gain.value = pref.sfx ? 0.50 : 0;
      if (pref.sfx) this.ui('pick');
      return pref.sfx;
    },
    toggleMusic() {
      pref.music = !pref.music;
      savePref();
      if (trackEl) {
        trackEl.volume = pref.music ? MUS_VOL : 0;
        if (!pref.music) trackEl.pause();
        else if (wantMusic) {
          if (!activeMusic) startTrack(wantMusic);
          else trackEl.play().catch(() => {});
        }
      } else if (pref.music && wantMusic && unlocked) {
        startTrack(wantMusic);
      }
      return pref.music;
    },
    music(key, forceRestart = false) {
      if (!forceRestart && wantMusic === key && activeMusic === key && trackEl && !trackEl.paused) return;
      wantMusic = key;
      activeMusic = null;
      if (trackEl) trackEl.pause();
      if (pref.music && unlocked) {
        startTrack(key);
      }
    },
    currentTrack() {
      return trackEl ? (trackEl.dataset.src || '') : '';
    },
    stopMusic,
    ui(kind = 'clic') {
      if (!pref.sfx || !gate('ui', 40)) return;
      ensureWebAudio();
      const map = { back: 'ui-retour', ok: 'ui-valider', pick: 'ui-choix', err: 'erreur', clic: 'ui-clic' };
      if (!playBuf(map[kind] || 'ui-clic', 0.48)) {
        tone({ f: kind === 'err' ? 240 : kind === 'ok' ? 880 : 680, dur: 0.06, type: 'triangle', vol: 0.16 });
      }
    },
    deploy(cost = 3) {
      if (!pref.sfx || !gate('deploy', 60)) return;
      if (cost >= 9) {
        if (!playBuf('mega', 0.55)) {
          tone({ f: 320, f2: 880, dur: 0.25, type: 'sawtooth', vol: 0.16 });
          tone({ f: 520, f2: 1040, dur: 0.22, type: 'triangle', vol: 0.12, at: 0.05 });
        }
      } else {
        if (!playBuf('echange', 0.45)) {
          tone({ f: 520, f2: 780, dur: 0.12, type: 'triangle', vol: 0.18 });
        }
      }
    },
    cry(id) {
      if (!on() || !id || !gate('cry_' + id, 800)) return;
      const k = 'cry_' + id;
      if (SND[k]) { playBuf(k, 0.26); return; }
      if (SND[k] === undefined && typeof fetch === 'function') {
        SND[k] = null;
        fetch(CRY_URL(id))
          .then(r => r.ok ? r.arrayBuffer() : Promise.reject())
          .then(b => ac.decodeAudioData(b))
          .then(buf => { SND[k] = buf; playBuf(k, 0.26); })
          .catch(() => {});
      }
    },
    attack(type, isHeavy = false) {
      if (!pref.sfx || !gate('atk', 55)) return;
      if (type === 'Fire') {
        if (!playBuf(['feu-1', 'feu-2'], isHeavy ? 0.34 : 0.22)) {
          noise({ dur: 0.2, vol: 0.24, freq: 1400, freq2: 280 });
        }
      } else if (type === 'Ice') {
        if (!playBuf('glace', 0.24)) {
          tone({ f: 1800, dur: 0.16, type: 'triangle', vol: 0.12 });
          tone({ f: 2600, dur: 0.12, type: 'triangle', vol: 0.08, at: 0.025 });
        }
      } else if (type === 'Rock' || type === 'Ground') {
        if (!playBuf('roche', 0.28)) {
          noise({ dur: 0.22, vol: 0.3, freq: 520, freq2: 120 });
        }
      } else if (type === 'Steel') {
        if (!playBuf('metal', 0.24)) {
          tone({ f: 1240, dur: 0.18, type: 'square', vol: 0.07 });
          tone({ f: 1680, dur: 0.14, type: 'square', vol: 0.05, at: 0.02 });
        }
      } else if (type === 'Electric') {
        tone({ f: 1180, f2: 640, dur: 0.06, type: 'square', vol: 0.09 });
        tone({ f: 1620, f2: 920, dur: 0.05, type: 'square', vol: 0.07, at: 0.03 });
      } else if (type === 'Water') {
        tone({ f: 620, f2: 220, dur: 0.12, type: 'sine', vol: 0.16 });
      } else if (isHeavy) {
        if (!playBuf(['coup-lourd-1', 'coup-lourd-2'], 0.34)) {
          tone({ f: 170, f2: 52, dur: 0.15, type: 'sine', vol: 0.34 });
          noise({ dur: 0.12, vol: 0.22, freq: 900, freq2: 220 });
        }
      } else {
        if (!playBuf(['coup-1', 'coup-2', 'sort-1'], 0.24)) {
          tone({ f: 260, f2: 95, dur: 0.1, type: 'triangle', vol: 0.2 });
        }
      }
    },
    towerShot(type) {
      if (!pref.sfx || !gate('tshot', 90)) return;
      if (type === 'Fire') {
        if (!playBuf('feu-1', 0.2)) noise({ dur: 0.14, vol: 0.16, freq: 1300, freq2: 320 });
      } else if (type === 'Water') {
        tone({ f: 520, f2: 210, dur: 0.11, type: 'sine', vol: 0.12 });
      } else if (type === 'Grass') {
        noise({ dur: 0.1, vol: 0.12, freq: 2800, type: 'bandpass', q: 2 });
      } else if (type === 'Electric') {
        tone({ f: 1240, f2: 720, dur: 0.06, type: 'square', vol: 0.08 });
      } else {
        if (!playBuf('sort-2', 0.2)) tone({ f: 580, f2: 260, dur: 0.1, type: 'triangle', vol: 0.12 });
      }
    },
    ko() {
      if (!pref.sfx || !gate('ko', 90)) return;
      if (!playBuf('ko-choc', 0.45)) tone({ f: 340, f2: 90, dur: 0.22, type: 'triangle', vol: 0.2 });
    },
    towerFall(isKing = false) {
      if (!pref.sfx) return;
      playBuf('ko-choc', 0.8);
      playBuf('roche', 0.65, 0.85, 0.06);
      noise({ dur: isKing ? 0.7 : 0.45, vol: 0.36, freq: 520, freq2: 90 });
      const seq = isKing ? [60, 64, 67, 72, 76] : [64, 67, 72];
      seq.forEach((m, i) => tone({ f: mtof(m), dur: 0.22, type: 'triangle', vol: 0.18, at: 0.12 + i * 0.09 }));
    },
    doubleElixir() {
      if (!on()) return;
      [62, 66, 69, 74].forEach((m, i) => tone({ f: mtof(m), dur: 0.16, type: 'square', vol: 0.11, at: i * 0.07 }));
    },
    end(win) {
      if (!on()) return;
      const seq = win ? [64, 67, 72, 76, 79] : [62, 59, 55, 50];
      seq.forEach((m, i) => tone({ f: mtof(m), dur: i === seq.length - 1 ? 0.55 : 0.16, type: 'triangle', vol: 0.2, at: i * 0.12 }));
    }
  };
})();
