// src/pages/admin/ExaminationManagement.jsx
import { useCallback, useEffect, useMemo, useState } from "react";
import { Calendar, Download, Pencil, Plus, Search, Trash2, Eye, Copy, Power, Printer, X } from "lucide-react";
import * as examSvc from "../../services/examinationService";
import * as subjectSvc from "../../services/subjectService";

const EMPTY = {
  title: "", code: "", type: "Unit Test", academicYear: "", term: "Term 1",
  grade: "", section: "", subjectId: "", date: "", startTime: "09:00", endTime: "11:00",
  totalMarks: 100, passMarks: 50, duration: 120, teacherId: "", room: "",
  instructions: "", description: "", status: "Draft",
};

function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal d-block" style={{ background: "rgba(0,0,0,.4)" }} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal-dialog modal-dialog-scrollable ${wide ? "modal-xl" : "modal-lg"} mt-5`}>
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title">{title}</h5>
            <button className="btn-close" onClick={onClose}><X size={16} /></button>
          </div>
          <div className="modal-body">{children}</div>
        </div>
      </div>
    </div>
  );
}

function ExamForm({ initial, onSave, onCancel }) {
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState({});
  const subjects = subjectSvc.getSubjects();
  const teachers = subjectSvc.getExistingTeachers();
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  const gradeSubjects = useMemo(
    () => subjects.filter((s) => !f.grade || (s.grades || []).includes(Number(f.grade))),
    [subjects, f.grade],
  );
  const sections = useMemo(
    () => (f.grade ? subjectSvc.getSectionsForGrade(Number(f.grade)) : []),
    [f.grade],
  );

  const submit = (e) => {
    e.preventDefault();
    const errs = examSvc.validateExamination(f, initial.id);
    const conflicts = examSvc.detectConflicts(f, initial.id);
    setErrors({ ...errs, _conflicts: conflicts.join(" ") });
    if (Object.keys(errs).length) return;
    if (conflicts.length && !window.confirm(`Conflicts:\n${conflicts.join("\n")}\n\nSave anyway?`)) return;
    try { onSave(f); }
    catch (er) { setErrors(er.errors || { _form: er.message }); }
  };

  return (
    <Modal title={initial.id ? "Edit Examination" : "New Examination"} onClose={onCancel} wide>
      <form onSubmit={submit} noValidate>
        <h6 className="text-primary mb-2">Basic Information</h6>
        <div className="row g-3 mb-3">
          <div className="col-md-6">
            <label className="form-label">Title *</label>
            <input className={`form-control ${errors.title ? "is-invalid" : ""}`} value={f.title} onChange={(e) => set("title", e.target.value)} />
            {errors.title && <div className="invalid-feedback">{errors.title}</div>}
          </div>
          <div className="col-md-3">
            <label className="form-label">Code *</label>
            <input className={`form-control ${errors.code ? "is-invalid" : ""}`} maxLength={16} value={f.code} onChange={(e) => set("code", e.target.value.toUpperCase())} />
            {errors.code && <div className="invalid-feedback">{errors.code}</div>}
          </div>
          <div className="col-md-3">
            <label className="form-label">Type *</label>
            <select className="form-select" value={f.type} onChange={(e) => set("type", e.target.value)}>
              {examSvc.getExaminationTypes().map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div className="col-md-3">
            <label className="form-label">Academic Year *</label>
            <input className={`form-control ${errors.academicYear ? "is-invalid" : ""}`} placeholder="2026/27" value={f.academicYear} onChange={(e) => set("academicYear", e.target.value)} />
            {errors.academicYear && <div className="invalid-feedback">{errors.academicYear}</div>}
          </div>
          <div className="col-md-3">
            <label className="form-label">Term *</label>
            <select className="form-select" value={f.term} onChange={(e) => set("term", e.target.value)}>
              {examSvc.getTerms().map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div className="col-md-3">
            <label className="form-label">Grade *</label>
            <select className="form-select" value={f.grade} onChange={(e) => setF((p) => ({ ...p, grade: e.target.value, section: "", subjectId: "" }))}>
              <option value="">Select…</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => <option key={g} value={g}>Grade {g}</option>)}
            </select>
          </div>
          <div className="col-md-3">
            <label className="form-label">Section *</label>
            <select className="form-select" disabled={!f.grade} value={f.section} onChange={(e) => set("section", e.target.value)}>
              <option value="">Select…</option>
              {sections.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
        </div>

        <h6 className="text-primary mb-2">Subject & Schedule</h6>
        <div className="row g-3 mb-3">
          <div className="col-md-6">
            <label className="form-label">Subject *</label>
            <select className={`form-select ${errors.subjectId ? "is-invalid" : ""}`} disabled={!f.grade} value={f.subjectId} onChange={(e) => set("subjectId", e.target.value)}>
              <option value="">Select…</option>
              {gradeSubjects.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
            </select>
            {errors.subjectId && <div className="invalid-feedback">{errors.subjectId}</div>}
          </div>
          <div className="col-md-6">
            <label className="form-label">Examiner</label>
            <select className="form-select" value={f.teacherId} onChange={(e) => set("teacherId", e.target.value)}>
              <option value="">—</option>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div className="col-md-3">
            <label className="form-label">Date *</label>
            <input type="date" className="form-control" value={f.date} onChange={(e) => set("date", e.target.value)} />
          </div>
          <div className="col-md-3">
            <label className="form-label">Start *</label>
            <input type="time" className="form-control" value={f.startTime} onChange={(e) => set("startTime", e.target.value)} />
          </div>
          <div className="col-md-3">
            <label className="form-label">End *</label>
            <input type="time" className={`form-control ${errors.endTime ? "is-invalid" : ""}`} value={f.endTime} onChange={(e) => set("endTime", e.target.value)} />
            {errors.endTime && <div className="invalid-feedback">{errors.endTime}</div>}
          </div>
          <div className="col-md-3">
            <label className="form-label">Room</label>
            <input className="form-control" value={f.room} onChange={(e) => set("room", e.target.value)} />
          </div>
        </div>

        <h6 className="text-primary mb-2">Marks</h6>
        <div className="row g-3 mb-3">
          <div className="col-md-3">
            <label className="form-label">Total Marks *</label>
            <input type="number" min="1" className="form-control" value={f.totalMarks} onChange={(e) => set("totalMarks", Number(e.target.value))} />
          </div>
          <div className="col-md-3">
            <label className="form-label">Pass Marks *</label>
            <input type="number" min="0" className="form-control" value={f.passMarks} onChange={(e) => set("passMarks", Number(e.target.value))} />
          </div>
          <div className="col-md-3">
            <label className="form-label">Duration (min)</label>
            <input type="number" min="0" className="form-control" value={f.duration} onChange={(e) => set("duration", Number(e.target.value))} />
          </div>
          <div className="col-md-3">
            <label className="form-label">Status</label>
            <select className="form-select" value={f.status} onChange={(e) => set("status", e.target.value)}>
              {examSvc.EXAM_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div className="col-12">
            <label className="form-label">Instructions</label>
            <textarea className="form-control" rows={2} value={f.instructions} onChange={(e) => set("instructions", e.target.value)} />
          </div>
        </div>

        {errors._conflicts && <div className="alert alert-warning small">{errors._conflicts}</div>}
        {errors._form && <div className="alert alert-danger small">{errors._form}</div>}

        <div className="d-flex justify-content-end gap-2">
          <button type="button" className="btn btn-light" onClick={onCancel}>Cancel</button>
          <button className="btn btn-primary">Save examination</button>
        </div>
      </form>
    </Modal>
  );
}

export default function ExaminationManagement() {
  const [exams, setExams] = useState([]);
  const [q, setQ] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterGrade, setFilterGrade] = useState("");
  const [form, setForm] = useState(null);
  const [view, setView] = useState(null);
  const [toast, setToast] = useState(null);

  const refresh = useCallback(() => setExams(examSvc.getExaminations()), []);
  useEffect(() => { refresh(); }, [refresh]);
  const notify = (msg, type = "success") => { setToast({ msg, type }); setTimeout(() => setToast(null), 3000); };

  const stats = useMemo(() => examSvc.getExaminationStats(), [exams]);
  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return exams.filter((x) =>
      (!n || [x.title, x.code].some((v) => (v || "").toLowerCase().includes(n))) &&
      (!filterStatus || x.status === filterStatus) &&
      (!filterGrade || x.grade === Number(filterGrade)),
    );
  }, [exams, q, filterStatus, filterGrade]);

  const save = (data) => {
    if (data.id) { examSvc.updateExamination(data.id, data); notify("Examination updated"); }
    else { examSvc.createExamination(data); notify("Examination created"); }
    setForm(null); refresh();
  };

  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([examSvc.exportExaminations(filtered)], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "examinations.csv" });
    a.click(); URL.revokeObjectURL(url); notify("CSV exported");
  };

  const statCards = [
    ["Total", stats.total, "primary"],
    ["Upcoming", stats.upcoming, "info"],
    ["Ongoing", stats.ongoing, "warning"],
    ["Completed", stats.completed, "success"],
    ["Published", stats.published, "secondary"],
    ["Draft", stats.draft, "light"],
  ];

  return (
    <div className="container-fluid py-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3">
        <div>
          <h3 className="mb-0"><Calendar size={22} className="me-2" />Examination Management</h3>
          <small className="text-muted">Manage examinations for Grades 1–12</small>
        </div>
        <div className="d-flex gap-2">
          <button className="btn btn-outline-secondary" onClick={exportCsv}><Download size={16} className="me-1" />Export CSV</button>
          <button className="btn btn-primary" onClick={() => setForm({ ...EMPTY })}><Plus size={16} className="me-1" />New Examination</button>
        </div>
      </div>

      <div className="row g-2 mb-3">
        {statCards.map(([l, v, c]) => (
          <div className="col-6 col-md-2" key={l}>
            <div className={`card border-${c} border-2`}>
              <div className="card-body py-2">
                <small className="text-muted d-block">{l}</small>
                <strong className="fs-4">{v}</strong>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="card mb-3">
        <div className="card-body d-flex flex-wrap gap-2">
          <div className="input-group flex-grow-1" style={{ maxWidth: 340 }}>
            <span className="input-group-text"><Search size={16} /></span>
            <input className="form-control" placeholder="Search title or code…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select className="form-select" style={{ maxWidth: 180 }} value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="">All statuses</option>
            {examSvc.EXAM_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select className="form-select" style={{ maxWidth: 140 }} value={filterGrade} onChange={(e) => setFilterGrade(e.target.value)}>
            <option value="">All grades</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => <option key={g} value={g}>Grade {g}</option>)}
          </select>
        </div>
      </div>

      {exams.length === 0 ? (
        <div className="alert alert-info">
          No examinations yet. First make sure subjects are assigned to grades in <b>Manage Subjects</b>, then click <b>New Examination</b>.
        </div>
      ) : (
        <div className="table-responsive card">
          <table className="table table-hover mb-0 align-middle">
            <thead className="table-light">
              <tr><th>Code</th><th>Title</th><th>Type</th><th>Grade</th><th>Subject</th><th>Date</th><th>Time</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {filtered.map((x) => (
                <tr key={x.id}>
                  <td><b>{x.code}</b></td>
                  <td>{x.title}</td>
                  <td><span className="badge bg-secondary">{x.type}</span></td>
                  <td>{x.grade}-{x.section}</td>
                  <td>{subjectSvc.getSubjectById(x.subjectId)?.code || "—"}</td>
                  <td>{x.date}</td>
                  <td>{x.startTime}–{x.endTime}</td>
                  <td><span className={`badge bg-${{ Draft: "secondary", Scheduled: "info", Ongoing: "warning", Completed: "success", Published: "primary", Cancelled: "danger" }[x.status]}`}>{x.status}</span></td>
                  <td>
                    <div className="btn-group btn-group-sm">
                      <button className="btn btn-outline-secondary" title="View" onClick={() => setView(x)}><Eye size={14} /></button>
                      <button className="btn btn-outline-secondary" title="Edit" onClick={() => setForm(x)}><Pencil size={14} /></button>
                      <button className="btn btn-outline-secondary" title="Duplicate" onClick={() => { examSvc.duplicateExamination(x.id); notify("Duplicated"); refresh(); }}><Copy size={14} /></button>
                      {x.status === "Draft" && (
                        <button className="btn btn-outline-success" title="Publish" onClick={() => { examSvc.updateExaminationStatus(x.id, "Published"); notify("Published"); refresh(); }}><Power size={14} /></button>
                      )}
                      <button className="btn btn-outline-danger" title="Delete" onClick={() => {
                        if (!window.confirm(`Delete "${x.title}"?`)) return;
                        try { examSvc.deleteExamination(x.id); notify("Deleted"); refresh(); }
                        catch (e) { notify(e.message, "danger"); }
                      }}><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {form && <ExamForm initial={form} onSave={save} onCancel={() => setForm(null)} />}
      {view && (
        <Modal title={view.title} onClose={() => setView(null)}>
          <dl className="row mb-0">
            {Object.entries(view).filter(([k]) => !["id", "history", "createdAt", "updatedAt"].includes(k)).map(([k, v]) => (
              <><dt className="col-4 text-muted text-capitalize">{k}</dt><dd className="col-8">{String(v ?? "—")}</dd></>
            ))}
          </dl>
        </Modal>
      )}
      {toast && <div className={`position-fixed bottom-0 end-0 m-3 alert alert-${toast.type}`}>{toast.msg}</div>}
    </div>
  );
}