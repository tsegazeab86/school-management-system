// src/services/examinationService.js
// All examination business logic. No JSX. Safe to later swap localStorage
// for Express/MySQL — every read/write goes through read()/write().

import { buildExaminationSampleData } from "../data/examinationSampleData";
import * as subjectSvc from "./subjectService";

export const EXAMS_KEY = "sms.examinations.v1";
export const TYPES_KEY = "sms.examinationTypes.v1";
export const TERMS_KEY = "sms.academicTerms.v1";

export const EXAM_TYPES = [
  "Quiz", "Monthly Examination", "Unit Test", "Continuous Assessment",
  "Assignment", "Practical Examination", "Midterm Examination",
  "Model Examination", "Semester Examination", "Final Examination",
];
export const EXAM_STATUSES = ["Draft", "Scheduled", "Ongoing", "Completed", "Published", "Cancelled"];
export const DEFAULT_TERMS = ["Term 1", "Term 2", "Term 3"];

function read(key, fb) {
  try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : fb; }
  catch { return fb; }
}
function write(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ }
}
function uid(p = "ex") { return `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`; }

// ---------- bootstrap ----------
function ensureSeed() {
  if (localStorage.getItem(EXAMS_KEY) === null) {
    write(EXAMS_KEY, buildExaminationSampleData() || []);
  }
  if (localStorage.getItem(TYPES_KEY) === null) write(TYPES_KEY, EXAM_TYPES);
  if (localStorage.getItem(TERMS_KEY) === null) write(TERMS_KEY, DEFAULT_TERMS);
}
ensureSeed();

// ---------- reads ----------
export function getExaminations() { return read(EXAMS_KEY, []); }
export function getExaminationTypes() { return read(TYPES_KEY, EXAM_TYPES); }
export function getTerms() { return read(TERMS_KEY, DEFAULT_TERMS); }
export function getExaminationById(id) {
  return getExaminations().find((e) => e.id === id) || null;
}

// ---------- validation ----------
export function validateExamination(data, currentId = null) {
  const e = {};
  if (!data.title?.trim()) e.title = "Title is required.";
  if (!data.code?.trim()) e.code = "Code is required.";
  else if (!/^[A-Z0-9-]{2,16}$/i.test(data.code)) e.code = "Code must be 2–16 alphanumerics or dashes.";
  else if (
    getExaminations().some(
      (x) => x.code?.toUpperCase() === data.code.toUpperCase() && x.id !== currentId,
    )
  )
    e.code = "This code is already used by another examination.";
  if (!data.type) e.type = "Type is required.";
  if (!data.academicYear) e.academicYear = "Academic year is required.";
  if (!data.term) e.term = "Term is required.";
  if (!data.grade) e.grade = "Grade is required.";
  if (!data.section) e.section = "Section is required.";
  if (!data.subjectId) e.subjectId = "Subject is required.";
  if (!data.date) e.date = "Date is required.";
  if (!data.startTime) e.startTime = "Start time is required.";
  if (!data.endTime) e.endTime = "End time is required.";
  if (data.startTime && data.endTime && data.startTime >= data.endTime)
    e.endTime = "End time must be after start time.";
  if (!Number.isFinite(Number(data.totalMarks)) || Number(data.totalMarks) <= 0)
    e.totalMarks = "Total marks must be a positive number.";
  if (!Number.isFinite(Number(data.passMarks)) || Number(data.passMarks) < 0)
    e.passMarks = "Pass marks cannot be negative.";
  else if (Number(data.passMarks) > Number(data.totalMarks))
    e.passMarks = "Pass marks cannot exceed total marks.";
  if (!data.status) e.status = "Status is required.";

  // Subject must actually be assigned to this grade
  if (data.subjectId && data.grade) {
    const subj = subjectSvc.getSubjectById(data.subjectId);
    if (subj && !(subj.grades || []).includes(Number(data.grade)))
      e.subjectId = `"${subj.name}" is not offered to Grade ${data.grade}.`;
  }
  return e;
}

// ---------- conflicts ----------
export function detectConflicts(candidate, ignoreId = null) {
  const all = getExaminations().filter(
    (x) => x.id !== ignoreId && x.status !== "Cancelled",
  );
  const conflicts = [];
  all.forEach((x) => {
    if (x.date !== candidate.date) return;
    const overlap = candidate.startTime < x.endTime && candidate.endTime > x.startTime;
    if (!overlap) return;
    if (candidate.room && x.room && candidate.room === x.room)
      conflicts.push(`Room "${candidate.room}" is already in use by "${x.title}".`);
    if (candidate.teacherId && x.teacherId && String(candidate.teacherId) === String(x.teacherId))
      conflicts.push(`Teacher is already assigned to "${x.title}" at the same time.`);
    if (
      candidate.grade === x.grade &&
      candidate.section === x.section
    )
      conflicts.push(`Section ${candidate.grade}-${candidate.section} already has "${x.title}" at that time.`);
  });
  return conflicts;
}

// ---------- CRUD ----------
export function createExamination(data) {
  const errs = validateExamination(data);
  if (Object.keys(errs).length) { const e = new Error("Validation failed"); e.errors = errs; throw e; }
  const now = new Date().toISOString();
  const record = {
    id: uid(),
    ...data,
    code: data.code.toUpperCase(),
    grade: Number(data.grade),
    totalMarks: Number(data.totalMarks),
    passMarks: Number(data.passMarks),
    duration: Number(data.duration) || 0,
    createdAt: now,
    updatedAt: now,
    history: [{ action: "Created", at: now }],
  };
  const all = getExaminations();
  all.push(record);
  write(EXAMS_KEY, all);
  return record;
}

export function updateExamination(id, patch) {
  const all = getExaminations();
  const i = all.findIndex((x) => x.id === id);
  if (i === -1) throw new Error("Examination not found");
  const before = all[i];
  const next = {
    ...before, ...patch,
    updatedAt: new Date().toISOString(),
    history: [...(before.history || []), { action: `Updated: ${Object.keys(patch).join(", ")}`, at: new Date().toISOString() }],
  };
  all[i] = next;
  write(EXAMS_KEY, all);
  return next;
}

export function deleteExamination(id) {
  const x = getExaminationById(id);
  if (!x) return;
  if (x.status === "Published")
    throw new Error("Published examinations cannot be deleted. Unpublish first.");
  write(EXAMS_KEY, getExaminations().filter((e) => e.id !== id));
}

export function duplicateExamination(id) {
  const src = getExaminationById(id);
  if (!src) throw new Error("Examination not found");
  const copy = {
    ...src,
    id: uid(),
    code: `${src.code}-C`.slice(0, 16),
    title: `${src.title} (Copy)`,
    status: "Draft",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    history: [{ action: `Duplicated from ${src.code}`, at: new Date().toISOString() }],
  };
  const all = getExaminations();
  all.push(copy);
  write(EXAMS_KEY, all);
  return copy;
}

export function updateExaminationStatus(id, status) {
  return updateExamination(id, { status });
}

// ---------- statistics ----------
export function getExaminationStats() {
  const all = getExaminations();
  const today = new Date().toISOString().slice(0, 10);
  const byStatus = (s) => all.filter((x) => x.status === s).length;
  const byYear = {};
  const byTerm = {};
  all.forEach((x) => {
    byYear[x.academicYear] = (byYear[x.academicYear] || 0) + 1;
    byTerm[x.term] = (byTerm[x.term] || 0) + 1;
  });
  // Participating students: sum of enrolled students per grade/section.
  // We assume enrollment can be inferred from subjects' section assignments
  // if a dedicated enrollment service is not wired in.
  const participants = all.reduce((n, x) => n + estimateParticipants(x), 0);
  return {
    total: all.length,
    upcoming: all.filter((x) => x.date > today && x.status !== "Cancelled").length,
    ongoing: byStatus("Ongoing"),
    completed: byStatus("Completed"),
    published: byStatus("Published"),
    draft: byStatus("Draft"),
    cancelled: byStatus("Cancelled"),
    scheduled: byStatus("Scheduled"),
    participants,
    byYear,
    byTerm,
  };
}

// Pluggable: override this if you have a real enrollmentService.
let _participantCounter = null;
export function configureParticipantCounter(fn) { _participantCounter = fn; }
function estimateParticipants(exam) {
  if (_participantCounter) {
    try { const n = _participantCounter(exam); if (Number.isFinite(n)) return Number(n); }
    catch { /* ignore */ }
  }
  // Fallback: assume ~30 students per section; replace via configureParticipantCounter.
  return 30;
}

export function exportExaminations(list = getExaminations()) {
  const esc = (v) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const cols = ["code","title","type","academicYear","term","grade","section","subjectId","date","startTime","endTime","totalMarks","passMarks","status"];
  const rows = [cols.join(",")];
  list.forEach((x) => rows.push(cols.map((c) => esc(x[c])).join(",")));
  return rows.join("\n");
}