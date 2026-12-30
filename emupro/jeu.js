'use strict';
/* Émupro pour iPhone. Le joueur : part un jeu avec EmulatorJS (https://github.com/EmulatorJS/EmulatorJS, GPL-3.0),
   avec les boutons, le menu et les sauvegardes d'Émupro. */
var Joueur = (function () {
  var $ = function (s) { return document.querySelector(s); };
  var ctx = null, jeu = null, C = null, ejs = null, pret = false, sortie = false, pause = false, rapide = false, muet = false, ratio = 4 / 3, verrou = null, dernier = 0, gros = false, charge = null;
  var VERSION_MOTEUR = '4.2.3';

  function repars() { try { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
  /* iPhone : le son doit être débloqué pendant un toucher. On garde ce contexte et le moteur s'en sert. */
  function son() {
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';   // le bouton silencieux ne coupe pas le jeu
      if (!ctx) {
        var A = window.AudioContext || window.webkitAudioContext; ctx = new A();
        window.AudioContext = window.webkitAudioContext = function () { return ctx; };
        ctx.onstatechange = function () { if (ctx.state !== 'running' && pret && !pause && !sortie) setTimeout(coupure, 400); };
      }
      if (ctx.state !== 'running') repars();
      var s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0);
    } catch (e) { console.warn(e); }
  }

  /* Le moteur attend après le son : si l'iPhone le coupe (appel, écran verrouillé), le jeu gèle.
     On met donc le jeu en pause, et on vérifie que le son avance pour vrai avant de repartir. */
  function coupure() { if (ctx.state !== 'running' && pret && !pause && !sortie && !document.hidden) menu(); }
  async function reveilSon() {
    if (!ctx) return true;
    for (var i = 0; i < 6; i++) {
      try { if (i === 3) await Promise.race([ctx.suspend(), attends(300)]); if (ctx.state !== 'running') repars(); } catch (e) {}
      var t = ctx.currentTime; await attends(i ? 220 : 60);
      if (ctx.state === 'running' && ctx.currentTime > t) return true;
    }
    return false;
  }

  /* En mode économie d'énergie, Safari dessine 30 images par seconde au lieu de 60 : le jeu irait deux fois moins vite.
     Dans ce cas, c'est une minuterie qui fait avancer le jeu (le son garde la bonne vitesse). */
  var vraiRaf = window.requestAnimationFrame.bind(window), lent = false;
  window.requestAnimationFrame = function (f) { return lent ? setTimeout(function () { f(performance.now()); }, 4) : vraiRaf(f); };
  function mesure() { var n = 0, t0 = 0; vraiRaf(function f(t) { if (!n++) t0 = t; if (n < 16) return vraiRaf(f); lent = (n - 1) / (t - t0) * 1000 < 40; }); }

  /* ---------- le moteur ---------- */
  function moteur() {
    if (!charge) charge = (async function () {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'moteur/emulator.css'; document.head.insertBefore(l, document.head.firstChild);
      for (var f of ['emulator.js', 'storage.js', 'gamepad.js', 'GameManager.js', 'compression.js']) if (f !== 'compression.js' || !window.EJS_COMPRESSION) await script('moteur/src/' + f);
      var E = window.EmulatorJS.prototype, dl = E.downloadFile;
      E.checkStarted = function () {};       // le son est déjà débloqué
      E.setupDisksMenu = function () { this.disksMenu = document.createElement('div'); this.disksMenu.style.display = 'none'; this.handleDisksResize = function () {}; this.changeDiskOption = function () {}; };   // Émupro a son propre menu
      E.checkForUpdates = function () {};
      E.downloadFile = function (p, prog, sans, o) {
        if (typeof p === 'string' && /^https?:/.test(p)) return Promise.resolve(-1);    // rien ne vient d'ailleurs
        var coeur = typeof p === 'string' && /^cores\/.*\.data$/.test(p);
        return dl.call(this, p, coeur ? function (s) { etape('Téléchargement du ' + C.n + '…' + s, parseInt(s, 10)); } : prog, sans, o);
      };
      E.startGameError = function (m) { this.failedToStart = true; erreur(m); };
      var ig = E.initGameCore;
      E.initGameCore = function (js, wasm, fil) { try { if (SAFARI) wasm = allonge(wasm); } catch (e) { console.warn(e); } return ig.call(this, js, wasm, fil); };
      E.downloadRom = ecrireJeu;
      E.downloadBios = E.downloadGameParent = E.downloadGamePatch = E.downloadStartState = function () { return Promise.resolve(); };
    })().catch(function (e) { charge = null; throw e; });
    return charge;
  }

  /* Safari recompile en arrière-plan les fonctions qui tournent beaucoup. Pour certaines grosses fonctions (le processeur
     du 32X, par exemple), ce travail mange des gigaoctets et l'iPhone ferme la page. Safari ne touche pas aux fonctions de
     plus de 100 000 octets : on allonge donc les grosses avec du vide qui ne s'exécute jamais. Ça se fait dans la mémoire,
     au départ du jeu ; les fichiers des moteurs restent ceux d'EmulatorJS. */
  function allonge(b) {
    var p = 8, morceaux = [], fin = 0;
    function leb() { var r = 0, m = 1, x; do { x = b[p++]; r += (x & 127) * m; m *= 128; } while (x & 128); return r; }
    function code(n) { var o = []; do { var x = n % 128; n = Math.floor(n / 128); o.push(n ? x | 128 : x); } while (n); return new Uint8Array(o); }
    function garde(a, z) { if (z > a) morceaux.push(b.subarray(a, z)); }
    while (p < b.length) {
      var debut = p, id = b[p++], t = leb(), corps = p;
      if (id !== 10) { p = corps + t; continue; }
      var nb = leb(), dedans = [code(nb)], total = dedans[0].length, touche = 0;
      for (var i = 0; i < nb; i++) {
        var d = p, l = leb(), c = p;
        if (l < GROSSE || l > LIMITE) { p = c + l; dedans.push(b.subarray(d, p)); total += p - d; continue; }
        for (var n = leb(); n > 0; n--) { leb(); p++; }                       // les variables de la fonction
        var vide = new Uint8Array(LIMITE + 16 - l + 5).fill(1); vide.set([2, 0x40, 0x0c, 0]); vide[vide.length - 1] = 0x0b;   // bloc, saute au bout, rien, fin
        var e = code(l + vide.length);
        dedans.push(e, b.subarray(c, p), vide, b.subarray(p, c + l)); total += e.length + l + vide.length; p = c + l; touche++;
      }
      if (!touche) return b;
      garde(fin, debut); morceaux.push(new Uint8Array([10]), code(total)); morceaux = morceaux.concat(dedans); fin = p;
    }
    garde(fin, b.length);
    var o = new Uint8Array(morceaux.reduce(function (s, m) { return s + m.length; }, 0)), q = 0;
    morceaux.forEach(function (m) { o.set(m, q); q += m.length; });
    return o;
  }
  var GROSSE = 4000, LIMITE = 100000, SAFARI = /^((?!chrome|android).)*applewebkit/i.test(navigator.userAgent);

  /* Le jeu passe de la mémoire du téléphone au moteur par morceaux de 4 Mo. Les gros disques ne sont pas chargés :
     le moteur lit au fur et à mesure, bloc par bloc, dans le fichier gardé par le téléphone. */
  var lus = [];
  async function ecrireJeu() {
    var FS = this.gameManager.FS, fait = 0, total = jeu.fich.reduce(function (s, f) { return s + (f.b ? 0 : f.t); }, 0);
    etape('Chargement du jeu…', 0); lus = [];
    for (var i = 0; i < jeu.fich.length; i++) {
      var f = jeu.fich[i], nom = '/' + (i === 0 ? jeu.id + '.' + (ext(f.n) || 'bin') : f.n), dos = nom.slice(1).split('/').slice(0, -1);
      if (dos.length) try { FS.mkdir('/' + dos[0]); } catch (e) {}
      FS.writeFile(nom, new Uint8Array(0));
      if (i === 0) this.fileName = nom.slice(1);
      if (f.b && await enDirect(FS, nom, f, i)) continue;
      FS.truncate(nom, f.t);
      var s = FS.open(nom, 'r+');
      for (var m = 0, p = 0; m < f.m; m++) {
        var d = await lire('fichiers', [jeu.id, i, m]); if (!d) throw new Error('perdu');
        if (estBlob(d)) d = await d.arrayBuffer();
        var u = new Uint8Array(d); FS.write(s, u, 0, u.length, p); p += u.length; fait += u.length;
        if (total > 2e7) etape('Chargement du jeu… ' + Math.floor(fait / total * 100) + ' %', fait / total * 100);
      }
      FS.close(s);
    }
    var r = biosDe(jeu.cons), mis = [];
    if (r) for (var b of (await tous('bios'))) if (r.test(b.n)) { FS.writeFile('/' + b.n, new Uint8Array(b.d)); mis.push(b); }
    /* le moteur veut le BIOS de la région du disque : s'il manque, on lui donne celui qu'on a */
    if (/^bios_CD_/.test((mis[0] || {}).n)) ['U', 'E', 'J'].forEach(function (x) { var n = 'bios_CD_' + x + '.bin'; if (!mis.some(function (b) { return b.n === n; })) FS.writeFile('/' + n, new Uint8Array(mis[0].d)); });
  }
  /* un fichier du moteur qui se lit dans les pièces gardées par le téléphone, avec 32 blocs de 256 Ko en mémoire */
  var BLOC = 262144, TAMPON = new Uint8Array([1]);
  function lisTout(b, lg) {      // tout de suite, sans attendre : le moteur ne peut pas attendre une réponse
    var a = URL.createObjectURL(new Blob([TAMPON, b])), x = new XMLHttpRequest();      // un premier octet neutre, pour que le texte ne soit jamais pris pour de l'UTF-16
    try { x.open('GET', a, false); x.overrideMimeType('text/plain; charset=x-user-defined'); x.send(); } finally { URL.revokeObjectURL(a); }
    var s = x.responseText, u = new Uint8Array(Math.max(0, s.length - 1)); for (var i = 0; i < u.length; i++) u[i] = s.charCodeAt(i + 1);
    if (u.length !== lg) throw new Error('lecture');
    return u;
  }
  async function pieces(f, i) { var l = []; for (var m = 0; m < f.m; m++) { var d = await lire('fichiers', [jeu.id, i, m]); if (!estBlob(d)) throw new Error('perdu'); l.push(d); } return l; }
  async function enDirect(FS, nom, f, i) {
    try {
      var o = { f: f, i: i, p: await pieces(f, i), blocs: new Map() }, fin = o.p[o.p.length - 1], tf = f.t - (o.p.length - 1) * f.b, t = Math.min(4096, tf);
      if (fin.size !== tf) return false;
      var a = lisTout(fin.slice(tf - t, tf), t), b = new Uint8Array(await fin.slice(tf - t, tf).arrayBuffer());
      for (var k = 0; k < t; k++) if (a[k] !== b[k]) return false;
      var n = FS.lookupPath(nom).node, ops = {}; for (var c in n.stream_ops) ops[c] = n.stream_ops[c];
      ops.read = function (flux, tas, ou, lg, pos) {
        if (pos >= f.t) return 0;
        lg = Math.min(lg, f.t - pos);
        for (var fait = 0; fait < lg;) { var q = pos + fait, u = bloc(o, Math.floor(q / BLOC)), d = q % BLOC, c = Math.min(lg - fait, u.length - d); tas.set(u.subarray(d, d + c), ou + fait); fait += c; }
        return lg;
      };
      ops.write = function () { throw new FS.ErrnoError(63); };
      n.stream_ops = ops; n.usedBytes = f.t; lus.push(o);
      return true;
    } catch (e) { console.warn(e); return false; }
  }
  function bloc(o, k) {
    var u = o.blocs.get(k); if (u) { o.blocs.delete(k); o.blocs.set(k, u); return u; }
    var a = k * BLOC, m = Math.floor(a / o.f.b), d = a - m * o.f.b, lg = Math.min(BLOC, o.f.t - a);    // une pièce compte un nombre entier de blocs
    try { u = lisTout(o.p[m].slice(d, d + lg), lg); }
    catch (e) { o.casse = true; console.warn(e); return new Uint8Array(lg); }
    o.blocs.set(k, u); if (o.blocs.size > 32) o.blocs.delete(o.blocs.keys().next().value);
    return u;
  }
  /* la mémoire a été rebranchée : le moteur doit rouvrir la base de ses sauvegardes */
  quandRebranche.push(function () { try { ejs.gameManager.FS.filesystems.IDBFS.dbs = {}; } catch (e) {} });
  /* après une pause, l'iPhone peut avoir fermé les fichiers : on les rouvre avant de repartir */
  async function rouvre() {
    for (var o of lus) { try { var l0 = Math.min(16, o.f.t); lisTout(o.p[0].slice(0, l0), l0); if (!o.casse) continue; } catch (e) {} try { o.p = await pieces(o.f, o.i); o.casse = false; } catch (e) { console.warn(e); } }
  }

  /* ---------- l'écran d'attente ---------- */
  function etape(s, pct) { $('#j-etape').textContent = s; var b = $('#j-prog'); b.hidden = !(pct >= 0); b.firstElementChild.style.width = Math.min(100, pct || 0) + '%'; }
  function erreur(m) {
    if (sortie) return;
    console.warn('Émupro :', m); pret = false; clearInterval(garde); try { ejs.gameManager.toggleMainLoop(0); } catch (e) {}
    if (!$('#feuille').hidden) Biblio.ferme();
    $('#attente').hidden = false; $('#attente').classList.add('rate');
    etape(/network|download|reseau|fetch|load failed/i.test(m) && !navigator.onLine ? 'Pas d’internet. La première fois qu’on joue à une console, son moteur se télécharge (1 Mo).'
      : /network|download|reseau/i.test(m) ? 'Le moteur du ' + C.n + ' ne s’est pas téléchargé. Réessaie dans un moment.'
      : m === 'plante' ? 'Le jeu a planté.' + (C.cs2 ? ' Il y a un deuxième moteur pour cette console : essaie-le.' : '')
      : /perdu/.test(m) ? 'Il manque un morceau du jeu dans ton iPhone. Enlève-le, puis ajoute-le encore.'
      : 'Ce jeu ne part pas. Le fichier est peut-être brisé, ou c’est un jeu d’une autre console.', -1);
    $('#j-touche').hidden = true; $('#j-rate').hidden = false; $('#j-autre').hidden = !C.cs2 || /network|download|reseau|perdu/i.test(m);
  }
  var garde;
  function autreMoteur() { jeu.cs = (jeu.cs || C.cs) === C.cs ? C.cs2 : C.cs; ecrire('jeux', jeu.id, jeu).then(function () { try { sessionStorage.setItem('ouvre', jeu.id); } catch (e) {} quitte(); }); }

  /* ---------- jouer ---------- */
  async function joue(j, reprend) {
    if (jeu) return; jeu = j; C = cons(j.cons); sortie = false; pret = false;
    document.documentElement.classList.add('en-jeu'); $('#toast').hidden = true;
    $('#joueur').hidden = false; $('#joueur').style.setProperty('--c', C.c); $('#j-titre').textContent = j.titre;
    $('#attente').hidden = false; $('#attente').classList.remove('rate'); $('#j-rate').hidden = $('#j-autre').hidden = $('#j-touche').hidden = true;
    var im = $('#j-img'); im.hidden = !j.img; if (j.img) im.src = URL.createObjectURL(new Blob([j.img], { type: 'image/jpeg' }));
    $('#j-nom').textContent = j.titre; etape('Un instant…', -1);
    Manette.prepare($('#pad'), C.m, C.c, function (n, v) { if (pret && ejs) ejs.gameManager.simulateInput(0, n, v); });
    Manette.replace = place; place();
    try {
      await moteur();
      ejs = new window.EmulatorJS('#ecran', {
        gameUrl: 'jeu', dataPath: 'moteur/', system: moteurDe(j), gameName: j.id, color: '#ff8a1f', backgroundColor: '#000', startOnLoad: true, volume: 1,
        disableDatabases: true, threads: false, noAutoFocus: false, defaultOptions: OPTIONS[C.k] || {},
        VirtualGamepadSettings: [{ type: 'button', text: '', id: 'x', location: 'center', input_value: 3 }]
      });
      window.EJS_emulator = ejs;
      ejs.on('start', function () { depart(reprend).catch(function (e) { erreur(String(e && e.message || e)); }); });
    } catch (e) { erreur(String(e && e.message || e)); }
  }
  /* réglages des moteurs. addr_error : sans ça, plusieurs jeux faits maison plantent ; webgl2 : le 2e moteur du N64 en a besoin */
  var OPTIONS = { nds: { melonds_touch_mode: 'Touch' }, n64: { webgl2Enabled: 'enabled' }, md: { genesis_plus_gx_addr_error: 'disabled' }, scd: { genesis_plus_gx_addr_error: 'disabled' } };
  function moteurDe(j) { return j.cs && (j.cs === C.cs || j.cs === C.cs2) ? j.cs : C.cs; }

  async function depart(reprend) {
    if (sortie) return;
    var g = ejs.gameManager, etat = reprend ? await lire('etats', [jeu.id, 'auto']) : null, t0 = Date.now();
    if (etat && etat.v && etat.v.split(' ')[0] !== moteurDe(jeu)) etat = null;     // sauvée avec l'autre moteur
    /* on attend que le jeu roule vraiment avant de remettre la partie */
    var but = etat ? 40 : 3, touche = $('#j-touche');
    while (g.getFrameNum() < but) {
      if (sortie || $('#attente').classList.contains('rate')) return;
      if (ctx && ctx.state !== 'running') { if (touche.hidden && Date.now() - t0 > 900) { etape('C’est prêt.', -1); touche.hidden = false; } }
      else { touche.hidden = true; if (Date.now() - t0 > 20000) return erreur('aucune image'); }
      if (!touche.hidden) t0 = Date.now();
      await attends(30);
    }
    touche.hidden = true;
    if (etat) { try { g.loadState(new Uint8Array(etat.d)); } catch (e) { console.warn(e); } await attends(120); }
    pret = true; dernier = Date.now(); jeu.joue = Date.now(); ecrire('jeux', jeu.id, jeu).catch(function () {});
    ejs.setVolume(muet ? 0 : 1);
    ejs.gamepad.on('buttondown', function () { $('#joueur').classList.add('manette'); place(); });
    veille(); suivre(); $('#attente').hidden = true; place();
    if (document.hidden) enPause(true);
    setTimeout(vitesse, 5000);
  }

  /* l'image peut changer de forme pendant le jeu ; on sauve aussi où on est rendu, au cas où le téléphone fermerait la page */
  function suivre() {
    garde = setInterval(function () {
      if (!pret || pause) return;
      if (lus.some(function (o) { return o.casse; })) rouvre();
      var r = ejs.gameManager.getVideoDimensions('aspect');
      if (r > .4 && r < 4 && Math.abs(r - ratio) > .01) { ratio = r; place(); }
      if (Date.now() - dernier > (gros ? 180000 : 60000)) { dernier = Date.now(); gardeEtat('auto'); }
    }, 700);
  }
  /* un jeu trop lourd pour le téléphone : on le dit, plutôt que de laisser croire à un bogue */
  function vitesse() {
    if (!pret || pause || rapide) return;
    var g = ejs.gameManager, n = g.getFrameNum(), t = performance.now();
    setTimeout(function () { if (!pret || pause || rapide || document.hidden) return; var v = (g.getFrameNum() - n) / (performance.now() - t) * 1000; if (v > 1 && v < 44) Biblio.toast('Ce jeu est lourd pour ton iPhone : il roule au ralenti.'); }, 4000);
  }
  async function veille() { try { if (navigator.wakeLock && !document.hidden) { verrou = await navigator.wakeLock.request('screen'); } } catch (e) {} }

  /* ---------- placer l'image et les boutons ---------- */
  function bords() { var s = getComputedStyle($('#bords')); return { h: parseFloat(s.paddingTop) || 0, d: parseFloat(s.paddingRight) || 0, b: parseFloat(s.paddingBottom) || 0, g: parseFloat(s.paddingLeft) || 0 }; }
  function place() {
    if (!jeu) return;
    var b = $('#joueur'), L = b.clientWidth, H = b.clientHeight, m = bords(), couche = L > H, e = $('#ecran'), sans = b.classList.contains('manette');
    b.classList.toggle('couche', couche);
    if (couche || sans) {
      var y0 = couche ? 0 : m.h + 46; e.style.cssText = 'left:0;top:' + y0 + 'px;width:' + L + 'px;height:' + (H - y0 - (couche ? 0 : m.b)) + 'px';
      if (!sans) Manette.place({ L: L, H: H, h: m.h, b: m.b, g: m.g, d: m.d, couche: true });
    } else {
      var haut = m.h + 46, h = Math.floor(Math.min(L / ratio, H - m.b - haut - Manette.besoin(L)));
      e.style.cssText = 'left:0;top:' + haut + 'px;width:' + L + 'px;height:' + h + 'px';
      Manette.place({ L: L, H: H, h: m.h, b: m.b, g: m.g, d: m.d, y: haut + h, couche: false });
    }
  }
  var tPlace; addEventListener('resize', function () { place(); clearTimeout(tPlace); tPlace = setTimeout(place, 300); });

  /* ---------- pause, menu, sauvegardes ---------- */
  async function enPause(oui) {
    if (!pret || pause === oui) return; pause = oui;
    if (oui) { Manette.lache(); ejs.pause(); if (ctx) ctx.suspend().catch(function () {}); return; }
    son();
    await rouvre();
    if (lus.some(function (o) { return o.casse; })) return relance();
    if (await reveilSon()) { if (!pause && pret) { ejs.play(); veille(); } }
    else if (!document.hidden && !sortie) relance();
  }
  /* le son ne repart plus : on garde la place et la page repart à neuf */
  function relance() { try { sessionStorage.setItem('ouvre', jeu.id); } catch (e) {} quitte(); }
  function gardeEtat(place) {
    if (!pret) return Promise.resolve(false);
    var u; try { if (!ejs.gameManager.supportsStates()) return Promise.resolve(false); u = ejs.gameManager.getState(); } catch (e) { return Promise.resolve(false); }
    gros = u.length > 4e6;       // N64, DS et PlayStation : plus lourd à écrire, donc moins souvent
    return ecrire('etats', [jeu.id, place], { t: Date.now(), d: u.buffer, v: moteurDe(jeu) + ' ' + VERSION_MOTEUR }).then(function () { return true; }, function (e) { console.warn(e); return false; });
  }
  function synchro() {   // la sauvegarde du jeu lui-même (la pile de la cartouche, la carte mémoire)
    return new Promise(function (ok) { try { ejs.gameManager.saveSaveFiles(); ejs.gameManager.FS.syncfs(false, function () { ok(true); }); } catch (e) { ok(false); } });
  }
  async function menu() {
    if (!pret || !$('#feuille').hidden) return; enPause(true); mesure();
    var B = Biblio, etat = await lire('etats', [jeu.id, 'main']).catch(function () { return null; }), g = ejs.gameManager, nd = 0; try { nd = g.getDiskCount(); } catch (e) {}
    var continuer = function () { B.ferme(); };
    B.feuille('Menu du jeu', [
      B.el('h2', { texte: jeu.titre }),
      B.el('div', { 'class': 'boutons' }, [
        B.bouton('Continuer', 'plein', continuer),
        B.bouton('Sauver ma place', 'doux', async function () { var ok = await gardeEtat('main'); continuer(); B.toast(ok ? 'Ta place est sauvée.' : 'Ce jeu ne permet pas de sauver sa place.'); }),
        etat ? B.bouton('Revenir à ma place (' + B.quand(etat.t) + ')', 'doux', function () { continuer(); g.loadState(new Uint8Array(etat.d)); }) : null,
        B.bouton(rapide ? 'Vitesse normale' : 'Vitesse rapide', 'doux', function () { rapide = !rapide; g.setFastForwardRatio(rapide ? 3 : 0); ejs.isFastForward = rapide; g.toggleFastForward(rapide ? 1 : 0); continuer(); }),
        B.bouton(muet ? 'Remettre le son' : 'Couper le son', 'doux', function () { muet = !muet; ejs.setVolume(muet ? 0 : 1); continuer(); }),
        nd > 1 ? B.bouton('Changer de disque (' + (g.getCurrentDisk() + 1) + ' sur ' + nd + ')', 'doux', function () { var n = (g.getCurrentDisk() + 1) % nd; g.setCurrentDisk(n); continuer(); B.toast('Disque ' + (n + 1)); }) : null,
        B.bouton('Recommencer le jeu', 'doux', function () { continuer(); g.restart(); }),
        B.bouton('Quitter', 'doux rouge', function () { quitte(); })
      ])
    ], function () { if (!sortie) enPause(false); });
  }
  async function quitte() {
    if (sortie) return; sortie = true;
    if (pret) {
      $('#attente').hidden = false; $('#j-rate').hidden = $('#j-autre').hidden = $('#j-touche').hidden = true; etape('Je sauve ta place…', -1);
      if (!pause) { pause = true; Manette.lache(); try { ejs.pause(); } catch (e) {} }
      await Promise.race([Promise.all([gardeEtat('auto'), synchro()]), attends(8000)]);
    }
    if (ejs) ejs.functions = {};
    location.replace(location.pathname);       // la page repart à neuf : toute la mémoire du jeu est rendue
  }
  $('#j-retour').addEventListener('click', quitte);
  $('#j-rate').addEventListener('click', quitte);
  $('#j-autre').addEventListener('click', autreMoteur);
  $('#j-touche').addEventListener('click', son);
  $('#j-menu').addEventListener('click', menu);
  document.addEventListener('visibilitychange', function () {
    if (!pret || sortie) return;
    if (document.hidden) { gardeEtat('auto'); synchro(); if (!pause) enPause(true); }
    else if ($('#feuille').hidden) { pause = false; menu(); }      // le retour passe par « Continuer » : le son se débloque avec un toucher
  });
  addEventListener('pagehide', function () { if (pret && !sortie) { gardeEtat('auto'); synchro(); } });
  /* un appel ou une autre app peut couper le son : le prochain toucher le remet */
  ['touchend', 'click'].forEach(function (n) { document.addEventListener(n, function () { if (ctx && pret && !pause && ctx.state !== 'running') repars(); }, true); });
  /* toucher l'écran remet les boutons après une manette Bluetooth */
  $('#joueur').addEventListener('touchstart', function (e) {
    if (this.classList.contains('manette') && !e.target.closest('button')) { this.classList.remove('manette'); place(); }
  }, { passive: true });
  /* L'écran tactile du DS : le moteur compte tous les doigts posés sur le téléphone, même ceux sur les boutons.
     On lui repasse seulement ceux qui sont sur l'image. */
  ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (n) {
    $('#ecran').addEventListener(n, function (e) {
      if (!e.isTrusted || !ejs || !ejs.canvas) return;
      e.stopPropagation(); if (e.cancelable) e.preventDefault();
      var toile = ejs.canvas, faux = new Event(n, { cancelable: true });
      function tri(l) { return [].slice.call(l).filter(function (t) { return $('#ecran').contains(t.target); }).map(function (t) { return { identifier: t.identifier, screenX: t.screenX, screenY: t.screenY, clientX: t.clientX, clientY: t.clientY, pageX: t.pageX, pageY: t.pageY }; }); }
      ['touches', 'changedTouches', 'targetTouches'].forEach(function (k) { Object.defineProperty(faux, k, { value: tri(e[k]) }); });
      toile.dispatchEvent(faux);
    }, { capture: true, passive: false });
  });
  /* pas de loupe, de zoom ni de sélection pendant le jeu */
  ['gesturestart', 'dblclick', 'contextmenu', 'selectstart'].forEach(function (n) { document.addEventListener(n, function (e) { if (jeu && $('#feuille').hidden) e.preventDefault(); }, { passive: false }); });
  addEventListener('error', function (e) {
    if (jeu && ejs && !sortie && ((window.WebAssembly && e.error instanceof WebAssembly.RuntimeError) || /RuntimeError|memory access|unreachable|call_indirect|out of memory/i.test(e.message || ''))) erreur('plante');
  });
  addEventListener('unhandledrejection', function (e) { if (jeu && !pret && !sortie && !(e.reason && /NotAllowed|Abort/.test(e.reason.name))) erreur(String(e.reason && e.reason.message || e.reason)); });

  return { son: son, joue: joue, mesure: mesure, etat: function () { return { jeu: jeu, ejs: ejs, pret: pret, pause: pause, ratio: ratio, ctx: ctx, lent: lent }; } };
})();
