// src/data/resultSampleData.js
// Deterministic sample results. Skipped automatically when no examinations exist.
// IMPORTANT: This is a plain JS data file. It must contain NO JSX.

import * as examSvc from "../services/examinationService";

function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function round(n, d = 2) {
  return Math.round(n * Math.pow(10, d)) / Math.pow(10, d);
}

function letterForInternal(percent) {
  if (percent >= 90) return "A+";
  if (percent >= 85) return "A";
  if (percent >= 75) return "B";
  if (percent >= 65) return "C";
  if (percent >= 50) return "D";
  return "F";
}

export function buildResultSampleData() {
  const exams = examSvc.getExaminations();
  if (!exams.length) return [];

  const results = [];
  exams.forEach((exam) => {
    if (!["Completed", "Published", "Ongoing"].includes(exam.status)) return;

    const sections = ["A", "B"].slice(0, 1 + (hash(exam.id) % 2));
    sections.forEach((section) => {
      const studentCount = 18 + (hash(exam.id + section) % 12);
      for (let i = 0; i < studentCount; i++) {
        const studentId = `STU-${exam.grade}${section}-${String(i + 1).padStart(3, "0")}`;
        const seed = hash(`${exam.id}-${studentId}`);
        const absent = seed % 17 === 0;
        const base = 40 + (seed % 55);
        const obtained = absent ? null : Math.min(base, exam.totalMarks);
        const pct =
          obtained == null
            ? null
            : round((obtained / exam.totalMarks) * 100, 2);

        results.push({
          id: `rs_seed_${exam.id}_${studentId}`,
          examinationId: exam.id,
          studentId,
          obtained,
          absent,
          percentage: pct,
          letter: pct == null ? "ABS" : letterForInternal(pct),
          remark: "",
          passed:
            pct != null &&
            pct >= (exam.passMarks / exam.totalMarks) * 100,
          status: exam.status === "Published" ? "Published" : "Draft",
          enteredAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
    });
  });
  return results;
}