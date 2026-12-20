// src/pages/admin/ResultsManagement.jsx
import { useCallback, useEffect, useMemo, useState } from "react";
import { Award, Download, Save } from "lucide-react";
import * as examSvc from "../../services/examinationService";
import * as resultSvc from "../../services/resultService";
import * as subjectSvc from "../../services/subjectService";

export default function ResultsManagement() {
  const [exams, setExams] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [entries, setEntries] = useState({}); // { studentId: { obtained, absent } }
  const [toast, setToast] = useState(null);

  const refresh = useCallback(() => setExams(examSvc.getExaminations()), []);
  useEffect(() => { refresh(); }, [refresh]);
  const notify = (msg, type = "success") => { setToast({ msg, type }); setTimeout(() => setToast(null), 3000); };

  const selectedExam = useMemo(() => exams.find((e) => e.id === selectedExamId), [exams, selectedExamId]);
  const existingResults = useMemo(
    () => (selectedExamId ? resultSvc.getResultsForExamination(selectedExamId) : []),
    [selectedExamId],
  );
  const stats = useMemo(() => resultSvc.getResultStats(), [existingResults]);

  // Derive enrolled students from existing result rows OR generate from section
  // (we cannot infer real enrollment without the enrollmentService wired in).
  const students = useMemo(() => {
    if (!selectedExam) return [];
    const fromResults = existingResults.map((r) => r.studentId);
    const placeholder = Array.from({ length: 30 }, (_, i) =>
      `STU-${selectedExam.grade}${selectedExam.section}-${String(i + 1).padStart(3, "0")}`,
    );
    return Array.from(new Set([...fromResults, ...placeholder])).sort();
  }, [selectedExam, existingResults]);

  // Hydrate the entries state when exam changes
  useEffect(() => {
    if (!selectedExamId) { setEntries({}); return; }
    const map = {};
    existingResults.forEach((r) => { map[r.studentId] = { obtained: r.obtained, absent: r.absent }; });
    setEntries(map);
  }, [selectedExamId, existingResults]);

  const setEntry = (studentId, patch) =>
    setEntries((p) => ({ ...p, [studentId]: { ...p[studentId], ...patch } }));

  const saveAll = (status = "Draft") => {
    if (!selectedExam) return;
    let saved = 0, failed = 0;
    students.forEach((studentId) => {
      const e = entries[studentId];
      if (!e) return;
      if (e.absent === undefined && (e.obtained === undefined || e.obtained === "")) return;
      try {
        resultSvc.upsertResult({
          examinationId: selectedExam.id,
          studentId,
          obtained: e.obtained,
          absent: !!e.absent,
          status,
        });
        saved++;
      } catch { failed++; }
    });
    notify(`${saved} saved${failed ? `, ${failed} failed` : ""}`, failed ? "warning" : "success");
    refresh();
  };

  const exportCsv = () => {
    const rows = [["studentId", "obtained", "total", "percentage", "letter", "passed", "status"]];
    existingResults.forEach((r) =>
      rows.push([r.studentId, r.obtained ?? "", selectedExam?.totalMarks ?? "", r.percentage ?? "", r.letter, r.passed, r.status]),
    );
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "results.csv" });
    a.click(); URL.revokeObjectURL(url); notify("Exported");
  };

  return (
    <div className="container-fluid py-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3">
        <div>
          <h3 className="mb-0"><Award size={22} className="me-2" />Results Management</h3>
          <small className="text-muted">Enter, validate, and publish examination results</small>
        </div>
        <div className="d-flex gap-2">
          <button className="btn btn-outline-secondary" onClick={exportCsv} disabled={!selectedExam}><Download size={16} className="me-1" />Export</button>
          <button className="btn btn-outline-primary" onClick={() => saveAll("Draft")} disabled={!selectedExam}><Save size={16} className="me-1" />Save Draft</button>
          <button className="btn btn-primary" onClick={() => saveAll("Published")} disabled={!selectedExam}>Publish</button>
        </div>
      </div>

      <div className="card mb-3">
        <div className="card-body">
          <label className="form-label">Select examination</label>
          <select className="form-select" value={selectedExamId} onChange={(e) => setSelectedExamId(e.target.value)}>
            <option value="">— choose —</option>
            {exams.map((x) => (
              <option key={x.id} value={x.id}>
                {x.code} — {x.title} (G{x.grade}-{x.section}, {x.date})
              </option>
            ))}
          </select>
        </div>
      </div>

      {selectedExam && (
        <>
          <div className="row g-2 mb-3">
            {[
              ["Results", stats.total, "primary"],
              ["Published", stats.published, "success"],
              ["Draft", stats.draft, "secondary"],
              ["Passed", stats.passed, "info"],
              ["Failed", stats.failed, "danger"],
              ["Avg %", stats.avg ?? "—", "warning"],
            ].map(([l, v, c]) => (
              <div className="col-6 col-md-2" key={l}>
                <div className={`card border-${c} border-2`}>
                  <div className="card-body py-2"><small className="text-muted d-block">{l}</small><strong className="fs-5">{v}</strong></div>
                </div>
              </div>
            ))}
          </div>

          <div className="card">
            <div className="table-responsive">
              <table className="table table-sm table-hover mb-0 align-middle">
                <thead className="table-light">
                  <tr>
                    <th>Student ID</th><th>Obtained</th><th>/ Total</th><th>%</th><th>Letter</th><th>Pass/Fail</th><th>Absent</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((sid) => {
                    const e = entries[sid] || {};
                    const saved = existingResults.find((r) => r.studentId === sid);
                    const pct = e.obtained != null && e.obtained !== "" && !e.absent
                      ? Math.round((Number(e.obtained) / selectedExam.totalMarks) * 10000) / 100
                      : saved?.percentage;
                    const letter = pct != null ? resultSvc.letterFor(pct).letter : (saved?.letter || "—");
                    const passed = pct != null ? pct >= (selectedExam.passMarks / selectedExam.totalMarks) * 100 : null;
                    return (
                      <tr key={sid}>
                        <td><b>{sid}</b></td>
                        <td style={{ maxWidth: 110 }}>
                          <input
                            type="number" min="0" max={selectedExam.totalMarks}
                            className="form-control form-control-sm"
                            value={e.obtained ?? ""}
                            disabled={e.absent}
                            onChange={(ev) => setEntry(sid, { obtained: ev.target.value })}
                          />
                        </td>
                        <td>{selectedExam.totalMarks}</td>
                        <td>{pct != null ? `${pct}%` : "—"}</td>
                        <td><span className="badge bg-secondary">{letter}</span></td>
                        <td>
                          {passed == null ? <span className="text-muted">—</span> :
                            <span className={`badge bg-${passed ? "success" : "danger"}`}>{passed ? "Pass" : "Fail"}</span>}
                        </td>
                        <td>
                          <input type="checkbox" className="form-check-input" checked={!!e.absent} onChange={(ev) => setEntry(sid, { absent: ev.target.checked, obtained: ev.target.checked ? "" : e.obtained })} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {!selectedExam && <div className="alert alert-info">Select an examination above to enter marks. If none are listed, first create an examination.</div>}
      {toast && <div className={`position-fixed bottom-0 end-0 m-3 alert alert-${toast.type}`}>{toast.msg}</div>}
    </div>
  );
}