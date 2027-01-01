/* Circuits - Milestone 1: playable core loop.
   A flat board where parts live freely; wires connect part terminals. */
'use strict';

/* ---------------- constants ---------------- */
var TOTAL_INV = { wire: 3, battery: 1, bulb: 1, switch: 1 };
var PART_GEOM = {
  battery: { w: 78, h: 54, clamp: 92, terms: [{ dx: -57, dy: 0 }, { dx: 57, dy: 0 }] },
  bulb:    { w: 74, h: 74, clamp: 56, terms: [{ dx: -40, dy: 0 }, { dx: 40, dy: 0 }] },
  switch:  { w: 90, h: 44, clamp: 62, terms: [{ dx: -48, dy: 0 }, { dx: 48, dy: 0 }] }
};
var SNAP_R = 46;      /* how close the finger must get to a terminal before a wire anchors (px) */
var REMOVE_R = 34;    /* pull distance that lifts a wire off its connection point */
var SAVE_KEY = 'circuits-m1-v1';
var NS = 'http://www.w3.org/2000/svg';

/* ---------------- state ---------------- */
var inv = Object.assign({}, TOTAL_INV);
var parts = [];       /* {id,type,x,y,closed,el,dotEls,symEls} */
var wires = [];       /* {a:{p,n}, b:{p,n}} - p is a part id, n is terminal index */
var chips = {};
var pidSeq = 1;
var closedBefore = false;
var gesture = null;
var layerWires = null, layerGhost = null;
var pulseTimer = null;

/* ---------------- dom refs ---------------- */
function el(id) { return document.getElementById(id); }
var boardEl, trayEl, restartBtn;

/* ---------------- tiny synth audio (no asset files, works offline) ---------------- */
var ac = null;
/* Route this page's audio onto the media/playback channel so it is NOT muted by the
   iPhone ring/silent switch. navigator.audioSession ships on iOS 17+ / Safari 17+
   and Chrome Android; anything else is a silent no-op (WebKit bug 237322). It has to
   be set synchronously inside a tap handler before the context starts, so it is also
   hooked onto pointerdown in init(). */
function requestPlaybackSession() {
  try {
    var s = navigator.audioSession;
    if (s && typeof s.setType === 'function') { s.setType('playback'); }
    else if (s && s.type !== 'playback') { s.type = 'playback'; }
  } catch (err) {}
}
function audioCtx() {
  requestPlaybackSession();
  if (!ac) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (AC) { try { ac = new AC(); } catch (err) { ac = null; } }
  }
  if (ac && ac.state === 'suspended') { try { ac.resume(); } catch (err) {} }
  return ac;
}
function chime() {
  var a = audioCtx(); if (!a) return;
  var t = a.currentTime + 0.02;
  [[660, 0], [880, 0.13]].forEach(function (nd) {
    var o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.value = nd[0];
    o.connect(g); g.connect(a.destination);
    g.gain.setValueAtTime(0.0001, t + nd[1]);
    g.gain.exponentialRampToValueAtTime(0.22, t + nd[1] + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + nd[1] + 0.5);
    o.start(t + nd[1]); o.stop(t + nd[1] + 0.55);
  });
}
function buzz() {
  var a = audioCtx(); if (!a) return;
  var t = a.currentTime;
  var o = a.createOscillator(), g = a.createGain(), f = a.createBiquadFilter();
  o.type = 'triangle'; o.frequency.value = 116;
  f.type = 'lowpass'; f.frequency.value = 540;
  o.connect(f); f.connect(g); g.connect(a.destination);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.13, t + 0.04);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
  o.start(t); o.stop(t + 0.36);
}

/* ---------------- soft red pulse across the board ---------------- */
function pulseBoard() {
  if (pulseTimer) { clearTimeout(pulseTimer); }
  boardEl.classList.remove('pulse');
  void boardEl.offsetWidth; /* restarts the animation even mid-pulse */
  boardEl.classList.add('pulse');
  pulseTimer = setTimeout(function () { boardEl.classList.remove('pulse'); }, 950);
}

/* ---------------- circuit solver ---------------- */
function partById(pid) {
  for (var i = 0; i < parts.length; i++) { if (parts[i].id === pid) return parts[i]; }
  return null;
}
function termKey(p, n) { return p + ':' + n; }

/* reachable terminals walking wires and closed switches from one battery pole */
function reachFrom(startKey) {
  var adj = {};
  function link(a, b) {
    if (!adj[a]) adj[a] = [];
    adj[a].push(b);
    if (!adj[b]) adj[b] = [];
    adj[b].push(a);
  }
  wires.forEach(function (w) { link(termKey(w.a.p, w.a.n), termKey(w.b.p, w.b.n)); });
  parts.forEach(function (s) {
    if (s.type === 'switch' && s.closed) link(termKey(s.id, 0), termKey(s.id, 1));
  });
  var seen = {}; seen[startKey] = true;
  var stack = [startKey];
  while (stack.length) {
    var k = stack.pop();
    (adj[k] || []).forEach(function (n2) { if (!seen[n2]) { seen[n2] = true; stack.push(n2); } });
  }
  return seen;
}

/* returns array of lit bulb ids */
function computeLit() {
  var out = [];
  var bat = null;
  for (var i = 0; i < parts.length; i++) { if (parts[i].type === 'battery') { bat = parts[i]; break; } }
  if (!bat) return out;
  var rp = reachFrom(termKey(bat.id, 0)); /* + pole */
  var rm = reachFrom(termKey(bat.id, 1)); /* - pole */
  /* bare loop straight from one pole to the other: reserved for the Milestone-2 zap */
  if (rp[termKey(bat.id, 1)] || rm[termKey(bat.id, 0)]) return out;
  parts.forEach(function (b) {
    if (b.type !== 'bulb') return;
    var k0 = termKey(b.id, 0), k1 = termKey(b.id, 1);
    if ((rp[k0] && rm[k1]) || (rp[k1] && rm[k0])) out.push(b.id);
  });
  return out;
}

/* kind: 'constructive' gives feedback when the circuit isn't closed; anything else is silent */
function evaluate(kind) {
  var lit = computeLit();
  parts.forEach(function (p) { if (p.type === 'bulb') p.el.classList.toggle('lit', lit.indexOf(p.id) !== -1); });
  var closed = lit.length > 0;
  if (!closedBefore && closed) chime();
  closedBefore = closed;
  if (kind === 'constructive' && !closed) { pulseBoard(); buzz(); }
}

/* lights + state without feedback sounds (used at load / restart) */
function refreshLights() {
  var lit = computeLit();
  parts.forEach(function (p) { if (p.type === 'bulb') p.el.classList.toggle('lit', lit.indexOf(p.id) !== -1); });
  closedBefore = lit.length > 0;
}

/* ---------------- geometry helpers ---------------- */
function boardRect() { return boardEl.getBoundingClientRect(); }
function clientToBoard(x, y) {
  var r = boardRect();
  return { x: x - r.left, y: y - r.top };
}
function dotCenter(dot) {
  return { x: parseFloat(dot.style.left), y: parseFloat(dot.style.top) };
}
function nearestTerm(pt) {
  var best = null, bd = SNAP_R;
  parts.forEach(function (p) {
    p.dotEls.forEach(function (d) {
      var c = dotCenter(d);
      var dx = pt.x - c.x, dy = pt.y - c.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < bd) { bd = dist; best = d; }
    });
  });
  return best;
}
function clampPart(type, x, y) {
  var g = PART_GEOM[type];
  var r = boardRect();
  x = Math.max(g.clamp, Math.min(r.width - g.clamp, x));
  y = Math.max(50, Math.min(r.height - 64, y)); /* keep terminals reachable above the tray edge */
  return { x: x, y: y };
}

/* ---------------- wires rendering ---------------- */
function termCenter(ref) {
  var p = partById(ref.p);
  if (!p) return null;
  var t = PART_GEOM[p.type].terms[ref.n];
  return { x: p.x + t.dx, y: p.y + t.dy };
}
function drawWires() {
  while (layerWires.firstChild) layerWires.removeChild(layerWires.firstChild);
  wires.forEach(function (w) {
    var A = termCenter(w.a), B = termCenter(w.b);
    if (!A || !B) return;
    var line = document.createElementNS(NS, 'path');
    line.setAttribute('d', 'M ' + A.x + ' ' + A.y + ' L ' + B.x + ' ' + B.y);
    line.setAttribute('class', 'wire-line');
    layerWires.appendChild(line);
  });
}
function clearHighlights() {
  parts.forEach(function (p) { p.dotEls.forEach(function (d) { d.classList.remove('candidate'); }); });
}

/* ---------------- wire gestures ---------------- */
function startWireDrag() {
  gesture = { mode: 'wire', anchor: null, cand: null };
  layerGhost.innerHTML = '';
  var ghostPath = document.createElementNS(NS, 'path');
  ghostPath.setAttribute('class', 'ghost-line');
  layerGhost.appendChild(ghostPath);
  gesture.ghostPath = ghostPath;
}
function wireMove(e) {
  var pt = clientToBoard(e.clientX, e.clientY);
  clearHighlights();
  var nearDot = nearestTerm(pt);
  if (gesture.anchor === null) {
    if (nearDot) gesture.anchor = nearDot;
  } else if (nearDot && nearDot !== gesture.anchor) {
    gesture.cand = nearDot;
  } else {
    gesture.cand = null;
  }
  if (gesture.anchor) gesture.anchor.classList.add('candidate');
  if (gesture.cand) gesture.cand.classList.add('candidate');
  var from = gesture.anchor ? dotCenter(gesture.anchor) : pt;
  gesture.ghostPath.setAttribute('d', 'M ' + from.x + ' ' + from.y + ' L ' + pt.x + ' ' + pt.y);
}
function finishWire(e) {
  clearHighlights();
  layerGhost.innerHTML = '';
  var a = gesture.anchor, b = gesture.cand;
  gesture = null;
  if (!a || !b || a === b) return; /* nothing connected: cancel silently */
  var ap = { p: +a.dataset.p, n: +a.dataset.n };
  var bp = { p: +b.dataset.p, n: +b.dataset.n };
  var dup = wires.some(function (w) {
    return (w.a.p === ap.p && w.a.n === ap.n && w.b.p === bp.p && w.b.n === bp.n) ||
           (w.a.p === bp.p && w.a.n === bp.n && w.b.p === ap.p && w.b.n === ap.n);
  });
  if (dup) return;
  wires.push({ a: ap, b: bp });
  inv.wire -= 1;
  updateBadge('wire');
  drawWires();
  evaluate('constructive');
  save();
}
function removeWireFromDot(dot) {
  var pid = +dot.dataset.p, n = +dot.dataset.n;
  function mine(w) { return (w.a.p === pid && w.a.n === n) || (w.b.p === pid && w.b.n === n); }
  var count = wires.filter(mine).length;
  if (!count) return false;
  inv.wire += count;
  wires = wires.filter(function (w) { return !mine(w); });
  updateBadge('wire');
  drawWires();
  evaluate('neutral');
  save();
  return true;
}

/* ---------------- parts ---------------- */
function partMarkup(type) {
  if (type === 'battery') return '<div class="battery-body"></div>';
  if (type === 'bulb') {
    return '<div class="bulb-wrap"><div class="bulb-glass"></div>' +
      '<svg class="filament" viewBox="0 0 26 18"><path d="M3 15 L8 4 L14 12 L20 4 L24 13" fill="none" stroke="#6b7280" stroke-width="2.5"></path></svg></div>';
  }
  if (type === 'switch') return '<div class="switch-base"></div><div class="switch-lever"></div>';
  return '';
}
function createPart(type, x, y, closed, id) {
  var g = PART_GEOM[type];
  var p = { id: (id === undefined || id === null) ? pidSeq++ : id, type: type, x: x, y: y, closed: !!closed, el: null, dotEls: [], symEls: [] };
  if (p.id >= pidSeq) pidSeq = p.id + 1;
  var dom = document.createElement('div');
  dom.className = 'part ' + type + (type === 'switch' ? (p.closed ? ' closed' : ' open') : '');
  dom.innerHTML = partMarkup(type);
  p.el = dom;
  boardEl.appendChild(dom);

  g.terms.forEach(function (t, n) {
    var dot = document.createElement('div');
    dot.className = 'dot';
    dot.dataset.p = p.id; dot.dataset.n = n;
    boardEl.appendChild(dot);
    p.dotEls.push(dot);
    dot.addEventListener('pointerdown', function (e2) {
      e2.preventDefault();
      gesture = { mode: 'remove', dot: dot, startX: e2.clientX, startY: e2.clientY };
    });
  });

  if (type === 'battery') {
    var sPlus = document.createElement('span'); sPlus.className = 'term-sym plus'; sPlus.textContent = '+';
    var sMinus = document.createElement('span'); sMinus.className = 'term-sym minus'; sMinus.textContent = '\u2212';
    boardEl.appendChild(sPlus); boardEl.appendChild(sMinus);
    p.symEls.push(sPlus, sMinus);
  }

  parts.push(p);
  layoutPart(p);

  dom.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    gesture = { mode: 'partmove', part: p, startX: e.clientX, startY: e.clientY, t0: performance.now(), moved: false };
  });
  return p;
}
function layoutPart(p) {
  var g = PART_GEOM[p.type];
  p.el.style.left = p.x + 'px'; p.el.style.top = p.y + 'px';
  g.terms.forEach(function (t, n) {
    p.dotEls[n].style.left = (p.x + t.dx) + 'px';
    p.dotEls[n].style.top = (p.y + t.dy) + 'px';
  });
  if (p.type === 'battery') {
    /* symbols sit just outside the +/- terminals */
    p.symEls[0].style.left = (p.x + g.terms[0].dx - 26) + 'px';
    p.symEls[1].style.left = (p.x + g.terms[1].dx + 26) + 'px';
    p.symEls[0].style.top = p.y + 'px';
    p.symEls[1].style.top = p.y + 'px';
  }
}
function destroyPart(p) {
  p.el.remove();
  p.dotEls.forEach(function (d) { d.remove(); });
  p.symEls.forEach(function (s) { s.remove(); });
  var i = parts.indexOf(p);
  if (i >= 0) parts.splice(i, 1);
}
function returnPart(p) {
  wires = wires.filter(function (w) {
    if (w.a.p === p.id || w.b.p === p.id) { inv.wire += 1; return false; }
    return true;
  });
  updateBadge('wire');
  destroyPart(p);
  drawWires();
  evaluate('neutral');
  save();
}
function movePart(p, x, y) {
  p.x = x; p.y = y;
  layoutPart(p);
  drawWires();
  evaluate('neutral');
  save();
}
function toggleSwitch(p) {
  p.closed = !p.closed;
  p.el.classList.toggle('closed', p.closed);
  p.el.classList.toggle('open', !p.closed);
  evaluate(p.closed ? 'constructive' : 'neutral'); /* flipping open breaks a lit circuit -> soft red */
  save();
}

/* ---------------- tray + badges ---------------- */
var CHIP_ICONS = {
  wire: '<svg width="54" height="40" viewBox="0 0 54 40"><path d="M7 28 C17 28 19 12 27 12 C35 12 37 28 47 28" stroke="#8b93a0" stroke-width="6" fill="none" stroke-linecap="round"></path><circle cx="7" cy="28" r="4.5" fill="#8b93a0"></circle><circle cx="47" cy="28" r="4.5" fill="#8b93a0"></circle></svg>',
  battery: '<svg width="58" height="42" viewBox="0 0 58 42"><rect x="6" y="11" width="46" height="29" rx="7" fill="#57606e"></rect><text x="19" y="32" font-size="16" font-weight="800" fill="#e78b81" text-anchor="middle">+</text><text x="41" y="32" font-size="16" font-weight="800" fill="#ffffff" text-anchor="middle">\u2212</text></svg>',
  bulb: '<svg width="46" height="46" viewBox="0 0 46 46"><circle cx="23" cy="19" r="13" fill="#9aa0ad"></circle><path d="M18 24 L21 15 L25 21 L29 14" stroke="#6b7280" stroke-width="2" fill="none"></path><rect x="18" y="32" width="10" height="6" rx="2" fill="#c8ccd4"></rect></svg>',
  switch: '<svg width="62" height="40" viewBox="0 0 62 40"><rect x="6" y="18" width="50" height="14" rx="7" fill="#57606e"></rect><line x1="30" y1="25" x2="48" y2="9" stroke="#9aa0ad" stroke-width="8" stroke-linecap="round"></line></svg>'
};
function buildTray() {
  trayEl.innerHTML = '';
  Object.keys(TOTAL_INV).forEach(function (type) {
    var chip = document.createElement('div');
    chip.className = 'chip';
    chip.innerHTML = '<span class="chip-icon">' + CHIP_ICONS[type] + '</span><span class="badge"></span>';
    trayEl.appendChild(chip);
    chips[type] = chip;
    updateBadge(type);
    chip.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      if (inv[type] < 1) return; /* empty: no reaction */
      if (type === 'wire') startWireDrag();
      else startChipDrag(e, type, chip);
    });
  });
}
function updateBadge(type) {
  var b = chips[type].querySelector('.badge');
  b.textContent = inv[type];
  chips[type].classList.toggle('empty', inv[type] < 1);
}
function startChipDrag(e, type, chip) {
  gesture = { mode: 'chip', type: type };
  var gh = chip.cloneNode(true);
  gh.className = 'ghost';
  gh.style.left = e.clientX + 'px';
  gh.style.top = e.clientY + 'px';
  document.body.appendChild(gh);
  gesture.ghost = gh;
}
function finishChip(e) {
  var type = gesture.type;
  var gh = gesture.ghost;
  gesture = null;
  if (gh) gh.remove();
  var pt = clientToBoard(e.clientX, e.clientY);
  var r = boardRect();
  if (pt.x < 0 || pt.y < 0 || pt.x > r.width || pt.y > r.height) return; /* off-board: silent cancel */
  var pos = clampPart(type, pt.x, pt.y);
  createPart(type, pos.x, pos.y, true, undefined);
  inv[type] -= 1;
  updateBadge(type);
  evaluate('neutral');
  save();
}
function finishPartMove(e) {
  var p = gesture.part;
  var moved = gesture.moved, t0 = gesture.t0;
  gesture = null;
  if (p.el) p.el.style.opacity = '';
  if (!moved) {
    /* plain tap on a switch flips it; taps elsewhere do nothing */
    if (performance.now() - t0 < 400 && p.type === 'switch') toggleSwitch(p);
    return;
  }
  var pt = clientToBoard(e.clientX, e.clientY);
  var r = boardRect();
  if (pt.x < 0 || pt.y < 0 || pt.x > r.width || pt.y > r.height) {
    returnPart(p); /* dropped onto the tray/off-board: back to inventory */
    return;
  }
  var pos = clampPart(p.type, pt.x, pt.y);
  movePart(p, pos.x, pos.y);
}
function removeCheck(e) {
  var c = dotCenter(gesture.dot);
  var pt = clientToBoard(e.clientX, e.clientY);
  var dx = pt.x - c.x, dy = pt.y - c.y;
  if (Math.sqrt(dx * dx + dy * dy) > REMOVE_R) {
    removeWireFromDot(gesture.dot);
    gesture = null;
  }
}

/* ---------------- global pointer routing ---------------- */
function onMove(e) {
  if (!gesture) return;
  var m = gesture.mode;
  if (m === 'wire') wireMove(e);
  else if (m === 'remove') removeCheck(e);
  else if (m === 'chip') {
    gesture.ghost.style.left = e.clientX + 'px';
    gesture.ghost.style.top = e.clientY + 'px';
  } else if (m === 'partmove') {
    var dx = e.clientX - gesture.startX, dy = e.clientY - gesture.startY;
    if (!gesture.moved && Math.sqrt(dx * dx + dy * dy) > 8) {
      gesture.moved = true;
      gesture.part.el.style.opacity = 0.35;
    }
  }
}
function onUp(e) {
  if (!gesture) return;
  var m = gesture.mode;
  if (m === 'wire') finishWire(e);
  else if (m === 'remove') { gesture = null; }
  else if (m === 'chip') finishChip(e);
  else if (m === 'partmove') finishPartMove(e);
}

/* ---------------- save / load (offline persistence) ---------------- */
function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      v: 1,
      inv: inv,
      nextPid: pidSeq,
      parts: parts.map(function (p) { return { type: p.type, x: p.x, y: p.y, closed: p.closed, id: p.id }; }),
      wires: wires
    }));
  } catch (err) {}
}
function load() {
  var s = null;
  try { var raw = localStorage.getItem(SAVE_KEY); if (raw) s = JSON.parse(raw); } catch (err) { s = null; }
  if (!s || s.v !== 1 || !Array.isArray(s.parts)) return false;
  var maxId = 0;
  s.parts.forEach(function (pd) {
    if (!PART_GEOM[pd.type]) return;
    var pos = clampPart(pd.type, pd.x || 0, pd.y || 0);
    createPart(pd.type, pos.x, pos.y, pd.closed, pd.id);
    if (pd.id > maxId) maxId = pd.id;
  });
  pidSeq = Math.max(pidSeq, maxId + 1);
  if (s.inv && typeof s.inv === 'object') {
    Object.keys(TOTAL_INV).forEach(function (k) {
      var v = s.inv[k];
      inv[k] = (typeof v === 'number' && v >= 0 && v <= TOTAL_INV[k]) ? v : TOTAL_INV[k];
    });
  }
  wires = Array.isArray(s.wires) ? s.wires.filter(function (w) {
    return w && w.a && w.b && partById(w.a.p) && partById(w.b.p);
  }) : [];
  drawWires();
  Object.keys(TOTAL_INV).forEach(function (k) { updateBadge(k); });
  return true;
}

/* ---------------- restart ---------------- */
function restart() {
  parts.slice().forEach(function (p) { destroyPart(p); });
  wires = [];
  Object.keys(TOTAL_INV).forEach(function (k) { inv[k] = TOTAL_INV[k]; updateBadge(k); });
  drawWires();
  refreshLights();
  save();
}

/* ---------------- init ---------------- */
function init() {
  boardEl = el('board'); trayEl = el('tray'); restartBtn = el('restart');
  var wiresSvg = el('wires');
  layerWires = document.createElementNS(NS, 'g');
  layerGhost = document.createElementNS(NS, 'g');
  wiresSvg.appendChild(layerWires);
  wiresSvg.appendChild(layerGhost);

  buildTray();
  var ok = load();
  if (!ok) save(); /* fresh start: persist initial state */
  refreshLights();

  document.addEventListener('pointerdown', requestPlaybackSession, true);
  restartBtn.addEventListener('click', function () { restart(); });
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    try { navigator.serviceWorker.register('./sw.js'); } catch (err) {}
  }
}
init();