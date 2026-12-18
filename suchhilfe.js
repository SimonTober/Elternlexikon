/*
 * Suchhilfe für Eli – nur für die Suche, wird nirgends angezeigt.
 * (wissen.js wird automatisch erzeugt, deshalb stehen Ergänzungen hier.)
 *
 * - synonymgruppen: Wörter, die Eltern gleichbedeutend benutzen (zählen etwas schwächer als eigene Wörter)
 * - suchwoerter: zusätzliche Suchwörter je Thema, für Begriffe, die im Artikel vorkommen, aber nicht im Titel stehen
 * - suchKern: häufige Alltagsthemen; bei ähnlich gutem Treffer stehen sie vorn
 */
(function () {
  var W = window.WISSEN;
  if (!W) return;
  W.synonymgruppen = (W.synonymgruppen || []).concat([
    ["großeltern", "oma", "opa", "omi", "opi", "enkel", "enkelkind", "enkelin", "enkelsohn", "enkelkinder"],
    ["schwangerschaft", "schwanger", "werdende", "entbindung", "geburtstermin", "kliniktasche", "kreißsaal"],
    ["kindstod", "sids", "babyschlaf", "schlafsack"],
    ["albtraum", "albträume", "alptraum", "nachtschreck", "nachtangst"],
    ["koliken", "blähungen", "bauchweh", "bauchschmerzen"],
    ["töpfchen", "klo", "toilette", "windel", "trocken"],
    ["wehen", "geburtsbeginn", "presswehen", "vorwehen"]
  ]);
  W.suchwoerter = {
    "schreibaby": ["Koliken", "Dreimonatskoliken"],
    "bauch-verdauung": ["Koliken", "Blähungen", "Bauchweh"],
    "angst-kind": ["Albtraum", "Albträume", "Nachtangst"],
    "trocken-werden": ["Töpfchen", "Klo", "Toilette"],
    "kind-haut": ["hauen", "schlagen"],
    "wehen-geburtsbeginn": ["Wehen", "Wehen erkennen", "Geburt geht los"],
    "schmerz-unter-der-geburt": ["Wehenschmerz", "Wehen aushalten"],
    "bildschirmzeit": ["Medienzeit", "Fernsehen", "Tablet"]
  };
  W.suchKern = ["wutanfaelle", "einschlafen", "durchschlafen", "grenzen-setzen", "geschwisterstreit", "kooperation-zuhoeren", "bildschirmzeit",
    "waehlerisches-essen", "trotz-autonomie", "gefuehle-begleiten", "kita-eingewoehnung", "trocken-werden", "elterliche-wut", "schulstart",
    "erschoepfte-eltern", "loben", "belohnungssysteme", "angst-kind", "kind-haut", "luegen", "selbststaendigkeit", "morgenroutine", "beikost", "stillen",
    "babyschlaf", "schreibaby", "zahnen-zaehne", "fieber", "wochenbett", "geburt", "wehen-geburtsbeginn"];
})();
