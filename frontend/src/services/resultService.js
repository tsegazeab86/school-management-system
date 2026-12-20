// src/services/resultService.js
// Grading, pass/fail, ranking, and result lifecycle. No JSX.

import { buildResultSampleData } from "../data/resultSampleData";
import * as examSvc from "./examinationService";

export const RESULTS_KEY = "sms.results.v1";
export const GRADING_KEY = "sms.gradingScale.v1";

// Default configurable scale (replace by editing GRADING_KEY in localStorage).
export const DEFAULT_GRADING_SCALE = [
  { min: 90, max: 100, letter: "A+", remark: "Excellent" },
  { min: 85, max: 89.999, letter: "A", remark: "Very Good" },
  { min: 75, max: 84.999, letter: "B", remark: "Good" },
  { min: 65, max: 74.999, letter: "C", remark: "Satisfactory" },
  { min: 50, max: 64.999, letter: "D", remark: "Pass" },
  { min: 0, max: 49.999, letter: "F", remark: "Fail" },
];

function read(key, fb) {
  try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : fb; }
  catch { return fb; }
}
function write(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} }
function uid(p = "rs") { return `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`; }

function ensureSeed() {
  if (localStorage.getItem(GRADING_KEY) === null) write(GRADING_KEY, DEFAULT_GRADING_SCALE);
  if (localStorage.getItem(RESULTS_KEY) === null) {
    write(RESULTS_KEY, buildResultSampleData() || []);
  }
}
ensureSeed();

export function getGradingScale() { return read(GRADING_KEY, DEFAULT_GRADING_SCALE); }
export function setGradingScale(scale) { write(GRADING_KEY, scale); }

export function getResults() { return read(RESULTS_KEY, []); }

export function getResultsForExamination(examinationId) {
  return getResults().filter((r) => r.examinationId === examinationId);
}

// Compute letter grade from percentage
export function letterFor(percent) {
  const scale = getGradingScale();
  const band = scale.find((b) => percent >= b.min && percent <= b.max);
  return band ? { letter: band.letter, remark: band.remark } : { letter: "-", remark: "" };
}

// ---------- validation ----------
export function validateResult(data, exam, currentId = null) {
  const e = {};
  if (!data.examinationId) e.examinationId = "Examination is required.";
  if (!data.studentId) e.studentId = "Student is required.";
  if (exam) {
    if (data.obtained == null || data.obtained === "")
      e.obtained = "Obtained marks are required (use Absent flag if student was absent).";
    else {
      const n = Number(data.obtained);
      if (!Number.isFinite(n)) e.obtained = "Obtained marks must be a number.";
      else if (n < 0) e.obtained = "Obtained marks cannot be negative.";
      else if (n > Number(exam.totalMarks))
        e.obtained = `Obtained marks cannot exceed ${exam.totalMarks}.`;
    }
  }
  const dup = getResults().find(
    (r) =>
      r.examinationId === data.examinationId &&
      r.studentId === data.studentId &&
      r.id !== currentId,
  );
  if (dup) e.studentId = "This student already has a result for this examination.";
  return e;
}

// ---------- CRUD ----------
export function upsertResult(data) {
  const exam = examSvc.getExaminationById(data.examinationId);
  if (!exam) throw new Error("Examination not found");
  const existing = getResults().find(
    (r) => r.examinationId === data.examinationId && r.studentId === data.studentId,
  );
  const errs = validateResult(data, exam, existing?.id);
  if (Object.keys(errs).length) { const e = new Error("Validation failed"); e.errors = errs; throw e; }

  const obtained = data.absent ? null : Number(data.obtained);
  const percent =
    obtained == null ? null : round((obtained / Number(exam.totalMarks)) * 100, 2);
  const g = percent == null ? { letter: "ABS", remark: "Absent" } : letterFor(percent);
  const pass = percent == null ? false : percent >= (Number(exam.passMarks) / Number(exam.totalMarks)) * 100;

  const now = new Date().toISOString();
  const record = {
    id: existing?.id || uid(),
    examinationId: data.examinationId,
    studentId: String(data.studentId),
    obtained,
    absent: !!data.absent,
    percentage: percent,
    letter: g.letter,
    remark: data.remark || g.remark,
    passed: pass,
    status: data.status || "Draft",
    enteredAt: existing?.enteredAt || now,
    updatedAt: now,
  };
  const all = getResults();
  if (existing) {
    const i = all.findIndex((r) => r.id === existing.id);
    all[i] = record;
  } else {
    all.push(record);
  }
  write(RESULTS_KEY, all);
  return record;
}

export function deleteResult(id) {
  write(RESULTS_KEY, getResults().filter((r) => r.id !== id));
}

export function setResultStatus(id, status) {
  const all = getResults();
  const i = all.findIndex((r) => r.id === id);
  if (i === -1) return;
  all[i] = { ...all[i], status, updatedAt: new Date().toISOString() };
  write(RESULTS_KEY, all);
}

// ---------- ranking (competition ranking) ----------
// Returns [{studentId, percentage, rank}] excluding absent/incomplete.
export function rankResults(results) {
  const scored = results
    .filter((r) => r.percentage != null && !r.absent)
    .sort((a, b) => b.percentage - a.percentage);
  const out = [];
  let lastPct = null;
  let lastRank = 0;
  scored.forEach((r, idx) => {
    const rank = r.percentage === lastPct ? lastRank : idx + 1;
    out.push({ studentId: r.studentId, percentage: r.percentage, rank });
    lastPct = r.percentage;
    lastRank = rank;
  });
  return out;
}

// ---------- statistics ----------
export function getResultStats() {
  const all = getResults();
  const scored = all.filter((r) => r.percentage != null && !r.absent);
  const passed = scored.filter((r) => r.passed).length;
  const failed = scored.length - passed;
  const avg = scored.length
    ? round(scored.reduce((s, r) => s + r.percentage, 0) / scored.length, 2)
    : null;
  const byGrade = {};
  const bySubject = {};
  all.forEach((r) => {
    const exam = examSvc.getExaminationById(r.examinationId);
    if (!exam) return;
    byGrade[exam.grade] = (byGrade[exam.grade] || 0) + 1;
    bySubject[exam.subjectId] = (bySubject[exam.subjectId] || 0) + 1;
  });
  return {
    total: all.length,
    published: all.filter((r) => r.status === "Published").length,
    draft: all.filter((r) => r.status === "Draft").length,
    submitted: all.filter((r) => r.status === "Submitted").length,
    approved: all.filter((r) => r.status === "Approved").length,
    absent: all.filter((r) => r.absent).length,
    pending: all.filter((r) => r.percentage == null && !r.absent).length,
    passed,
    failed,
    avg,
    highest: scored.length ? Math.max(...scored.map((r) => r.percentage)) : null,
    lowest: scored.length ? Math.min(...scored.map((r) => r.percentage)) : null,
    passRate: scored.length ? round((passed / scored.length) * 100, 2) : null,
    byGrade,
    bySubject,
  };
}

function round(n, d = 2) { return Math.round(n * Math.pow(10, d)) / Math.pow(10, d); }