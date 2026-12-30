'use strict';
/* Émupro pour iPhone. Les boutons à l'écran : dessin, placement (debout ou couché) et doigts. */
var Manette = (function () {
  /* numéros des boutons du moteur (libretro) :
     0 B, 1 Y, 2 select, 3 start, 4 haut, 5 bas, 6 gauche, 7 droite, 8 A, 9 X, 10 L, 11 R, 12 L2, 13 R2, 14 L3, 15 R3,
     16 à 19 bâton gauche (droite, gauche, bas, haut), 20 à 23 bâton droit (droite, gauche, bas, haut) */
  var CROIX = [[4], [5], [6], [7]];
  var SYMB = {
    tri: '<svg viewBox="0 0 24 24"><path d="M12 5 20 19H4z"/></svg>', rond: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.500"/></svg>',
    croix: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>', carre: '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14"/></svg>'
  };
  /* d : boutons de droite [nom, numéros, x, y, rayon] dans un carré de 100 ; g, r : épaules ; s : rangée du bas */
  var M = {
    deux: { d: [['B', [0], 27, 63, 22], ['A', [8], 74, 37, 22]], s: [['SELECT', [2]], ['START', [3]]] },
    gba: { d: [['B', [0], 27, 63, 22], ['A', [8], 74, 37, 22]], g: [['L', [10]]], r: [['R', [11]]], s: [['SELECT', [2]], ['START', [3]]] },
    snes: { d: [['X', [9], 50, 18, 18], ['Y', [1], 18, 50, 18], ['A', [8], 82, 50, 18], ['B', [0], 50, 82, 18]], g: [['L', [10]]], r: [['R', [11]]], s: [['SELECT', [2]], ['START', [3]]] },
    psx: { d: [['tri', [9], 50, 18, 18], ['carre', [1], 18, 50, 18], ['rond', [8], 82, 50, 18], ['croix', [0], 50, 82, 18]], g: [['L1', [10]], ['L2', [12]]], r: [['R2', [13]], ['R1', [11]]], s: [['SELECT', [2]], ['START', [3]]] },
    md: { d: [['X', [10], 17, 36, 14], ['Y', [9], 50, 26, 14], ['Z', [11], 83, 18, 14], ['A', [1], 17, 78, 16.5], ['B', [0], 50, 66, 16.5], ['C', [8], 83, 56, 16.5]], s: [['MODE', [2]], ['START', [3]]] },
    sat: { d: [['X', [9], 17, 36, 14], ['Y', [10], 50, 26, 14], ['Z', [11], 83, 18, 14], ['A', [1], 17, 78, 16.5], ['B', [0], 50, 66, 16.5], ['C', [8], 83, 56, 16.5]], g: [['L', [12]]], r: [['R', [13]]], s: [null, ['START', [3]]] },
    sms: { d: [['1', [0], 27, 60, 22], ['2', [8], 74, 40, 22]], s: [null, ['PAUSE', [3]]] },
    gg: { d: [['1', [0], 27, 60, 22], ['2', [8], 74, 40, 22]], s: [null, ['START', [3]]] },
    n64: { d: [['C▲', [23], 68, 13, 12], ['C◀', [21], 45, 35, 12], ['C▶', [20], 88, 35, 12], ['C▼', [22], 68, 57, 12], ['B', [1], 20, 58, 14], ['A', [0], 42, 85, 14]], g: [['L', [10]], ['Z', [12]]], r: [['R', [11]]], s: [['bascule', []], ['START', [3]]], baton: true },
    vb: { d: [['▲', [12, 19], 33, 11, 11], ['◀', [13, 17], 11, 33, 11], ['▶', [15, 16], 55, 33, 11], ['▼', [14, 18], 33, 55, 11], ['B', [0], 48, 84, 14], ['A', [8], 84, 66, 14]], g: [['L', [10]]], r: [['R', [11]]], s: [['SELECT', [2]], ['START', [3]]] }
  };
  var pad, zones, def, envoie, cibles = [], croix = null, baton = null, modeBaton = false, presses = {}, doigts = {}, couleur = '#ff8a1f';

  function div(cl, html) { var e = document.createElement('div'); e.className = cl; if (html) e.innerHTML = html; return e; }
  function pose(e, x, y, w, h) { e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.width = w + 'px'; e.style.height = h + 'px'; }

  function prepare(boite, sorte, c, suite) {
    pad = boite; def = M[sorte] || M.deux; couleur = c; envoie = suite; modeBaton = !!def.baton;
    pad.style.setProperty('--c', c);
    ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (n) { pad.addEventListener(n, touche, { passive: false }); });
    /* à la souris (pour essayer sur un ordi) */
    var tient = false;
    pad.addEventListener('mousedown', function (e) { tient = true; souris(e); }); addEventListener('mousemove', function (e) { if (tient) souris(e); });
    addEventListener('mouseup', function () { if (tient) { tient = false; doigts = {}; calcule([]); } });
    function souris(e) { e.preventDefault(); calcule([{ identifier: 'souris', clientX: e.clientX, clientY: e.clientY }]); }
  }

  /* z : { L, H : l'écran ; h, b, g, d : bords à éviter ; y : bas de l'image (debout) ; couche } */
  function place(z) {
    pad.textContent = ''; cibles = []; croix = baton = null; doigts = {}; calcule([]);
    var six = def === M.md || def === M.sat || def === M.n64 || def === M.vb, ep = def.g || def.r, dp, cl, xg, xd, ym, yb, ye;
    if (z.couche) {
      var haut = 54, bas = z.H - z.b - 46, place1 = bas - (haut + (ep ? 46 : 0)) - 8, cote = Math.max(z.g - 12, z.d - 12, 10);      // à côté de l'encoche
      dp = Math.max(112, Math.min(172, place1, z.H * .42)); cl = Math.max(118, Math.min(six ? 196 : 176, place1, z.H * (six ? .52 : .47)));
      xg = cote + 4; xd = z.L - cote - 4 - cl; ye = haut; ym = bas - Math.max(dp, cl) / 2 - 2; yb = bas + 4;
    } else {
      var hp = z.H - z.b - z.y, lib = hp - (ep ? 50 : 0) - 46 - 26, u = Math.min(z.L, 520);
      dp = Math.max(104, Math.min(u * .4, 184, lib)); cl = Math.max(110, Math.min(u * (six ? .48 : .43), six ? 214 : 190, lib));
      xg = Math.max(z.g, 14) + (z.L - u) / 4; xd = z.L - Math.max(z.d, 12) - (z.L - u) / 4 - cl;
      var gm = Math.max(dp, cl), jeu = Math.max(0, lib - gm);
      ye = z.y + 12 + Math.min(jeu * .25, 26); ym = z.y + (ep ? 62 : 12) + jeu * .5 + gm / 2; yb = Math.min(ym + gm / 2 + 14 + jeu * .2, z.H - z.b - 44);
    }
    /* les zones qui prennent les doigts : le reste de l'écran va au jeu (l'écran tactile du DS) */
    if (z.couche) { zone(0, 0, xg + dp + 34, z.H); zone(xd - 34, 0, z.L - xd + 34, z.H); }
    else zone(0, z.y, z.L, z.H - z.y);

    if (modeBaton) {
      var b = div('baton', '<i></i>'); pose(b, xg, ym - dp / 2, dp, dp); pad.appendChild(b);
      baton = { e: b, x: xg + dp / 2, y: ym, r: dp / 2 };
    } else {
      var e = div('croix', '<svg viewBox="0 0 100 100"><path class="fond" d="M36 8q0-6 6-6h16q6 0 6 6v28h28q6 0 6 6v16q0 6-6 6H64v28q0 6-6 6H42q-6 0-6-6V64H8q-6 0-6-6V42q0-6 6-6h28z"/><path data-i="0" d="M50 12l9 13H41z"/><path data-i="1" d="M50 88l9-13H41z"/><path data-i="2" d="M12 50l13-9v18z"/><path data-i="3" d="M88 50l-13-9v18z"/></svg>');
      pose(e, xg, ym - dp / 2, dp, dp); pad.appendChild(e);
      croix = { e: e, f: [].slice.call(e.querySelectorAll('[data-i]')), x: xg + dp / 2, y: ym, r: dp / 2 };
    }
    def.d.forEach(function (t) {
      var r = t[4] / 100 * cl, x = xd + t[2] / 100 * cl, y = ym - cl / 2 + t[3] / 100 * cl, e = div('bt', SYMB[t[0]] || '');
      if (!SYMB[t[0]]) e.textContent = t[0];
      e.style.fontSize = Math.round(r * (t[0].length > 1 ? .62 : .86)) + 'px'; pose(e, x - r, y - r, 2 * r, 2 * r); pad.appendChild(e);
      cibles.push({ e: e, ids: t[1], x: x, y: y, r: r });
    });
    function pilule(t, x, y, w, h, cl2) {
      var e = div('pil ' + (cl2 || '')); e.textContent = t[0] === 'bascule' ? (modeBaton ? 'CROIX' : 'BÂTON') : t[0]; pose(e, x, y, w, h); pad.appendChild(e);
      cibles.push({ e: e, ids: t[1], x: x + w / 2, y: y + h / 2, w: w / 2 + 5, h: h / 2 + 5, bascule: t[0] === 'bascule' });
    }
    var le = z.couche ? 58 : 66;
    (def.g || []).forEach(function (t, i) { pilule(t, xg + i * (le + 8), ye, le, 38, 'ep'); });
    (def.r || []).forEach(function (t, i, a) { pilule(t, xd + cl - (a.length - i) * (le + 8) + 8, ye, le, 38, 'ep'); });
    if (def.s[0]) pilule(def.s[0], z.couche ? xg + dp / 2 - 40 : z.L / 2 - 88, yb, 80, 34);
    if (def.s[1]) pilule(def.s[1], z.couche ? xd + cl / 2 - 40 : def.s[0] ? z.L / 2 + 8 : z.L / 2 - 40, yb, 80, 34);
  }
  function zone(x, y, w, h) { var e = div('zone'); pose(e, x, y, w, h); pad.appendChild(e); }
  function besoin(L) {   // la hauteur minimum pour les boutons, debout
    var six = def === M.md || def === M.sat || def === M.n64 || def === M.vb, u = Math.min(L, 520);
    return Math.min(u * (six ? .46 : .41), 200) + (def.g || def.r ? 50 : 0) + 46 + 34;
  }

  function touche(e) {
    e.preventDefault();
    var l = []; for (var i = 0; i < e.touches.length; i++) if (pad.contains(e.touches[i].target)) l.push(e.touches[i]);
    calcule(l);
  }
  function calcule(l) {
    var p = {}, restent = {}, fleches = [0, 0, 0, 0], bat = null, i;
    l.forEach(function (t) {
      var x = t.clientX, y = t.clientY, d = doigts[t.identifier];
      if (!d) {
        if (croix && Math.abs(x - croix.x) < croix.r * 1.3 && Math.abs(y - croix.y) < croix.r * 1.3) d = { sorte: 'croix' };
        else if (baton && Math.hypot(x - baton.x, y - baton.y) < baton.r * 1.35) d = { sorte: 'baton' };
        else d = { sorte: 'bt', bascule: true };
      }
      restent[t.identifier] = d;
      if (d.sorte === 'croix' && croix) {
        var dx = x - croix.x, dy = y - croix.y, m = Math.hypot(dx, dy);
        if (m > croix.r * .16) {
          var a = Math.abs(Math.atan2(dy, dx)) * 180 / Math.PI, v = Math.abs(90 - a);    // v : 0 à la verticale, 90 à l'horizontale
          if (v > 28) fleches[dx > 0 ? 3 : 2] = 1;
          if (v < 62) fleches[dy > 0 ? 1 : 0] = 1;
        }
      } else if (d.sorte === 'baton' && baton) {
        var bx = (x - baton.x) / (baton.r * .72), by = (y - baton.y) / (baton.r * .72), n = Math.hypot(bx, by); if (n > 1) { bx /= n; by /= n; }
        bat = [bx, by];
      } else {
        var pres = null, dist = 1e9, trouve = false;
        cibles.forEach(function (c) {
          if (c.w) { if (Math.abs(x - c.x) < c.w && Math.abs(y - c.y) < c.h) { trouve = true; if (c.bascule) { if (d.bascule) setTimeout(basculer, 0); } else appuie(c); } return; }
          var q = Math.hypot(x - c.x, y - c.y) / c.r; if (q < dist) { dist = q; pres = c; }
          if (q < 1.22) { trouve = true; appuie(c); }
        });
        if (!trouve && pres && dist < 1.75) appuie(pres);
        d.bascule = false;
      }
    });
    function appuie(c) { c.on = true; c.ids.forEach(function (k) { p[k] = k > 15 ? 0x7fff : 1; }); }
    if (croix) for (i = 0; i < 4; i++) { if (fleches[i]) p[CROIX[i][0]] = 1; croix.f[i].classList.toggle('on', !!fleches[i]); }
    if (baton) {
      var X = bat ? bat[0] : 0, Y = bat ? bat[1] : 0;
      p[16] = Math.round(Math.max(0, X) * 0x7fff); p[17] = Math.round(Math.max(0, -X) * 0x7fff); p[18] = Math.round(Math.max(0, Y) * 0x7fff); p[19] = Math.round(Math.max(0, -Y) * 0x7fff);
      baton.e.firstChild.style.transform = 'translate(' + X * baton.r * .55 + 'px,' + Y * baton.r * .55 + 'px)'; baton.e.classList.toggle('on', !!bat);
    }
    cibles.forEach(function (c) { c.e.classList.toggle('on', !!c.on); c.on = false; });
    doigts = restent;
    var neuf = false;
    for (i = 0; i < 24; i++) { var v0 = presses[i] || 0, v1 = p[i] || 0; if (v0 !== v1) { if (v1 && !v0) neuf = true; envoie && envoie(i, v1); } }
    presses = p;
    if (neuf && navigator.vibrate) try { navigator.vibrate(8); } catch (x) {}
  }
  function basculer() { modeBaton = !modeBaton; if (Manette.replace) Manette.replace(); }
  return { prepare: prepare, place: place, besoin: besoin, lache: function () { doigts = {}; calcule([]); }, replace: null };
})();
