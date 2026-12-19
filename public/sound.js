/* Sounds + live notifications for the computer-to-computer screen. Shared by the launcher (always listening) and the screen itself. */
(() => {
  const KEY = 'drop.snd', DEF = { on: true, vol: 0.7, conn: true, msg: true, file: true };
  const get = () => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEF }; } };
  const set = (o) => { try { localStorage.setItem(KEY, JSON.stringify({ ...get(), ...o })); } catch {} };
  let ctx;
  const ac = () => {
    if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  };
  const tone = (c, f, t, d, g, type = 'sine') => {
    const o = c.createOscillator(), a = c.createGain();
    o.type = type; o.frequency.value = f;
    a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + 0.015); a.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(a); a.connect(c.destination); o.start(t); o.stop(t + d + 0.03);
  };
  const SOUNDS = {
    request: { opt: 'conn', play: (c, t, g) => { [[880, 0], [1175, 0.17], [880, 0.6], [1175, 0.77]].forEach(([f, d]) => tone(c, f, t + d, 0.24, g)); } },
    connected: { opt: 'conn', play: (c, t, g) => { [523, 659, 784].forEach((f, i) => tone(c, f, t + i * 0.1, 0.3, g)); } },
    msg: { opt: 'msg', play: (c, t, g) => { tone(c, 1046, t, 0.14, g * 0.8); tone(c, 1318, t + 0.09, 0.2, g * 0.8); } },
    file: { opt: 'file', play: (c, t, g) => { [784, 988, 1175].forEach((f, i) => tone(c, f, t + i * 0.08, 0.18, g * 0.85, 'triangle')); } },
  };
  function play(kind, force) {
    const s = get(), snd = SOUNDS[kind];
    if (!snd || (!force && (!s.on || !s[snd.opt]))) return;
    const c = ac(); if (!c) return;
    snd.play(c, c.currentTime + 0.02, 0.28 * s.vol);
  }

  /* Listens to the local server: plays sounds, keeps ringing while a request waits, tells the page what happened. */
  function watch(notify) {
    let ring = null;
    const waiting = async () => { try { return (await (await fetch('/api/nearby/state')).json()).requests.length; } catch { return 0; } };
    const stop = () => { clearInterval(ring); ring = null; };
    const start = () => { if (ring) return; play('request'); ring = setInterval(async () => { if (await waiting()) play('request'); else stop(); }, 3200); };
    const es = new EventSource('/api/nearby/events');
    es.onmessage = (m) => {
      let e; try { e = JSON.parse(m.data); } catch { return; }
      if (e.t === 'request') start();
      else if (e.t === 'connected') { stop(); play('connected'); }
      else if (e.t === 'msg') play('msg');
      else if (e.t === 'file') play('file');
      else if (e.t === 'changed' && ring) waiting().then((n) => { if (!n) stop(); });
      if (notify && e.t !== 'changed' && e.t !== 'progress') notify(e);
    };
    return es;
  }
  window.DropSound = { get, set, play, watch };
})();
