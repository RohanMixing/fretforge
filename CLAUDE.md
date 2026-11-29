# FretForge

Griffbrett-Trainer für Gitarre. Man lernt, wo welche Note auf dem Griffbrett liegt (Bund 0–12, Standardstimmung E A D G B E), mit einem geführten Grundlagen-Pfad für Einsteiger, Übungsmodi, Challenges, Verlauf und einem Rangsystem.

Ziel: Android-App (später iOS) mit **Capacitor**. Deshalb muss der Code komplett ohne Server laufen (statische Datei, kein Backend, keine API-Aufrufe, kein Build-Schritt nötig).

## Aufbau

Alles steckt in einer einzigen [index.html](index.html): HTML, CSS und JS, keine Abhängigkeiten, kein Framework.

- **CSS** (`<style>`, oben): Farben als Tokens auf `:root` mit `light-dark()`, `data-theme` erzwingt hell/dunkel. Viele `@media`-Regeln für schmale/niedrige Viewports (`max-height:440px` = Handy quer).
- **HTML**: Splash, dann `#app` mit den Views `#onb` (Erststart), `#home`, `#path` (Grundlagen-Übersicht), `#lesson`, `#play`, plus Sheets (Overlays) `#setSheet`, `#rankSheet`, `#testSheet`, `#histSheet`, `#endSheet`. Umschalten der Views über `go(id)` (Liste `VIEWS`).
- **JS** (ein `<script>`, in einem Block `{ … }` gekapselt), grob in dieser Reihenfolge:
  - Konstanten: `OPEN` (MIDI der leeren Saiten, Index 0 = hohe e, 5 = tiefe E), `SN`, `SH`/`FL` (Notennamen ♯/♭), `MAXF=12`
  - `S` = Einstellungen, `L()`/`applyLang()`, `nm()` (Notenname je nach Vorzeichen-Einstellung)
  - Ton: `pluck(m)` (Karplus-Strong-Saitenklang über Web Audio), `beep()`
  - Griffbrett: `drawBoard()`, `shade()`, `dot()`, `drawKeys()` (Notentasten beim Benennen)
  - Runde: `newRound()`, `begin()` (3-2-1-Countdown), `candidates()`/`pick()` (gewichtete Auswahl, schwache Noten öfter), `next()`, `tick()`, `adapt()`, `grade()`, `finish()` (Ergebnis-Sheet mit Auswertung)
  - Einstellungen, Verlauf (`saveRound`, `renderHist`, `renderDay`, `lineChart` als eigenes SVG)
  - Rang & Einstufungstest
  - Erststart & Grundlagen-Pfad (`STEPS`, `SUBS`, `EXPL`, `makeQuiz`, Lektions-Logik)
  - Startseite (`renderToday`, `showHome`, `startMode`) und Init ganz unten

## Modi

- **Finden** (`mode:'find'`): Eine Note wird angesagt, die Zielsaite ist markiert, man tippt den Bund.
- **Benennen** (`mode:'name'`): Eine Position blinkt, man tippt den Notennamen auf den Tasten.
- **Challenge** (`S.cm`, gilt für beide Modi):
  - `off`: freies Üben, Rundenlänge 20/50/100/endlos.
  - `points` (Punkte-Challenge mit **adaptivem Tempo**): Punktwert halbiert sich alle `LIM` Sekunden, wird aber nie 0. `adapt()` macht `LIM` nach richtigen Antworten knapper (min. `MINLIM` 1,2 s) und nach Fehlern großzügiger (max. Start-Tempo). Jede 5er-Serie erhöht den Multiplikator (max. ×5). Highscore pro Modus und Rundenlänge.
  - `survival`: **3 Leben**, **feste Levels**: Start 6 s pro Note, alle 10 Noten 10 % schneller, minimal 1 s (`SURV_*`, `survLim()`). Falsch oder zu langsam kostet ein Leben. Start-Tempo und Rundenlänge gelten nicht.
- **Grundlagen-Pfad** (6 Schritte, Teilschritte 4a–4g, 5a–5f, 6a–6e): Wer beim Erststart „neu“ wählt, hat Finden/Benennen/Rang gesperrt, bis der Pfad fertig ist (oder übersprungen wird).

## Rangsystem

- Stufen **Kupfer, Bronze, Eisen, Stahl, Damast**, je 3 Divisionen (I–III) = 15 Divisionen à 100 Rating-Punkte (0–1499), `TIERS`, `DIVS`, `DSZ`.
- **Einstufungstest**: 18 Noten Finden + 18 Noten Benennen, alle Saiten, Bund 0–12, einmal pro Tag. Eigene Einstellungen werden für den Test gesichert und danach wiederhergestellt (`TEST.saved`). Bei Wiederholung zählt der Test 70 %, der alte Rang 30 %.
- Wertung `perfOf()`: `Genauigkeit^3.5 × Tempofaktor` (Ø-Zeit richtiger Antworten: ≤1 s = 1, linear bis 0,55 bei 5 s).
- **Rating aus gewerteten Runden**: Runden mit mindestens 4 Saiten, 8 Bünden und 10 Noten verschieben das Rating um 15 % der Differenz zur Rundenleistung (max. ±60).
- **Puffer gegen Hin-und-her** (`HYST=30`): Aufstieg sofort, Abstieg erst, wenn das Rating 30 Punkte unter die Divisionsgrenze fällt.
- **Pause nach 14 Tagen** (`HOLD_DAYS`) ohne gewertete Runde: Rang „pausiert“, Runden zählen erst nach einem neuen Test wieder.
- `RK_VER`: bei Änderung der Wertungsformel hochzählen, alte Ränge werden dann als `legacy` markiert und brauchen einen neuen Test.

## Datenspeicherung

Nur `localStorage`, alle Zugriffe in try/catch (`load()`/`store()`). Schlüssel:

| Schlüssel | Inhalt |
|---|---|
| `gbt-set` | Einstellungen `S` (Sprache, Modus, Saiten, Bünde, Vorzeichen, Challenge, …) |
| `gbt-stats` | Trefferstatistik pro `"saite:pitchclass"` als `[richtig, falsch]`, steuert die Gewichtung in `pick()` |
| `gbt-hist` | Liste gespielter Runden (max. 3000) für den Verlauf |
| `gbt-last-find` / `gbt-last-name` | Werte der letzten Runde für den Vergleich |
| `gbt-hs-<mode>-survival`, `gbt-hs-<mode>-points-<len>` | Highscores |
| `gbt-rank` | Rang-Zustand `RK` inkl. Rating-Verlauf |
| `gbt-path` | Fortschritt im Grundlagen-Pfad |

Beim Ändern von gespeicherten Strukturen an bestehende Daten denken (Migration wie bei `S.cm`/`RK_VER`). „Alle Daten löschen“ muss neue Schlüssel mit aufnehmen.

## Sprache (Deutsch/Englisch)

- In JS: `L(de, en)` für jeden sichtbaren Text.
- Im HTML: deutscher Text als Inhalt, englischer in `data-en="…"`; `applyLang()` tauscht um.
- **Neue Texte immer in beiden Sprachen.**
- **Notennamen sind in beiden Sprachen englisch**: B statt H (`S.h` ist fest `false`). Das H taucht nur bewusst in Lerntexten auf (Merksatz, Stolperstein-Quiz).
- Zahlenformat über `dec()`/`sec()` (Komma auf Deutsch), Datum über `LOC()`.

## Layout

**Querformat am Handy ist der Hauptfall** (Griffbrett braucht Breite). Änderungen immer auch bei niedriger Höhe (`max-height:440px`) prüfen; Hochformat und Desktop müssen weiter funktionieren. Linkshänder-Modus spiegelt das Griffbrett (`direction:rtl`).

## Capacitor / offline

- Keine Server-Abhängigkeit einbauen. Alles muss aus der lokalen Datei laufen.
- Aktuell werden die Schriften (Archivo Narrow, Inter) von Google Fonts geladen. Für die App lokal einbinden, sonst fehlen sie offline.
- Web Audio braucht eine Nutzergeste, bevor der `AudioContext` läuft (ist bereits so gelöst: erst beim ersten Tippen).

## Geplant

- **Tonerkennung übers Mikrofon**: Note auf der echten Gitarre spielen statt tippen.
- **Eingebauter Tuner**.
- Beide sollen **dieselbe Pitch-Detection** nutzen (ein gemeinsames Modul über `getUserMedia` + AudioWorklet/`AnalyserNode`). Für Capacitor wird die Mikrofon-Berechtigung nötig (Android `RECORD_AUDIO`, iOS `NSMicrophoneUsageDescription`).

### Vorgaben für die Pitch-Detection

| Bereich | Vorgabe | Warum |
|---|---|---|
| Signalverarbeitung | Browser: `echoCancellation`, `noiseSuppression`, `autoGainControl` auf `false`. Android-App: unbearbeitete Audioquelle (`UNPROCESSED`, sonst `VOICE_RECOGNITION`), nie die Telefonie-Quelle | Sprach-Processing drückt gehaltene Töne weg oder lässt sie pumpen |
| Verfahren | McLeod (MPM) oder YIN, für JS die Bibliothek „pitchy“; keine reine FFT-Spitze | findet den Grundton auch, wenn das Mikro 82 Hz kaum hört, keine Oktavfehler |
| Frequenzgang/EQ | keine Korrektur pro Gerät | Tonhöhe hängt an der Periode, nicht am Pegel |
| Messfenster | 2.048–4.096 Samples bei 48 kHz (ca. 40–85 ms); für Bass später größer | tiefes E braucht mehrere Perioden |
| Anschlag | erste ca. 100 ms nach dem Einschwingen ignorieren | gezupfte Saiten sind beim Anschlag kurz zu hoch |
| Stabilität | Noise Gate, Mindest-Sicherheit (clarity) vor jeder Anzeige, Median über mehrere Messungen | keine springende Nadel, keine Fehlauslöser |
| Kammerton | einstellbar, Standard 440 Hz (auch 442, 432) | Bands und Aufnahmen weichen ab |
| Stimmungen | Standard zuerst, später Drop D und weitere | häufigste Abweichungen |

„pitchy“ ist die einzige vorgesehene Abhängigkeit. Sie muss lokal im Projekt liegen (kein CDN), damit die App offline läuft.
