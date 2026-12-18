/*
 * Suche für das Elternlexikon – ohne Server, ohne Bibliotheken.
 *
 * - verzeiht Tippfehler (Damerau-Levenshtein je nach Wortlänge)
 * - findet Wortteile in zusammengesetzten Wörtern ("schlaf" -> "Einschlafbegleitung")
 * - ignoriert Füllwörter, damit ganze Fragen funktionieren ("Mein Kind will nicht schlafen")
 * - kennt Synonyme (aus den Artikeln und aus WISSEN.synonymgruppen)
 * - behandelt ä/ae, ö/oe, ü/ue, ß/ss gleich
 *
 * Version 2 (Dezember 2026), damit weniger unpassende Treffer kommen:
 * - Tippfehler-Toleranz nur noch, wenn ein Wort in Eli gar nicht vorkommt ("Fiber" -> "Fieber"),
 *   nicht mehr bei bekannten Wörtern ("Wehen" fand vorher "Geheimnisse", "Fieber" fand "liebevoll")
 * - Wortteile und Wortanfänge zählen nur noch in Titel, Suchwörtern und Alltagsfragen,
 *   im langen Text nur ganze Wörter ("beißen" fand vorher "Beispiel")
 * - Wörter mit eigener Bedeutung ("stille Geburt", "Stillsitzen") werden nicht mit "stillen" verwechselt
 * - schwache Treffer werden strenger abgeschnitten, häufige Alltagsthemen stehen bei Gleichstand vorn
 * - gibt bei Tippfehlern ein "Meintest du …?"-Wort zurück (liste.meinten)
 */
(function () {
  "use strict";

  var STOPP = new Set((
    "ich du er sie es wir ihr man mein meine meinen meinem meiner mich mir dich dir uns euch unser unsere unseren " +
    "der die das den dem des ein eine einen einem einer und oder aber auch noch schon nur sehr so dann wenn weil dass " +
    "ist sind war bin bist hat habe haben hatte wird werden wurde will willst wollen soll sollen sollte kann konnen " +
    "muss mussen darf durfen mag mochte mochten nicht kein keine keinen nie immer oft manchmal gerade jetzt mehr viel " +
    "was wie wann warum wieso weshalb wo wer welche welcher welches tun tut mache machen macht ich's " +
    "mit bei beim zum zur im in am an auf aus fur von vom zu um uber unter nach vor bis ohne gegen " +
    "kind kinder kindes kids sohn tochter hilfe tipp tipps frage ganz einfach total richtig " +
    "nichts etwas alles mal bitte jemand seit ab ja nein " +
    "standig eigentlich wirklich okay ok gut schlecht normal nich andere anderen anderer anderes sich ihm ihn ihr ihre ihren sein seine seinen"
  ).split(/\s+/));

  function falte(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/ß/g, "ss")
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u");
  }

  // Sehr leichtes Stemming fürs Deutsche – gleich auf beiden Seiten angewandt
  function stamm(w) {
    if (w.length > 6) w = w.replace(/(ungen|ung|heit|keit|lich|isch)$/, "");
    if (w.length > 5) w = w.replace(/(en|er|es|em|st)$/, "");
    if (w.length > 4) w = w.replace(/[esn]$/, "");
    return w;
  }

  function woerter(s) {
    return falte(s).split(/[^a-z0-9]+/).filter(Boolean);
  }

  // Wörter mit eigener Bedeutung, die sonst über Wortanfang oder Stamm mit anderen verwechselt würden.
  // Sie bekommen ein festes Kennzeichen und passen nur auf sich selbst.
  var FEST = new Set(("stille stillsitzen stillsitz stillstand geburtsstillstand stillhalten stillschweigend " +
    "schlafanzug schlafanzuge beispiel beispiele beispielsweise beim lieb liebe lieben liebevoll " +
    "haus hause haushalt hausaufgaben schule schulen").split(/\s+/));

  function tokens(s, mitStopp) {
    var out = [];
    woerter(s).forEach(function (w) {
      if (w.length < 2) return;
      if (!mitStopp && STOPP.has(w)) return;
      if (FEST.has(w)) { out.push("#" + w); return; }
      var st = stamm(w);
      if (!mitStopp && STOPP.has(st)) return; // "nichts" -> "nicht"
      out.push(st);
    });
    return out;
  }

  // Damerau-Levenshtein mit Abbruchgrenze
  function distanz(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var n = a.length, m = b.length, i, j;
    var d = [];
    for (i = 0; i <= n; i++) { d[i] = [i]; }
    for (j = 1; j <= m; j++) { d[0][j] = j; }
    for (i = 1; i <= n; i++) {
      var zeileMin = Infinity;
      for (j = 1; j <= m; j++) {
        var k = a[i - 1] === b[j - 1] ? 0 : 1;
        var v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + k);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1);
        d[i][j] = v;
        if (v < zeileMin) zeileMin = v;
      }
      if (zeileMin > max) return max + 1;
    }
    return d[n][m];
  }

  function erlaubteFehler(len) { return len <= 3 ? 0 : len <= 6 ? 1 : 2; }

  // Wie gut passt ein Suchwort q auf ein Indexwort t? (0 … 1)
  // streng = true: keine Tippfehler (für Begriffe, die aus Synonymgruppen ergänzt wurden)
  function passt(q, t, streng) {
    if (q === t) return 1;
    if (t.charAt(0) === "#" || q.charAt(0) === "#") return 0;
    if (q.length >= 3 && t.indexOf(q) === 0) return 0.85;           // Anfang: "schlaf" -> "schlafprobl"
    if (q.length >= 4 && t.indexOf(q) > 0) return 0.65;             // Wortteil: "schlaf" -> "einschlaf"
    if (streng !== 2 && t.length >= 5 && q.length > t.length && q.indexOf(t) >= 0) return 0.55; // Suchwort länger: "trotzphas" enthält "trotz" (nicht bei Wörtern mit eigener Synonymgruppe, z. B. "Nachtschreck")
    if (streng) return 0;
    var max = erlaubteFehler(Math.min(q.length, Math.max(t.length, 4)));
    if (max === 0) return 0;
    // Tippfehler auch am Wortanfang eines längeren Wortes zulassen ("schlfa" -> "schlafprobl")
    var vergleich = t.length > q.length + max ? t.slice(0, q.length) : t;
    var dd = distanz(q, vergleich, max);
    if (dd <= max) return dd === 1 ? 0.6 : 0.45;
    // Suchwort ist länger als das Indexwort (Endung durch Tippfehler nicht gekürzt): Wortanfang mit Tippfehler vergleichen
    if (t.length >= 5 && q.length > t.length) {
      var kopf = q.slice(0, t.length + 1);
      if (distanz(kopf, t, max) <= max) return 0.4;
    }
    // Tippfehler hat das Stemming verhindert ("fiber" bleibt "fiber", "fieber" wird "fieb"): Endung abziehen und erneut vergleichen
    if (q.length >= 5 && /(er|en|el)$/.test(q)) {
      var q2 = q.slice(0, -2), t2 = t.length > q2.length + 1 ? t.slice(0, q2.length + 1) : t;
      if (q2.length >= 3 && t2.length >= 4 && distanz(q2, t2, 1) <= 1) return 0.35;
    }
    return 0;
  }

  var GEWICHT = { titel: 10, synonyme: 8, fragen: 6, einleitung: 3, bereiche: 4, kurz: 2, tipps: 1.5, sichtweisen: 1 };
  // In diesen Feldern zählen auch Wortteile; im langen Text (Einleitung, Kurz, Tipps, Sichtweisen) nur ganze Wörter
  var KURZFELD = { titel: 1, synonyme: 1, fragen: 1, bereiche: 1 };

  function baueIndex(wissen) {
    var bereichsNamen = wissen.bereiche || {};
    // Synonymgruppen: gestemmtes Wort -> Menge verwandter Wörter
    var gruppen = new Map();
    (wissen.synonymgruppen || []).forEach(function (g) {
      var stems = [];
      g.forEach(function (w) { tokens(w, true).forEach(function (t) { stems.push(t); }); });
      stems.forEach(function (s) {
        if (!gruppen.has(s)) gruppen.set(s, new Set());
        stems.forEach(function (o) { if (o !== s) gruppen.get(s).add(o); });
      });
    });

    var eintraege = wissen.artikel.map(function (a) {
      var felder = {
        titel: tokens(a.titel, true),
        synonyme: tokens((a.synonyme || []).concat((wissen.suchwoerter || {})[a.id] || []).join(" "), true),
        fragen: tokens((a.fragen || []).join(" ")),
        bereiche: tokens((a.bereiche || []).map(function (b) { return bereichsNamen[b] || b; }).join(" "), true),
        einleitung: tokens(a.einleitung || ""),
        kurz: tokens(a.kurz),
        tipps: tokens((a.tipps || []).join(" ")),
        sichtweisen: tokens((a.sichtweisen || []).map(function (s) { return s.text; }).join(" "))
      };
      // doppelte Wörter pro Feld entfernen
      Object.keys(felder).forEach(function (f) { felder[f] = Array.from(new Set(felder[f])); });
      // Jede Alltagsfrage einzeln, damit bei ganzen Sätzen eine passende Frage stark zählt
      var fragenSets = (a.fragen || []).map(function (f) { return new Set(tokens(f)); });
      return { artikel: a, felder: felder, fragenSets: fragenSets };
    });

    // Wortschatz: alle Wörter, die in Eli vorkommen (für "Ist das ein Tippfehler?")
    var wortschatz = new Set(), kopfwoerter = new Map();
    eintraege.forEach(function (e) {
      Object.keys(e.felder).forEach(function (f) { e.felder[f].forEach(function (t) { wortschatz.add(t); }); });
      // ganze Wörter aus Titel und Suchwörtern als Vorschläge für "Meintest du …?"
      var a = e.artikel;
      String(a.titel + " " + (a.synonyme || []).join(" ") + " " + ((wissen.suchwoerter || {})[a.id] || []).join(" ")).split(/[^A-Za-zÄÖÜäöüß]+/).forEach(function (w) {
        if (w.length < 4 || STOPP.has(falte(w))) return;
        var k = falte(w);
        if (!kopfwoerter.has(k)) kopfwoerter.set(k, w);
      });
    });
    gruppen.forEach(function (g, k) { wortschatz.add(k); });
    var kern = {};
    (wissen.suchKern || []).forEach(function (id, i) { kern[id] = i; });
    return { eintraege: eintraege, gruppen: gruppen, wortschatz: Array.from(wortschatz), kopfwoerter: kopfwoerter, kern: kern };
  }

  // Kommt das Suchwort in Eli vor (ganz oder als Wortanfang)? Dann keine Tippfehler-Suche.
  function bekannt(q, index) {
    if (q.charAt(0) === "#") return true;
    for (var i = 0; i < index.wortschatz.length; i++) {
      var t = index.wortschatz[i];
      if (t === q || (q.length >= 3 && t.indexOf(q) === 0) || (q.length >= 5 && t.indexOf(q) > 0)) return true;
    }
    return false;
  }

  // Bestes Ersatzwort für "Meintest du …?" (aus Titeln und Suchwörtern)
  function korrektur(roh, index) {
    var q = falte(roh), best = null, bestD = 99, max = erlaubteFehler(q.length);
    if (!max) return null;
    index.kopfwoerter.forEach(function (original, t) {
      if (Math.abs(t.length - q.length) > max) return;
      var d = distanz(q, t, max);
      if (d <= max && d < bestD) { bestD = d; best = original; }
    });
    return best;
  }

  function bewerteWort(q, eintrag, streng) {
    var best = 0, feld = null;
    for (var f in GEWICHT) {
      var liste = eintrag.felder[f];
      for (var i = 0; i < liste.length; i++) {
        var p = KURZFELD[f] ? passt(q, liste[i], streng) : (q === liste[i] ? 1 : 0);
        if (p > 0) {
          var s = p * GEWICHT[f];
          if (s > best) { best = s; feld = f; }
          if (p === 1 && f === "titel") return { score: best, feld: feld };
        }
      }
    }
    return { score: best, feld: feld };
  }

  function suche(index, anfrage) {
    var qs = tokens(anfrage), roh = woerter(anfrage).filter(function (w) { return w.length >= 2 && !STOPP.has(w); });
    if (!qs.length) { qs = tokens(anfrage, true); roh = woerter(anfrage); } // nur Füllwörter getippt? dann doch nehmen
    if (!qs.length) return [];

    // Bekannte Wörter streng suchen, unbekannte mit Tippfehler-Toleranz (und Vorschlag "Meintest du …?")
    var streng = qs.map(function (q) { return index.gruppen.has(q) ? 2 : bekannt(q, index); });
    var meinten = [];
    var hatKorrektur = false;
    qs.forEach(function (q, i) {
      var r = roh[i] || q;
      if (streng[i]) { meinten.push(r); return; }
      var k = korrektur(r, index);
      if (k) { meinten.push(k); hatKorrektur = true; } else meinten.push(r);
    });
    if (!hatKorrektur) meinten = [];

    // Verwandte Begriffe aus den Synonymgruppen einmal pro Suchwort bestimmen
    var verwandtVon = qs.map(function (q, i) {
      var v = index.gruppen.get(q);
      if (!v) index.gruppen.forEach(function (g, k) { if (!v && passt(q, k, streng[i]) >= 0.6) v = g; }); // Tippfehler nur bei unbekannten Wörtern
      return v || null;
    });

    var treffer = [];
    index.eintraege.forEach(function (e) {
      var summe = 0, gefunden = 0;
      qs.forEach(function (q, qi) {
        var r = bewerteWort(q, e, streng[qi]);
        // Synonyme der Suchgruppe mitprüfen (etwas schwächer)
        var verwandte = verwandtVon[qi];
        if (verwandte) {
          verwandte.forEach(function (v) {
            var rv = bewerteWort(v, e, true);
            if (rv.score * 0.4 > r.score) r = { score: rv.score * 0.4, feld: rv.feld };
          });
        }
        if (r.score > 0) { summe += r.score; gefunden++; }
      });
      // Ganze Sätze (ab 3 Wörtern): passt eine Alltagsfrage des Artikels fast vollständig, gibt es einen Bonus
      var bonus = 0;
      if (anfrage.trim().split(/\s+/).length >= 3) {
        e.fragenSets.forEach(function (set) {
          var n = qs.filter(function (q) {
            if (set.has(q)) return true;
            var found = false;
            set.forEach(function (t) { if (!found && passt(q, t, true) >= 0.65) found = true; });
            return found;
          }).length;
          var anteil = n / qs.length;
          // Ein einzelnes Treffer-Wort ist schwach (Bonus 4), mehrere Wörter in einer Frage stark (bis 10)
          var b = anteil >= 0.5 ? (n >= 2 ? 10 : 4) * anteil : 0;
          if (n === qs.length && n === set.size) b = Math.max(b, 20); // Die Frage deckt sich mit der Suche
          if (b > bonus) bonus = b;
        });
      }
      // Kurze Titel, in denen das Suchwort vorkommt, sind meist das Hauptthema ("Wutanfälle und Meltdowns" vor "Getrennte Eltern: Wechsel und Wutanfälle")
      if (gefunden && e.felder.titel.length) {
        var imTitel = qs.filter(function (q) { return e.felder.titel.some(function (t) { return passt(q, t, true) >= 0.65; }); }).length;
        summe += 4 * (imTitel / qs.length) * (imTitel / e.felder.titel.length) * 2;
      }
      if (gefunden || bonus) {
        // Artikel bevorzugen, die viele Suchwörter abdecken
        var abdeckung = Math.max(gefunden, bonus ? 1 : 0) / qs.length;
        var sc = (summe + bonus) * (0.5 + Math.min(1, abdeckung));
        if (index.kern[e.artikel.id] != null) sc *= 1.12; // häufige Alltagsthemen bei ähnlichem Treffer zuerst
        treffer.push({ artikel: e.artikel, score: sc });
      }
    });

    treffer.sort(function (a, b) { return b.score - a.score; });
    var ergebnis = [];
    if (treffer.length) {
      // schwache Ausreißer abschneiden (vorher 22 % des besten Treffers, jetzt GRENZE)
      var grenze = Math.max(4, treffer[0].score * GRENZE);
      ergebnis = treffer.filter(function (t) { return t.score >= grenze; });
    }
    ergebnis.meinten = meinten.length ? meinten.join(" ") : "";
    return ergebnis;
  }

  var GRENZE = 0.4;
  window.Suche = {
    baueIndex: baueIndex,
    suche: suche,
    falte: falte,
    _tokens: tokens,
    _passt: passt,
    _grenze: function (g) { GRENZE = g; }
  };
})();
