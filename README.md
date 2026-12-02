# Bewerbungs-Tracker

Reine Frontend-Webanwendung (HTML, Bootstrap 5 per CDN, Vanilla JavaScript) zur Verwaltung von Bewerbungen auf Basis von CSV-Dateien. Kein Backend, kein Build-Tool.

<img width="1600" height="844" alt="Bewerbungs_TrackerV1_Beispiel" src="https://github.com/user-attachments/assets/52044c7b-b9eb-45aa-b30c-9dd839448a14" />

## Nutzung
1. `index.html` im Browser öffnen. Oder direkt über den Link https://artjomhen93.github.io/Bewerbungs_TrackerV1/
2. **Neue Datei** erstellt eine leere CSV-Datei, die nur die Kopfzeile enthält. Sie wird direkt mit der App verknüpft und kann sofort in der App bearbeitet werden. Man muss keine CSV mehr von Hand anlegen (nur Chrome/Edge).
3. **Neue Bewerbung** legt einen Eintrag an. In der Tabelle gibt es pro Zeile **Bearbeiten** und **Löschen** (mit Rückfrage).
4. **Öffnen** lädt eine vorhandene CSV-Datei. Die Datei wird mit der App verknüpft, und die angezeigten Daten werden durch ihren Inhalt ersetzt. Die bisher geöffnete CSV wird vorher gespeichert und geht nicht verloren:
   - Ist eine Datei verknüpft, wird sie an Ort und Stelle gespeichert (keine Kopie).
   - Ist keine Datei verknüpft (z. B. Firefox), wird einmalig `bewerbungen_sicherung.csv` heruntergeladen.
5. **Als CSV speichern** lädt die aktuellen Daten als `bewerbungen.csv` herunter (UTF-8 mit BOM, öffnet in Excel mit korrekten Umlauten).
6. **Beispieldaten** zeigt 5 zufällige, erfundene Einträge (einer pro Status). Sie werden nie gespeichert, deine echten Daten bleiben unverändert. Mit **Beenden** im Banner kehrt man zu den echten Daten zurück.
7. Suche (Unternehmen, Position, Ansprechpartner, Notizen) und Status-Filter grenzen die Tabelle ein. Oben werden die Gesamtanzahl und die Anzahl je Status angezeigt.

## Automatisches Speichern in eine CSV-Datei (Chrome/Edge)
- **Öffnen** bzw. **Datei verknüpfen** wählt eine vorhandene Datei, **Neue Datei** erstellt eine neue, leere Datei mit Kopfzeile.
- Jede Änderung (neu, bearbeiten, löschen) überschreibt danach automatisch genau diese Datei, es entstehen keine Kopien.
- Beim nächsten Öffnen der App wird die Datei wieder geladen. Die Datei ist dabei die maßgebliche Quelle. Aus Sicherheitsgründen verlangt der Browser dafür ggf. einen Klick auf **Verknüpfung aktivieren**. Dasselbe gilt für die erste Änderung nach dem Öffnen einer Datei.
- Wird die verknüpfte Datei verschoben, umbenannt oder gelöscht, wird die Verknüpfung gelöst. Die Daten im Browser bleiben erhalten, die Datei kann über **Öffnen** erneut gewählt werden.
- Unter der Kennzahlenleiste zeigt die App an, mit welcher Datei sie verknüpft ist und wann zuletzt gespeichert wurde.
- In Firefox/Safari nicht verfügbar: **Neue Datei** und **Datei verknüpfen** sind dort ausgeblendet, **Öffnen** liest die CSV nur einmalig ein. Die Daten bleiben im Browser, **Als CSV speichern** lädt eine Sicherung herunter.

## Datenschutz
Alle Daten liegen ausschließlich im `localStorage` des eigenen Browsers (und in der verknüpften CSV-Datei, falls vorhanden). Es wird nichts an einen Server gesendet. Jeder Nutzer sieht nur seine eigenen Daten. Regelmäßig exportieren, da das Löschen der Browserdaten auch die im Browser gespeicherten Bewerbungen entfernt.

## CSV-Format
- Trennzeichen `;`, Encoding UTF-8 (Export mit BOM)
- Die erste Zeile ist die Kopfzeile und muss genau so lauten (Reihenfolge und Anzahl müssen stimmen, sonst Fehlermeldung):
  `id;unternehmen;position;status;datum_beworben;letztes_update;arbeitsmodell;ansprechpartner;notizen`
- Eine komplett leere Datei wird als leere Liste geöffnet.
- Datum: `YYYY-MM-DD`
- Unvollständige Datensätze sind erlaubt (leere Felder, fehlende Spalten am Zeilenende). Mehr als 9 Spalten in einer Zeile führen zu einer Fehlermeldung. Ungültiger oder leerer Status wird zu `Entwurf` (Groß-/Kleinschreibung egal), ungültige Datumsangaben werden geleert.
- Sortierung: nach `datum_beworben`, neueste zuerst (ohne Datum zuletzt). Die `id` wird dabei immer neu vergeben, und zwar von unten nach oben: Die älteste Bewerbung (unterste Zeile) bekommt `1`, die neueste (oberste Zeile) die höchste Nummer. So steht z. B. die 50. Bewerbung nach 49 vorhandenen ganz oben. Werte aus der Datei werden ignoriert.
- Status: `Entwurf`, `Beworben`, `Interview`, `Angebot`, `Absage`
- Arbeitsmodell im Formular: `Remote`, `Hybrid`, `Vor Ort` oder leer. Andere Werte aus einer CSV bleiben erhalten.
- `letztes_update` wird beim Bearbeiten über die App automatisch auf das heutige Datum gesetzt.
- Im Formular sind Unternehmen, Position und Status Pflichtfelder (in der CSV dürfen sie leer sein).
- Felder mit `;`, `"` oder Zeilenumbrüchen stehen in Anführungszeichen, `"` wird als `""` geschrieben.

