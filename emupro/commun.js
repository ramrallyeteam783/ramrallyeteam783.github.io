'use strict';
/* Émupro pour iPhone. Les consoles, la mémoire du téléphone et la lecture des fichiers de jeux. */
var VERSION = '1.0';

/* k : clé, n : nom, s : nom court, c : couleur (les mêmes qu'Émupro sur le PC), cs : moteur (cs2 : l'autre, si le premier plante),
   w2 : version WebGL2 du moteur, m : manette, p : dépôt des pochettes de libretro, x : sortes de fichiers, disque : jeux sur disque */
var CONS = [
  { k: 'nes', n: 'NES', s: 'NES', c: '#e4554b', cs: 'fceumm', m: 'deux', p: 'Nintendo_-_Nintendo_Entertainment_System', x: ['nes', 'unf', 'unif'] },
  { k: 'snes', n: 'Super Nintendo', s: 'SNES', c: '#9b8cf0', cs: 'snes9x', m: 'snes', p: 'Nintendo_-_Super_Nintendo_Entertainment_System', x: ['smc', 'sfc', 'fig', 'swc', 'bs'] },
  { k: 'n64', n: 'Nintendo 64', s: 'N64', c: '#3fb06b', cs: 'mupen64plus_next', cs2: 'parallel_n64', w2: 1, m: 'n64', p: 'Nintendo_-_Nintendo_64', x: ['n64', 'z64', 'v64'] },
  { k: 'gb', n: 'Game Boy', s: 'GB', c: '#a9c46c', cs: 'gambatte', m: 'deux', p: 'Nintendo_-_Game_Boy', x: ['gb'] },
  { k: 'gbc', n: 'Game Boy Color', s: 'GBC', c: '#e7c33b', cs: 'gambatte', m: 'deux', p: 'Nintendo_-_Game_Boy_Color', x: ['gbc'] },
  { k: 'gba', n: 'Game Boy Advance', s: 'GBA', c: '#7a6cf0', cs: 'mgba', m: 'gba', p: 'Nintendo_-_Game_Boy_Advance', x: ['gba'] },
  { k: 'nds', n: 'Nintendo DS', s: 'DS', c: '#c9ccd2', cs: 'melonds', w2: 1, m: 'snes', p: 'Nintendo_-_Nintendo_DS', x: ['nds'] },
  { k: 'vb', n: 'Virtual Boy', s: 'VB', c: '#d23b3b', cs: 'beetle_vb', m: 'vb', p: 'Nintendo_-_Virtual_Boy', x: ['vb', 'vboy'] },
  { k: 'sg1000', n: 'SG-1000', s: 'SG', c: '#5a8fd6', cs: 'genesis_plus_gx', m: 'sms', p: 'Sega_-_SG-1000', x: ['sg'] },
  { k: 'sms', n: 'Master System', s: 'SMS', c: '#4aa3ff', cs: 'genesis_plus_gx', m: 'sms', p: 'Sega_-_Master_System_-_Mark_III', x: ['sms'] },
  { k: 'md', n: 'Genesis', s: 'GEN', c: '#2f7cf6', cs: 'genesis_plus_gx', m: 'md', p: 'Sega_-_Mega_Drive_-_Genesis', x: ['md', 'gen', 'smd'] },
  { k: 'gg', n: 'Game Gear', s: 'GG', c: '#5bc0de', cs: 'genesis_plus_gx', m: 'gg', p: 'Sega_-_Game_Gear', x: ['gg'] },
  { k: '32x', n: 'Sega 32X', s: '32X', c: '#3d6fd6', cs: 'picodrive', m: 'md', p: 'Sega_-_32X', x: ['32x'], disque: true },
  { k: 'scd', n: 'Sega CD', s: 'SCD', c: '#5a7fd0', cs: 'genesis_plus_gx', cs2: 'picodrive', m: 'md', p: 'Sega_-_Mega-CD_-_Sega_CD', x: [], disque: true },
  { k: 'sat', n: 'Sega Saturn', s: 'SAT', c: '#8a93a6', cs: 'yabause', m: 'sat', p: 'Sega_-_Saturn', x: [], disque: true },
  { k: 'psx', n: 'PlayStation', s: 'PS1', c: '#b8bcc6', cs: 'pcsx_rearmed', w2: 1, m: 'psx', p: 'Sony_-_PlayStation', x: ['pbp'], disque: true }
];
function cons(k) { return CONS.filter(function (c) { return c.k === k; })[0] || null; }
/* le moteur d'une console se télécharge dès qu'on ajoute un jeu : après, on joue sans internet */
function prechargeMoteur(k, cs) { var c = cons(k); cs = cs || c.cs; ['reports/' + cs + '.json', cs + (c.w2 ? '' : '-legacy') + '-wasm.data'].forEach(function (f) { fetch('moteur/cores/' + f).catch(function () {}); }); }
var DISQUES = ['cue', 'chd', 'iso', 'img', 'ccd', 'm3u', 'mdf', 'toc'];
var ARCHIVES = ['zip', '7z', 'rar'];
function base1(nom) { return String(nom).split(/[\\/]/).pop(); }
function ext(nom) { var p = nom.lastIndexOf('.'); return p < 0 ? '' : nom.slice(p + 1).toLowerCase(); }
function sansExt(nom) { var p = nom.lastIndexOf('.'); return p < 1 ? nom : nom.slice(0, p); }
function attends(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
function mo(n) { return n >= 1e9 ? (n / 1e9).toFixed(1).replace('.', ',') + ' Go' : n >= 1e6 ? Math.round(n / 1e6) + ' Mo' : Math.max(1, Math.round(n / 1e3)) + ' Ko'; }

/* ---------- La mémoire du téléphone ----------
   jeux : la liste ; fichiers : les jeux, en morceaux de 4 Mo (clé [jeu, fichier, morceau]) pour ne jamais
   charger un disque au complet deux fois ; les gros disques en pièces de 32 Mo (des Blob) : le jeu les lit alors
   directement dans la mémoire du téléphone, sans les charger ; etats : où on était rendu ; bios : les fichiers de console. */
var MORCEAU = 4 * 1024 * 1024, PIECE = 8 * MORCEAU, GROS = 48e6, laBase = null;
function base() {
  if (!laBase) laBase = new Promise(function (ok, non) {
    var r = indexedDB.open('emupro-iphone', 1), trop = setTimeout(function () { non(new Error('memoire')); }, 6000);
    r.onupgradeneeded = function () { ['jeux', 'fichiers', 'etats', 'bios'].forEach(function (n) { if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); }); };
    r.onsuccess = function () { clearTimeout(trop); r.result.onclose = function () { laBase = null; }; ok(r.result); };
    r.onerror = function () { clearTimeout(trop); laBase = null; non(r.error); };
  });
  return laBase;
}
function fais(dans, sens, f, essai) {
  return base().then(function (d) {
    return new Promise(function (ok, non) {
      var t = d.transaction(dans, sens), q = f(t.objectStore(dans));
      t.oncomplete = function () { ok(q ? q.result : undefined); };
      t.onerror = t.onabort = function () { non(t.error || (q && q.error) || new Error('memoire')); };
    });
  }).catch(function (e) {
    /* l'iPhone peut fermer la mémoire pendant qu'on est dans une autre app : on la rouvre et on refait la demande */
    essai = essai || 0;
    if (essai >= 4 || /quota|constraint|dataclone|data(error)?$/i.test(e.name || '')) throw e;
    laBase = null; if (essai) rebranche();
    return attends(100 * (essai + 1)).then(function () { return fais(dans, sens, f, essai + 1); });
  });
}
/* Safari ne rebranche pas la mémoire d'une page qui l'a perdue (« Refresh the page to try again »), mais une nouvelle
   page cachée dans celle-ci a sa propre prise : on prend la sienne, pour nous et pour le moteur du jeu. */
var quandRebranche = [];
function rebranche() {
  try {
    var c = document.createElement('iframe'); c.hidden = true; document.body.appendChild(c);
    var prise = c.contentWindow.indexedDB; if (!prise) return;
    Object.defineProperty(window, 'indexedDB', { value: prise, configurable: true, writable: true });
    quandRebranche.forEach(function (f) { f(); });
  } catch (e) { console.warn(e); }
}
function lire(dans, k) { return fais(dans, 'readonly', function (s) { return s.get(k); }); }
function ecrire(dans, k, v) { return fais(dans, 'readwrite', function (s) { return s.put(v, k); }); }
function oter(dans, k) { return fais(dans, 'readwrite', function (s) { return s.delete(k); }); }
function tous(dans) { return fais(dans, 'readonly', function (s) { return s.getAll(); }); }
function cles(dans) { return fais(dans, 'readonly', function (s) { return s.getAllKeys(); }); }
/* pas « instanceof » : après un rebranchement, les Blob viennent de la page cachée */
function estBlob(d) { return !!d && typeof d.slice === 'function' && typeof d.size === 'number' && typeof d.arrayBuffer === 'function'; }
function morceauxDe(id) { return IDBKeyRange.bound([id], [id, []]); }

/* ---------- Lire un fichier sans tout charger ----------
   Une source : n (nom), t (taille), tete(k) les k premiers octets, lis(suite) tout le fichier, par morceaux. */
function dosDe(chemin) { return String(chemin || '').split(/[\\/]/).slice(0, -1).join('/'); }
function srcFichier(f, n) {
  return {
    n: n || f.name, t: f.size, ou: dosDe(f.webkitRelativePath),
    tete: function (k) { return f.slice(0, k).arrayBuffer().then(function (b) { return new Uint8Array(b); }); },
    lis: async function (suite) { for (var p = 0; p < f.size; p += MORCEAU) await suite(new Uint8Array(await f.slice(p, p + MORCEAU).arrayBuffer())); }
  };
}
function srcOctets(n, u) {
  return {
    n: n, t: u.length,
    tete: function (k) { return Promise.resolve(u.subarray(0, k)); },
    lis: async function (suite) { for (var p = 0; p < u.length; p += MORCEAU) await suite(u.slice(p, p + MORCEAU)); }
  };
}
function srcTexte(n, s) { return srcOctets(n, new TextEncoder().encode(s)); }
function texteDe(u) { try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch (e) { return new TextDecoder('windows-1252').decode(u); } }

/* les fichiers dans un zip, sans le décompresser */
async function lireZip(f) {
  var d0 = Math.max(0, f.size - 65557), b = new DataView(await f.slice(d0).arrayBuffer()), p = b.byteLength - 22;
  while (p >= 0 && b.getUint32(p, true) !== 0x06054b50) p--;
  if (p < 0) throw new Error('zip');
  var n = b.getUint16(p + 10, true), t = b.getUint32(p + 12, true), o = b.getUint32(p + 16, true);
  if (o === 0xffffffff || n === 0xffff) throw new Error('zip');
  var buf = await f.slice(o, o + t).arrayBuffer(), d = new DataView(buf), r = [];
  for (var i = 0, q = 0; i < n && q + 46 <= buf.byteLength; i++) {
    if (d.getUint32(q, true) !== 0x02014b50) break;
    var e = { drap: d.getUint16(q + 8, true), m: d.getUint16(q + 10, true), cs: d.getUint32(q + 20, true), t: d.getUint32(q + 24, true), o: d.getUint32(q + 42, true) };
    var nl = d.getUint16(q + 28, true);
    e.n = texteDe(new Uint8Array(buf, q + 46, nl));
    q += 46 + nl + d.getUint16(q + 30, true) + d.getUint16(q + 32, true);
    if (e.n.slice(-1) === '/' || /(^|\/)(__MACOSX\/|\._|\.DS_Store)/.test(e.n)) continue;
    if (e.drap & 1) throw new Error('motdepasse');
    r.push(e);
  }
  return r;
}
function saitDegonfler() { try { new DecompressionStream('deflate-raw'); return true; } catch (e) { return false; } }
function srcZip(f, e) {
  async function debut() { var h = new DataView(await f.slice(e.o, e.o + 30).arrayBuffer()); return e.o + 30 + h.getUint16(26, true) + h.getUint16(28, true); }
  if (e.m === 0) {
    var v = null, pret = function () { return v ? Promise.resolve(v) : debut().then(function (a) { return (v = srcFichier(f.slice(a, a + e.t), 'x')); }); };
    return { n: base1(e.n), t: e.t, ou: dosDe(e.n), tete: function (k) { return pret().then(function (s) { return s.tete(k); }); }, lis: function (suite) { return pret().then(function (s) { return s.lis(suite); }); } };
  }
  if (e.m !== 8) throw new Error('zip');
  async function flux() { var a = await debut(); return f.slice(a, a + e.cs).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(); }
  return {
    n: base1(e.n), t: e.t, ou: dosDe(e.n),
    tete: async function (k) {
      var r = await flux(), u = new Uint8Array(Math.min(k, e.t)), p = 0;
      while (p < u.length) { var x = await r.read(); if (x.done) break; var c = x.value.subarray(0, u.length - p); u.set(c, p); p += c.length; }
      r.cancel().catch(function () {});
      return u.subarray(0, p);
    },
    lis: async function (suite) {
      var r = await flux(), u = new Uint8Array(MORCEAU), p = 0;
      for (;;) {
        var x = await r.read(); if (x.done) break;
        for (var a = 0; a < x.value.length;) {
          var c = Math.min(MORCEAU - p, x.value.length - a);
          u.set(x.value.subarray(a, a + c), p); p += c; a += c;
          if (p === MORCEAU) { await suite(u); u = new Uint8Array(MORCEAU); p = 0; }
        }
      }
      if (p) await suite(u.slice(0, p));
    }
  };
}

/* 7z, rar (et zip sur un vieil iPhone) : les outils d'EmulatorJS les ouvrent */
var ouvreur = null;
function script(u) { return new Promise(function (ok, non) { var s = document.createElement('script'); s.src = u; s.onload = function () { ok(); }; s.onerror = function () { s.remove(); non(new Error('reseau')); }; document.head.appendChild(s); }); }
async function ouvrirArchive(f) {
  if (!ouvreur) {
    if (!window.EJS_COMPRESSION) await script('moteur/src/compression.js');
    ouvreur = function (u) {
      return new Promise(function (ok, non) {
        var aide = {
          localization: function (s) { return s; }, startGameError: function () { non(new Error('reseau')); },
          downloadFile: function (chemin, prog, sans, o) { return fetch('moteur/' + chemin).then(function (r) { return r.ok ? (o.responseType === 'text' ? r.text() : r.arrayBuffer()) : -1; }).then(function (d) { return d === -1 ? -1 : { data: d, headers: {} }; }, function () { return -1; }); }
        };
        new window.EJS_COMPRESSION(aide).decompress(u, function () {}).then(ok, non);
      });
    };
  }
  if (f.size > 1e8) throw new Error('gros');       // tout passe par la mémoire : un gros .7z ferait fermer la page
  var u = new Uint8Array(await f.arrayBuffer()), r = await ouvreur(u);
  if (r['!!notCompressedData']) throw new Error('archive');
  return Object.keys(r).filter(function (n) { return n.slice(-1) !== '/' && r[n] && r[n].length; }).map(function (n) { var s = srcOctets(base1(n), new Uint8Array(r[n].buffer ? r[n] : new Uint8Array(r[n]))); s.ou = dosDe(n); return s; });
}

/* ---------- Reconnaître ce qu'il y a dans un fichier ---------- */
function mots(u, a, n) { var s = ''; for (var i = a; i < a + n && i < u.length; i++) s += String.fromCharCode(u[i]); return s; }
var TETE = 38000;   // assez pour voir le secteur 16 d'un disque
function sorteDisque(u) {
  var brut = u.length > 16 && u[0] === 0 && u[11] === 0 && u[1] === 255 && u[10] === 255, a = brut ? 16 : 0, r = { brut: brut, mode: brut ? u[15] : 1, cons: null };
  var s0 = mots(u, a, 16);
  if (/^SEGA(DISC|BOOT|DATA)/.test(s0)) r.cons = /32X/.test(mots(u, a + 0x100, 0x100)) ? '32x' : 'scd';
  else if (/^SEGA SEGASATURN/.test(s0)) r.cons = 'sat';
  else {
    var pvd = brut ? [16 * 2352 + 24, 16 * 2352 + 16] : [16 * 2048, 16 * 2336 + 8];
    pvd.forEach(function (o) { if (mots(u, o + 1, 5) === 'CD001' && /^PLAYSTATION/.test(mots(u, o + 8, 16))) r.cons = 'psx'; });
    if (!r.cons && /Sony Computer Entertainment/.test(mots(u, 0, u.length))) r.cons = 'psx';
  }
  return r;
}
/* un fichier .md peut aussi être un texte (README.md) : un jeu a des octets que les textes n'ont pas */
function estTexte(u) { for (var i = 0, n = Math.min(u.length, 4096); i < n; i++) if (u[i] < 9) return false; return true; }
function sorteCartouche(u, t) {
  var h = mots(u, 0x100, 16);
  if (/^SEGA 32X/.test(h)) return '32x';
  if (/^ ?SEGA/.test(h) && !/^SEGA(DISC|BOOT|DATA)/.test(mots(u, 0, 16))) return 'md';
  if (mots(u, 0, 4) === 'NES\x1a') return 'nes';
  if (mots(u, 0, 4) === '\x80\x37\x12\x40' || mots(u, 0, 4) === '\x37\x80\x40\x12' || mots(u, 0, 4) === '\x40\x12\x37\x80') return 'n64';
  if (u[0x104] === 0xce && u[0x105] === 0xed && u[0x106] === 0x66) return u[0x143] & 0x80 ? 'gbc' : 'gb';
  if (u[0xb2] === 0x96 && u[4] === 0x24 && u[5] === 0xff) return 'gba';
  if (u[0x15c] === 0x56 && u[0x15d] === 0xcf) return 'nds';
  if (mots(u, 0x7ff0, 8) === 'TMR SEGA') return (u[0x7fff] >> 4) >= 5 ? 'gg' : 'sms';
  return null;
}
/* les fichiers de console (BIOS) : le nom que le moteur attend, ou null */
function sorteBios(nom, u, t) {
  var n = nom.toLowerCase();
  if (t === 131072 && /^SEGA/.test(mots(u, 0x100, 16)) && /BOOT ROM/.test(mots(u, 0x110, 0x80))) {
    var r = mots(u, 0x1f0, 3); return 'bios_CD_' + (/U|4/.test(r) ? 'U' : /E|A/.test(r) ? 'E' : /J|1/.test(r) ? 'J' : 'U') + '.bin';
  }
  if (t === 524288 && /Sony Computer Entertainment/.test(mots(u, 0, 0x400))) { var m = /scph[-_ ]?(\d{3,5})/.exec(n); return 'scph' + (m ? m[1] : '5501') + '.bin'; }
  if (t === 524288 && /saturn|sega_101|mpr-?17933|mpr-?18811/.test(n)) return 'saturn_bios.bin';
  if ((n === 'bios9.bin' && t === 4096) || (n === 'bios7.bin' && t === 16384) || (n === 'firmware.bin' && (t === 131072 || t === 262144 || t === 524288))) return n;
  return null;
}
function biosDe(k) { return k === 'scd' || k === '32x' ? /^bios_CD_/ : k === 'psx' ? /^scph/ : k === 'sat' ? /^saturn/ : k === 'nds' ? /^(bios7|bios9|firmware)/ : null; }
/* la région d'un disque de Sega CD (dans son code de départ) : il lui faut un BIOS de la même */
function regionCD(u) { var s = sorteDisque(u), o = (s.brut ? 16 : 0) + 0x20b; return u[o] === 0x64 ? 'E' : u[o] === 0xa1 ? 'J' : 'U'; }
var REGIONS = { U: 'américain', E: 'européen', J: 'japonais' };
/* ce que le nom du fichier, de son dossier ou de son archive dit de la console */
function consDuNom(t) {
  t = t.replace(/[_\-.]+/g, ' ');
  return /\b(sega ?)?32 ?x\b/i.test(t) ? '32x' : /\b(sega|mega) ?cd\b/i.test(t) ? 'scd' : /\bsaturn\b/i.test(t) ? 'sat' : /\b(playstation|psx|ps1)\b/i.test(t) ? 'psx' : null;
}
/* les six jeux du 32X sur disque : le moteur du 32X lit aussi leur version Sega CD */
var CD32 = /^(corpse killer|fahrenheit|night trap|slam city|supreme warrior|surgical strike)/;
/* un jeu Sega 32X sur disque passe par le Sega CD : il lui faut le même BIOS */
function veutBios(j) { return j.cons === 'scd' || (j.cons === '32x' && (j.disque || DISQUES.indexOf(ext(j.main)) >= 0)); }

/* ---------- Les noms et les pochettes (la même recette qu'Émupro sur le PC) ---------- */
function titreDe(nom) {
  var s = nom.replace(/\s*(\([^)]*\)|\[[^\]]*\])/g, ' ').replace(/_/g, ' ').replace(/\s+/g, ' ').trim() || nom;
  return s.replace(/^(.+?), (The|A|An|Le|La|Les|L'|Der|Die|Das|El|Los)\b\s*(.*)$/, function (t, a, b, c) { return b + (b === "L'" ? '' : ' ') + a + (c ? ' ' + c : ''); });
}
function sansAccent(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function idDe(k, nom) { return k + '-' + (sansAccent(nom.toLowerCase()).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90) || 'jeu'); }
var ROMAINS = { ii: '2', iii: '3', iv: '4', vi: '6', vii: '7', viii: '8', ix: '9' };
function cleNom(nom) {
  return sansAccent(nom.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').toLowerCase()).split(/[^\p{L}\p{N}]+/u).filter(function (x) { return x && x !== 'the'; }).map(function (x) { return ROMAINS[x] || x; }).join(' ');
}
function points(cand, jeu) {
  var c = cand.toLowerCase(), g = jeu.toLowerCase(), s = 0;
  if (c.indexOf('usa') >= 0) s += /\((u|ju|ue|uj|usa[^)]*|.*usa.*)\)/.test(g) ? 40 : 12;
  if (c.indexOf('world') >= 0) s += 10;
  if (c.indexOf('europe') >= 0) s += /\((e|europe[^)]*|.*europe.*)\)/.test(g) ? 40 : 6;
  if (c.indexOf('japan') >= 0) s += /\((j|japan[^)]*|.*japan.*)\)/.test(g) ? 40 : 2;
  if (/\((beta|proto|demo|sample|pirate|unl)/.test(c)) s -= 25;
  if (c.indexOf('(rev') >= 0) s -= 1;
  return s;
}
var listes = {};
function listeDe(k) {
  if (!listes[k]) listes[k] = fetch('pochettes/' + k + '.txt').then(function (r) { if (!r.ok) throw new Error('reseau'); return r.text(); }).then(function (t) {
    var d = new Map(); t.split('\n').forEach(function (n) { if (!n) return; var c = cleNom(n), l = d.get(c); if (l) l.push(n); else d.set(c, [n]); }); return d;
  }).catch(function (e) { delete listes[k]; throw e; });
  return listes[k];
}
function estImage(u) { return u.length > 8 && ((u[0] === 0x89 && u[1] === 0x50) || (u[0] === 0xff && u[1] === 0xd8)); }
/* renvoie { d: ArrayBuffer (petit jpeg) }, ou null si aucune pochette ne va ; lance une erreur sans internet */
async function pochetteDe(k, nom) {
  var essais = k === 'gb' ? ['gb', 'gbc'] : k === 'gbc' ? ['gbc', 'gb'] : [k];
  for (var i = 0; i < essais.length; i++) {
    var l = (await listeDe(essais[i])).get(cleNom(nom)); if (!l) continue;
    var choix = l.slice().sort(function (a, b) { return points(b, nom) - points(a, nom); })[0];
    var url = 'https://raw.githubusercontent.com/libretro-thumbnails/' + cons(essais[i]).p + '/master/Named_Boxarts/';
    var r = await fetch(url + encodeURIComponent(choix + '.png')); if (r.status === 404) return null; if (!r.ok) throw new Error('reseau');
    var u = new Uint8Array(await r.arrayBuffer());
    if (!estImage(u) && u.length < 1024) { r = await fetch(url + encodeURIComponent(base1(texteDe(u).trim()))); if (!r.ok) return null; u = new Uint8Array(await r.arrayBuffer()); }
    return estImage(u) ? { d: await petite(u) } : null;
  }
  return null;
}
function petite(u) {
  return new Promise(function (ok, non) {
    var a = URL.createObjectURL(new Blob([u])), im = new Image();
    im.onload = function () {
      var z = Math.min(1, 360 / im.width, 480 / im.height), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.width * z)); c.height = Math.max(1, Math.round(im.height * z));
      var g = c.getContext('2d'); g.fillStyle = '#0a0b0c'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(a);
      c.toBlob(function (b) { if (!b) return non(new Error('image')); b.arrayBuffer().then(ok, non); }, 'image/jpeg', .86);
    };
    im.onerror = function () { URL.revokeObjectURL(a); non(new Error('image')); };
    im.src = a;
  });
}
