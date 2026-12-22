# Konstantins Car World

Phase 1: spielbarer 3D-Prototyp als Web-App für iPhone und iPad.

## Starten

Auf dem iPad: die gehostete Seite in Safari öffnen. Optional über Teilen → „Zum Home-Bildschirm“ hinzufügen.

Lokal am Computer (zum Ausprobieren mit Tastatur):

```
cd konstantins-car-world
python3 -m http.server 8000
```

Dann `http://localhost:8000` öffnen. Steuerung: Pfeiltasten oder WASD, Esc oder P pausiert.

## Hosting mit GitHub Pages

1. Auf github.com ein neues **öffentliches** Repo anlegen, z. B. `konstantins-car-world`.
2. Alle Dateien dieses Ordners hochladen (per Web-Oberfläche „Upload files“ oder mit git).
3. Im Repo: Settings → Pages → Source: „Deploy from a branch“, Branch `main`, Ordner `/ (root)`.
4. Nach kurzer Zeit ist die Seite unter `https://<benutzername>.github.io/konstantins-car-world/` erreichbar.

## Steuerung

- Linke Bildschirmhälfte: wischen zum Lenken (nach rechts wischen = rechts lenken)
- Gas und Bremse rechts unten
- ↺ setzt das Auto auf die Startlinie zurück
- II öffnet die Pause

## Dateien

- `index.html`: Oberfläche und Layout
- `js/main.js`: Spiellogik, Strecke, Landschaft, Auto, Steuerung
- `vendor/three.module.js`: Three.js 0.160.0 (lokal, damit das Spiel ohne Internet-CDN läuft)
- `manifest.webmanifest`, `icon.svg`: Home-Bildschirm-Symbol
