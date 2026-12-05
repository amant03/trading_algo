"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// frontend/api/macro.ts
var macro_exports = {};
__export(macro_exports, {
  GET: () => GET,
  POST: () => POST
});
module.exports = __toCommonJS(macro_exports);
var import_node_module = require("node:module");

// frontend/src/lib/concallMine.ts
var MONTHS = {
  january: "01",
  jan: "01",
  february: "02",
  feb: "02",
  march: "03",
  mar: "03",
  april: "04",
  apr: "04",
  may: "05",
  june: "06",
  jun: "06",
  july: "07",
  jul: "07",
  august: "08",
  aug: "08",
  september: "09",
  sep: "09",
  sept: "09",
  october: "10",
  oct: "10",
  november: "11",
  nov: "11",
  december: "12",
  dec: "12"
};
function emptySwot() {
  return { willDo: [], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] };
}
function clip(s, max) {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > 40 ? cut.slice(0, sp) : cut).trim()}\u2026`;
}
function toIso(monthName, day, year) {
  const mo = MONTHS[monthName.toLowerCase()];
  if (!mo) return null;
  const d = Number(day);
  const y = Number(year);
  if (!d || d > 31 || y < 1990 || y > 2100) return null;
  return `${year}-${mo}-${String(d).padStart(2, "0")}`;
}
function parseLongDate(s) {
  const m = s.match(/\b([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})\b/);
  if (!m) return null;
  return toIso(m[1], m[2], m[3]);
}
function parseLooseDate(s, today = /* @__PURE__ */ new Date()) {
  const iso = s.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const withYear = s.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(20\d{2})\b/);
  if (withYear) return toIso(withYear[2], withYear[1], withYear[3]);
  const noYear = s.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\b/);
  if (!noYear) return null;
  const todayIso = today.toISOString().slice(0, 10);
  let year = today.getUTCFullYear();
  let isoDay = toIso(noYear[2], noYear[1], String(year));
  if (isoDay && isoDay > todayIso) isoDay = toIso(noYear[2], noYear[1], String(year - 1));
  return isoDay;
}
function isSpeaker(line) {
  if (line.length < 3 || line.length > 42) return false;
  if (/[0-9?]/.test(line)) return false;
  return /^[A-Z][a-z]+(?:\s+[A-Z][a-z.]*){0,3}$/.test(line);
}
function loosenSlides(raw) {
  return raw.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/%(?=\d)/g, "% ").replace(/(\d)(?=[A-Z])/g, "$1 ");
}
function reflow(raw) {
  const cleaned = raw.replace(/YoY\.(?=[a-z])/g, "YoY. ").replace(/ﬁ/g, "fi").replace(/ﬂ/g, "fl").replace(/ﬀ/g, "ff").replace(/\r/g, "").replace(/External Document[^\n]*/gi, "").replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+/g, "\n");
  const lines = cleaned.split("\n").map((l) => l.trim()).filter((l) => l && !/^\d+$/.test(l) && !/^page \d+/i.test(l));
  const out = [];
  for (const line of lines) {
    if (!out.length || isSpeaker(line)) {
      out.push(line);
      continue;
    }
    const prev = out[out.length - 1];
    if (isSpeaker(prev) || /[.!?:]$/.test(prev) && /^[A-Z("]/.test(line)) {
      out.push(line);
      continue;
    }
    out[out.length - 1] = `${prev} ${line}`;
  }
  return out.join("\n");
}
function isQuestion(s) {
  if (s.includes("?")) return true;
  return /^(could you|can you|would you|what |why |how |when |where |is there|do you|does the|have you|my |please |thanks|thank you|good (morning|evening|afternoon)|operator\b|over to you|i am going to hand)/i.test(s);
}
function isBoilerplate(s) {
  return /phone\s*#|\bcin\b|investor\.relations@|jeejeebhoy|nariman point|dalal street|national stock exchange|bombay stock exchange|bse limited|dear sir|yours (sincerely|faithfully)|company secretary|membership no|registered office|regd\.?\s+office|tel\.?:|scrip code|sub:\s+transcript|analyst\s*(?:and|&|\/)?\s*institutional investor meet|this is for your information|does not discuss|do not discuss|refer to annexure|1 crore =|concluded at|transcript of the|maker chambers|boulevard|we will be covering|leaving us approximately|take around \d+ minutes|minutes for (the )?(questions|q\b)|welcome to the|good morning everyone|ladies and gentlemen/i.test(s);
}
function substance(s) {
  let n = 0;
  if (/\d/.test(s)) n += 2;
  if (/%|\$|₹|\bbn\b|\bcrore\b|\bbps\b/i.test(s)) n += 2;
  if (/guidan|outlook|margin|headwind|capex|pipeline|order book|demand|pricing|wage|attrition|volume|cash flow|dividend|deal/i.test(s)) n += 3;
  if (/\b(we will|we expect|we plan|we aim|we guide|guidance)\b/i.test(s)) n += 2;
  if (s.length > 240) n -= 1;
  return n;
}
function sentencesOf(text) {
  return text.split(/\n+/).flatMap((block) => isSpeaker(block) ? [] : block.split(/(?<=[.!])\s+(?=[A-Z])/)).map((s) => s.replace(/\s+/g, " ").trim()).filter((s) => s.length >= 36 && s.length <= 420 && !isQuestion(s) && !isBoilerplate(s) && !/editor.?s comment|\[inaudible\]|crosstalk/i.test(s));
}
function bucketOf(s) {
  const l = s.toLowerCase();
  const pressure = /headwind|wage|compensation|pricing intensity|cost inflation|raw material|input cost/.test(l);
  const response = /offset|mitigat|absorb|manage|working on|we will|continue|project /.test(l);
  if (pressure && response) return "willEndure";
  if (/guidance (is|remains|of|for|at)\b|\bwe (will|plan|aim|expect|intend)\b|\bcapex\b|commissioning|order book|we are expanding/.test(l)) return "willDo";
  if (/uncertain|slowdown|geopolitic|tariff|macro|weak demand|pricing intensity|headwind|intensifying competition/.test(l)) return "threats";
  if (/softer|declin|muted|downward|lower than|narrowed|delay|missed|weaker/.test(l)) return "weaknesses";
  if (/opportunit|pipeline|mega deal|new market|expansion|ai revenue|export order/.test(l)) return "opportunities";
  if (/record|strong|healthy|stable at|robust|standout|improved|highest|free cash/.test(l)) return "strengths";
  return null;
}
function toneOf(lines) {
  const blob = lines.join(" ").toLowerCase();
  const cautious = (blob.match(/softer|downward|headwind|uncertain|weaker|decline|muted|cut /g) ?? []).length;
  const confident = (blob.match(/record|strong|healthy|raise|upgrade|highest|robust|standout/g) ?? []).length;
  if (cautious >= 2 && confident >= 2) return "mixed";
  if (cautious > confident) return "cautious";
  if (confident > cautious) return "confident";
  return "mixed";
}
function eventDateFromText(text) {
  const head = text.slice(0, 3500);
  const pref = head.match(/(?:held on|directors on|meeting on)\s+([A-Za-z]+ \d{1,2}, \d{4})/i);
  if (pref) return parseLongDate(pref[1]);
  return parseLongDate(head);
}
function pushUnique(bucket, line, max) {
  if (bucket.length >= max) return;
  const key = line.toLowerCase().slice(0, 72);
  if (bucket.some((x) => x.toLowerCase().slice(0, 72) === key)) return;
  bucket.push(clip(line, 220));
}
function mineProse(raw) {
  const text = reflow(raw);
  const eventDate = eventDateFromText(text);
  const openCut = text.search(/open the floor|question-and-answer|q\s*&\s*a session|we will now take questions/i);
  const opening = openCut > 200 ? text.slice(0, openCut) : text;
  const ranked = (src, bonus) => sentencesOf(src).map((s) => ({ s, n: substance(s) + bonus })).filter((x) => x.n >= 3).sort((a, b) => b.n - a.n);
  const rankedAll = ranked(text, 0);
  const picked = [];
  const seen = /* @__PURE__ */ new Set();
  for (const row of [...ranked(opening, 2), ...rankedAll]) {
    const key = row.s.toLowerCase().slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(row.s);
    if (picked.length >= 12) break;
  }
  const swot = emptySwot();
  for (const s of picked) {
    const b = bucketOf(s);
    if (b) pushUnique(swot[b], s, 3);
  }
  for (const row of rankedAll) {
    const b = bucketOf(row.s);
    if (b === "willEndure" || b === "threats" || b === "weaknesses") pushUnique(swot[b], row.s, 3);
  }
  if (!swot.willDo.length) {
    const g = picked.find((s) => /guidance|we will|we expect|we plan/i.test(s));
    if (g) pushUnique(swot.willDo, g, 3);
  }
  const highlights = picked.slice(0, 5).map((s) => clip(s, 220));
  const summary = clip(highlights.slice(0, 3).join(" "), 560);
  return { eventDate, summary, highlights, swot, tone: toneOf(rankedAll.slice(0, 40).map((r) => r.s)) };
}
function transcriptSlice(raw, max = 11e3) {
  const text = reflow(raw);
  const openCut = text.search(/open the floor|question-and-answer|q\s*&\s*a session|we will now take questions/i);
  const opening = (openCut > 400 ? text.slice(0, openCut) : text.slice(0, 5e3)).split("\n").filter((line) => !isSpeaker(line) && !isBoilerplate(line) && !isQuestion(line) && line.length > 24).join(" ");
  const parts = [];
  let used = 0;
  const push = (bit) => {
    const s = bit.replace(/\s+/g, " ").trim();
    if (!s || used >= max) return;
    const room = max - used;
    const cut = s.length > room ? s.slice(0, room) : s;
    parts.push(cut);
    used += cut.length + 1;
  };
  push(opening.slice(0, 4500));
  const seen = /* @__PURE__ */ new Set();
  for (const s of sentencesOf(text)) {
    if (substance(s) < 2) continue;
    const key = s.toLowerCase().slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    push(s);
    if (used >= max) break;
  }
  return parts.join("\n").trim();
}
function section(html, marker, span = 28e3) {
  const i = html.indexOf(marker);
  if (i < 0) return "";
  return html.slice(i, i + span);
}
function isFilingError(text) {
  return /cloudfront|the request could not be satisfied|generated by cloudfront|access denied|attention required|just a moment/i.test(text.slice(0, 800));
}
function periodOf(text) {
  return (text.match(/\b([A-Z][a-z]{2}\s+20\d{2})\b/) ?? [])[1] ?? null;
}
function periodFromIso(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[Number(iso.slice(5, 7)) - 1];
  if (!month) return null;
  return `${month} ${iso.slice(0, 4)}`;
}
function absUrl(href) {
  return href.replace(/&amp;/g, "&");
}
function anchorKind(anchor, url) {
  const title = (anchor.match(/title="([^"]*)"/i) ?? [])[1] ?? "";
  const text = anchor.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (/raw transcript/i.test(title) || /^transcript$/i.test(text)) return "transcript";
  if (/\.mp3(?:$|\?)/i.test(url) || /^rec$/i.test(text)) return null;
  if (/^ppt$/i.test(text) || /presentation/i.test(title)) return "ppt";
  return null;
}
function parseConcallMarkdown(text) {
  const out = [];
  const re = /(?:^|\n)\*\s+([A-Z][a-z]{2}\s+20\d{2})\s*\n+\[(Transcript|PPT)\]\((https?:\/\/[^)\s]+)/g;
  for (const m of text.matchAll(re)) {
    const kind = /^ppt$/i.test(m[2]) ? "ppt" : "transcript";
    out.push({ period: m[1], url: m[3], kind });
    if (out.length >= 16) break;
  }
  return out;
}
function earningsTranscripts(html) {
  const start = html.indexOf(">Announcements<");
  const out = [];
  if (start >= 0) {
    const end2 = html.indexOf("annual-reports", start);
    const sec2 = html.slice(start, end2 > start ? end2 : start + 8e4);
    let seen = 0;
    for (const m of sec2.matchAll(/<a href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
      seen += 1;
      if (seen > 40) break;
      const title = m[2].split(/<div|<time|<span/i)[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (!/earnings call transcript|concall transcript/i.test(title)) continue;
      const stamp = (m[2].match(/datetime="([^"]+)"/) ?? [])[1] ?? "";
      const url = absUrl(m[1]);
      if (!/^https?:\/\//i.test(url)) continue;
      out.push({ period: periodFromIso(stamp ? stamp.slice(0, 10) : null), url, kind: "transcript" });
      if (out.length >= 4) break;
    }
    return out;
  }
  const mark = html.search(/#{2,3}\s+Announcements/i);
  if (mark < 0) return [];
  const end = html.slice(mark + 10).search(/\n#{2,3}\s+/);
  const sec = html.slice(mark, end > 0 ? mark + 10 + end : mark + 12e3);
  for (const m of sec.matchAll(/\*\s+\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)) {
    if (!/earnings call transcript|concall transcript/i.test(m[1])) continue;
    out.push({ period: periodOf(m[1]), url: m[2], kind: "transcript" });
    if (out.length >= 4) break;
  }
  return out;
}
function parseConcallDocs(html) {
  const sec = section(html, 'class="documents concalls', 8e4);
  if (!sec) return parseConcallMarkdown(html);
  const out = [];
  for (const li of sec.split(/<li\b/).slice(1)) {
    const period = periodOf(li);
    let transcript = null;
    let ppt = null;
    for (const m of li.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)) {
      const href = (m[0].match(/href="([^"]+)"/i) ?? [])[1];
      if (!href) continue;
      const url = absUrl(href);
      if (!/^https?:\/\//i.test(url)) continue;
      const kind = anchorKind(m[0], url);
      if (kind === "transcript" && !transcript) transcript = url;
      if (kind === "ppt" && !ppt) ppt = url;
    }
    if (transcript) out.push({ period, url: transcript, kind: "transcript" });
    else if (ppt) out.push({ period, url: ppt, kind: "ppt" });
    if (out.length >= 16) break;
  }
  return out;
}
function selectConcallDocs(html) {
  const docs = parseConcallDocs(html);
  const transcripts = docs.filter((d) => d.kind === "transcript");
  const seen = new Set(transcripts.map((d) => d.url));
  const filed = transcripts.length ? [] : earningsTranscripts(html).filter((d) => {
    if (seen.has(d.url)) return false;
    seen.add(d.url);
    return true;
  });
  const ppts = docs.filter((d) => d.kind === "ppt" && !seen.has(d.url));
  return [...transcripts, ...filed, ...ppts];
}
function announcementFromMarkdown(label, url) {
  const head = label.split(" - ")[0].replace(/\s+\d+\s*h$/i, "").trim();
  const dated = head.match(/^(.*?)(?:\s+)(\d{1,2}\s+[A-Za-z]{3,9}(?:\s+20\d{2})?)$/);
  const title = (dated ? dated[1] : head).trim();
  if (title.length < 8 || /^annual report/i.test(title)) return null;
  const date = dated ? parseLooseDate(dated[2]) : null;
  return { title: clip(title, 180), url, date };
}
function parseAnnouncements(html) {
  const start = html.indexOf(">Announcements<");
  if (start < 0) {
    const mark = html.search(/#{2,3}\s+Announcements/i);
    if (mark < 0) return [];
    const end2 = html.slice(mark + 10).search(/\n#{2,3}\s+/);
    const sec2 = html.slice(mark, end2 > 0 ? mark + 10 + end2 : mark + 8e3);
    const out2 = [];
    for (const m of sec2.matchAll(/\*\s+\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)) {
      const row = announcementFromMarkdown(m[1], m[2]);
      if (!row) continue;
      out2.push(row);
      if (out2.length >= 6) break;
    }
    return out2;
  }
  const end = html.indexOf("annual-reports", start);
  const sec = html.slice(start, end > start ? end : start + 22e3);
  const out = [];
  for (const m of sec.matchAll(/<a href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const url = m[1].replace(/&amp;/g, "&");
    const inner = m[2];
    const title = inner.split(/<div|<time|<span/i)[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (title.length < 8) continue;
    const stamp = (inner.match(/datetime="([^"]+)"/) ?? [])[1] ?? "";
    const date = stamp ? stamp.slice(0, 10) : null;
    out.push({ title: clip(title, 180), url, date });
    if (out.length >= 6) break;
  }
  return out;
}
function parseAnnualLink(html) {
  const sec = section(html, 'class="documents annual-reports', 6e3);
  const m = sec.match(/href="([^"]+)"[^>]*>\s*Annual Report\s+(\d{4})/i);
  if (m) return { url: m[1].replace(/&amp;/g, "&"), label: `Annual Report ${m[2]}`, year: m[2] };
  const md = html.match(/\[Annual Report\s+(\d{4})\]\((https?:\/\/[^)\s]+)\)/i);
  if (!md) return null;
  return { url: md[2], label: `Annual Report ${md[1]}`, year: md[1] };
}
function parseRatingLink(html, today = /* @__PURE__ */ new Date()) {
  const sec = section(html, 'class="documents credit-ratings', 9e3);
  const md = html.match(/\[(Rating update[^\]]*)\]\((https?:\/\/[^)\s]+)\)/i);
  const m = sec.match(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i) ?? (md ? [md[0], md[2], md[1]] : null);
  if (!m) return null;
  const url = m[1].replace(/&amp;/g, "&");
  const inner = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const agency = /crisil/i.test(url) ? "CRISIL" : /icra/i.test(url) ? "ICRA" : /careratings/i.test(url) ? "CARE" : /indiaratings/i.test(url) ? "India Ratings" : "Rating";
  return { url, label: `${agency} rating`, date: parseLooseDate(inner, today) };
}

// frontend/src/lib/concallAi.ts
var READ_SYSTEM = [
  "You transcribe Indian listed-company earnings calls into a management brief.",
  "Reply with JSON only, no markdown.",
  "Use only facts that appear in the source. Do not invent numbers, names, or plans.",
  "summary: 2 to 4 plain sentences of what management said.",
  "highlights: 3 to 5 short sentences from the call.",
  "swot keys: willDo, willEndure, strengths, weaknesses, opportunities, threats.",
  "Each key is an array of 0 to 3 short lines.",
  "willDo is what they said they will do. willEndure is a pressure they named and how they will handle it.",
  "tone is one of confident, cautious, mixed.",
  "Keep every line under 180 characters."
].join(" ");
var COMPARE_SYSTEM = [
  "You compare four earnings-call notes: two from one company and one each from two competitors.",
  "Reply with JSON only, no markdown.",
  "industryIssues: themes that appear both in the company notes and in at least one competitor.",
  "companyOnly: themes only this company raised.",
  "competitorOnly: themes the competitors raised that this company did not.",
  "read: 2 or 3 sentences on the industry picture.",
  "Use only the notes provided. Do not invent facts. 2 to 5 short lines per list."
].join(" ");
function firstJsonObject(raw) {
  const start = raw.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < raw.length; i++) {
    const ch = raw[i];
    if (inStr) {
      if (esc) {
        esc = false;
        continue;
      }
      if (ch === "\\") {
        esc = true;
        continue;
      }
      if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      continue;
    }
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return raw.slice(start, i + 1);
    }
  }
  return null;
}
function parseModelJson(raw) {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = firstJsonObject(fenced ? fenced[1] : trimmed);
  if (!body) return null;
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}
function lineOf(value, max) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const t = item.replace(/\s+/g, " ").trim();
    if (t.length < 8) continue;
    out.push(t.length > 220 ? `${t.slice(0, 217).trim()}\u2026` : t);
    if (out.length >= max) break;
  }
  return out;
}
function blankSwot() {
  return { willDo: [], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] };
}
function parseAiBrief(raw, from) {
  const json2 = parseModelJson(raw);
  if (!json2 || typeof json2 !== "object") return null;
  const row = json2;
  const summary = typeof row.summary === "string" ? row.summary.replace(/\s+/g, " ").trim() : "";
  if (summary.length < 40) return null;
  const swotIn = row.swot && typeof row.swot === "object" ? row.swot : {};
  const swot = blankSwot();
  Object.keys(swot).forEach((key) => {
    swot[key] = lineOf(swotIn[key], 3);
  });
  const tone = row.tone === "confident" || row.tone === "cautious" || row.tone === "mixed" ? row.tone : "mixed";
  return {
    summary: summary.slice(0, 700),
    highlights: lineOf(row.highlights, 5),
    swot,
    tone,
    from
  };
}
function parseAiCompare(raw) {
  const json2 = parseModelJson(raw);
  if (!json2 || typeof json2 !== "object") return null;
  const row = json2;
  const read = typeof row.read === "string" ? row.read.replace(/\s+/g, " ").trim() : "";
  const industryIssues = lineOf(row.industryIssues, 5);
  const companyOnly = lineOf(row.companyOnly, 5);
  const competitorOnly = lineOf(row.competitorOnly, 5);
  if (read.length < 20 && !industryIssues.length && !companyOnly.length && !competitorOnly.length) return null;
  return { industryIssues, companyOnly, competitorOnly, read: read.slice(0, 600) };
}
function clipPoint(s) {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > 180 ? `${t.slice(0, 177).trim()}\u2026` : t;
}
function comparePrompt(company, competitors) {
  const block = (side) => {
    const points = side.points.slice(0, 4).map(clipPoint).filter(Boolean);
    return [
      `${side.symbol} ${side.period ?? ""}`.trim(),
      side.summary.replace(/\s+/g, " ").trim().slice(0, 500),
      points.length ? `Notes: ${points.join(" | ")}` : ""
    ].filter(Boolean).join("\n");
  };
  return [
    "This company, two calls:",
    ...company.map(block),
    "Competitors, one call each:",
    ...competitors.map(block)
  ].join("\n\n");
}

// frontend/api/macro.ts
var import_meta = {};
var YAHOO_HOSTS = [
  "https://query1.finance.yahoo.com",
  "https://query2.finance.yahoo.com"
];
var YAHOO_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  Accept: "application/json,text/plain,*/*",
  "Accept-Language": "en-IN,en;q=0.9",
  Referer: "https://finance.yahoo.com/",
  Origin: "https://finance.yahoo.com"
};
var SPECS = [
  { id: "brent", name: "Brent crude", group: "Crude oil", ticker: "BZ=F", unit: "USD/bbl" },
  { id: "wti", name: "WTI crude", group: "Crude oil", ticker: "CL=F", unit: "USD/bbl" },
  { id: "gold", name: "Gold", group: "Bullion", ticker: "GC=F", unit: "USD/oz" },
  { id: "silver", name: "Silver", group: "Bullion", ticker: "SI=F", unit: "USD/oz" },
  { id: "copper", name: "Copper", group: "Metals", ticker: "HG=F", unit: "USD/lb" },
  { id: "aluminium", name: "Aluminium", group: "Metals", ticker: "ALI=F", unit: "USD/t" },
  { id: "usdinr", name: "USD / INR", group: "Currency", ticker: "INR=X", unit: "\u20B9 per $" }
];
var num = (meta, key) => {
  const v = meta?.[key];
  return typeof v === "number" && isFinite(v) ? v : null;
};
async function yahooChart(ticker) {
  const path = `/v8/finance/chart/${encodeURIComponent(ticker)}?range=5d&interval=1d&includePrePost=false`;
  for (const host of YAHOO_HOSTS) {
    try {
      const res = await fetch(`${host}${path}`, {
        headers: YAHOO_HEADERS,
        signal: AbortSignal.timeout(8e3)
      });
      if (!res.ok) continue;
      return await res.json();
    } catch {
      continue;
    }
  }
  return null;
}
async function one(spec) {
  const body = await yahooChart(spec.ticker);
  const meta = body?.chart?.result?.[0]?.meta;
  const price = num(meta, "regularMarketPrice");
  const prev = num(meta, "chartPreviousClose") ?? num(meta, "previousClose") ?? num(meta, "regularMarketPreviousClose");
  if (price == null || prev == null || prev <= 0) return null;
  return {
    id: spec.id,
    name: spec.name,
    group: spec.group,
    ticker: spec.ticker,
    unit: spec.unit,
    price,
    changePct: (price - prev) / prev * 100
  };
}
var cache = null;
var TTL_MS = 6e4;
function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=60"
    }
  });
}
async function getMacro(request) {
  if (request) {
    const q = new URL(request.url).searchParams;
    if (q.has("concall")) return concallResponse(request);
    if (q.has("peers") || q.has("suggest")) return peersResponse(request);
    const raw = (q.get("deps") ?? q.get("symbol") ?? "").trim().toUpperCase();
    if (raw) return depsResponse(request, raw);
  }
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) {
    return json({ quotes: cache.quotes, source: "cache", asOf: cache.at });
  }
  const quotes = (await Promise.all(SPECS.map(one))).filter((q) => q != null);
  if (!quotes.length) return json({ error: "commodity quotes unavailable", quotes: [] }, 502);
  cache = { at: now, quotes };
  return json({ quotes, source: "yahoo", asOf: now });
}
async function GET(request) {
  try {
    return await getMacro(request);
  } catch (err) {
    const message = err instanceof Error ? `${err.name}: ${err.message}` : "macro failed";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
    });
  }
}
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36";
var SYM_RE = /^[A-Z][A-Z0-9&-]{0,19}$/;
function jsonHeaders() {
  return {
    "Content-Type": "application/json",
    "Cache-Control": "no-store, max-age=0",
    "Access-Control-Allow-Origin": "*"
  };
}
function requestText(url, timeoutMs, headers) {
  return fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) }).then(async (res) => ({
    ok: res.ok,
    status: res.status,
    text: await res.text()
  }));
}
var HTML_HEADERS = { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" };
function cleanHtml(t) {
  return t.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}
function titleCase(s) {
  return s.replace(/[A-Za-z][A-Za-z]*/g, (w, offset) => {
    if (offset > 0 && /^(and|or|of|the|its|in)$/i.test(w)) return w.toLowerCase();
    return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  });
}
function mineAbout(html) {
  const ci = html.indexOf("company-profile");
  if (ci < 0) return null;
  const sec = html.slice(ci, ci + 9e3);
  const end = sec.search(/Read More/i);
  const scope = end > 0 ? sec.slice(0, end) : sec;
  const paras = [];
  for (const m of scope.matchAll(/<p[^>]*>([\s\S]{20,1500}?)<\/p>/gi)) {
    const t = m[1].replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
    if (t.length >= 60) paras.push(t);
    if (paras.length >= 2) break;
  }
  if (!paras.length || paras[0].length < 80) return null;
  const highlights = paras.length > 1 ? paras[1].split(/(?<=[.!?])\s+(?=[A-Z0-9("])/g).map((s) => s.trim()).filter((s) => s.length > 30 && s.length <= 200).slice(0, 4) : [];
  return { text: paras[0].slice(0, 600), highlights };
}
var SCHED_LABELS = [
  [/material cost/i, "Raw materials"],
  [/manufacturing cost/i, "Manufacturing"],
  [/employee cost/i, "Employee costs"],
  [/other cost/i, "Other costs"]
];
async function fetchCostSchedule(companyId) {
  for (const scope of ["&consolidated=", ""]) {
    try {
      const res = await requestText(
        `https://www.screener.in/api/company/${companyId}/schedules/?parent=Expenses&section=profit-loss${scope}`,
        8e3,
        { "User-Agent": UA, Accept: "*/*", "X-Requested-With": "XMLHttpRequest" }
      );
      if (!res.ok) continue;
      const j = JSON.parse(res.text);
      const years = Object.values(j).flatMap((v) => Object.keys(v ?? {})).filter((k) => /^Mar (19|20)\d\d$/.test(k)).sort();
      if (!years.length) continue;
      const latest = years[years.length - 1];
      const out = [];
      for (const [rawLabel, vals] of Object.entries(j)) {
        const v = Number(String(vals?.[latest] ?? "").replace(/%/g, "").trim());
        if (!isFinite(v) || v < 0.5 || v > 100) continue;
        const mapped = SCHED_LABELS.find(([re]) => re.test(rawLabel));
        out.push({ label: mapped ? mapped[1] : rawLabel.replace(/\s*%\s*$/, "").trim().slice(0, 40), pct: Math.round(v * 10) / 10 });
        if (out.length >= 8) break;
      }
      if (out.length >= 2) return out;
    } catch {
    }
  }
  return null;
}
function mineInputs(text, source) {
  const rows = [];
  const seen = /* @__PURE__ */ new Set();
  const re = /raw materials?\s+(?:such as|like|including)\s+([^.]{5,240})/gi;
  let m;
  while ((m = re.exec(text)) && rows.length < 20) {
    const evidence = m[0].slice(0, 240);
    for (const raw of m[1].split(/\s*,\s*/)) {
      let p = raw.replace(/\b(?:amongst|among)\s+others\b/gi, "").replace(/[.;]+$/g, "").trim();
      p = p.split(/\b(?:which|that)\b/i)[0].replace(/^(?:and|or)\s+/i, "").trim();
      if (p.length < 3 || p.length > 48) continue;
      if (/^(others|etc|other|including)$/i.test(p)) continue;
      if (!/[a-z]/i.test(p)) continue;
      const name = titleCase(p);
      const k = name.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      rows.push({
        name,
        symbol: null,
        side: "supplier",
        evidence,
        source,
        basis: "disclosed-report",
        amount: null,
        share: null
      });
    }
  }
  return rows;
}
var DROP = new Set("limited ltd private pvt company co the and of india indian group".split(" "));
function phraseOf(name) {
  return name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w && !DROP.has(w)).join(" ");
}
var companies = null;
async function loadCompanies(origin) {
  if (companies) return companies;
  try {
    const res = await fetch(new URL("/universe.json", origin).href, { signal: AbortSignal.timeout(8e3) });
    if (!res.ok) {
      companies = [];
      return companies;
    }
    const raw = await res.json();
    const ranked = (raw.stocks ?? []).filter((s) => s.symbol && s.name && (s.mktCap ?? 0) > 0).sort((a, b) => (b.mktCap ?? 0) - (a.mktCap ?? 0)).slice(0, 800);
    companies = ranked.map((s) => ({ symbol: s.symbol, name: s.name, phrase: phraseOf(s.name) })).filter((s) => s.phrase.length >= 8 && s.phrase.includes(" "));
    return companies;
  } catch {
    companies = [];
    return companies;
  }
}
function pushRow(rows, seen, row) {
  const k = `${row.side}|${(row.symbol ?? row.name).toLowerCase()}`;
  if (seen.has(k)) return;
  seen.add(k);
  rows.push(row);
}
function mineCounterparties(text, source, selfSym, selfPhrase, listed) {
  const rows = [];
  const seen = /* @__PURE__ */ new Set();
  const cos = listed.filter((c) => c.symbol !== selfSym && c.phrase !== selfPhrase);
  const flat = text.replace(/\s+/g, " ");
  const listRe = /(?:major\s+)?(?:customers?|clients?|buyers?|offtakers?|suppliers?|vendors?)\s+(?:include|includes|are|comprise|such as|:)\s+(.{8,240}?)(?:\.|$)/gi;
  let m;
  while (m = listRe.exec(flat)) {
    const side = /supplier|vendor/.test(m[0].toLowerCase()) ? "supplier" : "customer";
    const chunk = m[1];
    const evidence = m[0].slice(0, 240);
    for (const co of cos) {
      const re = new RegExp(`\\b${co.phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (!re.test(chunk)) continue;
      pushRow(rows, seen, {
        name: co.name,
        symbol: co.symbol,
        side,
        evidence,
        source,
        basis: "disclosed-report",
        amount: null,
        share: null
      });
    }
    for (const em of chunk.matchAll(/([A-Z][A-Za-z0-9&.'\- ]{2,50}?(?:Ltd|Limited|Private))/g)) {
      const name = em[1].replace(/\s+/g, " ").trim();
      if (selfPhrase && phraseOf(name) === selfPhrase) continue;
      pushRow(rows, seen, {
        name,
        symbol: null,
        side,
        evidence,
        source,
        basis: "disclosed-report",
        amount: null,
        share: null
      });
    }
  }
  return rows;
}
var FACTOR_MAP = [
  [/crude|petroleum product|palm oil/i, "Crude & edible-oil prices"],
  [/steel|iron ore|metal prices|aluminium|aluminum/i, "Steel & metal prices"],
  [/forex|\bdollar\b|currency|exchange rate|\brupee\b/i, "USD-INR / forex"],
  [/interest rate|borrowing cost|\brepo\b/i, "Interest rates"],
  [/monsoon|rainfall/i, "Monsoon"],
  [/tariff|customs duty|anti-dumping/i, "Trade tariffs"],
  [/regulat|subsidy|government policy/i, "Regulation & policy"],
  [/competit|market share|pricing pressure/i, "Competition"],
  [/\bdemand\b|cyclical|slowdown|downturn/i, "Demand cyclicality"],
  [/raw material|input cost|commodity/i, "Input costs"]
];
var RISK = /offset by|constrained by|exposed to|exposure to|sensitive to|susceptible|volatile|volatility|headwind|cyclical|slowdown|adverse|pressure|uncertain/i;
function mineFactors(text, source) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  const parts = text.split(/(?<=[.!?;])\s+(?=[A-Z0-9("])/g);
  for (const sent of parts) {
    if (sent.length < 40 || sent.length > 500) continue;
    const mk = RISK.exec(sent);
    if (!mk || mk.index == null) continue;
    for (const [re, label] of FACTOR_MAP) {
      const fm = re.exec(sent);
      if (!fm || fm.index == null || Math.abs(fm.index - mk.index) > 200) continue;
      if (seen.has(label)) break;
      seen.add(label);
      const at = Math.max(0, Math.min(fm.index, mk.index) - 40);
      out.push({ label, evidence: sent.slice(at, at + 220).trim(), source });
      break;
    }
    if (out.length >= 6) break;
  }
  return out;
}
async function buildEntry(symbol, origin) {
  const page = await requestText(`https://www.screener.in/company/${encodeURIComponent(symbol)}/`, 12e3, HTML_HEADERS);
  if (!page.ok) throw new Error(`Screener returned ${page.status}`);
  const html = page.text;
  const about = mineAbout(html);
  const selfName = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) ?? [])[1]?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() ?? symbol;
  const selfPhrase = phraseOf(selfName);
  const companyId = (html.match(/data-company-id="(\d+)"/) ?? [])[1] ?? null;
  const sources = [
    { label: "Screener company page", url: `https://www.screener.in/company/${symbol}/` }
  ];
  const ratingUrl = [...html.matchAll(/href="(https:\/\/(?:www\.crisil\.com|www\.icra\.in|www\.careratings\.com|www\.indiaratings\.co\.in)[^"]+)"/g)].map((m) => m[1].replace(/ /g, "%20")).filter((url) => /\.(pdf|html)/i.test(url) || /RatingDocs/i.test(url))[0] ?? null;
  const [costSplit, rating] = await Promise.all([
    companyId ? fetchCostSchedule(companyId) : Promise.resolve(null),
    ratingUrl ? requestText(ratingUrl, 8e3, HTML_HEADERS).catch(() => null) : Promise.resolve(null)
  ]);
  let text = "";
  let ratingLabel = "Rating rationale";
  if (rating && rating.ok && ratingUrl) {
    text = cleanHtml(rating.text);
    const agency = ratingUrl.includes("crisil") ? "CRISIL" : ratingUrl.includes("icra") ? "ICRA" : ratingUrl.includes("careratings") ? "CARE" : "India Ratings";
    ratingLabel = `${agency} rationale`;
    sources.push({ label: ratingLabel, url: ratingUrl });
  }
  const listed = await loadCompanies(origin);
  const suppliers = [...mineInputs(text, ratingLabel)];
  const customers = [];
  const named = mineCounterparties(text, ratingLabel, symbol, selfPhrase, listed);
  for (const row of named) (row.side === "supplier" ? suppliers : customers).push(row);
  const note = customers.length === 0 && /no single customer|diversified customer base/i.test(text) ? "No single customer contributes a material share of revenue \u2014 the book is diversified." : null;
  return {
    suppliers,
    customers,
    sources,
    checkedAt: (/* @__PURE__ */ new Date()).toISOString(),
    note,
    engineVersion: 6,
    about,
    costSplit,
    revenueGeo: null,
    factors: mineFactors(text, ratingLabel)
  };
}
async function depsResponse(request, symbol) {
  if (!SYM_RE.test(symbol)) {
    return new Response(JSON.stringify({ error: "missing or invalid symbol" }), { status: 400, headers: jsonHeaders() });
  }
  try {
    const entry = await buildEntry(symbol, request.url);
    return new Response(JSON.stringify({ symbol, entry }), { status: 200, headers: jsonHeaders() });
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "lookup failed" }),
      { status: 502, headers: jsonHeaders() }
    );
  }
}
var ALLOWED = /* @__PURE__ */ new Set(["p", "br", "strong", "b", "em", "i", "sup", "a", "ul", "li"]);
function sanitizeBrief(html) {
  let s = html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
  s = s.replace(/<a\b([^>]*)>/gi, (_full, attrs) => {
    const href = /href="([^"]+)"/i.exec(attrs)?.[1] ?? "";
    if (!/^https?:\/\//i.test(href)) return "<span>";
    return `<a href="${href.replace(/"/g, "")}" target="_blank" rel="noopener noreferrer">`;
  });
  s = s.replace(/<\/?([a-z0-9]+)(\s[^>]*)?>/gi, (full, tag) => {
    const t = tag.toLowerCase();
    if (t === "span") return full.startsWith("</") ? "" : "";
    if (!ALLOWED.has(t)) return "";
    if (full.startsWith("</")) return `</${t}>`;
    if (t === "a") return full;
    if (t === "br") return "<br>";
    return `<${t}>`;
  });
  return s.replace(/<span>/g, "").replace(/\s+\n/g, "\n").trim();
}
function divInner(html, className) {
  const re = new RegExp(`<div\\b[^>]*class="[^"]*\\b${className}\\b[^"]*"[^>]*>`, "i");
  const m = re.exec(html);
  if (!m) return null;
  let depth = 1;
  const tagRe = /<\/?div\b[^>]*>/gi;
  tagRe.lastIndex = m.index + m[0].length;
  let tm;
  while (tm = tagRe.exec(html)) {
    if (tm[0].startsWith("</")) depth -= 1;
    else depth += 1;
    if (depth === 0) return html.slice(m.index + m[0].length, tm.index);
  }
  return null;
}
function parseCompanyProfile(html) {
  const profileAt = html.indexOf('class="company-profile"');
  const slice = profileAt >= 0 ? html.slice(profileAt, profileAt + 12e4) : html;
  const about = divInner(slice, "about");
  const points = divInner(slice, "commentary");
  return {
    aboutHtml: about ? sanitizeBrief(about) : "",
    pointsHtml: points ? sanitizeBrief(points) : ""
  };
}
function decode(s) {
  return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ");
}
function innerText(html) {
  return decode(html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}
function openTagRe(tag, className) {
  return new RegExp(`<${tag}\\b[^>]*class="(?:[^"]*\\s)?${className}(?:\\s[^"]*)?"[^>]*>`, "i");
}
function removeClassBlocks(html, className, tag = "span") {
  const openRe = openTagRe(tag, className);
  let out = html;
  for (let guard = 0; guard < 40; guard += 1) {
    const m = openRe.exec(out);
    if (!m) break;
    const start = m.index;
    let depth = 1;
    const tagRe = new RegExp(`</?${tag}\\b[^>]*>`, "gi");
    tagRe.lastIndex = start + m[0].length;
    let closeEnd = -1;
    let tm;
    while (tm = tagRe.exec(out)) {
      if (tm[0].startsWith("</")) depth -= 1;
      else depth += 1;
      if (depth === 0) {
        closeEnd = tm.index + tm[0].length;
        break;
      }
    }
    if (closeEnd < 0) break;
    out = out.slice(0, start) + out.slice(closeEnd);
  }
  return out;
}
function firstBlockInner(html, className, tag = "span") {
  const openRe = openTagRe(tag, className);
  const m = openRe.exec(html);
  if (!m) return null;
  let depth = 1;
  const tagRe = new RegExp(`</?${tag}\\b[^>]*>`, "gi");
  tagRe.lastIndex = m.index + m[0].length;
  let tm;
  while (tm = tagRe.exec(html)) {
    if (tm[0].startsWith("</")) depth -= 1;
    else depth += 1;
    if (depth === 0) return html.slice(m.index + m[0].length, tm.index);
  }
  return null;
}
function peersSection(html) {
  const marker = html.indexOf('id="peers"');
  if (marker < 0) return null;
  const from = html.lastIndexOf("<section", marker);
  const next = html.indexOf("<section", marker + 1);
  return html.slice(from < 0 ? marker : from, next < 0 ? void 0 : next);
}
function slug(label) {
  return label.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "col";
}
function parseCell(raw) {
  const text = raw.replace(/\s+/g, " ").trim();
  if (!text || text === "\u2014" || text === "-" || text === "\u2013" || /^n\/?a$/i.test(text)) {
    return { text: "\u2014", value: null };
  }
  const cleaned = text.replace(/₹/g, "").replace(/,/g, "").replace(/%$/, "").trim();
  const n = Number(cleaned);
  return { text, value: Number.isFinite(n) ? n : null };
}
function columnFromHeader(thHtml, attrs, used) {
  const hintRaw = firstBlockInner(thHtml, "tooltip");
  const hint = hintRaw ? innerText(hintRaw) : null;
  const unitRaw = firstBlockInner(thHtml, "font-size-12");
  const unit = unitRaw ? innerText(unitRaw) : null;
  let body = removeClassBlocks(thHtml, "tooltip");
  body = removeClassBlocks(body, "font-size-12");
  const label = innerText(body);
  if (!label) return null;
  let id = `s:${slug(label)}`;
  let n = 2;
  while (used.has(id)) {
    id = `s:${slug(label)}-${n}`;
    n += 1;
  }
  used.add(id);
  const group = /data-column-group="key-insights"/.test(attrs) ? "key-insights" : "standard";
  return { id, label, unit: unit || null, hint, group };
}
function symbolFrom(html) {
  const m = html.match(/\/company\/([A-Za-z0-9][A-Za-z0-9&_.%-]{0,30})(?:\/|"|\?|#)/);
  if (!m) return null;
  try {
    const sym = decodeURIComponent(m[1]).replace(/\.NS$/i, "").toUpperCase();
    return /^[A-Z0-9&-]{1,20}$/.test(sym) ? sym : null;
  } catch {
    return null;
  }
}
function valueTds(rowHtml) {
  const tds = [...rowHtml.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
  return tds.slice(2);
}
function cellsFromRow(rowHtml, count) {
  const valueTdsOnly = valueTds(rowHtml);
  const cells = [];
  for (let i = 0; i < count; i += 1) {
    const td = valueTdsOnly[i];
    if (!td) {
      cells.push({ text: "\u2014", value: null });
      continue;
    }
    cells.push(parseCell(innerText(removeClassBlocks(td[2], "tooltip"))));
  }
  return cells;
}
function rowFrom(rowHtml, attrs, companyId, count) {
  const idm = attrs.match(/data-row-company-id="(\d+)"/);
  if (!idm) return null;
  const tds = [...rowHtml.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
  const nameHtml = tds[1]?.[2] ?? "";
  const noteRaw = firstBlockInner(nameHtml, "tooltip");
  const name = innerText(removeClassBlocks(nameHtml, "tooltip"));
  if (!name) return null;
  const self = companyId != null && idm[1] === companyId;
  return {
    companyId: idm[1],
    symbol: self ? null : symbolFrom(nameHtml),
    name,
    self,
    note: noteRaw ? innerText(noteRaw) : null,
    cells: cellsFromRow(rowHtml, count)
  };
}
function parsePeerComparison(html) {
  const section2 = peersSection(html);
  if (!section2) return null;
  const infoAt = html.indexOf('id="company-info"');
  const infoWin = infoAt >= 0 ? html.slice(Math.max(0, infoAt - 500), infoAt + 20) : "";
  const companyId = infoWin.match(/data-company-id="(\d+)"/)?.[1] ?? null;
  const header = section2.match(/<tr\b[^>]*>([\s\S]*?)<\/tr>/i);
  if (!header) return null;
  const ths = [...header[1].matchAll(/<th\b([^>]*)>([\s\S]*?)<\/th>/gi)];
  const nameTh = ths.find((th) => /\bclass="[^"]*\btext\b/.test(th[1]) && /wrap-to-column|company/i.test(th[2]));
  const nameHeader = nameTh ? innerText(nameTh[2]) : "Company";
  const used = /* @__PURE__ */ new Set();
  const columns = [];
  for (const th of ths) {
    if (/\bclass="[^"]*\btext\b/.test(th[1])) continue;
    const col = columnFromHeader(th[2], th[1], used);
    if (col) columns.push(col);
  }
  if (!columns.length) return null;
  const broad = section2.match(/title="Broad Industry"[^>]*>([\s\S]*?)<\/a>/i);
  const industry = section2.match(/title="Industry"[^>]*>([\s\S]*?)<\/a>/i);
  const rows = [];
  for (const tr of section2.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)) {
    if (!/data-row-company-id=/.test(tr[1])) continue;
    const row = rowFrom(tr[2], tr[1], companyId, columns.length);
    if (row) rows.push(row);
  }
  if (!rows.length) return null;
  const foot = section2.match(/<tfoot\b[^>]*>([\s\S]*?)<\/tfoot>/i);
  let medianLabel = "Median";
  let median = columns.map(() => ({ text: "\u2014", value: null }));
  if (foot) {
    const ftr = foot[1].match(/<tr\b[^>]*>([\s\S]*?)<\/tr>/i);
    if (ftr) {
      const tds = [...ftr[1].matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
      const labelTd = tds[1];
      if (labelTd) medianLabel = innerText(labelTd[2].split(/<div\b/i)[0]) || medianLabel;
      const medianValues = tds.slice(2);
      median = columns.map((_, i) => {
        const td = medianValues[i];
        return td ? parseCell(innerText(removeClassBlocks(td[2], "tooltip"))) : { text: "\u2014", value: null };
      });
    }
  }
  return {
    companyId,
    nameHeader: nameHeader || "Company",
    broad: broad ? innerText(broad[1]) : null,
    industry: industry ? innerText(industry[1]) : null,
    columns,
    rows,
    medianLabel,
    median
  };
}
var CONCALL_TTL = 6 * 3600 * 1e3;
var concallCache = /* @__PURE__ */ new Map();
function concallJson(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=3600",
      "Access-Control-Allow-Origin": "*"
    }
  });
}
async function screenerHtml(symbol) {
  const encoded = encodeURIComponent(symbol);
  for (const url of [
    `https://www.screener.in/company/${encoded}/consolidated/`,
    `https://www.screener.in/company/${encoded}/`
  ]) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": PEERS_UA, Accept: "text/html" },
        signal: AbortSignal.timeout(12e3)
      });
      if (!res.ok) continue;
      const html = await res.text();
      if (html.includes("documents concalls") || html.includes(">Announcements<") || html.includes("Annual Report")) return html;
    } catch {
    }
  }
  return null;
}
async function filingText(url) {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": PEERS_UA, Accept: "*/*", Referer: "https://www.screener.in/" },
      signal: AbortSignal.timeout(12e3)
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 5 || buf.subarray(0, 4).toString() !== "%PDF" || buf.length > 8e6) return null;
    const base = typeof __filename === "string" && __filename ? __filename : typeof import_meta.url === "string" && import_meta.url.startsWith("file:") ? import_meta.url : `${process.cwd()}/package.json`;
    const pdfParse = (0, import_node_module.createRequire)(base)("pdf-parse/lib/pdf-parse.js");
    const parsed = await pdfParse(buf);
    const text = String(parsed.text ?? "").replace(/ﬁ/g, "fi").replace(/ﬂ/g, "fl").replace(/[ \t]+/g, " ").trim();
    if (text.length < 200 || isFilingError(text)) return null;
    return text;
  } catch {
    return null;
  }
}
function pageName(html, symbol) {
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const text = h1 ? h1[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
  return text || symbol;
}
async function concallResponse(request) {
  const symbol = (new URL(request.url).searchParams.get("concall") ?? "").trim().toUpperCase();
  if (!PEERS_SYM.test(symbol)) return concallJson({ error: "missing or invalid symbol" }, 400);
  const hit = concallCache.get(symbol);
  if (hit && Date.now() - hit.at < CONCALL_TTL) return concallJson(hit.body);
  const html = await screenerHtml(symbol);
  if (!html) return concallJson({ error: "company page unavailable" }, 404);
  const docs = selectConcallDocs(html);
  const calls = [];
  let fetched = 0;
  for (const doc of docs) {
    if (calls.length >= 2 || fetched >= 3) break;
    fetched += 1;
    const kind = doc.kind === "ppt" ? "presentation" : "transcript";
    const text = await filingText(doc.url);
    const mined = text ? mineProse(doc.kind === "ppt" ? loosenSlides(text) : text) : null;
    const summary = mined?.summary && !isFilingError(mined.summary) ? mined.summary : "";
    if (!summary) continue;
    calls.push({
      period: doc.period,
      url: doc.url,
      eventDate: mined?.eventDate ?? null,
      summary,
      highlights: mined?.highlights ?? [],
      swot: mined?.swot ?? { willDo: [], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] },
      tone: mined?.tone ?? "mixed",
      kind
    });
  }
  if (!calls.length && docs[0]) {
    const doc = docs[0];
    calls.push({
      period: doc.period,
      url: doc.url,
      eventDate: null,
      summary: "",
      highlights: [],
      swot: { willDo: [], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] },
      tone: "mixed",
      kind: doc.kind === "ppt" ? "presentation" : "transcript"
    });
  }
  const withText = calls.filter((c) => c.summary);
  const annualLink = parseAnnualLink(html);
  const ratingLink = parseRatingLink(html);
  const body = {
    symbol,
    name: pageName(html, symbol),
    checkedAt: (/* @__PURE__ */ new Date()).toISOString(),
    readAt: withText.length ? (/* @__PURE__ */ new Date()).toISOString() : null,
    latest: withText[0] ?? null,
    prior: withText[1] ?? null,
    calls,
    annual: annualLink ? { label: annualLink.label, url: annualLink.url, year: annualLink.year, summary: "", highlights: [] } : null,
    rating: ratingLink ? { label: ratingLink.label, url: ratingLink.url, date: ratingLink.date, action: "update", summary: "" } : null,
    announcements: parseAnnouncements(html).map((a) => ({ ...a, summary: a.title })),
    impacts: [],
    newsMatches: [],
    transcriptUrl: docs.find((d) => d.kind === "transcript")?.url ?? docs[0]?.url ?? null
  };
  if (!calls.length && !body.announcements.length && !body.annual) {
    return concallJson({ error: "no concall on file" }, 404);
  }
  concallCache.set(symbol, { at: Date.now(), body });
  return concallJson(body);
}
var PEERS_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36";
var PEERS_SYM = /^[A-Z0-9&-]{1,20}$/;
var PEERS_TTL = 6 * 3600 * 1e3;
var pageCache = /* @__PURE__ */ new Map();
function peersJson(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store, max-age=0",
      "Access-Control-Allow-Origin": "*"
    }
  });
}
async function companyHtml(symbol) {
  const encoded = encodeURIComponent(symbol);
  for (const url of [
    `https://www.screener.in/company/${encoded}/consolidated/`,
    `https://www.screener.in/company/${encoded}/`
  ]) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": PEERS_UA, Accept: "text/html" },
        signal: AbortSignal.timeout(2e4)
      });
      if (!res.ok) continue;
      const html = await res.text();
      if (html.includes('id="peers"')) return html;
    } catch {
    }
  }
  return null;
}
async function suggest(q) {
  const term = q.replace(/[^\w\s./%+-]/g, " ").trim().slice(0, 60);
  if (term.length < 2) return peersJson([]);
  try {
    const res = await fetch(`https://www.screener.in/api/ratio/search/?q=${encodeURIComponent(term)}`, {
      headers: { "User-Agent": PEERS_UA, Accept: "application/json" },
      signal: AbortSignal.timeout(8e3)
    });
    if (!res.ok) return peersJson([]);
    const data = await res.json();
    const out = (Array.isArray(data) ? data : []).filter((r) => typeof r?.name === "string").slice(0, 8).map((r) => ({ name: r.name, description: r.description ?? "", unit: r.unit ?? "" }));
    return peersJson(out);
  } catch {
    return peersJson([]);
  }
}
async function peersResponse(request) {
  const url = new URL(request.url);
  const q = url.searchParams.get("suggest");
  if (q != null) return suggest(q);
  const symbol = (url.searchParams.get("peers") ?? "").trim().toUpperCase();
  if (!PEERS_SYM.test(symbol)) {
    return peersJson({ error: "missing or invalid symbol" }, 400);
  }
  const hit = pageCache.get(symbol);
  if (hit && Date.now() - hit.at < PEERS_TTL) return peersJson(hit.body);
  const html = await companyHtml(symbol);
  const parsed = html ? parsePeerComparison(html) : null;
  if (!parsed) return peersJson({ error: "peer comparison unavailable" }, 404);
  for (const row of parsed.rows) {
    if (row.self) row.symbol = symbol;
  }
  const body = { ...parsed, profile: parseCompanyProfile(html ?? "") };
  pageCache.set(symbol, { at: Date.now(), body });
  return peersJson(body);
}
var AI_URL = "https://text.pollinations.ai/openai";
var readCache = /* @__PURE__ */ new Map();
var READ_TTL = 24 * 3600 * 1e3;
function aiJson(body, status = 200, cache2 = false) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": cache2 ? "public, max-age=86400" : "no-store",
      "Access-Control-Allow-Origin": "*"
    }
  });
}
function allowedFilingUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    return host === "bseindia.com" || host.endsWith(".bseindia.com") || host === "nseindia.com" || host.endsWith(".nseindia.com") || host === "screener.in" || host.endsWith(".screener.in");
  } catch {
    return false;
  }
}
function retrySeconds(res) {
  const n = Number(res.headers.get("retry-after"));
  if (Number.isFinite(n) && n > 0) return Math.min(90, Math.ceil(n));
  return 45;
}
async function freeAi(system, user) {
  try {
    const res = await fetch(AI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        model: "openai-fast",
        messages: [
          { role: "system", content: system },
          { role: "user", content: user.slice(0, 14e3) }
        ],
        stream: false
      }),
      signal: AbortSignal.timeout(18e3)
    });
    if (res.status === 402 || res.status === 429) return { retrySec: retrySeconds(res) };
    if (!res.ok) return null;
    const json2 = await res.json();
    const content = json2.choices?.[0]?.message?.content;
    return typeof content === "string" && content.trim() ? { text: content } : null;
  } catch {
    return null;
  }
}
function sideOf(value) {
  if (!value || typeof value !== "object") return null;
  const row = value;
  const symbol = typeof row.symbol === "string" ? row.symbol.trim().toUpperCase() : "";
  if (!PEERS_SYM.test(symbol)) return null;
  const summary = typeof row.summary === "string" ? row.summary.replace(/\s+/g, " ").trim().slice(0, 500) : "";
  if (summary.length < 20) return null;
  const period = typeof row.period === "string" ? row.period.slice(0, 24) : null;
  const points = Array.isArray(row.points) ? row.points.filter((p) => typeof p === "string").map((p) => p.replace(/\s+/g, " ").trim().slice(0, 180)).filter((p) => p.length > 8).slice(0, 4) : [];
  return { symbol, period, summary, points };
}
function sides(value, n) {
  if (!Array.isArray(value) || value.length !== n) return null;
  const out = [];
  for (const item of value) {
    const side = sideOf(item);
    if (!side) return null;
    out.push(side);
  }
  return out;
}
async function readAi(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return aiJson({ error: "invalid body" }, 400);
  }
  const url = typeof body.url === "string" ? body.url.trim() : "";
  if (!allowedFilingUrl(url)) return aiJson({ error: "unsupported filing" }, 400);
  const hit = readCache.get(url);
  if (hit && Date.now() - hit.at < READ_TTL) return aiJson(hit.brief, 200, true);
  const pdf = await filingText(url);
  const transcript = pdf ? transcriptSlice(pdf) : "";
  const excerpt = typeof body.excerpt === "string" ? body.excerpt.replace(/\s+/g, " ").trim().slice(0, 8e3) : "";
  const source = transcript.length >= 200 ? transcript : excerpt;
  const from = transcript.length >= 200 ? "transcript" : "extract";
  if (source.length < 80) return aiJson({ error: "transcript unreadable" }, 404);
  const reply = await freeAi(READ_SYSTEM, `Source:
${source}`);
  if (!reply) return aiJson({ error: "reader unavailable" }, 502);
  if ("retrySec" in reply) return aiJson({ error: "cooling", retrySec: reply.retrySec }, 429);
  const brief = parseAiBrief(reply.text, from);
  if (!brief) return aiJson({ error: "reader returned an unusable brief" }, 502);
  readCache.set(url, { at: Date.now(), brief });
  return aiJson(brief, 200, true);
}
async function compareAi(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return aiJson({ error: "invalid body" }, 400);
  }
  const company = sides(body.company, 2);
  const competitors = sides(body.competitors, 2);
  if (!company || !competitors) return aiJson({ error: "need two company calls and two competitor calls" }, 400);
  if (company[0].symbol !== company[1].symbol) return aiJson({ error: "the two company calls must be the same symbol" }, 400);
  if (competitors[0].symbol === competitors[1].symbol || competitors.some((c) => c.symbol === company[0].symbol)) {
    return aiJson({ error: "pick two other companies" }, 400);
  }
  const reply = await freeAi(COMPARE_SYSTEM, comparePrompt(company, competitors));
  if (!reply) return aiJson({ error: "reader unavailable" }, 502);
  if ("retrySec" in reply) return aiJson({ error: "cooling", retrySec: reply.retrySec }, 429);
  const compared = parseAiCompare(reply.text);
  if (!compared) return aiJson({ error: "reader returned an unusable comparison" }, 502);
  return aiJson(compared);
}
async function POST(request) {
  const mode = new URL(request.url).searchParams.get("concallAi");
  if (mode === "read") return readAi(request);
  if (mode === "compare") return compareAi(request);
  return aiJson({ error: "unsupported" }, 404);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  GET,
  POST
});
