#!/usr/bin/env python3
"""
Holt neue Podcast-Folgen aus den offiziellen RSS-Feeds und ergänzt sie in folgen.js.

Läuft automatisch als GitHub Action (.github/workflows/folgen.yml), kann aber
auch von Hand gestartet werden:
    python3 .github/scripts/folgen_aktualisieren.py

Wichtig:
- Bestehende Folgen und ihre Nummern bleiben unverändert (Artikel verweisen darauf).
- Neue Folgen bekommen die nächste freie Nummer.
- Nur Titel, Datum, Dauer, Webseite und die offizielle MP3-Adresse kommen in folgen.js.
- Die Beschreibung jeder Folge (ohne Werbung) landet in shownotes/<podcast>.json;
  die App lädt sie erst, wenn man eine Folge öffnet.
  Nur Shownotes erneuern, ohne neue Folgen anzuhängen: --nur-shownotes
- Fällt ein Feed aus, werden die anderen trotzdem aktualisiert.
Nur Python-Standardbibliothek, damit es überall ohne Installation läuft.
"""
import email.utils
import html
import json
import os
import re
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET

FEEDS = {
    "mutti": "https://podcast91eca5.podigee.io/feed/mp3",
    "artgerecht": "https://anchor.fm/s/e6d7a140/podcast/rss",
    "gfk": "https://feeds.megaphone.fm/MMG7453093230",
    "wunschkind": "https://cdn.audiorella.com/podcasts/1755-das-gewunschteste-wunschkind/feed.rss",
    "kinderdolmetscher": "https://die-kinderdolmetscher.podigee.io/feed/mp3",
    "friedlichegeburt": "https://diefriedlichegeburt.podigee.io/feed/mp3",
}
# Diese Vorstellungstexte hat Simon von Hand freigegeben (wörtlich, aber ohne Kurs-Werbung): nicht automatisch überschreiben
FESTE_TEXTE = {"friedlichegeburt"}
ITUNES = "{http://www.itunes.com/dtds/podcast-1.0.dtd}"
CONTENT = "{http://purl.org/rss/1.0/modules/content/}"
APP = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ZIEL = os.path.join(APP, "folgen.js")
NOTIZ_ORDNER = os.path.join(APP, "shownotes")
KOPF = ("/* Automatisch erzeugt von werkzeuge/folgen_export.py – nicht von Hand bearbeiten.\n"
        " * t = Titel, d = Datum, l = Dauer, w = Webseite, a = Audio (offizielle MP3 aus dem RSS-Feed), ap = Apple-Podcasts-Link der Folge, sp = Spotify-Episoden-ID */\n")


def lies_wert(text, name):
    marke = "window." + name + " = "
    if marke not in text:
        return None
    start = text.index(marke) + len(marke)
    return json.loads(text[start:text.index(";\n", start)])


def lies_folgen_js():
    text = open(ZIEL, encoding="utf-8").read()
    return lies_wert(text, "FOLGEN"), lies_wert(text, "PODCAST_TEXTE") or {}


def schreibe_folgen_js(daten, texte):
    with open(ZIEL, "w", encoding="utf-8") as fh:
        fh.write(KOPF + "window.FOLGEN = ")
        json.dump(daten, fh, ensure_ascii=False, separators=(",", ":"))
        fh.write(";\n")
        fh.write("/* Kurzvorstellung der Podcasts, aus der offiziellen Beschreibung im RSS-Feed (ohne Werbung und Links) */\n")
        fh.write("window.PODCAST_TEXTE = ")
        json.dump(texte, fh, ensure_ascii=False, separators=(",", ":"))
        fh.write(";\n")


# Sätze mit Werbung, Links oder Aufrufen gehören nicht in die Vorstellung
WEG = re.compile(r"https?://|www\.|@|instagram|kooperation|rabatt|werbepartner|willst du mehr|folge meinem podcast|mehr infos|\+\+\+|impressum|vermarktet|produziert von", re.I)


def kurztext(roh, ziel=300, maximal=650):
    roh = html.unescape(re.sub(r"<[^>]+>", " ", roh or "")).replace("\r", "")
    teile = []
    for absatz in re.split(r"\n\s*\n", roh):
        saetze = [x.strip() for x in re.split(r"(?<=[.!?])\s+", re.sub(r"\s+", " ", absatz).strip()) if x.strip()]
        if not saetze or WEG.search(saetze[0]):
            break
        for satz in saetze:
            if WEG.search(satz):
                continue
            if teile and len(" ".join(teile + [satz])) > maximal:
                return " ".join(teile)
            teile.append(satz)
        if len(" ".join(teile)) >= ziel:
            break
    return " ".join(teile)


# Absätze mit Werbung, Rabatten oder Plattform-Hinweisen gehören nicht in die Shownotes
WERBUNG = re.compile(
    r"rabatt|gutschein|code\b|codes\b|werbepartner|werbung|anzeige|sponsor|unterstützt von|präsentiert von|"
    r"in kooperation|kooperationspartner|affiliate|provision|nordvpn|saily|linktr\.ee|"
    r"ad choices|acast|hosted on|podigee|megaphone|privacy policy|datenschutz|impressum|vermarktet|"
    r"steady|patreon|abonnier|bewerte uns|bewertung|sterne|newsletter|\+\+\+|%\s*(off|rabatt)|"
    r"audiomarktplatz|koro\b|snack|online-shop|werbefrei|early.access|alle alten folgen|club\b|"
    r"rauhn|kurs\b|anmeldung|jetzt kaufen|shop\b",
    re.I)
LINK = re.compile(r"(https?://[^\s<>\"')\]]+|www\.[^\s<>\"')\]]+)", re.I)


def ohne_tracking(url):
    """Werbe-Kennungen (utm_, igsh, mtm_ …) aus einer Adresse entfernen."""
    if "?" not in url:
        return url
    basis, _, query = url.partition("?")
    rest = [x for x in query.split("&") if x and not re.match(r"(utm_|mtm_|igsh|fbclid|gclid|si=|ref=)", x, re.I)]
    return basis + ("?" + "&".join(rest) if rest else "")


def shownotes(roh, maximal=2400):
    """Beschreibung einer Folge als schlichter Text mit Absätzen, ohne Werbung. Links bleiben als Adresse stehen."""
    roh = roh or ""
    # Links: sichtbaren Text und Adresse behalten, wenn sie sich unterscheiden
    def link_ersetzen(m):
        url, text = m.group(1).strip(), re.sub(r"<[^>]+>", "", m.group(2)).strip()
        if not text or LINK.search(text) or text.rstrip("/") in url or url.rstrip("/").endswith(text.rstrip("/")):
            return " " + url + " "
        return text + " (" + url + ")"
    roh = re.sub(r"<a\b[^>]*href=[\"']([^\"']+)[\"'][^>]*>(.*?)</a>", link_ersetzen, roh, flags=re.I | re.S)
    roh = re.sub(r"<br\s*/?>", "\n", roh, flags=re.I)
    roh = re.sub(r"</(p|div|li|h\d)>", "\n\n", roh, flags=re.I)
    roh = re.sub(r"<li[^>]*>", "• ", roh, flags=re.I)
    roh = html.unescape(re.sub(r"<[^>]+>", "", roh)).replace("\r", "").replace("\xa0", " ")
    # Ab einer Trennlinie folgt meist nur noch Werbung oder ein Steckbrief der Hosts
    roh = re.split(r"\n\s*[_\-–—=*]{3,}\s*(\n|$)", roh)[0]
    roh = LINK.sub(lambda m: ohne_tracking(m.group(1).rstrip(".,;:!?")) + m.group(1)[len(m.group(1).rstrip(".,;:!?")):], roh)
    absaetze = []
    for absatz in re.split(r"\n\s*\n", roh):
        zeilen = [re.sub(r"[ \t]+", " ", z).strip() for z in absatz.split("\n")]
        zeilen = [z for z in zeilen if z and not WERBUNG.search(z)]
        text = "\n".join(zeilen).strip()
        if not text or len(LINK.sub("", text).strip(" -–:•|/")) < 2 and not LINK.search(text):
            continue
        if absaetze and len("\n\n".join(absaetze + [text])) > maximal:
            break
        absaetze.append(text)
    return "\n\n".join(absaetze).strip()


def text_von(el, tag):
    x = el.find(tag)
    return (x.text or "").strip() if x is not None and x.text else ""


def datum_iso(pubdate):
    try:
        return email.utils.parsedate_to_datetime(pubdate).date().isoformat()
    except Exception:
        return ""


def dauer_text(roh):
    roh = (roh or "").strip()
    if not roh:
        return ""
    try:
        sek = 0
        if ":" in roh:
            for t in roh.split(":"):
                sek = sek * 60 + int(float(t))
        else:
            sek = int(float(roh))
    except ValueError:
        return ""
    return f"{sek // 3600}:{sek % 3600 // 60:02d}:{sek % 60:02d}"


def lade(url, versuche=3):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (Eli-Elternlexikon Folgen-Update)"})
    for i in range(versuche):
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                return r.read()
        except Exception:
            if i == versuche - 1:
                raise
            time.sleep(5 * (i + 1))


def lies_feed(url):
    kanal = ET.fromstring(lade(url)).find("channel")
    beschreibung = kurztext(text_von(kanal, ITUNES + "summary") or text_von(kanal, "description"))
    folgen = []
    for item in kanal.findall("item"):
        enc = item.find("enclosure")
        mp3 = enc.get("url", "").strip() if enc is not None else ""
        if not mp3.startswith("https://"):
            continue
        texte = [text_von(item, CONTENT + "encoded"), text_von(item, "description"), text_von(item, ITUNES + "summary")]
        folgen.append({
            "t": html.unescape(text_von(item, "title")),
            "d": datum_iso(text_von(item, "pubDate")),
            "l": dauer_text(text_von(item, ITUNES + "duration")),
            "w": text_von(item, "link"),
            "a": mp3,
            "notiz": shownotes(max(texte, key=len)),
        })
    folgen.sort(key=lambda f: (f["d"], f["t"]))
    return folgen, beschreibung


def schreibe_shownotes(p, daten, feed):
    """Shownotes je Podcast in shownotes/<podcast>.json, Schlüssel ist die Folgen-Nummer der App."""
    nach_schluessel = {}
    for nr, f in daten.get(p, {}).items():
        nach_schluessel[schluessel(f)] = nr
        nach_schluessel[audio_pfad(f)] = nr
    pfad = os.path.join(NOTIZ_ORDNER, p + ".json")
    try:
        notizen = json.load(open(pfad, encoding="utf-8"))
    except (OSError, ValueError):
        notizen = {}
    vorher = dict(notizen)
    for f in feed:
        nr = nach_schluessel.get(schluessel(f)) or nach_schluessel.get(audio_pfad(f))
        if nr and f.get("notiz"):
            notizen[nr] = f["notiz"]
    if notizen != vorher:
        os.makedirs(NOTIZ_ORDNER, exist_ok=True)
        notizen = dict(sorted(notizen.items(), key=lambda x: int(x[0])))
        with open(pfad, "w", encoding="utf-8") as fh:
            json.dump(notizen, fh, ensure_ascii=False, separators=(",", ":"))
            fh.write("\n")
        return True
    return False


def schluessel(f):
    """Erkennt eine Folge wieder, auch wenn sich Kleinigkeiten an der Adresse ändern."""
    return ((f.get("t") or "").strip().lower(), f.get("d") or "")


def audio_pfad(f):
    return (f.get("a") or "").split("?")[0]


def main():
    nur_notizen = "--nur-shownotes" in sys.argv
    daten, texte = lies_folgen_js()
    texte_vorher = dict(texte)
    neu_gesamt, fehler, notizen_neu = 0, [], []
    for p, url in FEEDS.items():
        try:
            feed, beschreibung = lies_feed(url)
        except Exception as e:  # ein ausgefallener Feed soll die anderen nicht blockieren
            fehler.append(f"{p}: {e}")
            print(f"{p}: Feed nicht erreichbar ({e})")
            continue
        if nur_notizen:
            if schreibe_shownotes(p, daten, feed):
                notizen_neu.append(p)
            continue
        if beschreibung and p not in FESTE_TEXTE:
            texte[p] = beschreibung
        vorhanden = daten.setdefault(p, {})
        bekannt = {schluessel(f) for f in vorhanden.values()} | {audio_pfad(f) for f in vorhanden.values()}
        naechste = max([int(n) for n in vorhanden] or [0]) + 1
        letztes_datum = max([f.get("d", "") for f in vorhanden.values()] or [""])
        neu = []
        for f in feed:
            if schluessel(f) in bekannt or audio_pfad(f) in bekannt:
                continue
            # Nur wirklich neue Folgen anhängen, keine alten, die der Feed nachträglich zeigt
            if letztes_datum and f["d"] and f["d"] < letztes_datum:
                continue
            eintrag = {k: v for k, v in f.items() if v and k != "notiz"}
            vorhanden[str(naechste)] = eintrag
            neu.append(f"Nr. {naechste}: {f['t']} ({f['d']})")
            naechste += 1
        neu_gesamt += len(neu)
        print(f"{p}: {len(neu)} neu" + ("".join("\n  + " + x for x in neu)))
        if schreibe_shownotes(p, daten, feed):
            notizen_neu.append(p)
    if notizen_neu:
        print("Shownotes aktualisiert: " + ", ".join(notizen_neu))
    if nur_notizen:
        return
    if neu_gesamt or texte != texte_vorher:
        schreibe_folgen_js(daten, texte)
        print(f"folgen.js aktualisiert: {neu_gesamt} neue Folge(n)" + (", Podcast-Texte erneuert" if texte != texte_vorher else ""))
    else:
        print("Keine neuen Folgen.")
    if len(fehler) == len(FEEDS):
        sys.exit("Alle Feeds nicht erreichbar.")


if __name__ == "__main__":
    main()
