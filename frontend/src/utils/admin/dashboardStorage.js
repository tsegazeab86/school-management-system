/**
 * ====================================================================
 * EDUMANAGE ADMIN DASHBOARD CENTRAL DATA & STORAGE SERVICE
 * ====================================================================
 * Aggregates real data from existing project services (`studentService`,
 * `teacherService`, `staffService`, `parentService`, `academicService`,
 * `academicYearService`, `subjectService`, `examinationService`,
 * `resultService`, `userService`) and localStorage (`edumanage_applications`).
 *
 * Preserves existing notification read/dismiss preferences in localStorage
 * and reports unavailable/unconnected modules (e.g., attendance API)
 * honestly without fabricating statistics, charts, or audit entries.
 */

import { getStudents } from "../../services/studentService";
import { getTeachers, getTeacherStatistics } from "../../services/teacherService";
import { getStaff, getStaffStatistics } from "../../services/staffService";
import { getParents } from "../../services/parentService";
import {
  getGrades as getAcademicGrades,
  getSections as getAcademicSections,
} from "../../services/academicService";
import {
  getAcademicYears,
  getAcademicYearStats,
  getAcademicYearProgress,
  getCalendarEvents,
} from "../../services/academicYearService";
import { getSubjects } from "../../services/subjectService";
import { getExaminations } from "../../services/examinationService";
import { getResultStats } from "../../services/resultService";
import { getAuditLog } from "../../services/userService";
import { GRADES, SECTIONS } from "../../data/sampleStudents";

const DASHBOARD_PREFS_KEY = "sms_admin_dashboard_prefs_v2";
const LEGACY_DASHBOARD_KEY = "sms_admin_dashboard_data_v1";
const ADMISSIONS_KEY = "edumanage_applications";

const DEFAULT_PREFS = {
  readNotificationIds: [],
  dismissedNotificationIds: [],
};

function safeReadPrefs() {
  try {
    const raw = localStorage.getItem(DASHBOARD_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        readNotificationIds: Array.isArray(parsed.readNotificationIds)
          ? parsed.readNotificationIds
          : [],
        dismissedNotificationIds: Array.isArray(parsed.dismissedNotificationIds)
          ? parsed.dismissedNotificationIds
          : [],
      };
    }
  } catch {
    // Ignore malformed preferences
  }
  return { ...DEFAULT_PREFS };
}

function safeSavePrefs(prefs) {
  try {
    localStorage.setItem(DASHBOARD_PREFS_KEY, JSON.stringify(prefs));
    window.dispatchEvent(new Event("adminDashboardUpdated"));
  } catch {
    // Ignore storage write errors
  }
  return prefs;
}

function safeReadArray(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function fullNameOf(person) {
  if (!person || typeof person !== "object") return "Unknown";
  if (person.fullName && String(person.fullName).trim()) {
    return String(person.fullName).trim();
  }
  const combined = [person.firstName, person.middleName, person.lastName]
    .map((p) => String(p || "").trim())
    .filter(Boolean)
    .join(" ");
  return combined || String(person.name || "Unknown").trim();
}

function resolveGradeLabel(student, academicGradesMap) {
  const rawGrade = student?.gradeId || student?.grade || student?.gradeLevel || "";
  if (!rawGrade) return "Unassigned";
  if (academicGradesMap.has(rawGrade)) return academicGradesMap.get(rawGrade);
  const sampleMatch = GRADES.find(
    (g) => g.id === rawGrade || g.label === rawGrade || String(g.order) === String(rawGrade)
  );
  if (sampleMatch) return sampleMatch.label;
  if (/^GRADE-(\d+)$/i.test(String(rawGrade))) {
    return `Grade ${String(rawGrade).replace(/^GRADE-/i, "")}`;
  }
  if (/^\d+$/.test(String(rawGrade))) {
    return `Grade ${rawGrade}`;
  }
  return String(rawGrade);
}

function resolveSectionLabel(student, academicSectionsMap) {
  const rawSec = student?.sectionId || student?.section || "";
  if (!rawSec) return "—";
  if (academicSectionsMap.has(rawSec)) return academicSectionsMap.get(rawSec);
  const sampleMatch = SECTIONS.find((s) => s.id === rawSec || s.label === rawSec);
  if (sampleMatch) return `Section ${sampleMatch.label}`;
  if (/^SEC-([A-Z0-9]+)$/i.test(String(rawSec))) {
    return `Section ${String(rawSec).replace(/^SEC-/i, "")}`;
  }
  return String(rawSec);
}

function extractGradeNumber(student) {
  const raw = String(student?.gradeId || student?.grade || student?.gradeLevel || "");
  const m = raw.match(/(\d{1,2})/);
  if (!m) return null;
  const num = Number(m[1]);
  return num >= 1 && num <= 12 ? num : null;
}

function formatShortMonthDay(dateStr) {
  if (!dateStr) return { month: "TBD", day: "--" };
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return { month: "TBD", day: "--" };
  return {
    month: d.toLocaleDateString("en-US", { month: "short" }).toUpperCase(),
    day: String(d.getDate()).padStart(2, "0"),
  };
}

function formatRelativeTime(isoString) {
  if (!isoString) return "";
  const t = new Date(isoString).getTime();
  if (Number.isNaN(t)) return String(isoString);
  const diffMin = Math.floor((Date.now() - t) / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(t).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function buildAdmissionsSeries(students, applications) {
  const monthBuckets = new Map();

  const touchBucket = (dateValue, field) => {
    if (!dateValue) return;
    const str = String(dateValue).trim();
    const match = str.match(/^(\d{4})-(\d{2})/);
    if (!match) return;
    const key = `${match[1]}-${match[2]}`;
    if (!monthBuckets.has(key)) {
      const d = new Date(Number(match[1]), Number(match[2]) - 1, 1);
      monthBuckets.set(key, {
        key,
        year: Number(match[1]),
        label: d.toLocaleDateString("en-US", { month: "short", year: "2-digit" }),
        enrolled: 0,
        applications: 0,
      });
    }
    monthBuckets.get(key)[field] += 1;
  };

  students.forEach((s) => touchBucket(s.admissionDate, "enrolled"));
  applications.forEach((a) => touchBucket(a.submittedAt || a.createdAt, "applications"));

  return [...monthBuckets.values()].sort((a, b) => a.key.localeCompare(b.key));
}

function isStudentProfileIncomplete(s) {
  return (
    !String(s?.email || "").trim() ||
    !String(s?.phone || "").trim() ||
    !String(s?.address || "").trim() ||
    !String(s?.dateOfBirth || "").trim() ||
    !String(s?.parentName || "").trim() ||
    !String(s?.parentPhone || "").trim()
  );
}

/**
 * Load a complete live snapshot from all existing frontend services.
 */
export async function loadLiveDashboardSnapshot() {
  const errors = [];

  const [studentsRes, teachersRes, staffRes] = await Promise.allSettled([
    getStudents(),
    getTeachers(),
    getStaff(),
  ]);

  const students =
    studentsRes.status === "fulfilled" && Array.isArray(studentsRes.value)
      ? studentsRes.value
      : [];
  if (studentsRes.status === "rejected") {
    errors.push("Unable to read student registry.");
  }

  const teachers =
    teachersRes.status === "fulfilled" && Array.isArray(teachersRes.value)
      ? teachersRes.value
      : [];
  if (teachersRes.status === "rejected") {
    errors.push("Unable to read teacher registry.");
  }

  const staff =
    staffRes.status === "fulfilled" && Array.isArray(staffRes.value)
      ? staffRes.value
      : [];
  if (staffRes.status === "rejected") {
    errors.push("Unable to read staff registry.");
  }

  let parents = [];
  try {
    parents = getParents().filter((p) => p && p.status !== "archived");
  } catch {
    errors.push("Unable to read parent directory.");
  }

  let academicYears = [];
  let academicYearStats = { total: 0, current: null, currentTerm: null, counts: {} };
  let yearProgress = { available: false, percent: 0, daysTotal: 0, daysElapsed: 0, daysRemaining: 0, phase: "unknown" };
  try {
    academicYears = getAcademicYears();
    academicYearStats = getAcademicYearStats(academicYears);
    if (academicYearStats.current) {
      yearProgress = getAcademicYearProgress(academicYearStats.current);
    }
  } catch {
    errors.push("Unable to read academic years.");
  }

  const activeYearName = academicYearStats.current?.name || "";

  let allGrades = [];
  let allSections = [];
  try {
    allGrades = getAcademicGrades(activeYearName || undefined);
    allSections = getAcademicSections(activeYearName || undefined);
    if (!allGrades.length) allGrades = getAcademicGrades();
    if (!allSections.length) allSections = getAcademicSections();
  } catch {
    errors.push("Unable to read grades and sections.");
  }

  const liveGrades = allGrades.filter((g) => g.status !== "archived");
  const liveSections = allSections.filter((s) => s.status !== "archived");
  const activeSections = liveSections.filter((s) => s.status === "active");
  const unassignedSections = activeSections.filter((s) => !s.classTeacherId);

  const academicGradesMap = new Map(liveGrades.map((g) => [g.id, g.name]));
  const academicSectionsMap = new Map(
    liveSections.map((s) => [s.id, `Section ${s.name}`])
  );

  let subjects = [];
  try {
    subjects = getSubjects();
  } catch {
    // Non-fatal
  }

  let exams = [];
  let resultStats = {
    total: 0,
    published: 0,
    draft: 0,
    submitted: 0,
    approved: 0,
    pending: 0,
    avg: null,
    passRate: null,
  };
  try {
    exams = getExaminations();
    resultStats = getResultStats();
  } catch {
    // Non-fatal
  }

  const applications = safeReadArray(ADMISSIONS_KEY);

  // Teacher & Staff counts
  const teacherStats = getTeacherStatistics(teachers);
  const staffStats = getStaffStatistics(staff);

  // Student stats
  const totalStudents = students.length;
  const activeStudents = students.filter((s) => s.status === "Active").length;
  const pendingStudentRecords = students.filter((s) => s.status === "Pending").length;
  const incompleteProfiles = students.filter(isStudentProfileIncomplete).length;
  const pendingAdmissionsTotal = applications.length + pendingStudentRecords;

  // Grade 1–12 distribution from real students
  const gradeCounts = Array.from({ length: 12 }, (_, idx) => ({
    gradeNum: idx + 1,
    grade: `Gr ${idx + 1}`,
    students: 0,
  }));
  students.forEach((s) => {
    const gNum = extractGradeNumber(s);
    if (gNum) {
      gradeCounts[gNum - 1].students += 1;
    }
  });
  const primaryCount = gradeCounts
    .slice(0, 4)
    .reduce((sum, item) => sum + item.students, 0);
  const middleCount = gradeCounts
    .slice(4, 8)
    .reduce((sum, item) => sum + item.students, 0);
  const highCount = gradeCounts
    .slice(8, 12)
    .reduce((sum, item) => sum + item.students, 0);

  // Gender breakdown from real students
  const maleCount = students.filter(
    (s) => String(s.gender || "").toLowerCase() === "male"
  ).length;
  const femaleCount = students.filter(
    (s) => String(s.gender || "").toLowerCase() === "female"
  ).length;
  const otherCount = Math.max(0, totalStudents - maleCount - femaleCount);

  const pctLabel = (n) =>
    totalStudents > 0 ? `${((n / totalStudents) * 100).toFixed(1)}%` : "0%";

  const genderDistribution = [
    { name: "Male", value: maleCount, color: "#2563eb", percentage: pctLabel(maleCount) },
    { name: "Female", value: femaleCount, color: "#0d9488", percentage: pctLabel(femaleCount) },
    ...(otherCount > 0
      ? [
          {
            name: "Other",
            value: otherCount,
            color: "#64748b",
            percentage: pctLabel(otherCount),
          },
        ]
      : []),
  ].filter((item) => totalStudents > 0 && item.value > 0);

  // Monthly admissions/enrollment series
  const admissionsOverview = buildAdmissionsSeries(students, applications);

  // Recent Student Registrations (strictly from studentService)
  const recentRegistrations = [...students]
    .sort((a, b) =>
      String(b.admissionDate || "").localeCompare(String(a.admissionDate || "")) ||
      String(b.id || "").localeCompare(String(a.id || ""))
    )
    .slice(0, 6)
    .map((s) => ({
      id: s.id,
      name: fullNameOf(s),
      grade: resolveGradeLabel(s, academicGradesMap),
      section: resolveSectionLabel(s, academicSectionsMap),
      admissionDate: s.admissionDate || "—",
      status: s.status || "Unknown",
    }));

  // Real Recent Activities from existing logs/history (zero fake events)
  const rawActivities = [];
  try {
    getAuditLog().forEach((entry) => {
      rawActivities.push({
        id: `user-${entry.id}`,
        title: entry.description || entry.action || "User account update",
        actor: entry.actorName || "Administrator",
        role: "User Admin",
        timestamp: entry.timestamp || "",
        time: formatRelativeTime(entry.timestamp),
        type: "users",
        badge: "User Audit",
      });
    });
  } catch {
    // Ignore unreadable audit log
  }

  academicYears.forEach((yr) => {
    (yr.activity || []).forEach((act, idx) => {
      const ts = act.at || act.timestamp || yr.updatedAt || "";
      rawActivities.push({
        id: `ay-${yr.id}-${idx}`,
        title: act.message || act.action || `${yr.name} academic year updated`,
        actor: act.actor || "Academic Admin",
        role: "Academics",
        timestamp: ts,
        time: formatRelativeTime(ts) || yr.name,
        type: "academic",
        badge: yr.name,
      });
    });
  });

  exams.forEach((ex) => {
    (ex.history || []).forEach((h, idx) => {
      rawActivities.push({
        id: `exam-${ex.id}-${idx}`,
        title: `${ex.title || ex.code}: ${h.action || "Updated"}`,
        actor: "Examination Desk",
        role: `Grade ${ex.grade || "—"}`,
        timestamp: h.at || "",
        time: formatRelativeTime(h.at),
        type: "exam",
        badge: ex.status || "Exam",
      });
    });
  });

  staff.forEach((member) => {
    (member.history || []).forEach((h, idx) => {
      rawActivities.push({
        id: `staff-${member.id}-${idx}`,
        title: `${fullNameOf(member)}: ${h.action || "Record updated"}`,
        actor: "HR / Admin",
        role: member.department || "Staff",
        timestamp: h.at || "",
        time: formatRelativeTime(h.at),
        type: "staff",
        badge: "Staff",
      });
    });
  });

  const recentActivities = rawActivities
    .sort((a, b) => String(b.timestamp || "").localeCompare(String(a.timestamp || "")))
    .slice(0, 10);

  // Upcoming Events & Scheduled Examinations (from academicYearService & examinationService)
  const todayIso = new Date().toISOString().slice(0, 10);
  const upcomingItems = [];

  if (academicYearStats.current) {
    getCalendarEvents(academicYearStats.current)
      .filter((evt) => evt.date >= todayIso)
      .forEach((evt, idx) => {
        const { month, day } = formatShortMonthDay(evt.date);
        upcomingItems.push({
          id: `cal-${idx}-${evt.date}`,
          date: evt.date,
          month,
          day,
          title: evt.label,
          time: evt.date,
          location: academicYearStats.current.name,
          category: evt.type === "term" ? "Term" : evt.type === "registration" ? "Registration" : "Calendar",
          badgeColor: evt.type === "registration" ? "warning" : "primary",
          path: "/admin/academic-years",
        });
      });
  }

  exams
    .filter((ex) => ex.status !== "Cancelled" && ex.date && ex.date >= todayIso)
    .forEach((ex) => {
      const { month, day } = formatShortMonthDay(ex.date);
      upcomingItems.push({
        id: `exm-${ex.id}`,
        date: ex.date,
        month,
        day,
        title: ex.title,
        time: `${ex.startTime || "08:30"} – ${ex.endTime || "10:30"}`,
        location: ex.room ? `${ex.room} (Gr ${ex.grade}-${ex.section})` : `Grade ${ex.grade}-${ex.section}`,
        category: ex.type || "Exam",
        badgeColor: "danger",
        path: "/admin/examinations",
      });
    });

  const upcomingEvents = upcomingItems
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .slice(0, 5);

  // Real Alerts & Pending Action Items (strictly backed by live counts/checks)
  const alerts = [];

  if (pendingAdmissionsTotal > 0) {
    alerts.push({
      id: "alert-pending-admissions",
      severity: "warning",
      category: "Admissions",
      title: `${pendingAdmissionsTotal} Pending Admission${pendingAdmissionsTotal === 1 ? "" : "s"}`,
      description: `${applications.length} online application(s) & ${pendingStudentRecords} pending student record(s).`,
      actionLabel: "Review",
      path: "/admin/students",
    });
  }

  if (incompleteProfiles > 0) {
    alerts.push({
      id: "alert-incomplete-profiles",
      severity: "info",
      category: "Students",
      title: `${incompleteProfiles} Incomplete Student Profile${incompleteProfiles === 1 ? "" : "s"}`,
      description: "Missing contact, date of birth, address, or guardian details in registry.",
      actionLabel: "Update",
      path: "/admin/students",
    });
  }

  if (!academicYearStats.current) {
    alerts.push({
      id: "alert-no-active-year",
      severity: "danger",
      category: "Academic Year",
      title: "No Active Academic Year Configured",
      description: "Activate an academic year so terms, sections, and admissions align properly.",
      actionLabel: "Configure",
      path: "/admin/academic-years",
    });
  } else if (!academicYearStats.currentTerm || academicYearStats.currentTerm.derivedStatus !== "active") {
    alerts.push({
      id: "alert-term-config",
      severity: "warning",
      category: "Academic Term",
      title: "No Active Term for Current Date",
      description: `Review term start and end dates under ${academicYearStats.current.name}.`,
      actionLabel: "Configure",
      path: "/admin/academic-years",
    });
  }

  if (unassignedSections.length > 0) {
    alerts.push({
      id: "alert-unassigned-sections",
      severity: "warning",
      category: "Classes",
      title: `${unassignedSections.length} Section${unassignedSections.length === 1 ? "" : "s"} Without Class Teacher`,
      description: "Active classroom sections need an assigned homeroom teacher.",
      actionLabel: "Assign",
      path: "/admin/classes",
    });
  }

  const awaitingResultReview = (resultStats.draft || 0) + (resultStats.submitted || 0) + (resultStats.pending || 0);
  if (awaitingResultReview > 0) {
    alerts.push({
      id: "alert-results-review",
      severity: "warning",
      category: "Results",
      title: `${awaitingResultReview} Result Record${awaitingResultReview === 1 ? "" : "s"} Awaiting Approval`,
      description: `${resultStats.submitted || 0} submitted and ${resultStats.draft || 0} draft results need verification.`,
      actionLabel: "Review",
      path: "/admin/results",
    });
  }

  // Always disclose disconnected attendance review honestly
  alerts.push({
    id: "alert-attendance-review",
    severity: "info",
    category: "Attendance",
    title: "Attendance Tracking Service Not Connected",
    description: "ManageAttendance has no active backend endpoints; daily logs are unavailable.",
    actionLabel: "Inspect",
    path: "/admin/attendance",
  });

  // Synchronize interactive notifications with live alerts while keeping read/dismiss state
  const prefs = safeReadPrefs();
  const readSet = new Set(prefs.readNotificationIds);
  const dismissedSet = new Set(prefs.dismissedNotificationIds);

  const notifications = alerts
    .filter((a) => !dismissedSet.has(a.id))
    .map((a) => ({
      id: a.id,
      title: a.title,
      description: a.description,
      category: a.category,
      time: "Live check",
      unread: !readSet.has(a.id),
      path: a.path,
    }));

  return {
    loadedAt: new Date().toISOString(),
    errors,
    academicYear: academicYearStats.current,
    academicYearLabel: academicYearStats.current?.name || "Not Configured",
    currentTerm: academicYearStats.currentTerm,
    currentTermLabel: academicYearStats.currentTerm
      ? `${academicYearStats.currentTerm.name} (${academicYearStats.currentTerm.derivedStatus})`
      : "No Active Term",
    yearProgress,
    counts: {
      totalStudents,
      activeStudents,
      pendingStudents: pendingStudentRecords,
      incompleteProfiles,
      totalTeachers: teacherStats.total,
      activeTeachers: teacherStats.active,
      totalStaff: staffStats.total,
      activeStaff: staffStats.active,
      totalParents: parents.length,
      totalGrades: liveGrades.length,
      totalSections: activeSections.length,
      totalSubjects: subjects.length,
      pendingAdmissions: pendingAdmissionsTotal,
      onlineApplications: applications.length,
    },
    attendance: {
      connected: false,
      todayRate: null,
      weeklyTrend: [],
      reason: "Attendance endpoints are not yet configured in the application.",
    },
    charts: {
      admissionsOverview,
      gradeDistribution: gradeCounts,
      gradeSummary: {
        primary: primaryCount,
        middle: middleCount,
        high: highCount,
      },
      genderDistribution,
    },
    recentRegistrations,
    recentActivities,
    upcomingEvents,
    alerts,
    notifications,
  };
}

/**
 * Legacy compatibility getter for any modules importing getDashboardData synchronously.
 */
export function getDashboardData() {
  try {
    const raw = localStorage.getItem(LEGACY_DASHBOARD_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // Ignore parse issues
  }
  return {
    notifications: [],
    recentActivities: [],
  };
}

export function saveDashboardData(data) {
  try {
    localStorage.setItem(LEGACY_DASHBOARD_KEY, JSON.stringify(data));
    window.dispatchEvent(new Event("adminDashboardUpdated"));
  } catch {
    // Ignore write failure
  }
  return data;
}

export function markNotificationAsRead(id) {
  const prefs = safeReadPrefs();
  if (!prefs.readNotificationIds.includes(id)) {
    prefs.readNotificationIds.push(id);
    safeSavePrefs(prefs);
  }
  return prefs;
}

export function markAllNotificationsAsRead(notificationIds = []) {
  const prefs = safeReadPrefs();
  const merged = new Set([...prefs.readNotificationIds, ...notificationIds]);
  return safeSavePrefs({
    ...prefs,
    readNotificationIds: [...merged],
  });
}

export function dismissNotification(id) {
  const prefs = safeReadPrefs();
  if (!prefs.dismissedNotificationIds.includes(id)) {
    prefs.dismissedNotificationIds.push(id);
    safeSavePrefs(prefs);
  }
  return prefs;
}

/**
 * Retrieve authenticated administrator details from storage (if available).
 */
export function getAuthenticatedAdmin() {
  try {
    const rawUser =
      localStorage.getItem("user") ||
      sessionStorage.getItem("user") ||
      localStorage.getItem("sms_current_user");
    if (rawUser) {
      const user = JSON.parse(rawUser);
      const displayName =
        user.name ||
        user.fullName ||
        [user.firstName, user.lastName].filter(Boolean).join(" ") ||
        "Administrator";
      const initials = displayName
        .split(/\s+/)
        .filter(Boolean)
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();

      return {
        name: displayName,
        email: user.email || "Not provided",
        role: user.role || user.roleId || "School Administrator",
        initials: initials || "AD",
      };
    }
  } catch {
    // Fallback below
  }

  return {
    name: "Administrator",
    email: "admin@school.local",
    role: "School Administrator",
    initials: "AD",
  };
}
