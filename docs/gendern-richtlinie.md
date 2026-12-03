# Richtlinie: Geschlechtergerechte Sprache bei Eli

Gilt für alle Texte der App (Oberfläche, Impressum, Datenschutz) und für die Wissensartikel
(`arbeit/artikel/*.json`, daraus wird `wissen.js` erzeugt – Korrekturen also in den Quellen machen,
nicht in `wissen.js`).

## Grundsatz

Alle Eltern und Bezugspersonen sollen sich angesprochen fühlen. Texte bleiben dabei leicht lesbar,
auch vorgelesen per Screenreader. Deshalb: **keine Sonderzeichen** (kein `:`, `*`, `_`, Binnen-I).

## Reihenfolge

1. **Direkt ansprechen** – du/ihr statt Personenbezeichnungen.
   „Frag nach, wenn du unsicher bist.“
2. **Neutral formulieren** – wenn es ein passendes neutrales Wort gibt.
3. **Paarform** – wenn es kein gutes neutrales Wort gibt: „Ärztin oder Arzt“,
   „Erzieherinnen und Erzieher“. Weibliche Form zuerst, einheitlich.
4. **Konkrete Personen** im Geschlecht nennen, das sie haben:
   „Ein Psychologe als Gast sagt …“, „Kathy Weber rät …“ – nicht umformulieren.

## Ersetzungsliste

| Statt (nur männlich) | Besser |
|---|---|
| die Lehrer | die Lehrkräfte |
| die Erzieher | das Kita-Team, die pädagogischen Fachkräfte, die Erzieherinnen und Erzieher |
| zum Arzt / zum Kinderarzt | in die (Kinder-)Arztpraxis, zur Kinderärztin oder zum Kinderarzt |
| mit dem Kinderarzt besprechen | ärztlich abklären lassen, in der Kinderarztpraxis besprechen |
| Ärzte, Psychologen, Therapeuten | Fachleute, ärztliche oder psychologische Hilfe, Therapeutin oder Therapeut |
| Experten | Fachleute |
| Hörer, Zuhörer | wer zuhört, die Hörerinnen und Hörer |
| Nutzer | du / ihr |
| Freunde (allgemein) | Freundinnen und Freunde, Freundeskreis |
| Eltern als Lehrer | Eltern als Lernbegleitung |
| Mütter und Väter (allgemein) | Eltern (wenn nicht ausdrücklich nach Geschlecht unterschieden wird) |
| der Verantwortliche | die verantwortliche Stelle |

## Ausnahmen – nicht ändern

- **Originaltitel** von Podcasts und Folgen (z. B. „… für Eltern und Lehrer:innen“) bleiben wörtlich.
- **Wörtliche Zitate** bleiben wörtlich.
- **Konkrete Personen** (siehe Punkt 4).
- **Firmen und Dienste** („der Anbieter GitHub“) – hier ist keine Person gemeint.
- **Feste Rechtsbegriffe**, wenn eine Umformulierung die Bedeutung verändert.

## Rollen im Profil

Auswahl: Mama, Papa, Oma, Opa und **Bezugsperson** (geschlechtsneutral, z. B. für Pflege- oder
Co-Eltern, nicht-binäre Eltern, andere Familienmitglieder). Die Rolle ist freiwillig.
Neue Texte, die von der Rolle abhängen, müssen auch für „Bezugsperson“ und „keine Rolle“ passen.

## Prüfen

Vor einem neuen Build schnell suchen:

```bash
grep -noE "\b(Arzt|Kinderarzt|Erzieher|Lehrer|Psychologen|Therapeuten|Experten|Nutzer)\b" wissen.js
grep -noE "[A-Za-zäöü]+(:|\*|_)innen" wissen.js app.js *.html
```

Jeder Treffer: Ist eine konkrete Person, ein Zitat oder ein Originaltitel gemeint? Sonst nach der
Ersetzungsliste anpassen.

## Stand

- 2026-12-03: Oberfläche, Impressum und Datenschutz angepasst, Rolle „Bezugsperson“ ergänzt.
- Offen: Wissensartikel (`arbeit/artikel/*.json`) sind noch uneinheitlich – grob 60–80 Stellen
  mit rein männlicher Form (Schätzung aus der Suche oben, noch nicht einzeln geprüft).
