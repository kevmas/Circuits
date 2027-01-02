/* Circuits - Milestone 1: playable core loop.
   A flat board where parts live freely; wires connect part terminals. */
'use strict';

/* ---------------- constants ---------------- */
var TOTAL_INV = { wire: Infinity, battery: 1, bulb: 1, switch: 1, button: 1 };
var PART_GEOM = {
  battery: { w: 78, h: 54, clamp: 92, terms: [{ dx: -57, dy: 0 }, { dx: 57, dy: 0 }] },
  bulb:    { w: 74, h: 74, clamp: 56, terms: [{ dx: -40, dy: 0 }, { dx: 40, dy: 0 }] },
  switch:  { w: 90, h: 44, clamp: 62, terms: [{ dx: -48, dy: 0 }, { dx: 48, dy: 0 }] },
  button:  { w: 60, h: 60, clamp: 70, terms: [{ dx: -36, dy: 0 }, { dx: 36, dy: 0 }] }
};
var SNAP_R = 46;      /* how close the finger must get to a terminal before a wire anchors (px) */
var TAP_MOVE = 12;    /* finger travel (px) that separates a tap from a drag */
var BUTTON_DRAG_THRESHOLD = 12; /* finger travel (px) on a button that turns a press into a drag */
var SAVE_KEY = 'circuits-m1-v2'; /* bumped from v1 for sandbox mode */
var MODE_KEY = 'circuits-mode-v1'; /* persistent sandbox flag */
var NS = 'http://www.w3.org/2000/svg';

/* ---------------- state ---------------- */
var sandbox = true; /* default ON per owner instruction (may change in future) */
var inv = Object.assign({}, TOTAL_INV); /* will be set by effectiveTotals() */
var parts = [];       /* {id,type,x,y,closed,pressed,el,dotEls,symEls} */
var wires = [];       /* {a:{p,n}, b:{p,n}} - p is a part id, n is terminal index */
var chips = {};
var pidSeq = 1;
var closedBefore = false;
var gesture = null;
var selectedType = null;   /* inventory chip highlighted by a tap, awaiting board placement */
var layerWires = null, layerGhost = null;
var shortRemovalTimer = null;
var pressedButtonPart = null; /* tracks which button is currently being held down */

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

/* ---------------- short circuits: bare-loop zap + wire return (Milestone-2 behavior) ---------- */
/* Walks wires and closed switches/buttons from the battery's + pole, tracking which edge
   reached each terminal. If the - pole is reachable without passing a load, it's a short;
   the path back to + tells us exactly which wires and parts are involved. */
function findShort() {
  var bat = null;
  for (var i = 0; i < parts.length; i++) { if (parts[i].type === 'battery') { bat = parts[i]; break; } }
  if (!bat) return null;
  var adj = {};
  function edge(a, b, w) {
    if (!adj[a]) adj[a] = [];
    adj[a].push({ from: a, to: b, w: w });
    if (!adj[b]) adj[b] = [];
    adj[b].push({ from: b, to: a, w: w });
  }
  wires.forEach(function (w) { edge(termKey(w.a.p, w.a.n), termKey(w.b.p, w.b.n), w); });
  parts.forEach(function (s) {
    if (s.type === 'switch' && s.closed) edge(termKey(s.id, 0), termKey(s.id, 1), null);
    if (s.type === 'button' && s.pressed) edge(termKey(s.id, 0), termKey(s.id, 1), null);
  });
  var start = termKey(bat.id, 0), goal = termKey(bat.id, 1);
  var prev = {}, seen = {};
  var stack = [start]; seen[start] = true;
  while (stack.length) {
    var k = stack.pop();
    (adj[k] || []).forEach(function (e2) {
      if (!seen[e2.to]) { seen[e2.to] = true; prev[e2.to] = e2; stack.push(e2.to); }
    });
  }
  if (!prev[goal]) return null; /* no bare loop from + to - */
  var outWires = [], pathPartIds = {};
  var node = goal;
  while (node !== start) {
    var pe = prev[node];
    if (!pe) break;
    if (pe.w) outWires.push(pe.w);
    var pid = +node.split(':')[0]; pathPartIds[pid] = true; /* pid:n -> part id */
    node = pe.from;
  }
  pathPartIds[bat.id] = true;
  return { wires: outWires, partIds: Object.keys(pathPartIds).map(Number) };
}

function zapShort(info) {
  info.wires.forEach(function (w) { w._s = true; }); /* flagged for the red wire animation */
  drawWires();
  info.partIds.forEach(function (pid) {
    var p = partById(pid); if (!p || !p.el) return;
    p.el.classList.remove('short-pulse');
    void p.el.offsetWidth; /* restarts the animation even mid-pulse */
    p.el.classList.add('short-pulse');
  });
  buzz(); /* playful zap stand-in until a dedicated zap sound lands */
  if (shortRemovalTimer) clearTimeout(shortRemovalTimer);
  shortRemovalTimer = setTimeout(function () {
    shortRemovalTimer = null;
    /* The most recently placed offending wire pops back into the tray after 800ms */
    var victim = null, vi = -1;
    info.wires.forEach(function (w) { var i = wires.indexOf(w); if (i > vi) { vi = i; victim = w; } });
    if (!victim || vi < 0) { drawWires(); return; } /* already gone: e.g. restart fired first */
    wires.splice(vi, 1);
    if (inv.wire !== Infinity) inv.wire += 1;
    updateBadge('wire');
    wires.forEach(function (w) { w._s = false; });
    drawWires();
    evaluate('neutral');
    save();
  }, 800);
}

/* ---------------- circuit solver ---------------- */
function partById(pid) {
  for (var i = 0; i < parts.length; i++) { if (parts[i].id === pid) return parts[i]; }
  return null;
}
function termKey(p, n) { return p + ':' + n; }

/* reachable terminals walking wires and closed switches/buttons from one battery pole */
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
    if (s.type === 'button' && s.pressed) link(termKey(s.id, 0), termKey(s.id, 1));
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

/* kind: 'constructive' checks for short circuits; anything else is silent.
   Constructive-but-incomplete placements no longer flash red - only a bare loop does. */
function evaluate(kind) {
  var lit = computeLit();
  parts.forEach(function (p) { if (p.type === 'bulb') p.el.classList.toggle('lit', lit.indexOf(p.id) !== -1); });
  var closed = lit.length > 0;
  if (!closedBefore && closed) chime();
  closedBefore = closed;
  if (kind === 'constructive') {
    var short = findShort();
    if (short) zapShort(short);
  }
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
    line.setAttribute('class', w._s ? 'wire-line short-wire' : 'wire-line');
    layerWires.appendChild(line);
  });
}
function clearHighlights() {
  parts.forEach(function (p) { p.dotEls.forEach(function (d) { d.classList.remove('candidate'); }); });
}

/* ---------------- wire gestures ---------------- */
function startWireDrag(x, y, chip) {
  gesture = { mode: 'wire', anchor: null, cand: null, chipType: chip ? 'wire' : null, startX: x, startY: y };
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
/* distance travelled by the finger since pointerdown */
function travelPx(e, g) {
  var dx = e.clientX - g.startX, dy = e.clientY - g.startY;
  return Math.sqrt(dx * dx + dy * dy);
}
function hasWireBetween(ap, bp) {
  return wires.some(function (w) {
    var one = (w.a.p === ap.p && w.a.n === ap.n), two = (w.b.p === ap.p && w.b.n === ap.n);
    if (!one || !two) return false;
    var other = one ? w.b : w.a;
    return (other.p === bp.p && other.n === bp.n);
  });
}

/* ---------------- relocating an existing wire end ---------------- */
function startRelocate(dot, ev) {
  var pid = +dot.dataset.p, n = +dot.dataset.n;
  /* Grab only the most recently placed wire touching this dot */
  var rec = null;
  for (var i = wires.length - 1; i >= 0; i--) {
    var w = wires[i];
    var field = (w.a.p === pid && w.a.n === n) ? 'a' : ((w.b.p === pid && w.b.n === n) ? 'b' : null);
    if (field) { rec = { w: w, field: field }; break; }
  }
  if (!rec) return false;
  gesture = { mode: 'relocate', dot: dot, rec: rec, startX: ev.clientX, startY: ev.clientY, moved: false };
  /* ghost shows the anchored end stretching to the finger */
  layerGhost.innerHTML = '';
  var w0 = rec.w;
  var otherRef = rec.field === 'a' ? w0.b : w0.a;
  var c = termCenter(otherRef);
  var ghostPath = document.createElementNS(NS, 'path');
  ghostPath.setAttribute('class', 'ghost-line');
  if (c) ghostPath.setAttribute('d', 'M ' + c.x + ' ' + c.y + ' L ' + c.x + ' ' + c.y);
  layerGhost.appendChild(ghostPath);
  gesture.ghostPath = ghostPath;
  return true;
}
function relocateMove(e) {
  var pt = clientToBoard(e.clientX, e.clientY);
  if (!gesture.moved && travelPx(e, gesture) > TAP_MOVE) gesture.moved = true;
  clearHighlights();
  var nearDot = nearestTerm(pt); /* the end snaps where the finger lands */
  if (nearDot) nearDot.classList.add('candidate');
  var w0 = gesture.rec.w;
  var otherRef = gesture.rec.field === 'a' ? w0.b : w0.a;
  var c = termCenter(otherRef);
  if (c) gesture.ghostPath.setAttribute('d', 'M ' + c.x + ' ' + c.y + ' L ' + pt.x + ' ' + pt.y);
}
function relocateFinish(e) {
  clearHighlights();
  layerGhost.innerHTML = '';
  var dot = gesture.dot, rec = gesture.rec, moved = gesture.moved;
  gesture = null;
  if (!moved) return; /* a tap on an endpoint changes nothing */
  var nearDot = nearestTerm(clientToBoard(e.clientX, e.clientY));
  if (!nearDot || nearDot === dot) { removeWireFromDot(dot); return; } /* pulled off into empty space */
  var target = { p: +nearDot.dataset.p, n: +nearDot.dataset.n };
  var otherRef = rec.field === 'a' ? rec.w.b : rec.w.a;
  if (otherRef.p === target.p && otherRef.n === target.n) return; /* would collapse the wire */
  if (hasWireBetween(target, otherRef)) return;                    /* already exists */
  if (rec.field === 'a') { rec.w.a = target; } else { rec.w.b = target; }
  drawWires();
  evaluate('constructive');
  save();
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
  /* Wire count only decrements if limited (not Infinity) */
  if (inv.wire !== Infinity) {
    inv.wire -= 1;
    updateBadge('wire');
  }
  drawWires();
  evaluate('constructive');
  save();
}
function removeWireFromDot(dot) {
  var pid = +dot.dataset.p, n = +dot.dataset.n;
  function mine(w) { return (w.a.p === pid && w.a.n === n) || (w.b.p === pid && w.b.n === n); }
  var count = wires.filter(mine).length;
  if (!count) return false;
  /* Wire count only increments if limited (not Infinity) */
  if (inv.wire !== Infinity) {
    inv.wire += count;
  }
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
  if (type === 'button') return '<div class="button-cap"></div>';
  return '';
}
function createPart(type, x, y, closed, id) {
  var g = PART_GEOM[type];
  var p = { id: (id === undefined || id === null) ? pidSeq++ : id, type: type, x: x, y: y, closed: !!closed, pressed: false, el: null, dotEls: [], symEls: [] };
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
      if (!startRelocate(dot, e2)) {
        gesture = null; /* no wire here: the tap does nothing */
      }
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
    if (type === 'button') {
      /* Button switch: press-and-hold behavior, but allow drag after threshold */
      p.pressed = true;
      p.el.classList.add('pressed');
      pressedButtonPart = p;
      evaluate('constructive');
      save();
      gesture = { mode: 'buttonpress', part: p, startX: e.clientX, startY: e.clientY, moved: false };
    } else {
      gesture = { mode: 'partmove', part: p, startX: e.clientX, startY: e.clientY, t0: performance.now(), moved: false };
    }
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
    if (w.a.p === p.id || w.b.p === p.id) {
      /* Wire count only increments if limited (not Infinity) */
      if (inv.wire !== Infinity) inv.wire += 1;
      return false;
    }
    return true;
  });
  inv[p.type] += 1; /* the part itself goes back to inventory */
  updateBadge(p.type);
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
function releaseButton() {
  if (pressedButtonPart) {
    pressedButtonPart.pressed = false;
    pressedButtonPart.el.classList.remove('pressed');
    evaluate('neutral'); /* releasing button breaks the circuit */
    save();
    pressedButtonPart = null;
  }
}

/* ---------------- tray + badges ---------------- */
var CHIP_ICONS = {
  wire: '<svg width="54" height="40" viewBox="0 0 54 40"><path d="M7 28 C17 28 19 12 27 12 C35 12 37 28 47 28" stroke="#8b93a0" stroke-width="6" fill="none" stroke-linecap="round"></path><circle cx="7" cy="28" r="4.5" fill="#8b93a0"></circle><circle cx="47" cy="28" r="4.5" fill="#8b93a0"></circle></svg>',
  battery: '<svg width="58" height="42" viewBox="0 0 58 42"><rect x="6" y="11" width="46" height="29" rx="7" fill="#57606e"></rect><text x="19" y="32" font-size="16" font-weight="800" fill="#e78b81" text-anchor="middle">+</text><text x="41" y="32" font-size="16" font-weight="800" fill="#ffffff" text-anchor="middle">\u2212</text></svg>',
  bulb: '<svg width="46" height="46" viewBox="0 0 46 46"><circle cx="23" cy="19" r="13" fill="transparent" stroke="#9aa0ad" stroke-width="3"></circle><path d="M18 24 L21 15 L25 21 L29 14" stroke="#6b7280" stroke-width="2" fill="none"></path><rect x="18" y="32" width="10" height="6" rx="2" fill="#c8ccd4"></rect></svg>',
  switch: '<svg width="62" height="40" viewBox="0 0 62 40"><rect x="6" y="18" width="50" height="14" rx="7" fill="#57606e"></rect><line x1="30" y1="25" x2="48" y2="9" stroke="#9aa0ad" stroke-width="8" stroke-linecap="round"></line></svg>',
  button: '<svg width="46" height="46" viewBox="0 0 46 46"><circle cx="23" cy="23" r="18" fill="#ff9500"></circle><circle cx="23" cy="23" r="12" fill="#ffb34d"></circle></svg>'
};
function buildTray() {
  trayEl.innerHTML = '';
  /* Two rows: row 1 = wire, battery, bulb; row 2 = switch, button */
  var row1Types = ['wire', 'battery', 'bulb'];
  var row2Types = ['switch', 'button'];

  function buildRow(types) {
    var rowDiv = document.createElement('div');
    rowDiv.className = 'tray-row';
    types.forEach(function (type) {
      var chip = document.createElement('div');
      chip.className = 'chip';
      chip.innerHTML = '<span class="chip-icon">' + CHIP_ICONS[type] + '</span><span class="badge"></span>';
      rowDiv.appendChild(chip);
      chips[type] = chip;
      updateBadge(type);
      chip.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        if (inv[type] < 1) return; /* empty: no reaction */
        if (type === 'wire') startWireDrag(e.clientX, e.clientY, true);
        else startChipDrag(e, type, chip);
      });
    });
    trayEl.appendChild(rowDiv);
  }

  buildRow(row1Types);
  buildRow(row2Types);
}
function updateBadge(type) {
  var b = chips[type].querySelector('.badge');
  
  /* In sandbox mode, hide badges entirely */
  if (sandbox) {
    b.style.display = 'none';
    chips[type].classList.remove('empty');
    return;
  }
  
  /* Wire shows infinity symbol when unlimited */
  if (type === 'wire' && inv.wire === Infinity) {
    b.textContent = '\u221E'; /* ∞ */
  } else {
    b.textContent = inv[type];
  }
  chips[type].classList.toggle('empty', inv[type] < 1);
  if (inv[type] < 1 && selectedType === type) clearSelection(); /* nothing left to place */
}

function effectiveTotals() {
  /* Sandbox ON → all types Infinity; sandbox OFF → current TOTAL_INV defaults */
  if (sandbox) {
    return Object.keys(TOTAL_INV).reduce(function(acc, k) {
      acc[k] = Infinity;
      return acc;
    }, {});
  }
  return Object.assign({}, TOTAL_INV); /* puzzle mode: use ladder limits */
}

function resetInventory() {
  var totals = effectiveTotals();
  Object.keys(totals).forEach(function (k) {
    inv[k] = totals[k];
    updateBadge(k);
  });
}
function ghostMarkup(type) {
  if (type === 'battery') return '<div class="battery-body"></div>';
  if (type === 'bulb') {
    return '<div class="bulb-wrap"><div class="bulb-glass"></div>' +
      '<svg class="filament" viewBox="0 0 26 18"><path d="M3 15 L8 4 L14 12 L20 4 L24 13" fill="none" stroke="#6b7280" stroke-width="2.5"></path></svg></div>';
  }
  if (type === 'switch') return '<div class="switch-base"></div><div class="switch-lever"></div>';
  if (type === 'button') return '<div class="button-cap"></div>';
  return '';
}
function startChipDrag(e, type, chip) {
  gesture = { mode: 'chip', type: type, chipType: type, startX: e.clientX, startY: e.clientY };
  var gh = document.createElement('div');
  gh.className = 'ghost ghost-' + type;
  gh.innerHTML = ghostMarkup(type);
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
/* ---------------- inventory selection: tap a chip, then act on the board ---------------- */
function setSelected(type) {
  selectedType = (selectedType === type) ? null : type;
  Object.keys(chips).forEach(function (k) { chips[k].classList.toggle('selected', k === selectedType); });
}
function clearSelection() {
  selectedType = null;
  Object.keys(chips).forEach(function (k) { chips[k].classList.remove('selected'); });
}

/* with a part chip highlighted, tapping the board drops that part there */
function startTapPlace(type, e) {
  gesture = { mode: 'tapplace', type: type, startX: e.clientX, startY: e.clientY };
}
function finishTapPlace(e) {
  var type = gesture.type;
  gesture = null;
  if (!type || inv[type] < 1) return;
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
  var r = boardRect();
  if (e.clientY >= r.bottom) {
    returnPart(p); /* dropped onto the tray: back to inventory */
    return;
  }
  var pt = clientToBoard(e.clientX, e.clientY);
  if (pt.x < 0 || pt.y < 0 || pt.x > r.width || pt.y > r.height) {
    returnPart(p); /* dropped off-board: back to inventory */
    return;
  }
  var pos = clampPart(p.type, pt.x, pt.y);
  movePart(p, pos.x, pos.y);
}


/* ---------------- global pointer routing ---------------- */
/* a touch that starts on the board only acts while an inventory chip is highlighted */
function onBoardDown(e) {
  if (gesture || !selectedType || e.target === restartBtn) return; /* dots/parts/other handlers win first */
  if (selectedType === 'wire') {
    if (inv.wire < 1) { clearSelection(); return; }
    startWireDrag(e.clientX, e.clientY, false);
  } else if (PART_GEOM[selectedType]) {
    if (inv[selectedType] < 1) { clearSelection(); return; }
    startTapPlace(selectedType, e);
  }
}

function onMove(e) {
  if (!gesture) return;
  var m = gesture.mode;
  if (m === 'wire') wireMove(e);
  else if (m === 'relocate') relocateMove(e);
  else if (m === 'chip') {
    gesture.ghost.style.left = e.clientX + 'px';
    gesture.ghost.style.top = e.clientY + 'px';
  } else if (m === 'buttonpress') {
    /* Check if finger has moved past threshold - convert press to drag */
    var dx = e.clientX - gesture.startX, dy = e.clientY - gesture.startY;
    if (!gesture.moved && Math.sqrt(dx * dx + dy * dy) > BUTTON_DRAG_THRESHOLD) {
      gesture.moved = true;
      /* Release the button press and switch to partmove mode */
      releaseButton();
      gesture.mode = 'partmove';
      gesture.part.el.style.opacity = 0.35;
    }
    if (gesture.moved && gesture.mode === 'partmove') {
      var p = gesture.part;
      p.x = e.clientX - boardRect().left;
      p.y = e.clientY - boardRect().top;
      layoutPart(p);
      drawWires(); /* keep wires following the dragged part */
    }
  } else if (m === 'partmove') {
    var dx = e.clientX - gesture.startX, dy = e.clientY - gesture.startY;
    if (!gesture.moved && Math.sqrt(dx * dx + dy * dy) > TAP_MOVE) {
      gesture.moved = true;
      gesture.part.el.style.opacity = 0.35;
    }
    if (gesture.moved) {
      /* the part follows the finger live; finishPartMove clamps it on release */
      var p = gesture.part;
      p.x = e.clientX - boardRect().left;
      p.y = e.clientY - boardRect().top;
      layoutPart(p);
      drawWires(); /* keep wires following the dragged part */
    }
  }
}
function onUp(e) {
  /* Release any held button first (only if still in buttonpress mode) */
  if (gesture && gesture.mode === 'buttonpress') {
    releaseButton();
  }

  if (!gesture) return;
  var m = gesture.mode;
  /* A tap highlights the chip. Two forms: barely any finger travel, or still over the tray
     when released - both mean "pick this up" rather than "place it". */
  var overTray = e.clientY >= boardRect().bottom;
  if (gesture.chipType && (travelPx(e, gesture) < TAP_MOVE || overTray)) {
    if (gesture.ghost) gesture.ghost.remove();
    layerGhost.innerHTML = '';
    var type = gesture.chipType;
    gesture = null;
    setSelected(type);
    return;
  }
  if (m === 'wire') finishWire(e);
  else if (m === 'relocate') relocateFinish(e);
  else if (m === 'tapplace') { finishTapPlace(e); return; }
  else if (m === 'chip') finishChip(e);
  else if (m === 'partmove') finishPartMove(e);
}

/* ---------------- save / load (offline persistence) ---------------- */
function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      v: 2,
      sandbox: sandbox,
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
  if (!s || s.v !== 2 || !Array.isArray(s.parts)) return false;
  
  /* Load sandbox flag from save if present */
  if (typeof s.sandbox === 'boolean') {
    sandbox = s.sandbox;
  }
  var maxId = 0;
  s.parts.forEach(function (pd) {
    if (!PART_GEOM[pd.type]) return;
    var pos = clampPart(pd.type, pd.x || 0, pd.y || 0);
    createPart(pd.type, pos.x, pos.y, pd.closed, pd.id);
    if (pd.id > maxId) maxId = pd.id;
  });
  pidSeq = Math.max(pidSeq, maxId + 1);
  if (s.inv && typeof s.inv === 'object') {
    var totals = effectiveTotals();
    Object.keys(totals).forEach(function (k) {
      var v = s.inv[k];
      /* Wire can be Infinity or a finite number */
      if (k === 'wire') {
        inv.wire = (typeof v === 'number' && v >= 0) ? v : totals.wire;
      } else {
        /* In sandbox, grant unlimited; in puzzle mode, clamp to ladder limits */
        if (sandbox) {
          inv[k] = Infinity;
        } else {
          inv[k] = (typeof v === 'number' && v >= 0 && v <= totals[k]) ? v : totals[k];
        }
      }
    });
  }
  wires = Array.isArray(s.wires) ? s.wires.filter(function (w) {
    return w && w.a && w.b && partById(w.a.p) && partById(w.b.p);
  }).map(function (w) { return { a: w.a, b: w.b }; }) : [];
  drawWires();
  Object.keys(TOTAL_INV).forEach(function (k) { updateBadge(k); });
  return true;
}

/* ---------------- restart ---------------- */
function restart() {
  if (shortRemovalTimer) { clearTimeout(shortRemovalTimer); shortRemovalTimer = null; }
  parts.slice().forEach(function (p) { destroyPart(p); });
  wires = [];
  clearSelection();
  releaseButton(); /* ensure any held button is released on restart */
  resetInventory(); /* refill based on current mode */
  drawWires();
  refreshLights();
  save();
}

/* ---------------- mode toggle ---------------- */
function toggleMode() {
  /* Save current board into outgoing slot before switching */
  save();
  
  sandbox = !sandbox;
  localStorage.setItem(MODE_KEY, JSON.stringify({ sandbox: sandbox }));
  
  /* Load incoming slot (blank for now; puzzle mode will use ladder progress) */
  parts.slice().forEach(function (p) { destroyPart(p); });
  wires = [];
  clearSelection();
  releaseButton();
  resetInventory();
  drawWires();
  refreshLights();
  
  /* Update toggle button appearance */
  var modeBtn = el('mode-toggle');
  if (modeBtn) {
    modeBtn.textContent = sandbox ? '\u267E' : '\u2191'; /* ∞ for sandbox, ↑ for puzzle/ladder */
  }
  
  save();
}

/* ---------------- init ---------------- */
function init() {
  /* Load persistent sandbox flag (default ON per owner instruction) */
  try {
    var modeRaw = localStorage.getItem(MODE_KEY);
    if (modeRaw) {
      var modeData = JSON.parse(modeRaw);
      if (typeof modeData.sandbox === 'boolean') {
        sandbox = modeData.sandbox;
      }
    }
  } catch (err) {}
  
  boardEl = el('board'); trayEl = el('tray'); restartBtn = el('restart');
  var modeToggle = document.createElement('button');
  modeToggle.id = 'mode-toggle';
  modeToggle.type = 'button';
  modeToggle.setAttribute('aria-label', 'Toggle sandbox/puzzle mode');
  modeToggle.textContent = sandbox ? '\u267E' : '\u2191'; /* ∞ for sandbox, ↑ for puzzle/ladder */
  document.body.appendChild(modeToggle);
  modeToggle.addEventListener('click', toggleMode);
  var wiresSvg = el('wires');
  layerWires = document.createElementNS(NS, 'g');
  layerGhost = document.createElementNS(NS, 'g');
  wiresSvg.appendChild(layerWires);
  wiresSvg.appendChild(layerGhost);

  buildTray();
  var ok = load();
  if (!ok) {
    resetInventory(); /* ensure inventory matches current mode on first launch */
    save(); /* fresh start: persist initial state */
  }
  refreshLights();

  boardEl.addEventListener('pointerdown', onBoardDown);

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