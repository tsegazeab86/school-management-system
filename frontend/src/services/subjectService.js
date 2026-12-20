// src/services/subjectService.js
// Real subject service. Matches the exact API surface used by
// src/pages/admin/ManageSubjects.jsx. All data persists in localStorage.

import { sampleSubjects } from "../data/subjectSampleData";

export const SUBJECTS_KEY = "sms.subjects.v1";
export const GRADE_ASSIGNMENTS_KEY = "sms.subjectGradeAssignments.v1";
export const SECTION_ASSIGNMENTS_KEY = "sms.subjectSectionAssignments.v1";
export const TEACHER_ASSIGNMENTS_KEY = "sms.subjectTeacherAssignments.v1";
export const EXISTING_TEACHERS_KEY = "sms.existingTeachers.v1";

// ---- optional adapters (override these if you already have real services) ----
let _sectionsByGrade = null;
export function configureSectionSource(fn) {
  _sectionsByGrade = typeof fn === "function" ? fn : null;
}
function getSectionsForGradeInternal(grade) {
  if (_sectionsByGrade) {
    try {
      const v = _sectionsByGrade(grade);
      if (Array.isArray(v) && v.length) return v;
    } catch {
      /* fall through */
    }
  }
  return ["A", "B", "C", "D"];
}
let _teachers = null;
export function configureTeacherSource(fn) {
  _teachers = typeof fn === "function" ? fn : null;
}
// ---------------------------------------------------------------------------

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const v = JSON.parse(raw);
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota errors */
  }
}
function uid(prefix = "sub") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// ---------------- bootstrap ----------------
function ensureSeed() {
  if (localStorage.getItem(SUBJECTS_KEY) === null) {
    write(SUBJECTS_KEY, sampleSubjects || []);
  }
}
ensureSeed();

// ---------------- read APIs ----------------
export function getSubjects() {
  return read(SUBJECTS_KEY, []);
}
export function getSubjectById(id) {
  return getSubjects().find((s) => s.id === id) || null;
}
export function getExistingTeachers() {
  if (_teachers) {
    try {
      const v = _teachers();
      if (Array.isArray(v) && v.length) return v;
    } catch {
      /* fall through */
    }
  }
  return read(EXISTING_TEACHERS_KEY, []);
}
export function getSectionsForGrade(grade) {
  return getSectionsForGradeInternal(grade);
}

export function getSectionAssignments(subjectId) {
  return read(SECTION_ASSIGNMENTS_KEY, []).filter(
    (r) => r.subjectId === subjectId,
  );
}
export function getTeacherAssignments(subjectId) {
  const teachers = getExistingTeachers();
  return read(TEACHER_ASSIGNMENTS_KEY, [])
    .filter((r) => r.subjectId === subjectId)
    .map((r) => ({
      ...r,
      teacher:
        teachers.find((t) => String(t.id) === String(r.teacherId)) || null,
    }));
}
export function getSubjectAssignments(subjectId) {
  return {
    sections: getSectionAssignments(subjectId),
    teachers: getTeacherAssignments(subjectId),
  };
}

export function getSubjectDependencies(subjectId) {
  return {
    sections: getSectionAssignments(subjectId).length,
    teachers: getTeacherAssignments(subjectId).length,
  };
}

export function getSubjectStats() {
  const subjects = getSubjects();
  const teacherAssignments = read(TEACHER_ASSIGNMENTS_KEY, []);
  const distinctTeachers = new Set(
    teacherAssignments.map((r) => String(r.teacherId)),
  );
  const gradesCovered = new Set();
  subjects.forEach((s) =>
    (s.grades || []).forEach((g) => gradesCovered.add(g)),
  );
  return {
    total: subjects.length,
    active: subjects.filter((s) => s.status === "Active").length,
    core: subjects.filter((s) => s.category === "Core").length,
    elective: subjects.filter((s) => s.category === "Elective").length,
    teachers: distinctTeachers.size,
    grades: gradesCovered.size,
  };
}

// ---------------- validation ----------------
export function validateSubject(data, currentId = null) {
  const errs = {};
  const name = (data.name || "").trim();
  const code = (data.code || "").trim().toUpperCase();
  if (!name) errs.name = "Subject name is required.";
  else if (name.length > 80) errs.name = "Name is too long (max 80).";
  if (!code) errs.code = "Subject code is required.";
  else if (!/^[A-Z0-9-]{2,8}$/.test(code))
    errs.code = "Code must be 2–8 chars: A–Z, 0–9, dash.";
  const dup = getSubjects().find(
    (s) => s.code?.toUpperCase() === code && s.id !== currentId,
  );
  if (dup) errs.code = `Code "${code}" is already used by ${dup.name}.`;
  if (!Array.isArray(data.grades) || data.grades.length === 0)
    errs.grades = "Select at least one grade.";
  if (data.maxMark != null && data.passingMark != null) {
    if (Number(data.passingMark) > Number(data.maxMark))
      errs.passingMark = "Passing mark cannot exceed maximum mark.";
    if (Number(data.maxMark) <= 0) errs.maxMark = "Maximum mark must be > 0.";
  }
  return errs;
}

// ---------------- CRUD ----------------
export function createSubject(data) {
  const errs = validateSubject(data);
  if (Object.keys(errs).length) {
    const e = new Error("Validation failed");
    e.errors = errs;
    throw e;
  }
  const now = new Date().toISOString();
  const record = {
    id: uid(),
    ...data,
    code: data.code.toUpperCase(),
    createdAt: now,
    updatedAt: now,
    history: [{ action: "Created", at: now }],
  };
  const all = getSubjects();
  all.push(record);
  write(SUBJECTS_KEY, all);
  return record;
}

export function updateSubject(id, patch) {
  const all = getSubjects();
  const idx = all.findIndex((s) => s.id === id);
  if (idx === -1) throw new Error("Subject not found");
  const before = all[idx];
  const next = {
    ...before,
    ...patch,
    code: (patch.code ?? before.code).toUpperCase(),
    updatedAt: new Date().toISOString(),
    history: [
      ...(before.history || []),
      {
        action: `Updated: ${Object.keys(patch).join(", ")}`,
        at: new Date().toISOString(),
      },
    ],
  };
  all[idx] = next;
  write(SUBJECTS_KEY, all);
  return next;
}

export function updateSubjectStatus(id, status) {
  return updateSubject(id, { status });
}

export function duplicateSubject(id) {
  const src = getSubjectById(id);
  if (!src) throw new Error("Subject not found");
  const copy = {
    ...src,
    id: uid(),
    code: `${src.code}-C`.slice(0, 8),
    name: `${src.name} (Copy)`,
    status: "Inactive",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    history: [
      { action: `Duplicated from ${src.code}`, at: new Date().toISOString() },
    ],
  };
  const all = getSubjects();
  all.push(copy);
  write(SUBJECTS_KEY, all);
  return copy;
}

export function archiveSubject(id) {
  return updateSubjectStatus(id, "Archived");
}

export function deleteSubject(id) {
  const deps = getSubjectDependencies(id);
  if (deps.sections || deps.teachers)
    throw new Error(
      "Cannot delete: subject has section/teacher assignments. Archive instead.",
    );
  write(
    SUBJECTS_KEY,
    getSubjects().filter((s) => s.id !== id),
  );
  write(
    SECTION_ASSIGNMENTS_KEY,
    read(SECTION_ASSIGNMENTS_KEY, []).filter((r) => r.subjectId !== id),
  );
  write(
    TEACHER_ASSIGNMENTS_KEY,
    read(TEACHER_ASSIGNMENTS_KEY, []).filter((r) => r.subjectId !== id),
  );
}

// ---------------- grade & section assignments ----------------
export function assignSubjectToGrade({ subjectId, grade }) {
  const s = getSubjectById(subjectId);
  if (!s) throw new Error("Subject not found");
  if (s.grades.includes(grade)) return;
  updateSubject(subjectId, {
    grades: [...s.grades, grade].sort((a, b) => a - b),
  });
}

export function removeGradeAssignment({ subjectId, grade }) {
  const s = getSubjectById(subjectId);
  if (!s) throw new Error("Subject not found");
  updateSubject(subjectId, { grades: s.grades.filter((g) => g !== grade) });
  // Cascade: drop sections & teachers under that grade
  const sections = read(SECTION_ASSIGNMENTS_KEY, []).filter(
    (r) => !(r.subjectId === subjectId && r.grade === grade),
  );
  write(SECTION_ASSIGNMENTS_KEY, sections);
  const teachers = read(TEACHER_ASSIGNMENTS_KEY, []).filter(
    (r) => !(r.subjectId === subjectId && r.grade === grade),
  );
  write(TEACHER_ASSIGNMENTS_KEY, teachers);
}

export function assignSubjectToSection({ subjectId, grade, section }) {
  const s = getSubjectById(subjectId);
  if (!s) throw new Error("Subject not found");
  if (!s.grades.includes(grade))
    throw new Error("Grade not assigned to this subject");
  const valid = getSectionsForGradeInternal(grade);
  if (!valid.includes(section))
    throw new Error(`Section ${section} is not valid for Grade ${grade}`);
  const all = read(SECTION_ASSIGNMENTS_KEY, []);
  const exists = all.some(
    (r) =>
      r.subjectId === subjectId && r.grade === grade && r.section === section,
  );
  if (exists) throw new Error("Section already assigned");
  const rec = {
    id: uid("sec"),
    subjectId,
    grade,
    section,
    createdAt: new Date().toISOString(),
  };
  all.push(rec);
  write(SECTION_ASSIGNMENTS_KEY, all);
  return rec;
}

export function removeSectionAssignment(id) {
  write(
    SECTION_ASSIGNMENTS_KEY,
    read(SECTION_ASSIGNMENTS_KEY, []).filter((r) => r.id !== id),
  );
}

// ---------------- teacher assignments ----------------
export function assignTeacherToSubject({
  subjectId,
  grade,
  section,
  teacherId,
  periods,
  year,
}) {
  const sections = getSectionAssignments(subjectId);
  const match = sections.find(
    (r) => r.grade === Number(grade) && r.section === section,
  );
  if (!match) throw new Error("Assign the section first, then the teacher.");
  const teachers = getExistingTeachers();
  if (!teachers.some((t) => String(t.id) === String(teacherId)))
    throw new Error("Teacher record not found.");
  const all = read(TEACHER_ASSIGNMENTS_KEY, []);
  const dup = all.some(
    (r) =>
      r.subjectId === subjectId &&
      r.grade === Number(grade) &&
      r.section === section &&
      String(r.teacherId) === String(teacherId) &&
      r.year === year,
  );
  if (dup)
    throw new Error("This teacher is already assigned to that section/year.");
  const rec = {
    id: uid("ta"),
    subjectId,
    grade: Number(grade),
    section,
    teacherId: String(teacherId),
    periods: Number(periods) || 0,
    year,
    createdAt: new Date().toISOString(),
  };
  all.push(rec);
  write(TEACHER_ASSIGNMENTS_KEY, all);
  return rec;
}

export function removeTeacherAssignment(id) {
  write(
    TEACHER_ASSIGNMENTS_KEY,
    read(TEACHER_ASSIGNMENTS_KEY, []).filter((r) => r.id !== id),
  );
}

// ---------------- CSV ----------------
const CSV_HEADERS = [
  "code",
  "name",
  "category",
  "grades",
  "weeklyPeriods",
  "creditHours",
  "status",
  "description",
];
function toCsv(list) {
  const esc = (v) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [CSV_HEADERS.join(",")];
  list.forEach((s) => {
    rows.push(
      [
        s.code,
        s.name,
        s.category,
        (s.grades || []).join(";"),
        s.weeklyPeriods,
        s.creditHours,
        s.status,
        s.description || "",
      ]
        .map(esc)
        .join(","),
    );
  });
  return rows.join("\n");
}

export function exportSubjects(list = getSubjects()) {
  return toCsv(list);
}

export function previewImport(csvText) {
  const lines = String(csvText || "")
    .split(/\r?\n/)
    .filter((l) => l.trim());
  if (!lines.length) return [];
  const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const idx = (k) => header.indexOf(k);
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    const rec = {
      code: (cells[idx("code")] || "").trim().toUpperCase(),
      name: (cells[idx("name")] || "").trim(),
      category: (cells[idx("category")] || "Core").trim(),
      grades: (cells[idx("grades")] || "")
        .split(/[;|,]/)
        .map((g) => Number(g.trim()))
        .filter((g) => Number.isInteger(g) && g >= 1 && g <= 12),
      weeklyPeriods: Number(cells[idx("weeklyperiods")] || 0) || 0,
      creditHours: Number(cells[idx("credithours")] || 0) || 0,
      status: (cells[idx("status")] || "Active").trim(),
      description: (cells[idx("description")] || "").trim(),
    };
    const errors = [];
    const v = validateSubject(rec);
    Object.values(v).forEach((m) => errors.push(m));
    rows.push({ line: i + 1, rec, errors });
  }
  return rows;
}

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQ) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') inQ = false;
      else cur += c;
    } else {
      if (c === '"') inQ = true;
      else if (c === ",") {
        out.push(cur);
        cur = "";
      } else cur += c;
    }
  }
  out.push(cur);
  return out;
}

export function commitImport(rows) {
  let n = 0;
  rows
    .filter((r) => !r.errors.length)
    .forEach((r) => {
      try {
        createSubject({
          ...r.rec,
          icon: "BookOpen",
          color: "#2563EB",
          curriculumType: "National",
          assessmentType: "Continuous + Final",
          passingMark: 50,
          maxMark: 100,
          objectives: [],
          topics: [],
        });
        n++;
      } catch {
        /* skip rows that still fail at write-time */
      }
    });
  return n;
}
