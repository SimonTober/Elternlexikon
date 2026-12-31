/* Elternlexikon – Oberfläche */
(function () {
  "use strict";

  var W = window.WISSEN;
  // Zusätzliche Suchwörter für Großeltern und werdende Eltern (wissen.js wird automatisch erzeugt, daher hier)
  // (Zusätzliche Suchwörter stehen seit 18.12.2026 in suchhilfe.js)
  var INDEX = Suche.baueIndex(W);
  var NACH_ID = {};
  W.artikel.forEach(function (a) { NACH_ID[a.id] = a; });

  var FRAGEN_ALLE = [
    "Ich schreie mein Kind an", "Sind Belohnungen schlecht?", "Kind haut mich", "Kind kaut Nägel", "Wie lobe ich richtig?",
    "Kind trödelt beim Aussteigen", "Kind will nicht schlafen", "Mein Kind hat Angst im Dunkeln", "Wutanfall im Supermarkt",
    "Geschwister streiten ständig", "Wie viel Handyzeit ist okay?", "Kind isst kein Gemüse", "Wann ist mein Kind schulreif?",
    "Kind lügt", "Baby schreit viel", "Kind hat Fieber", "Wie erkläre ich den Tod?", "Mein Kind wird gemobbt",
    "Ich bin am Ende meiner Kräfte", "Kita-Eingewöhnung klappt nicht"
  ];
  // Täglich wechselnde Auswahl, damit die Startseite lebendig bleibt (gleicher Tag = gleiche Fragen)
  var BEISPIELE = (function () {
    var tag = Math.floor(Date.now() / 86400000), liste = FRAGEN_ALLE.slice(), aus = [];
    for (var k = 0; k < 6 && liste.length; k++) { var i = (tag * 7 + k * 5) % liste.length; aus.push(liste.splice(i, 1)[0]); }
    return aus;
  })();

  var zustand = {
    q: "",
    filter: { alter: new Set(), bereich: new Set(), podcast: new Set() }
  };

  /* ---------- Speicher (nur auf diesem Gerät) ---------- */
  function lies(key, fallback) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function schreib(key, wert) {
    try { localStorage.setItem(key, JSON.stringify(wert)); } catch (e) { /* privater Modus o. Ä. */ }
  }
  // Vorschau-Modus „Schwangerschaft & Geburt“: nur auf Geräten, die den versteckten Link #/vorschau/geburt geöffnet haben
  // Seit 09.12.2026 für alle an: „Die Friedliche Geburt“ (Daten in vorschau/geburt*.js, werden in index.html vor app.js geladen)
  var VG_AN = true, vgAktiv = false;
  var favoriten = lies("favoriten", []).filter(function (id) { return NACH_ID[id] || VG_AN; });
  var verlauf = lies("verlauf", []).filter(function (id) { return NACH_ID[id] || VG_AN; });

  function istFavorit(id) { return favoriten.indexOf(id) >= 0; }
  function toggleFavorit(id) {
    if (istFavorit(id)) favoriten = favoriten.filter(function (x) { return x !== id; });
    else favoriten.unshift(id);
    schreib("favoriten", favoriten);
    zeigeFavZahl();
  }
  function merkeBesuch(id) {
    verlauf = [id].concat(verlauf.filter(function (x) { return x !== id; })).slice(0, 8);
    schreib("verlauf", verlauf);
  }


  /* ---------- „Hat’s geholfen?“: ausprobierte Tipps (nur auf diesem Gerät) ----------
   * „tipps“ = { Artikel-ID: [{ x: Wortlaut, t: abgehakt am, a: "" | "ja" | "nein", w: frühestens wieder fragen, alt: Datum unbekannt }] }
   * Gemerkt wird der Wortlaut, weil sich die Reihenfolge der Tipps bei Artikel-Updates ändert.
   * „erledigt“ (Artikel-ID → Nummern der Tipps) wird daraus abgeleitet. */
  var FRAGE_NACH = 3 * 864e5;
  // Hier fragt Eli nie nach: Krisen, Verlust, Gewalt, akute Krankheit (dazu alle Themen rund um Schwangerschaft und Geburt)
  var FRAGE_NIE = ["fieber", "erste-hilfe", "atemwegsinfekte-husten", "kita-gewalt-verdacht-kinderschutz", "uebergriffe-schutz", "eltern-psyche-hilfe", "erschoepfte-eltern",
    "essstoerungen", "schock-trauma-begleiten", "psychische-gesundheit-kind", "krise-krankheit-familie", "tod-trauer", "kinderwunsch-verlust", "zwaenge-kind", "drogen-alkohol-rauchen",
    "mobbing", "rassismus", "krieg-nachrichten-kinder", "trennung-scheidung", "vorsorge-erbrecht", "kind-mit-behinderung"];
  function fragbar(a) { return !!a && !a.sensibel && FRAGE_NIE.indexOf(a.id) < 0 && VG_LEISE.indexOf(a.id) < 0 && (a.bereiche || [])[0] !== "schwangerschaft-geburt"; }
  function tippsSchreiben(alle) {
    var erl = lies("erledigt", {});
    Object.keys(alle).forEach(function (id) {
      if (!alle[id].length) { delete alle[id]; delete erl[id]; return; }
      var a = NACH_ID[id];
      if (a) erl[id] = alle[id].map(function (e) { return (a.tipps || []).indexOf(e.x); }).filter(function (i) { return i >= 0; });
    });
    schreib("tipps", alle); schreib("erledigt", erl);
  }
  // Beim Start: früher abgehakte Tipps übernehmen und Nummern an geänderte Artikel anpassen
  function tippsAbgleichen() {
    var alle = lies("tipps", {}), erl = lies("erledigt", {});
    Object.keys(erl).forEach(function (id) {
      var a = NACH_ID[id];
      if (!a || alle[id]) return;
      alle[id] = (erl[id] || []).filter(function (i) { return a.tipps && a.tipps[i]; }).map(function (i) { return { x: a.tipps[i], t: Date.now(), a: "", alt: true }; });
    });
    tippsSchreiben(alle);
  }
  function heuteTag() { return new Date().toDateString(); }
  // Der am längsten offene Tipp, nach dem Eli jetzt fragen darf. Höchstens eine Frage am Tag.
  function offeneFrage() {
    if (lies("tippsGefragt", "") === heuteTag()) return null;
    var alle = lies("tipps", {}), beste = null;
    Object.keys(alle).forEach(function (id) {
      if (!fragbar(NACH_ID[id])) return;
      alle[id].forEach(function (e, k) {
        if (!e.a && Date.now() >= Math.max(e.t + FRAGE_NACH, e.w || 0) && (!beste || e.t < beste.e.t)) beste = { id: id, k: k, e: e };
      });
    });
    return beste;
  }
  function frageKarte() {
    var f = offeneFrage();
    if (!f) return "";
    var tage = Math.floor((Date.now() - f.e.t) / 864e5), ziel = esc(f.id + "|" + f.k);
    return '<section class="frage" id="frage" tabindex="-1" aria-labelledby="frage-titel"><h2 id="frage-titel">Hat’s geholfen?</h2>' +
      '<p class="frage-tipp">' + esc(ersterSatz(f.e.x) || f.e.x) + "</p>" +
      '<p class="frage-meta">' + (f.e.alt ? "Von dir ausprobiert" : "Vor " + tage + " Tagen ausprobiert") + ' · <a href="#/artikel/' + encodeURIComponent(f.id) + '">' + esc(NACH_ID[f.id].titel) + "</a></p>" +
      '<div class="frage-wahl"><button type="button" data-frage="ja" data-tipp="' + ziel + '">Ja, klappt</button><button type="button" data-frage="nein" data-tipp="' + ziel + '">Eher nicht</button>' +
      '<button type="button" class="frage-spaeter" data-frage="" data-tipp="' + ziel + '" aria-label="Später fragen">Später</button></div></section>';
  }
  // Ein anderer, noch nicht ausprobierter Tipp: erst aus demselben Artikel, dann aus verwandten
  function andererTipp(id) {
    var alle = lies("tipps", {}), start = NACH_ID[id], gruppen = kinderAlterGruppen(), fund = null;
    if (!start) return null;
    [start].concat((start.verwandt || []).map(function (v) { return NACH_ID[v]; }).filter(function (a) { return fragbar(a) && passtZuAlter(a, gruppen); })).some(function (a) {
      var schon = (alle[a.id] || []).map(function (e) { return e.x; });
      var t = (a.tipps || []).filter(function (x) { return schon.indexOf(x) < 0; })[0];
      if (t) fund = { a: a, x: t };
      return !!t;
    });
    return fund;
  }
  function tippAntwort(ziel, antwort) {
    var z = ziel.split("|"), alle = lies("tipps", {}), e = (alle[z[0]] || [])[Number(z[1])];
    if (!e) return;
    e.a = antwort;
    if (!antwort) e.w = Date.now() + FRAGE_NACH;
    tippsSchreiben(alle);
  }
  // Karte auf der Startseite nach der Antwort
  function frageDanach(id, antwort) {
    if (antwort === "ja") return "<h2>Schön!</h2><p class=\"frage-tipp\">Der Tipp steht jetzt unter „Das klappt bei uns“.</p>" +
      '<a class="frage-link" href="#/favoriten" data-zu-klappt>Ansehen ›</a>';
    var n = andererTipp(id);
    if (!n) return "<h2>Schade</h2><p class=\"frage-tipp\">Nicht jeder Tipp passt zu jedem Kind. Zu diesem Thema hast du schon alles ausprobiert.</p>" +
      '<a class="frage-link" href="#/artikel/' + encodeURIComponent(id) + '">Podcast-Stellen dazu nachhören ›</a>';
    return "<h2>Schade. Vielleicht passt das besser:</h2><p class=\"frage-tipp\">" + tippHtml(n.x) + "</p>" +
      (n.a.medizinisch ? '<p class="frage-meta">Allgemeine Information, kein ärztlicher Rat. Bei Sorgen frag deine Kinderärztin oder deinen Kinderarzt.</p>' : "") +
      '<a class="frage-link" href="#/artikel/' + encodeURIComponent(n.a.id) + '">Zum Artikel „' + esc(n.a.titel) + "“ ›</a>";
  }
  // Merkliste: ausprobierte Tipps, sortiert nach Antwort
  function tippAbschnitte() {
    var alle = lies("tipps", {}), html = { ja: "", "": "", nein: "" }, zahl = { ja: 0, "": 0, nein: 0 };
    Object.keys(alle).forEach(function (id) {
      var a = NACH_ID[id];
      if (!a) return;
      Object.keys(html).forEach(function (art) {
        var li = alle[id].map(function (e, k) {
          if ((e.a || "") !== art) return "";
          var ziel = esc(id + "|" + k); zahl[art]++;
          return "<li><div><span>" + esc(e.x) + "</span>" + (!art && fragbar(a)
            ? '<div class="tipp-frage"><span>Hat’s geholfen?</span><button type="button" data-tipp-antwort="ja" data-tipp="' + ziel + '">Ja</button><button type="button" data-tipp-antwort="nein" data-tipp="' + ziel + '">Eher nicht</button></div>' : "") +
            '</div><button type="button" class="tipp-weg" data-tipp-weg="' + ziel + '" aria-label="Tipp aus der Liste nehmen">×</button></li>';
        }).join("");
        if (li) html[art] += '<li><a class="tipp-art" href="#/artikel/' + encodeURIComponent(id) + '">' + esc(a.titel) + "</a><ul>" + li + "</ul></li>";
      });
    });
    function liste(art) { return '<ul class="ausprobiert-liste">' + html[art] + "</ul>"; }
    return {
      klappt: zahl.ja,
      html: (zahl.ja ? '<section class="ausprobiert klappt" id="klappt"><h2>Das klappt bei uns</h2><p class="muted">' + (zahl.ja === 1 ? "Ein Tipp, der" : zahl.ja + " Tipps, die") + " dir geholfen " + (zahl.ja === 1 ? "hat" : "haben") + ".</p>" + liste("ja") + "</section>" : "") +
        (zahl[""] ? '<section class="ausprobiert"><h2>Ausprobierte Tipps</h2><p class="muted">Mit × nimmst du einen Tipp wieder aus der Liste.</p>' + liste("") + "</section>" : "") +
        (zahl.nein ? '<details class="ausprobiert ausprobiert-nein"><summary>Hat nicht gepasst (' + zahl.nein + ")</summary>" + liste("nein") + "</details>" : "")
    };
  }

  /* ---------- Eli: immer genau das Logo (große und kleine Eule), nie abgewandelt ---------- */
  var ELI_LOGO = '<rect width="160" height="160" rx="36" fill="#5a49b0"/><rect x="86" y="20" width="56" height="38" rx="15.8" fill="#F5F3FA"/><path d="M98 56l-4 14 16-14z" fill="#F5F3FA"/><g transform="translate(114 40)"><path class="pulse" d="M0 12C-16 2-16-10-8-10c4 0 6 3 8 6 2-3 4-6 8-6 8 0 8 12-8 22z" fill="#E2603A"/></g><g transform="translate(8 42.8) scale(0.6)"><path d="M58 48C48 44 41 36 41 27c0-5 4-7 8-4 6 5 12 11 19 17z" fill="#CFC4F0"/><g transform="translate(160 0) scale(-1 1)"><path d="M58 48C48 44 41 36 41 27c0-5 4-7 8-4 6 5 12 11 19 17z" fill="#CFC4F0"/></g><ellipse cx="80" cy="92" rx="46" ry="50" fill="#F5F3FA"/><ellipse cx="80" cy="112" rx="27" ry="28" fill="#ECE7FB"/><path d="M64 106q4 5 8 0q4 5 8 0q4 5 8 0q4 5 8 0M68 118q4 5 8 0q4 5 8 0q4 5 8 0" fill="none" stroke="#D6CCF3" stroke-width="2.6" stroke-linecap="round"/><ellipse class="wing" cx="40" cy="100" rx="12" ry="27" fill="#DCD3F5"/><ellipse class="wing" cx="120" cy="100" rx="12" ry="27" fill="#DCD3F5"/><circle cx="62" cy="67" r="24" fill="#E6DFF9"/><circle cx="98" cy="67" r="24" fill="#E6DFF9"/><circle cx="62" cy="67" r="15" fill="#fff"/><g class="eye"><circle cx="63" cy="68" r="9.3" fill="#2A2350"/><circle cx="60" cy="64" r="3.3" fill="#fff"/><circle cx="66" cy="71" r="1.5" fill="#fff"/></g><circle cx="98" cy="67" r="15" fill="#fff"/><g class="eye"><circle cx="99" cy="68" r="9.3" fill="#2A2350"/><circle cx="96" cy="64" r="3.3" fill="#fff"/><circle cx="102" cy="71" r="1.5" fill="#fff"/></g><ellipse cx="46" cy="83" rx="6" ry="4.5" fill="#F4A8B8" opacity=".9"/><ellipse cx="114" cy="83" rx="6" ry="4.5" fill="#F4A8B8" opacity=".9"/><path d="M75 80q5-3 10 0q-2 7-5 9q-3-2-5-9z" fill="#F2B84B"/><path d="M64 140v8m-4-2l4 2 4-2M96 140v8m-4-2l4 2 4-2" stroke="#F2B84B" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g><g transform="translate(79.2 84.88) scale(0.36)"><g class="bob"><path d="M58 48C48 44 41 36 41 27c0-5 4-7 8-4 6 5 12 11 19 17z" fill="#EBAA8E"/><g transform="translate(160 0) scale(-1 1)"><path d="M58 48C48 44 41 36 41 27c0-5 4-7 8-4 6 5 12 11 19 17z" fill="#EBAA8E"/></g><ellipse cx="80" cy="92" rx="46" ry="50" fill="#F6C7B0"/><ellipse cx="80" cy="112" rx="27" ry="28" fill="#FCEAE1"/><path d="M64 106q4 5 8 0q4 5 8 0q4 5 8 0q4 5 8 0M68 118q4 5 8 0q4 5 8 0q4 5 8 0" fill="none" stroke="#F2C3AE" stroke-width="2.6" stroke-linecap="round"/><ellipse class="wing" cx="40" cy="100" rx="12" ry="27" fill="#EBAA8E"/><ellipse class="wing" cx="120" cy="100" rx="12" ry="27" fill="#EBAA8E"/><circle cx="62" cy="67" r="24" fill="#FBE1D4"/><circle cx="98" cy="67" r="24" fill="#FBE1D4"/><circle cx="62" cy="67" r="15" fill="#fff"/><g class="eye"><circle cx="63" cy="68" r="9.3" fill="#2A2350"/><circle cx="60" cy="64" r="3.3" fill="#fff"/><circle cx="66" cy="71" r="1.5" fill="#fff"/></g><circle cx="98" cy="67" r="15" fill="#fff"/><g class="eye"><circle cx="99" cy="68" r="9.3" fill="#2A2350"/><circle cx="96" cy="64" r="3.3" fill="#fff"/><circle cx="102" cy="71" r="1.5" fill="#fff"/></g><ellipse cx="46" cy="83" rx="6" ry="4.5" fill="#F4A8B8" opacity=".9"/><ellipse cx="114" cy="83" rx="6" ry="4.5" fill="#F4A8B8" opacity=".9"/><path d="M75 80q5-3 10 0q-2 7-5 9q-3-2-5-9z" fill="#F2B84B"/><path d="M64 140v8m-4-2l4 2 4-2M96 140v8m-4-2l4 2 4-2" stroke="#F2B84B" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g></g>';
  function eliLogo(cls, ohneKachel) { return '<svg class="eli ' + (cls || "") + '" viewBox="0 0 160 160" aria-hidden="true">' + (ohneKachel ? ELI_LOGO.replace(/^<rect[^>]*>/, "") : ELI_LOGO) + "</svg>"; }

  /* ---------- Helfer ---------- */
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function sicherUrl(u) { return /^https?:\/\//i.test(u || "") ? u : ""; }
  function datumDe(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    return m ? m[3] + "." + m[2] + "." + m[1] : esc(iso);
  }
  function podcastsVon(a) {
    var s = new Set();
    (a.sichtweisen || []).forEach(function (x) { s.add(x.podcast); });
    (a.quellen || []).forEach(function (x) { s.add(x.podcast); });
    return Array.from(s).filter(function (p) { return W.podcasts[p]; });
  }
  var MONOGRAMM = { mutti: "M", artgerecht: "a", gfk: "F", wunschkind: "W", kinderdolmetscher: "K", friedlichegeburt: "G", hebammensalon: "H" };
  function monogramm(key) { return '<span class="pod-mark" aria-hidden="true">' + esc(MONOGRAMM[key] || "?") + "</span>"; }
  function podLabel(key, kurz) {
    var p = W.podcasts[key];
    if (!p) return "";
    return '<span class="pod pod-' + esc(key) + '">' + monogramm(key) + esc(kurz ? kurzName(key) : p.name) + "</span>";
  }
  function kurzName(key) {
    return { mutti: "Mutti ist die Beste", artgerecht: "artgerecht", gfk: "Familie Verstehen", wunschkind: "Wunschkind", kinderdolmetscher: "Kinderdolmetscher", friedlichegeburt: "Friedliche Geburt", hebammensalon: "Hebammensalon" }[key] || (W.podcasts[key] || {}).name || key;
  }
  /* ---------- Plattform-Buttons ---------- */
  var LOGOS = {
    spotify: '<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11.500" fill="currentColor"/><g class="arc" fill="none" stroke-width="2" stroke-linecap="round"><path d="M5.800 9c4.100-1.100 8.800-.8 12.300 1.300"/><path d="M6.600 12.400c3.500-.9 7-.6 10 1.200"/><path d="M7.400 15.600c2.700-.7 5.300-.4 7.600.9"/></g></svg>',
    apple: '<svg aria-hidden="true" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"><path d="M7.200 14.700a5.600 5.600 0 1 1 9.600 0"/><path d="M4.600 17.300a9.200 9.200 0 1 1 14.800 0"/></g><circle cx="12" cy="10.800" r="2.300" fill="currentColor"/><path d="M12 13.800c-1.200 0-1.900.9-1.900 1.900l.3 3.700c.1.900.7 1.400 1.600 1.400s1.500-.5 1.600-1.400l.3-3.700c0-1-.7-1.900-1.900-1.900z" fill="currentColor"/></svg>',
    web: '<svg aria-hidden="true" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></g></svg>'
  };
  function plattformBtn(art, url, text) {
    return '<a class="plat-btn plat-' + art + '" href="' + esc(url) + '" target="_blank" rel="noopener">' + LOGOS[art] + "<span>" + esc(text) + "</span></a>";
  }

  /* ---------- Folgen & Player ---------- */
  var FOLGEN = window.FOLGEN || {};
  var VORLAUF = 15; // Sekunden früher starten: Werbung wird dynamisch eingefügt, die Stelle kann sich leicht verschieben

  function folgeInfo(podcast, nr) {
    return (FOLGEN[podcast] || {})[String(nr)] || null;
  }
  function audioVon(s) {
    var f = folgeInfo(s.podcast, s.nr);
    return f ? sicherUrl(f.a) : "";
  }
  function sekunden(t) {
    var teile = String(t || "0").split(":").map(Number);
    return teile.reduce(function (acc, x) { return acc * 60 + (isNaN(x) ? 0 : x); }, 0);
  }
  function zeit(sek) {
    if (!isFinite(sek)) return "–";
    sek = Math.max(0, Math.floor(sek));
    var h = Math.floor(sek / 3600), m = Math.floor(sek % 3600 / 60), s = sek % 60;
    return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
  }

  // Cover der Podcasts (liegen in cover/, gehören den jeweiligen Podcasts)
  var COVER = { mutti: { src: "cover/mutti.jpg", w: 500 }, artgerecht: { src: "cover/artgerecht.webp", w: 800, t: "image/webp" }, gfk: { src: "cover/gfk.jpg", w: 447 }, wunschkind: { src: "cover/wunschkind.jpg", w: 447 }, kinderdolmetscher: { src: "cover/kinderdolmetscher.jpg", w: 600 }, friedlichegeburt: { src: "cover/friedlichegeburt.jpg", w: 600 }, hebammensalon: { src: "cover/hebammensalon.jpg", w: 600 } };
  var TEMPOS = [1, 1.25, 1.5, 2];
  var gehoert = lies("gehoert", {});
  function istGehoert(k) { return !!gehoert[k]; }
  // Erschienen in den letzten 7 Tagen
  function istNeu(d) { return !!d && (Date.now() - new Date(d + "T12:00:00").getTime()) < 7.5 * 864e5; }
  function wannText(d) {
    var tage = Math.round((new Date(new Date().toDateString()) - new Date(d + "T00:00:00")) / 864e5);
    return tage <= 0 ? "Heute" : tage === 1 ? "Gestern" : "Vor " + tage + " Tagen";
  }
  /* ---------- Im großen Player: Shownotes und Eli-Themen zur Folge ---------- */
  var NOTIZ_CACHE = {}, QUELLEN_NACH_FOLGE = null;
  function quellenZurFolge(p, nr) {
    if (!QUELLEN_NACH_FOLGE) {
      QUELLEN_NACH_FOLGE = {};
      W.artikel.forEach(function (a) {
        (a.quellen || []).forEach(function (q) {
          var k = q.podcast + "|" + q.nr, l = QUELLEN_NACH_FOLGE[k] || (QUELLEN_NACH_FOLGE[k] = []);
          var e = l.filter(function (x) { return x.a === a; })[0];
          if (!e) l.push(e = { a: a, min: [] });
          if (q.minute && e.min.indexOf(q.minute) < 0) e.min.push(q.minute);
        });
      });
      Object.keys(QUELLEN_NACH_FOLGE).forEach(function (k) {
        QUELLEN_NACH_FOLGE[k].forEach(function (e) { e.min.sort(function (x, y) { return sekunden(x) - sekunden(y); }); });
        QUELLEN_NACH_FOLGE[k].sort(function (x, y) { return sekunden(x.min[0] || "99:00:00") - sekunden(y.min[0] || "99:00:00"); });
      });
    }
    return QUELLEN_NACH_FOLGE[p + "|" + nr] || [];
  }
  function ladeNotizen(p) {
    if (!NOTIZ_CACHE[p]) NOTIZ_CACHE[p] = fetch("shownotes/" + encodeURIComponent(p) + ".json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(function () { delete NOTIZ_CACHE[p]; return {}; });
    return NOTIZ_CACHE[p];
  }
  var URL_RE = /(https?:\/\/[^\s<>"')\]]+|www\.[^\s<>"')\]]+)/gi;
  function mitLinks(text) {
    return String(text).split(URL_RE).map(function (teil, i) {
      if (i % 2 === 0) return esc(teil);
      var nach = /[.,;:!?]+$/.exec(teil), rest = nach ? nach[0] : "", url = rest ? teil.slice(0, -rest.length) : teil;
      var href = sicherUrl(/^www\./i.test(url) ? "https://" + url : url);
      if (!href) return esc(teil);
      var zeig = url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
      if (zeig.length > 42) zeig = zeig.slice(0, 40) + "…";
      return '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + esc(zeig) + "</a>" + esc(rest);
    }).join("");
  }
  function norm(t) { return String(t).toLowerCase().replace(/[^a-z0-9äöüß]+/g, " ").trim(); }
  function folgeNotizen(p, nr) {
    var box = $("#fp-notizen"), key = p + "|" + nr;
    box.dataset.folge = key;
    var themen = quellenZurFolge(p, nr);
    var eli = themen.length ? '<h3>Darum geht’s in Eli</h3><ul class="fp-eli">' + themen.slice(0, 12).map(function (e) {
      return '<li>' + (e.min[0] ? '<button type="button" class="fp-minute" data-fp-minute="' + esc(e.min[0]) + '" aria-label="Zu Minute ' + esc(e.min[0]) + ' springen">' + esc(e.min[0]) + "</button>" : "") +
        '<a href="#/artikel/' + encodeURIComponent(e.a.id) + '" data-fp-artikel>' + esc(e.a.titel) + '<span aria-hidden="true">›</span></a></li>';
    }).join("") + "</ul>" : "";
    box.innerHTML = '<div class="fp-shownotes" aria-busy="true"></div>' + eli;
    ladeNotizen(p).then(function (alle) {
      if (box.dataset.folge !== key) return;
      var text = alle[String(nr)], ziel = box.querySelector(".fp-shownotes");
      ziel.removeAttribute("aria-busy");
      if (!text) { ziel.remove(); return; }
      var absaetze = text.split(/\n\s*\n/), titel = norm((folgeInfo(p, nr) || {}).t || "");
      // Erste Zeile weglassen, wenn sie nur den Titel wiederholt
      if (absaetze.length > 1 && titel && titel.indexOf(norm(absaetze[0])) >= 0) absaetze.shift();
      ziel.innerHTML = "<h3>Über diese Folge</h3>" + '<div class="fp-text">' + absaetze.map(function (a) { return "<p>" + mitLinks(a).replace(/\n/g, "<br>") + "</p>"; }).join("") + "</div>" +
        (text.length > 420 ? '<button type="button" class="link-btn fp-mehr" data-fp-mehr aria-expanded="false">Weiterlesen</button>' : "");
      if (text.length <= 420) ziel.querySelector(".fp-text").classList.add("offen");
    });
  }
  $("#fp-notizen").addEventListener("click", function (e) {
    var t;
    if ((t = e.target.closest("[data-fp-mehr]"))) {
      var offen = $("#fp-notizen .fp-text").classList.toggle("offen");
      t.textContent = offen ? "Weniger" : "Weiterlesen"; t.setAttribute("aria-expanded", String(offen)); return;
    }
    if ((t = e.target.closest("[data-fp-minute]"))) {
      var a = player.audio, s = sekunden(t.dataset.fpMinute);
      if (isFinite(s)) { a.currentTime = s; if (a.paused) a.play().catch(function () {}); }
      return;
    }
    if (e.target.closest("[data-fp-artikel]")) player.schliesseVoll();
  });

  var player = {
    el: null, audio: null, aktuell: null, queue: [], qi: -1, info: null, tempo: Number(lies("tempo", 1)) || 1,
    init: function () {
      this.el = $("#player"); this.audio = $("#pl-audio");
      var self = this, a = this.audio;
      if (TEMPOS.indexOf(this.tempo) < 0) this.tempo = 1;
      $("#pl-expand").addEventListener("click", function () { self.oeffneVoll(); });
      $("#pl-title").addEventListener("click", function () { self.oeffneVoll(); });
      $(".pl-meta").addEventListener("click", function () { self.oeffneVoll(); });
      // Vollbild-Player
      $("#fp-close").addEventListener("click", function () { self.schliesseVoll(); });
      $("#fp-stop").addEventListener("click", function () { self.schliessen(); });
      $("#fp-toggle").addEventListener("click", function () { self.umschalten(); });
      $("#fp-back").addEventListener("click", function () { a.currentTime = Math.max(0, a.currentTime - 15); });
      $("#fp-fwd").addEventListener("click", function () { a.currentTime = a.currentTime + 15; });
      $("#fp-prev").addEventListener("click", function () { self.zurueck(); });
      $("#fp-next").addEventListener("click", function () { self.weiter(); });
      $("#fp-speed").addEventListener("click", function () {
        self.tempo = TEMPOS[(TEMPOS.indexOf(self.tempo) + 1) % TEMPOS.length]; schreib("tempo", self.tempo);
        a.playbackRate = self.tempo; self.voll();
      });
      $("#fp-timer").addEventListener("click", function () { self.timerWeiter(); });
      var fseek = $("#fp-seek"), fziehen = false;
      fseek.addEventListener("input", function () { fziehen = true; self.fzieht = true; $("#fp-time").textContent = zeit(fseek.value / 1000 * a.duration); });
      fseek.addEventListener("change", function () { if (isFinite(a.duration)) a.currentTime = fseek.value / 1000 * a.duration; fziehen = false; self.fzieht = false; });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("#fullplayer").hidden) self.schliesseVoll(); });
      a.addEventListener("ended", function () {
        self.alsGehoert(true);
        if (self.timerMinuten === "ende") { self.timerSetzen(0); toast("Folge zu Ende. Gute Nacht!"); return; }
        self.weiter();
      });
      $("#fp-gehoert").addEventListener("click", function () { self.alsGehoert(!istGehoert(self.folgeKey())); });
      a.addEventListener("ratechange", function () { self.positionState(); });
      a.addEventListener("seeked", function () { self.positionState(); });
      $("#pl-toggle").addEventListener("click", function () { self.umschalten(); });
      $("#pl-back").addEventListener("click", function () { a.currentTime = Math.max(0, a.currentTime - 15); });
      $("#pl-fwd").addEventListener("click", function () { a.currentTime = a.currentTime + 15; });
      $("#pl-close").addEventListener("click", function () { self.schliessen(); });
      var seek = $("#pl-seek"), ziehen = false;
      seek.addEventListener("input", function () { ziehen = true; $("#pl-time").textContent = zeit(seek.value / 1000 * a.duration); });
      seek.addEventListener("change", function () { if (isFinite(a.duration)) a.currentTime = seek.value / 1000 * a.duration; ziehen = false; });
      a.addEventListener("timeupdate", function () {
        $("#pl-time").textContent = zeit(a.currentTime);
        if (!ziehen && isFinite(a.duration)) seek.value = Math.round(a.currentTime / a.duration * 1000);
        self.voll();
        var jetzt = Date.now(); if (!self.psZeit || jetzt - self.psZeit > 1000) { self.psZeit = jetzt; self.positionState(); }
        if (!self.merkeZeit || jetzt - self.merkeZeit > 5000) { self.merkeZeit = jetzt; self.merke(); }
      });
      a.addEventListener("durationchange", function () { $("#pl-dur").textContent = zeit(a.duration); self.voll(); self.positionState(); });
      a.addEventListener("play", function () {
        self.el.classList.add("playing"); self.markiere(); self.voll(); a.playbackRate = self.tempo;
        if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "playing";
      });
      a.addEventListener("pause", function () {
        self.el.classList.remove("playing"); self.markiere(); self.voll();
        if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused";
      });
      a.addEventListener("error", function () {
        laedt(false);
        $("#pl-title").textContent = "Folge konnte nicht geladen werden (offline?)";
      });
      // Ladeanzeige: Folgen kommen vom Podcast-Server und brauchen oft ein paar Sekunden bis zum ersten Ton
      function laedt(an) { self.el.classList.toggle("laedt", an); document.body.classList.toggle("audio-laedt", an); }
      a.addEventListener("loadstart", function () { if (!a.paused || a.autoplay) laedt(true); });
      a.addEventListener("play", function () { if (a.readyState < 3) laedt(true); });
      a.addEventListener("waiting", function () { laedt(true); });
      ["playing", "pause", "canplaythrough", "emptied"].forEach(function (ev) { a.addEventListener(ev, function () { if (ev !== "pause" || a.paused) laedt(false); }); });
      if ("mediaSession" in navigator) {
        var ms = navigator.mediaSession;
        function handler(name, fn) { try { ms.setActionHandler(name, fn); } catch (e) {} }
        handler("play", function () { a.play().catch(function () {}); });
        handler("pause", function () { a.pause(); });
        handler("stop", function () { self.schliessen(); });
        handler("seekbackward", function (d) { a.currentTime = Math.max(0, a.currentTime - ((d && d.seekOffset) || 15)); });
        handler("seekforward", function (d) { a.currentTime = a.currentTime + ((d && d.seekOffset) || 15); });
        handler("seekto", function (d) { if (d && isFinite(d.seekTime)) a.currentTime = d.seekTime; });
      }
    },
    // Schlaf-Timer: pausiert nach der gewählten Zeit (Lautstärke wird zuletzt ausgeblendet)
    timerMinuten: 0, timerEnde: 0, timerHandle: null,
    timerWeiter: function () {
      var stufen = [0, 15, 30, 45, 60, "ende"], i = (stufen.indexOf(this.timerMinuten) + 1) % stufen.length;
      this.timerSetzen(stufen[i]);
    },
    timerSetzen: function (min) {
      var self = this;
      if (this.timerHandle) { clearInterval(this.timerHandle); this.timerHandle = null; }
      this.audio.volume = 1;
      this.timerMinuten = min;
      if (min && min !== "ende") {
        this.timerEnde = Date.now() + min * 60000;
        this.timerHandle = setInterval(function () { self.timerTick(); }, 1000);
      }
      this.timerAnzeige();
    },
    timerTick: function () {
      var rest = this.timerEnde - Date.now();
      if (rest <= 0) {
        this.audio.pause(); this.audio.volume = 1;
        this.timerSetzen(0); toast("Schlaf-Timer beendet. Gute Nacht!");
        return;
      }
      if (rest < 10000) this.audio.volume = Math.max(0.1, rest / 10000);
      this.timerAnzeige();
    },
    timerAnzeige: function () {
      var b = $("#fp-timer");
      if (!b) return;
      if (!this.timerMinuten) { b.textContent = "Timer aus"; b.classList.remove("aktiv"); return; }
      if (this.timerMinuten === "ende") { b.textContent = "Stopp nach dieser Folge"; b.classList.add("aktiv"); return; }
      var rest = Math.max(0, Math.ceil((this.timerEnde - Date.now()) / 60000));
      b.textContent = "Timer " + rest + " Min."; b.classList.add("aktiv");
    },
    // Zuletzt gehörte Folge und Position merken, damit man später weiterhören kann
    merke: function () {
      var a = this.audio;
      if (!this.aktuell || !isFinite(a.duration) || a.duration < 60 || a.currentTime < 5) return;
      var teile = this.aktuell.split("|");
      if (a.duration - a.currentTime < 30) { schreib("zuletzt", null); this.alsGehoert(true); return; }
      schreib("zuletzt", { p: teile[0], n: teile[1], pos: Math.floor(a.currentTime), dur: Math.floor(a.duration) });
    },
    folgeKey: function () { return this.aktuell ? this.aktuell.split("|").slice(0, 2).join("|") : ""; },
    // Folge als gehört (oder wieder ungehört) markieren, ändert die Häkchen überall
    alsGehoert: function (an) {
      var k = this.folgeKey();
      if (!k || istGehoert(k) === an) return;
      if (an) gehoert[k] = Date.now(); else delete gehoert[k];
      schreib("gehoert", gehoert);
      this.gehoertAnzeige();
      document.querySelectorAll('[data-folge="' + k + '"]').forEach(function (b) {
        var z = b.closest(".folge-zeile, .neu-karte"); if (z) z.classList.toggle("gehoert", an);
      });
    },
    gehoertAnzeige: function () {
      var b = $("#fp-gehoert"), an = istGehoert(this.folgeKey());
      b.textContent = an ? "✓ Gehört" : "Als gehört markieren"; b.classList.toggle("aktiv", an); b.setAttribute("aria-pressed", an);
    },
    // Fortschrittsbalken auf dem Sperrbildschirm
    positionState: function () {
      var a = this.audio;
      if (!("mediaSession" in navigator) || !navigator.mediaSession.setPositionState || !isFinite(a.duration) || !a.duration) return;
      try { navigator.mediaSession.setPositionState({ duration: a.duration, playbackRate: a.playbackRate || 1, position: Math.min(a.currentTime, a.duration) }); } catch (e) {}
    },
    // Vorherige/nächste Folge nur anbieten, wenn eine Wiedergabeliste läuft
    sessionTitel: function (podcast, f) {
      if (!("mediaSession" in navigator) || !window.MediaMetadata) return;
      var ms = navigator.mediaSession, self = this;
      ms.metadata = new MediaMetadata({
        title: f.t, artist: (W.podcasts[podcast] || {}).name || kurzName(podcast), album: "Eli – Antworten aus Eltern-Podcasts",
        artwork: (COVER[podcast] ? [{ src: COVER[podcast].src, sizes: COVER[podcast].w + "x" + COVER[podcast].w, type: COVER[podcast].t || "image/jpeg" }] : [])
          .concat([{ src: "icon-512.png", sizes: "512x512", type: "image/png" }, { src: "icon-192.png", sizes: "192x192", type: "image/png" }])
      });
      try {
        ms.setActionHandler("previoustrack", this.qi > 0 ? function () { self.zurueck(); } : null);
        ms.setActionHandler("nexttrack", this.qi >= 0 && this.qi + 1 < this.queue.length ? function () { self.weiter(); } : null);
      } catch (e) {}
    },
    startListe: function (liste, i) {
      if (!liste || !liste[i]) return;
      this.queue = liste; this.qi = i;
      this.spiele(liste[i].p, liste[i].n, "0:00", true);
    },
    weiter: function () {
      if (this.qi >= 0 && this.qi + 1 < this.queue.length) { this.qi++; var q = this.queue[this.qi]; this.spiele(q.p, q.n, "0:00", true); }
    },
    zurueck: function () {
      var a = this.audio;
      if (a.currentTime > 5 || this.qi <= 0) { a.currentTime = 0; return; }
      this.qi--; var q = this.queue[this.qi]; this.spiele(q.p, q.n, "0:00", true);
    },
    oeffneVoll: function () {
      if (!this.aktuell) return;
      $("#fullplayer").hidden = false; document.body.classList.add("fp-offen"); this.voll(); $("#fp-close").focus();
    },
    schliesseVoll: function () {
      $("#fullplayer").hidden = true; document.body.classList.remove("fp-offen");
    },
    // Anzeige im Vollbild-Player aktualisieren
    voll: function () {
      var box = $("#fullplayer");
      if (!box || box.hidden) return;
      var a = this.audio;
      box.classList.toggle("playing", !a.paused);
      $("#fp-time").textContent = zeit(a.currentTime);
      $("#fp-rest").textContent = isFinite(a.duration) ? "−" + zeit(Math.max(0, a.duration - a.currentTime)) : "–";
      if (!this.fzieht && isFinite(a.duration) && a.duration) $("#fp-seek").value = Math.round(a.currentTime / a.duration * 1000);
      $("#fp-speed").textContent = String(this.tempo).replace(".", ",") + "×";
      $("#fp-prev").disabled = !(this.qi > 0 || a.currentTime > 5);
      $("#fp-next").disabled = !(this.qi >= 0 && this.qi + 1 < this.queue.length);
    },
    // Titel, Bild und Warteschlange im Vollbild-Player setzen
    ui: function (podcast, nr, f) {
      var self = this;
      $("#fp-title").textContent = f.t;
      $("#fp-sub").textContent = kurzName(podcast) + " · Folge " + nr + (f.d ? " · " + datumDe(f.d) : "");
      var art = $("#fp-art"); art.className = "fp-art pod-" + podcast; $("#fp-mark").textContent = MONOGRAMM[podcast] || "♪";
      if (COVER[podcast]) { art.classList.add("hat-cover"); art.style.backgroundImage = 'url("' + COVER[podcast].src + '")'; } else { art.style.backgroundImage = ""; }
      this.gehoertAnzeige();
      folgeNotizen(podcast, nr);
      var link = $("#fp-link"), w = sicherUrl(f.w); link.hidden = !w; if (w) link.href = w;
      $("#fp-heading").textContent = this.qi >= 0 ? "Wiedergabeliste · " + (this.qi + 1) + " von " + this.queue.length : "Es läuft";
      var q = $("#fp-queue"), next = this.qi >= 0 ? this.queue.slice(this.qi + 1, this.qi + 6) : [];
      if (!next.length) { q.hidden = true; q.innerHTML = ""; return; }
      q.hidden = false;
      q.innerHTML = "<h3>Als Nächstes</h3><ol>" + next.map(function (x, i) {
        var fi = folgeInfo(x.p, x.n) || {};
        return '<li><button type="button" data-queue="' + (self.qi + 1 + i) + '"><span class="fq-t">' + esc(fi.t || "") + '</span><span class="fq-m">' + esc(kurzName(x.p)) + (fi.d ? " · " + datumDe(fi.d) : "") + "</span></button></li>";
      }).join("") + "</ol>";
      q.onclick = function (e) { var b = e.target.closest("[data-queue]"); if (b) { self.qi = Number(b.dataset.queue); var z = self.queue[self.qi]; self.spiele(z.p, z.n, "0:00", true); } };
    },
    // Pause/Weiter. Nach einem Ladefehler (z. B. kurz kein Netz) wird die Folge neu geladen, sonst bliebe sie stumm.
    umschalten: function () {
      var a = this.audio;
      if (a.error && this.aktuell) {
        var t = this.aktuell.split("|"), f = folgeInfo(t[0], t[1]);
        if (f) $("#pl-title").textContent = f.t;
        a.load();
      } else if (!a.paused) { a.pause(); return; }
      a.play().catch(function () {});
    },
    spiele: function (podcast, nr, minute, ausListe) {
      var f = folgeInfo(podcast, nr);
      if (!f || !sicherUrl(f.a)) return;
      if (!ausListe) { this.queue = []; this.qi = -1; }
      var a = this.audio, start = Math.max(0, sekunden(minute) - VORLAUF);
      var key = podcast + "|" + nr + "|" + minute;
      // Gleicher Knopf nochmal: Pause/Weiter
      if (this.aktuell === key && a.src) { this.umschalten(); return; }
      var gleicheFolge = this.aktuell && this.aktuell.split("|").slice(0, 2).join("|") === podcast + "|" + nr;
      this.aktuell = key;
      $("#pl-title").textContent = f.t;
      $("#pl-pod").textContent = kurzName(podcast) + " · Folge " + nr;
      this.el.dataset.pod = podcast;
      $("#pl-dur").textContent = f.l ? f.l.replace(/^0:/, "") : "–";
      this.el.hidden = false;
      document.body.classList.add("has-player");
      if (gleicheFolge && isFinite(a.duration)) {
        a.currentTime = start;
      } else {
        a.src = f.a;
        a.preload = "auto";
        var setze = function () { try { a.currentTime = start; } catch (e) {} a.removeEventListener("loadedmetadata", setze); };
        a.addEventListener("loadedmetadata", setze);
      }
      a.playbackRate = this.tempo;
      a.play().catch(function () {});
      this.sessionTitel(podcast, f);
      this.ui(podcast, nr, f);
      this.voll();
    },
    schliessen: function () {
      this.schliesseVoll(); this.queue = []; this.qi = -1; this.timerSetzen(0);
      if ("mediaSession" in navigator) { try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = "none"; } catch (e) {} }
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
      this.aktuell = null;
      this.el.hidden = true;
      document.body.classList.remove("has-player");
      this.markiere();
    },
    markiere: function () {
      var self = this;
      document.querySelectorAll("[data-play]").forEach(function (b) {
        b.classList.toggle("playing", b.dataset.play === self.aktuell && !self.audio.paused);
      });
      var folge = self.aktuell ? self.aktuell.split("|").slice(0, 2).join("|") : "";
      document.querySelectorAll("[data-folge]").forEach(function (b) {
        var an = b.dataset.folge === folge;
        b.classList.toggle("aktuell", an); b.classList.toggle("playing", an && !self.audio.paused);
      });
    }
  };

  var BRIEF = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/></svg>';
  var HERZ = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 20.5C12 20.5 4.5 15.9 2.5 11.2 1.1 7.9 3.2 4.5 6.8 4.5c2.4 0 4.4 1.5 5.2 3 .8-1.5 2.8-3 5.2-3 3.6 0 5.7 3.4 4.3 6.7-2 4.7-9.5 9.3-9.5 9.3z"/></svg>';

  /* ---------- Filter ---------- */
  var GRUPPEN = {
    alter: function () { return Object.keys(W.alter).map(function (k) { return [k, W.alter[k].replace(" Jahre", " J.")]; }); },
    bereich: function () { return Object.keys(W.bereiche).map(function (k) { return [k, W.bereiche[k]]; }); },
    // Nur Podcasts anbieten, zu denen es auch Artikel gibt
    podcast: function () {
      var vorhanden = new Set();
      W.artikel.forEach(function (a) { podcastsVon(a).forEach(function (p) { vorhanden.add(p); }); });
      return Object.keys(W.podcasts).filter(function (k) { return vorhanden.has(k); }).map(function (k) { return [k, kurzName(k)]; });
    }
  };

  function baueFilterChips() {
    Object.keys(GRUPPEN).forEach(function (g) {
      var box = $('.filter-row[data-group="' + g + '"] .chips');
      box.innerHTML = GRUPPEN[g]().map(function (e) {
        var dot = g === "podcast" ? '<span class="dot"></span>' : "";
        var cls = g === "podcast" ? " pod-" + esc(e[0]) : "";
        return '<button type="button" class="chip' + cls + '" data-group="' + g + '" data-key="' + esc(e[0]) + '" aria-pressed="false">' + dot + esc(e[1]) + "</button>";
      }).join("");
    });
  }
  function baueFilter() {
    baueFilterChips();
    $("#filters").addEventListener("click", function (ev) {
      var b = ev.target.closest(".chip");
      if (b) {
        var set = zustand.filter[b.dataset.group];
        if (set.has(b.dataset.key)) set.delete(b.dataset.key); else set.add(b.dataset.key);
        aktualisiereChips();
        geheZurListe();
      }
      if (ev.target.closest(".filter-reset")) {
        Object.keys(zustand.filter).forEach(function (g) { zustand.filter[g].clear(); });
        aktualisiereChips();
        geheZurListe();
      }
    });
  }
  function podcastFilterSetzen(k) {
    zustand.q = ""; input.value = ""; $("#q-clear").hidden = true;
    zustand.filter.alter.clear(); zustand.filter.bereich.clear(); zustand.filter.podcast.clear();
    zustand.filter.podcast.add(k);
    aktualisiereChips(); geheZurListe();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function filterAktiv() {
    return Object.keys(zustand.filter).some(function (g) { return zustand.filter[g].size > 0; });
  }
  function aktualisiereChips() {
    document.querySelectorAll(".chip").forEach(function (b) {
      b.setAttribute("aria-pressed", zustand.filter[b.dataset.group].has(b.dataset.key) ? "true" : "false");
    });
    podLeisteAktualisieren();
    var reset = $(".filter-reset");
    var mehr = $(".filter-more");
    if (mehr && zustand.filter.bereich.size && window.innerWidth > 700) mehr.open = true;
    if (filterAktiv() && !reset) {
      $("#filters").insertAdjacentHTML("beforeend", '<button type="button" class="filter-reset">Filter zurücksetzen</button>');
    } else if (!filterAktiv() && reset) {
      reset.remove();
    }
  }
  function passtZuFilter(a) {
    var f = zustand.filter;
    function schnitt(set, liste) {
      if (!set.size) return true;
      return liste.some(function (x) { return set.has(x); });
    }
    return schnitt(f.alter, a.alter || []) && schnitt(f.bereich, a.bereiche || []) && schnitt(f.podcast, podcastsVon(a));
  }

  /* ---------- Bausteine ---------- */
  // Altersangabe in einem Stück: „1–10 Jahre“ statt einzelner Schildchen
  function alterSpanne(a) {
    var l = a.alter || [], teile = [], von = null, bis = null;
    function ab() { if (von != null) teile.push(von + "–" + bis + (bis === 1 ? " Jahr" : " Jahre")); von = null; }
    if (l.indexOf("schwanger") >= 0) teile.push("Vor der Geburt");
    Object.keys(SPANNEN).forEach(function (k) {
      if (l.indexOf(k) < 0) return ab();
      if (von == null) von = SPANNEN[k][0] / 12;
      bis = SPANNEN[k][1] / 12;
    });
    ab();
    return teile.join(" · ");
  }
  // Themen in Listen: nur Titel, ein Satz und das Alter
  function karte(a) {
    var alter = alterSpanne(a);
    return '<li><a class="card" href="#/artikel/' + encodeURIComponent(a.id) + '">' +
      "<h3>" + esc(a.titel) + "</h3>" +
      '<p class="snippet">' + esc(ersterSatz(a.kurz) || a.kurz) + "</p>" +
      (alter ? '<p class="card-alter">' + esc(alter) + "</p>" : "") +
      "</a></li>";
  }
  function kartenListe(liste) { return '<ul class="cards">' + liste.map(karte).join("") + "</ul>"; }

  /* ---------- Ansichten ---------- */
  var view = $("#view");

  function istSuchseite() { return location.hash === "#/suche"; }
  function zeigeStartseite() {
    document.body.classList.remove("compact");
    document.body.classList.add("start");
    $("#search-area").hidden = true;
    setzeNav("start");
    zeigeStart();
  }
  function zeigeListe() {
    if (!istSuchseite()) return zeigeStartseite();
    document.body.classList.remove("compact", "start");
    $("#search-area").hidden = false;
    setzeNav("suche");
    document.title = "Suche · Eli";
    var q = zustand.q.trim();
    if (!q && !filterAktiv()) return zeigeSucheLeer();
    merkeSuche(q);

    var gefunden = q ? Suche.suche(INDEX, q) : null;
    var meinten = gefunden && gefunden.meinten && Suche.falte(gefunden.meinten) !== Suche.falte(q) ? gefunden.meinten : "";
    var meintenHtml = meinten ? '<p class="meinten">Meintest du <button type="button" class="link-btn" data-q="' + esc(meinten) + '">„' + esc(meinten) + '“</button>?</p>' : "";
    var liste = q
      ? gefunden.map(function (t) { return t.artikel; })
      : W.artikel.slice().sort(function (a, b) { return a.titel.localeCompare(b.titel, "de"); });
    liste = liste.filter(passtZuFilter);
    if (q && kindalter && liste.length > 2 && !zustand.filter.alter.size) {
      // Bester Treffer bleibt vorn, danach kommen Themen zuerst, die zum Alter des Kindes passen (Reihenfolge sonst unverändert)
      var rest = liste.slice(1).map(function (a, i) { return { a: a, i: i, p: (a.alter || []).indexOf(kindalter) >= 0 ? 0 : 1 }; });
      rest.sort(function (x, y) { return x.p - y.p || x.i - y.i; });
      liste = [liste[0]].concat(rest.map(function (r) { return r.a; }));
    }

    if (!liste.length) {
      view.innerHTML = '<div class="empty">' + eliLogo("empty-eli") + '<strong>Eli hat dazu noch nichts gefunden.</strong>' +
        "Versuch ein anderes Wort, zum Beispiel „Schlaf“ statt „Nickerchen“" +
        (filterAktiv() ? ", oder setz die Filter zurück." : ".") + "</div>" + meintenHtml;
      return;
    }
    var nurBereich = !q && zustand.filter.bereich.size === 1 && !zustand.filter.alter.size && !zustand.filter.podcast.size ? Array.from(zustand.filter.bereich)[0] : "";
    if (nurBereich && liste.length > 8) {
      var kern = BEREICH_KERN[nurBereich] || [];
      var top = liste.slice().sort(function (x, y) {
        var kx = kern.indexOf(x.id), ky = kern.indexOf(y.id);
        if (kx >= 0 || ky >= 0) return (kx < 0 ? 999 : kx) - (ky < 0 ? 999 : ky);
        return (x.medizinisch ? 1 : 0) - (y.medizinisch ? 1 : 0) || relevanz(x, y);
      }).slice(0, 4);
      view.innerHTML = '<div class="bereich-kopf"><h2>' + esc(W.bereiche[nurBereich]) + "</h2><p>" + esc(BEREICH_TEXT[nurBereich] || "") + "</p></div>" +
        '<h3 class="section-title">Zuerst lesen</h3>' + kartenListe(top) +
        '<h3 class="section-title">Alle ' + liste.length + " Themen</h3>" + kartenListe(liste);
      return;
    }
    var hk = q ? heikel(q) : null;
    if (hk) { // passende Themen nach vorn, davor ein klarer Hinweis auf Hilfe
      var vorn = hk.ids.map(function (id) { return NACH_ID[id]; }).filter(Boolean);
      liste = vorn.concat(liste.filter(function (a) { return vorn.indexOf(a) < 0; }));
    }
    view.innerHTML = (hk ? '<aside class="heikel-box" role="note"><strong>' + esc(hk.titel) + "</strong><p>" + hk.text + "</p>" + notfallKnopf("Alle Notfallnummern") + "</aside>" : "") +
      meintenHtml + '<p class="result-meta">' + liste.length + (liste.length === 1 ? " Thema" : " Themen") +
      (q ? " zu „" + esc(q) + "“" : "") + "</p>" + kartenListe(liste);
  }
  /* Heikle Suchen: erst Hilfe zeigen, dann die Themen, die wirklich passen */
  var HEIKEL = [
    { re: /kindstod|kindtod|sids|atmet nicht|atemaussetz|blau an|keine luft|erstick/, titel: "Wenn dein Kind nicht atmet: sofort 112 anrufen.",
      text: 'Für sicheren Babyschlaf gilt: auf dem Rücken, im eigenen Schlafsack, ohne Kissen, Decke und Kuscheltiere im Bett, rauchfreie Umgebung, nicht zu warm. Frag deine Hebamme oder Kinderärztin, wenn du unsicher bist.',
      ids: ["familienbett", "unfaelle-vorbeugen", "erste-hilfe"] },
    { re: /vergift|giftig|verschluck|geschluckt|tablette|putzmittel|batterie/, titel: "Etwas verschluckt? Giftnotruf oder 112.",
      text: 'Bei Atemnot, Bewusstlosigkeit oder Krämpfen sofort <a href="tel:112">112</a>. Sonst hilft der Giftnotruf deines Bundeslandes, die Nummer steht auf der Notfall-Seite.',
      ids: ["erste-hilfe", "unfaelle-vorbeugen"] },
    { re: /krampf|bewusstlos|ohnmacht|kopf gesto|gesturzt|sturz|verbruh|verbrenn|ertrink|ertrunk|unfall|blutet/, titel: "Im Notfall: 112.",
      text: 'Wenn dein Kind bewusstlos ist, krampft, schlecht Luft bekommt oder stark blutet, ruf sofort <a href="tel:112">112</a>. Danach in Ruhe weiterlesen.',
      ids: ["erste-hilfe", "unfaelle-vorbeugen"] },
    { re: /suizid|selbstmord|umbringen|nicht mehr leben|schutteln|schuttel|gewalt|missbrauch|ich kann nicht mehr|halte es nicht aus/, titel: "Du musst das nicht allein schaffen.",
      text: 'Wenn du kurz davor bist, die Kontrolle zu verlieren: Leg dein Kind an einen sicheren Ort und geh kurz raus. Kostenlos und anonym: Elterntelefon <a href="tel:08001110550">0800 111 0 550</a>, Telefonseelsorge <a href="tel:08001110111">0800 111 0 111</a>. In akuter Gefahr <a href="tel:112">112</a>.',
      ids: ["eltern-psyche-hilfe", "erschoepfte-eltern"] }
  ];
  function heikel(q) {
    var f = Suche.falte(q);
    for (var i = 0; i < HEIKEL.length; i++) if (HEIKEL[i].re.test(f)) return HEIKEL[i];
    return null;
  }
  var BEREICH_KERN = {
    schlaf: ["einschlafen", "durchschlafen", "babyschlaf", "mittagsschlaf", "familienbett"],
    essen: ["waehlerisches-essen", "beikost", "stillen", "suessigkeiten"],
    gefuehle: ["wutanfaelle", "gefuehle-begleiten", "trotz-autonomie", "angst-kind", "frustrationstoleranz"],
    geschwister: ["geschwisterstreit", "eifersucht-baby", "geschwister-vorbereiten", "gerechtigkeit-geschwister"],
    kita: ["kita-eingewoehnung", "schulstart", "kita-allgemein", "schule-lernen"],
    medien: ["bildschirmzeit", "social-media-kinder", "handy-eltern-baby"],
    sauberkeit: ["trocken-werden", "zaehne-putzen"],
    grenzen: ["grenzen-setzen", "kooperation-zuhoeren", "strafe-konsequenz", "belohnungssysteme"],
    routinen: ["morgenroutine", "routinen", "aufraeumen-haushalt", "anziehen", "selbststaendigkeit"],
    familie: ["eltern-als-team", "mental-load", "grosseltern", "patchwork-familie", "trennung-scheidung"],
    spielen: ["spielen", "kreativ", "langeweile", "natur-draussen", "schule-lernen"],
    gesundheit: ["erste-hilfe", "fieber", "baby-hitze", "unfaelle-vorbeugen", "kindersitz"],
    baby: ["babyschlaf", "stillen", "beikost", "baby-weinen", "erste-zeit-mit-baby"],
    entwicklung: ["hirnentwicklung-mythen", "adhs-kind", "kind-sozial-entwicklung", "pubertaet-teenager"],
    eltern: ["erschoepfte-eltern", "elterliche-wut", "mental-load", "zeit-fuer-sich"]
  };
  var BEREICH_TEXT = {
    schlaf: "Einschlafen, Durchschlafen, Mittagsschlaf und das Familienbett.",
    essen: "Beikost, wählerisches Essen, Süßes und Mahlzeiten ohne Streit.",
    gefuehle: "Wut, Angst, Trotz und große Gefühle begleiten, bei Kindern und bei dir.",
    geschwister: "Streit, Eifersucht und Bindung zwischen Geschwistern.",
    kita: "Eingewöhnung, Kita-Alltag, Schulstart und Hausaufgaben.",
    medien: "Bildschirmzeit, Handy und Medienerziehung.",
    sauberkeit: "Trocken werden und Töpfchen.",
    grenzen: "Regeln, Konsequenzen und klare Führung, ohne zu schimpfen.",
    routinen: "Morgen, Anziehen, Aufräumen und feste Abläufe, die den Alltag leichter machen.",
    familie: "Partnerschaft, Großeltern, Patchwork und alles, was deine Familie als Ganzes betrifft.",
    spielen: "Spielen, Kreativität, Draußensein und Lernen in Kita und Schule.",
    gesundheit: "Erste Hilfe, Fieber, Unfälle vorbeugen und Sicherheit im Alltag.",
    baby: "Schwangerschaft, Geburt, Stillen und die ersten Monate.",
    entwicklung: "Was Kinder wann können, Besonderheiten und Gesundheit.",
    eltern: "Erschöpfung, Wut, Mental Load und Zeit für dich."
  };

  var SOFORT = [
    ["wutanfaelle", "Wutanfall"], ["kind-haut", "Mein Kind haut"], ["geschwisterstreit", "Geschwister streiten"],
    ["einschlafen", "Kind schläft nicht ein"], ["elterliche-wut", "Ich werde gleich laut"], ["erschoepfte-eltern", "Ich kann nicht mehr"]
  ];
  var kindalter = lies("kindalter", "");
  if (!W.alter[kindalter]) kindalter = "";
  var installEvent = null, installZu = lies("installZu", false);
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); installEvent = e; if (!location.hash || location.hash === "#/") zeigeListe(); });
  function istApp() { return (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true; }
  // Themen, nach denen Eltern im Alltag am häufigsten suchen. Sie stehen bei gleicher Quellenlage zuerst.
  var KERN = ["wutanfaelle", "einschlafen", "durchschlafen", "grenzen-setzen", "geschwisterstreit", "kooperation-zuhoeren", "bildschirmzeit",
    "waehlerisches-essen", "trotz-autonomie", "gefuehle-begleiten", "kita-eingewoehnung", "trocken-werden", "elterliche-wut", "schulstart",
    "erschoepfte-eltern", "loben", "belohnungssysteme", "angst-kind", "kind-haut", "luegen", "selbststaendigkeit", "morgenroutine", "beikost", "stillen"];
  var BABY_KERN = ["babyschlaf", "stillen", "beikost", "baby-weinen", "erste-zeit-mit-baby", "wochenbett", "bindung", "tragen", "zahnen-zaehne", "flaeschchen", "familienbett"];
  function kernRang(a) { var i = KERN.indexOf(a.id); return i < 0 ? 999 : i; }
  function relevanz(x, y) {
    return Math.min(8, (y.sichtweisen || []).length) - Math.min(8, (x.sichtweisen || []).length) ||
      kernRang(x) - kernRang(y) ||
      (y.quellen || []).length - (x.quellen || []).length || x.titel.localeCompare(y.titel, "de");
  }

  function installHinweis() {
    if (istApp() || installZu) return "";
    var text = "";
    if (installEvent) text = 'Als App aufs Handy holen: <button type="button" class="link-btn" data-install>Installieren</button>';
    else if (/iphone|ipad/i.test(navigator.userAgent)) text = "Als App aufs Handy holen: Im Browser auf „Teilen“ tippen und „Zum Home-Bildschirm“ wählen.";
    else return "";
    return '<div class="hint"><span>' + text + '</span><button type="button" class="hint-x" data-install-zu aria-label="Hinweis schließen">×</button></div>';
  }

  function podLeisteInhalt() {
    var slot = $("#pod-slot");
    if (!slot) return null;
    var html = '<div class="pod-strip-head"><span>Nur einen Podcast ansehen</span><a href="#/podcasts">Alle Podcasts</a></div><div class="pod-pills">';
    Object.keys(W.podcasts).forEach(function (k) {
      html += '<button type="button" class="pod-pill pod-' + esc(k) + '" data-podinfo="' + esc(k) + '" aria-pressed="false">' + monogramm(k) + esc(kurzName(k)) + "</button>";
    });
    slot.innerHTML = html + '</div><div class="pod-info" id="pod-info" hidden></div>';
    return slot;
  }
  function podLeiste() {
    var slot = podLeisteInhalt();
    if (!slot) return;
    slot.addEventListener("click", function (e) {
      var t = e.target.closest("[data-podinfo]");
      if (t) {
        var k = t.dataset.podinfo, set = zustand.filter.podcast;
        if (set.size === 1 && set.has(k)) set.clear(); else { set.clear(); set.add(k); }
        aktualisiereChips(); geheZurListe(); return;
      }
      if (e.target.closest("[data-podalle]")) { zustand.filter.podcast.clear(); aktualisiereChips(); geheZurListe(); }
    });
  }
  function podLeisteAktualisieren() {
    var slot = $("#pod-slot");
    if (!slot) return;
    var set = zustand.filter.podcast;
    slot.querySelectorAll("[data-podinfo]").forEach(function (b) {
      b.setAttribute("aria-pressed", set.has(b.dataset.podinfo) ? "true" : "false");
    });
    var box = $("#pod-info");
    if (set.size === 1) { box.innerHTML = podInfoHtml(Array.from(set)[0]); box.hidden = false; }
    else { box.hidden = true; box.innerHTML = ""; }
  }
  function podInfoHtml(k) {
    var p = W.podcasts[k];
    var n = W.artikel.filter(function (x) { return podcastsVon(x).indexOf(k) >= 0; }).length;
    var folgen = Object.keys(FOLGEN[k] || {}).length;
    var links = [];
    if (sicherUrl(p.spotify)) links.push(plattformBtn("spotify", p.spotify, "Spotify"));
    if (sicherUrl(p.apple)) links.push(plattformBtn("apple", p.apple, "Apple Podcasts"));
    return '<div class="pod-info-in pod-' + esc(k) + '"><strong>' + esc(p.name) + '</strong><span class="muted">von ' + esc(p.hosts || "") + "</span>" +
      "<span>" + (n ? "Es werden nur die " + n + (n === 1 ? " Thema" : " Themen") + " aus diesem Podcast gezeigt" : "Wird gerade ausgewertet, folgt bald") + (folgen ? " · " + folgen + " Folgen" : "") + "</span>" +
      '<div class="s-links"><button type="button" class="link-btn" data-podalle>Alle Themen zeigen</button>' + links.join("") + "</div></div>";
  }

  var BEREICH_ICON = {
    schlaf: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
    gefuehle: '<path d="M12 20s-7-4.500-7-10a4 4 0 0 1 7-2.500A4 4 0 0 1 19 10c0 5.500-7 10-7 10z"/>',
    essen: '<path d="M5 8h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 9h2a2 2 0 0 1 0 4h-2M8 3v2M12 3v2"/>',
    geschwister: '<circle cx="8" cy="8" r="3"/><circle cx="16.500" cy="9" r="2.500"/><path d="M3 19c0-3 2.500-5 5-5s5 2 5 5M14 19c0-2 1.500-4 3.500-4s3.500 2 3.500 4"/>',
    kita: '<path d="M4 20V10l8-6 8 6v10zM10 20v-5h4v5"/>',
    medien: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
    sauberkeit: '<path d="M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>',
    grenzen: '<path d="M12 3l8 3v6c0 4.500-3.500 7.500-8 9-4.500-1.500-8-4.500-8-9V6z"/>',
    routinen: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    familie: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M12 20v-5"/>',
    spielen: '<path d="M12 3l2.200 5.200L20 9l-4.200 3.800L17 19l-5-3-5 3 1.200-6.200L4 9l5.800-.800z"/>',
    gesundheit: '<path d="M12 4v16M4 12h16"/><rect x="3" y="3" width="18" height="18" rx="4"/>',
    baby: '<circle cx="12" cy="12" r="9"/><path d="M9 10h.01M15 10h.01M9 15c1 1 2 1.500 3 1.500s2-.500 3-1.500"/>',
    entwicklung: '<path d="M5 20v-8M12 20V6M19 20V9"/>',
    eltern: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400"/>'
  };
  function bereichIcon(k) {
    return BEREICH_ICON[k] ? '<svg class="area-icon" aria-hidden="true" viewBox="0 0 24 24">' + BEREICH_ICON[k] + "</svg>" : "";
  }

  function weiterHoerenKarte() {
    var z = lies("zuletzt", null);
    if (!z || !z.p || !FOLGEN[z.p] || !FOLGEN[z.p][z.n]) return "";
    var f = FOLGEN[z.p][z.n];
    if (!sicherUrl(f.a) || z.pos < 10) return "";
    var rest = Math.max(0, z.dur - z.pos);
    return '<button type="button" class="weiter-hoeren pod-' + esc(z.p) + '" data-weiterhoeren="' + esc(z.p + "|" + z.n + "|" + z.pos) + '">' +
      '<span class="wh-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/></svg></span>' +
      '<span class="wh-text"><span class="wh-label">Weiterhören bei Minute ' + esc(zeit(z.pos)) + "</span><strong>" + esc(f.t) + "</strong>" +
      '<span class="wh-meta">' + esc(kurzName(z.p)) + " · noch " + Math.max(1, Math.round(rest / 60)) + " Min.</span></span></button>";
  }

  function kinderProfil() { return (profil && profil.kinder) || []; }
  /* Genaues Alter aus dem Geburtsmonat (JJJJ-MM), nur auf dem Gerät gespeichert */
  // Geburtstermin als genaues Datum (JJJJ-MM-TT, Vorschau) oder als Monat (JJJJ-MM)
  function tageBis(geb) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(geb || ""); if (!m) return null;
    var h = new Date(); h.setHours(0, 0, 0, 0);
    return Math.round((new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - h) / 864e5);
  }
  // Schwangerschaftswoche aus dem genauen Termin: 28+3 heißt 28 volle Wochen und 3 Tage, also die 29. Woche
  function sswAus(geb) {
    var t = tageBis(geb); if (t == null || t <= 0 || t > 294) return null;
    var tage = Math.max(0, 280 - t);
    return { w: Math.floor(tage / 7), d: tage % 7, rest: Math.ceil(t / 7) };
  }
  function monateAus(geb) {
    var tb = tageBis(geb); if (tb != null && tb > 0) return null;
    var m = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(geb || ""); if (!m) return null;
    var h = new Date(), n = (h.getFullYear() - Number(m[1])) * 12 + (h.getMonth() + 1 - Number(m[2]));
    return n >= 0 && n < 240 ? n : null;
  }
  // Geburtstermin in der Zukunft: Baby ist unterwegs. Gibt die Monate bis zur Geburt zurück (0–10), sonst null
  function erwartetIn(geb) {
    var tb = tageBis(geb); if (tb != null) return tb > 0 && tb <= 300 ? Math.max(1, Math.round(tb / 30.44)) : null;
    var m = /^(\d{4})-(\d{2})$/.exec(geb || ""); if (!m) return null;
    var h = new Date(), n = (Number(m[1]) - h.getFullYear()) * 12 + (Number(m[2]) - h.getMonth() - 1);
    return n > 0 && n <= 10 ? n : null;
  }
  function kindErwartet(k) { return !!k && erwartetIn(k.geb) != null; }
  function erwartetText(n) { return n <= 1 ? "kommt bald" : "kommt in etwa " + n + " Monaten"; }
  // Für werdende Eltern: Schwangerschaft, Geburt und die erste Zeit zuerst
  var SCHWANGER_KERN = ["schwangerschaft", "geburt", "erwartungen-elternschaft", "wochenbett", "erste-zeit-mit-baby", "stillen", "babyschlaf", "baby-weinen", "kindersitz"];
  // Vorschau: Reihenfolge je nach Abstand zum Geburtstermin. Schwere Themen (Verlust, Konflikt, Komplikationen)
  // werden nie von selbst vorgeschlagen, sondern nur über Themen und Suche gefunden.
  var VG_FRUEH = ["vorsorge-schwangerschaft", "ernaehrung-schwangerschaft", "schwangerschaftsbeschwerden", "kindsbewegungen-bindung-bauch", "koerperbild-schwangerschaft", "hebamme-finden", "geburtsort", "arbeit-mutterschutz", "mentale-geburtsvorbereitung", "angst-vor-der-geburt", "geburtsvorbereitung"];
  var VG_SPAET = ["geburtsvorbereitung", "geburtsplan-wuensche", "wehen-geburtsbeginn", "geburtsverlauf", "schmerz-unter-der-geburt", "partner-bei-der-geburt", "mentale-geburtsvorbereitung", "pda-schmerzmittel", "geburtseinleitung", "kaiserschnitt", "bonding-nach-der-geburt", "hebamme-finden"];
  var VG_LEISE = ["sternenkinder", "schwangerschaftskonfliktberatung", "geburt-verarbeiten", "fruehgeburt-neonatologie", "geburtsstillstand", "geburtsverletzungen", "traumasensible-begleitung", "psychotherapie-schwangerschaft", "kind-mit-behinderung", "praenataldiagnostik", "schwangerschaftsdiabetes-risiken", "kinderwunsch", "interventionen-geburt"];
  function vgPhase(ew) { return ew != null && ew <= 3 ? VG_SPAET : VG_FRUEH; }
  function themenFuerKind(k) {
    if (kindErwartet(k)) {
      var vorn = [];
      (vgAktiv ? vgPhase(erwartetIn(k.geb)) : []).concat(SCHWANGER_KERN).forEach(function (id) { var a = NACH_ID[id]; if (a && vorn.indexOf(a) < 0) vorn.push(a); });
      if (vgAktiv) W.artikel.forEach(function (a) { if ((a.alter || []).indexOf("schwanger") >= 0 && !a.sensibel && VG_LEISE.indexOf(a.id) < 0 && vorn.indexOf(a) < 0) vorn.push(a); });
      return vorn.concat(passendFuer("0-1", 0).filter(function (a) { return vorn.indexOf(a) < 0; }));
    }
    return passendFuer(k.alter, kindMonate(k));
  }
  function bereichAus(mon) { return mon < 12 ? "0-1" : mon < 36 ? "1-3" : mon < 72 ? "3-6" : "6-10"; }
  function alterText(mon, kurz) {
    if (mon == null) return "";
    if (mon < 12) return mon + (kurz ? " Mon." : mon === 1 ? " Monat" : " Monate");
    var j = Math.floor(mon / 12), r = mon % 12;
    if (kurz) return j + " J.";
    return j + (j === 1 ? " Jahr" : " Jahre") + (r && j < 6 ? ", " + r + (r === 1 ? " Monat" : " Monate") : "");
  }
  function kindMonate(k) { return k ? monateAus(k.geb) : null; }
  function aktivesKind() { return kinderProfil()[profil.aktiv || 0]; }
  // Altersgruppen der Kinder, für die gerade Inhalte gezeigt werden (gewähltes Kind oder alle).
  // Genaues Alter aus dem Geburtsmonat geht vor, weil die gespeicherte Gruppe mit der Zeit veraltet.
  function kinderAlterGruppen() {
    var ks = kinderProfil(), akt = profil && profil.aktiv, g = [];
    var wahl = typeof akt === "number" && akt >= 0 && ks[akt] ? [ks[akt]] : ks;
    wahl.forEach(function (k) {
      var mo = kindMonate(k), a = kindErwartet(k) ? (vgAktiv ? "schwanger" : "0-1") : mo != null ? bereichAus(mo) : k.alter;
      if (W.alter[a] && g.indexOf(a) < 0) g.push(a);
    });
    if (!g.length && kindalter) g.push(kindalter);
    return g;
  }
  function passtZuAlter(a, g) { return !g.length || (a.alter || []).some(function (x) { return g.indexOf(x) >= 0; }); }
  function kinderMitAlter() { return kinderProfil().some(function (k) { return k.geb || k.alter; }); }
  // Wie gut passt ein Thema zu einem genauen Alter? (0 = mittig in seiner Altersspanne)
  var SPANNEN = { "0-1": [0, 12], "1-3": [12, 36], "3-6": [36, 72], "6-10": [72, 120] };
  function altersNaehe(a, mon) {
    var lo = 999, hi = -1;
    (a.alter || []).forEach(function (k) { var sp = SPANNEN[k]; if (sp) { lo = Math.min(lo, sp[0]); hi = Math.max(hi, sp[1]); } });
    if (hi < 0) return 9;
    return Math.round(Math.abs(mon - (lo + hi) / 2) / ((hi - lo) / 2 + 6) * 5);
  }
  function mehrereKinder() { return kinderProfil().length > 1; }
  function aktivesKindName() { var k = kinderProfil()[profil.aktiv || 0]; return (k && k.name) || "dein Kind"; }
  function kinderWahl() {
    var ks = kinderProfil();
    if (ks.length < 2) return "";
    return '<div class="kind-wahl" role="group" aria-label="Welches Kind?"><button type="button" class="alter-chip" data-aktivkind="-1" aria-pressed="' + (profil.aktiv === -1) + '">' + (ks.length === 2 ? "Beide" : "Alle") + "</button>" + ks.map(function (k, i) {
      return '<button type="button" class="alter-chip" data-aktivkind="' + i + '" aria-pressed="' + ((profil.aktiv || 0) === i) + '">' +
        esc(k.name || kindWort() + " " + (i + 1)) + (kindErwartet(k) ? " · unterwegs" : k.geb ? " · " + esc(alterText(kindMonate(k), true)) : k.alter ? " · " + esc(W.alter[k.alter].replace(" Jahre", " J.")) : "") + "</button>";
    }).join("") + "</div>";
  }

  // Einleitung und „Kurz gesagt“ sagen manchmal fast dasselbe: dann nur „Kurz gesagt“ zeigen
  function fastGleich(a, b) {
    function w(t) { var s = {}; String(t || "").toLowerCase().split(/[^a-zäöüß]+/).forEach(function (x) { if (x.length > 3) s[x] = 1; }); return Object.keys(s); }
    var x = w(a), y = w(b); if (!x.length || !y.length) return false;
    var gemeinsam = x.filter(function (v) { return y.indexOf(v) >= 0; }).length;
    return gemeinsam / Math.min(x.length, y.length) >= 0.55;
  }
  // Gut sichtbarer Weg zu den Notfallnummern (Gesundheitsthemen, Onboarding, heikle Suchen)
  function notfallKnopf(text) {
    return '<a class="notfall-knopf" href="#/notfall"><span class="notfall-knopf-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg></span>' +
      "<span><strong>" + esc(text || "Akut in Sorge?") + "</strong><small>Notruf 112, Giftnotruf, Elterntelefon</small></span>" +
      '<span class="kachel-pfeil" aria-hidden="true">›</span></a>';
  }
  // Nachts (0–4 Uhr) sind oft Eltern mit Baby wach: dann kein „Guten Morgen“, sondern „Noch wach?“
  function tageszeitGruss() { var h = new Date().getHours(); return h < 5 ? "Noch wach" : h < 11 ? "Guten Morgen" : h < 18 ? "Hallo" : "Guten Abend"; }
  function startKopf() {
    var k = aktivesKind(), mon = kindMonate(k), name = profilName();
    var ks = kinderProfil(), namen = ks.map(function (x) { return x.name; }).filter(Boolean);
    if (ks.length > 1) k = null;
    var ew = k ? erwartetIn(k.geb) : null, gr = istGrosseltern();
    var fuer = ks.length > 1
      ? (namen.length ? "Für " + namen.map(function (n) { return "<strong>" + esc(n) + "</strong>"; }).join(namen.length === 2 ? " und " : ", ") : gr ? "Für deine Enkelkinder" : "Für deine Kinder")
      : ew != null
      ? (k.name ? "<strong>" + esc(k.name) + "</strong> " : gr ? "Dein Enkelkind " : "Dein Baby ") + esc(erwartetText(ew)) + ". Schön, dass du dich vorbereitest." +
        ' · <button type="button" class="link-btn" data-profil-oeffnen>Ändern</button>'
      : k && (k.name || mon != null || k.alter)
      ? "Für " + (k.name ? "<strong>" + esc(k.name) + "</strong>" : gr ? "dein Enkelkind" : "dein Kind") + (mon != null ? ", " + esc(alterText(mon)) : k.alter ? ", " + esc(W.alter[k.alter]) : "") +
        ' · <button type="button" class="link-btn" data-profil-oeffnen>Ändern</button>'
      : "Kurze Antworten auf Erziehungsfragen, aus ausgewählten Eltern-Podcasts.";
    var tg = tageszeitGruss();
    return '<div class="start-kopf"><div class="start-kopf-text"><h1>' + esc(tg) + (name ? ', <span class="gruss-name">' + esc(name) + "</span>" : "") + (tg === "Noch wach" ? "?" : "") + "</h1><p>" + fuer + "</p></div></div>" +
      '<a class="such-knopf" href="#/suche" data-zur-suche><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><span>Was beschäftigt dich gerade?</span></a>';
  }
  // Impuls für heute: jeden Tag ein anderes Thema, passend zum Alter des Kindes
  function impulsHeute() {
    var liste = KERN.map(function (id) { return NACH_ID[id]; }).filter(function (a) { return a && (a.tipps || []).length && !a.medizinisch; });
    var ints = interessen();
    if (ints.length) {
      var aus = W.artikel.filter(function (a) { return (a.tipps || []).length && !a.medizinisch && !a.sensibel && (a.bereiche || []).some(function (b) { return ints.indexOf(b) >= 0; }); });
      aus.sort(function (x, y) { return kernRang(x) - kernRang(y) || x.id.localeCompare(y.id); });
      if (aus.length > 3) liste = aus;
    }
    // Harter Altersfilter: nur Themen, die zu mindestens einem Kind passen (kein „Schule“ für Kleinkinder)
    var gruppen = kinderAlterGruppen();
    if (gruppen.length) {
      var p = liste.filter(function (a) { return passtZuAlter(a, gruppen); });
      if (p.length < 3) {
        p = W.artikel.filter(function (a) { return (a.tipps || []).length && !a.medizinisch && passtZuAlter(a, gruppen); });
        p.sort(function (x, y) { return kernRang(x) - kernRang(y) || x.id.localeCompare(y.id); });
      }
      liste = p;
    }
    var ks = kinderProfil(), alleErwartet = ks.length && ks.every(kindErwartet);
    if (alleErwartet) { // Baby unterwegs: Schwangerschaft, Geburt, erste Zeit
      var sw = themenFuerKind(ks[0]).slice(0, 12).filter(function (a) { return (a.tipps || []).length; });
      var ohneMed = sw.filter(function (a) { return !a.medizinisch; });
      liste = ohneMed.length >= 3 ? ohneMed : sw.slice(0, 8);
    } else if (!ks.length) {
      // Ohne Kind im Profil keine Themen, die ein älteres Geschwisterkind voraussetzen (außer ausdrücklich gewählt)
      liste = liste.filter(function (a) { return ints.indexOf("geschwister") >= 0 || (a.bereiche || []).indexOf("geschwister") < 0; });
    }
    if (istGrosseltern() && !alleErwartet) { // ab und zu ein Thema speziell für Großeltern
      var gt = ["grosseltern", "frueher-nicht-geschadet"].map(function (id) { return NACH_ID[id]; }).filter(function (a) { return a && (a.tipps || []).length && liste.indexOf(a) < 0; });
      liste = liste.concat(gt);
    }
    if (!liste.length) return "";
    var heute = new Date(), tag = Math.floor(Date.UTC(heute.getFullYear(), heute.getMonth(), heute.getDate()) / 864e5);
    var a = liste[tag % liste.length], tipp = a.tipps[tag % a.tipps.length];
    return '<a class="impuls" href="#/artikel/' + encodeURIComponent(a.id) + '"><small>Impuls für heute</small><strong>' + esc(a.titel) + "</strong><span>" + esc(tipp) + "</span></a>";
  }
  // Themen sortiert nach Passung zu einer Altersgruppe (und genauem Alter, falls bekannt)
  function passendFuer(alter, mon) {
    return W.artikel.filter(function (a) { return (a.alter || []).indexOf(alter) >= 0 && !a.sensibel; })
      .sort(function (x, y) {
        var ax = (x.alter || []).length >= 4 ? 1 : 0, ay = (y.alter || []).length >= 4 ? 1 : 0; // für alle Altersstufen getaggte Themen später
        var bx = alter === "0-1" && (x.bereiche || []).indexOf("baby") >= 0 ? 0 : 1, by = alter === "0-1" && (y.bereiche || []).indexOf("baby") >= 0 ? 0 : 1;
        var rx = alter === "0-1" ? BABY_KERN.indexOf(x.id) : -1, ry = alter === "0-1" ? BABY_KERN.indexOf(y.id) : -1;
        if (rx >= 0 || ry >= 0) return (rx < 0 ? 999 : rx) - (ry < 0 ? 999 : ry);
        return (x.medizinisch ? 1 : 0) - (y.medizinisch ? 1 : 0) || bx - by || ax - ay || (mon != null ? altersNaehe(x, mon) - altersNaehe(y, mon) : 0) || ((x.alter || []).length - (y.alter || []).length) || kernRang(x) - kernRang(y) || relevanz(x, y);
      });
  }
  /* ---------- Startseite: Überblick in Kacheln ---------- */
  function neueFolgen() { return folgenListe("alle", true).filter(function (x) { return istNeu(x.d); }); }
  function minuten(l) { return l ? Math.max(1, Math.round(sekunden(l) / 60)) + " Min." : ""; }
  function coverImg(p, groesse) {
    return COVER[p] ? '<img src="' + COVER[p].src + '" alt="" width="' + groesse + '" height="' + groesse + '" loading="lazy">' : '<span class="kachel-mono pod-' + esc(p) + '">' + esc(MONOGRAMM[p] || "♪") + "</span>";
  }
  // Breite Kachel oben: Weiterhören, sonst Weiterlesen, sonst die neueste Folge
  function kachelWeiter() {
    var z = lies("zuletzt", null);
    if (z && z.p && FOLGEN[z.p] && FOLGEN[z.p][z.n] && sicherUrl(FOLGEN[z.p][z.n].a) && z.pos >= 10) {
      var f = FOLGEN[z.p][z.n], rest = Math.max(0, z.dur - z.pos), pro = z.dur ? Math.min(100, Math.round(z.pos / z.dur * 100)) : 0;
      return '<button type="button" class="kachel kachel-breit kachel-hoeren" data-weiterhoeren="' + esc(z.p + "|" + z.n + "|" + z.pos) + '" aria-label="Weiterhören: ' + esc(f.t) + '">' +
        '<span class="kachel-cover">' + coverImg(z.p, 60) + "</span>" +
        '<span class="kachel-text"><small>Weiterhören</small><strong>' + esc(f.t) + '</strong><span class="weiter-balken"><i style="width:' + pro + '%"></i></span>' +
        "<small class=\"kachel-meta\">" + esc(kurzName(z.p)) + " · noch " + Math.max(1, Math.round(rest / 60)) + " Min.</small></span>" +
        '<span class="kachel-play" aria-hidden="true">' + PLAY_SVG + "</span></button>";
    }
    // Weiterlesen nur mit einem zuletzt geöffneten Thema, das zum Alter der Kinder passt
    var gw = kinderAlterGruppen(), a = null;
    verlauf.some(function (id) { var x = NACH_ID[id]; if (x && passtZuAlter(x, gw)) { a = x; return true; } return false; });
    if (a) {
      var erl = (lies("erledigt", {})[a.id] || []).length, n = (a.tipps || []).length;
      return '<a class="kachel kachel-breit" href="#/artikel/' + encodeURIComponent(a.id) + '"><span class="kachel-icon"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z"/></svg></span>' +
        '<span class="kachel-text"><small>Weiterlesen</small><strong>' + esc(a.titel) + '</strong><small class="kachel-meta">' +
        (n ? erl + " von " + n + " Tipps ausprobiert" : esc(lesedauer(a, true))) + '</small></span><span class="kachel-pfeil" aria-hidden="true">›</span></a>';
    }
    var x = folgenListe("alle", true)[0];
    if (!x) return "";
    var fn = FOLGEN[x.p][x.n];
    return '<button type="button" class="kachel kachel-breit kachel-hoeren" data-folge="' + esc(x.p + "|" + x.n) + '" aria-label="Neueste Folge abspielen: ' + esc(fn.t) + '">' +
      '<span class="kachel-cover">' + coverImg(x.p, 60) + "</span>" +
      '<span class="kachel-text"><small>Neueste Folge</small><strong>' + esc(fn.t) + '</strong><small class="kachel-meta">' + esc(kurzName(x.p)) + " · " + esc(wannText(fn.d)) + "</small></span>" +
      '<span class="kachel-play" aria-hidden="true">' + PLAY_SVG + "</span></button>";
  }
  function kachelNeu() {
    var neu = neueFolgen(), liste = neu.length ? neu : folgenListe("alle", true).slice(0, 5), pods = [];
    liste.forEach(function (x) { if (pods.indexOf(x.p) < 0) pods.push(x.p); });
    var offen = neu.filter(function (x) { return !istGehoert(x.p + "|" + x.n); }).length;
    return '<button type="button" class="kachel" data-neue-folgen>' +
      "<small>" + (neu.length ? "Neue Folgen" : "Neueste Folgen") + "</small>" +
      (neu.length ? '<span class="kachel-zahl">' + neu.length + "</span><span class=\"kachel-meta\">" + (offen && offen < neu.length ? offen + " davon ungehört" : "seit letzter Woche") + "</span>"
        : '<span class="kachel-meta">Zuletzt ' + esc(wannText(liste[0] ? liste[0].d : "")) + "</span>") +
      '<span class="kachel-stapel" aria-hidden="true">' + pods.slice(0, 5).map(function (p) { return coverImg(p, 30); }).join("") + "</span></button>";
  }
  // „Jetzt dran“ lässt sich mit dem Pfeil weiterdrehen: jede Runde das nächste passende Thema je Kind
  var dranRunde = 0, DRAN_AUSWAHL = 15;
  function kachelDran() {
    var ks = kinderProfil().filter(function (k) { return k.alter; }).slice(0, 3), zeilen = [], schon = [];
    ks.forEach(function (k, i) {
      var kand = themenFuerKind(k).filter(function (x) { return schon.indexOf(x) < 0; });
      if (!kindErwartet(k)) kand = kand.filter(function (x) { return !x.medizinisch; });
      kand = kand.slice(0, DRAN_AUSWAHL); // nur die am besten passenden Themen kommen dran
      var a = kand.length ? kand[dranRunde % kand.length] : null;
      if (!a) return; schon.push(a);
      var name = k.name || (ks.length > 1 ? kindWort() + " " + (i + 1) : kindErwartet(k) ? (istGrosseltern() ? "Enkelkind unterwegs" : "Baby unterwegs") : istGrosseltern() ? "Dein Enkelkind" : "Dein Kind");
      zeilen.push('<a class="dran-zeile" href="#/artikel/' + encodeURIComponent(a.id) + '"><span class="dran-av av-' + (i % 3) + '" aria-hidden="true">' + esc(name.charAt(0).toUpperCase()) + "</span>" +
        '<span class="dran-text"><b>' + esc(name) + "</b><span>" + esc(a.titel) + "</span></span></a>");
    });
    if (!zeilen.length && kindalter) {
      var bl = passendFuer(kindalter, null).filter(function (x) { return !x.medizinisch; }).slice(0, DRAN_AUSWAHL), b = bl.length ? bl[dranRunde % bl.length] : null;
      if (b) zeilen.push('<a class="dran-zeile" href="#/artikel/' + encodeURIComponent(b.id) + '"><span class="dran-av av-0" aria-hidden="true">' + esc(W.alter[kindalter].charAt(0)) + "</span>" +
        '<span class="dran-text"><b>' + esc(W.alter[kindalter]) + "</b><span>" + esc(b.titel) + "</span></span></a>");
    }
    if (!zeilen.length) return '<button type="button" class="kachel" data-profil-oeffnen><small>Jetzt dran</small><span class="kachel-leer">Wie alt ist dein ' + kindWort() + "? Oder ist ein Baby unterwegs? Dann zeigen wir, was gerade passt.</span>" +
      '<span class="kachel-link">' + kindWort() + " eintragen ›</span></button>";
    return '<div class="kachel kachel-dran"><div class="dran-kopf"><small>Jetzt dran</small>' +
      '<button type="button" class="dran-neu" data-dran-neu aria-label="Andere passende Themen zeigen" title="Andere Themen"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg></button></div>' +
      zeilen.join("") + "</div>";
  }
  // Woche für Woche (Vorschau): geschätztes Gewicht, Median (50. Perzentile), beide Geschlechter.
  // Quelle: WHO Fetal Growth Charts, Kiserud et al., PLOS Medicine 2017, Table 11 (https://doi.org/10.1371/journal.pmed.1002220).
  // Schlüssel = vollendete Schwangerschaftswochen (z. B. 29 = 29+0 bis 29+6). Werte nicht ändern, nur aus der Quelle.
  var VG_GEWICHT = { 14: 90, 15: 114, 16: 144, 17: 179, 18: 222, 19: 272, 20: 330, 21: 398, 22: 476, 23: 565, 24: 665, 25: 778, 26: 902, 27: 1039,
    28: 1189, 29: 1350, 30: 1523, 31: 1707, 32: 1901, 33: 2103, 34: 2312, 35: 2527, 36: 2745, 37: 2966, 38: 3186, 39: 3403, 40: 3617 };
  // Vergleich mit Dingen, die ein festes Packungsgewicht haben
  function gewichtVergleich(g) {
    var e = g < 200 ? [100, "Tafel Schokolade", "Tafeln Schokolade", "je 100 g"] : g < 450 ? [250, "Päckchen Butter", "Päckchen Butter", "je 250 g"] : g < 900 ? [500, "Paket Nudeln", "Pakete Nudeln", "je 500 g"] : [1000, "Packung Mehl", "Packungen Mehl", "je 1 kg"];
    var n = Math.max(1, Math.round(g / e[0] * 2) / 2), f = g / (n * e[0]);
    var wort = n === 1 ? "eine " + e[1] : n === 1.5 ? "anderthalb " + e[2] : String(n).replace(".", ",") + " " + e[2];
    if (n === 1 && e[1] === "Päckchen Butter") wort = "ein Päckchen Butter";
    if (n === 1 && e[1] === "Paket Nudeln") wort = "ein Paket Nudeln";
    return (f > 1.08 ? "etwas schwerer als " : f < 0.92 ? "etwas leichter als " : "etwa so schwer wie ") + wort + " (" + (n === 1 ? e[3].replace("je ", "") : e[3]) + ")";
  }
  function sswZeile(x) {
    var g = VG_GEWICHT[Math.min(40, x.w)];
    return '<details class="ssw-box"' + (lies("sswZu", false) ? "" : " open") + '><summary class="ssw-kopf" data-ssw><span class="ssw-zahl">' + (x.w + 1) + '.</span><span><strong>Schwangerschaftswoche</strong><small>' + x.w + "+" + x.d + '</small></span><svg class="ssw-pfeil" aria-hidden="true" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></summary>' +
      (g ? '<p class="ssw-text"><strong>Ungefähr ' + g.toLocaleString("de-DE") + " g.</strong> Dein Baby ist jetzt " + esc(gewichtVergleich(g)) + ".</p>" +
        '<p class="ssw-hinweis">Mittelwert laut WHO-Wachstumskurven (Kiserud u. a., 2017). Jedes Baby wächst anders. Fragen besprichst du mit deiner Hebamme oder Ärztin.</p>'
        : '<p class="ssw-hinweis">Gewichtsangaben gibt es ab der 15. Schwangerschaftswoche.</p>') + "</details>";
  }
  // Vorschau: „Schwangerschaft & Geburt“ oben auf der Startseite, sobald ein Baby unterwegs ist
  function kachelGeburt() {
    if (!vgAktiv) return "";
    var k = kinderProfil().filter(kindErwartet)[0];
    if (!k) return "";
    var ew = erwartetIn(k.geb), liste = vgPhase(ew).map(function (id) { return NACH_ID[id]; }).filter(Boolean);
    var start = (Math.floor(Date.now() / 864e5) * 3) % Math.max(1, liste.length), drei = [];
    for (var i = 0; i < Math.min(3, liste.length); i++) drei.push(liste[(start + i) % liste.length]);
    var anzahl = W.artikel.filter(function (a) { return (a.bereiche || []).indexOf("schwangerschaft-geburt") >= 0; }).length;
    return '<div class="kachel kachel-breit kachel-dran kachel-geburt"><div class="dran-kopf"><small>Vor der Geburt</small></div>' +
      (sswAus(k.geb) ? sswZeile(sswAus(k.geb)) : "") +
      '<p class="geburt-phase"><strong>' + esc(sswAus(k.geb) ? (sswAus(k.geb).rest <= 1 ? "Der Termin ist diese Woche." : "Noch etwa " + sswAus(k.geb).rest + " Wochen bis zum Termin.") : ew <= 1 ? "Die Geburt ist bald" : "Noch etwa " + ew + " Monate") + "</strong> " +
      esc(ew <= 3 ? "Jetzt geht es um Geburtsbeginn, Wehen und die ersten Tage." : "Zeit für Vorsorge, Wohlfühlen und eine ruhige Vorbereitung.") + "</p>" +
      drei.map(function (a) { return '<a class="dran-zeile" href="#/artikel/' + encodeURIComponent(a.id) + '"><span class="dran-av av-1" aria-hidden="true">' + bereichIcon("schwangerschaft-geburt") + '</span><span class="dran-text"><span>' + esc(a.titel) + "</span></span></a>"; }).join("") +
      '<a class="kachel-link" href="#/themen/schwangerschaft-geburt">Alle ' + anzahl + " Themen ›</a></div>";
  }
  function kachelImpuls() {
    var h = impulsHeute();
    if (!h) return "";
    return h.replace('class="impuls"', 'class="kachel kachel-breit kachel-impuls"').replace("</a>", '<span class="kachel-pfeil" aria-hidden="true">›</span></a>');
  }
  // Unten: Themen zum Entdecken, passend zu den Kindern (wischbare Karten)
  function entdecken() {
    var ks = kinderProfil(), alle = ks.length > 1 && profil.aktiv === -1, wahl = [], etikett = {};
    var html = '<h2 class="section-title">' + (kindalter || alle ? "Für dich entdecken" : "Wie alt ist dein " + kindWort() + "?") + "</h2>" + kinderWahl();
    if (alle) {
      var mitAlter = ks.filter(function (k) { return k.alter; });
      var listen = mitAlter.map(themenFuerKind);
      for (var r = 0; wahl.length < 8 && r < 30; r++) listen.forEach(function (l, i) {
        if (wahl.length < 8 && l[r] && wahl.indexOf(l[r]) < 0) { wahl.push(l[r]); etikett[l[r].id] = (mitAlter[i].name || kindWort() + " " + (i + 1)) + (kindErwartet(mitAlter[i]) ? " · unterwegs" : mitAlter[i].geb ? " · " + alterText(kindMonate(mitAlter[i]), true) : ""); }
      });
    } else {
      if (!kinderMitAlter()) {
        html += '<div class="alter-wahl" role="group" aria-label="Alter des Kindes">' + Object.keys(W.alter).map(function (k) {
          return '<button type="button" class="alter-chip" data-kindalter="' + k + '" aria-pressed="' + (kindalter === k) + '">' + esc(W.alter[k]) + "</button>";
        }).join("") + "</div>";
      }
      if (!kindalter) return html;
      var k = aktivesKind(), mon = kindMonate(k), erw = kindErwartet(k);
      wahl = (erw ? themenFuerKind(k) : passendFuer(kindalter, mon)).slice(0, 8);
      var et = erw ? (k.name ? k.name + " · unterwegs" : "Baby unterwegs") : k && k.name ? k.name + (mon != null ? " · " + alterText(mon, true) : "") : W.alter[kindalter];
      wahl.forEach(function (a) { etikett[a.id] = et; });
    }
    html += '<div class="entdecken-reihe">' + wahl.map(function (a) {
      var pods = podcastsVon(a).length, n = (a.tipps || []).length;
      return '<a class="entdecken-karte" href="#/artikel/' + encodeURIComponent(a.id) + '"><small>' + esc(etikett[a.id] || "") + "</small><strong>" + esc(a.titel) + "</strong>" +
        '<span class="kachel-meta">' + (n ? n + " Tipps" : esc(lesedauer(a, true))) + (pods ? " · " + pods + (pods === 1 ? " Podcast" : " Podcasts") : "") + "</span></a>";
    }).join("") + "</div>";
    if (!alle) html += '<button type="button" class="alle-btn" data-alle-alter>Alle ' + passendFuer(kindalter, null).length + " Themen für " + esc(W.alter[kindalter]) + "</button>";
    return html;
  }
  function feedbackKasten() {
    return '<button type="button" class="feedback-kasten" data-beta><span class="fb-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 6h16v12H4z"/><path d="M4 7l8 6 8-6"/></svg></span>' +
      '<span class="fb-text"><strong>Eli ist noch in Arbeit</strong><span>Was fehlt dir, was stört dich? Schreib uns.</span></span><span class="kachel-pfeil" aria-hidden="true">›</span></button>';
  }
  // Pop-up mit höchstens acht akuten Themen, passend zum Alter der Kinder
  var AKUT_MEHR = [["angst-kind", "Kind hat Angst"], ["waehlerisches-essen", "Kind isst nicht"], ["baby-weinen", "Baby weint viel"], ["babyschlaf", "Baby schläft nicht"], ["trotz-autonomie", "Alles ist „Nein“"], ["bildschirmzeit", "Streit um Bildschirmzeit"]];
  function zeigeAkutThemen() {
    var g = kinderAlterGruppen(), liste = SOFORT.concat(AKUT_MEHR).filter(function (x) {
      var a = NACH_ID[x[0]]; return a && (x[0] === "erschoepfte-eltern" || passtZuAlter(a, g));
    });
    // „Ich kann nicht mehr“ steht immer mit drin
    var eltern = liste.filter(function (x) { return x[0] === "erschoepfte-eltern"; });
    liste = liste.filter(function (x) { return x[0] !== "erschoepfte-eltern"; }).slice(0, 8 - eltern.length).concat(eltern);
    oeffneBlatt2('<h2 id="blatt-titel" class="akut-titel">Was war heute schwierig?</h2><div class="akut-raster">' + liste.map(function (x) {
      return '<a class="akut-chip" data-akut-ziel href="#/soforthilfe/' + x[0] + '">' + esc(x[1]) + "</a>";
    }).join("") + '</div><p class="akut-not">Im Notfall <a href="tel:112">112</a> · <a data-akut-ziel href="#/notfall">Alle Nummern</a></p>' +
      '<button type="button" class="alle-btn" data-akut-zu>Schließen</button>');
  }
  function zeigeStart() {
    // Schnellzugriff: akute Situationen und die eigenen Themen in einer Reihe
    var ints = interessen();
    // Rückblick-Karte statt Knopfreihe; eigene Themen nur, wenn welche gewählt sind
    var schnell = '<button type="button" class="rueckblick" id="soforthilfe" data-akut-auf aria-haspopup="dialog"><span><strong>Was war heute schwierig?</strong>' +
      "<small>Kurze Tipps fürs nächste Mal</small></span>" + '<span class="kachel-pfeil" aria-hidden="true">›</span></button>' +
      (ints.length ? '<div class="akut-reihe schnell-reihe" aria-label="Deine Themen">' + ints.map(function (k) {
        return '<a class="akut-chip deine-chip" href="#/themen/' + encodeURIComponent(k) + '">' + bereichIcon(k) + esc(W.bereiche[k]) + "</a>";
      }).join("") + '<button type="button" class="akut-chip deine-chip deine-mehr" data-profil-themen>+ Ändern</button></div>' : "");
    var html = startKopf() + schnell + frageKarte() + installHinweis() +
      '<h2 class="section-title">Dein Überblick</h2><div class="dashboard">' + kachelGeburt() + kachelWeiter() + kachelNeu() + kachelDran() + kachelImpuls() + "</div>" +
      entdecken();
    if (!ints.length) html += '<button type="button" class="alle-btn themen-waehlen" data-profil-themen>Eigene Themen auswählen</button>';
    html += feedbackKasten();
    html += '<aside class="notfall notfall-kurz" id="hilfe"><strong>Akute Sorge?</strong> Im Notfall <a href="tel:112">112</a>, Elterntelefon <a href="tel:08001110550">0800 111 0 550</a>. <a href="#/notfall">Alle Nummern</a></aside>';
    view.innerHTML = html;
    document.title = "Eli – Antworten aus Eltern-Podcasts";
  }

  /* ---------- Suchseite ohne Suchbegriff: Stöbern ---------- */
  var letzteSuchen = lies("suchen", []), suchTimer;
  function merkeSuche(q) {
    clearTimeout(suchTimer);
    if (q.length < 3) return;
    suchTimer = setTimeout(function () {
      letzteSuchen = [q].concat(letzteSuchen.filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); })).slice(0, 5);
      schreib("suchen", letzteSuchen);
    }, 1500);
  }
  function zeigeSucheLeer() {
    var html = "";
    if (letzteSuchen.length) {
      html += '<h2 class="section-title">Zuletzt gesucht</h2><ul class="zuletzt-gesucht">' + letzteSuchen.map(function (x) {
        return '<li><button type="button" data-q="' + esc(x) + '"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>' + esc(x) + "</button></li>";
      }).join("") + '</ul><button type="button" class="link-btn suchen-weg" data-suchen-weg>Verlauf löschen</button>';
    }
    html += '<h2 class="section-title">Häufige Fragen</h2><div class="suggestions">' +
      BEISPIELE.map(function (b) { return '<button type="button" class="suggestion" data-q="' + esc(b) + '">' + esc(b) + "</button>"; }).join("") + "</div>";
    html += '<h2 class="section-title" id="bereiche">Stöbern nach Bereich</h2>' + themenKacheln(true);
    if (verlauf.length) html += '<h2 class="section-title">Zuletzt angesehen</h2>' + kartenListe(verlauf.map(function (id) { return NACH_ID[id]; }).slice(0, 4));
    var az = W.artikel.slice().sort(function (a, b) { return a.titel.localeCompare(b.titel, "de"); });
    html += '<details class="alle" id="az"><summary>Alle ' + az.length + " Themen von A bis Z</summary>" + kartenListe(az) + "</details>";
    view.innerHTML = html;
  }

  function richteWischEin() {
    var sc = view.querySelector(".swipe-areas"), dots = view.querySelector(".swipe-dots");
    if (!sc || !dots) return;
    var seiten = 0;
    function bau() {
      var n = Math.max(1, Math.round(sc.scrollWidth / Math.max(sc.clientWidth, 1)));
      if (sc.scrollWidth <= sc.clientWidth + 4) n = 1;
      if (n === seiten) return;
      seiten = n; dots.innerHTML = "";
      for (var i = 0; i < n; i++) dots.appendChild(document.createElement("span"));
      dots.hidden = n < 2; akt();
    }
    function akt() {
      var max = sc.scrollWidth - sc.clientWidth;
      var i = max > 0 ? Math.round(sc.scrollLeft / max * (seiten - 1)) : 0;
      Array.prototype.forEach.call(dots.children, function (d, j) { d.className = j === i ? "on" : ""; });
    }
    sc.addEventListener("scroll", akt, { passive: true });
    window.addEventListener("resize", bau);
    bau();
  }


  function zeigeNotfall() {
    document.body.classList.add("compact");
    $("#search-area").hidden = true;
    setzeNav("");
    var nummern = [
      ["112", "tel:112", "Notruf", "Bei Atemnot, Bewusstlosigkeit, Krampfanfall, schweren Verletzungen oder wenn du dir große Sorgen machst. Sofort anrufen, nicht erst nachlesen."],
      ["116 117", "tel:116117", "Ärztlicher Bereitschaftsdienst", "Wenn die Praxis geschlossen ist und es nicht lebensbedrohlich wirkt, zum Beispiel nachts oder am Wochenende."],
      ["Giftinformation", "", "Giftnotruf", "Bei Verdacht auf verschluckte Reinigungsmittel, Medikamente oder Pflanzen: Die Nummer des Giftinformationszentrums deiner Region am besten schon jetzt ins Handy speichern."],
      ["0800 111 0 550", "tel:08001110550", "Elterntelefon", "Kostenlos und anonym, wenn du am Ende deiner Kräfte bist oder jemanden zum Reden braucht."]
    ];
    var themen = [["erste-hilfe", "Erste Hilfe bei Kindern"], ["fieber", "Fieber beim Kind"], ["baby-hitze", "Hitze beim Baby"], ["unfaelle-vorbeugen", "Unfälle vorbeugen"], ["wassersicherheit", "Wassersicherheit"], ["kindersitz", "Kindersitz im Auto"]]
      .filter(function (t) { return NACH_ID[t[0]]; });
    view.innerHTML = '<article class="article notfall-seite"><button type="button" class="back" data-back>← Zurück</button>' +
      '<p class="sos-label">Notfall</p><h1>Wen du jetzt anrufen kannst</h1>' +
      '<ul class="nummern">' + nummern.map(function (n) {
        return "<li>" + (n[1] ? '<a class="nummer" href="' + n[1] + '">' + esc(n[0]) + "</a>" : '<span class="nummer ohne">' + esc(n[0]) + "</span>") +
          "<div><strong>" + esc(n[2]) + "</strong><span>" + esc(n[3]) + "</span></div></li>";
      }).join("") + "</ul>" +
      '<h2>Kurz nachgelesen</h2><p class="muted">Aussagen von Gästen und Hosts aus den Podcasts. Sie ersetzen keinen Erste-Hilfe-Kurs und keine ärztliche Beratung.</p>' +
      '<div class="karten-notfall">' + ["erste-hilfe", "fieber", "baby-hitze"].filter(function (k) { return NACH_ID[k]; }).map(function (k) {
        var a = NACH_ID[k];
        return '<details class="nkarte"><summary>' + esc(a.titel) + "</summary><p>" + esc(a.kurz) + "</p>" +
          '<ol class="tips">' + (a.tipps || []).slice(0, 4).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ol>" +
          '<a class="primary-btn" href="#/artikel/' + encodeURIComponent(a.id) + '">Ganzen Artikel lesen</a></details>';
      }).join("") + "</div>" +
      '<h2>Weitere Themen</h2>' +
      '<div class="related">' + themen.map(function (t) { return '<a href="#/artikel/' + t[0] + '">' + esc(t[1]) + "</a>"; }).join("") + "</div></article>";
    window.scrollTo(0, 0);
    document.title = "Notfall · Eli";
  }

  function zeigeSoforthilfe(id) {
    var a = NACH_ID[id];
    if (!a) { location.hash = "#/"; return; }
    document.body.classList.add("compact");
    $("#search-area").hidden = true;
    setzeNav("");
    view.innerHTML = '<article class="article"><button type="button" class="back" data-back>← Zurück</button>' +
      '<p class="sos-label">Kurz-Tipps</p><h1>' + esc(a.titel) + "</h1>" +
      "<h2>Das kann helfen</h2><ol class=\"tips\">" +
      (a.tipps || []).slice(0, 3).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ol>" +
      '<div class="answer"><div class="answer-label">Kurz gesagt</div>' + esc(a.kurz) + "</div>" +
      (a.medizinisch ? '<p class="med-note"><strong>Gesundheitsthema:</strong> Das ist keine medizinische Beratung, sondern allgemeine Information.</p>' : "") +
      '<p><a class="primary-btn" href="#/artikel/' + encodeURIComponent(a.id) + '">Ganzen Artikel lesen</a></p>' +
      '<aside class="notfall"><strong>Bei akuten Sorgen</strong> (Fieber, Entwicklung, Krise): Kinderarzt oder Kinderärztin, ' +
      'Elterntelefon <a href="tel:08001110550">0800 111 0 550</a> (kostenlos, anonym). Im Notfall <a href="tel:112">112</a>.</aside></article>';
    window.scrollTo(0, 0);
    document.title = "Soforthilfe: " + a.titel + " · Eli";
  }

  /* ---------- Neueste Folgen als Wiedergabeliste ---------- */
  var podFolgenFilter = "alle", podFolgenAnzahl = 10, podFolgenQ = "";
  function folgenListe(filter, ohneSuche) {
    var out = [];
    Object.keys(FOLGEN).forEach(function (p) {
      if (filter !== "alle" && p !== filter) return;
      if (!W.podcasts[p] && p !== filter) return; // Vorschau-Podcasts nicht in die normalen Listen mischen
      Object.keys(FOLGEN[p]).forEach(function (n) {
        var f = FOLGEN[p][n];
        if (f && sicherUrl(f.a)) out.push({ p: p, n: n, d: f.d || "" });
      });
    });
    out.sort(function (x, y) { return x.d < y.d ? 1 : x.d > y.d ? -1 : Number(y.n) - Number(x.n); });
    var q = ohneSuche ? "" : Suche.falte(podFolgenQ).trim();
    if (q) {
      var woerter = q.split(/\s+/).filter(Boolean);
      out = out.filter(function (x) {
        var f = FOLGEN[x.p][x.n], text = Suche.falte(f.t + " " + (f.b || ""));
        return woerter.every(function (w) { return text.indexOf(w) >= 0; });
      });
    }
    return out;
  }
  var PLAY_SVG = '<svg class="i-play" aria-hidden="true" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/></svg>' +
    '<svg class="i-pause" aria-hidden="true" viewBox="0 0 24 24"><path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z" fill="currentColor" stroke="none"/></svg>';
  function folgeZeileHtml(x) {
    var f = FOLGEN[x.p][x.n], k = x.p + "|" + x.n, gh = istGehoert(k);
    return '<li class="folge-zeile pod-' + esc(x.p) + (gh ? " gehoert" : "") + '"><button type="button" class="fz-play" data-folge="' + esc(x.p + "|" + x.n) + '" aria-label="Folge abspielen: ' + esc(f.t) + '">' + PLAY_SVG + "</button>" +
      '<div class="fz-body"><div class="fz-t">' + (!gh && istNeu(f.d) ? '<span class="neu-marke">Neu</span>' : "") + esc(f.t) + '</div><div class="fz-m"><span class="gehoert-marke">✓ Gehört · </span>' + esc(kurzName(x.p)) + " · Folge " + esc(x.n) +
      (f.d ? " · " + datumDe(f.d) : "") + (f.l ? " · " + esc(f.l.replace(/^0:/, "")) : "") + "</div></div></li>";
  }
  function rendereFolgen() {
    var box = $("#folgen-sektion");
    if (!box) return;
    var liste = folgenListe(podFolgenFilter), zeigen = liste.slice(0, podFolgenAnzahl);
    var chips = ["alle"].concat(Object.keys(W.podcasts).filter(function (k) { return Object.keys(FOLGEN[k] || {}).length; })).map(function (k) {
      return '<button type="button" class="pf-chip' + (k === "alle" ? "" : " pod-" + esc(k)) + '" data-pfilter="' + esc(k) + '" aria-pressed="' + (k === podFolgenFilter) + '">' +
        esc(k === "alle" ? "Alle Podcasts" : kurzName(k)) + "</button>";
    }).join("");
    var play = '<svg class="i-play" aria-hidden="true" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/></svg>' +
      '<svg class="i-pause" aria-hidden="true" viewBox="0 0 24 24"><path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z" fill="currentColor" stroke="none"/></svg>';
    box.innerHTML = "<h2>Neueste Folgen</h2>" +
      '<p class="muted">Spielt die Folgen nacheinander ab, beginnend mit der neuesten. Das geht auch bei gesperrtem Bildschirm.</p>' +
      '<input type="search" id="pf-suche" class="pf-suche" placeholder="Folge suchen, zum Beispiel „Trotz“ oder „Schlaf“" aria-label="Folgen nach Titel durchsuchen" autocomplete="off" value="' + esc(podFolgenQ) + '">' +
      '<div class="pf-chips" role="group" aria-label="Podcast wählen">' + chips + "</div>" +
      (liste.length ? '<button type="button" class="primary-btn pf-start" data-liste-start>▶ ' + (podFolgenQ.trim() ? "Treffer nacheinander abspielen" : "Ab der neuesten Folge abspielen") + "</button>"
        : '<p class="muted pf-leer">Keine Folge mit diesem Wort im Titel gefunden.</p>') +
      '<ol class="folgen-liste">' + zeigen.map(folgeZeileHtml).join("") + "</ol>" +
      (liste.length > zeigen.length ? '<button type="button" class="alle-btn" data-folgen-mehr>Mehr Folgen zeigen (' + (liste.length - zeigen.length) + " weitere)</button>" : "");
    player.markiere();
  }

  /* ---------- Themen: alle Bereiche auf einer eigenen Seite ---------- */
  function zaehleImBereich(k) { return W.artikel.filter(function (a) { return (a.bereiche || []).indexOf(k) >= 0; }).length; }
  // Eine Kachel-Form für alle Bereichs-Übersichten (Themen-Seite und Suche)
  function themenKacheln(alsKnopf) {
    return '<ul class="themen-liste">' + Object.keys(W.bereiche).map(function (k) {
      var n = zaehleImBereich(k);
      var innen = bereichIcon(k) + '<span class="themen-text"><strong>' + esc(W.bereiche[k]) + "</strong>" +
        "<small>" + esc(BEREICH_TEXT[k] || "") + '</small><em class="themen-anzahl">' + n + (n === 1 ? " Thema" : " Themen") + "</em></span>";
      return "<li>" + (alsKnopf
        ? '<button type="button" class="themen-karte" data-bereich="' + esc(k) + '">' + innen + "</button>"
        : '<a class="themen-karte" href="#/themen/' + encodeURIComponent(k) + '">' + innen + "</a>") + "</li>";
    }).join("") + "</ul>";
  }
  function zeigeThemen() {
    document.body.classList.add("compact");
    $("#search-area").hidden = true;
    setzeNav("themen");
    view.innerHTML = '<h1 class="gross-titel">Themen</h1>' +
      '<p class="gross-sub">Alles, was Eli aus den Podcasts gesammelt hat, sortiert nach Bereichen: vom Schlaf über Wutanfälle bis zur Kita. ' +
      "Jedes Thema erklärt kurz, was hilft, gibt Tipps zum Ausprobieren und zeigt die Stelle in der Folge zum Nachhören.</p>" +
      '<a class="themen-az themen-az-oben" href="#/themen/a-z"><strong>Alle ' + W.artikel.length + " Themen von A bis Z</strong><span>Die komplette Liste, alphabetisch</span></a>" +
      '<p class="themen-hinweis">Viele Themen passen in mehrere Bereiche, zum Beispiel „Wutanfall“ zu Gefühle und zu Grenzen. Sie stehen dann in jedem passenden Bereich.</p>' +
      themenKacheln(false) +
      '<a class="themen-az" href="#/themen/a-z"><strong>Alle ' + W.artikel.length + " Themen von A bis Z</strong><span>Die komplette Liste zum Durchblättern</span></a>";
    window.scrollTo(0, 0);
    document.title = "Themen · Eli";
  }
  // A bis Z wie im iPhone-Adressbuch: Abschnitte je Buchstabe, Leiste rechts zum Springen
  function azBuchstabe(t) {
    var c = Suche.falte(String(t)).replace(/^[^a-z0-9]+/, "").charAt(0).toUpperCase();
    return /[A-Z]/.test(c) ? c : "#";
  }
  function zeigeAZ(az) {
    var gruppen = {}, reihe = [];
    function schl(t) { return String(t).replace(/^[^0-9A-Za-zÄÖÜäöüß]+/, ""); }
    az = az.slice().sort(function (a, b) { return schl(a.titel).localeCompare(schl(b.titel), "de"); });
    az.forEach(function (a) { var b = azBuchstabe(a.titel); if (!gruppen[b]) { gruppen[b] = []; reihe.push(b); } gruppen[b].push(a); });
    view.innerHTML = '<h1 class="gross-titel">Von A bis Z</h1><p class="gross-sub">Alle ' + az.length + " Themen im Lexikon. Rechts am Rand kannst du zu einem Buchstaben springen.</p>" +
      reihe.map(function (b) {
        return '<section class="az-gruppe"><h2 class="az-kopf" id="az-' + (b === "#" ? "0" : b) + '">' + b + '</h2><ul class="az-liste">' +
          gruppen[b].map(function (a) {
            return '<li><a href="#/artikel/' + encodeURIComponent(a.id) + '"><span>' + esc(a.titel) + '</span><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></a></li>';
          }).join("") + "</ul></section>";
      }).join("");
    var leiste = document.createElement("nav");
    leiste.id = "az-index"; leiste.className = "az-index"; leiste.setAttribute("aria-label", "Zu Buchstabe springen");
    leiste.innerHTML = reihe.map(function (b) { return '<button type="button" data-az="' + (b === "#" ? "0" : b) + '">' + b + "</button>"; }).join("") + '<div class="az-blase" aria-hidden="true"></div>';
    document.body.appendChild(leiste);
    var blase = leiste.querySelector(".az-blase"), zuletzt = "";
    function springe(btn) {
      if (!btn || !btn.dataset.az || btn.dataset.az === zuletzt) return;
      zuletzt = btn.dataset.az;
      var ziel = document.getElementById("az-" + zuletzt);
      if (ziel) window.scrollTo(0, ziel.parentNode.getBoundingClientRect().top + window.scrollY - azOben());
      blase.textContent = btn.textContent; leiste.classList.add("zieht");
    }
    function unter(e) { var t = e.touches ? e.touches[0] : e; return document.elementFromPoint(leiste.getBoundingClientRect().left + leiste.offsetWidth / 2, t.clientY); }
    leiste.addEventListener("touchstart", function (e) { e.preventDefault(); zuletzt = ""; springe(unter(e)); }, { passive: false });
    leiste.addEventListener("touchmove", function (e) { e.preventDefault(); springe(unter(e)); }, { passive: false });
    leiste.addEventListener("touchend", function () { leiste.classList.remove("zieht"); });
    leiste.addEventListener("click", function (e) { zuletzt = ""; springe(e.target.closest("[data-az]")); setTimeout(function () { leiste.classList.remove("zieht"); }, 400); });
    document.title = "A bis Z · Eli"; window.scrollTo(0, 0); azMarkiere();
  }
  // Am Desktop ist .top die Seitenleiste links (volle Höhe), dort gibt es oben keine Kopfzeile
  function azOben() { if (matchMedia("(min-width: 1000px)").matches) return 0; var t = $(".top"); return t ? t.getBoundingClientRect().bottom : 60; }
  // Aktuellen Buchstaben in der Leiste hervorheben
  function azMarkiere() {
    var leiste = $("#az-index"); if (!leiste) return;
    var oben = azOben() + 8, akt = null;
    document.documentElement.style.setProperty("--az-oben", Math.round(azOben()) + "px");
    document.querySelectorAll(".az-gruppe").forEach(function (g) { if (g.getBoundingClientRect().top <= oben + 30) akt = g.querySelector(".az-kopf").id.slice(3); });
    leiste.querySelectorAll("[data-az]").forEach(function (b, i) { b.classList.toggle("an", akt ? b.dataset.az === akt : i === 0); });
  }
  window.addEventListener("scroll", function () { if ($("#az-index")) azMarkiere(); }, { passive: true });
  // Eigener Bereich für die Zeit vor der Geburt (Vorschau): Begrüßung, Podcast, Themen nach Phase
  function zeigeVorDerGeburt(k) {
    var liste = W.artikel.filter(function (a) { return (a.bereiche || []).indexOf(k) >= 0; }), schon = [];
    function gruppe(ids) { return ids.map(function (id) { return NACH_ID[id]; }).filter(function (a) { if (!a || schon.indexOf(a) >= 0) return false; schon.push(a); return true; }); }
    var frueh = gruppe(VG_FRUEH), spaet = gruppe(VG_SPAET);
    var rest = liste.filter(function (a) { return schon.indexOf(a) < 0; }).sort(function (a, b) { return a.titel.localeCompare(b.titel, "de"); });
    var ek = kinderProfil().filter(kindErwartet)[0], ew = ek ? erwartetIn(ek.geb) : null, P = W.podcasts.friedlichegeburt;
    var folgen = Object.keys(FOLGEN.friedlichegeburt || {}).length;
    view.innerHTML = '<div class="bereich-kopf">' + bereichIcon(k) + "<h1>" + esc(W.bereiche[k]) + "</h1><p>" + esc(BEREICH_TEXT[k] || "") + "</p><span>" + liste.length + " Themen</span></div>" +
      '<section class="vdg-willkommen"><h2>Willkommen, schön, dass du da bist!</h2>' +
      "<p>Ein Baby ist unterwegs, und damit kommen viele Fragen: Was tut mir jetzt gut? Wie bereite ich mich auf die Geburt vor? Wer begleitet uns? Hier findest du Antworten aus Podcast-Folgen rund um Schwangerschaft, Geburt und die ersten Tage. Kurz zusammengefasst, mit der passenden Stelle zum Nachhören.</p>" +
      (ew != null ? '<p class="vdg-phase"><strong>' + esc(ew <= 1 ? "Die Geburt ist bald." : "Noch etwa " + ew + " Monate bis zur Geburt.") + "</strong> Die Themen unten sind passend dazu sortiert.</p>"
        : '<button type="button" class="primary-btn vdg-btn" data-profil-oeffnen>Geburtstermin eintragen</button>') +
      "<p class=\"vdg-klein\">Gesundheitsfragen besprichst du bitte immer mit deiner Hebamme, Ärztin oder deinem Arzt.</p></section>" +
      (P ? '<a class="vdg-pod pod-friedlichegeburt" href="#/podcast/friedlichegeburt">' + (COVER.friedlichegeburt ? '<img src="' + COVER.friedlichegeburt.src + '" alt="" width="64" height="64">' : "") +
        '<span><small>Der Podcast dazu</small><strong>' + esc(P.name) + "</strong><span>von " + esc(P.hosts || "") + (folgen ? " · " + folgen + " Folgen" : "") + '</span></span><span class="kachel-pfeil" aria-hidden="true">›</span></a>' : "") +
      (ew != null && ew <= 3 ? (spaet.length ? '<h2 class="section-title">Rund um die Geburt</h2>' + kartenListe(spaet) : "") + (frueh.length ? '<h2 class="section-title">Während der Schwangerschaft</h2>' + kartenListe(frueh) : "")
        : (frueh.length ? '<h2 class="section-title">Während der Schwangerschaft</h2>' + kartenListe(frueh) : "") + (spaet.length ? '<h2 class="section-title">Rund um die Geburt</h2>' + kartenListe(spaet) : "")) +
      (rest.length ? '<h2 class="section-title">Alle weiteren Themen</h2>' + kartenListe(rest) : "");
    window.scrollTo(0, 0);
    document.title = W.bereiche[k] + " · Eli";
  }
  function zeigeBereich(k) {
    document.body.classList.add("compact");
    $("#search-area").hidden = true;
    setzeNav("themen");
    if (k === "a-z") {
      var az = W.artikel.slice().sort(function (a, b) { return a.titel.localeCompare(b.titel, "de"); });
      zeigeAZ(az); return;
    }
    if (!W.bereiche[k]) { location.hash = "#/themen"; return; }
    if (k === "schwangerschaft-geburt" && vgAktiv) return zeigeVorDerGeburt(k);
    var kern = BEREICH_KERN[k] || [];
    var liste = W.artikel.filter(function (a) { return (a.bereiche || []).indexOf(k) >= 0; });
    var top = liste.slice().sort(function (x, y) {
      var kx = kern.indexOf(x.id), ky = kern.indexOf(y.id);
      if (kx >= 0 || ky >= 0) return (kx < 0 ? 999 : kx) - (ky < 0 ? 999 : ky);
      return (x.medizinisch ? 1 : 0) - (y.medizinisch ? 1 : 0) || relevanz(x, y);
    }).slice(0, 4);
    var rest = liste.filter(function (a) { return top.indexOf(a) < 0; }).sort(function (a, b) { return a.titel.localeCompare(b.titel, "de"); });
    var passend = kindalter ? rest.filter(function (a) { return (a.alter || []).indexOf(kindalter) >= 0; }) : [];
    var sonst = kindalter ? rest.filter(function (a) { return passend.indexOf(a) < 0; }) : rest;
    view.innerHTML = '<div class="bereich-kopf">' + bereichIcon(k) + "<h1>" + esc(W.bereiche[k]) + "</h1><p>" + esc(BEREICH_TEXT[k] || "") + "</p><span>" + liste.length + (liste.length === 1 ? " Thema" : " Themen") + "</span></div>" +
      '<h2 class="section-title">Zuerst lesen</h2>' + kartenListe(top) +
      (passend.length ? '<h2 class="section-title">Passend für ' + esc(W.alter[kindalter]) + "</h2>" + kartenListe(passend) : "") +
      (sonst.length ? '<h2 class="section-title">' + (passend.length ? "Weitere Themen" : "Alle weiteren Themen") + "</h2>" + kartenListe(sonst) : "");
    window.scrollTo(0, 0);
    document.title = W.bereiche[k] + " · Eli";
  }
  function themenAusPodcast(k) { return W.artikel.filter(function (x) { return podcastsVon(x).indexOf(k) >= 0; }).length; }
  function zeigePodcasts() {
    document.body.classList.add("compact");
    $("#search-area").hidden = true;
    setzeNav("podcasts");
    var html = '<h1 class="gross-titel">Podcasts</h1><p class="gross-sub">Die Stimmen hinter Eli. Tippe auf einen Podcast, um ihn kennenzulernen und direkt reinzuhören.</p><ul class="pod-kacheln">';
    Object.keys(W.podcasts).forEach(function (k) {
      var p = W.podcasts[k], folgen = Object.keys(FOLGEN[k] || {}).length;
      html += '<li><a class="pod-kachel" href="#/podcast/' + encodeURIComponent(k) + '">' +
        (COVER[k] ? '<img src="' + COVER[k].src + '" alt="" width="300" height="300" loading="lazy">' : '<span class="pod-mark big" aria-hidden="true">' + esc(MONOGRAMM[k] || "?") + "</span>") +
        "<strong>" + esc(kurzName(k)) + "</strong><span>" + esc(p.hosts || "") + "</span>" + (folgen ? "<span>" + folgen + " Folgen</span>" : "") + "</a></li>";
    });
    view.innerHTML = html + '</ul><p class="muted pod-hinweis">Alle Inhalte sind eigene Zusammenfassungen von Folgen dieser Podcasts. Die Cover-Bilder gehören den jeweiligen Podcasts.</p>' +
      '<section class="neueste" id="folgen-sektion"></section>';
    rendereFolgen();
    window.scrollTo(0, 0);
    document.title = "Podcasts · Eli";
  }
  var podSeiteAnzahl = 10;
  function zeigePodcast(k) {
    var p = W.podcasts[k];
    if (!p) { location.hash = "#/podcasts"; return; }
    document.body.classList.add("compact");
    $("#search-area").hidden = true;
    setzeNav("podcasts");
    var folgen = folgenListe(k, true), n = themenAusPodcast(k), links = [];
    var text = (window.PODCAST_TEXTE || {})[k] || p.beschreibung || "";
    if (sicherUrl(p.spotify)) links.push(plattformBtn("spotify", p.spotify, "Spotify"));
    if (sicherUrl(p.apple)) links.push(plattformBtn("apple", p.apple, "Apple Podcasts"));
    view.innerHTML = '<div class="pod-seite pod-' + esc(k) + '"><button type="button" class="back" data-back>← Podcasts</button><div class="pod-seite-kopf">' +
      (COVER[k] ? '<img src="' + COVER[k].src + '" alt="" width="220" height="220">' : '<span class="pod-mark big" aria-hidden="true">' + esc(MONOGRAMM[k] || "?") + "</span>") +
      "<h1>" + esc(p.name) + '</h1><div class="pod-hosts">von ' + esc(p.hosts || "") + '</div><div class="pod-meta">' +
      (folgen.length ? folgen.length + " Folgen" : "") + (n ? (folgen.length ? " · " : "") + n + (n === 1 ? " Thema" : " Themen") + " im Lexikon" : "") + "</div></div>" +
      '<div class="pod-aktionen">' + (folgen.length ? '<button type="button" class="primary-btn pod-play" data-pod-start="' + esc(k) + '">' + PLAY_SVG + "Neueste Folge hören</button>" : "") +
      links.join("") + "</div>" +
      (text ? '<div class="pod-text"><strong>Über den Podcast</strong><p>' + esc(text) + "</p></div>" : "") +
      (n ? '<button type="button" class="weiter-card pod-themen" data-podthemen="' + esc(k) + '"><span class="weiter-label">Im Lexikon</span><strong>Alle ' + n + (n === 1 ? " Thema" : " Themen") + " aus diesem Podcast</strong></button>" : "") +
      (folgen.length ? '<details class="playlist" open><summary>Alle Folgen <span>' + folgen.length + "</span></summary>" +
        '<ol class="folgen-liste" data-folgenliste="' + esc(k) + '">' + folgen.slice(0, podSeiteAnzahl).map(folgeZeileHtml).join("") + "</ol>" +
        (folgen.length > podSeiteAnzahl ? '<button type="button" class="alle-btn" data-podseite-mehr="' + esc(k) + '">Weitere Folgen laden</button>' : "") + "</details>" : "") +
      "</div>";
    player.markiere();
    document.title = kurzName(k) + " · Eli";
  }

  function lesedauer(a, kurz) {
    var text = [a.kurz].concat(a.tipps || [], (a.sichtweisen || []).map(function (x) { return x.text; })).join(" ");
    var min = Math.max(1, Math.round(text.split(/\s+/).length / 200));
    if (kurz) return min + " Min. Lesezeit";
    return "Lesezeit etwa " + min + (min === 1 ? " Minute." : " Minuten.");
  }
  function naechstes(a) {
    // Kleinsten Bereich des Artikels wählen, dort das nächste Thema in der Kernreihenfolge bzw. von A bis Z vorschlagen
    var bereiche = (a.bereiche || []).slice().sort(function (x, y) { return zaehleBereich(x) - zaehleBereich(y); });
    for (var i = 0; i < bereiche.length; i++) {
      var b = bereiche[i], kern = BEREICH_KERN[b] || [];
      var liste = W.artikel.filter(function (x) { return (x.bereiche || []).indexOf(b) >= 0 && x.id !== a.id && !x.medizinisch; }).sort(function (x, y) {
        var kx = kern.indexOf(x.id), ky = kern.indexOf(y.id);
        return (kx < 0 ? 999 : kx) - (ky < 0 ? 999 : ky) || x.titel.localeCompare(y.titel, "de");
      });
      if (liste.length) return { bereich: b, artikel: liste[0] };
    }
    return null;
  }
  function zaehleBereich(b) { return W.artikel.filter(function (x) { return (x.bereiche || []).indexOf(b) >= 0; }).length; }

  // Erster vollständiger Satz, sonst "". Trennt nicht bei Abkürzungen („z. B.“, „Dr.“), Ordnungszahlen oder mitten im Zitat.
  function ersterSatz(t) {
    t = String(t);
    var re = /[.!?][“"]?\s+(?=[A-ZÄÖÜ„])/g, m;
    while ((m = re.exec(t))) {
      var satz = t.slice(0, m.index + m[0].trimEnd().length);
      if (satz.length < 12 || /(^|[\s(])(\d+|[A-Za-zÄÖÜäöü]|Dr|Nr|ca|bzw|etc|usw|vgl|inkl|evtl|ggf|Min|Std|Prof|St|Mio)\.$/.test(satz)) continue;
      if ((satz.match(/„/g) || []).length !== (satz.match(/“/g) || []).length || (satz.match(/"/g) || []).length % 2) continue;
      return satz;
    }
    return "";
  }
  // Erster Satz fett, damit man die Tipps überfliegen kann. Der Wortlaut bleibt unverändert.
  function tippHtml(t) {
    t = String(t);
    var satz = ersterSatz(t);
    return satz && satz.length <= 130 ? '<strong class="tipp-kern">' + esc(satz) + "</strong>" + esc(t.slice(satz.length)) : esc(t);
  }
  // Direkt unter der Kurzantwort: nachhören, teilen und merken
  function schnellLeiste(a) {
    var qs = a.quellen || [], s = qs.filter(audioVon)[0], von = s ? s.minute || "0:00" : "";
    var hoeren = s ? '<button type="button" class="hoer-knopf" data-play="' + esc(s.podcast) + "|" + esc(s.nr) + "|" + esc(von) + '">' + PLAY_SVG +
      "<span><strong>Nachhören</strong><small>" + esc(kurzName(s.podcast)) + (sekunden(von) > 0 ? " · ab " + esc(von) : "") + "</small></span></button>" : "";
    return '<div class="art-schnell">' + hoeren +
      '<button type="button" class="fav-btn teil-btn" data-share-art aria-haspopup="dialog" aria-label="Artikel teilen" title="Teilen">' + TEILEN_SVG + "</button>" +
      '<button type="button" class="fav-btn" data-fav="' + esc(a.id) + '" aria-pressed="' + istFavorit(a.id) + '" aria-label="Auf die Merkliste setzen" title="Merken">' + HERZ + "</button></div>";
  }
  function zeigeArtikel(id) {
    var a = NACH_ID[id];
    if (!a) { location.hash = "#/"; return; }
    merkeBesuch(id);
    document.body.classList.add("compact");
    $("#search-area").hidden = true;
    setzeNav("");

    var tags = (a.alter || []).map(function (k) { return '<span class="tag age">' + esc(W.alter[k] || k) + "</span>"; }).join("") +
      (a.bereiche || []).map(function (k) { return '<button type="button" class="tag tag-link" data-bereich="' + esc(k) + '" aria-label="Alle Themen im Bereich ' + esc(W.bereiche[k] || k) + '">' + esc(W.bereiche[k] || k) + "</button>"; }).join("");
    // Dachzeile über dem Titel: Bereich und Lesezeit
    var b0 = (a.bereiche || [])[0];
    var kicker = '<div class="art-kicker">' + (b0 ? '<button type="button" class="kicker-link" data-bereich="' + esc(b0) + '" aria-label="Alle Themen im Bereich ' + esc(W.bereiche[b0] || b0) + '">' + esc(W.bereiche[b0] || b0) + "</button>" : "") +
      '<span class="kicker-zeit">' + lesedauer(a, true) + "</span></div>";

    // Vertrauenszeile: wie viele Folgen und welche Podcasts stecken dahinter
    var folgenSet = new Set((a.quellen || []).map(function (q) { return q.podcast + "|" + q.nr; }));
    var pods = podcastsVon(a).map(function (k) { return W.podcasts[k].name; });
    var infoBlock = '<section class="art-info" aria-label="Über diesen Artikel">' +
      (a.einleitung && !fastGleich(a.einleitung, a.kurz) ? '<div class="info-zeile"><span class="info-label">Worum es geht</span><p class="info-text">' + esc(a.einleitung) + "</p></div>" : "") +
      '<div class="info-zeile"><span class="info-label">Passt zu</span><div class="tags">' + tags + "</div></div>" +
      '<div class="info-zeile"><span class="info-label">Gesammelt aus</span><div><div class="info-pods">' + podcastsVon(a).map(function (k) { return podLabel(k, true); }).join("") + "</div>" +
      '<p class="info-text">' + folgenSet.size + (folgenSet.size === 1 ? " Folge" : " Folgen") + ". Eigene Zusammenfassung mit Verweis auf die Quelle, unten kannst du reinhören.</p></div></div></section>";

    var vgMarke = a.sensibel ? '<div class="sensibel-hinweis" role="note"><strong>Sensibles Thema, bitte mit Vorsicht lesen.</strong> Dieser Artikel stützt sich auf wenige Stellen aus einzelnen Folgen und gibt Meinungen der Gäste wieder. Er ersetzt keine Beratung.' +
      (a.hilfe ? ' <span class="sensibel-hilfe">Hilfe rund um die Uhr: Notruf <a href="tel:112">112</a> · Hilfetelefon Gewalt gegen Frauen <a href="tel:116016">116 016</a> · Elterntelefon <a href="tel:08001110550">0800 111 0 550</a> (kostenlos).</span>' : "") + "</div>" : "";
    var html = '<article class="article">' +
      '<button type="button" class="back" data-back>← Zurück</button>' + vgMarke + kicker +
      '<div class="article-head"><h1>' + esc(a.titel) + "</h1></div>" +
      '<div class="answer"><div class="answer-label">Kurz gesagt</div>' + esc(a.kurz) + "</div>" + schnellLeiste(a) +
      (a.medizinisch
        ? '<p class="med-note"><strong>Gesundheitsthema:</strong> Das ist keine medizinische Beratung, sondern allgemeine Information. Bei Fragen zur Gesundheit deines Kindes sprich mit deiner Kinderärztin oder deinem Kinderarzt oder deiner Hebamme.</p>' +
          ((a.bereiche || []).indexOf("gesundheit") >= 0 ? notfallKnopf() : "")
        : "");

    if ((a.tipps || []).length) {
      var erledigt = (lies("erledigt", {})[a.id]) || [];
      var klappt = (lies("tipps", {})[a.id] || []).filter(function (e) { return e.a === "ja"; }).map(function (e) { return e.x; });
      html += "<h2>Was du konkret tun kannst</h2><p class=\"tip-hint\">Tippe auf einen Tipp, wenn du ihn ausprobiert hast." + (fragbar(a) ? " Ein paar Tage später fragt Eli, ob er geholfen hat." : "") + "</p><ol class=\"tips\" data-art=\"" + esc(a.id) + "\">" +
        a.tipps.map(function (t, i) {
          var d = erledigt.indexOf(i) >= 0;
          return '<li role="checkbox" tabindex="0" data-tip="' + i + '" aria-checked="' + d + '"' + (d ? ' class="done"' : "") + ">" + tippHtml(t) + (klappt.indexOf(t) >= 0 ? '<span class="klappt-marke">Klappt bei uns</span>' : "") + "</li>";
        }).join("") + "</ol>" +
        ((a.quellen || []).length > 1 ? '<button type="button" class="alle-btn alle-stellen" data-zu-stellen>Alle ' + a.quellen.length + " Stellen zum Nachhören</button>" : "");
    }
    html += infoBlock;

    // Mehr dazu: eingeklappt, damit die Antwort oben bleibt
    var mehr = "";
    var stimmen = "";
    if ((a.sichtweisen || []).length) {
      var n = a.sichtweisen.length;
      stimmen = '<section class="stimmen"><h2>Was die Podcasts dazu sagen</h2>' +
        '<p class="stimmen-sub">' + (n > 1 ? n + " Podcasts, " + n + ' Blickwinkel.<span class="nur-mobil"> Wische zum Vergleichen.</span>' : "Die Sicht des Podcasts auf dieses Thema.") + "</p>" +
        '<div class="stimmen-grid' + (n > 1 ? " mehrere" : "") + '">' +
        a.sichtweisen.map(function (s) {
          return '<div class="stimme pod-' + esc(s.podcast) + '"><div class="stimme-kopf">' + podLabel(s.podcast) + "</div><p>" + esc(s.text) + "</p>" +
            (s.text.length > 260 ? '<button type="button" class="stimme-mehr" data-stimme-mehr aria-expanded="false">Weiterlesen</button>' : "") + "</div>";
        }).join("") + "</div></section>";
    }
    if ((a.unterschiede || []).length) {
      stimmen += '<section class="stimmen unterschiede"><h2>Hier sehen es die Podcasts unterschiedlich</h2>' +
        '<p class="stimmen-sub">Eli bewertet das nicht. Sprich darüber am besten mit deiner Hebamme, Ärztin oder deinem Arzt.</p>' +
        a.unterschiede.map(function (u) {
          var keys = Object.keys(u).filter(function (k) { return k !== "frage"; });
          return '<div class="unterschied"><h3>' + esc(u.frage) + '</h3><div class="stimmen-grid mehrere">' +
            keys.map(function (k) { return '<div class="stimme pod-' + esc(k) + '"><div class="stimme-kopf">' + podLabel(k) + "</div><p>" + esc(u[k]) + "</p></div>"; }).join("") +
            "</div></div>";
        }).join("") + "</section>";
    }
    var nachhoeren = "";
    if ((a.quellen || []).length) {
      nachhoeren += '<section class="listen"><h2 class="listen-title"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="7" rx="1.500"/><rect x="17" y="14" width="4" height="7" rx="1.500"/></svg>Genau die Stelle nachhören</h2>' +
        '<p class="listen-sub">Auf Play tippen, und der Player springt direkt zur passenden Stelle in der Folge.</p><ul class="sources">' +
        a.quellen.map(function (s) {
          var p = W.podcasts[s.podcast] || {};
          var folgeLink = sicherUrl(s.link);
          var spotify = sicherUrl(s.spotify) || sicherUrl(p.spotify);
          var links = [];
          var audio = audioVon(s);
          var abspielen = audio
            ? '<button type="button" class="play-big" data-play="' + esc(s.podcast) + "|" + esc(s.nr) + "|" + esc(s.minute || "0:00") + '" aria-label="Ab ' + esc(s.minute || "Anfang") + ' anhören">' +
              '<svg class="i-play" aria-hidden="true" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/></svg>' +
              '<svg class="i-pause" aria-hidden="true" viewBox="0 0 24 24"><path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z" fill="currentColor" stroke="none"/></svg></button>'
            : "";
          if (!folgeLink) {
            var f = folgeInfo(s.podcast, s.nr);
            if (f) folgeLink = sicherUrl(f.w);
          }
          if (folgeLink) links.push(plattformBtn("web", folgeLink, "Zur Folge"));
          var fi = folgeInfo(s.podcast, s.nr) || {};
          var titelQ = encodeURIComponent((fi.t || s.titel || "").replace(/\s*\|.*$/, ""));
          var spExakt = fi.sp ? "https://open.spotify.com/episode/" + fi.sp : sicherUrl(s.spotify);
          if (spExakt) links.push(plattformBtn("spotify", spExakt, "Spotify"));
          else if (spotify) links.push(plattformBtn("spotify", "https://open.spotify.com/search/" + titelQ + "/episodes", "Spotify suchen"));
          var apple = sicherUrl(fi.ap) || sicherUrl(p.apple);
          if (apple) links.push(plattformBtn("apple", apple, fi.ap ? "Apple Podcasts" : "Apple (Show)"));
          return '<li class="source pod-' + esc(s.podcast) + '">' +
            '<div class="s-row">' + (abspielen || (s.minute ? '<span class="time" title="Minute in der Folge">' + esc(s.minute) + "</span>" : "")) +
            '<div class="s-body">' + (s.thema ? '<div class="s-topic">' + esc(s.thema) + "</div>" : "") +
            '<div class="s-title">' + esc(s.titel) + "</div>" +
            '<div class="s-meta">' + podLabel(s.podcast, true) + (s.nr ? " · Folge " + esc(s.nr) : "") + (s.datum ? " · " + datumDe(s.datum) : "") + "</div>" +
            (s.minute && audio ? '<div class="s-at">Ab Minute ' + esc(s.minute) + "</div>" : "") +
            "</div></div>" +
            (links.length ? '<div class="s-links">' + links.join("") + "</div>" : "") +
            "</li>";
        }).join("") + "</ul></section>";
    }
    var verwandt = (a.verwandt || []).map(function (v) { return NACH_ID[v]; }).filter(Boolean);
    var verwandtHtml = "";
    if (verwandt.length) {
      verwandtHtml = '<section class="passt-dazu"><h2>Passt auch dazu</h2><div class="related">' +
        verwandt.map(function (v) { return '<a href="#/artikel/' + encodeURIComponent(v.id) + '">' + esc(v.titel) + "</a>"; }).join("") + "</div></section>";
    }
    var nx = naechstes(a), weiter = "";
    if (nx) {
      weiter = '<a class="weiter-card" href="#/artikel/' + encodeURIComponent(nx.artikel.id) + '"><span class="weiter-label">Weiterlesen in „' + esc(W.bereiche[nx.bereich]) + '“</span>' +
        "<strong>" + esc(nx.artikel.titel) + "</strong></a>";
    }
    var aktionen = '<section class="art-aktionen"><p>Hat dir das geholfen? Teil es mit Oma, Opa oder anderen Eltern.</p><div class="actions">' +
      '<button type="button" class="act-btn" data-share-art>Teilen</button><button type="button" class="act-btn" data-print>Drucken</button>' +
      '<button type="button" class="act-btn act-merken" data-fav="' + esc(a.id) + '" aria-pressed="' + istFavorit(a.id) + '">Merken</button></div>' +
      '<p class="feedback-zeile">Fehlt dir etwas oder stimmt etwas nicht? <a href="' + esc(feedbackMail(a.titel)) + '">Schreib Eli eine Nachricht</a></p></section>';
    html += stimmen + nachhoeren + aktionen + verwandtHtml + weiter;
    if (mehr) {
      html += '<details class="mehr"><summary><span>Mehr dazu<small>Weitere Hinweise</small></span></summary>' + mehr + "</details>";
    }
    html += "</article>";
    view.innerHTML = html;
    stimmenKuerzen();
    window.scrollTo(0, 0);
    document.title = a.titel + " · Eli";
  }

  function zeigeFavoriten() {
    document.body.classList.add("compact");
    $("#search-area").hidden = true;
    setzeNav("fav");
    var liste = favoriten.map(function (id) { return NACH_ID[id]; }).filter(Boolean);
    view.innerHTML = '<h1 class="gross-titel">Merkliste</h1>' + (liste.length
      ? '<p class="result-meta">' + liste.length + " gemerkt</p>" + kartenListe(liste)
      : '<div class="empty">' + eliLogo("empty-eli") + '<strong>Noch nichts gemerkt</strong>Tipp in einem Artikel auf das Herz, dann merkt Eli sich das Thema hier für dich.<a class="primary-btn empty-btn" href="#/themen">Themen entdecken</a></div>');
    var tipps = tippAbschnitte();
    if (tipps.klappt && liste.length) $(".gross-titel", view).insertAdjacentHTML("afterend", '<button type="button" class="klappt-sprung" data-zu-klappt>Das klappt bei uns: ' + tipps.klappt + (tipps.klappt === 1 ? " Tipp" : " Tipps") + " ↓</button>");
    view.insertAdjacentHTML("beforeend", tipps.html);
    window.scrollTo(0, 0);
  }

  // Nach einer Änderung neu zeichnen, ohne nach oben zu springen
  function merklisteNeu() {
    var y = window.scrollY, d = $(".ausprobiert-nein"), offen = d && d.open;
    zeigeFavoriten();
    if (offen && (d = $(".ausprobiert-nein"))) d.open = true;
    window.scrollTo(0, y);
  }

  function setzeNav(aktiv) {
    document.querySelectorAll(".menu-link").forEach(function (l) { l.classList.remove("active"); });
    var el = $({ start: '.menu [data-ziel="start"]', suche: "#nav-suche", fav: "#nav-fav", podcasts: "#nav-podcasts", themen: "#nav-themen" }[aktiv] || "#nichts");
    if (el) el.classList.add("active");
    document.querySelectorAll(".tab").forEach(function (t) { t.classList.remove("active"); t.removeAttribute("aria-current"); });
    var tab = $({ start: "#tab-start", suche: "#tab-suche", fav: "#tab-fav", podcasts: "#tab-podcasts", themen: "#tab-themen" }[aktiv] || "#nichts");
    if (tab) { tab.classList.add("active"); tab.setAttribute("aria-current", "page"); }
  }
  function zeigeFavZahl() {
    ["#nav-fav", "#tab-fav"].forEach(function (sel) {
      var el = $(sel), c = el.querySelector(".count");
      if (favoriten.length) {
        if (!c) { c = document.createElement("span"); c.className = "count"; el.appendChild(c); }
        c.textContent = favoriten.length;
      } else if (c) c.remove();
    });
  }

  // „Weiterlesen“ nur zeigen, wenn der Text wirklich abgeschnitten ist (hängt von der Breite ab)
  function stimmenKuerzen() {
    document.querySelectorAll(".stimme").forEach(function (st) {
      var b = st.querySelector(".stimme-mehr"), p = st.querySelector("p");
      if (!b || st.classList.contains("offen")) return;
      b.hidden = false;
      b.hidden = p.scrollHeight <= p.clientHeight + 2;
    });
  }
  var stimmenTimer;
  window.addEventListener("resize", function () { clearTimeout(stimmenTimer); stimmenTimer = setTimeout(stimmenKuerzen, 150); });

  /* ---------- Navigation ---------- */
  var kamVonListe = false;
  /* Seiten wie in einer App: Hauptseiten (Tabs) und Unterseiten mit Zurück-Knopf */
  var HAUPT = ["#/", "#/suche", "#/podcasts", "#/favoriten", "#/themen"];
  var stapel = [], schonGerendert = null;
  function tiefe(h) { return HAUPT.indexOf(h) >= 0 ? 0 : 1; }
  // Übergeordnete Seite, falls man direkt (Link, Lesezeichen, neu geöffnet) auf einer Unterseite landet
  function elternSeite(h) {
    if (/^#\/podcast\//.test(h)) return "#/podcasts";
    if (/^#\/themen\//.test(h)) return "#/themen";
    if (/^#\/soforthilfe\//.test(h)) return "#/notfall";
    var m = /^#\/artikel\/(.+)$/.exec(h), a = m && NACH_ID[decodeURIComponent(m[1])];
    if (a && a.bereiche && a.bereiche[0] && W.bereiche[a.bereiche[0]]) return "#/themen/" + encodeURIComponent(a.bereiche[0]);
    return "#/";
  }
  // Name einer Seite für den Zurück-Knopf („‹ Themen“, „‹ Essen“ …)
  function seitenName(h) {
    if (!h) return "Zurück";
    var NAMEN = { "#/": "Start", "#": "Start", "#/suche": "Suche", "#/themen": "Themen", "#/podcasts": "Podcasts", "#/favoriten": "Merkliste", "#/notfall": "Notruf", "#/profil": "Profil" };
    if (NAMEN[h]) return NAMEN[h];
    var m;
    if ((m = /^#\/themen\/(.+)$/.exec(h))) { var k = decodeURIComponent(m[1]); return k === "a-z" ? "A bis Z" : W.bereiche[k] || "Themen"; }
    if ((m = /^#\/podcast\/(.+)$/.exec(h)) && W.podcasts[decodeURIComponent(m[1])]) return kurzName(decodeURIComponent(m[1]));
    if ((m = /^#\/artikel\/(.+)$/.exec(h)) && NACH_ID[decodeURIComponent(m[1])]) return NACH_ID[decodeURIComponent(m[1])].titel;
    return "Zurück";
  }
  function gehe(h, fn) {
    if ((location.hash || "#/") !== h) { schonGerendert = h; location.hash = h; }
    route();
    if (fn) fn();
  }
  // Zurück und Vor: jede Seite merkt sich, wie weit man gescrollt hatte
  var zurueckY = null;
  window.addEventListener("popstate", function (e) { zurueckY = e.state && typeof e.state.y === "number" ? e.state.y : null; });
  var scrollMerkTimer;
  window.addEventListener("scroll", function () {
    clearTimeout(scrollMerkTimer);
    scrollMerkTimer = setTimeout(function () {
      try { history.replaceState(Object.assign({}, history.state, { y: Math.round(window.scrollY) }), ""); } catch (e) {}
    }, 120);
  }, { passive: true });
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  function zurueck() {
    if (stapel.length > 1) history.back();
    else gehe(elternSeite(location.hash || "#/"));
  }
  function navKopf(h, vorher) {
    var unter = tiefe(h) > 0, m = /^#\/podcast\/(.+)$/.exec(h);
    document.body.classList.toggle("unterseite", unter);
    $("#nav-back").hidden = !unter;
    var mb = /^#\/themen\/(.+)$/.exec(h), bk = mb ? decodeURIComponent(mb[1]) : "";
    // Beschriftung = wohin der Knopf führt: vorherige Seite oder bei Direkteinstieg die übergeordnete
    var ziel = stapel.length > 1 ? stapel[stapel.length - 2] : elternSeite(h), zielName = seitenName(ziel);
    $("#nav-back-text").textContent = zielName.length > 14 ? "Zurück" : zielName;
    // Zweiter, gut sichtbarer Zurück-Knopf über dem Inhalt (Desktop und installierte App ohne Browser-Leiste)
    $("#seite-zurueck").hidden = !unter;
    $("#seite-zurueck-text").textContent = zielName === "Zurück" ? "Zurück" : "Zurück zu „" + zielName + "“";
    $("#seite-zurueck").setAttribute("aria-label", zielName === "Zurück" ? "Zurück" : "Zurück zu " + zielName);
    $("#nav-titel").textContent = m && W.podcasts[decodeURIComponent(m[1])] ? kurzName(decodeURIComponent(m[1])) : h === "#/profil" ? "Profil" :
      bk === "a-z" ? "A bis Z" : bk && W.bereiche[bk] ? W.bereiche[bk] : "";
    // Seitenwechsel: tiefer = von rechts herein, zurück = von links
    if (vorher == null) return;
    var r = tiefe(h) - tiefe(vorher), klasse = r > 0 ? "rein-rechts" : r < 0 ? "rein-links" : "";
    view.classList.remove("rein-rechts", "rein-links");
    if (klasse) { void view.offsetWidth; view.classList.add(klasse); }
  }
  function route() {
    var h = location.hash || "#/", vorher = stapel.length ? stapel[stapel.length - 1] : null;
    if (stapel.length > 1 && stapel[stapel.length - 2] === h) stapel.pop();
    else if (vorher !== h) stapel.push(h);
    if (stapel.length > 30) stapel.splice(0, stapel.length - 30);
    var y = zurueckY; zurueckY = null;
    navKopf(h, vorher === h ? null : vorher);
    routeInhalt(h);
    if (y != null) { window.scrollTo(0, y); requestAnimationFrame(function () { window.scrollTo(0, y); }); }
  }
  function routeInhalt(h) {
    var azAlt = $("#az-index"); if (azAlt) azAlt.remove();
    document.title = "Eli – Antworten aus Eltern-Podcasts";
    document.body.classList.toggle("im-artikel", /^#\/(artikel|notfall)/.test(h));
    var m;
    if ((m = /^#\/artikel\/(.+)$/.exec(h))) return zeigeArtikel(decodeURIComponent(m[1]));
    if (h === "#/favoriten") return zeigeFavoriten();
    if (h === "#/podcasts") return zeigePodcasts();
    if (h === "#/themen") return zeigeThemen();
    if ((m = /^#\/themen\/(.+)$/.exec(h))) return zeigeBereich(decodeURIComponent(m[1]));
    if ((m = /^#\/podcast\/(.+)$/.exec(h))) return zeigePodcast(decodeURIComponent(m[1]));
    if (h === "#/notfall") return zeigeNotfall();
    if (h === "#/profil") return zeigeProfil();
    if (h === "#/vorschau/geburt") { location.replace("#/themen/schwangerschaft-geburt"); return; } // alter Vorschau-Link
    if ((m = /^#\/soforthilfe\/(.+)$/.exec(h))) return zeigeSoforthilfe(decodeURIComponent(m[1]));
    // Unbekannte Adressen (alte Links, Tippfehler) nicht still als Startseite zeigen
    var ALIAS = { "#/merkliste": "#/favoriten", "#/merken": "#/favoriten", "#/start": "#/", "#/home": "#/", "#/hilfe": "#/notfall", "#/einstellungen": "#/profil" };
    if (ALIAS[h]) { history.replaceState(null, "", ALIAS[h]); stapel.pop(); return route(); }
    if (h !== "#/" && h !== "#" && h !== "#/suche" && h !== "") {
      history.replaceState(null, "", "#/"); stapel.pop();
      setTimeout(function () { toast("Diese Seite gibt es nicht. Hier ist der Start."); }, 300);
      return route();
    }
    kamVonListe = false;
    zeigeListe();
  }
  function geheZurListe() {
    if (!istSuchseite()) gehe("#/suche");
    else zeigeListe();
  }

  /* ---------- Ereignisse ---------- */
  // Taste "/" springt in die Suche (Desktop), Esc leert sie
  document.addEventListener("keydown", function (e) {
    var ziel = e.target, tippt = ziel && (ziel.tagName === "INPUT" || ziel.tagName === "TEXTAREA" || ziel.isContentEditable);
    if (e.key === "/" && !tippt && !e.ctrlKey && !e.metaKey && !e.altKey) {
      var feld = $("#q");
      if (feld && !$("#search-area").hidden) { e.preventDefault(); feld.focus(); feld.select(); }
      else if (feld) { e.preventDefault(); gehe("#/suche", function () { feld.focus(); }); }
    }
  });
  var input = $("#q");
  var timer;
  input.addEventListener("input", function () {
    clearTimeout(timer);
    $("#q-clear").hidden = !input.value;
    timer = setTimeout(function () { zustand.q = input.value; geheZurListe(); }, 120);
  });
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter") { var first = view.querySelector(".card"); if (first) first.focus(); }
    if (e.key === "Escape") { input.value = ""; zustand.q = ""; $("#q-clear").hidden = true; geheZurListe(); }
  });
  $("#q-clear").addEventListener("click", function () {
    input.value = ""; zustand.q = ""; this.hidden = true; input.focus(); geheZurListe();
  });

  view.addEventListener("input", function (e) {
    if (e.target && e.target.id === "pf-suche") {
      podFolgenQ = e.target.value; podFolgenAnzahl = 10;
      var pos = e.target.selectionStart; rendereFolgen();
      var neu = $("#pf-suche"); if (neu) { neu.focus(); try { neu.setSelectionRange(pos, pos); } catch (x) {} }
    }
  });
  view.addEventListener("click", function (e) {
    var t;
    if ((t = e.target.closest("[data-q]"))) {
      input.value = t.dataset.q; zustand.q = t.dataset.q; $("#q-clear").hidden = false; zeigeListe(); return;
    }
    if ((t = e.target.closest("[data-bereich]"))) {
      kamVonListe = true;
      gehe("#/themen/" + encodeURIComponent(t.dataset.bereich)); return;
    }
    if ((t = e.target.closest("[data-fav]"))) {
      toggleFavorit(t.dataset.fav);
      document.querySelectorAll('[data-fav="' + t.dataset.fav + '"]').forEach(function (b) { b.setAttribute("aria-pressed", istFavorit(t.dataset.fav)); });
      toast(istFavorit(t.dataset.fav) ? "Eli hat es sich gemerkt" : "Aus der Merkliste entfernt"); return;
    }
    if ((t = e.target.closest("[data-play]"))) {
      var p = t.dataset.play.split("|");
      player.spiele(p[0], p[1], p[2] || "0:00");
      return;
    }
    if (e.target.closest("[data-zu-stellen]")) {
      var st = $(".listen");
      if (st) st.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      return;
    }
    if (e.target.closest("[data-akut-auf]")) { zeigeAkutThemen(); return; }
    if ((t = e.target.closest("[data-back]"))) { zurueck(); return; }
    // Schwangerschaftswoche: Eli merkt sich, ob der Kasten auf- oder zugeklappt ist (beim Klick gilt noch der alte Zustand)
    if ((t = e.target.closest("[data-ssw]"))) { schreib("sswZu", t.parentNode.open); return; }
    if ((t = e.target.closest("[data-dran-neu]"))) {
      dranRunde++;
      var alt = t.closest(".kachel-dran"), box = document.createElement("div");
      box.innerHTML = kachelDran(); var neu = box.firstElementChild;
      if (alt && neu) { alt.replaceWith(neu); var nb = neu.querySelector("[data-dran-neu]"); if (nb) { nb.classList.add("dreht"); nb.focus({ preventScroll: true }); } }
      return;
    }
    if ((t = e.target.closest("[data-aktivkind]"))) {
      var ziel = Number(t.dataset.aktivkind);
      // Nochmal auf das gewählte Kind tippen hebt die Auswahl auf
      profil.aktiv = ziel === (profil.aktiv || 0) && ziel >= 0 ? -1 : ziel;
      kindalter = profil.aktiv >= 0 ? kinderProfil()[profil.aktiv].alter || "" : "";
      schreib("profil", profil); schreib("kindalter", kindalter); zeigeListe(); return;
    }
    if ((t = e.target.closest("[data-kindalter]"))) {
      kindalter = kindalter === t.dataset.kindalter ? "" : t.dataset.kindalter;
      schreib("kindalter", kindalter);
      if (aktivesKind()) { aktivesKind().alter = kindalter; schreib("profil", profil); }
      zeigeListe();
      return;
    }
    if (e.target.closest("[data-alle-alter]")) {
      zustand.filter.alter.clear(); zustand.filter.alter.add(kindalter); aktualisiereChips();
      gehe("#/suche", function () { window.scrollTo(0, 0); }); return;
    }
    if (e.target.closest("[data-install]") && installEvent) {
      installEvent.prompt(); installEvent = null; zeigeListe(); return;
    }
    if (e.target.closest("[data-install-zu]")) { installZu = true; schreib("installZu", true); zeigeListe(); return; }
    if (e.target.closest("[data-share-app]")) {
      teilen("Eli – Antworten aus Eltern-Podcasts", "Antworten auf Erziehungsfragen aus Elternpodcasts, mit Soforthilfe und Tipps zum Ausprobieren.", location.href.split("#")[0]); return;
    }
    if (e.target.closest("[data-share-art]")) {
      var ar = NACH_ID[decodeURIComponent((/^#\/artikel\/(.+)$/.exec(location.hash) || [])[1] || "")];
      if (ar) zeigeTeilen(ar); return;
    }
    if (e.target.closest("[data-print]")) { window.print(); return; }
    var tw = e.target.closest("[data-tipp-weg]");
    if (tw) {
      var tp = tw.dataset.tippWeg.split("|"), alle = lies("tipps", {});
      alle[tp[0]] = (alle[tp[0]] || []).filter(function (x, k) { return k !== Number(tp[1]); });
      tippsSchreiben(alle); merklisteNeu(); return;
    }
    if ((t = e.target.closest("[data-tipp-antwort]"))) {
      tippAntwort(t.dataset.tipp, t.dataset.tippAntwort);
      toast(t.dataset.tippAntwort === "ja" ? "Steht jetzt unter „Das klappt bei uns“" : "Verschoben zu „Hat nicht gepasst“");
      merklisteNeu(); return;
    }
    if ((t = e.target.closest("[data-frage]"))) {
      var fk = $("#frage"), antwort = t.dataset.frage;
      tippAntwort(t.dataset.tipp, antwort);
      schreib("tippsGefragt", heuteTag());
      if (antwort) { fk.innerHTML = frageDanach(t.dataset.tipp.split("|")[0], antwort); fk.removeAttribute("aria-labelledby"); fk.focus({ preventScroll: true }); }
      else { fk.remove(); toast("Eli fragt in ein paar Tagen noch mal"); }
      return;
    }
    if (e.target.closest("[data-zu-klappt]")) {
      e.preventDefault();
      var zuKlappt = function () { var kl = $("#klappt"); if (kl) kl.scrollIntoView({ block: "start" }); };
      if (location.hash === "#/favoriten") zuKlappt(); else gehe("#/favoriten", zuKlappt);
      return;
    }
    var wh = e.target.closest("[data-weiterhoeren]");
    if (wh) {
      var wt = wh.dataset.weiterhoeren.split("|");
      // spiele() startet 15 Sekunden früher, das ist beim Weiterhören gewollt
      player.spiele(wt[0], wt[1], zeit(Number(wt[2])));
      return;
    }
    if (e.target.closest("[data-profil-themen]")) { wkOeffne("interessen"); return; }
    if (e.target.closest("[data-zur-suche]")) { e.preventDefault(); oeffneSuche(); return; }
    if (e.target.closest("[data-suchen-weg]")) { letzteSuchen = []; schreib("suchen", []); zeigeListe(); return; }
    if ((t = e.target.closest("[data-pod-start]"))) { player.startListe(folgenListe(t.dataset.podStart, true), 0); return; }
    if ((t = e.target.closest("[data-podthemen]"))) { podcastFilterSetzen(t.dataset.podthemen); return; }
    if ((t = e.target.closest("[data-podseite-mehr]"))) { var yy = window.scrollY; podSeiteAnzahl += 20; zeigePodcast(t.dataset.podseiteMehr); window.scrollTo(0, yy); return; }
    var pf = e.target.closest("[data-pfilter]");
    if (pf) { podFolgenFilter = pf.dataset.pfilter; podFolgenAnzahl = 10; rendereFolgen(); return; }
    if (e.target.closest("[data-liste-start]")) { player.startListe(folgenListe(podFolgenFilter), 0); return; }
    if (e.target.closest("[data-folgen-mehr]")) { podFolgenAnzahl += 10; rendereFolgen(); return; }
    // In den Folgenlisten spielt die ganze Kachel ab, nicht nur der Play-Knopf
    var fz = e.target.closest(".folge-zeile"), fo = fz ? $("[data-folge]", fz) : e.target.closest("[data-folge]");
    if (fo) {
      var inPod = !!fo.closest("#folgen-sektion"), eigene = fo.closest("[data-folgenliste]");
      var liste = eigene ? folgenListe(eigene.dataset.folgenliste, true) : inPod ? folgenListe(podFolgenFilter) : folgenListe("alle", true), idx = -1;
      for (var li = 0; li < liste.length; li++) if (liste[li].p + "|" + liste[li].n === fo.dataset.folge) { idx = li; break; }
      if (idx >= 0) player.startListe(liste, idx);
      return;
    }
    var sm = e.target.closest("[data-stimme-mehr]");
    if (sm) {
      var st = sm.closest(".stimme"), offen = st.classList.toggle("offen");
      sm.textContent = offen ? "Weniger" : "Weiterlesen"; sm.setAttribute("aria-expanded", offen ? "true" : "false"); return;
    }
    if ((t = e.target.closest("[data-tip]"))) { tipUmschalten(t); return; }
    if (e.target.closest(".card, .related a, .sos-btn")) kamVonListe = true;
  });

  // Menü (Seitenleiste, Tab-Leiste, Themen-Blatt): springt zu Abschnitten der Startseite
  function springeZu(ziel) {
    zustand.q = ""; input.value = ""; $("#q-clear").hidden = true;
    zustand.filter.alter.clear(); zustand.filter.bereich.clear(); zustand.filter.podcast.clear();
    aktualisiereChips();
    gehe(ziel === "az" ? "#/themen/a-z" : ziel === "bereiche" ? "#/themen" : "#/");
    if (ziel === "start") { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    var el = document.getElementById(ziel);
    if (!el) return;
    if (ziel === "az") el.open = true;
    el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }
  ["#sheet", ".menu", ".tabbar"].forEach(function (sel) {
    document.querySelector(sel).addEventListener("click", function (e) {
      var t = e.target.closest("[data-ziel]");
      if (!t) return;
      e.preventDefault();
      schliesseBlatt(false);
      springeZu(t.dataset.ziel);
    });
  });

  // Runde Such-Taste: eigene Suchseite, Tastatur gleich offen
  function oeffneSuche() {
    schliesseBlatt(false);
    if (!istSuchseite()) { // frische Suche, wenn man von einer anderen Seite kommt
      zustand.q = ""; input.value = ""; $("#q-clear").hidden = true;
      zustand.filter.alter.clear(); zustand.filter.bereich.clear(); zustand.filter.podcast.clear();
      aktualisiereChips();
    }
    gehe("#/suche");
    window.scrollTo({ top: 0 });
    input.focus();
  }
  $("#tab-suche").addEventListener("click", function (e) { e.preventDefault(); oeffneSuche(); });
  $("#nav-back").addEventListener("click", zurueck);
  $("#seite-zurueck").addEventListener("click", zurueck);

  // Tab „Themen“: Blatt mit allen Bereichen
  var blatt = $("#sheet"), blattHinter = $("#sheet-backdrop"), themenTab = $("#tab-themen");
  $("#sheet-grid").innerHTML = Object.keys(W.bereiche).map(function (k) {
    return '<button type="button" class="area-tile" data-sheet-bereich="' + esc(k) + '"><strong>' + esc(W.bereiche[k]) + "</strong></button>";
  }).join("");
  function oeffneBlatt() {
    blatt.hidden = false; blattHinter.hidden = false; themenTab.setAttribute("aria-expanded", "true");
    document.body.classList.add("sheet-open");
    $("#sheet-close").focus();
  }
  function schliesseBlatt(fokus) {
    if (blatt.hidden) return;
    blatt.hidden = true; blattHinter.hidden = true; themenTab.setAttribute("aria-expanded", "false");
    document.body.classList.remove("sheet-open");
    if (fokus) themenTab.focus();
  }
  themenTab.addEventListener("click", function (e) { e.preventDefault(); schliesseBlatt(false); gehe("#/themen"); });
  $("#sheet-close").addEventListener("click", function () { schliesseBlatt(true); });
  blattHinter.addEventListener("click", function () { schliesseBlatt(true); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") schliesseBlatt(true); });
  $("#sheet-podcasts").addEventListener("click", function () { schliesseBlatt(false); });
  $("#sheet-grid").addEventListener("click", function (e) {
    var t = e.target.closest("[data-sheet-bereich]");
    if (!t) return;
    schliesseBlatt(false);
    zustand.q = ""; input.value = ""; $("#q-clear").hidden = true;
    zustand.filter.alter.clear(); zustand.filter.podcast.clear();
    zustand.filter.bereich.clear(); zustand.filter.bereich.add(t.dataset.sheetBereich);
    aktualisiereChips();
    gehe("#/suche", function () { window.scrollTo(0, 0); });
  });

  view.addEventListener("keydown", function (e) {
    var t = e.target.closest && e.target.closest("[data-tip]");
    if (t && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); tipUmschalten(t); }
  });
  function tipUmschalten(li) {
    var art = li.parentNode.dataset.art, i = Number(li.dataset.tip);
    var alle = lies("tipps", {}), liste = alle[art] || [], text = NACH_ID[art].tipps[i];
    var an = !liste.some(function (e) { return e.x === text; });
    alle[art] = an ? liste.concat([{ x: text, t: Date.now(), a: "" }]) : liste.filter(function (e) { return e.x !== text; });
    tippsSchreiben(alle);
    var marke = li.querySelector(".klappt-marke");
    if (marke) marke.remove();
    li.classList.toggle("done", an); li.setAttribute("aria-checked", an);
  }
  function toast(text) {
    var t = document.createElement("div");
    t.className = "toast"; t.textContent = text; t.setAttribute("role", "status");
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2200);
  }
  /* ---------- Blatt von unten: neue Folgen, Beta-Hinweis ---------- */
  var blatt2 = $("#blatt"), blatt2Hinter = $("#blatt-hinter"), blatt2Fokus = null, blatt2Liste = [];
  function oeffneBlatt2(html) {
    blatt2Fokus = document.activeElement;
    $("#blatt-inhalt").innerHTML = html;
    blatt2.style.transform = "";
    blatt2.hidden = false; blatt2Hinter.hidden = false;
    document.body.classList.add("sheet-open");
    blatt2.focus();
  }
  function schliesseBlatt2() {
    if (blatt2.hidden) return;
    blatt2.hidden = true; blatt2Hinter.hidden = true;
    document.body.classList.remove("sheet-open");
    if (blatt2Fokus && blatt2Fokus.focus && document.contains(blatt2Fokus)) blatt2Fokus.focus();
  }
  /* ---------- Versteckte Vorschau: Schwangerschaft & Geburt ----------
   * Nur über den direkten Link #/vorschau/geburt erreichbar, nirgends verlinkt.
   * Daten: vorschau/geburt.js (werkzeuge/vorschau_geburt.py), werden erst hier nachgeladen. */
  var vgThema = "alle", vgQ = "", vgAnzahl = 20, vgaArt = "alle", vgaQ = "", vgaAnzahl = 30;
  function ladeSkript(src, fertig) {
    var sc = document.createElement("script");
    sc.src = src; sc.onload = fertig;
    sc.onerror = function () { view.innerHTML = '<p class="muted">Die Vorschau konnte nicht geladen werden.</p>'; };
    document.head.appendChild(sc);
  }
  function ladeVorschauGeburt(fertig) {
    if (vgAktiv) return fertig();
    var weiter = function () { vgAktivieren(); fertig(); };
    var artikel = function () { if (window.VORSCHAU_GEBURT_ARTIKEL) weiter(); else ladeSkript("vorschau/geburt_artikel.js?v=9", weiter); };
    if (window.VORSCHAU_GEBURT) artikel(); else ladeSkript("vorschau/geburt.js?v=6", artikel);
  }
  // Baut die Vorschau-Artikel in die App ein: ergänzte ersetzen die bisherigen, neue kommen dazu. Nur im Speicher dieses Geräts.
  function vgAktivieren() {
    if (vgAktiv) return;
    var V = window.VORSCHAU_GEBURT, A = window.VORSCHAU_GEBURT_ARTIKEL;
    if (!V || !A) return;
    vgAktiv = true;
    FOLGEN.friedlichegeburt = FOLGEN.friedlichegeburt || V.folgen;
    W.podcasts.friedlichegeburt = W.podcasts.friedlichegeburt || { name: V.podcast.name, hosts: V.podcast.hosts, spotify: V.podcast.spotify, apple: V.podcast.apple };
    (V.weitere || []).forEach(function (p) {
      FOLGEN[p.key] = FOLGEN[p.key] || p.folgen;
      W.podcasts[p.key] = W.podcasts[p.key] || { name: p.name, hosts: p.hosts, spotify: p.spotify, apple: p.apple };
    });
    var alter = { schwanger: "Vor der Geburt" };
    Object.keys(W.alter).forEach(function (k) { alter[k] = W.alter[k]; });
    W.alter = alter;
    var bereiche = {}; Object.keys(A.namen.bereiche).forEach(function (k) { bereiche[k] = A.namen.bereiche[k]; });
    Object.keys(W.bereiche).forEach(function (k) { bereiche[k] = W.bereiche[k]; });
    W.bereiche = bereiche;
    BEREICH_TEXT["schwangerschaft-geburt"] = "Die Zeit vor der Geburt: Schwangerschaft, Vorbereitung, die Geburt selbst und die ersten Tage danach.";
    window.PODCAST_TEXTE = window.PODCAST_TEXTE || {};
    // Wörtlich aus dem Feed (channel description), nur die Kurs-Werbung und Links weggelassen. Nicht umformulieren.
    window.PODCAST_TEXTE.friedlichegeburt = window.PODCAST_TEXTE.friedlichegeburt || "Herzlich willkommen! 🌿✨ In meinem Podcast spreche ich über Schwangerschaft, Geburt und mentale Geburtsvorbereitung. Du erfährst hier, wie du dich optimal vorbereiten kannst, um deine Geburt angstfrei und selbstbestimmt zu erleben. Meine Methode ist evidenzbasiert und wurde in einer RCT-Studie wissenschaftlich untersucht. Bereits über 50.000 schwangere Frauen haben sich mit dieser Methode vorbereitet.";
    BEREICH_ICON["schwangerschaft-geburt"] = BEREICH_ICON["schwangerschaft-geburt"] || '<path d="M12 21c4.5 0 7-3 7-6.5S16.5 8 13 8c0-2.200-1-4-3-5-1 2-1 4 .5 5.200C7.500 9 5 11.500 5 14.500S7.500 21 12 21z"/>';
    var pos = {}; W.artikel.forEach(function (a, i) { pos[a.id] = i; });
    A.artikel.forEach(function (a) { if (pos[a.id] != null) W.artikel[pos[a.id]] = a; else W.artikel.push(a); });
    NACH_ID = {}; W.artikel.forEach(function (a) { NACH_ID[a.id] = a; });
    INDEX = Suche.baueIndex(W);
    podLeisteInhalt();
    favoriten = favoriten.filter(function (id) { return NACH_ID[id]; });
    verlauf = verlauf.filter(function (id) { return NACH_ID[id]; });
    baueFilterChips();
  }
  function vgArtikelListe() {
    var q = Suche.falte(vgaQ).trim(), woerter = q ? q.split(/\s+/) : [];
    return W.artikel.filter(function (a) {
      if (!a.vg || (vgaArt !== "alle" && a.vg !== vgaArt)) return false;
      if (!woerter.length) return true;
      var text = Suche.falte(a.titel + " " + a.kurz);
      return woerter.every(function (w) { return text.indexOf(w) >= 0; });
    }).sort(function (x, y) { return (x.vg === y.vg ? 0 : x.vg === "neu" ? -1 : 1) || x.titel.localeCompare(y.titel, "de"); });
  }
  function rendereVgArtikel() {
    var box = $("#vga-liste");
    if (!box) return;
    var liste = vgArtikelListe(), zeigen = liste.slice(0, vgaAnzahl);
    box.innerHTML = '<p class="muted vg-treffer">' + liste.length + (liste.length === 1 ? " Artikel" : " Artikel") + "</p>" +
      (liste.length ? '<ul class="cards">' + zeigen.map(function (a) { return karte(a).replace("<h3>", '<span class="vg-marke vg-marke-' + a.vg + '">' + (a.vg === "neu" ? "Neu" : "Ergänzt") + "</span><h3>"); }).join("") + "</ul>" : '<p class="muted pf-leer">Kein passender Artikel gefunden.</p>') +
      (liste.length > zeigen.length ? '<button type="button" class="alle-btn" data-vga-mehr>Mehr Artikel zeigen (' + (liste.length - zeigen.length) + " weitere)</button>" : "");
    document.querySelectorAll("[data-vga-art]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.vgaArt === vgaArt)); });
  }
  function vgListe() {
    var V = window.VORSCHAU_GEBURT, q = Suche.falte(vgQ).trim(), woerter = q ? q.split(/\s+/) : [];
    return Object.keys(V.folgen).map(function (n) { return { p: "friedlichegeburt", n: n, d: V.folgen[n].d }; }).filter(function (x) {
      var f = V.folgen[x.n];
      if (vgThema === "ohne" ? f.k.length : vgThema !== "alle" && f.k.indexOf(vgThema) < 0) return false;
      if (!woerter.length) return true;
      var text = Suche.falte(f.t + " " + (f.b || ""));
      return woerter.every(function (w) { return text.indexOf(w) >= 0; });
    }).sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : Number(b.n) - Number(a.n); });
  }
  function vgZeile(x) {
    var f = window.VORSCHAU_GEBURT.folgen[x.n], gh = istGehoert(x.p + "|" + x.n);
    return '<li class="folge-zeile pod-friedlichegeburt' + (gh ? " gehoert" : "") + '"><button type="button" class="fz-play" data-folge="' + esc(x.p + "|" + x.n) + '" aria-label="Folge abspielen: ' + esc(f.t) + '">' + PLAY_SVG + "</button>" +
      '<div class="fz-body"><div class="fz-t">' + esc(f.t) + '</div><div class="fz-m"><span class="gehoert-marke">✓ Gehört · </span>' +
      (f.d ? datumDe(f.d) : "") + (f.l ? " · " + minuten(f.l) : "") + (f.x ? ' · <span class="vg-tx">Transkript ✓</span>' : "") + "</div>" +
      (f.b ? '<div class="vg-b">' + esc(f.b) + "</div>" : "") + "</div></li>";
  }
  function rendereVgListe() {
    var box = $("#vg-liste");
    if (!box) return;
    var liste = vgListe(), zeigen = liste.slice(0, vgAnzahl);
    box.innerHTML = '<p class="muted vg-treffer">' + liste.length + (liste.length === 1 ? " Folge" : " Folgen") + "</p>" +
      (liste.length ? '<ol class="folgen-liste" data-folgenliste="friedlichegeburt">' + zeigen.map(vgZeile).join("") + "</ol>" : '<p class="muted pf-leer">Keine passende Folge gefunden.</p>') +
      (liste.length > zeigen.length ? '<button type="button" class="alle-btn" data-vg-mehr>Mehr Folgen zeigen (' + (liste.length - zeigen.length) + " weitere)</button>" : "");
    document.querySelectorAll("[data-vg-thema]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.vgThema === vgThema)); });
    player.markiere();
  }
  function zeigeVorschauGeburt() {
    document.body.classList.add("compact");
    $("#search-area").hidden = true;
    setzeNav(null);
    view.innerHTML = '<p class="muted">Lade Vorschau …</p>';
    if (!VG_AN) { VG_AN = true; schreib("vorschauGeburt", true); }
    ladeVorschauGeburt(function () {
      if (location.hash !== "#/vorschau/geburt") return;
      var A = W.artikel.filter(function (a) { return a.vg; }), nNeu = A.filter(function (a) { return a.vg === "neu"; }).length;
      var erwartet = kinderProfil().some(kindErwartet);
      var V = window.VORSCHAU_GEBURT, P = V.podcast, st = V.statistik;
      FOLGEN.friedlichegeburt = FOLGEN.friedlichegeburt || V.folgen; // damit der Player die Folgen kennt
      var pro = st.folgen ? Math.round(st.transkribiert / st.folgen * 100) : 0;
      var links = [];
      if (sicherUrl(P.spotify)) links.push(plattformBtn("spotify", P.spotify, "Spotify"));
      if (sicherUrl(P.apple)) links.push(plattformBtn("apple", P.apple, "Apple Podcasts"));
      var chips = [{ id: "alle", name: "Alle", anzahl: st.folgen }].concat(V.themen, st.ohne_thema ? [{ id: "ohne", name: "Weitere", anzahl: st.ohne_thema }] : []).map(function (t) {
        return '<button type="button" class="pf-chip" data-vg-thema="' + esc(t.id) + '" aria-pressed="' + (t.id === vgThema) + '"' + (t.sub ? ' title="' + esc(t.sub) + '"' : "") + ">" + esc(t.name) + ' <span class="vg-zahl">' + t.anzahl + "</span></button>";
      }).join("");
      view.innerHTML = '<div class="pod-seite vg-seite pod-friedlichegeburt">' +
        '<div class="vg-hinweis" role="note"><strong>Vorschau-Modus ist an</strong> · nur auf diesem Gerät. Die ganze App zeigt dir jetzt den neuen Bereich so, wie er später aussehen könnte. Für alle anderen bleibt Eli unverändert. <button type="button" class="link-btn" data-vg-aus>Vorschau ausschalten</button></div>' +
        '<div class="pod-seite-kopf"><img src="' + esc(P.cover) + '" alt="" width="220" height="220">' +
        "<h1>Schwangerschaft &amp; Geburt</h1>" +
        '<div class="pod-hosts">mit „' + esc(P.lang) + "“ von " + esc(P.hosts) + "</div>" +
        '<div class="pod-meta">' + st.folgen + " Folgen · " + st.stunden + " Stunden · Stand " + datumDe(V.stand) + "</div></div>" +
        '<div class="pod-aktionen">' + links.join("") + "</div>" +
        '<div class="vg-fortschritt vg-test"><strong>So testest du die zweigeteilte App</strong>' +
        '<ol><li>Im Profil bei deinem Kind „Baby unterwegs“ wählen und einen Geburtstermin eintragen.</li><li>Auf der Startseite erscheint oben „Schwangerschaft &amp; Geburt“, passend zum Abstand bis zur Geburt (ab 3 Monaten vorher geht es um die Geburt selbst).</li><li>Unter Themen gibt es den neuen Bereich, und die Suche findet alle neuen Artikel.</li></ol>' +
        '<div class="vg-knoepfe"><button type="button" class="primary-btn" data-profil-oeffnen>' + (erwartet ? "Profil ansehen" : "Geburtstermin eintragen") + '</button><a class="alle-btn" href="#/">Zur Startseite</a><a class="alle-btn" href="#/themen/schwangerschaft-geburt">Zum Bereich</a></div></div>' +
        '<h2 class="vg-h2">Artikel</h2><div class="pf-chips vg-chips" role="group" aria-label="Artikel filtern">' +
        [["alle", "Alle", A.length], ["neu", "Neu", nNeu], ["ergaenzt", "Ergänzt", A.length - nNeu]].map(function (x) { return '<button type="button" class="pf-chip" data-vga-art="' + x[0] + '" aria-pressed="' + (vgaArt === x[0]) + '">' + x[1] + ' <span class="vg-zahl">' + x[2] + "</span></button>"; }).join("") + "</div>" +
        '<input type="search" id="vga-suche" class="pf-suche" placeholder="Artikel suchen, zum Beispiel „Wehen“" aria-label="Artikel durchsuchen" autocomplete="off" value="' + esc(vgaQ) + '">' +
        '<section id="vga-liste"></section>' +
        '<h2 class="vg-h2">Alle Folgen nach Themen</h2><div class="pf-chips vg-chips" role="group" aria-label="Thema wählen">' + chips + "</div>" +
        '<input type="search" id="vg-suche" class="pf-suche" placeholder="Folge suchen, zum Beispiel „Wehen“ oder „Stillen“" aria-label="Folgen durchsuchen" autocomplete="off" value="' + esc(vgQ) + '">' +
        '<section id="vg-liste"></section></div>';
      rendereVgArtikel();
      rendereVgListe();
      document.title = "Vorschau: Schwangerschaft & Geburt · Eli";
    });
    window.scrollTo(0, 0);
  }
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-vg-thema]");
    if (t) { vgThema = t.dataset.vgThema; vgAnzahl = 20; rendereVgListe(); return; }
    if (e.target.closest("[data-vg-mehr]")) { vgAnzahl += 20; rendereVgListe(); return; }
    var va = e.target.closest("[data-vga-art]");
    if (va) { vgaArt = va.dataset.vgaArt; vgaAnzahl = 30; rendereVgArtikel(); return; }
    if (e.target.closest("[data-vga-mehr]")) { vgaAnzahl += 30; rendereVgArtikel(); return; }
    if (e.target.closest("[data-vg-aus]")) { schreib("vorschauGeburt", false); location.hash = "#/"; location.reload(); }
  });
  document.addEventListener("input", function (e) {
    if (e.target.id === "vg-suche") { vgQ = e.target.value; vgAnzahl = 20; rendereVgListe(); }
    if (e.target.id === "vga-suche") { vgaQ = e.target.value; vgaAnzahl = 30; rendereVgArtikel(); }
  });

  function zeigeNeueFolgen() {
    var neu = neueFolgen();
    blatt2Liste = (neu.length ? neu : folgenListe("alle", true)).slice(0, 12);
    oeffneBlatt2('<div class="blatt-kopf"><h2 id="blatt-titel">' + (neu.length ? "Neue Folgen" : "Neueste Folgen") + '</h2><button type="button" class="icon-btn" data-blatt-zu aria-label="Schließen"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<p class="blatt-sub">' + (neu.length ? neu.length + (neu.length === 1 ? " Folge" : " Folgen") + " seit letzter Woche" : "Diese Woche ist noch nichts Neues erschienen") + " · aus deinen Podcasts</p>" +
      '<ul class="blatt-folgen">' + blatt2Liste.map(function (x, i) {
        var f = FOLGEN[x.p][x.n], gehoert = istGehoert(x.p + "|" + x.n);
        return '<li><button type="button" class="bf-zeile" data-blatt-oeffnen="' + i + '"><span class="bf-cover">' + coverImg(x.p, 52) + "</span>" +
          '<span class="bf-text"><strong>' + (istNeu(x.d) && !gehoert ? '<span class="neu-marke">Neu</span>' : "") + esc(f.t) + "</strong>" +
          "<small>" + esc(kurzName(x.p)) + " · " + esc(wannText(f.d)) + (f.l ? " · " + minuten(f.l) : "") + (gehoert ? " · gehört" : "") + "</small></span></button>" +
          '<button type="button" class="bf-play" data-blatt-play="' + i + '" aria-label="Abspielen: ' + esc(f.t) + '">' + PLAY_SVG + "</button></li>";
      }).join("") + "</ul>" +
      '<a class="alle-btn blatt-alle" href="#/podcasts" data-blatt-zu>Alle Podcasts und Folgen</a>');
  }
  function zeigeBeta() {
    oeffneBlatt2('<span class="beta-marke beta-gross">Beta</span><div class="blatt-kopf"><h2 id="blatt-titel">Eli ist noch in Arbeit</h2><button type="button" class="icon-btn" data-blatt-zu aria-label="Schließen"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      "<p>Wir bauen jede Woche weiter: neue Themen, neue Folgen, Verbesserungen. Manches ist noch nicht fertig oder fachlich geprüft.</p>" +
      "<p>Was fehlt dir? Was stört dich? Jede Rückmeldung hilft.</p>" +
      '<a class="primary-btn blatt-btn" href="' + esc(feedbackMail(null, true)) + '">Feedback schreiben</a>' +
      '<button type="button" class="alle-btn blatt-btn" data-blatt-zu>Schließen</button>' +
      '<p class="blatt-klein">Die Mail geht an ' + esc(FEEDBACK_MAIL) + ". Die Seite, auf der du gerade bist, steht schon drin.</p>");
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest("[data-beta]")) { e.preventDefault(); zeigeBeta(); return; }
    if (e.target.closest("[data-neue-folgen]")) { e.preventDefault(); zeigeNeueFolgen(); return; }
  });
  blatt2Hinter.addEventListener("click", schliesseBlatt2);
  blatt2.addEventListener("click", function (e) { if (e.target.closest("[data-akut-ziel], [data-akut-zu]")) schliesseBlatt2(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") schliesseBlatt2(); });
  blatt2.addEventListener("click", function (e) {
    var t;
    if (e.target.closest("[data-blatt-zu]")) { schliesseBlatt2(); return; }
    if ((t = e.target.closest("[data-blatt-play]"))) { player.startListe(blatt2Liste, Number(t.dataset.blattPlay)); schliesseBlatt2(); return; }
    if ((t = e.target.closest("[data-blatt-oeffnen]"))) { player.startListe(blatt2Liste, Number(t.dataset.blattOeffnen)); schliesseBlatt2(); player.oeffneVoll(); return; }
  });
  // Nach unten wischen schließt das Blatt
  (function () {
    var y0 = null, dy = 0;
    blatt2.addEventListener("touchstart", function (e) { y0 = blatt2.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
    blatt2.addEventListener("touchmove", function (e) {
      if (y0 == null) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      blatt2.style.transform = dy ? "translateY(" + dy + "px)" : "";
    }, { passive: true });
    blatt2.addEventListener("touchend", function () {
      if (y0 != null && dy > 90) schliesseBlatt2(); else blatt2.style.transform = "";
      y0 = null; dy = 0;
    });
  })();

  var FEEDBACK_MAIL = "eli.elternlexikon@gmail.com";
  function feedbackMail(artikelTitel, mitSeite) {
    var betreff = artikelTitel ? "Feedback zu „" + artikelTitel + "“" : "Feedback zu Eli (Beta)";
    var text = "Hallo Eli,\n\n(Was gefällt dir? Was fehlt dir? Was stimmt nicht?)\n\n" +
      (artikelTitel ? "---\nArtikel: " + artikelTitel + "\n" + location.href + "\n"
        : mitSeite ? "---\nSeite: " + document.title + "\n" + location.href + "\n" : "");
    return "mailto:" + FEEDBACK_MAIL + "?subject=" + encodeURIComponent(betreff) + "&body=" + encodeURIComponent(text);
  }
  // Artikel verschicken: „Kurz gesagt“ samt Link, zum Beispiel an Oma, Opa, Partner oder Partnerin
  function zeigeTeilen(a) {
    var basis = $('meta[property="og:url"]').content, link = basis + "#/artikel/" + encodeURIComponent(a.id);
    var rest = a.kurz + "\n\n" + (a.medizinisch ? "Allgemeine Information aus Eltern-Podcasts, kein ärztlicher Rat.\n\n" : "") + "Tipps und Stellen zum Nachhören bei Eli:\n" + link;
    var text = a.titel + "\n\n" + rest;
    oeffneBlatt2('<h2 id="blatt-titel" class="akut-titel">Artikel teilen</h2><p class="blatt-sub">Das wird verschickt:</p>' +
      '<div class="teil-text" tabindex="0">' + esc(text) + "</div>" +
      '<a class="primary-btn blatt-btn" target="_blank" rel="noopener noreferrer" data-akut-zu href="https://wa.me/?text=' + encodeURIComponent("*" + a.titel + "*\n\n" + rest) + '">Per WhatsApp schicken</a>' +
      '<div class="teil-mehr">' + (navigator.share ? '<button type="button" class="act-btn" data-teil="app">Andere App</button>' : "") +
      '<button type="button" class="act-btn" data-teil="kopie">Text kopieren</button><button type="button" class="act-btn" data-akut-zu>Abbrechen</button></div>');
    $("#blatt-inhalt").querySelectorAll("[data-teil]").forEach(function (b) {
      b.addEventListener("click", function () {
        schliesseBlatt2();
        if (b.dataset.teil === "app") { navigator.share({ text: text }).catch(function () {}); return; }
        kopiere(text, "Text kopiert");
      });
    });
  }
  function kopiere(text, meldung) {
    if (!navigator.clipboard || !navigator.clipboard.writeText) { toast("Kopieren geht in diesem Browser nicht"); return; }
    navigator.clipboard.writeText(text).then(function () { toast(meldung); }, function () { toast("Kopieren hat nicht geklappt"); });
  }
  function teilen(titel, text, url) {
    if (navigator.share) { navigator.share({ title: titel, text: text, url: url }).catch(function () {}); return; }
    kopiere(url, "Link kopiert");
  }
  window.addEventListener("beforeprint", function () { document.querySelectorAll("details").forEach(function (d) { d.open = true; }); });

  window.addEventListener("hashchange", function () {
    if ((location.hash || "#/") === schonGerendert) { schonGerendert = null; return; }
    schonGerendert = null;
    route();
  });

  // Zurückwischen macht das Gerät selbst (iOS, Android). Ein eigenes Wischen hier führte
  // zu doppeltem Zurückspringen (Artikel → Themen → Start) und zum Aufblitzen.
  window.addEventListener("scroll", function () {
    $(".top").classList.toggle("scrolled", window.scrollY > 4);
    topGlasHoehe();
    document.body.classList.toggle("titel-zeigen", window.scrollY > 240);
  }, { passive: true });

  // Glasfläche hinter der Kopfzeile genauso hoch wie die Kopfzeile halten (sie liegt bewusst außerhalb, damit Logo und Text scharf bleiben)
  var topGlasH = -1;
  function topGlasHoehe() {
    var t = $(".top"); if (!t) return;
    var b = Math.max(0, Math.round(t.getBoundingClientRect().bottom));
    if (b !== topGlasH) { topGlasH = b; document.documentElement.style.setProperty("--top-h", b + "px"); }
  }
  topGlasHoehe();
  window.addEventListener("resize", topGlasHoehe);
  if (window.ResizeObserver) new ResizeObserver(topGlasHoehe).observe($(".top"));
  // Dunkelmodus: folgt dem System, bis man selbst umschaltet
  $("#theme-btn").addEventListener("click", function () {
    var root = document.documentElement;
    var dunkel = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dunkel ? "light" : "dark";
    try { localStorage.setItem("theme", root.dataset.theme); } catch (e) {}
    statusFarbe();
  });

  // Statusleiste passend zum App-Schema (iOS übernimmt es meist erst beim nächsten Start)
  function statusFarbe() {
    var c = document.documentElement.dataset.theme === "dark" ? "#16141f" : "#f5f3fa";
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) { m.content = c; });
  }
  /* ---------- Farbschema: hell, dunkel oder automatisch wie das Gerät ---------- */
  var DUNKEL = matchMedia("(prefers-color-scheme: dark)");
  function themaModus() { try { return localStorage.getItem("theme") || "auto"; } catch (e) { return "auto"; } }
  function setzeThema(m) {
    try { if (m === "auto") localStorage.removeItem("theme"); else localStorage.setItem("theme", m); } catch (e) {}
    document.documentElement.dataset.theme = m === "auto" ? (DUNKEL.matches ? "dark" : "light") : m;
    statusFarbe();
    document.querySelectorAll("[data-thema]").forEach(function (b) { b.setAttribute("aria-checked", b.dataset.thema === m ? "true" : "false"); });
  }
  if (DUNKEL.addEventListener) DUNKEL.addEventListener("change", function () { if (themaModus() === "auto") setzeThema("auto"); });
  var SONNE = '<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>';
  var MOND = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/></svg>';
  var AUTO = '<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M12 7v10" /><path d="M12 7a5 5 0 0 1 0 10" fill="currentColor"/></svg>';
  var THEMEN = [["light", "Hell", SONNE], ["dark", "Dunkel", MOND], ["auto", "Automatisch", AUTO]];
  function themaWahl() {
    var m = themaModus();
    return '<div class="segment" role="radiogroup" aria-label="Farbschema">' + THEMEN.map(function (t) {
      return '<button type="button" role="radio" aria-checked="' + (m === t[0]) + '" data-thema="' + t[0] + '">' + t[2] + "<span>" + t[1] + "</span></button>";
    }).join("") + "</div>";
  }
  function themaKarten() {
    var m = themaModus();
    return '<div class="thema-karten" role="radiogroup" aria-label="Farbschema">' + THEMEN.map(function (t) {
      return '<button type="button" class="thema-karte thema-' + t[0] + '" role="radio" aria-checked="' + (m === t[0]) + '" data-thema="' + t[0] + '">' +
        '<span class="thema-vorschau" aria-hidden="true"><i></i><i></i><i></i></span><span class="thema-name">' + t[2] + t[1] + "</span></button>";
    }).join("") + "</div>";
  }
  function schriftWahl() {
    return '<div class="segment schrift-wahl" role="radiogroup" aria-label="Schriftgröße">' + SCHRIFT_NAMEN.map(function (n, i) {
      return '<button type="button" role="radio" aria-label="Schrift ' + n + '" aria-checked="' + (stufe === i) + '" data-schrift="' + i + '"><span style="font-size:' + (15 + i * 5) + 'px">A</span><span class="schrift-name">' + (i ? "Groß" : "Normal") + "</span></button>";
    }).join("") + "</div>";
  }
  /* ---------- Glas-Effekt: ein Schalter an/aus. Ohne eigene Wahl gilt die Einstellung am Gerät („Transparenz reduzieren“) ---------- */
  var WENIG_TRANSPARENZ = matchMedia("(prefers-reduced-transparency: reduce)");
  function glasModus() { try { return localStorage.getItem("glas") || "auto"; } catch (e) { return "auto"; } }
  function glasAn() { return document.documentElement.dataset.glas !== "aus"; }
  function setzeGlas(m) {
    try { if (m === "auto") localStorage.removeItem("glas"); else localStorage.setItem("glas", m); } catch (e) {}
    document.documentElement.dataset.glas = m === "auto" ? (WENIG_TRANSPARENZ.matches ? "aus" : "an") : m;
    document.querySelectorAll("[data-glas-schalter]").forEach(function (b) { b.setAttribute("aria-checked", glasAn() ? "true" : "false"); });
  }
  if (WENIG_TRANSPARENZ.addEventListener) WENIG_TRANSPARENZ.addEventListener("change", function () { if (glasModus() === "auto") setzeGlas("auto"); });
  function glasSchalter(text) {
    return '<button type="button" class="schalter-zeile" role="switch" aria-checked="' + glasAn() + '" data-glas-schalter><span>' + text + '</span><span class="schalter" aria-hidden="true"><i></i></span></button>';
  }
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-glas-schalter]");
    if (t) { setzeGlas(glasAn() ? "aus" : "an"); return; }
    t = e.target.closest("[data-thema]");
    if (t) { setzeThema(t.dataset.thema); return; }
    if ((t = e.target.closest("[data-schrift]"))) {
      stufe = Number(t.dataset.schrift); schreib("schrift", stufe); schriftSetzen();
      document.querySelectorAll("[data-schrift]").forEach(function (b) { b.setAttribute("aria-checked", Number(b.dataset.schrift) === stufe ? "true" : "false"); });
    }
  });

  /* ---------- Profil: Übersicht wie ein Konto ---------- */
  function profilZuruecksetzen() {
    profil = {}; kindalter = "";
    ["profil", "kindalter", "interessen", "einrichtung", "willkommen_aus", "willkommen_gesehen"].forEach(function (k) { try { localStorage.removeItem(k); } catch (x) {} });
    setzeThema("auto"); setzeGlas("auto");
    toast("Profil gelöscht");
    gehe("#/");
    setTimeout(function () { wkOeffne("info", true); }, 350);
  }
  function zeigeProfil() {
    document.body.classList.add("compact");
    $("#search-area").hidden = true;
    setzeNav("");
    var name = profilName(), ks = kinderProfil();
    var kinder = ks.filter(function (k) { return k.name || k.geb || k.alter; }).map(function (k, i) {
      var mon = kindMonate(k);
      return (k.name || kindWort() + " " + (i + 1)) + (kindErwartet(k) ? ", " + erwartetText(erwartetIn(k.geb)) : mon != null ? ", " + alterText(mon, true) : k.alter ? ", " + W.alter[k.alter] : "");
    }).join(" · ") || (kindalter ? kindWort() + ": " + W.alter[kindalter] : "Noch kein " + kindWort() + " eingetragen");
    if (rolle()) kinder = ROLLEN[rolle()] + " · " + kinder;
    var erl = lies("erledigt", {}), tipps = 0;
    Object.keys(erl).forEach(function (id) { tipps += (erl[id] || []).length; });
    var pfeil = '<svg class="konto-pfeil" aria-hidden="true" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';
    function zeile(icon, titel, sub, attr, extra) {
      var tag = /^href=/.test(attr) ? "a" : "button";
      return "<li><" + tag + (tag === "button" ? ' type="button"' : "") + ' class="konto-zeile' + (extra || "") + '" ' + attr + '><span class="konto-icon" aria-hidden="true"><svg viewBox="0 0 24 24">' + icon + "</svg></span>" +
        '<span class="konto-text"><strong>' + titel + "</strong>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span>" + pfeil + "</" + tag + "></li>";
    }
    view.innerHTML =
      '<div class="konto-kopf"><span class="konto-bild" aria-hidden="true">' + (name ? esc(name.charAt(0).toUpperCase()) : '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.7"/><path d="M4.5 20c.9-4 4-6 7.5-6s6.6 2 7.5 6"/></svg>') + "</span>" +
      "<div><h1>" + (name ? esc(name) : "Dein Profil") + "</h1><p>" + esc(kinder) + "</p></div></div>" +

      '<h2 class="section-title">Darstellung</h2><div class="konto-karte">' +
      '<div class="konto-einstellung"><span>Farbschema</span>' + themaWahl() + "</div>" +
      '<div class="konto-einstellung"><span>Schriftgröße</span>' + schriftWahl() + "</div>" +
      '<div class="konto-einstellung">' + glasSchalter("Glas-Effekt") +
      '<small class="konto-hinweis">Durchscheinende Kopf- und Menüleiste wie bei iOS.</small></div></div>' +

      '<h2 class="section-title">Dein Eli</h2><ul class="konto-liste">' +
      zeile('<circle cx="12" cy="8.5" r="3.7"/><path d="M4.5 20c.9-4 4-6 7.5-6s6.6 2 7.5 6"/>', name || ks.length ? (istGrosseltern() ? "Name und Enkelkinder" : "Name, Rolle und Kinder") : "Profil anlegen", name || ks.length ? kinder : "Für passende Themen auf der Startseite", 'data-konto="bearbeiten"') +
      zeile('<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>', "Deine Themen",
        interessen().length ? interessen().map(function (k) { return W.bereiche[k]; }).join(", ") : "Noch nichts ausgewählt", 'data-konto="interessen"') +
      zeile('<path d="M6 4h12v17l-6-4-6 4z"/>', "Merkliste", favoriten.length + " gemerkt" + (tipps ? " · " + tipps + (tipps === 1 ? " Tipp" : " Tipps") + " ausprobiert" : ""), 'href="#/favoriten"') +
      zeile('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>', "Notfall-Nummern", "Notruf, Giftinformation, Elterntelefon", 'href="#/notfall"') +
      zeile('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>', "Über Eli", "Was Eli ist und woher das Wissen kommt", 'data-konto="ueber"') +
      zeile('<path d="M12 3v12M8 7l4-4 4 4M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>', "Eli weitersagen", "An andere Eltern schicken", "data-share-app") +
      zeile('<path d="M4 5h16v11H8l-4 4z"/><path d="M8 9h8M8 12h5"/>', "Feedback geben", "Lob, Wünsche oder Fehler per E-Mail", 'href="' + esc(feedbackMail()) + '"') +
      "</ul>" +

      '<h2 class="section-title">Daten und Rechtliches</h2><ul class="konto-liste">' +
      zeile('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>', "Suchverlauf löschen", letzteSuchen.length ? letzteSuchen.length + " Suchen gespeichert" : "Nichts gespeichert", 'data-konto="suchen-weg"') +
      zeile('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', "Profil löschen", "Name und Kinder von diesem Gerät entfernen", 'data-konto="loeschen"', " konto-warn") +
      zeile('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>', "Datenschutz", "", 'href="datenschutz.html"') +
      zeile('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>', "Impressum", "", 'href="impressum.html"') +
      '</ul><p class="muted konto-fuss">Profil, Merkliste und Verlauf bleiben nur auf diesem Gerät. Kein Konto, kein Tracking.</p>';
    window.scrollTo(0, 0);
    document.title = "Profil · Eli";
  }
  view.addEventListener("click", function (e) {
    var t = e.target.closest("[data-konto]");
    if (!t) return;
    var a = t.dataset.konto;
    if (a === "bearbeiten") wkOeffne("profil");
    else if (a === "ueber") wkOeffne("info");
    else if (a === "suchen-weg") { letzteSuchen = []; schreib("suchen", []); toast("Suchverlauf gelöscht"); zeigeProfil(); }
    else if (a === "interessen") wkOeffne("interessen");
    else if (a === "loeschen") {
      if (!confirm("Profil wirklich löschen? Name, Kinder, deine Themen und die Einstellungen werden von diesem Gerät entfernt. Deine Merkliste bleibt. Danach startet die Einrichtung neu.")) return;
      profilZuruecksetzen();
    }
  });

  /* ---------- Schriftgröße ---------- */
  var SCHRIFT_NAMEN = ["normal", "groß"];
  // Zwei Stufen reichen: normal und groß (früher gab es drei; die alte größte Stufe wird zu „groß“)
  var STUFEN = [1, 1.2], stufe = Number(lies("schrift", 0)) || 0;
  if (stufe < 0) stufe = 0;
  if (stufe >= STUFEN.length) stufe = STUFEN.length - 1;
  function schriftSetzen() {
    var z = STUFEN[stufe], main = $("#main");
    main.style.zoom = z === 1 ? "" : String(z);
    main.style.maxWidth = z === 1 ? "" : "calc(var(--max) / " + z + ")";
    // Manche Browser rechnen die Breite schon passend zum Zoom (Chrome), andere nicht (ältere Safari):
    // nur schmaler machen, wenn die gezoomte Fläche wirklich aus dem Bild ragt
    main.style.width = "";
    if (z !== 1 && main.getBoundingClientRect().width > main.parentElement.clientWidth + 1) main.style.width = (100 / z) + "%";
    document.documentElement.classList.toggle("schrift-gross", z > 1);
    var b = $("#size-btn");
    b.setAttribute("aria-label", "Schriftgröße: " + SCHRIFT_NAMEN[stufe] + ". Zum Ändern tippen.");
    b.dataset.stufe = String(stufe);
  }
  $("#size-btn").addEventListener("click", function () {
    stufe = (stufe + 1) % STUFEN.length; schreib("schrift", stufe); schriftSetzen();
    toast(stufe ? "Große Schrift" : "Normale Schrift");
  });
  schriftSetzen();
  window.addEventListener("resize", function () { if (stufe) schriftSetzen(); }); // z. B. Handy gedreht


  /* ---------- Willkommen & Profil (alles bleibt auf diesem Gerät) ---------- */
  var profil = lies("profil", {});
  if (!profil || typeof profil !== "object") profil = {};
  (function () { // Kinder werden älter: Altersgruppe bei jedem Start aus dem Geburtsmonat ableiten
    var ks = profil.kinder || [];
    ks.forEach(function (k) { var mo = monateAus(k.geb); if (mo != null) k.alter = bereichAus(mo); });
    if (ks.length) { var ak = ks[profil.aktiv || 0]; if (ak && ak.alter && ak.alter !== kindalter) { kindalter = ak.alter; schreib("kindalter", kindalter); } }
  })();
  function profilName() { return String(profil.name || "").trim(); }
  // Rolle: Mama, Papa, Oma, Opa oder andere Bezugsperson. Großeltern lesen „Enkelkind“ statt „Kind“.
  var ROLLEN = { mama: "Mama", papa: "Papa", oma: "Oma", opa: "Opa", andere: "Andere Bezugsperson" };
  function rolle() { return ROLLEN[profil.rolle] ? profil.rolle : ""; }
  function istGrosseltern(r) { r = r === undefined ? rolle() : r; return r === "oma" || r === "opa"; }
  function kindWort(r) { return istGrosseltern(r) ? "Enkelkind" : "Kind"; }
  function gruss() {
    return profilName() ? '<p class="gruss">' + eliLogo("gruss-eli") + '<span>Hallo <span class="gruss-name">' + esc(profilName()) + "</span>!</span></p>" : "";
  }
  var wk = $("#wk"), wkBox = $("#wk-box"), wkFokusZurueck = null;
  var wkPflicht = false, wkEinrichtung = false;
  function wkInfo(startSeite) {
    var hatProfil = profilName() || kindalter || kinderProfil().length;
    wkBox.innerHTML =
      (wkPflicht ? "" : '<button type="button" class="icon-btn wk-x" data-wk="zu" aria-label="Schließen"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>') +
      '<div class="wk-slides" id="wk-slides">' +
      '<section class="wk-slide wk-los" aria-label="Seite 1 von 2">' +
      eliLogo("wk-eulen") +
      '<div class="wk-blase">' +
      '<p style="--i:0"><strong id="wk-titel">Hallo, schön, dass du da bist!</strong> Ich bin Eli und finde für dich Antworten aus Eltern-Podcasts.</p>' +
      '<p style="--i:1">Ich sammle das Wissen aus ausgewählten Eltern-Podcasts und sortiere es nach Themen: von der Schwangerschaft über die Babyzeit bis ins Grundschulalter. Für Eltern, Großeltern und alle, die Kinder begleiten.</p>' +
      '<p style="--i:2">Stell mir deine Frage in eigenen Worten, stöbere nach Alter oder Bereich, oder hör direkt an der passenden Stelle in die Folge rein.</p>' +
      '<p style="--i:3">Und was dir gefällt, merke ich mir gern für dich.</p></div>' +
      '<div class="wk-aktionen"><button type="button" class="primary-btn" data-wk="weiter">Weiter</button></div>' +
      '<p class="wk-tipp">Wisch nach links oder tipp auf „Weiter“.</p></section>' +
      '<section class="wk-slide" id="wk-s2" aria-label="Seite 2 von 2" inert>' +
      eliLogo("wk-eulen") +
      '<div class="wk-blase">' +
      '<p style="--i:0"><strong>Gut zu wissen:</strong> Hier stehen Erfahrungen und Meinungen aus den Podcasts, keine wissenschaftlichen Belege. Wir sind keine Ärztinnen oder Ärzte.</p>' +
      '<p style="--i:0" class="wk-notfall"><strong>Im Notfall:</strong> <a href="tel:112">112</a> · Elterntelefon <a href="tel:08001110550">0800 111 0 550</a> (kostenlos). Alle Nummern findest du jederzeit im Profil unter „Notfall-Nummern“.</p>' +
      '<p style="--i:1">Die Suche läuft nur auf deinem Gerät, ohne KI. Beim Zusammenfassen haben wir KI als Werkzeug genutzt.</p>' +
      '<p style="--i:2">Profil und Merkliste bleiben bei dir. Etwa alle zwei Wochen kommen neue Folgen dazu.</p></div>' +
      (wkEinrichtung
        ? '<div class="wk-aktionen"><button type="button" class="primary-btn" data-wk="profil">Weiter: Profil anlegen</button>' +
          '<button type="button" class="wk-sek" data-wk="darstellung">Überspringen</button></div>'
        : '<div class="wk-aktionen"><button type="button" class="primary-btn" data-wk="zu">Alles klar</button></div>') +
      "</section></div>" +
      (wkEinrichtung ? wkPunkte(-2) : '<div class="wk-punkte" aria-hidden="true"><span class="an"></span><span></span></div>');
    var sl = $("#wk-slides"), s2 = $("#wk-s2"), pk = wkBox.querySelectorAll(".wk-punkte span");
    function zeigt() {
      var idx = sl.scrollLeft > sl.clientWidth / 2 ? 1 : 0;
      pk.forEach(function (p, n) { p.classList.toggle("an", n === idx); });
      if (idx === 1) { s2.removeAttribute("inert"); s2.classList.add("wk-los"); }
    }
    sl.addEventListener("scroll", zeigt, { passive: true });
    if (startSeite === 2) { s2.removeAttribute("inert"); s2.classList.add("wk-los"); requestAnimationFrame(function () { sl.scrollLeft = sl.clientWidth; zeigt(); }); }
  }
  var wkKinder = [], wkNameVal = "", wkRolle = "";
  function wkUnterwegs(c) { return c.unterwegs != null ? c.unterwegs : erwartetIn(c.geb) != null; }
  function gebGueltig(v) { return monateAus(v) != null || erwartetIn(v) != null; }
  function wkLies() {
    var n = $("#wk-name"); if (n) wkNameVal = n.value;
    wkBox.querySelectorAll("[data-wk-kname]").forEach(function (inp) { wkKinder[Number(inp.dataset.wkKname)].name = inp.value.slice(0, 30); });
    wkBox.querySelectorAll("[data-wk-kgeb]").forEach(function (inp) { wkKinder[Number(inp.dataset.wkKgeb)].geb = gebGueltig(inp.value) ? inp.value : ""; });
  }
  // Bis zu 10 Monate in die Zukunft: werdende Eltern tragen den Geburtstermin ein
  function gebMax() { var h = new Date(); h.setDate(1); h.setMonth(h.getMonth() + 10); return h.getFullYear() + "-" + ("0" + (h.getMonth() + 1)).slice(-2); }
  function datumIn(tage) { var h = new Date(); h.setDate(h.getDate() + tage); return h.getFullYear() + "-" + ("0" + (h.getMonth() + 1)).slice(-2) + "-" + ("0" + h.getDate()).slice(-2); }
  function gebMin() { var h = new Date(); return (h.getFullYear() - 14) + "-01"; }
  function wkAlterInfo(c) {
    var mo = monateAus(c.geb), ew = erwartetIn(c.geb);
    var sw = sswAus(c.geb);
    if (ew != null) return "Schön! " + (sw ? "Das ist die " + (sw.w + 1) + ". Schwangerschaftswoche (" + sw.w + "+" + sw.d + "). " : "") + (istGrosseltern(wkRolle) ? "Dein Enkelkind " : "Dein Baby ") + erwartetText(ew) + ". " + (vgAktiv ? "Bis dahin begleitet dich Eli mit dem Bereich „Vor der Geburt“: Schwangerschaft, Geburt und die ersten Tage." : "Bis dahin zeigt Eli zuerst Themen rund um Schwangerschaft, Geburt und die erste Zeit.");
    if (mo != null) return "Jetzt " + alterText(mo) + ". Das Alter rechnet sich automatisch weiter.";
    if (c.alter) return "Bisher: " + W.alter[c.alter] + ". Mit dem Geburtsmonat werden die Themen genauer.";
    return "Daraus berechnen wir das genaue Alter. Ist das Baby noch unterwegs? Dann trag einfach den Geburtstermin ein.";
  }
  function wkRollenWahl() {
    return '<span class="wk-feld" id="wk-rolle-l">Wer bist du?</span><div class="rollen-wahl" role="group" aria-labelledby="wk-rolle-l">' +
      Object.keys(ROLLEN).map(function (r) { return '<button type="button" class="alter-chip" data-wk-rolle="' + r + '" aria-pressed="' + (wkRolle === r) + '">' + ROLLEN[r] + "</button>"; }).join("") + "</div>";
  }
  function wkProfil(neuStart) {
    if (neuStart !== false) {
      wkNameVal = profilName(); wkRolle = rolle();
      var k = kinderProfil();
      wkKinder = k.length ? k.map(function (c) { return { name: c.name || "", alter: c.alter || "", geb: c.geb || "" }; }) : [{ name: "", alter: kindalter, geb: "" }];
    }
    var kw = kindWort(wkRolle);
    wkBox.innerHTML =
      '<h2 id="wk-titel">Dein Profil</h2>' +
      '<p>Alles optional. Mit Namen begrüßen wir dich, mit dem Alter zeigen wir dir passende Themen direkt auf der Startseite. Alles bleibt auf diesem Gerät.</p>' +
      wkRollenWahl() +
      '<label class="wk-feld" for="wk-name">Wie dürfen wir dich nennen?</label>' +
      '<input id="wk-name" class="wk-input" type="text" maxlength="30" autocomplete="given-name" placeholder="Dein Vorname" value="' + esc(wkNameVal) + '">' +
      wkKinder.map(function (c, i) {
        return '<div class="wk-kind"><div class="wk-kind-kopf"><span class="wk-feld" id="wk-k' + i + '">' + (wkKinder.length > 1 ? kw + " " + (i + 1) : "Dein " + kw) + "</span>" +
          (wkKinder.length > 1 ? '<button type="button" class="wk-weg" data-wk-weg="' + i + '">Entfernen</button>' : "") + "</div>" +
          '<input class="wk-input" type="text" maxlength="30" placeholder="Name (optional, z. B. ' + kw + " " + (i + 1) + ')" aria-label="Name von ' + kw + " " + (i + 1) + '" data-wk-kname="' + i + '" value="' + esc(c.name) + '">' +
          (vgAktiv ? '<div class="rollen-wahl vg-unterwegs" role="group" aria-label="Ist das Baby schon da?">' +
            '<button type="button" class="alter-chip" data-wk-unterwegs="' + i + '|0" aria-pressed="' + !wkUnterwegs(c) + '">Schon geboren</button>' +
            '<button type="button" class="alter-chip" data-wk-unterwegs="' + i + '|1" aria-pressed="' + wkUnterwegs(c) + '">Baby unterwegs</button></div>' : "") +
          '<label class="wk-klein" for="wk-geb' + i + '">' + (vgAktiv ? (wkUnterwegs(c) ? "Errechneter Geburtstermin" : "Geburtsmonat") : "Geburtsmonat oder Geburtstermin") + "</label>" +
          (vgAktiv && wkUnterwegs(c)
            ? '<input id="wk-geb' + i + '" class="wk-input" type="date" min="' + datumIn(1) + '" max="' + datumIn(294) + '" data-wk-kgeb="' + i + '" value="' + esc(/^\d{4}-\d{2}-\d{2}$/.test(c.geb) ? c.geb : "") + '">'
            : '<input id="wk-geb' + i + '" class="wk-input" type="month" min="' + gebMin() + '" max="' + gebMax() + '" placeholder="JJJJ-MM" data-wk-kgeb="' + i + '" value="' + esc((c.geb || "").slice(0, 7)) + '">') +
          '<p class="wk-alter-info" data-wk-kinfo="' + i + '">' + esc(wkAlterInfo(c)) + "</p></div>";
      }).join("") +
      (wkKinder.length < 6 ? '<button type="button" class="wk-sek wk-plus" data-wk="kind-plus">+ Weiteres ' + kw + " hinzufügen</button>" : "") +
      '<div class="wk-aktionen"><button type="button" class="primary-btn" data-wk="speichern">' + (wkEinrichtung ? "Weiter" : "Speichern") + "</button>" +
      (wkEinrichtung ? '<button type="button" class="wk-sek" data-wk="info">Zurück</button>' : '<button type="button" class="wk-sek" data-wk="zu">Abbrechen</button>') + "</div>" +
      (wkEinrichtung ? wkPunkte(0) : "");
  }
  // Letzter Schritt der Einrichtung: Hell, Dunkel oder automatisch
  function wkDarstellung() {
    wkBox.innerHTML = eliLogo("wk-eulen") +
      '<h2 id="wk-titel">Wie soll Eli aussehen?</h2>' +
      "<p>Hell, dunkel oder automatisch wie dein Handy. Das kannst du später jederzeit im Profil ändern.</p>" +
      themaKarten() +
      glasSchalter("Glas-Effekt") +
      '<p class="wk-klein-text">Durchscheinende Kopf- und Menüleiste wie bei iOS.</p>' +
      '<span class="wk-feld">Schriftgröße</span>' + schriftWahl() +
      '<div class="wk-aktionen"><button type="button" class="primary-btn" data-wk="interessen">Weiter</button>' +
      '<button type="button" class="wk-sek" data-wk="profil-zurueck">Zurück</button></div>' +
      wkPunkte(1);
  }
  // Letzter Schritt: Welche Themen interessieren dich?
  function wkInteressen() {
    document.body.classList.remove("install-pfeil");
    var gewaehlt = interessen();
    wkBox.innerHTML = (wkEinrichtung ? "" : '<button type="button" class="icon-btn wk-x" data-wk="zu" aria-label="Schließen"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>') +
      eliLogo("wk-eulen") +
      '<h2 id="wk-titel">Was beschäftigt dich gerade?</h2>' +
      "<p>Tipp an, was dich interessiert. Eli zeigt dir diese Themen dann zuerst. Mehrere sind möglich.</p>" +
      '<div class="interessen-wahl" role="group" aria-label="Themen auswählen">' + Object.keys(W.bereiche).map(function (k) {
        return '<button type="button" class="interesse" data-wk-interesse="' + esc(k) + '" aria-pressed="' + (gewaehlt.indexOf(k) >= 0) + '">' + bereichIcon(k) + "<span>" + esc(W.bereiche[k]) + "</span></button>";
      }).join("") + "</div>" +
      '<div class="wk-aktionen"><button type="button" class="primary-btn" data-wk="' + (wkEinrichtung ? "fertig" : "interessen-speichern") + '">' + (wkEinrichtung ? (installMoeglich() ? "Weiter" : "Fertig") : "Speichern") + "</button>" +
      (wkEinrichtung ? '<button type="button" class="wk-sek" data-wk="darstellung">Zurück</button>' : "") + "</div>" +
      (wkEinrichtung ? '<p class="wk-tipp">Nichts dabei? Tipp einfach auf „' + (installMoeglich() ? "Weiter" : "Fertig") + "“.</p>" + wkPunkte(2) : "");
  }
  // Eine durchgehende Punktreihe für die ganze Einrichtung: 2 Willkommensseiten + Profil, Aussehen, Themen (+ Home-Bildschirm)
  function wkPunkte(i) {
    var n = (installMoeglich() ? 4 : 3) + 2, h = "", an = i + 2;
    for (var j = 0; j < n; j++) h += j === an ? '<span class="an"></span>' : "<span></span>";
    return '<div class="wk-punkte" aria-hidden="true">' + h + "</div>";
  }
  // Auf den Home-Bildschirm: Android per Knopf, iPhone nur von Hand (Apple erlaubt keinen Knopf)
  function istAndroid() { return /android/i.test(navigator.userAgent); }
  function istIOS() { return !istAndroid() && (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)); }
  function installMoeglich() { return !istApp() && (!!installEvent || istIOS() || istAndroid()); }
  var MENUE_SVG = '<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="5" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="19" r="1.6" fill="currentColor"/></svg>';
  var TEILEN_SVG = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
  var PLUS_SVG = '<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  function wkInstall() {
    var ios = !installEvent && istIOS();
    wkBox.innerHTML = eliLogo("wk-eulen") +
      '<h2 id="wk-titel">Eli auf den Home-Bildschirm</h2>' +
      "<p>Dann öffnet sich Eli wie eine richtige App: mit eigenem Symbol, ohne Browserleiste und auch ohne Internet.</p>" +
      (ios
        ? '<ol class="install-schritte">' +
            '<li><span class="install-icon">' + TEILEN_SVG + "</span><span>Tippe in Safari auf <strong>Teilen</strong>. Du findest es unten in der Leiste, manchmal hinter <strong>„⋯“</strong>.</span></li>" +
            '<li><span class="install-icon">' + PLUS_SVG + "</span><span>Wähle <strong>„Zum Home-Bildschirm“</strong>. Eventuell musst du dafür etwas nach unten scrollen.</span></li>" +
            '<li><span class="install-icon install-ok">✓</span><span>Oben rechts auf <strong>„Hinzufügen“</strong> tippen. Fertig!</span></li></ol>' +
            '<div class="wk-aktionen"><button type="button" class="primary-btn" data-wk="einrichtung-ende">Alles klar</button>' +
            '<button type="button" class="wk-sek" data-wk="interessen">Zurück</button></div>'
        : !installEvent // Android ohne Installations-Knopf (z. B. Samsung Internet, Firefox): Anleitung von Hand
        ? '<ol class="install-schritte">' +
            '<li><span class="install-icon">' + MENUE_SVG + "</span><span>Tippe oben rechts im Browser auf das <strong>Menü „⋮“</strong>.</span></li>" +
            '<li><span class="install-icon">' + PLUS_SVG + "</span><span>Wähle <strong>„App installieren“</strong> oder <strong>„Zum Startbildschirm hinzufügen“</strong>.</span></li>" +
            '<li><span class="install-icon install-ok">✓</span><span>Mit <strong>„Installieren“</strong> bestätigen. Fertig!</span></li></ol>' +
            '<div class="wk-aktionen"><button type="button" class="primary-btn" data-wk="einrichtung-ende">Alles klar</button>' +
            '<button type="button" class="wk-sek" data-wk="interessen">Zurück</button></div>'
        : '<div class="wk-aktionen"><button type="button" class="primary-btn" data-wk="install-jetzt">Eli installieren</button>' +
            '<button type="button" class="wk-sek" data-wk="einrichtung-ende">Später</button></div>') +
      wkPunkte(3);
    document.body.classList.toggle("install-pfeil", ios);
  }
  function einrichtungEnde() {
    document.body.classList.remove("install-pfeil");
    // Nach der Einrichtung immer oben auf der Startseite landen (nicht dort, wo vorher gescrollt war)
    wkFokusZurueck = null;
    schreib("einrichtung", true); wkSchliessen();
    function nachOben() { window.scrollTo(0, 0); requestAnimationFrame(function () { window.scrollTo(0, 0); }); }
    if (location.hash && location.hash !== "#/") gehe("#/", nachOben); else { wkNeuZeichnen(); nachOben(); }
    toast(profilName() ? "Schön, dass du da bist, " + profilName() + "!" : "Schön, dass du da bist!");
  }
  function interessen() { var l = lies("interessen", []); return Array.isArray(l) ? l.filter(function (k) { return W.bereiche[k]; }) : []; }
  function wkInteressenLesen() {
    var l = []; wkBox.querySelectorAll('[data-wk-interesse][aria-pressed="true"]').forEach(function (b) { l.push(b.dataset.wkInteresse); });
    schreib("interessen", l);
  }
  function wkOeffne(seite, pflicht) {
    wkFokusZurueck = document.activeElement;
    wkPflicht = !!pflicht; wkEinrichtung = !!pflicht;
    (seite === "profil" ? wkProfil : seite === "interessen" ? wkInteressen : wkInfo)();
    wk.hidden = false; document.body.classList.add("sheet-open");
    wkBox.focus();
  }
  function wkSchliessen() {
    wkPflicht = false; wkEinrichtung = false;
    var nie = $("#wk-nie");
    if (nie) schreib("willkommen_aus", nie.checked);
    else if (!lies("willkommen_gesehen", false)) schreib("willkommen_aus", true); // Profil gespeichert: kein erneutes Pop-up
    schreib("willkommen_gesehen", true);
    wk.hidden = true; document.body.classList.remove("sheet-open", "install-pfeil");
    if (wkFokusZurueck && wkFokusZurueck.focus) { try { wkFokusZurueck.focus({ preventScroll: true }); } catch (e) { wkFokusZurueck.focus(); } }
  }
  function wkNeuZeichnen() {
    if (location.hash === "#/profil") return zeigeProfil();
    if (!document.body.classList.contains("im-artikel") && /^(#\/)?$/.test(location.hash)) zeigeListe();
  }
  wk.addEventListener("input", function (e) {
    var t = e.target.closest("[data-wk-kgeb]"); if (!t) return;
    var i = Number(t.dataset.wkKgeb); wkKinder[i].geb = gebGueltig(t.value) ? t.value : "";
    var info = wkBox.querySelector('[data-wk-kinfo="' + i + '"]'); if (info) info.textContent = wkAlterInfo(wkKinder[i]);
  });
  document.addEventListener("click", function (e) { if (e.target.closest("[data-profil-oeffnen]")) wkOeffne("profil"); });
  wk.addEventListener("click", function (e) {
    var t;
    if (e.target === wk) { if (!wkPflicht) wkSchliessen(); return; }
    if ((t = e.target.closest("[data-wk-alter]"))) {
      var pa = t.dataset.wkAlter.split("|"), ki = Number(pa[0]);
      wkKinder[ki].alter = wkKinder[ki].alter === pa[1] ? "" : pa[1];
      wkBox.querySelectorAll("[data-wk-alter]").forEach(function (b) {
        var q = b.dataset.wkAlter.split("|"); if (Number(q[0]) === ki) b.setAttribute("aria-pressed", wkKinder[ki].alter === q[1]);
      });
      return;
    }
    if ((t = e.target.closest("[data-wk-rolle]"))) { // Rolle wählen (nochmal tippen = abwählen); Texte passen sich an
      wkLies(); wkRolle = wkRolle === t.dataset.wkRolle ? "" : t.dataset.wkRolle; wkProfil(false);
      var rb = wkBox.querySelector('[data-wk-rolle="' + (wkRolle || t.dataset.wkRolle) + '"]'); if (rb) rb.focus();
      return;
    }
    if ((t = e.target.closest("[data-wk-interesse]"))) { t.setAttribute("aria-pressed", t.getAttribute("aria-pressed") === "true" ? "false" : "true"); return; }
    if ((t = e.target.closest("[data-wk-unterwegs]"))) {
      var uw = t.dataset.wkUnterwegs.split("|"), ki = Number(uw[0]);
      wkLies(); wkKinder[ki].unterwegs = uw[1] === "1"; wkProfil(false);
      var gi = wkBox.querySelector("#wk-geb" + ki); if (gi) gi.focus();
      return;
    }
    if ((t = e.target.closest("[data-wk-weg]"))) { wkLies(); wkKinder.splice(Number(t.dataset.wkWeg), 1); wkProfil(false); return; }
    if (!(t = e.target.closest("[data-wk]"))) return;
    var a = t.dataset.wk;
    if (a === "zu") wkSchliessen();
    else if (a === "schrift") { $("#size-btn").click(); t.textContent = "Schrift: " + SCHRIFT_NAMEN[stufe]; }
    else if (a === "farbe") $("#theme-btn").click();
    else if (a === "weiter") { var sl2 = $("#wk-slides"); $("#wk-s2").removeAttribute("inert"); $("#wk-s2").classList.add("wk-los"); sl2.scrollTo({ left: sl2.clientWidth, behavior: "smooth" }); setTimeout(function () { var b = $("#wk-s2 button"); if (b) b.focus({ preventScroll: true }); }, 350); }
    else if (a === "profil") { if (!wkEinrichtung) wkPflicht = false; wkProfil(); }
    else if (a === "darstellung") wkDarstellung();
    else if (a === "profil-zurueck") wkProfil(false);
    else if (a === "interessen") wkInteressen();
    else if (a === "interessen-speichern") { wkInteressenLesen(); wkSchliessen(); wkNeuZeichnen(); toast("Deine Themen sind gespeichert"); }
    else if (a === "fertig" || a === "fertig-ohne") { if (a === "fertig") wkInteressenLesen(); if (installMoeglich()) wkInstall(); else einrichtungEnde(); }
    else if (a === "einrichtung-ende") einrichtungEnde();
    else if (a === "install-jetzt") {
      if (!installEvent) { einrichtungEnde(); return; }
      var ev = installEvent; installEvent = null; ev.prompt();
      (ev.userChoice || Promise.resolve({})).then(function (w) { einrichtungEnde(); if (w && w.outcome === "accepted") setTimeout(function () { toast("Eli liegt jetzt auf deinem Startbildschirm"); }, 1800); });
    }
    else if (a === "kind-plus") { wkLies(); wkKinder.push({ name: "", alter: "" }); wkProfil(false); var ns = wkBox.querySelectorAll("[data-wk-kname]"); if (ns.length) ns[ns.length - 1].focus(); }
    else if (a === "info") wkInfo(2);
    else if (a === "speichern") {
      wkLies();
      var ks = wkKinder.filter(function (c) { return c.geb || c.alter || c.name.trim(); }).map(function (c) {
        var mo = monateAus(c.geb), ew = erwartetIn(c.geb);
        return { name: c.name.trim(), geb: mo != null || ew != null ? c.geb : "", alter: mo != null ? bereichAus(mo) : ew != null ? "0-1" : c.alter };
      });
      var akt = profil.aktiv === -1 && ks.length > 1 ? -1 : Math.min(Math.max(0, profil.aktiv || 0), Math.max(0, ks.length - 1));
      profil = { name: wkNameVal.trim().slice(0, 30), rolle: ROLLEN[wkRolle] ? wkRolle : "", kinder: ks, aktiv: akt };
      kindalter = ks.length && akt >= 0 ? ks[akt].alter : ""; schreib("profil", profil); schreib("kindalter", kindalter);
      if (wkEinrichtung) { wkDarstellung(); return; }
      wkSchliessen(); wkNeuZeichnen();
      toast(profilName() ? "Gespeichert, " + profilName() + "!" : "Gespeichert");
    } else if (a === "loeschen") {
      if (!confirm("Profil wirklich löschen? Name, Kinder, deine Themen und die Einstellungen werden von diesem Gerät entfernt. Deine Merkliste bleibt. Danach startet die Einrichtung neu.")) return;
      wkSchliessen(); profilZuruecksetzen();
    }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !wk.hidden && !wkPflicht) wkSchliessen();
    if (e.key === "Tab" && !wk.hidden) { // Fokus im Fenster halten
      var f = wkBox.querySelectorAll("button, input, a[href]");
      if (!f.length) return;
      var erst = f[0], letzt = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === erst || document.activeElement === wkBox)) { e.preventDefault(); letzt.focus(); }
      else if (!e.shiftKey && document.activeElement === letzt) { e.preventDefault(); erst.focus(); }
    }
  });
  // Suchfeld: Enter soll die Seite nicht neu laden
  $("form.search").addEventListener("submit", function (e) { e.preventDefault(); });
  $("#profil-btn").addEventListener("click", function () { if (location.hash !== "#/profil") gehe("#/profil"); });
  // „Über die App“ in der Fußzeile und im Profil bleibt über das Profil erreichbar
  if (!lies("willkommen_aus", false)) setTimeout(function () { if (wk.hidden) wkOeffne("info", true); }, 500);

  /* ---------- Start ---------- */
  // Testversion-Hinweis (W.meta.hinweis) bewusst nicht mehr eingeblendet; Fachprüfung siehe Fußzeile
  if (W.meta && W.meta.stand) $("#stand").textContent = "Stand: " + datumDe(W.meta.stand) + ".";
  if (window.VORSCHAU_GEBURT && window.VORSCHAU_GEBURT_ARTIKEL) vgAktivieren();
  tippsAbgleichen();
  baueFilter();
  podLeiste();
  zeigeFavZahl();
  player.init();
  route();

  // Offline-Fähigkeit (nur wenn über http/https ausgeliefert, nicht bei file://)
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }

  /* Weiches Ausblenden: markiert horizontal scrollbare Reihen, je nachdem ob links/rechts noch Inhalt ist */
  (function () {
    var SEL = ".weiter-reihe, .akut-reihe, .chips, .suggestions, .pod-pills, .stimmen-grid.mehrere, .menu-inner";
    function pruefe(el) {
      var max = el.scrollWidth - el.clientWidth;
      var scrollbar = max > 2 && getComputedStyle(el).overflowX !== "visible";
      el.classList.toggle("fade-x", scrollbar);
      el.classList.toggle("mehr-links", scrollbar && el.scrollLeft > 2);
      el.classList.toggle("mehr-rechts", scrollbar && el.scrollLeft < max - 2);
    }
    function alle() { document.querySelectorAll(SEL).forEach(pruefe); }
    var geplant = false;
    function bald() { if (geplant) return; geplant = true; requestAnimationFrame(function () { geplant = false; alle(); }); }
    document.addEventListener("scroll", function (e) {
      var el = e.target;
      if (el && el.nodeType === 1 && el.matches(SEL)) pruefe(el);
    }, true);
    window.addEventListener("resize", bald);
    window.addEventListener("load", bald);
    new MutationObserver(bald).observe(document.body, { childList: true, subtree: true });
    bald();
  })();

})();
