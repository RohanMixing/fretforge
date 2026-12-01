# FretForge

Griffbrett-Trainer für Gitarre. Man lernt, wo welche Note auf dem Griffbrett liegt (Bund 0–12, Standardstimmung E A D G B E), mit einem geführten Grundlagen-Pfad für Einsteiger, Übungsmodi, Challenges, Verlauf und einem Rangsystem.

Ziel: Android-App (später iOS) mit **Capacitor**. Deshalb muss der Code komplett ohne Server laufen (statische Datei, kein Backend, keine API-Aufrufe, kein Build-Schritt nötig).

## Aufbau

Kein Framework, keine Abhängigkeiten, kein Build für die Web-App. Die Web-Dateien liegen in `www/` (das ist Capacitors `webDir`):

| Datei | Aufgabe | kennt |
|---|---|---|
| [www/index.html](www/index.html) | App: HTML, CSS, UI und Spiellogik | beide Module |
| [www/audioInput.js](www/audioInput.js) | **nur** Mikrofon-Zugriff (`getUserMedia`, Fehlercodes), global `FFAudioInput` | nichts |
| [www/pitch.js](www/pitch.js) | **nur** Pitch-Detection (MPM, Gate, Anschlag, Median), global `FFPitch` | nichts (bekommt einen AudioNode) |

Die Module sind **klassische Scripts mit globalem Namespace, keine ES-Module**: `<script src>` funktioniert auch beim direkten Öffnen per `file://` (ES-Module nicht) und in der Capacitor-WebView. Sie werden vor dem Haupt-Script geladen. Trennung einhalten: Mikrofon-Code nur in `audioInput.js`, Erkennung nur in `pitch.js`, Texte/DOM nur in `index.html`.

Lokal testen: `.claude/launch.json` startet `python -m http.server 8765 --directory www`. Auf `localhost` ist `getUserMedia` verfügbar, ohne Mikrofon lässt es sich mit einem Oszillator über `MediaStreamDestination` vortäuschen. `FFPitch.mpm(buffer, sampleRate)` ist eine reine Funktion und direkt mit synthetischen Signalen testbar.

Aufbau von index.html:

- **CSS** (`<style>`, oben): Farben als Tokens auf `:root` mit `light-dark()`, `data-theme` erzwingt hell/dunkel. Viele `@media`-Regeln für schmale/niedrige Viewports (`max-height:440px` = Handy quer).
- **HTML**: Splash, dann `#app` mit den Views `#onb` (Erststart), `#home`, `#path` (Grundlagen-Übersicht), `#lesson`, `#play`, `#tuner`, plus Sheets (Overlays) `#setSheet`, `#rankSheet`, `#testSheet`, `#histSheet`, `#endSheet`. Umschalten der Views über `go(id)` (Liste `VIEWS`).
- **JS** (ein `<script>`, in einem Block `{ … }` gekapselt), grob in dieser Reihenfolge:
  - Konstanten: `OPEN` (MIDI der leeren Saiten, Index 0 = hohe e, 5 = tiefe E), `SN`, `SH`/`FL` (Notennamen ♯/♭), `MAXF=12`
  - `S` = Einstellungen, `L()`/`applyLang()`, `nm()` (Notenname je nach Vorzeichen-Einstellung)
  - Ton: `pluck(m)` (Karplus-Strong-Saitenklang über Web Audio), `beep()`
  - Griffbrett: `drawBoard()`, `shade()`, `dot()`, `drawKeys()` (Notentasten beim Benennen)
  - Runde: `newRound()`, `begin()` (3-2-1-Countdown), `candidates()`/`pick()` (gewichtete Auswahl, schwache Noten öfter), `next()`, `tick()`, `adapt()`, `grade()`, `finish()` (Ergebnis-Sheet mit Auswertung)
  - Einstellungen, Verlauf (`saveRound`, `renderHist`, `renderDay`, `lineChart` als eigenes SVG)
  - Rang & Einstufungstest
  - Erststart & Grundlagen-Pfad (`STEPS`, `SUBS`, `EXPL`, `makeQuiz`, Lektions-Logik)
  - `PITCH`: dünne Verbindung `FFAudioInput` → `FFPitch` (legt den gemeinsamen `AudioContext` `ac` synchron in der Nutzergeste an)
  - Stimmgerät (`TUNINGS`, `openTuner`, `onTunerPitch`, `tunerStart/Stop`)
  - Startseite (`renderToday`, `showHome`, `startMode`) und Init ganz unten

## Modi

- **Finden** (`mode:'find'`): Eine Note wird angesagt, die Zielsaite ist markiert, man tippt den Bund.
- **Benennen** (`mode:'name'`): Eine Position blinkt, man tippt den Notennamen auf den Tasten.
- **Auf der Gitarre spielen / Play on guitar** (`mode:'play'`, Details unten unter „Modus: Auf der Gitarre spielen“): Die App zeigt eine Note samt Position, man spielt sie auf der echten Gitarre, die Pitch-Detection bewertet.
- **Challenge** (`S.cm`, gilt für alle drei Modi):
  - `off`: freies Üben, Rundenlänge 20/50/100/endlos.
  - `points` (Punkte-Challenge mit **adaptivem Tempo**): Punktwert halbiert sich alle `LIM` Sekunden, wird aber nie 0. `adapt()` macht `LIM` nach richtigen Antworten knapper (min. `MINLIM` 1,2 s) und nach Fehlern großzügiger (max. Start-Tempo). Jede 5er-Serie erhöht den Multiplikator (max. ×5). Highscore pro Modus und Rundenlänge.
  - `survival`: **3 Leben**, **feste Levels**: Start 6 s pro Note, alle 10 Noten 10 % schneller, minimal 1 s (`SURV_*`, `survLim()`). Falsch oder zu langsam kostet ein Leben. Start-Tempo und Rundenlänge gelten nicht.
- **Sitzung beenden** (Startseite oben rechts, eigene Zeile `.homebar` über dem Raster): zweimal tippen (erstes Tippen färbt rot, setzt sich nach 4 s zurück). In der App `Capacitor.Plugins.App.exitApp()` aus `@capacitor/app`, kein JS-Import nötig. Im Browser erst `window.close()`, und wenn der Tab offen bleibt (der Normalfall), der Bildschirm `#ended` mit „Weiter üben“.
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
| `gbt-set` | Einstellungen `S` (Sprache, Modus, Saiten, Bünde, Vorzeichen, Challenge, Kammerton `a4`, Stimmung `tuning`, Pause nach Antwort `ppause`, …) |
| `gbt-stats` | Trefferstatistik pro `"saite:pitchclass"` als `[richtig, falsch]`, steuert die Gewichtung in `pick()` |
| `gbt-hist` | Liste gespielter Runden (max. 3000) für den Verlauf |
| `gbt-last-find` / `gbt-last-name` / `gbt-last-play` | Werte der letzten Runde für den Vergleich |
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

## Capacitor / Android

Capacitor 8 ist eingerichtet: [capacitor.config.json](capacitor.config.json) (`appId` `com.rohanmixing.fretforge`, `webDir: "www"`), natives Projekt in `android/`. Plugins: `@capacitor/app` (App beenden). Plugins im Code über `window.Capacitor.Plugins.<Name>` ansprechen (es gibt keinen Bundler) und immer einen Browser-Fallback vorsehen (`Capacitor.isNativePlatform()`). `node_modules/` und Build-Ausgaben sind nicht im Repo.

**Voraussetzungen (Windows):** Node (`C:\Program Files\nodejs`), Android SDK (`%LOCALAPPDATA%\Android\Sdk`), **JDK 21** (`C:\Program Files\Microsoft\jdk-21.0.13.103-hotspot`). Das Java 25 aus Android Studio funktioniert **nicht**: Gradle 8.14 bricht mit „Unsupported class file major version 69“ ab. JDK 21 nur per `JAVA_HOME` für den Build setzen, nicht in `gradle.properties` (Pfad ist rechnerabhängig).

**Bauen und aufs Handy** (USB-Debugging an, Gerät in `adb devices` als `device`):

```powershell
$env:JAVA_HOME = "C:\Program Files\Microsoft\jdk-21.0.13.103-hotspot"
npx cap sync android                       # www/ -> android/app/src/main/assets/public
cd android; .\gradlew.bat assembleDebug; cd ..
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install -r android\app\build\outputs\apk\debug\app-debug.apk
```

**App-Icon** = das Logo aus der App (Griffbrett mit glühendem Punkt, SVG in `www/index.html`). Adaptive Icon (Android 8+): Vektor in `android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml` auf Farbe `#17120F` (`values/ic_launcher_background.xml`). PNGs für Android 7 (`mipmap-*/ic_launcher*.png`) erzeugt [tools/make-icons.ps1](tools/make-icons.ps1): `.\tools\make-icons.ps1 -Res android\app\src\main\res`. Bei Logo-Änderungen alle drei Stellen anpassen.

Nach jeder Änderung in `www/` erst `npx cap sync android`, sonst enthält die App den alten Stand. Getestet auf Samsung Galaxy S24+ (SM-S926U1).

Regeln:

- Keine Server-Abhängigkeit einbauen. Alles muss aus lokalen Dateien laufen, relative Pfade (`audioInput.js`, nicht `/audioInput.js`).
- Die Schriften (Archivo Narrow, Inter) kommen noch von Google Fonts. Ohne Internet fällt die App auf Systemschriften zurück. Für echtes Offline lokal nach `www/fonts/` legen.
- **Mikrofon auf Android**: `AndroidManifest.xml` hat `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS` und `android.hardware.microphone` (nicht Pflicht). Capacitor reicht die Berechtigungsanfrage der WebView an Android weiter, der Dialog kommt beim ersten Öffnen des Stimmgeräts. iOS später: `NSMicrophoneUsageDescription` in `Info.plist`.
- **Audioquelle**: Die WebView wählt die Android-Quelle selbst. Für `UNPROCESSED` (sonst `VOICE_RECOGNITION`) braucht es später ein natives Plugin. Das wird **nur in `audioInput.js`** eingehängt, Schnittstelle `start(ctx)`/`stop()` bleibt gleich. `FFAudioInput.settings()` zeigt, was tatsächlich eingestellt wurde.
- Der `AudioContext` muss in einer Nutzergeste angelegt bzw. fortgesetzt werden, **synchron vor dem ersten `await`**, sonst bleibt `resume()` hängen. Nie auf `resume()` warten.
- Beim Verlassen des Tuners und wenn die App in den Hintergrund geht (`visibilitychange`), wird das Mikrofon geschlossen. Das gilt auch für spätere Mikrofon-Funktionen (Android zeigt sonst dauerhaft den Mikrofon-Hinweis).

## Stimmgerät und Tonerkennung

- **Stimmgerät** (`#tuner`, Button „Stimmgerät“ auf der Startseite, auch während des Grundlagen-Pfads erreichbar): Auto-Modus wählt die nächstliegende Saite der Stimmung, Antippen einer Saite legt sie fest und spielt den Referenzton im eingestellten Kammerton. Nadel ±50 Cent, grün bei ±5 Cent (`IN_TUNE`), darüber „x Halbtöne zu tief/hoch“. Kammerton 432/440/442 im Tuner und in den Einstellungen. Stimmungen in `TUNINGS` (bisher nur Standard).
- **Tonerkennung übers Mikrofon**: als eigener Modus, siehe nächster Abschnitt. „Gitarre stimmen“ im Spielmodus öffnet das Stimmgerät, „Zurück“ führt dann wieder in den Spielmodus (`tnFromPlay`).

## Modus: Auf der Gitarre spielen

Vorgaben:

- **Ablauf**: Die App zeigt eine Note und die Saite, auf der sie gespielt werden soll. Man zupft sie auf der echten Gitarre, die Pitch-Engine bewertet.
- **Griffbrett während der Aufgabe ausgeblendet**. Genau in dessen Fläche steht stattdessen **eine Zeile**: links die Zielnote **sehr groß**, rechts daneben senkrecht zentriert kleiner die Saite, z. B. „A♯ | G string (3rd)“ / „A♯ | G-Saite (3.)“. Kein Platzhaltertext. Bestehende App-Farben.
  - Das ♯/♭ gehört zur großen Note und darf **nie abgeschnitten** werden. Die Note zeigt immer nur **einen** Namen (nie „G♯/A♭“).
  - Größe so, dass der **breiteste Fall** (z. B. „G♯“ plus das längste Saiten-Label in DE und EN) im Quer- **und** Hochformat immer passt. Wird es im Hochformat zu eng, wird das **Label** verkleinert, nicht die Note.
  - Ablauf in dieser Fläche:
  - Nach der Antwort zuerst ein grüner (richtig) bzw. roter (falsch) Flash in der Fläche.
  - Dann ersetzt das Griffbrett die Note und zeigt das Ergebnis: richtige Position grün; bei falsch zusätzlich die gespielte rot (angenommen, auf der vorgegebenen Saite), dazu z. B. „Du hast G♯ gespielt – 1 Bund zu tief“.
  - Nach der Pause wechselt die Fläche wieder auf die nächste große Note.
  - Muss im Querformat (Hauptfall) und im Hochformat funktionieren.
- **Nachklingen darf nicht als neue Note zählen**:
  - Nach jedem Ergebnis eine Pause (Standard 0,8 s, in den Einstellungen 0,3–2 s), in der die Erkennung komplett ignoriert wird.
  - Danach zählt nur ein **neuer Anschlag** (plötzlicher Pegelanstieg). Ein abklingender Ton ohne neuen Anschlag wird nie gewertet.
  - Noise Gate mit Hysterese (öffnet lauter, als es schließt).
  - Eine Note zählt erst, wenn die Tonhöhe ca. **150 ms stabil** ist (nach den ~100 ms Anschlag).
  - Während der Pause dezent zeigen, dass nicht zugehört wird (Mikro-Symbol grau), danach „bereit“.
- **Bewertung**: Notenname **und Oktave** müssen stimmen, Toleranz **±30 Cent** (bezogen auf den eingestellten Kammerton `S.a4`).
- **Anschlag**: die ersten ca. **100 ms** nach dem Anschlag ignorieren (macht `pitch.js` bereits, `attack:100`).
- **Saite ist nicht erkennbar**: Aus der Tonhöhe allein lässt sich nicht sagen, auf welcher Saite gespielt wurde (z. B. klingt A3 auf Saite 5/Bund 12 gleich wie auf Saite 4/Bund 7). Deshalb wird die **Saite immer vorgegeben**, und für die Rückmeldung wird angenommen, dass auf ihr gespielt wurde. Gleiche Note in gleicher Oktave an anderer Stelle zählt zwangsläufig als richtig.
- **Dieselbe Pitch-Engine wie das Stimmgerät**: `audioInput.js` + `pitch.js` über `PITCH.start()`. Keine zweite Erkennung bauen.
- **Muss in der Android-App (Capacitor) laufen**: Mikrofon-Berechtigung, `AudioContext` in der Nutzergeste, Mikrofon zu beim Verlassen und im Hintergrund (Regeln oben unter „Capacitor / Android“).
- Texte zweisprachig, Notennamen englisch (B statt H), Querformat am Handy ist der Hauptfall.

Umsetzung (`www/index.html`, Abschnitt „Auf der Gitarre spielen: Mikrofon und Bewertung“):

- **Frage**: wie Finden „Note auf Saite“ (`candidates()` fasst pro Saite gleiche Noten zusammen), gewichtet nach `gbt-stats`. Klasse `.ask` auf `#play` blendet `#board`/`#nums` aus (`visibility:hidden`, Platz bleibt) und zeigt an derselben Stelle `#plBig` (absolut über Bundzahlen + Griffbrett, `var(--panel)`/`var(--line)`): Flex-Zeile `#plBigN` (Notenname, `bigName()`: ♯-Name, bei Einstellung „♭“ der ♭-Name, auch bei „♯/♭“ nur ein Name) | `#plBigS` (Saite, `strLabel()`, Trennlinie `border-left`). Größen setzt **`fitBig()`** als CSS-Variablen `--nf` (Note), `--lf` (Label), `--g` (Abstand): Es misst mit den echten Schriften (unsichtbare Messhilfe `.plmeas`, 100 px) die breiteste aller Noten (`SH`+`FL`) und das längste Label aller Saiten in DE und EN und rechnet daraus die Größen für die Fläche, unabhängig von der aktuellen Aufgabe. Note will 78 % der Höhe; reicht die Breite nicht, schrumpft zuerst das Label (bis 11 px), erst dann die Note. Neu berechnet bei jeder Frage, per `ResizeObserver` (Drehen) und nach `document.fonts.ready` (Webfonts ändern die Breiten). Gemessen: Querformat 812×375 → Note 147 px (77 % der Höhe), Label 25 px; Hochformat 375×812 → Note 195 px, Label 11 px, breitester Fall mit 16 px Rand auf beiden Seiten. Oben im `.prompt` ist `#q` dabei ausgeblendet, `#sub` zeigt „Spiel diese Note auf der angegebenen Saite“.
- **Bund 0 und 12**: haben auf derselben Saite denselben Namen. `Q.alts` = alle Bünde der Note auf der Saite im Bundbereich; richtig ist die Oktave einer davon (die dem Gehörten nächste).
- **Bewertung** in `onPlayPitch()`: nur Messungen mit `p.stable` (150 ms stabil) eines Anschlags, der **nach `listenAt`** begann (`p.at >= listenAt`), und nur, wenn `listenAt` vorbei ist. Richtig, wenn `|Abweichung| ≤ PLAY_TOL` (30 Cent). Ein Anschlag = eine Antwort.
- **Rückmeldung** in `grade()`: `#plBig` bekommt `.flash-ok`/`.flash-bad` (Fläche grün/rot getönt, Note grün/rot), nach `PLAY_FLASH` (450 ms) wird `.ask` entfernt und das Griffbrett mit dem Ergebnis ersetzt die Note (`revealT`). `#q` zeigt dann oben den Notennamen grün/rot, `#sub` die Rückmeldung. Richtige Position grüner Punkt, gespielte roter Punkt auf derselben Saite (Bund = richtiger Bund + Halbtonabstand, nur wenn 0–12). Texte: „Du hast G♯ gespielt – 1 Bund zu tief“, „– eine Oktave zu tief“, gleiche Note außerhalb der Toleranz: „Richtige Note, aber 38 Cent zu hoch – Gitarre stimmen?“. Die nächste Note kommt nach `max(Pause, Flash + 0,7 s richtig bzw. 1,6 s falsch)`, also frühestens nach der Pause; dann ist sofort „bereit“.
- **Pause nach jedem Ergebnis** (`startPause()`): `listenAt = jetzt + S.ppause` (Einstellungen „Pause nach Antwort (Gitarre)“, Schieberegler `#ppause`, 0,3–2 s, Standard 0,8). Mikro-Anzeige `#plMic`: „Pause“ (grau, auch solange das Ergebnis oder der Countdown läuft, `micState()`) → „bereit“ (grün, sobald die nächste Note steht) → Punkt orange, wenn Ton anliegt. Beim Erscheinen der Frage wird `listenAt` mindestens auf „jetzt“ gesetzt, damit nichts zählt, was vorher angeschlagen wurde.
- **Antwortzeit** = Zeitpunkt des Anschlags (`p.at`), nicht der Erkennung (die braucht ca. 0,35 s: 100 ms Anschlag + 150 ms stabil + Messraster). `t0 = listenAt`: die Zeit läuft erst nach der Pause.
- **Keine App-Töne** in diesem Modus (kein `pluck()` beim Antippen oder Auflösen), sonst hört das Mikrofon sie.
- **Challenges**: Punkte wie gehabt (Zeit ab Anschlag). Survival: Timer startet nach der Pause; es zählt der Anschlag vor Ablauf; kam einer (`PITCH.lastOnset >= listenAt`), wartet der Timer bis `PLAY_LAT` (0,8 s) auf die Erkennung. Anschlag nach Ablauf = „Zeit abgelaufen“. Survival-Minimum 2 s statt 1 s (`SURV_MIN_PLAY`).
- **Rang**: Spielen-Runden zählen nicht (`rankFromRound()`), der Rang misst Tipp-Tempo.
- **Mikrofon**: `playActive` + `playMicStart()`/`playMicStop()`. Start beim Antippen (Karte, Tab, „Nochmal“ über `newRound()`), Stopp bei Menü, Tab-Wechsel, Test, Hintergrund. Fehler mit „Nochmal“ in `#plMsg`.
- **Startseite Handy quer**: Finden | Benennen nebeneinander, Spielen darunter (`.modes`), damit alles ohne Scrollen passt.
- Verlauf: `m:'play'`, Filter „Spielen“. Speicher: `gbt-last-play`, `gbt-hs-play-*`. „Alle Daten löschen“ entfernt alle `gbt-hs-*` und `gbt-last-*`.

Pitch-Engine-Details, die dafür nötig waren (`pitch.js`):

- Jede Messung trägt `pluck` (laufende Anschlagsnummer), `at` (Zeit des Anschlags) und `stable`. Neuer Anschlag **nur** durch Pegelsprung ×1,8 über die **letzten 21 ms** (`onsetWin`), nicht über das ganze 85-ms-Fenster, sonst geht ein neuer Anschlag unter, solange die alte Saite noch klingt. Ein Tonhöhensprung > 50 Cent ohne Pegelsprung ist **kein** Anschlag (ein abklingender Ton darf nie gewertet werden); er setzt nur Median und Stabilität zurück, damit das Stimmgerät schnell nachzieht.
- `stable`: Tonhöhe seit mind. 150 ms (`stable`) innerhalb ±35 Cent (`stableTol`). Bewertungen nutzen nur stabile Messungen, das Stimmgerät zeigt alle.
- Noise Gate mit Hysterese: öffnet ab RMS .008 (`gateOpen`, ca. −42 dBFS), schließt erst unter .004 (`gateClose`, ca. −48 dBFS).
- `attach()` liefert `plucks` und `lastOnset` (Zeit des letzten Anschlags), `PITCH` reicht beides durch.
- `PITCH.start()` ist idempotent (läuft schon/startet gerade für denselben Empfänger → nichts tun). `audioInput.js` gibt bei überholten Starts das Mikrofon sofort frei (Fehlercode `aborted`, wird ignoriert). Vorher gab es bei schnellem Doppelstart zwei Detektoren und einen offenen Stream.
- Tests mit Fake-Mikrofon: `getUserMedia` muss **jedes Mal einen neuen Stream** liefern (`createMediaStreamDestination()` pro Aufruf), weil `stop()` die Spuren beendet. Anschläge mit Gain-Hüllkurve simulieren, nicht mit Dauerton.

## Vorgaben für die Pitch-Detection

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

Umsetzung: MPM ist selbst in `pitch.js` geschrieben (ca. 40 Zeilen), statt „pitchy“ einzubinden. pitchy gibt es nur als ES-Modul mit Abhängigkeit (fft.js). Das bräuchte einen Build oder `type="module"`, und Letzteres läuft nicht per `file://`. Getestet mit synthetischen Gitarrentönen (D2 bis E5, 44,1 und 48 kHz, Grundton nur 5 % Anteil): alle auf unter 1 Cent genau, keine Oktavfehler. Wenn pitchy doch gewünscht ist, dann lokal unter `www/vendor/` (kein CDN) und nur innerhalb von `pitch.js` verwenden.
