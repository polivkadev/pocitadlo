// Počítadlo tracking: receives events from the app, stores them in this
// spreadsheet and emails a daily summary. Setup steps are in README.md.

const EMAILS = "polivka.pavel@gmail.com, n.polivkova22@gmail.com";
const TZ = "Europe/Prague";
const REPORT_HOUR = 19; // daily email on the first check after 19:00 (checks run every 15 min)
const SHEET = "events";
const HEADER = ["received", "ts", "session", "version", "type", "level", "seconds", "mistakes", "question", "best", "wrong"];
const TYPES = ["open", "start", "finish", "quit"];
// Names for the email. Keep in step with lib/levels.ts; a level missing here is
// still stored and shows up in the email under its id.
const LEVEL_NAMES = {
  level1: "Level 1 (+/− do 10)",
  level2: "Level 2 (+/− 10–20)",
  level3: "Level 3 (přes 10)",
  level4: "Level 4 (desítky)",
  level5: "Level 5 (do 100 bez přechodu)",
  level6: "Level 6 (do 100 přes desítku)",
  level7: "Level 7 (kolik chybí?)",
  level8: "Level 8 (dvojciferná)",
  level9: "Level 9 (dvojciferná přes desítku)",
  level10: "Level 10 (velký mix do 100)",
  nasobilka1: "Násobilka 1 (× 2, 5, 10)",
  nasobilka2: "Násobilka 2 (: 2, 5, 10)",
  nasobilka3: "Násobilka 3 (× 3, 4)",
  nasobilka4: "Násobilka 4 (: 3, 4)",
  nasobilka5: "Násobilka 5 (× 6, 7)",
  nasobilka6: "Násobilka 6 (× 8, 9)",
  nasobilka7: "Násobilka 7 (: 6–9)",
  nasobilka8: "Násobilka 8 (celá násobilka)",
};
// Any id shaped like a level is accepted, so a new level needs no redeploy.
const LEVEL_ID = /^[a-z]{1,20}\d{1,3}$/;

function doPost(e) {
  const events = JSON.parse(e.postData.contents);
  if (!Array.isArray(events)) return ContentService.createTextOutput("bad");
  const now = new Date();
  const rows = events
    .filter((ev) => ev && TYPES.includes(ev.type))
    .slice(0, 500)
    .map((ev) => [
      now,
      new Date(ev.ts),
      String(ev.session || "").slice(0, 16),
      String(ev.version || "").slice(0, 40),
      ev.type,
      LEVEL_ID.test(String(ev.level)) ? ev.level : "",
      Number(ev.seconds) || "",
      ev.mistakes == null ? "" : Number(ev.mistakes) || 0,
      Number(ev.question) || "",
      ev.best === true ? "yes" : "",
      Array.isArray(ev.wrong) ? ev.wrong.slice(0, 50).join(" ").slice(0, 500) : "",
    ]);
  if (rows.length) {
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sheet = getSheet_();
      sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, HEADER.length).setValues(rows);
    } finally {
      lock.releaseLock();
    }
  }
  return ContentService.createTextOutput("ok");
}

// Opening the /exec URL in a browser shows this, to check the deployment and the schedule.
function doGet() {
  const triggers = ScriptApp.getProjectTriggers().map((t) => t.getHandlerFunction()).join(", ") || "NONE, run setup";
  const last = PropertiesService.getScriptProperties().getProperty("lastReport") || "never";
  return ContentService.createTextOutput(`Počítadlo tracking OK\ntriggers: ${triggers}\nlast report: ${last}`);
}

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET);
    sheet.appendRow(HEADER);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function day_(d) {
  return Utilities.formatDate(d, TZ, "yyyy-MM-dd");
}

function time_(d) {
  return Utilities.formatDate(d, TZ, "HH:mm");
}

// Time only for today, with the date for earlier days.
function when_(d) {
  return day_(d) === day_(new Date()) ? time_(d) : Utilities.formatDate(d, TZ, "d. M. HH:mm");
}

// When the last scheduled report went out ("yyyy-MM-dd HH:mm" in TZ); start of today if never.
function lastReportAt_() {
  const last = PropertiesService.getScriptProperties().getProperty("lastReport");
  return last
    ? Utilities.parseDate(last, TZ, "yyyy-MM-dd HH:mm")
    : Utilities.parseDate(day_(new Date()), TZ, "yyyy-MM-dd");
}

// Runs every 15 minutes; sends the report once a day, on the first run after
// REPORT_HOUR that has something to report. A missed run is caught up by the next one.
function check() {
  const now = new Date();
  const props = PropertiesService.getScriptProperties();
  if (Number(Utilities.formatDate(now, TZ, "H")) < REPORT_HOUR) return;
  if (props.getProperty("lastReport")?.startsWith(day_(now))) return;
  if (dailyReport()) props.setProperty("lastReport", Utilities.formatDate(now, TZ, "yyyy-MM-dd HH:mm"));
}

// Emails everything received since the last scheduled report, so games played
// after an evening email show up in the next one. Returns whether it sent.
// Running it by hand previews the next report without moving the mark.
// Every event from the installed app, oldest first. Website visits and deploy
// screenshots (sessions starting "web-", see lib/track.ts) are left out.
function appEvents_() {
  return getSheet_()
    .getDataRange()
    .getValues()
    .slice(1)
    .map((r) => Object.fromEntries(HEADER.map((h, i) => [h, r[i]])))
    .filter((ev) => ev.ts instanceof Date && ev.received instanceof Date)
    .filter((ev) => !String(ev.session).startsWith("web-"))
    .sort((a, b) => a.ts - b.ts);
}

function dailyReport() {
  const since = lastReportAt_();
  const all = appEvents_();
  const events = all.filter((ev) => ev.received >= since);

  if (events.length === 0) return false; // no email on days she didn't play

  const opens = events.filter((e) => e.type === "open").length;
  const finished = events.filter((e) => e.type === "finish");
  const quits = events.filter((e) => e.type === "quit");
  const versions = [...new Set(events.map((e) => e.version).filter(String))];
  const playSeconds = [...finished, ...quits].reduce((s, e) => s + (Number(e.seconds) || 0), 0);

  const levelIds = [...new Set([...Object.keys(LEVEL_NAMES), ...finished.map((e) => e.level)])];
  const perLevel = levelIds
    .map((id) => {
      const games = finished.filter((e) => e.level === id);
      if (games.length === 0) return "";
      const times = games.map((e) => Number(e.seconds));
      const avg = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
      const mistakes = games.reduce((s, e) => s + (Number(e.mistakes) || 0), 0);
      return `<tr><td>${LEVEL_NAMES[id] || id}</td><td>${games.length}×</td><td>${Math.min(...times)} s</td><td>${avg} s</td><td>${mistakes}</td></tr>`;
    })
    .join("");

  const log = events
    .filter((e) => e.type !== "open")
    .map((e) => {
      const lvl = LEVEL_NAMES[e.level] || e.level;
      if (e.type === "start") return "";
      if (e.type === "finish")
        return `<li>${when_(e.ts)} ✅ ${lvl}: ${e.seconds} s, chyby ${e.mistakes}${e.best === "yes" ? " 🏆 rekord" : ""}${e.wrong ? ` <span style="color:#888">(${e.wrong})</span>` : ""}</li>`;
      return `<li>${when_(e.ts)} ✖️ ${lvl}: odešla u příkladu ${e.question}/10 po ${e.seconds} s</li>`;
    })
    .join("");

  const note = teacherNote_(events, all.filter((ev) => ev.received < since));

  const html = `
    <h2>Počítadlo – ${Utilities.formatDate(new Date(), TZ, "d. M. yyyy")}</h2>
    ${note ? `<div style="background:#fff8e6;border-left:4px solid #f59e0b;padding:12px 16px;margin:12px 0;max-width:640px">
      <b>📝 Poznámka učitelky</b>${note}</div>` : ""}
    <p>Spuštění aplikace: <b>${opens}</b><br>
       Dokončené hry: <b>${finished.length}</b>, nedokončené: <b>${quits.length}</b><br>
       Čas hraním: <b>${Math.round(playSeconds / 60)} min</b><br>
       Hrála: ${when_(events[0].ts)}–${when_(events[events.length - 1].ts)}</p>
    ${perLevel ? `<table border="1" cellpadding="6" style="border-collapse:collapse">
      <tr><th>Level</th><th>Her</th><th>Nejlepší</th><th>Průměr</th><th>Chyby</th></tr>${perLevel}</table>` : ""}
    ${log ? `<h3>Průběh</h3><ul>${log}</ul>` : ""}
    <p style="color:#888;font-size:12px">Verze v iPadu: ${versions.join(", ") || "?"}<br>
      <a href="${SpreadsheetApp.getActiveSpreadsheet().getUrl()}">Všechna data</a></p>`;

  const subject = `Počítadlo ${Utilities.formatDate(new Date(), TZ, "d. M.")}: ${games_(finished.length)}`;
  MailApp.sendEmail({ to: EMAILS, name: "Počítadlo", subject, htmlBody: html });
  return true;
}

// ---- Teacher note (Gemini) ----
// A short Czech note for the parents: how she did, what to play next, a tip.
// Needs the script property GEMINI_API_KEY (Project Settings → Script properties).
// If Gemini fails, the email goes out without the note.

const NOTE_MODELS = ["gemini-pro-latest", "gemini-flash-latest"]; // the second is the fallback
const HISTORY_DAYS = 21;

// What each level practises, in the order the app teaches it (lib/levels.ts).
const LEVEL_GUIDE = `Záložka „Sčítání a odčítání“ (pořadí podle učiva 1.–2. třídy):
- level1: +/− do 10
- level2: +/− v oboru 10–20 bez přechodu přes desítku (14 + 3, 18 − 6)
- level3: +/− s přechodem přes desítku do 20 (8 + 5, 13 − 5)
- level4: celé desítky a desítky s jednotkami (30 + 40, 67 − 7)
- level5: do 100 bez přechodu, dvojciferné ± jednociferné nebo desítky (34 + 5, 52 + 30)
- level6: do 100 s přechodem přes desítku, dvojciferné ± jednociferné (38 + 5, 42 − 7)
- level7: chybějící číslo do 20 (7 + _ = 15, 14 − _ = 9)
- level8: dvojciferné ± dvojciferné bez přechodu (34 + 25)
- level9: dvojciferné ± dvojciferné s přechodem (38 + 47, 62 − 25)
- level10: velký mix do 100 (levely 5, 6, 8, 9 a chybějící číslo do 100)
Záložka „Násobilka“ (malá násobilka s dělením; ve 2. třídě obvykle začíná řadami 2, 5, 10):
- nasobilka1: násobení 2, 5, 10 · nasobilka2: dělení 2, 5, 10
- nasobilka3: násobení 3, 4 · nasobilka4: dělení 3, 4
- nasobilka5: násobení 6, 7 · nasobilka6: násobení 8, 9
- nasobilka7: dělení 6, 7, 8, 9 · nasobilka8: celá násobilka, násobení i dělení`;

function teacherNote_(events, earlier) {
  const key = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY");
  if (!key) return "";
  const finished = events.filter((e) => e.type === "finish");
  const quits = events.filter((e) => e.type === "quit");
  if (finished.length + quits.length === 0) return ""; // only opened the app
  const prompt = notePrompt_(events, earlier);
  for (const model of NOTE_MODELS) {
    try {
      const text = gemini_(model, key, prompt);
      if (text) return noteHtml_(text);
    } catch (err) {
      console.error(`Teacher note with ${model} failed: ${err}`);
    }
  }
  return "";
}

function notePrompt_(events, earlier) {
  const line = (e) => {
    const lvl = `${e.level} (${LEVEL_NAMES[e.level] || "?"})`;
    if (e.type === "finish")
      return `- ${when_(e.ts)} dokončila ${lvl}: ${e.seconds} s, chyb ${e.mistakes}${e.best === "yes" ? ", nový osobní rekord" : ""}${e.wrong ? `, špatné odpovědi: ${e.wrong}` : ""}`;
    if (e.type === "quit") return `- ${when_(e.ts)} nedokončila ${lvl}: odešla u příkladu ${e.question}/10 po ${e.seconds} s`;
    return "";
  };
  const today = events.map(line).filter(String).join("\n");

  // Earlier days, one line per day and level: games, best, average, mistakes.
  const cutoff = new Date(Date.now() - HISTORY_DAYS * 864e5);
  const byDay = {};
  for (const e of earlier) {
    if (e.type !== "finish" || e.ts < cutoff) continue;
    const k = `${day_(e.ts)} ${e.level}`;
    (byDay[k] = byDay[k] || []).push(e);
  }
  const history =
    Object.keys(byDay)
      .sort()
      .map((k) => {
        const g = byDay[k];
        const t = g.map((e) => Number(e.seconds));
        const m = g.reduce((s, e) => s + (Number(e.mistakes) || 0), 0);
        return `- ${k}: ${g.length}×, nejlepší ${Math.min(...t)} s, průměr ${Math.round(t.reduce((a, b) => a + b, 0) / t.length)} s, chyb celkem ${m}`;
      })
      .join("\n") || "(žádné záznamy)";

  return `Jsi zkušená a laskavá učitelka matematiky na 1. stupni české základní školy. Píšeš krátkou denní poznámku rodičům (Pavlovi a Nikole) o tom, jak jejich dcera Elenka (2. třída) dnes procvičovala počítání v aplikaci Počítadlo.

Jak aplikace funguje: každý level je 10 příkladů na čas, odpověď se píše na klávesnici. Špatná odpověď se započítá jako chyba a příklad zůstává, dokud ho nespočítá správně. Elenka si level vybírá sama. Kratší čas a méně chyb znamená lepší výsledek.

Levely:
${LEVEL_GUIDE}

Dnešní hraní (od posledního e-mailu):
${today}

Předchozích ${HISTORY_DAYS} dní (den, level: počet dokončených her, nejlepší čas, průměr, chyby celkem):
${history}

Napiš poznámku česky, 3 krátké odstavce, celkem nejvýš 120 slov:
1. Jak se jí dnes dařilo: konkrétně, s čísly, a ve srovnání s předchozími dny. Pokud v chybách vidíš vzorec (např. odčítání přes desítku, chyba o jedna, prohozené číslice), pojmenuj ho.
2. Co hrát dál: doporuč konkrétní level (jeho číslo a co procvičuje) a proč. Na další level je připravená, když daný level opakovaně dokončuje bez chyb nebo s jednou chybou a čas se už výrazně nezlepšuje. Pokud připravená není, doporuč zůstat a řekni proč. Neskákej o víc než jeden či dva levely. Násobilku doporuč jen jako volitelnou, pokud ji ve škole už začali.
3. Jeden praktický tip pro rodiče mimo aplikaci (hra, pomůcka, otázka u večeře), navázaný na to, co dnes procvičovala.

Piš vlídně a věcně, bez přehnané chvály a bez výčitek. Elenku nesrovnávej s jinými dětmi. Nevymýšlej si údaje, které výše nejsou. Odpovídej jen textem poznámky, bez nadpisu, bez oslovení a bez podpisu, odstavce odděl prázdným řádkem, žádný markdown.`;
}

function gemini_(model, key, prompt) {
  const res = UrlFetchApp.fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "post",
    contentType: "application/json",
    headers: { "x-goog-api-key": key },
    muteHttpExceptions: true,
    payload: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.6 },
    }),
  });
  if (res.getResponseCode() !== 200) throw new Error(`HTTP ${res.getResponseCode()}: ${res.getContentText().slice(0, 300)}`);
  const data = JSON.parse(res.getContentText());
  const parts = data.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p.text || "").join("").trim();
}

// Plain text from the model → paragraphs, with HTML escaped.
function noteHtml_(text) {
  const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return text
    .replace(/\*\*/g, "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p style="margin:8px 0 0">${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

// Run by hand to see the note for everything since the last email, without sending anything.
function previewTeacherNote() {
  const since = lastReportAt_();
  const all = appEvents_();
  const events = all.filter((ev) => ev.received >= since);
  console.log(notePrompt_(events, all.filter((ev) => ev.received < since)));
  console.log(teacherNote_(events, all.filter((ev) => ev.received < since)) || "(no note: no games, no key, or Gemini failed)");
}

function games_(n) {
  if (n === 1) return "1 hra";
  if (n >= 2 && n <= 4) return `${n} hry`;
  return `${n} her`;
}

// Run once by hand to schedule the daily email.
function setup() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("check").timeBased().everyMinutes(15).create();
  getSheet_();
}
