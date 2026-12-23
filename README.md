# Konstantins Boot-Rennen

Boots-Rennen auf dem Fluss als Web-App für iPhone und iPad. Am Ufer prallst du ab.

## Spielen

Die GitHub-Pages-Adresse in Safari öffnen. Optional über Teilen → „Zum Home-Bildschirm“ hinzufügen.

Lokal am Computer:

```
cd konstantins-car-world
python3 -m http.server 8000
```

Dann `http://localhost:8000` öffnen. Tastatur: Pfeiltasten oder WASD, Leertaste oder E für Item, Esc oder P für Pause.

## Steuerung

- Linke Bildschirmhälfte: wischen zum Lenken
- Gas (grün) und Bremse (rot) rechts unten
- Item-Knopf (über dem Gas): benutzt das aufgesammelte Item
- Drift: Bremse halten und dabei lenken. Beim Loslassen gibt es einen kurzen Extra-Schub.
- Gelbe Pads sind Sprungschanzen
- Rosa Würfel sind Item-Boxen. Es gibt drei Items:
  - 🍄 Boost: kurzer Geschwindigkeitsschub
  - 🛡️ Schild: schützt vor der nächsten Rakete
  - 🚀 Rakete: fliegt geradeaus und bringt den nächsten Gegner zum Drehen
- ↺ startet das Rennen neu, II öffnet die Pause

## Rennen

Drei KI-Gegner fahren mit. Gewertet wird nach Runden (2 Runden), oben steht deine Platzierung. Am Ende siehst du die Ergebnisliste. Bestzeit pro Runde und Siege werden im Browser gespeichert.

## Hosting mit GitHub Pages

Settings → Pages → Source „Deploy from a branch“, Branch `main`, Ordner `/ (root)`.

## Dateien

- `index.html`: Oberfläche und Layout
- `js/main.js`: Spiellogik (Rennen, KI, Items, Strecke, Landschaft, Steuerung)
- `vendor/three.module.js`: Three.js 0.160.0 (lokal, ohne Internet-CDN)
- `manifest.webmanifest`, `icon.svg`: Home-Bildschirm-Symbol
