'use strict';

/* ===== a) Konstanten ===== */
const COLUMNS = ['id', 'unternehmen', 'position', 'status', 'datum_beworben',
  'letztes_update', 'arbeitsmodell', 'ansprechpartner', 'notizen'];
const STATUS = ['Entwurf', 'Beworben', 'Interview', 'Angebot', 'Absage'];
const BADGES = {
  Entwurf: 'secondary', Beworben: 'primary', Interview: 'info',
  Angebot: 'success', Absage: 'danger'
};
const STORAGE_KEY = 'bewerbungs_tracker_daten_v1';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ARBEITSMODELLE = ['Remote', 'Hybrid', 'Vor Ort'];

/* ===== b) CSV-Parser und -Serializer ===== */

// Zerlegt CSV-Text in Zeilen/Felder (Anführungszeichen, "" und Zeilenumbrüche in Feldern)
function parseCsv(text) {
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1); // BOM entfernen
  const rows = [];
  let row = [], field = '', inQuotes = false, wasQuoted = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"' && field === '' && !wasQuoted) {
      inQuotes = true; wasQuoted = true;
    } else if (c === ';') {
      row.push(field); field = ''; wasQuoted = false;
    } else if (c === '\r' || c === '\n') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = ''; wasQuoted = false;
      rows.push(row); row = [];
    } else field += c;
  }
  if (inQuotes) throw new Error('Die CSV-Datei ist beschädigt: ein Anführungszeichen wurde nicht geschlossen.');
  if (field !== '' || wasQuoted || row.length) { row.push(field); rows.push(row); }
  // komplett leere Zeilen ignorieren
  return rows.filter(r => !(r.length === 1 && r[0].trim() === ''));
}

// Wandelt CSV-Text in Objekte um und validiert Header und Zeilen
function csvToRecords(text) {
  const rows = parseCsv(text);
  if (rows.length === 0) throw new Error('Die Datei ist leer.');
  const header = rows[0].map(h => h.trim());
  if (header.length !== COLUMNS.length || !COLUMNS.every((c, i) => c === header[i])) {
    throw new Error('Ungültiger Header. Erwartet wird: ' + COLUMNS.join(';'));
  }
  const records = [];
  const ids = new Set();
  rows.slice(1).forEach((r, idx) => {
    const zeile = idx + 2;
    if (r.length > COLUMNS.length) {
      throw new Error(`Zeile ${zeile}: Höchstens ${COLUMNS.length} Spalten erlaubt, aber ${r.length} gefunden.`);
    }
    // Unvollständige Datensätze sind erlaubt: fehlende Felder bleiben leer
    const rec = {};
    COLUMNS.forEach((c, i) => { rec[c] = r[i] ?? ''; });
    // id wird ohnehin neu vergeben (nach Datum sortiert)
    rec.id = 0;
    // Status: Groß-/Kleinschreibung tolerieren, sonst "Entwurf"
    const st = STATUS.find(s => s.toLowerCase() === rec.status.trim().toLowerCase());
    rec.status = st || 'Entwurf';
    // Ungültige Datumsangaben werden geleert
    ['datum_beworben', 'letztes_update'].forEach(k => {
      rec[k] = rec[k].trim();
      if (!DATE_RE.test(rec[k])) rec[k] = '';
    });
    records.push(rec);
  });
  return records;
}

// Escaped ein Feld für CSV
function escapeField(v) {
  const s = String(v ?? '');
  return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

// Serialisiert Objekte in CSV mit BOM
function recordsToCsv(records) {
  const lines = [COLUMNS.join(';')];
  records.forEach(r => lines.push(COLUMNS.map(c => escapeField(r[c])).join(';')));
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

/* ===== c) localStorage ===== */
let daten = [];

function laden() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    daten = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(daten)) daten = [];
  } catch (e) {
    daten = [];
  }
}

// Sortiert nach Bewerbungsdatum (neueste zuerst, ohne Datum zuletzt)
// und vergibt die ids neu: unterste Zeile = 1, oberste Zeile = höchste Nummer
function ordneDaten() {
  daten.forEach((r, i) => { r._pos = i; });
  daten.sort((a, b) => {
    const da = a.datum_beworben || '', db = b.datum_beworben || '';
    if (da !== db) {
      if (!da) return 1;
      if (!db) return -1;
      return da < db ? 1 : -1;
    }
    return a._pos - b._pos; // stabile Reihenfolge bei gleichem Datum
  });
  const n = daten.length;
  daten.forEach((r, i) => { r.id = n - i; delete r._pos; });
}

// Sortieren, lokal sichern und (falls verknüpft) in die CSV-Datei schreiben
function speichern() {
  ordneDaten();
  if (beispielModus) return; // Beispieldaten werden nie gespeichert
  speichereLokal();
  schreibeDatei();
}

function speichereLokal() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(daten));
  } catch (e) {
    zeigeMeldung('Speichern im Browser nicht möglich (Speicher voll oder blockiert).', 'danger');
  }
}

/* ===== Hilfsfunktionen ===== */
const $ = id => document.getElementById(id);

function heute() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

let meldungTimer = null;
function zeigeMeldung(text, typ) {
  const el = $('meldung');
  el.className = 'alert alert-' + (typ || 'info');
  el.textContent = text;
  // Meldung blendet sich nach einigen Sekunden von selbst aus
  clearTimeout(meldungTimer);
  meldungTimer = setTimeout(() => { el.className = 'alert d-none'; }, typ === 'success' ? 4000 : 12000);
}

/* ===== d) Rendering ===== */
function zelle(tr, text, klasse) {
  const td = document.createElement('td');
  td.textContent = text;
  if (klasse) td.className = klasse;
  tr.appendChild(td);
}

function render() {
  const q = $('suche').value.trim().toLowerCase();
  const st = $('filterStatus').value;
  const tbody = $('tabelle');
  tbody.replaceChildren();

  const treffer = daten.filter(r => {
    if (st && r.status !== st) return false;
    if (!q) return true;
    return ['unternehmen', 'position', 'ansprechpartner', 'notizen']
      .some(k => String(r[k] || '').toLowerCase().includes(q));
  });

  treffer.forEach(r => {
    const tr = document.createElement('tr');
    zelle(tr, r.id);
    zelle(tr, r.unternehmen);
    zelle(tr, r.position);

    const tdStatus = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = 'status status-' + r.status;
    badge.textContent = r.status;
    tdStatus.appendChild(badge);
    tr.appendChild(tdStatus);

    zelle(tr, r.datum_beworben, 'nowrap');
    zelle(tr, r.letztes_update, 'nowrap');
    zelle(tr, r.arbeitsmodell);
    zelle(tr, r.ansprechpartner);

    const tdN = document.createElement('td');
    const div = document.createElement('div');
    div.className = 'notizen';
    div.textContent = r.notizen;
    div.title = r.notizen;
    tdN.appendChild(div);
    tr.appendChild(tdN);

    const tdA = document.createElement('td');
    tdA.className = 'text-end nowrap';
    const bE = document.createElement('button');
    bE.className = 'btn btn-sm btn-outline-primary me-1';
    bE.textContent = 'Bearbeiten';
    bE.addEventListener('click', () => oeffneForm(r.id));
    const bL = document.createElement('button');
    bL.className = 'btn btn-sm btn-outline-danger';
    bL.textContent = 'Löschen';
    bL.addEventListener('click', () => oeffneLoeschen(r.id));
    tdA.append(bE, bL);
    tr.appendChild(tdA);
    tbody.appendChild(tr);
  });

  // Kennzahlen oben: Gesamtanzahl und Anzahl je Status
  $('gesamt').textContent = daten.length;
  const zaehler = $('statusZaehler');
  zaehler.replaceChildren();
  STATUS.forEach(s => {
    const n = daten.filter(r => r.status === s).length;
    const b = document.createElement('span');
    b.className = 'chip status-' + s;
    b.textContent = `${s} ${n}`;
    zaehler.appendChild(b);
  });

  const leer = $('leer');
  if (daten.length === 0) {
    leer.textContent = 'Noch keine Bewerbungen vorhanden. Lege eine neue an, importiere eine CSV oder lade die Beispiel-CSV.';
    leer.classList.remove('d-none');
  } else if (treffer.length === 0) {
    leer.textContent = 'Keine Treffer für die aktuelle Suche bzw. den Filter.';
    leer.classList.remove('d-none');
  } else {
    leer.classList.add('d-none');
  }
}

/* ===== e) Modal: Neu, Bearbeiten, Löschen ===== */
let formModal, loeschModal;
let bearbeiteId = null;
let loescheId = null;
const FELDER = ['unternehmen', 'position', 'status', 'datum_beworben', 'arbeitsmodell', 'ansprechpartner', 'notizen'];

function oeffneForm(id) {
  bearbeiteId = id ?? null;
  const r = id != null ? daten.find(x => x.id === id) : null;
  $('modalTitel').textContent = r ? 'Bewerbung bearbeiten' : 'Neue Bewerbung';
  // Unbekannte Arbeitsmodelle aus dem Import als Option ergänzen
  const am = r ? (r.arbeitsmodell || '') : '';
  const sel = $('f_arbeitsmodell');
  if (am && ![...sel.options].some(o => o.value === am)) sel.appendChild(new Option(am, am));
  FELDER.forEach(k => {
    $('f_' + k).value = r ? (r[k] ?? '') : (k === 'status' ? 'Entwurf' : (k === 'datum_beworben' ? heute() : ''));
  });
  $('formFehler').classList.add('d-none');
  formModal.show();
}

function formAbsenden(e) {
  e.preventDefault();
  const werte = {};
  FELDER.forEach(k => { werte[k] = $('f_' + k).value.trim(); });
  werte.notizen = $('f_notizen').value; // Zeilenumbrüche unverändert lassen

  werte.arbeitsmodell = $('f_arbeitsmodell').value;
  if (!werte.unternehmen || !werte.position || !werte.status) {
    const f = $('formFehler');
    f.textContent = 'Bitte Unternehmen, Position und Status ausfüllen.';
    f.classList.remove('d-none');
    return;
  }

  if (bearbeiteId != null) {
    const r = daten.find(x => x.id === bearbeiteId);
    Object.assign(r, werte, { letztes_update: heute() });
  } else {
    const neueId = daten.reduce((m, r) => Math.max(m, r.id), 0) + 1;
    // Vorne einfügen: bei gleichem Datum steht der neueste Eintrag ganz oben
    daten.unshift(Object.assign({ id: neueId, letztes_update: '' }, werte));
  }
  speichern();
  formModal.hide();
  render();
}

function oeffneLoeschen(id) {
  const r = daten.find(x => x.id === id);
  if (!r) return;
  loescheId = id;
  $('loeschText').textContent = `„${r.unternehmen} – ${r.position}“ wirklich löschen? Das kann nicht rückgängig gemacht werden.`;
  loeschModal.show();
}

function loescheBestaetigt() {
  daten = daten.filter(r => r.id !== loescheId);
  loescheId = null;
  speichern();
  loeschModal.hide();
  render();
}

/* ===== f) Import, Export, Beispiel ===== */
/* Beispielmodus: zufällige Demo-Daten, die NICHT gespeichert werden.
   Die echten Daten bleiben unberührt und kommen beim Beenden zurück. */
let beispielModus = false;
let echteDaten = null;

const BSP_FIRMEN = ['Nordlicht Software GmbH', 'Brenner & Partner AG', 'Datenwerk Hannover', 'Cloudfabrik KG',
  'Pixelschmiede GmbH', 'Technikum Solutions', 'Blauwal Systems', 'Rheinbyte GmbH', 'Alpenwerk IT', 'Küstenbyte AG'];
const BSP_POSITIONEN = ['Fachinformatiker Anwendungsentwicklung', 'Webentwickler (m/w/d)', 'IT-Support Spezialist',
  'Junior Softwareentwickler', 'Systemadministrator', 'Datenbankentwickler', 'Frontend-Entwickler', 'QA Engineer'];
const BSP_PERSONEN = ['Frau Schneider', 'Herr Fischer', 'Frau Weber', 'Herr Becker', 'Frau Hoffmann', 'Herr Koch', ''];
const BSP_NOTIZEN = ['Bewerbung über Karriereportal', 'Anschreiben noch anpassen', 'Rückruf vereinbart',
  'Gehalt verhandeln;\nStart frühestens zum 1.', 'Absage per E-Mail erhalten', 'Portfolio mitbringen'];

function zufall(liste) { return liste[Math.floor(Math.random() * liste.length)]; }

// Datum von heute aus x Tage zurück im Format YYYY-MM-DD
function datumVor(tage) {
  const d = new Date();
  d.setDate(d.getDate() - tage);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Erzeugt 5 zufällige Beispieleinträge, einen pro Status
function erzeugeBeispiele() {
  return STATUS.map(status => {
    const vor = 5 + Math.floor(Math.random() * 60);
    const hatDatum = status !== 'Entwurf';
    return {
      id: 0,
      unternehmen: zufall(BSP_FIRMEN),
      position: zufall(BSP_POSITIONEN),
      status,
      datum_beworben: hatDatum ? datumVor(vor) : '',
      letztes_update: hatDatum ? datumVor(Math.floor(vor / 2)) : '',
      arbeitsmodell: zufall(ARBEITSMODELLE),
      ansprechpartner: zufall(BSP_PERSONEN),
      notizen: zufall(BSP_NOTIZEN)
    };
  });
}

function aktualisiereBanner() {
  $('beispielBanner').classList.toggle('d-none', !beispielModus);
}

function beendeBeispiel() {
  if (!beispielModus) return;
  daten = echteDaten || [];
  echteDaten = null;
  beispielModus = false;
  aktualisiereBanner();
  render();
}

// Sichert die aktuell geöffnete CSV, bevor eine andere geöffnet wird:
// verknüpfte Datei -> direkt dort speichern (keine neue Datei);
// ohne verknüpfte Datei -> einmalige Sicherungs-Datei herunterladen
async function sicherVorWechsel() {
  beendeBeispiel();
  if (dateiHandle) {
    try {
      if (await dateiHandle.queryPermission({ mode: 'readwrite' }) !== 'granted') {
        await dateiHandle.requestPermission({ mode: 'readwrite' });
      }
    } catch (e) { /* Fehler meldet schreibeDatei */ }
    await schreibeDatei();
  } else if (daten.length) {
    ladeCsvHerunter('bewerbungen_sicherung.csv');
  }
}

// Ersetzt die angezeigten Daten durch die neu geöffnete CSV
function ersetzeDaten(records) {
  daten = records;
  speichern();
  render();
  return true;
}

// Fallback für Browser ohne Dateizugriff (z. B. Firefox): CSV einlesen
async function importDatei(file) {
  if (!file) return;
  if (!/\.csv$/i.test(file.name)) {
    zeigeMeldung('Bitte eine Datei mit der Endung .csv auswählen.', 'danger');
    return;
  }
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const records = csvToRecords(String(reader.result));
      await sicherVorWechsel();
      ersetzeDaten(records);
      zeigeMeldung(`${file.name} geöffnet (${records.length} Bewerbung(en)).`, 'success');
    } catch (err) {
      zeigeMeldung('Import fehlgeschlagen: ' + err.message, 'danger');
    }
  };
  reader.onerror = () => zeigeMeldung('Die Datei konnte nicht gelesen werden.', 'danger');
  reader.readAsText(file, 'UTF-8');
}

function ladeCsvHerunter(name) {
  const blob = new Blob([recordsToCsv(daten)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function exportiere() {
  ladeCsvHerunter('bewerbungen.csv');
  zeigeMeldung('bewerbungen.csv wurde erstellt.', 'success');
}

// Zeigt Beispieldaten getrennt an, ohne die echten Daten zu verändern
function ladeBeispiel() {
  if (!beispielModus) echteDaten = daten;
  daten = erzeugeBeispiele();
  beispielModus = true;
  ordneDaten();
  aktualisiereBanner();
  render();
}

/* ===== g) Verknüpfte CSV-Datei (File System Access API, Chrome/Edge) ===== */
const FSA = 'showOpenFilePicker' in window && 'showSaveFilePicker' in window;
const CSV_TYPES = [{ description: 'CSV-Datei', accept: { 'text/csv': ['.csv'] } }];
let dateiHandle = null;

// Dateihandle in IndexedDB merken, damit es nach dem Neuöffnen noch da ist
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('bewerbungs_tracker_db', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('handles');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbSet(key, val) {
  const db = await idb();
  return new Promise((res, rej) => {
    const t = db.transaction('handles', 'readwrite');
    t.objectStore('handles').put(val, key);
    t.oncomplete = res; t.onerror = () => rej(t.error);
  });
}
async function idbGet(key) {
  const db = await idb();
  return new Promise((res, rej) => {
    const q = db.transaction('handles').objectStore('handles').get(key);
    q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
  });
}

function dateiStatus(text) { $('dateiStatus').textContent = text; }

// Schreibt die aktuellen Daten in die verknüpfte Datei (überschreibt sie)
async function schreibeDatei() {
  if (!dateiHandle || beispielModus) return;
  try {
    if (await dateiHandle.queryPermission({ mode: 'readwrite' }) !== 'granted') {
      // Erste Änderung nach dem Öffnen: Schreibrecht jetzt anfragen
      let ok = false;
      try { ok = await dateiHandle.requestPermission({ mode: 'readwrite' }) === 'granted'; } catch (e) { ok = false; }
      if (!ok) {
        $('btnDateiWieder').classList.remove('d-none');
        dateiStatus('Noch nicht gespeichert: bitte „Verknüpfung aktivieren“ klicken.');
        return;
      }
    }
    const w = await dateiHandle.createWritable();
    await w.write(recordsToCsv(daten));
    await w.close();
    dateiStatus(`Gespeichert in „${dateiHandle.name}“ um ${new Date().toLocaleTimeString('de-DE')}`);
  } catch (e) {
    zeigeMeldung('Speichern in die Datei fehlgeschlagen: ' + e.message, 'danger');
  }
}

// Liest die verknüpfte Datei ein (Datei ist die maßgebliche Quelle)
async function leseDatei() {
  try {
    beendeBeispiel();
    const text = (await (await dateiHandle.getFile()).text());
    daten = text.trim() === '' ? [] : csvToRecords(text);
    ordneDaten();
    speichereLokal();
    render();
    $('btnDateiWieder').classList.add('d-none');
    dateiStatus(`Verknüpft mit „${dateiHandle.name}“ – Änderungen werden automatisch gespeichert.`);
  } catch (e) {
    if (e.name === 'NotFoundError') {
      // Datei wurde verschoben, umbenannt oder gelöscht: Verknüpfung lösen
      dateiHandle = null;
      try { await idbSet('datei', null); } catch (e2) { /* ignorieren */ }
      $('btnDateiWieder').classList.add('d-none');
      dateiStatus('Die zuletzt verknüpfte Datei wurde nicht gefunden. Bitte über „Öffnen“ erneut auswählen.');
      zeigeMeldung('Die zuletzt verwendete CSV-Datei wurde nicht gefunden (verschoben oder umbenannt). Deine Daten im Browser sind noch da. Wähle die Datei über „Öffnen“ erneut aus.', 'warning');
    } else {
      zeigeMeldung('Verknüpfte Datei konnte nicht geladen werden: ' + e.message, 'danger');
    }
  }
}

async function setzeHandle(h) {
  dateiHandle = h;
  await idbSet('datei', h);
}

async function dateiOeffnen() {
  try {
    // 1. Dialog zuerst (der Browser erlaubt ihn nur direkt nach dem Klick)
    const [h] = await window.showOpenFilePicker({ types: CSV_TYPES });
    // 2. Neue Datei lesen und prüfen, bevor irgendetwas verändert wird
    const text = await (await h.getFile()).text();
    const records = text.trim() === '' ? [] : csvToRecords(text);
    // 3. Bisherige Datei speichern (in sich selbst, keine neue Datei)
    await sicherVorWechsel();
    // 4. Neue Datei anzeigen; Schreibrecht wird erst bei der ersten Änderung angefragt
    await setzeHandle(h);
    daten = records;
    ordneDaten();
    speichereLokal();
    render();
    $('btnDateiWieder').classList.add('d-none');
    dateiStatus(`Verknüpft mit „${h.name}“ – Änderungen werden automatisch gespeichert.`);
    zeigeMeldung(`„${h.name}“ geöffnet (${records.length} Bewerbung(en)).`, 'success');
  } catch (e) {
    if (e.name !== 'AbortError') zeigeMeldung('Datei konnte nicht geöffnet werden: ' + e.message, 'danger');
  }
}

async function dateiNeu() {
  try {
    // Dialog zuerst (Browser verlangt direkten Klick), danach alte Datei sichern
    const h = await window.showSaveFilePicker({ suggestedName: 'bewerbungen.csv', types: CSV_TYPES });
    await sicherVorWechsel();
    await setzeHandle(h);
    daten = []; // neue Datei startet leer (nur Header)
    speichereLokal();
    render();
    await schreibeDatei();
  } catch (e) {
    if (e.name !== 'AbortError') zeigeMeldung('Datei konnte nicht angelegt werden: ' + e.message, 'danger');
  }
}

async function dateiWiederAktivieren() {
  try {
    if (await dateiHandle.requestPermission({ mode: 'readwrite' }) === 'granted') await leseDatei();
  } catch (e) {
    zeigeMeldung('Berechtigung fehlgeschlagen: ' + e.message, 'danger');
  }
}

// Beim Start: zuletzt verknüpfte Datei wiederherstellen
async function initDatei() {
  if (!FSA) {
    $('btnDateiOeffnen').classList.add('d-none');
    $('btnDateiNeu').classList.add('d-none');
    dateiStatus('Auto-Speichern in Datei wird nur von Chrome/Edge unterstützt. Daten bleiben im Browser gespeichert; „Als CSV speichern“ erstellt eine Sicherung.');
    return;
  }
  try {
    const h = await idbGet('datei');
    if (!h) { dateiStatus('Keine CSV-Datei verknüpft (Daten liegen nur im Browser).'); return; }
    dateiHandle = h;
    if (await h.queryPermission({ mode: 'readwrite' }) === 'granted') await leseDatei();
    else {
      $('btnDateiWieder').classList.remove('d-none');
      dateiStatus(`Zuletzt verknüpft: „${h.name}“ – einmal klicken, um sie wieder zu aktivieren.`);
    }
  } catch (e) {
    dateiStatus('Keine CSV-Datei verknüpft.');
  }
}

/* ===== Initialisierung ===== */
document.addEventListener('DOMContentLoaded', () => {
  STATUS.forEach(s => {
    $('filterStatus').appendChild(new Option(s, s));
    $('f_status').appendChild(new Option(s, s));
  });
  $('f_arbeitsmodell').appendChild(new Option('– nicht angegeben –', ''));
  ARBEITSMODELLE.forEach(a => $('f_arbeitsmodell').appendChild(new Option(a, a)));
  formModal = new bootstrap.Modal($('formModal'));
  loeschModal = new bootstrap.Modal($('loeschModal'));

  $('btnNeu').addEventListener('click', () => oeffneForm(null));
  // Mit Dateizugriff (Chrome/Edge): CSV öffnen und verknüpfen, sonst Datei-Dialog
  $('btnImport').addEventListener('click', () => (FSA ? dateiOeffnen() : $('dateiInput').click()));
  $('dateiInput').addEventListener('change', e => {
    importDatei(e.target.files[0]);
    e.target.value = ''; // gleiche Datei erneut wählbar
  });
  $('btnExport').addEventListener('click', exportiere);
  $('btnBeispiel').addEventListener('click', ladeBeispiel);
  $('suche').addEventListener('input', render);
  $('filterStatus').addEventListener('change', render);
  $('form').addEventListener('submit', formAbsenden);
  $('btnLoeschenBestaetigen').addEventListener('click', loescheBestaetigt);

  $('btnBeispielEnde').addEventListener('click', beendeBeispiel);
  $('btnDateiOeffnen').addEventListener('click', dateiOeffnen);
  $('btnDateiNeu').addEventListener('click', dateiNeu);
  $('btnDateiWieder').addEventListener('click', dateiWiederAktivieren);

  laden();
  render();
  initDatei();
});
