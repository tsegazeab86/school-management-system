// src/data/examinationSampleData.js
// Deterministic sample examinations. Uses existing subjects when available,
// otherwise falls back to sensible defaults. Never overwrites existing data.

import * as subjectSvc from "../services/subjectService";

function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}
function pick(arr, seed) { return arr[seed % arr.length]; }

export function buildExaminationSampleData() {
  const subjects = subjectSvc.getSubjects();
  const teachers = subjectSvc.getExistingTeachers();
  const today = new Date();
  const ymd = (offsetDays) => {
    const d = new Date(today);
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  };
  const year = today.getFullYear();
  const academicYear = `${year}/${year + 1}`;

  if (!subjects.length) {
    // No subjects yet — return an empty array. The page shows an empty state.
    return [];
  }

  const list = [];
  const types = ["Unit Test", "Midterm Examination", "Final Examination"];
  const statuses = ["Draft", "Scheduled", "Ongoing", "Completed", "Published"];

  for (let g = 1; g <= 12; g++) {
    const gradeSubjects = subjects.filter((s) => (s.grades || []).includes(g));
    gradeSubjects.slice(0, 3).forEach((sub, idx) => {
      const seed = hash(`${g}-${sub.id}-${idx}`);
      const type = pick(types, seed);
      const status = pick(statuses, seed >> 3);
      const startHour = 8 + (seed % 5);
      const startTime = `${String(startHour).padStart(2, "0")}:00`;
      const endTime = `${String(startHour + 2).padStart(2, "0")}:00`;
      const teacher = teachers.length ? pick(teachers, seed) : null;
      list.push({
        id: `ex_seed_${g}_${idx}_${sub.id}`,
        title: `Grade ${g} ${sub.name} ${type}`,
        code: `G${g}-${sub.code}-${idx + 1}`,
        type,
        academicYear,
        term: "Term 1",
        grade: g,
        section: "A",
        subjectId: sub.id,
        date: ymd((seed % 40) - 20),
        startTime,
        endTime,
        totalMarks: 100,
        passMarks: 50,
        duration: 120,
        teacherId: teacher?.id || "",
        room: `R-${(seed % 20) + 1}`,
        instructions: "Bring your own stationery. No calculators unless stated.",
        description: "",
        status,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        history: [{ action: "Seeded sample", at: new Date().toISOString() }],
      });
    });
  }
  return list;
}