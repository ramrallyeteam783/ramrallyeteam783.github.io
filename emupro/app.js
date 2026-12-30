'use strict';
/* Émupro pour iPhone. La bibliothèque : ajouter, chercher, ranger les jeux. */
(function () {
  var $ = function (s) { return document.querySelector(s); };
  var ua = navigator.userAgent;
  var IOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var INSTALLE = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  var DANS_APP = /FBAN|FBAV|FB_IAB|Instagram|Messenger|Snapchat|TikTok|musical_ly|Line\//.test(ua);
  var PARTAGE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg>';
  var jeux = [], filtre = '', images = {}, occupe = false;

  /* petit aide pour bâtir des éléments sans jamais coller un nom de fichier dans du HTML */
  function el(sorte, o, enfants) {
    var e = document.createElement(sorte);
    for (var k in (o || {})) { if (k === 'texte') e.textContent = o[k]; else if (k === 'html') e.innerHTML = o[k]; else if (k === 'clic') e.addEventListener('click', o[k]); else if (k === 'c') e.style.setProperty('--c', o[k]); else e.setAttribute(k, o[k]); }
    (enfants || []).forEach(function (x) { if (x) e.appendChild(x); });
    return e;
  }

  /* ---------- le message en bas et la feuille ---------- */
  var tToast;
  function toast(s, reste) { var t = $('#toast'); t.textContent = s; t.hidden = false; clearTimeout(tToast); if (!reste) tToast = setTimeout(function () { t.hidden = true; }, 4200); }
  function finToast() { clearTimeout(tToast); $('#toast').hidden = true; }
  var quandFerme = null, avant = null;
  function feuille(titre, contenu, fermee) {
    if (quandFerme) { var f = quandFerme; quandFerme = null; f(); }
    var b = $('#feuille'); b.textContent = ''; b.setAttribute('aria-label', titre);
    contenu.forEach(function (x) { if (x) b.appendChild(x); });
    if (b.hidden) avant = document.activeElement;
    b.hidden = $('#voile').hidden = false; b.scrollTop = 0; document.body.style.overflow = 'hidden';
    b.setAttribute('tabindex', '-1'); b.focus({ preventScroll: true });
    quandFerme = fermee || null;
  }
  function ferme() {
    $('#feuille').hidden = $('#voile').hidden = true; document.body.style.overflow = '';
    var f = quandFerme; quandFerme = null; if (f) f();
    if (avant && avant.focus) avant.focus({ preventScroll: true }); avant = null;
  }
  $('#voile').addEventListener('click', ferme);
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#feuille').hidden) ferme(); });
  function bouton(texte, sorte, clic) { return el('button', { 'class': sorte, texte: texte, clic: clic, type: 'button' }); }

  /* ---------- l'installation sur l'écran d'accueil ---------- */
  function etapes() {
    return el('div', { html: DANS_APP
      ? '<b>Ouvre d’abord cette page dans Safari.</b><ol><li>Touche le bouton <b>⋯</b> en haut ou en bas de l’écran.</li><li>Choisis <b>Ouvrir dans Safari</b> (ou « Ouvrir dans le navigateur »).</li></ol>'
      : '<b>Installe Émupro sur ton iPhone</b><ol><li>Touche ' + PARTAGE + ' <b>Partager</b>' + (/CriOS|FxiOS|EdgiOS/.test(ua) ? ', à droite de l’adresse.' : ' dans Safari (sur un iPhone récent, il est dans le bouton <b>⋯</b>).') + '</li><li>Descends et choisis <b>Ajouter à l’écran d’accueil</b> (ou « Sur l’écran d’accueil »), puis <b>Ajouter</b>.</li><li>Ouvre Émupro avec sa nouvelle icône et mets tes jeux là.</li></ol>' });
  }
  function avis() {
    var a = $('#avis');
    if (!window.CSS || !CSS.supports('aspect-ratio', '1')) { a.textContent = 'Il faut iOS 15 ou plus récent pour Émupro. Mets ton iPhone à jour dans Réglages, Général, Mise à jour logicielle.'; a.hidden = false; return; }
    if (!IOS || INSTALLE) return;
    a.textContent = ''; a.appendChild(etapes()); a.hidden = false; $('#v-ajoute').hidden = true; $('#v-installe').hidden = false;
  }

  /* ---------- la grille ---------- */
  async function charge() {
    jeux = await tous('jeux');
    jeux.sort(function (a, b) { return (b.joue || 0) - (a.joue || 0) || a.titre.localeCompare(b.titre, 'fr', { numeric: true }); });
    dessine();
  }
  function image(j) {
    if (!j.img) return null;
    if (!images[j.id]) images[j.id] = URL.createObjectURL(new Blob([j.img], { type: 'image/jpeg' }));
    return images[j.id];
  }
  function pochette(j, sansNom) {
    var c = cons(j.cons), a = image(j), i = a ? el('img', { src: a, alt: '', loading: 'lazy' }) : null;
    return el('span', { 'class': 'poch', c: c.c }, [el('span', { texte: j.titre }), i, sansNom ? null : el('u', { texte: c.s })]);
  }
  function tuile(j) {      // sans pochette, le nom est déjà sur la tuile
    return el('button', { 'class': 'jeu', type: 'button', 'data-id': j.id, clic: function () { ouvre(j); } }, [pochette(j), j.img ? el('b', { texte: j.titre }) : null]);
  }
  function dessine() {
    var vide = !jeux.length; $('#vide').hidden = !vide; $('#cherche').hidden = jeux.length < 7; $('#puces').hidden = true;
    var q = cleNom($('#q').value), n = {};
    jeux.forEach(function (j) { n[j.cons] = (n[j.cons] || 0) + 1; });
    if (filtre && !n[filtre]) filtre = '';
    var liste = CONS.filter(function (c) { return n[c.k]; });
    if (liste.length > 1) {
      var p = $('#puces'); p.hidden = false; p.textContent = '';
      [{ k: '', n: 'Tous', nb: jeux.length }].concat(liste.map(function (c) { return { k: c.k, n: c.n, c: c.c, nb: n[c.k] }; })).forEach(function (c) {
        p.appendChild(el('button', { type: 'button', 'aria-pressed': String(filtre === c.k), c: c.c || 'transparent', clic: function () { filtre = c.k; dessine(); } },
          [c.k ? el('i') : null, document.createTextNode(c.n), el('em', { texte: String(c.nb) })]));
      });
    }
    var g = $('#grille'); g.textContent = '';
    var vus = jeux.filter(function (j) { return (!filtre || j.cons === filtre) && (!q || cleNom(j.titre + ' ' + j.nom).indexOf(q) >= 0); });
    vus.forEach(function (j) { g.appendChild(tuile(j)); });
    if (!vide && !vus.length) g.appendChild(el('p', { 'class': 'pale', style: 'grid-column:1/-1', texte: 'Aucun jeu avec ce nom.' }));
  }
  $('#q').addEventListener('input', dessine);

  /* ---------- la fiche d'un jeu ---------- */
  function quand(t) {
    var d = new Date(t), h = new Date(), jours = Math.round((new Date(h.getFullYear(), h.getMonth(), h.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    var heure = d.getHours() + ' h ' + String(d.getMinutes()).padStart(2, '0');
    return jours <= 0 ? 'aujourd’hui à ' + heure : jours === 1 ? 'hier à ' + heure : d.toLocaleDateString('fr-CA', { day: 'numeric', month: 'long' });
  }
  async function manqueBios(j) {
    if (!veutBios(j)) return false;
    var r = biosDe(j.cons); return !(await cles('bios')).some(function (n) { return r.test(n); });
  }
  async function ouvre(j) {
    if (window.Joueur) Joueur.mesure();
    var c = cons(j.cons), etat = await lire('etats', [j.id, 'auto']), manque = await manqueBios(j);
    var infos = c.n + ', ' + (j.nd ? j.nd + ' disques, ' : '') + mo(j.taille) + (j.joue ? '. Dernière partie : ' + quand(j.joue) + '.' : '.');
    var b = [];
    if (manque) {
      b.push(el('p', { texte: 'Les jeux sur disque du Sega CD et du 32X ont besoin du BIOS de la console : un fichier de 128 Ko, souvent nommé bios_CD_U.bin, que tu prends de ton Sega CD.' }));
      b.push(bouton('Ajouter le BIOS', 'plein', choisir));
    } else if (j.reg && veutBios(j)) {
      var ont = (await cles('bios')).map(function (n) { return (/^bios_CD_(.)/.exec(n) || [])[1]; }).filter(Boolean);
      if (ont.indexOf(j.reg) < 0) b.push(el('p', { texte: 'Ce jeu est ' + REGIONS[j.reg] + ' et ton BIOS est ' + REGIONS[ont[0]] + '. S’il ne part pas, il te faut le BIOS ' + REGIONS[j.reg] + ' (bios_CD_' + j.reg + '.bin).' }));
    }
    if (manque) { /* rien à jouer sans BIOS */ } else if (etat) {
      b.push(bouton('Reprendre', 'plein', function () { lance(j, true); }));
      b.push(bouton('Jouer depuis le début', 'doux', function () { lance(j, false); }));
    } else b.push(bouton('Jouer', 'plein', function () { lance(j, false); }));
    b.push(bouton('Changer le nom', 'doux', function () { renomme(j); }));
    b.push(bouton('Changer la console', 'doux', async function () { var k = await demande(j.titre, 'C’est un jeu de quelle console?', CONS, false); if (k) { changeCons(j, k.k); } }));
    b.push(bouton('Enlever ce jeu', 'doux rouge', function () { enleve(j); }));
    feuille(j.titre, [
      el('div', { 'class': 'haut' }, [pochette(j, true), el('div', {}, [el('h2', { texte: j.titre }), el('p', { 'class': 'pale', texte: infos })])]),
      el('div', { 'class': 'boutons' }, b)
    ]);
  }
  function lance(j, reprend) {
    if (!window.Joueur) return;
    Joueur.son();               // le son se débloque seulement pendant un toucher
    try { sessionStorage.setItem('ici', JSON.stringify([filtre, scrollY])); } catch (e) {}
    ferme(); Joueur.joue(j, reprend);
  }
  function renomme(j) {
    var i = el('input', { type: 'text', value: j.titre, 'aria-label': 'Nom du jeu', maxlength: '120', autocomplete: 'off' });
    async function ok() { var t = i.value.trim(); if (t) { j.titre = t; await ecrire('jeux', j.id, j); } ferme(); charge(); }
    i.addEventListener('keydown', function (e) { if (e.key === 'Enter') ok(); });
    feuille('Changer le nom', [el('h2', { texte: 'Changer le nom' }), i, el('div', { 'class': 'boutons' }, [bouton('Garder ce nom', 'plein', ok), bouton('Annuler', 'doux', ferme)])]);
    i.focus();
  }
  async function changeCons(j, k) {
    if (k !== j.cons) { j.cons = k; delete j.img; delete j.sansImg; delete images[j.id]; await oter('etats', [j.id, 'auto']); await ecrire('jeux', j.id, j); toast(j.titre + ' est rendu dans ' + cons(k).n + '.'); }
    ferme(); await charge(); pochettes();
  }
  function enleve(j) {
    feuille('Enlever ce jeu', [
      el('h2', { texte: 'Enlever ' + j.titre + '?' }),
      el('p', { 'class': 'pale', texte: 'Le jeu s’efface de ton iPhone (' + mo(j.taille) + '). Tes sauvegardes restent : si tu remets le même jeu, tu continues où tu étais.' }),
      el('div', { 'class': 'boutons' }, [
        bouton('Enlever le jeu', 'plein', function () { efface(j, false); }),
        bouton('Enlever aussi les sauvegardes', 'doux rouge', function () { efface(j, true); }),
        bouton('Annuler', 'doux', ferme)
      ])
    ]);
  }
  async function efface(j, tout) {
    await oter('jeux', j.id); await oter('fichiers', morceauxDe(j.id));
    if (tout) { await oter('etats', morceauxDe(j.id)); await effaceSauvegarde(j.id); }
    if (images[j.id]) { URL.revokeObjectURL(images[j.id]); delete images[j.id]; }
    ferme(); toast(j.titre + ' est enlevé.'); charge();
  }
  /* les sauvegardes des jeux eux-mêmes sont dans la base du moteur (/data/saves) */
  function effaceSauvegarde(id) {
    return new Promise(function (ok) {
      var r = indexedDB.open('/data/saves', 21);
      r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains('FILE_DATA')) { var s = d.createObjectStore('FILE_DATA'); s.createIndex('timestamp', 'timestamp', { unique: false }); } };
      r.onerror = r.onblocked = function () { ok(); };
      r.onsuccess = function () {
        var d = r.result, t = d.transaction('FILE_DATA', 'readwrite'), s = t.objectStore('FILE_DATA'), q = s.getAllKeys();
        q.onsuccess = function () { q.result.forEach(function (k) { if (String(k).split('/').pop().indexOf(id + '.') === 0) s.delete(k); }); };
        t.oncomplete = t.onerror = t.onabort = function () { d.close(); ok(); };
      };
    });
  }

  /* ---------- demander la console ---------- */
  function demande(titre, question, choix, autres) {
    return new Promise(function (ok) {
      var rep = null, tousPareil = autres > 0 ? el('input', { type: 'checkbox' }) : null;
      feuille(titre, [
        el('h2', { texte: titre }), el('p', { 'class': 'pale', texte: question }),
        el('div', { 'class': 'choix' }, choix.map(function (c) { return el('button', { type: 'button', c: c.c, clic: function () { rep = { k: c.k, tous: !!(tousPareil && tousPareil.checked) }; ferme(); } }, [el('i'), document.createTextNode(c.n)]); })),
        tousPareil ? el('label', { 'class': 'coche' }, [tousPareil, document.createTextNode(' Pareil pour les ' + autres + ' autres')]) : null
      ], function () { ok(rep); });
    });
  }

  /* ---------- ajouter des jeux ---------- */
  function choisir() { $('#choix').value = ''; $('#choix').click(); }
  /* choisir un dossier au complet : iOS 18.4 ou plus */
  var vIOS = /OS (\d+)_(\d+)/.exec(ua), DOSSIER = 'webkitdirectory' in HTMLInputElement.prototype && (!IOS || !vIOS || +vIOS[1] > 18 || (+vIOS[1] === 18 && +vIOS[2] >= 4));
  function choisirDossier() { $('#dossier').value = ''; $('#dossier').click(); }
  function ajouter() {
    if (!DOSSIER) return choisir();
    feuille('Ajouter des jeux', [
      el('h2', { texte: 'Ajouter des jeux' }),
      el('div', { 'class': 'boutons' }, [bouton('Mes téléchargements', 'plein', choisirDossier)]),
      el('p', { 'class': 'pale', texte: 'Choisis ton dossier Téléchargements, puis Ouvrir. Émupro prend tous les nouveaux jeux et laisse le reste.' }),
      el('div', { 'class': 'boutons' }, [bouton('Choisir des fichiers', 'doux', choisir), bouton('Annuler', 'doux', ferme)])
    ]);
  }
  $('#b-plus').addEventListener('click', function () {
    if (IOS && !INSTALLE) {
      feuille('Installe Émupro d’abord', [el('div', { 'class': 'etapes' }, [etapes()]),
        el('p', { 'class': 'pale', texte: 'L’app de l’écran d’accueil a sa propre mémoire : les jeux mis ici, dans Safari, n’y seront pas.' }),
        el('div', { 'class': 'boutons' }, [bouton('J’ai compris', 'plein', ferme), bouton('Ajouter ici quand même', 'doux', function () { ferme(); ajouter(); })])]);
    } else ajouter();
  });
  $('#choix').addEventListener('change', function () { ajoute(Array.prototype.slice.call(this.files)); });
  $('#dossier').addEventListener('change', function () { ajoute(Array.prototype.slice.call(this.files), true); });

  /* dans un dossier au complet : seulement ce qui peut être un jeu, et jamais deux fois le même fichier */
  var SORTES = CONS.reduce(function (l, c) { return l.concat(c.x); }, []).concat(DISQUES, ARCHIVES, ['bin', 'rom']);
  function dejaVus() { try { return JSON.parse(localStorage.getItem('emupro-vus')) || {}; } catch (e) { return {}; } }
  function cleFichier(f) { return f.name + '|' + f.size; }

  var RATES = { zip: 'ce zip ne s’ouvre pas', motdepasse: 'ce fichier a un mot de passe', archive: 'ce fichier ne s’ouvre pas', gros: 'trop gros pour l’ouvrir ici. Décompresse-le sur un ordi, puis ajoute ce qu’il y a dedans', reseau: 'pas d’internet' };
  async function ajoute(fichiers, dossier) {
    if (!fichiers.length || occupe) return;
    var vus = dejaVus(), deja = 0;
    if (dossier) {
      ferme();
      fichiers = fichiers.filter(function (f) { if (f.name[0] === '.' || SORTES.indexOf(ext(f.name)) < 0) return false; if (vus[cleFichier(f)]) { deja++; return false; } return true; });
      if (!fichiers.length) { toast(deja ? 'Rien de nouveau dans ce dossier.' : 'Je n’ai pas trouvé de jeu dans ce dossier.'); return; }
    }
    occupe = true; ferme();
    var mis = [], bios = [], rates = [], inconnus = [], plein = false, vu = 0;
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) {}
    try {
      toast(fichiers.length > 1 ? 'Je regarde tes ' + fichiers.length + ' fichiers…' : 'Je regarde ton fichier…', true);
      var seuls = [], lots = [];     // les fichiers choisis ensemble, puis un lot par archive
      for (var i = 0; i < fichiers.length; i++) {
        var f = fichiers[i], x = ext(f.name);
        if (ARCHIVES.indexOf(x) < 0) { seuls.push(srcFichier(f)); continue; }
        try {
          var dedans;
          if (x === 'zip' && saitDegonfler()) { var l = await lireZip(f); dedans = l.map(function (e) { return srcZip(f, e); }); }
          else { toast('J’ouvre ' + f.name + '…', true); dedans = await ouvrirArchive(f); }
          lots = lots.concat(parDossier(dedans, sansExt(f.name)));
        } catch (e) { rates.push(f.name + ' : ' + (RATES[e.message] || 'il ne s’ouvre pas')); }
      }
      var prets = [];
      if (seuls.length) lots = parDossier(seuls, null, dossier).concat(lots);
      for (i = 0; i < lots.length; i++) await trie(lots[i], prets, bios, rates, inconnus, lots[i].nom, dossier);
      for (i = 0; i < prets.length; i++) await precise(prets[i]);
      if (dossier) prets = prets.filter(function (p) { return p.cons || p.fich.some(function (f) { return ext(f.n) === 'chd'; }); });     // un .iso ou un .bin inconnu dans les téléchargements, ce n'est pas un jeu
      prets = reunis(prets);
      /* les disques dont on ne reconnaît pas la console : on demande */
      var ask = prets.filter(function (p) { return !p.cons; }), memo = null;
      for (i = 0; i < ask.length; i++) {
        if (!memo) {
          finToast();
          var r = await demande(titreDe(ask[i].nom), 'C’est un jeu de quelle console?', ask[i].disque ? CONS.filter(function (c) { return c.disque; }) : CONS, ask.length - i - 1);
          if (r && r.tous) memo = r.k;
          ask[i].cons = r ? r.k : null;
        } else ask[i].cons = memo;
      }
      for (i = 0; i < prets.length; i++) {
        if (!prets[i].cons) continue;
        if (dossier) { var la = await lire('jeux', idDe(prets[i].cons, prets[i].nom)); if (la && la.taille === prets[i].fich.reduce(function (s, f) { return s + f.t; }, 0)) { deja++; continue; } }
        try { mis.push(await range(prets[i])); prechargeMoteur(prets[i].cons, prets[i].cs); if (Date.now() - vu > 900) { await charge(); vu = Date.now(); } }
        catch (e) {
          if (/quota/i.test(e.name + e.message)) { rates.push(prets[i].nom + ' : plus assez de place dans ton iPhone'); plein = true; break; }
          rates.push(prets[i].nom + ' : ' + (RATES[e.message] || 'impossible de le garder'));
        }
      }
    } catch (e) { console.error(e); rates.push('Quelque chose a mal été : ' + (e.message || e)); }
    occupe = false; finToast(); await charge();
    /* ce qui est fait n'est plus à refaire ; ce qui peut marcher plus tard (un .bin qui manque, pas d'internet, pas de place) sera réessayé */
    if (!plein) {
      var encore = rates.filter(function (r) { return /il manque|internet|le garder|mal été/.test(r); });
      fichiers.forEach(function (f) { if (!encore.some(function (r) { return r.indexOf(sansExt(f.name)) >= 0 || /mal été/.test(r); })) vus[cleFichier(f)] = 1; });
      try { localStorage.setItem('emupro-vus', JSON.stringify(vus)); } catch (e) {}
    }
    if (dossier) { inconnus = []; rates = rates.filter(function (r) { return !/(ne s’ouvre pas|mot de passe)$/.test(r); }); }     // un .zip qui n'est pas un jeu, ce n'est pas une erreur
    if (rates.length || inconnus.length) {
      feuille('Fichiers pas ajoutés', [
        el('h2', { texte: mis.length ? pluriel(mis.length) + ', mais pas tout' : 'Pas ajouté' }),
        rates.length ? el('ul', {}, rates.slice(0, 12).map(function (s) { return el('li', { texte: s }); })) : null,
        inconnus.length ? el('p', { texte: 'Émupro ne connaît pas ces fichiers : ' + inconnus.slice(0, 8).join(', ') + (inconnus.length > 8 ? '…' : '') + '.' }) : null,
        el('div', { 'class': 'boutons' }, [bouton('Fermer', 'plein', ferme)])
      ]);
    } else if (dossier && !bios.length) toast(mis.length === 1 ? mis[0].titre + ' est ajouté.' : mis.length ? pluriel(mis.length) + '.' : deja ? 'Rien de nouveau dans ce dossier.' : 'Je n’ai pas trouvé de jeu dans ce dossier.');
    else if (mis.length || bios.length) toast((mis.length === 1 ? mis[0].titre + ' est ajouté.' : mis.length ? pluriel(mis.length) + '.' : '') + (bios.length ? (mis.length ? ' ' : '') + 'BIOS ajouté.' : ''));
    pochettes();
  }
  function pluriel(n) { return n + (n > 1 ? ' jeux ajoutés' : ' jeu ajouté'); }

  /* deux jeux peuvent avoir des fichiers du même nom (« Track 01.bin »), chacun dans son dossier : un lot par dossier */
  function parDossier(l, nom, dossier) {
    var noms = {}, separe = dossier && !l.some(function (s) { return ext(s.n) === 'm3u'; });
    l.forEach(function (s) { var n = s.n.toLowerCase(); if (noms[n]) separe = true; noms[n] = 1; });
    if (!separe) { l.nom = nom; return l.length ? [l] : []; }
    var g = {}, r = [];
    l.forEach(function (s) { var k = s.ou || ''; if (!g[k]) { g[k] = []; g[k].nom = /\//.test(k) || !dossier ? k.split('/').pop() || nom : null; r.push(g[k]); } g[k].push(s); });
    return r;
  }
  /* un disque : la console si le nom la dit, la région, et le moteur du 32X pour les jeux qui sont sortis dessus */
  async function precise(p) {
    if (!p.disque || p.fich.length < 1) return;
    var d = p.fich.filter(function (f) { return ['cue', 'm3u', 'toc', 'ccd'].indexOf(ext(f.n)) < 0; })[0]; if (!d) return;
    var dit = consDuNom([p.nom, p.ou, d.n, d.ou].join(' '));
    if (!p.cons || (p.cons === 'scd' && dit === '32x')) p.cons = dit || p.cons;
    if (p.cons === 'scd' && CD32.test(cleNom(p.nom))) p.cs = 'picodrive';
    if ((p.cons === 'scd' || p.cons === '32x') && ext(d.n) !== 'chd') p.reg = regionCD(await d.tete(TETE));
  }

  /* séparer un lot en jeux : cartouches, disques (.cue + .bin) et BIOS */
  async function trie(lot, prets, bios, rates, inconnus, archive, dossier) {
    var reste = lot.slice(), i, avant = prets.length;
    function prend(nom) { nom = base1(nom).toLowerCase(); for (var k = 0; k < reste.length; k++) if (reste[k].n.toLowerCase() === nom) return reste.splice(k, 1)[0]; return null; }
    /* une archive avec un seul jeu dedans : si le fichier a un nom vague (« game », « SONIC1 »), on prend celui de l'archive */
    var toutes = CONS.reduce(function (l, c) { return l.concat(c.x); }, ['chd', 'iso', 'bin', 'img']), mcue = lot.filter(function (s) { return ext(s.n) === 'cue' || ext(s.n) === 'm3u'; }).length;
    var seul = (mcue || lot.filter(function (s) { return toutes.indexOf(ext(s.n)) >= 0; }).length) === 1;
    function nomme(n) { return archive && seul && (/^(track|piste|game|rom|disc|disk|cd|image)[ _-]*\d*$/i.test(sansExt(n)) || sansExt(n).length < 9) ? archive : sansExt(n); }
    /* .cue et ses .bin */
    async function duCue(c) {
      var t = texteDe(await c.tete(200000)), refs = [], manque = [];
      t = t.replace(/^(\s*FILE\s+)(?:"([^"]*)"|(\S+))(\s+\S+.*)$/gim, function (a, d, g, h, fin) { var b = base1(g || h); refs.push(b); return d + '"' + b + '"' + fin; });
      var bins = [];
      refs.forEach(function (n) { if (bins.some(function (b) { return b.n.toLowerCase() === n.toLowerCase(); })) return; var b = prend(n); if (b) { b.n = n; bins.push(b); } else manque.push(n); });
      if (manque.length === 1 && refs.length === 1) {   // un seul .bin avec un autre nom : c'est lui
        var seuls = reste.filter(function (s) { return ['bin', 'img', 'iso'].indexOf(ext(s.n)) >= 0; }), memes = seuls.filter(function (s) { return sansExt(s.n).toLowerCase() === sansExt(c.n).toLowerCase(); });
        if (memes.length === 1 || dossier) seuls = memes;     // dans un dossier au complet, un autre .bin n'a peut-être rien à voir
        if (seuls.length === 1) { reste.splice(reste.indexOf(seuls[0]), 1); seuls[0].n = refs[0]; bins.push(seuls[0]); manque = []; }
      }
      if (!refs.length || manque.length) return { manque: manque.length ? manque : ['le .bin'] };
      var s = null; for (var k = 0; k < bins.length && !s; k++) s = sorteDisque(await bins[k].tete(TETE)).cons;
      return { fich: [srcTexte(c.n, t)].concat(bins), cons: s };
    }
    /* les BIOS d'abord, pour ne pas les mêler aux disques */
    for (i = reste.length - 1; i >= 0; i--) {
      if (reste[i].t > 600000 || CONS.some(function (c) { return c.x.indexOf(ext(reste[i].n)) >= 0; })) continue;
      var bi = sorteBios(reste[i].n, await reste[i].tete(TETE), reste[i].t); if (!bi) continue;
      var o = []; await reste[i].lis(function (p) { o.push(p); });
      await ecrire('bios', bi, { n: bi, nom: reste[i].n, d: await new Blob(o).arrayBuffer() }); bios.push(bi); reste.splice(i, 1);
    }
    /* les listes de disques (.m3u) */
    var m3us = reste.filter(function (s) { return ext(s.n) === 'm3u'; });
    for (i = 0; i < m3us.length; i++) {
      var m = m3us[i]; reste.splice(reste.indexOf(m), 1);
      var lignes = texteDe(await m.tete(20000)).split(/\r?\n/).map(function (l) { return l.trim(); }).filter(function (l) { return l && l[0] !== '#'; }).map(base1), tout = [], k0 = null, dur = [];
      for (var q = 0; q < lignes.length; q++) {
        var d = prend(lignes[q]); if (!d) { dur.push(lignes[q]); continue; }
        if (ext(d.n) === 'cue') { var z = await duCue(d); if (z.manque) dur = dur.concat(z.manque); else { tout = tout.concat(z.fich); k0 = k0 || z.cons; } }
        else { tout.push(d); k0 = k0 || sorteDisque(await d.tete(TETE)).cons; }
      }
      if (dur.length) rates.push(m.n + ' : il manque ' + dur.join(', ') + '. Choisis tous les fichiers ensemble.');
      else prets.push({ nom: nomme(m.n), cons: k0, disque: true, fich: [srcTexte(m.n, lignes.join('\n') + '\n')].concat(tout) });
    }
    var cues = reste.filter(function (s) { return ext(s.n) === 'cue'; });
    for (i = 0; i < cues.length; i++) {
      reste.splice(reste.indexOf(cues[i]), 1);
      var c = await duCue(cues[i]);
      if (c.manque) rates.push(cues[i].n + ' : il manque ' + c.manque.join(', ') + '. Choisis le .cue et le .bin ensemble.');
      else prets.push({ nom: nomme(cues[i].n), cons: c.cons, disque: true, fich: c.fich });
    }
    /* le reste, un par un */
    for (i = 0; i < reste.length; i++) {
      var s = reste[i], x = ext(s.n), u = await s.tete(TETE);
      var c2 = CONS.filter(function (c) { return c.x.indexOf(x) >= 0; })[0];
      if (x === 'md' && estTexte(u)) { if (!archive) inconnus.push(s.n); continue; }
      if (c2) { prets.push({ nom: nomme(s.n), cons: c2.k, disque: c2.k === 'psx', fich: [s] }); continue; }
      var g = sorteDisque(u), k2 = g.cons || g.brut ? null : sorteCartouche(u, s.t);
      if (k2) { prets.push({ nom: nomme(s.n), cons: k2, fich: [s] }); continue; }
      if (x === 'bin' || x === 'img' || x === 'mdf') {
        if (g.brut || g.cons || s.t > 12e6) {    // un disque sans son .cue : on lui en fait un, avec une seule piste
          var mode = g.brut ? 'MODE' + (g.mode === 2 ? 2 : 1) + '/2352' : 'MODE1/2048';
          prets.push({ nom: nomme(s.n), cons: g.cons, disque: true, fich: [srcTexte(sansExt(s.n) + '.cue', 'FILE "' + s.n + '" BINARY\n  TRACK 01 ' + mode + '\n    INDEX 01 00:00:00\n'), s] });
        } else if (s.t >= 1024 && lot.length === 1) prets.push({ nom: nomme(s.n), cons: null, fich: [s] });
        else inconnus.push(s.n);
        continue;
      }
      if (DISQUES.indexOf(x) >= 0 && x !== 'ccd' && x !== 'toc') { prets.push({ nom: nomme(s.n), cons: g.cons, disque: true, fich: [s] }); continue; }
      if (g.cons || g.brut) { prets.push({ nom: nomme(s.n), cons: g.cons, disque: true, fich: [s] }); continue; }
      if (!archive || !/^(txt|nfo|jpg|jpeg|png|gif|pdf|htm|html|url|sub|ccd|toc|log|sfv|md5|xml|dat|diz|sav|srm|exe|bat|ini|db)$/.test(x)) inconnus.push(s.n);
    }
    for (i = avant; i < prets.length; i++) prets[i].ou = archive;
  }

  /* disque 1, disque 2… du même jeu : on en fait un seul jeu, et le menu du jeu permet de changer de disque */
  var NO_DISQUE = /[\s_\-]*[(\[]?\b(?:disc|disk|disque|cd)[\s_\-]*([1-9]|[a-d])\b(?:\s*(?:of|de|sur)\s*\d)?[)\]]?/i;
  function reunis(l) {
    var g = {}, r = [];
    l.forEach(function (p) {
      var m = p.disque && ext(p.fich[0].n) !== 'm3u' && NO_DISQUE.exec(p.nom); if (!m) { r.push(p); return; }
      var k = (p.cons || '?') + '|' + cleNom(p.nom.replace(NO_DISQUE, ' ')); p.no = m[1].toLowerCase(); p.seul = p.nom.replace(NO_DISQUE, ' ').replace(/\s+/g, ' ').replace(/[\s\-_]+$/, '').trim();
      if (!g[k]) { g[k] = []; r.push(g[k]); } g[k].push(p);
    });
    return r.map(function (x) {
      if (!Array.isArray(x)) return x;
      var nos = {}; x.forEach(function (p) { nos[p.no] = 1; });
      if (x.length < 2 || Object.keys(nos).length < x.length) return x.length === 1 ? x[0] : x;
      x.sort(function (a, b) { return a.no < b.no ? -1 : 1; });
      var fich = [], lignes = [];
      x.forEach(function (p, i) { var d = 'd' + (i + 1) + '/'; lignes.push(d + p.fich[0].n); p.fich.forEach(function (f) { fich.push({ n: d + f.n, t: f.t, tete: f.tete, lis: f.lis }); }); });
      return { nom: x[0].seul, cons: x[0].cons, cs: x[0].cs, reg: x[0].reg, disque: true, nd: x.length, fich: [srcTexte(x[0].seul + '.m3u', lignes.join('\n') + '\n')].concat(fich) };
    }).reduce(function (t, x) { return t.concat(x); }, []);
  }

  /* garder un jeu dans le téléphone, morceau par morceau */
  async function range(p) {
    var id = idDe(p.cons, p.nom), total = p.fich.reduce(function (s, f) { return s + f.t; }, 0), fait = 0, fich = [];
    await oter('fichiers', morceauxDe(id));
    async function garde(f, i, pieces) {
      var m = 0, t = 0, sac = [], ns = 0;
      async function ecris(d) { await ecrire('fichiers', [id, i, m], d); m++; }
      await f.lis(async function (u) {
        if (pieces) { sac.push(u); ns += u.length; if (ns >= PIECE) { await ecris(new Blob(sac)); sac = []; ns = 0; } }
        else await ecris(u.byteOffset === 0 && u.byteLength === u.buffer.byteLength ? u.buffer : u.slice().buffer);
        t += u.length; fait += u.length;
        if (total > 3e7) toast('J’ajoute ' + titreDe(p.nom) + '… ' + Math.min(99, Math.floor(fait / total * 100)) + ' %', true);
      });
      if (ns) await ecris(new Blob(sac));
      var o = { n: f.n, t: t, m: m }; if (pieces) o.b = PIECE; return o;
    }
    try {
      for (var i = 0; i < p.fich.length; i++) {
        var f = p.fich[i], r = null, debut = fait;
        if (p.disque && f.t >= GROS) try { r = await garde(f, i, true); } catch (e) { if (/quota|zip/i.test(e.name + e.message)) throw e; console.warn(e); fait = debut; await oter('fichiers', IDBKeyRange.bound([id, i], [id, i, []])); }
        if (!r) r = await garde(f, i, false);
        if (f.t && r.t !== f.t) throw new Error('zip');
        fich.push(r);
      }
    } catch (e) { await oter('fichiers', morceauxDe(id)).catch(function () {}); throw e; }
    var vieux = await lire('jeux', id);
    var j = { id: id, nom: p.nom, titre: vieux ? vieux.titre : titreDe(p.nom), cons: p.cons, disque: !!p.disque, main: fich[0].n, fich: fich, taille: fait, ajout: Date.now() }; if (p.nd) j.nd = p.nd; if (p.cs) j.cs = p.cs; if (p.reg) j.reg = p.reg;
    if (vieux) { j.joue = vieux.joue; if (vieux.img) j.img = vieux.img; }
    await ecrire('jeux', id, j);
    return j;
  }

  /* ---------- les pochettes, en arrière-plan ---------- */
  var cherche = false;
  async function pochettes() {
    if (cherche) return; cherche = true;
    try {
      for (;;) {
        var j = (await tous('jeux')).filter(function (x) { return !x.img && !x.sansImg; })[0]; if (!j) break;
        var p; try { p = await pochetteDe(j.cons, j.nom); } catch (e) { if (e.message === 'image') p = null; else break; }
        var n = await lire('jeux', j.id); if (!n) continue;
        if (p) n.img = p.d; else n.sansImg = VERSION;
        await ecrire('jeux', n.id, n);
        jeux = jeux.map(function (x) { return x.id === n.id ? n : x; });
        if (p) { var b = document.querySelector('.jeu[data-id="' + n.id + '"]'); if (b) b.replaceWith(tuile(n)); }
      }
    } catch (e) { console.warn(e); }
    cherche = false;
  }

  /* ---------- les réglages ---------- */
  $('#b-regl').addEventListener('click', async function () {
    var b = await cles('bios'), tot = jeux.reduce(function (s, j) { return s + j.taille; }, 0);
    function ligne(nom, r, si) { return el('li', {}, [el('span', { texte: nom }), el('em', { texte: b.some(function (n) { return r.test(n); }) ? 'ajouté' : si })]); }
    feuille('Réglages', [
      el('h2', { texte: 'Réglages' }),
      el('h3', { texte: 'BIOS des consoles' }),
      el('p', { 'class': 'pale', texte: 'Un BIOS est un fichier qui vient de la console. Il n’y en a pas dans Émupro : tu prends celui de ta console.' }),
      el('ul', { 'class': 'lignes' }, [
        ligne('Sega CD et 32X sur disque', /^bios_CD_/, 'il en faut un'),
        ligne('PlayStation', /^scph/, 'pas obligatoire'),
        ligne('Sega Saturn', /^saturn/, 'conseillé')
      ]),
      el('div', { 'class': 'boutons' }, [bouton('Ajouter un BIOS', 'doux', choisir)]),
      el('h3', { texte: 'Dans ton iPhone' }),
      el('p', { 'class': 'pale', texte: jeux.length ? (jeux.length > 1 ? jeux.length + ' jeux' : '1 jeu') + ', ' + mo(tot) + '. Tout reste dans ton iPhone, rien n’est envoyé. Si tu effaces l’app Émupro de l’écran d’accueil, les jeux et les sauvegardes partent avec.' : 'Aucun jeu encore. Tout ce que tu mets reste dans ton iPhone.' }),
      el('p', { 'class': 'pale', texte: 'Pour les pochettes, Émupro demande l’image à la banque libretro sur internet, avec le nom du jeu seulement.' }),
      el('h3', { texte: 'Crédits' }),
      el('p', { 'class': 'pale', html: 'Émupro ' + VERSION + ' est gratuit et sans publicité. Il roule avec <a href="https://github.com/EmulatorJS/EmulatorJS" target="_blank" rel="noopener">EmulatorJS</a> et les moteurs libretro. <a href="licences.html" target="_blank" rel="noopener">Licences et code</a>' }),
      el('div', { 'class': 'boutons' }, [bouton('Fermer', 'plein', ferme)])
    ]);
  });

  /* ---------- le départ ---------- */
  CONS.forEach(function (c) { $('#liste-cons').appendChild(el('li', { c: c.c }, [el('i'), document.createTextNode(c.n)])); });
  avis();
  window.Biblio = { charge: charge, ajoute: ajoute, toast: toast, ferme: ferme, feuille: feuille, bouton: bouton, el: el, quand: quand };
  var ici = null; try { ici = JSON.parse(sessionStorage.getItem('ici')); sessionStorage.removeItem('ici'); } catch (e) {}
  if (ici) filtre = ici[0];
  charge().then(async function () {
    if (ici) scrollTo(0, ici[1]);          // on revient d'un jeu : la liste est à la même place
    /* un ajout coupé en deux laisse des morceaux : on les enlève */
    var la = {}; jeux.forEach(function (j) { la[j.id] = 1; });
    var vus = {}; (await cles('fichiers')).forEach(function (k) { if (!la[k[0]]) vus[k[0]] = 1; });
    for (var id in vus) if (!occupe) await oter('fichiers', morceauxDe(id));
    pochettes();
    var o = null; try { o = sessionStorage.getItem('ouvre'); sessionStorage.removeItem('ouvre'); } catch (e) {}
    var jo = jeux.filter(function (j) { return j.id === o; })[0]; if (jo) ouvre(jo);
  }).catch(function (e) { console.error(e); toast('La mémoire de ton iPhone ne répond pas. Si tu es en navigation privée, ouvre un onglet normal.', true); });
  addEventListener('online', pochettes);
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(function () {});
})();
