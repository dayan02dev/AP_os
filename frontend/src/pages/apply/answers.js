// Answers of the TIR / VIP application wizards: checks per step, the DB row
// <-> wizard value conversion, and the CV pre-fill.
//
// Wizard values are keyed like the spec (spec.js): mostly DB columns. Value
// shapes: text answers are strings, choices strings, ticks booleans, the
// co-founder answer one line per person, rows tables [{name, amount, mode}],
// attachments the stored file entries ({file_uuid, name, size, …}); a file
// picked but not uploaded yet is {name, size, file}, and one lost to a page
// reload before the account existed is {name, size, missing: true}.

import { checkPasswordRules } from "../../validators.jsx";
import { visibleFields } from "../signup/tracks.js";
import { DPIIT_LEGACY, LOCAL_KEYS } from "./spec.js";

export const MISSING = "Please answer this question.";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[\d\s\-().]{7,24}$/;
const LIST_KEYS = new Set(["basic_teammates", "sip_founders", "rdi_investors"]);

const str = (v) => (v == null ? "" : String(v));
const digits = (v) => (str(v).match(/\d/g) || []).length;
const fmt = (n) => Number(n).toLocaleString("en-IN");

export const countWords = (v) => (str(v).trim() ? str(v).trim().split(/\s+/).length : 0);

/** "5,00,00,000" / "₹ 50 00 000" → 50000000; null when not a whole rupee amount. */
export function parseMoney(v) {
  const s = str(v).replace(/[₹,\s]/g, "");
  if (!/^\d+$/.test(s)) return null;
  return Number(s);
}

const num = (v) => parseFloat(str(v).replace(/[^0-9.]/g, "")) || 0;

export function rowsTotal(rows) {
  return (rows || []).reduce((a, r) => a + num(r.amount), 0);
}

/** The rows table footer: "60% — 40% unallocated", "₹55,00,000". */
export function rowsTotalLabel(rows, unit) {
  const tot = rowsTotal(rows);
  if (unit !== "%") return tot ? `₹${fmt(tot)}` : "—";
  const round = (x) => Math.round(x * 100) / 100;
  let label = `${round(tot)}%`;
  if (tot && Math.abs(tot - 100) > 0.01) label += tot > 100 ? " — over 100%" : ` — ${round(100 - tot)}% unallocated`;
  return label;
}

const blankRow = (r) => !str(r?.name).trim() && !str(r?.amount).trim() && !r?.mode;

/** A link as saved: https:// added when the scheme was left out. */
export function normalizeUrl(v) {
  const s = str(v).trim();
  if (!s) return null;
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}

function validUrl(v) {
  try {
    const u = new URL(normalizeUrl(v));
    return /^https?:$/.test(u.protocol) && u.hostname.includes(".");
  } catch {
    return false;
  }
}

/** "name, phone, organisation, email" lines → basic_teammates entries. */
export function parseTeam(text) {
  return str(text)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, i) => {
      const p = line.split(",").map((x) => x.trim());
      return {
        id: String(i + 1),
        fullName: p[0] || "",
        phone: p[1] || "",
        org: p.length > 3 ? p.slice(2, -1).join(", ") : "",
        email: p.length > 3 ? p[p.length - 1] : "",
        inviteSent: false,
      };
    });
}

export function formatTeam(list) {
  return (Array.isArray(list) ? list : [])
    .map((t) => [t.fullName, t.phone, t.org, t.email].map((x) => str(x).trim()).join(", "))
    .join("\n");
}

const fileItems = (v) => (Array.isArray(v) ? v : v ? [v] : []);

function blank(f, v) {
  if (f.kind === "check") return !v;
  if (f.kind === "rows") return !(v || []).some((r) => !blankRow(r));
  if (f.kind === "file") return !fileItems(v).some((it) => !it.missing);
  if (Array.isArray(v)) return v.length === 0;
  return !str(v).trim();
}

function fieldError(f, v, values) {
  if (f.kind === "file" && fileItems(v).some((it) => it.missing)) return "Attach this file again: files aren't kept when the page reloads.";
  if (blank(f, v)) return f.req ? MISSING : null;
  const s = str(v).trim();
  switch (f.kind) {
    case "email":
      return EMAIL_RE.test(s) ? null : "Enter a valid email address.";
    case "tel":
      return PHONE_RE.test(s) && digits(s) >= 7 && digits(s) <= 15 ? null : "Enter a valid phone number.";
    case "url":
      if (!validUrl(s)) return "Enter a valid link, starting with https://";
      if (f.site && !new URL(normalizeUrl(s)).hostname.toLowerCase().endsWith(f.site)) {
        return `Enter your ${f.label} profile link, like ${f.ph}`;
      }
      return null;
    case "date":
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "Enter a valid date.";
      return s > new Date().toISOString().slice(0, 10) ? "The date can't be in the future." : null;
    case "password":
      if (f.key === "password2") return v !== values.password ? "The two passwords do not match." : null;
      if (s.length < 8) return "Use at least 8 characters.";
      return checkPasswordRules(v).every((r) => r.passed)
        ? null
        : "Use at least 8 characters, with an uppercase and a lowercase letter, a number and a symbol.";
    case "rows": {
      const rows = v.filter((r) => !blankRow(r));
      if (rows.some((r) => !str(r.name).trim() || !str(r.amount).trim() || !r.mode)) {
        return `Fill in every line: ${f.cfg.h1.toLowerCase()}, ${f.cfg.h2.replace(/ \(.*\)$/, "").toLowerCase()} and ${f.cfg.h3.toLowerCase()}.`;
      }
      if (f.cfg.unit === "%") {
        if (rows.some((r) => !/^\d+(\.\d+)?$/.test(str(r.amount).trim()) || num(r.amount) <= 0 || num(r.amount) > 100)) {
          return "Enter each share as a number between 0 and 100, like 40.";
        }
        if (rowsTotal(rows) > 100.01) return "The shares add up to more than 100%.";
        return null;
      }
      return rows.some((r) => !(parseMoney(r.amount) > 0)) ? "Enter each amount in rupees, like 50,00,000." : null;
    }
    default:
      break;
  }
  if (f.money) return parseMoney(s) > 0 ? null : "Enter an amount in rupees, like 5,00,00,000.";
  if (f.team) {
    const team = parseTeam(s);
    if (team.length > f.maxLines) return `Add up to ${f.maxLines} people.`;
    if (team.some((t) => !t.fullName || !t.phone || !t.org || !EMAIL_RE.test(t.email))) {
      return "Put each person on one line: name, phone, current organisation, email.";
    }
  }
  if (f.maxChars && s.length > f.maxChars) return `Keep this under ${fmt(f.maxChars)} characters (now ${fmt(s.length)}).`;
  if (f.minWords && countWords(s) < f.minWords) {
    return `Write at least ${f.minWords} words (now ${countWords(s)}).`;
  }
  return null;
}

/** Errors of one step's visible questions: { key: message }. */
export function stepErrors(step, values) {
  const errors = {};
  for (const f of visibleFields(step, values)) {
    if (f.kind === "note") continue;
    const msg = fieldError(f, values[f.key], values);
    if (msg) errors[f.key] = msg;
  }
  return errors;
}

/** Index (0-based) of the first step with errors, and its errors; null when all pass. */
export function firstInvalidStep(steps, values) {
  for (let i = 0; i < steps.length; i += 1) {
    const errors = stepErrors(steps[i], values);
    if (Object.keys(errors).length) return { index: i, errors };
  }
  return null;
}

// ── Saving ─────────────────────────────────────────────────────────────────

function toColumn(f, v) {
  if (f.kind === "check") return !!v;
  if (f.key === "basic_teammates") return parseTeam(v);
  if (f.key === "sip_founders") {
    return (v || []).filter((r) => !blankRow(r)).map((r, i) => ({ id: String(i + 1), name: str(r.name).trim(), share: num(r.amount), type: r.mode }));
  }
  if (f.key === "rdi_investors") {
    return (v || []).filter((r) => !blankRow(r)).map((r) => ({ name: str(r.name).trim(), amount_inr: parseMoney(r.amount), mode: r.mode }));
  }
  if (f.money) return parseMoney(v);
  if (f.kind === "url") return normalizeUrl(v);
  const s = str(v).trim();
  if (!s) return null;
  return f.kind === "email" ? s.toLowerCase() : s;
}

/**
 * The PATCH body for the given steps: every saved question of those steps,
 * with hidden ones cleared (null, or [] for list answers) so an answer to a
 * question that no longer applies is never sent. Attachments are saved by
 * their own upload endpoints and are left out.
 */
export function patchFor(steps, values) {
  const patch = {};
  for (const step of steps) {
    for (const f of step.fields) {
      if (LOCAL_KEYS.has(f.key) || f.kind === "file" || f.kind === "note") continue;
      const shown = !f.show || f.show(values);
      patch[f.key] = shown ? toColumn(f, values[f.key]) : LIST_KEYS.has(f.key) ? [] : null;
    }
  }
  return patch;
}

/** Wizard values from a saved draft row. */
export function valuesFromRow(steps, row) {
  const values = {};
  if (!row) return values;
  for (const step of steps) {
    for (const f of step.fields) {
      if (LOCAL_KEYS.has(f.key)) continue;
      const v = row[f.key];
      if (v == null) continue;
      if (f.key === "basic_teammates") values[f.key] = formatTeam(v);
      else if (f.key === "sip_founders") values[f.key] = v.map((r) => ({ name: str(r.name), amount: r.share == null ? "" : String(r.share), mode: r.type || "" }));
      else if (f.key === "rdi_investors") values[f.key] = v.map((r) => ({ name: str(r.name), amount: r.amount_inr == null ? "" : fmt(r.amount_inr), mode: r.mode || "" }));
      else if (f.key === "basic_dpiit_registered") values[f.key] = DPIIT_LEGACY[v] || v;
      else if (f.money) values[f.key] = fmt(v);
      else if (f.kind === "check") values[f.key] = !!v;
      else if (f.kind === "file") {
        if (Array.isArray(v) ? v.length : true) values[f.key] = v;
      } else values[f.key] = typeof v === "string" ? v : String(v);
    }
  }
  return values;
}

/** Index of the step a saved current_section points at (0 when unknown). */
export function stepIndexFor(steps, section) {
  const i = steps.findIndex((s) => s.slug === section);
  return i < 0 ? 0 : i;
}

/** Index of the step asking `key`, or -1. */
export function stepOfKey(steps, key) {
  const k = key === "resume_file_id" ? "cv" : key;
  return steps.findIndex((s) => s.fields.some((f) => f.key === k));
}

// ── Local (anonymous) copy ─────────────────────────────────────────────────

/** Values safe for localStorage: files picked but not uploaded keep only their name. */
export function storableValues(values) {
  const out = {};
  for (const [k, v] of Object.entries(values)) {
    if (k === "password" || k === "password2") continue;
    const strip = (it) => (it && it.file ? { name: it.name, size: it.size, missing: true } : it);
    out[k] = Array.isArray(v) && v.some((it) => it?.file) ? v.map(strip) : v?.file ? strip(v) : v;
  }
  return out;
}

// ── CV pre-fill ────────────────────────────────────────────────────────────

const DEGREE_RANK = { PhD: 3, "Master's Degree": 2, "Bachelor's Degree": 1, "Self-taught / Other": 0 };

function classifyDegree(raw) {
  const s = str(raw).toLowerCase();
  if (!s.trim()) return null;
  if (/ph\.?d|doctor|d\.phil/.test(s)) return "PhD";
  if (/master|msc|m\.s|m\.tech|mtech|mba|m\.e\.|m\.a\.|post-?graduate/.test(s)) return "Master's Degree";
  if (/bachelor|b\.tech|btech|bsc|b\.sc|b\.e\.|b\.a\.|b\.com|undergrad/.test(s)) return "Bachelor's Degree";
  return "Self-taught / Other";
}

/** The highest degree in the parsed education list, as a degree answer. */
export function degreeFromCv(education) {
  let best = null;
  for (const e of Array.isArray(education) ? education : []) {
    const d = classifyDegree(`${e?.degree || ""} ${e?.field || ""}`);
    if (d && (!best || DEGREE_RANK[d] > DEGREE_RANK[best])) best = d;
  }
  return best;
}

/**
 * Fill empty answers from a parsed CV. `fill` lists the keys the wizard
 * pre-fills (for VIP the organisation is the company, so not from the CV).
 */
export function prefillFromCv(values, parsed, fill) {
  if (!parsed) return values;
  const work = Array.isArray(parsed.work_experience) ? parsed.work_experience[0] : null;
  const found = {
    basic_full_name: parsed.full_name,
    basic_email: parsed.email,
    basic_phone: parsed.phone,
    basic_org: work?.company || parsed.location,
    basic_degree: degreeFromCv(parsed.education),
    linkedin_url: parsed.linkedin_url,
    github_url: parsed.github_url,
  };
  const next = { ...values };
  for (const k of fill) {
    if (found[k] && !str(next[k]).trim()) next[k] = String(found[k]).trim();
  }
  return next;
}
