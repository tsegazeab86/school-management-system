# SSchool Management System — PostgreSQL Database Architecture

**Status:** Design proposal only; no schema or migration has been applied.  
**Audit date:** 2026-12-12  
**Scope:** One school serving Grades 1–12; PostgreSQL 18.6; Express 5 and `pg`.

## 1. Executive summary

The repository does not yet contain an application database schema. The backend
currently has a PostgreSQL connection pool and a health endpoint; the SQL schema
and seed files are empty, and there is no migrations directory. Most backend
controllers, routes, models, middleware, utilities, and validators are empty
placeholders.

The frontend contains useful domain examples, but they are not a consistent
database contract: most modules store demo data in browser `localStorage` or
component state, and several domains have duplicate registries or incompatible
IDs. They must be treated as migration inputs to reconcile, not as production
records to load blindly.

This proposal uses UUID primary keys for database identity, stable human-facing
numbers/codes with unique constraints, normalized relationship tables, and
immutable history where academic or financial records matter. It models people
once, with optional student, parent, and staff profiles; students do not need
login accounts. Teachers are staff with teacher-specific authorization and
assignment records. Parent/student relationships are many-to-many. Enrollment
history is represented by placement episodes, with no more than one active
placement per student and academic year. EC/GC dates use one canonical
Gregorian date value, converted only at the input/display boundary. The schema
deliberately omits a `schools` tenant table because the stated scope is one
school.

No tables, SQL migrations, packages, or application code were changed. This
report is a design document; it does not change the existing runtime or
database foundation.

## 2. Actual project audit

### Backend

The backend source inventory contains 58 JavaScript files. A content search
found only six non-empty backend implementation files:

- `backend/src/config/database.js` — creates a shared `pg.Pool`, reads database
  configuration from environment variables, exposes `query()`,
  `testConnection()`, and `closePool()`.
- `backend/src/app.js` — configures Express/CORS/body parsing, serves `/`, and
  mounts only `/api/health`.
- `backend/src/server.js` — loads dotenv before requiring application modules,
  checks the database before listening, and handles shutdown signals.
- `backend/src/controllers/healthController.js` and
  `backend/src/routes/healthRoutes.js` — implement a live database check at
  `GET /api/health`.
- `backend/src/middleware/errorMiddleware.js` — provides 404 and error
  responses.

The other 52 source files are empty, including all 14 model files, 16 of the
17 controller files, 16 of the 17 route files, `src/config/db.js`, both auth
and role middleware files, and the async/token/auth-validator utilities. Their
names indicate planned modules, not implemented responsibilities. The SQL
files `backend/database/schema.sql` and `backend/database/seed.sql` are empty;
`backend/database/migrations/` does not exist.

`backend/package.json` declares both `pg` and `mysql2`, although the active
connection code imports `pg`. The `test` script is still the default failing
placeholder. `backend/.gitignore` excludes `.env`, `node_modules/`, and log
files. A `.env` file is present but was not opened. **At audit time,
`backend/.env.example` was not present**, so its contents could not be checked.
No live database or server tests were part of this design-only audit.

### Frontend data contracts and inconsistencies

The following describe inspected code and demo records, not a claim that the
data is stored in PostgreSQL:

- **Academic years and terms:** `academicYearSampleData.js` models year IDs,
  names, statuses, `calendarSystem` (`EC`, `GC`, `BOTH`), `ecYear`, `gcYear`,
  Gregorian-looking `startDate`/`endDate`, registration dates, nested terms,
  and activity timestamps. It explicitly does not perform calendar conversion.
  `academicService.js` also manages academic years under the same storage key,
  but its companion `academicSampleData.js` uses a shorter three-year list and
  year-scoped grade/section structures. `examinationService.js` separately
  stores configurable term names under `sms.academicTerms.v1`.
- **Grades, sections, classrooms, enrollments:** `academicSampleData.js` uses
  grades such as `GRD-001`, sections such as `SEC-001`, and enrollment records
  with `studentId`, `sectionId`, `academicYear`, `enrolledAt`, `status`, and
  `endedAt`. Sections contain a `gradeId`, year label, classroom ID, class and
  assistant teacher IDs, capacity, and status. Academic service comments say
  that grades are repeated per year. IDs and year labels are strings, not
  database foreign keys.
- **Students:** `sampleStudents.js` contains names, gender, birth date, contact
  details, address, grade/section/year IDs, admission date, status, a
  `parentId`, copied parent contact/name/relationship fields, notes, photo, and
  `hasAccount`. The academic demo registry uses a smaller student shape and
  keeps enrollments separately. `studentService.js` stores a third
  browser-based student list under `sms_students`.
- **Parents and guardians:** `parentService.js` uses `sms_parents` and a
  separate `sms_parent_students` many-to-many link list, while reading
  `sms_students` without writing it. Link records carry relationship and
  `isPrimary`; the service tries to keep one primary guardian per linked
  student. `parentSampleData.js` also contains a fallback student list that is
  not written to the student registry. `utils/registrar/parentStorage.js`
  independently reads/writes `sms_parents` and merges by phone number. This is
  shared storage but a simpler and different persistence path.
- **Teachers and staff:** `teacherService.js` stores rich teacher records under
  `sms_teachers`; they include demographics, contact details, department,
  subject specialization, employment, qualification, salary, emergency
  contact, and archive/status fields. `staffService.js` stores non-teaching
  employees under `sms_staff`, including employment, department/job title,
  salary, contract dates, emergency contact, and an embedded history array.
  `staffSampleData.js` explicitly treats teachers as a separate registry.
  `academicSampleData.js` has yet another lightweight teacher registry. Some
  IDs overlap across demo registries. A capitalization mismatch is also
  present: the listed file is `Teachersampledata.js`, while the service imports
  `teacherSampleData`; this works on case-insensitive Windows filesystems but
  is not portable to case-sensitive filesystems.
- **Subjects and teaching assignments:** `subjectSampleData.js` stores subject
  properties and an array of grade numbers. `subjectService.js` additionally
  stores grade, section, and teacher assignments separately under
  `sms.subjectGradeAssignments.v1`,
  `sms.subjectSectionAssignments.v1`, and
  `sms.subjectTeacherAssignments.v1`; teacher assignments use grade/section
  labels and a year string, and a separate `sms.existingTeachers.v1` list.
  This should become FK-backed curriculum and assignment relations.
- **Examinations and results:** examinations use string year/term/section
  labels, integer grade numbers, a subject ID, date/times, total/pass marks,
  teacher ID, room, status, and embedded history. Results link by string
  `examinationId` and `studentId`, with obtained marks, absence, percentage,
  letter, pass flag, and status. `resultService.js` separately stores a
  configurable grading scale. Demo result student IDs are not guaranteed to
  match the student registry.
- **Attendance:** there is no `attendanceService` or working backend attendance
  route. `ManageAttendance.jsx` has read/write endpoint maps set to `null` and
  an empty API base, so it displays no connected data. The UI distinguishes
  student attendance by date/period/section/subject/teacher and staff/teacher
  attendance by date, check-in/out, status, verification, and correction
  requests. This is a UI contract, not persisted attendance.
- **Finance:** accountant pages use component state and hard-coded records,
  not an API or persistent finance service. Fee examples contain student,
  grade, fee type, total, paid, and due date; payment examples include student,
  amount, method, reference, date, and status; receipt examples include a
  receipt number/reference and description. The UI formats amounts as ETB.
  Income, expenses, overdue balances, and summaries are also demo state.
- **Library and inventory:** librarian pages use in-memory state. Book examples
  contain ISBN, title, author, category, publisher, publication year,
  quantity, and available count. Borrowing examples store student and book
  display text plus borrow/return dates and status, rather than stable
  relational IDs. No inventory/asset data model or inventory implementation
  was found; library stock is not a substitute for school assets.
- **Announcements and notifications:** the inspected admin
  `Announcements.jsx` and `Notifications.jsx` pages are empty. No backend
  implementation or shared persistent notification service was found.
- **Identity and authorization:** `userSampleData.js` defines UI roles,
  permission modules/actions, default permission sets, and demo users.
  `userService.js` stores accounts, role-permission overrides, and a capped
  local audit list (`sms_users`, `sms_role_permissions`,
  `sms_user_audit_log`); it explicitly does not store passwords or enforce
  security. A user demo has one `roleId` plus `profileType`/`profileId` strings.
  The login page posts `{email, password}` to `/api/auth/login`, expects
  `{token, user}`, and stores token/user in localStorage or sessionStorage.
  The auth service, API service, and `AuthContext.jsx` are empty; backend auth
  routes and middleware are empty.
- **API wiring:** outside authentication and the attendance page's disabled
  endpoint map, most inspected services are localStorage-backed or in-memory.
  The active Express app mounts only the health route; login, password
  recovery, attendance, and the other domain APIs have no implemented backend
  routes.

### Relevant inspected paths

Backend: `backend/package.json`, `backend/package-lock.json`,
`backend/.gitignore`, `backend/.env.example` (missing), `backend/src/app.js`,
`backend/src/server.js`, `backend/src/config/database.js`,
`backend/src/config/db.js`, `backend/src/controllers/healthController.js`,
`backend/src/routes/healthRoutes.js`,
`backend/src/middleware/errorMiddleware.js`, `backend/database/schema.sql`,
`backend/database/seed.sql`, and the complete `backend/src/` filename
inventory.

Frontend: `frontend/src/data/academicYearSampleData.js`,
`academicSampleData.js`, `sampleStudents.js`, `Teachersampledata.js`,
`staffSampleData.js`, `parentSampleData.js`, `subjectSampleData.js`,
`examinationSampleData.js`, `resultSampleData.js`, and `userSampleData.js`;
`frontend/src/services/academicYearService.js`, `academicService.js`,
`studentService.js`, `teacherService.js`, `staffService.js`, `parentService.js`,
`subjectService.js`, `examinationService.js`, `resultService.js`,
`userService.js`, `api.js`, and `authService.js`;
`frontend/src/context/AuthContext.jsx`,
`frontend/src/utils/registrar/parentStorage.js`,
`frontend/src/pages/auth/Login.jsx`,
`frontend/src/pages/admin/ManageAttendance.jsx`,
`frontend/src/pages/admin/FeesFinance.jsx`,
`frontend/src/pages/admin/Announcements.jsx`,
`frontend/src/pages/admin/Notifications.jsx`,
`frontend/src/pages/accountant/AccountantStudentFees.jsx`,
`Payments.jsx`, `Receipts.jsx`, `frontend/src/pages/librarian/ManageBooks.jsx`,
and `IssueBooks.jsx`. The frontend page inventory contains 177 page files; the
relevant data/service/page paths above received detailed content inspection,
and storage/API references were searched across `frontend/src/`.

## 3. Recommended architecture and design assumptions

### Design decisions

1. Use one canonical `people` record per human. Student, parent, and staff
   records are optional subtype/profile rows keyed by `person_id`. A teacher is
   a staff member with a teacher profile, not a second employee identity.
2. Keep authentication (`users`) separate from person/profile data and
   authorization (`roles`, `permissions`). A user may be linked to a person,
   but student, staff, and parent profiles do not require a user. Student and
   parent accounts are separate user records linked to their respective
   `people` rows. No password belongs in profile tables.
3. Use stable UUID database keys. Keep student/employee numbers, subject codes,
   invoice numbers, and asset tags as human-readable unique keys; never use
   demo IDs as database primary keys.
4. Model Grades 1–12 as stable grade levels; sections are offerings of a grade
   in a specific academic year. Enrollment rows are placement episodes, not
   overwrite-in-place slots. A transfer closes the prior placement, inserts a
   new placement, and appends an event in one transaction. A partial unique
   index permits at most one active enrollment per student/year while
   preserving any number of closed historical placements.
5. Support both EC and GC. Store each actual calendar date once as a canonical
   PostgreSQL `date`; store instants as `timestamptz` in UTC. Convert EC input
   to the canonical date at the application boundary with a maintained,
   tested Ethiopian-calendar conversion library, and derive EC display from
   the canonical date. Store official EC/GC academic-year labels only where
   they are independent school designations; do not store duplicate
   start/end dates in both calendars. Use the configured school timezone when
   converting instants to local school dates.
6. Create three academic terms by default when a year is created, but model
   terms as configurable rows with sequence numbers and no hard-coded
   three-term limit.
7. Store finance as immutable charges, invoices, payments, allocations, and
   receipts. Use ETB as the initial currency through a currency reference row;
   carry currency codes on every financial record so additional currencies
   can be added without changing the model. Calculate balances from invoice
   items and payment allocations.
8. Use the results lifecycle `Draft -> Submitted -> Approved -> Published`.
   Keep a status-history row for every transition, with actor, timestamp, and
   optional reason. Enforce role permissions in the application transaction
   and constrain allowed status values/transitions.
9. Prefer `text` plus `CHECK` constraints for lifecycle/status codes initially;
   this avoids hard-to-reverse PostgreSQL enum changes while statuses are
   still being agreed.

### Proposed tables

The following is a normalized design proposal, not an existing schema.

#### Identity and access

| Table              | Important columns and keys                                                                                                                         | Purpose                                                                                                                                                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `people`           | `person_id uuid PK`, first/middle/last name, `date_of_birth date`, gender, primary contact fields, timestamps                                      | One canonical human identity and shared PII. Keep contact collection minimal and protect it.                                                                                                                                        |
| `users`            | `user_id uuid PK`, nullable `person_id uuid UNIQUE FK -> people`, normalized login email/username, `password_hash`, status, last login, timestamps | Authentication identity; unique normalized login identifier. Student profile rows have no required account FK. Store only a one-way password hash. Parent accounts link to the parent's person, never to a child's student profile. |
| `roles`            | `role_id uuid PK`, unique `code`, name, description, `is_system`                                                                                   | Seedable role catalogue aligned initially with reviewed frontend role names.                                                                                                                                                        |
| `permissions`      | `permission_id uuid PK`, unique permission `code`, resource/action                                                                                 | Atomic server-side capabilities, e.g. `attendance.read`.                                                                                                                                                                            |
| `user_roles`       | `(user_id, role_id) PK`, granted by/at                                                                                                             | Many-to-many account-role grants; the composite primary key prevents duplicate assignments and supports multiple roles per user.                                                                                                    |
| `role_permissions` | `(role_id, permission_id) PK`, granted by/at                                                                                                       | Many-to-many role-permission grants.                                                                                                                                                                                                |
| `user_sessions`    | `session_id uuid PK`, `user_id FK`, unique `token_hash`, issued/expiry/revocation timestamps, replaced-session FK                                  | Revocable refresh sessions; store a hash of the opaque refresh token, never the raw token.                                                                                                                                          |

#### Students, guardians, staff

| Table                            | Important columns and keys                                                                                                | Purpose                                                                                                                                                   |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `students`                       | `person_id PK/FK -> people`, unique `student_number`, admission date, lifecycle status                                    | Student-specific identity and admission record.                                                                                                           |
| `parents`                        | `person_id PK/FK -> people`, occupation/communication preference if needed, status                                        | Parent/guardian profile; no copied login credentials.                                                                                                     |
| `parent_students`                | `(parent_person_id, student_person_id) PK`, relationship, `is_primary`, authorization flags, valid-from/to                | Many-to-many guardian link. A parent can have many children; a student can have multiple guardians.                                                       |
| `staff`                          | `person_id PK/FK -> people`, unique `employee_number`, department/job title, employment type/status, hired/contract dates | Canonical employee record for teachers and non-teaching staff.                                                                                            |
| `teacher_profiles`               | `staff_person_id PK/FK -> staff`, qualification and other teacher-only attributes                                         | Optional teacher-specific information without duplicating staff identity. Subjects/sections belong in assignment relations, not a single `subject` field. |
| `student_documents` _(optional)_ | `document_id uuid PK`, `student_person_id FK`, document type, private object-storage key, created by/at                   | Metadata for registrar documents; keep file bytes in protected object storage, not SQL rows. Include only if document workflows are in scope.             |

`parent_students` is the authoritative relationship—not a `parent_id` on
`students`. Its composite primary key prevents duplicate links for the same
guardian/student pair. Store relationship type and authorization flags (for
example, may-view, may-pick-up, receives-notices) on the link, not on the
student or parent account. A partial unique index on
`student_person_id WHERE is_primary` is optional and should be used only if
the school confirms exactly one primary guardian is required. Student login
accounts remain optional; parent accounts are separate identities and do not
inherit student access.

#### Academic structure and enrollment

| Table                           | Important columns and keys                                                                                              | Purpose                                                                                                                                                                                                                                                                                             |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `academic_years`                | `academic_year_id uuid PK`, unique code, canonical Gregorian `starts_on date`/`ends_on date`, status, timestamps        | One school-year interval. Enforce `starts_on <= ends_on` and at most one active year with a partial unique index. These are the only persisted boundary dates.                                                                                                                                      |
| `academic_year_calendar_labels` | `(academic_year_id FK, calendar_code) PK`, calendar code `EC`/`GC`, official year label                                 | Optional official year-name/designation per calendar, not a second copy of start/end dates. At least one of EC or GC is required; both may be present.                                                                                                                                              |
| `academic_terms`                | `term_id uuid PK`, `academic_year_id FK`, name, sequence, canonical starts/ends, status                                 | Three terms are created by default; authorized users may configure them and adjust the count when school policy requires it. Unique `(academic_year_id, sequence)` and `(academic_year_id, name)`; no fixed maximum.                                                                                |
| `grades`                        | `grade_id uuid PK`, unique `grade_number smallint CHECK 1..12`, name                                                    | Stable Grade 1–12 catalogue, not copied per year.                                                                                                                                                                                                                                                   |
| `classrooms`                    | `classroom_id uuid PK`, unique code, name, building/location, capacity, status                                          | Rooms used by sections and scheduled exams.                                                                                                                                                                                                                                                         |
| `sections`                      | `section_id uuid PK`, `academic_year_id FK`, `grade_id FK`, name/code, capacity, optional classroom FK, status          | Year-specific section. Unique `(academic_year_id, grade_id, name)`; composite unique key `(section_id, academic_year_id, grade_id)` supports consistency FKs.                                                                                                                                       |
| `subjects`                      | `subject_id uuid PK`, unique code, name, category/status                                                                | Stable subject catalogue.                                                                                                                                                                                                                                                                           |
| `grade_subjects`                | `(academic_year_id, grade_id, subject_id) PK/FKs`, curriculum attributes                                                | Subject offering at a grade in a year; supports curriculum changes over time.                                                                                                                                                                                                                       |
| `section_subjects`              | `section_subject_id uuid PK`, section/year/grade/subject FKs, status                                                    | A subject offered to a specific year-grade-section. Composite FKs to `sections` and `grade_subjects` prevent a section being assigned a subject not offered to its grade/year. Unique `(section_id, subject_id)`.                                                                                   |
| `student_enrollments`           | `enrollment_id uuid PK`, `student_person_id FK`, `academic_year_id FK`, `section_id FK`, enrolled/ended dates, status   | A placement episode. Composite FK `(section_id, academic_year_id)` ensures section/year consistency. A transfer closes the prior placement and inserts a new one; a partial unique index on `(student_person_id, academic_year_id) WHERE status = 'active'` enforces one active placement per year. |
| `student_enrollment_events`     | `event_id uuid PK`, student/year FKs, previous/new enrollment FKs, event type, old/new status, actor, timestamp, reason | Append-only admission, transfer, promotion, withdrawal, completion, and status-change history. Write the event and change placement rows in the same transaction.                                                                                                                                   |
| `teacher_authorizations`        | teacher-profile, academic-year, grade, subject FKs, authorized by/at, validity/status                                   | Explicit approval for a teacher to teach a subject at a grade in a year. FK to `grade_subjects` prevents authorization for an unoffered subject.                                                                                                                                                    |
| `teacher_assignments`           | `assignment_id uuid PK`, teacher FK, `section_subject_id FK`, matching authorization FK, assigned by/at, dates/status   | Links an authorized teacher to an offered section-subject. Composite FKs require a valid section-subject and matching teacher authorization; unique `(section_subject_id, teacher_person_id)` prevents duplicate assignments.                                                                       |

#### Attendance and assessment

| Table                                                     | Important columns and keys                                                                                                                | Purpose                                                                                                                                                                                                                    |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `attendance_sessions`                                     | `session_id uuid PK`, `section_id`/`academic_year_id` FKs, optional term/subject/teacher FKs, session date, period, taken-by user, status | A roll-call session for a class/date/period. Unique `(section_id, session_date, period)` unless timetable policy permits multiple sessions.                                                                                |
| `student_attendance`                                      | `attendance_id uuid PK`, session FK, enrollment FK, status, check-in/remarks, marked-by/at                                                | One student mark per session; unique `(session_id, enrollment_id)`. Composite FKs require the enrollment and session to refer to the same section/year; validate effective enrollment on the session date transactionally. |
| `staff_attendance`                                        | `staff_attendance_id uuid PK`, `staff_person_id FK`, date, check-in/out, status, verification fields                                      | One daily employee attendance record; teachers use this same staff attendance model. Unique `(staff_person_id, attendance_date)`.                                                                                          |
| `attendance_corrections` _(recommended if kept in scope)_ | request ID, attendance FK, requested status, reason, status, reviewer/at                                                                  | Explicit review history rather than overwriting the original mark.                                                                                                                                                         |
| `examinations`                                            | `examination_id uuid PK`, `academic_year_id FK`, `term_id FK`, title/code/type/status                                                     | Examination header. Composite FK `(term_id, academic_year_id)` ensures its term belongs to its year.                                                                                                                       |
| `examination_subjects`                                    | `examination_subject_id uuid PK`, exam/year FK, `section_subject_id FK`, date/time, max/pass marks, room/teacher                          | Scheduled assessment. Composite FKs require the exam year and section-subject year to agree; the section-subject key fixes the grade, section, and subject. Check positive max marks and `0 <= pass_marks <= max_marks`.   |
| `examination_roster`                                      | `(examination_subject_id, enrollment_id) PK`, matching year/section FKs, eligibility timestamp/source                                     | Frozen eligible enrollment roster for an exam subject. Composite FKs require the enrollment to be in the exam's year and section; roster creation validates it was active/eligible on the assessment date.                 |
| `student_results`                                         | `result_id uuid PK`, `(examination_subject_id, enrollment_id) FK -> examination_roster`, score/absence, workflow status                   | A result can only be recorded for an enrollment on that examination's eligible roster. Unique roster key prevents duplicate result rows. Check score is null for absence or between zero and max marks.                    |
| `grading_scales`                                          | `grading_scale_id uuid PK`, name, effective dates/status                                                                                  | Versioned grading policy.                                                                                                                                                                                                  |
| `grading_scale_bands`                                     | `band_id uuid PK`, scale FK, min/max percentage, letter, remark, sequence                                                                 | Non-overlapping score bands; validate coverage/no overlap in a transaction or exclusion constraint.                                                                                                                        |
| `result_status_history`                                   | `history_id uuid PK`, result FK, from/to status, actor user FK, changed-at, comment                                                       | Append-only record of every Draft → Submitted → Approved → Published transition.                                                                                                                                           |

Recommended transition permissions: an assigned teacher or authorized
exam-entry user may edit Draft and submit; a designated academic approver
(typically a principal/vice-principal granted `results.approve`) approves;
an authorized school publisher granted `results.publish` publishes. Separation
between submitter and approver is recommended and requires policy confirmation.
Every transition locks the result, checks the prior state and actor permission,
updates the current status, and inserts `result_status_history` in one
transaction. Published results should be immutable by default; any correction
would require an explicitly authorized reopen/amendment event and a new
history entry. Exact role-to-permission mapping is proposed, not implemented.

#### Finance

| Table                          | Important columns and keys                                                                                                                                             | Purpose                                                                                                                                                                                                        |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `currencies`                   | `currency_code char(3) PK`, name, minor-unit scale, active status                                                                                                      | Currency catalogue. Seed ETB as the initial school currency; additional codes can be added later.                                                                                                              |
| `fee_categories`               | `fee_category_id uuid PK`, unique code, name, active status                                                                                                            | Tuition, registration, library, and other charge categories.                                                                                                                                                   |
| `fee_schedules`                | `fee_schedule_id uuid PK`, academic year/grade/category/currency FKs, amount `numeric(14,2)`, due date                                                                 | Expected charge rules by year/grade. Unique `(academic_year_id, grade_id, fee_category_id)`. Default currency is ETB; currency is stored explicitly.                                                           |
| `invoices`                     | `invoice_id uuid PK`, unique invoice number, enrollment/student/currency FKs, issued/due dates, status, created-by/at                                                  | Student account bill. Composite FKs ensure the student matches the enrollment. Keep invoices immutable after issue; correct with credit/void entries rather than destructive edits.                            |
| `invoice_items`                | `invoice_item_id uuid PK`, invoice FK, optional fee schedule FK, description, quantity, unit amount `numeric(14,2)`, line amount                                       | Snapshot of each assessed charge. The invoice is the student's actual fee obligation; a separate `student_fees` table is intentionally omitted initially to avoid duplicating invoice lines.                   |
| `payments`                     | `payment_id uuid PK`, optional payer-person FK, unique idempotency/reference key, amount `numeric(14,2)`, currency FK, method, paid/recorded time, status, recorded-by | Payment transaction. Use an idempotency key and unique external reference where available.                                                                                                                     |
| `payment_allocations`          | allocation ID or `(payment_id, invoice_id) PK`, payment/invoice/student/currency FKs, amount `numeric(14,2)`                                                           | Many-to-many allocation for partial payments or one payment covering multiple invoices. Composite FKs bind invoice, student, and payment currency; validate payment/invoice allocation totals transactionally. |
| `payment_receipts`             | `receipt_id uuid PK`, unique receipt number, unique payment FK, issued/voided timestamps, issuer                                                                       | Reprintable receipt record tied to a payment; void rather than delete.                                                                                                                                         |
| `expenses` _(scope-dependent)_ | expense ID, category, amount/currency, transaction date, status, description, actor                                                                                    | Supports the current accountant expense UI if real expense tracking is required. Fee income is derived from payments and must not be duplicated as a second income ledger.                                     |

Use exact decimals (`numeric`, never floating point) and a currency FK. ETB is
the initial default; the currency catalogue enables later expansion. Do not
store a mutable paid total as the authoritative balance; calculate it from
successful allocations or maintain a transactionally reconciled projection.

#### Library, inventory, communication, audit

| Table                  | Important columns and keys                                                                                | Purpose                                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `book_titles`          | `book_title_id uuid PK`, ISBN/edition, title, publisher, publication year, category                       | Bibliographic title. ISBN is unique only where present and normalized.                                                     |
| `book_copies`          | `book_copy_id uuid PK`, title FK, unique barcode, condition/status, acquired-at                           | Physical copy and availability state; do not store only a mutable title-level available count.                             |
| `library_loans`        | loan ID, book-copy FK, student FK, checked-out/due/returned dates, issued/received-by                     | Each circulation event. A partial unique index permits only one open loan per copy.                                        |
| `inventory_items`      | item ID, unique stock code, name/category, unit, reorder level, active status                             | Consumable stock distinct from library titles and assets.                                                                  |
| `inventory_movements`  | movement ID, item FK, signed/typed quantity, movement time, reason, actor, optional reference             | Append-only stock ledger; current quantity is derived or transactionally reconciled.                                       |
| `assets`               | asset ID, unique asset tag, category, location, condition, acquired date/cost, assigned staff FK, status  | Durable school equipment/property, separate from consumable stock.                                                         |
| `announcements`        | announcement ID, author user FK, title/body, status, publish/expiry times                                 | School-wide or targeted messages.                                                                                          |
| `announcement_targets` | target ID, announcement FK, target type, optional role/grade/section FK                                   | Normalized audience selection; do not encode recipients as an arbitrary JSON list.                                         |
| `notifications`        | notification ID, user FK, optional announcement FK, type/title/body, created/read timestamps              | Per-user delivery/read state.                                                                                              |
| `audit_logs`           | audit ID, optional actor user FK, action, entity type/ID, occurred-at, request ID, minimal JSONB metadata | Append-only security/business audit trail. Never record passwords, tokens, connection strings, or unnecessary student PII. |

`announcement_targets` should use a `CHECK` requiring exactly the FK appropriate
to its target type. If the school only needs broadcasts initially, start with
school-wide and role audiences; add individual delivery rows only when needed.

## 4. Relationships and cardinalities

- One `person` may have zero or one login (`users`) and zero or one row in each
  student, parent, and staff subtype. One staff member may have zero or one
  `teacher_profiles` row. This permits one human to be both a staff member and
  a guardian without creating duplicate identities.
- One person may have an optional user account. Student profiles do not
  require accounts, and parent access is granted through the parent's own
  person/user record. One user may have many role grants; one role has many
  users. Roles and permissions are many-to-many through `role_permissions`.
- One academic year has many terms, year-specific sections, grade-subject
  offerings, enrollments, and fee schedules. Each term belongs to one year.
- One stable grade has many year-specific sections. A section belongs to one
  grade and one academic year. One classroom can be assigned to multiple
  sections over time; prevent conflicting simultaneous assignments if that
  becomes a scheduling requirement.
- One student has many placement episodes over their school history. Each
  episode belongs to one academic year and one section; a partial unique
  student/year index permits one active episode. A transfer closes one episode,
  creates another, and appends an event, preserving the old grade/section and
  dates.
- Parents and students are many-to-many through `parent_students`. The
  relationship row holds legal/communication relationship, authorization,
  primary-contact, and effective-date attributes. A parent profile does not
  contain a single `student_id`, and a student profile does not copy parent
  phone/email details.
- Subjects are offered to grades through year-scoped `grade_subjects` and to
  sections through `section_subjects`. An approved teacher authorization is
  required before a teacher can be assigned to that year/grade/subject; the
  assignment must also reference the offered section-subject.
- An attendance session has many student marks. A student may have many marks,
  but at most one per session. Staff attendance has one staff member per date.
- An examination belongs to one academic year and term. Its subject schedules
  reference a subject actually offered to the selected section in that year.
  Each schedule has a roster of eligible enrollments; a result references a
  roster row, so results cannot be inserted for an unregistered student.
  Results are unique per roster row and each lifecycle transition has its own
  status-history record.
- One student enrollment may have many invoices, each invoice belongs to that
  enrollment/student and one currency, and one invoice has many items.
  Payments and invoices are many-to-many through allocations, which supports
  split payments and combined remittances. Composite currency/student FKs
  prevent allocations across mismatched currencies or invoice identities. A
  receipt belongs to one payment.
- A book title has many copies; a copy has many historical loans but only one
  open loan at a time. Inventory items have many stock movements. Assets are
  individually tracked.
- Announcements have many audience targets; users have many notifications.
  Audit rows optionally reference the actor and are not deleted with business
  records.

## 5. Mermaid ER diagram

```mermaid
erDiagram
    PEOPLE ||--o| USERS : authenticates
    PEOPLE ||--o| STUDENTS : profile
    PEOPLE ||--o| PARENTS : profile
    PEOPLE ||--o| STAFF : profile
    STAFF ||--o| TEACHER_PROFILES : specializes
    USERS ||--o{ USER_SESSIONS : owns
    USERS ||--o{ USER_ROLES : receives
    ROLES ||--o{ USER_ROLES : grants
    ROLES ||--o{ ROLE_PERMISSIONS : contains
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : assigned
    USERS ||--o{ AUDIT_LOGS : acts

    ACADEMIC_YEARS ||--o{ ACADEMIC_YEAR_CALENDAR_LABELS : labels
    ACADEMIC_YEARS ||--o{ ACADEMIC_TERMS : contains
    ACADEMIC_YEARS ||--o{ SECTIONS : offers
    GRADES ||--o{ SECTIONS : groups
    CLASSROOMS o|--o{ SECTIONS : hosts
    ACADEMIC_YEARS ||--o{ GRADE_SUBJECTS : curricula
    GRADES ||--o{ GRADE_SUBJECTS : includes
    SUBJECTS ||--o{ GRADE_SUBJECTS : offered
    GRADE_SUBJECTS ||--o{ SECTION_SUBJECTS : scoped_to
    SECTIONS ||--o{ SECTION_SUBJECTS : offers
    SECTION_SUBJECTS ||--o{ TEACHER_ASSIGNMENTS : staffed_by
    TEACHER_PROFILES ||--o{ TEACHER_ASSIGNMENTS : teaches
    TEACHER_PROFILES ||--o{ TEACHER_AUTHORIZATIONS : approved_for
    GRADE_SUBJECTS ||--o{ TEACHER_AUTHORIZATIONS : permits

    STUDENTS ||--o{ STUDENT_ENROLLMENTS : enrolls
    ACADEMIC_YEARS ||--o{ STUDENT_ENROLLMENTS : records
    SECTIONS ||--o{ STUDENT_ENROLLMENTS : places
    STUDENT_ENROLLMENTS ||--o{ STUDENT_ENROLLMENT_EVENTS : history
    USERS ||--o{ STUDENT_ENROLLMENT_EVENTS : records
    PARENTS ||--o{ PARENT_STUDENTS : guardian
    STUDENTS ||--o{ PARENT_STUDENTS : child

    SECTIONS ||--o{ ATTENDANCE_SESSIONS : holds
    ATTENDANCE_SESSIONS ||--o{ STUDENT_ATTENDANCE : records
    STUDENT_ENROLLMENTS ||--o{ STUDENT_ATTENDANCE : attends
    STAFF ||--o{ STAFF_ATTENDANCE : records
    ATTENDANCE_SESSIONS ||--o{ ATTENDANCE_CORRECTIONS : may_correct

    ACADEMIC_YEARS ||--o{ EXAMINATIONS : schedules
    ACADEMIC_TERMS ||--o{ EXAMINATIONS : occurs_in
    EXAMINATIONS ||--o{ EXAMINATION_SUBJECTS : contains
    SECTION_SUBJECTS ||--o{ EXAMINATION_SUBJECTS : assesses
    EXAMINATION_SUBJECTS ||--o{ EXAMINATION_ROSTER : registers
    STUDENT_ENROLLMENTS ||--o{ EXAMINATION_ROSTER : eligible
    EXAMINATION_ROSTER ||--o| STUDENT_RESULTS : yields
    STUDENT_RESULTS ||--o{ RESULT_STATUS_HISTORY : history
    USERS ||--o{ RESULT_STATUS_HISTORY : transitions
    GRADING_SCALES ||--o{ GRADING_SCALE_BANDS : defines

    CURRENCIES ||--o{ FEE_SCHEDULES : denominates
    FEE_CATEGORIES ||--o{ FEE_SCHEDULES : classifies
    ACADEMIC_YEARS ||--o{ FEE_SCHEDULES : prices
    GRADES ||--o{ FEE_SCHEDULES : targets
    STUDENT_ENROLLMENTS ||--o{ INVOICES : billed
    INVOICES ||--o{ INVOICE_ITEMS : itemizes
    FEE_SCHEDULES o|--o{ INVOICE_ITEMS : may_price
    CURRENCIES ||--o{ INVOICES : denominates
    CURRENCIES ||--o{ PAYMENTS : denominates
    PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : allocates
    INVOICES ||--o{ PAYMENT_ALLOCATIONS : receives
    PAYMENTS ||--o| PAYMENT_RECEIPTS : receipted

    BOOK_TITLES ||--o{ BOOK_COPIES : has
    BOOK_COPIES ||--o{ LIBRARY_LOANS : loaned
    STUDENTS ||--o{ LIBRARY_LOANS : borrows
    INVENTORY_ITEMS ||--o{ INVENTORY_MOVEMENTS : moved
    STAFF o|--o{ ASSETS : assigned
    USERS ||--o{ ANNOUNCEMENTS : authors
    ANNOUNCEMENTS ||--o{ ANNOUNCEMENT_TARGETS : targets
    USERS ||--o{ NOTIFICATIONS : receives
    ANNOUNCEMENTS o|--o{ NOTIFICATIONS : generates
```

`o|--o{` denotes an optional one-to-many relationship. The diagram omits
routine audit actor FKs on every operational table for readability; such
columns should be added where accountability requires them.

## 6. Constraints, indexes, and transaction boundaries

### Integrity constraints

- Use UUID primary keys consistently; keep natural identifiers separately
  `UNIQUE`. Normalize login email before a unique index (or use a reviewed
  case-insensitive type/extension policy).
- Use `NOT NULL` for required identity, status, amount, date, and relationship
  fields. Use `CHECK` constraints for date ordering, grade number 1–12,
  positive capacities/quantities, valid status values, non-negative money,
  maximum/pass marks, score ranges, and valid employment/loan intervals.
- Keep `academic_year_id` in a section and enrollment and use composite unique
  keys/FKs where needed to prevent cross-year mismatches. Avoid storing grade
  names/year strings in place of FK relationships.
- Enrollment episodes have immutable student/year/section identity. Close an
  old episode by setting its end/status, insert the replacement episode, and
  append `student_enrollment_events` in one transaction. A partial unique
  index on `(student_person_id, academic_year_id) WHERE status = 'active'`
  enforces one active enrollment per year while retaining historical rows.
- Enforce one attendance mark per student/session with
  `UNIQUE(session_id, enrollment_id)`. Composite FKs bind the mark's
  enrollment to the session's section/year.
- Enforce one result per roster row with
  `UNIQUE(examination_subject_id, enrollment_id)`; a composite FK from
  `student_results` to `examination_roster` prevents results for unregistered
  or ineligible enrollments.
- Use composite PKs/unique constraints on `user_roles` and `parent_students`
  to prevent duplicate role assignments and duplicate guardian/student links.
- Enforce exam consistency with composite FKs: the term must belong to the
  exam year; the exam-subject must point to a section-subject in that year;
  that section-subject must match the section's grade and a subject offered by
  `grade_subjects`. Do not trust a submitted grade or subject label from the UI.
- Enforce teacher eligibility with FKs from `teacher_assignments` to both
  `section_subjects` and an active `teacher_authorizations` record for the
  same year/grade/subject. Verify authorization date range and active status
  within the assignment transaction.
- Enforce invoice/student consistency with a composite FK from an invoice's
  `(enrollment_id, student_person_id)` to the referenced enrollment. Require
  any referenced fee schedule on an invoice item to match its invoice's
  academic year, grade, and currency. Require allocation rows to reference
  both a valid invoice and payment with the same currency code; composite FKs
  (or a constraint trigger) must reject mismatched currency. Allocations
  identify the invoiced student through the invoice FK; if a payment names a
  parent/guardian payer, validate that payer is authorized for each allocated
  student's invoice. The proposed allocation model permits one payment to
  cover multiple invoices; confirm multi-child allocation policy before
  implementation.
- Use partial unique indexes for one active academic year, one primary
  guardian per student only if school policy requires it, and one open loan
  per book copy.
- Store academic year and term boundaries once as canonical Gregorian dates.
  Convert EC input to that date and derive EC display from the canonical date;
  keep only official calendar labels where they carry independent meaning.
- Three default term rows are created for each new year, but terms remain
  configurable. Use unique `(academic_year_id, sequence)` rather than a fixed
  `CHECK (sequence <= 3)`.
- Restrict result statuses to `Draft`, `Submitted`, `Approved`, `Published`.
  Allow only the documented transition sequence; the service transaction
  verifies actor permission, locks the row, and appends the corresponding
  `result_status_history` event. A database trigger may additionally guard
  illegal transitions, but role authorization must not rely on the UI.
- Prevent overlapping term ranges per year using a reviewed exclusion
  constraint (requires suitable GiST operator support) or serialized
  transactional validation. Do not assume a `CHECK` can validate other rows.
- PostgreSQL does not automatically index referencing FK columns. Add indexes
  for all FK columns used in joins/deletes and common filters, plus composite
  indexes such as `(academic_year_id, grade_id, name)` and
  `(section_id, session_date)`.
- Add workload-oriented indexes after query review: reverse lookup on
  `parent_students(student_person_id, parent_person_id)`; enrollment lookup by
  `(student_person_id, academic_year_id)` and `(section_id, status)`; roster
  and result lookup by enrollment; invoice lookup by enrollment/date and
  allocations by invoice; notification inbox by
  `(user_id, read_at, created_at)`; and audit/status history by entity/result
  and timestamp. Retain the unique/partial indexes above as the actual
  integrity enforcement, not merely as query optimizations.
- Prefer `ON DELETE RESTRICT` for academic, attendance, result, invoice,
  payment, and audit history. Use `CASCADE` for pure join/session rows only
  when deleting the parent is itself permitted. Soft-deactivate students,
  staff, users, subjects, and years once referenced. Use `SET NULL` for an
  optional audit actor when an account is legitimately removed. Treat
  identifiers as immutable; avoid cascading updates to primary keys.

### Transactions

Use a single database transaction for:

- student admission plus initial enrollment and guardian links;
- transfer/promotion: close old enrollment, create new placement, and append
  the status/section event before commit;
- roll-call creation and all student marks;
- exam subject setup, eligible roster creation, and result batch entry;
- result submission/approval/publication plus status-history inserts;
- invoice issue, payment receipt, and payment allocations;
- inventory movement and any cached stock reconciliation.

Use `BEGIN`/`COMMIT` with `ROLLBACK` on failure and parameterized queries. Lock
the invoice/payment or inventory rows as needed (`SELECT ... FOR UPDATE`) to
avoid concurrent overpayment or negative stock. Enforce idempotency keys on
payment ingestion. Avoid non-transactional sequences of independent pool
queries for multi-row changes.

## 7. Recommended migration structure and order

The directory below is proposed and was **not created**:

```text
backend/database/migrations/
  001_core_identity.up.sql
  001_core_identity.down.sql
  002_academic_calendar.up.sql
  002_academic_calendar.down.sql
  003_academic_structure.up.sql
  003_academic_structure.down.sql
  004_people_profiles_enrollment_guardians.up.sql
  004_people_profiles_enrollment_guardians.down.sql
  005_teacher_assignments.up.sql
  005_teacher_assignments.down.sql
  006_attendance.up.sql
  006_attendance.down.sql
  007_examinations_results.up.sql
  007_examinations_results.down.sql
  008_finance.up.sql
  008_finance.down.sql
  009_library.up.sql
  009_library.down.sql
  010_inventory_assets.up.sql
  010_inventory_assets.down.sql
  011_announcements_notifications.up.sql
  011_announcements_notifications.down.sql
  012_audit_indexes_constraints.up.sql
  012_audit_indexes_constraints.down.sql
```

**Dependency order**

1. Core `people`, users, roles, permissions, role assignments, sessions.
2. Academic years, calendar labels, and terms.
3. Grades, classrooms, sections, subjects, year-scoped grade offerings, and
   section-subject offerings.
4. Student, parent, staff, and teacher profiles; annual enrollment episodes,
   enrollment events, and guardian links.
5. Teacher authorizations and teacher-subject-section assignments.
6. Student/staff attendance and correction history.
7. Examinations, exam-subject schedules, eligible enrollment rosters, grading
   scales, results, and result status history.
8. Currency reference data (initially ETB), fee categories/schedules,
   invoices/items, payments/allocations, receipts, and approved expense
   tracking.
9. Library titles, copies, and loans.
10. Inventory items/movements and durable assets.
11. Announcements, audiences, and user notifications.
12. Audit logs and remaining reviewed indexes/constraints.

New academic years should receive three default term records in the same
transaction that creates the year; authorized users may then configure the
terms without a schema change. Use constraints to require valid year/term
ownership, not to permanently cap the number of terms at three.

Apply migrations through an explicit backend migration command using one
database connection and a transaction per migration where PostgreSQL supports
transactional DDL. Acquire a PostgreSQL advisory lock so two deployers cannot
run the same migration concurrently. Record migration ID, checksum, and
applied timestamp in a migration-history table. Do not run migrations
automatically on ordinary server startup.

Keep each `down` migration separate, reviewed, and narrow. A rollback must not
drop populated tables or silently discard data; for destructive or
non-reversible data changes, prefer a forward repair migration and backup
restore plan. Before production changes: verify the target database, take and
test a restorable backup, review the SQL/checksum, confirm row counts and
constraints, and require an explicit operator approval. Do not include
`DROP ... CASCADE` in routine rollback scripts.

The current repository has no migration runner or migration history. Choose
and implement that mechanism in a later approved phase; do not execute any
migration during this design phase.

## 8. Security, privacy, and operations

- Hash passwords with bcryptjs using an approved work factor; never store
  plaintext, reversible encryption, or passwords in audit metadata. Rate-limit
  login and recovery, use generic recovery responses, and record security
  events without secrets.
- Use short-lived access JWTs and revocable, rotated refresh sessions whose
  token hashes are persisted. Prefer `HttpOnly`, `Secure`, `SameSite` cookies
  for refresh credentials and protect cookie-authenticated mutations against
  CSRF. The current login UI's browser storage of tokens has XSS exposure and
  should be revisited when auth is implemented.
- Enforce role/permission checks in backend middleware and data queries;
  frontend role visibility and local `sms_role_permissions` are not security
  controls. A user can hold multiple normalized roles. Scope parent reads to
  authorized `parent_students` links; scope student reads to the authenticated
  student's profile when a student account exists; scope teacher access to
  active, authorized assignments. Parent credentials remain separate from
  optional student credentials.
- Permit result transitions only in order: `Draft → Submitted → Approved →
Published`. Teachers (or the configured result-entry role) may draft and
  submit; a separately authorized academic approver approves; publication is
  a separately permission-checked action. Record actor, timestamp, prior and
  new status, and an optional reason in append-only status history. Prevent
  unauthorized or out-of-order transitions in the service transaction; do
  not treat a UI status control as authorization.
- Treat student birth dates, addresses, guardianship, documents, attendance,
  and results as sensitive minor data. Collect only required fields, restrict
  access, avoid logging full records, encrypt backups, and define retention,
  correction, and deletion policies before production use.
- Restrict salary and financial records to authorized staff. Keep payments
  append-only with unique references, allocation validation, reconciliations,
  reversals/voids, and immutable receipt numbers. Never represent a payment by
  editing the original fee amount.
- Make audit logs append-only for the application role; record actor,
  action, target, time, request/correlation ID, and minimal before/after
  metadata. Exclude credentials, tokens, full student documents, and
  unnecessary PII.
- Use encrypted, access-controlled backups and test restores. Define RPO/RTO,
  retention, and access review. Keep migration SQL free of secrets.
- The inspected `database.js` sets `rejectUnauthorized: false` when
  `DB_SSL=true`. That disables server-certificate verification; production
  TLS should validate certificates/CA rather than silently accepting any
  certificate. This is an audit note only; the working foundation was not
  modified.
- The backend package manifest declares both `pg` and `mysql2`. Keep the
  PostgreSQL driver as the planned database path and remove/retain the unused
  MySQL dependency only in a separately reviewed implementation change.

## 9. Assumptions and questions to resolve before schema implementation

1. **Calendar conversion implementation:** Which maintained EC/GC conversion
   library/service and timezone policy should be selected, and how should
   operators validate official boundary dates? Canonical database values
   remain PostgreSQL dates/timestamps; EC labels are not a second conflicting
   stored date.
2. **Terms and course eligibility:** Can term date ranges overlap? Are all
   students enrolled in a section eligible for each offered subject, or are
   student-level subject registrations/electives needed?
3. **Teaching model:** Can one subject have multiple teachers per section?
   Are teacher assignments tied to terms, periods, and timetables, or only
   year/section/subject?
4. **Guardian permissions:** What exact authorization flags are required
   (record access, messaging, pickup, fee notices), and is a primary guardian
   designation required? Legal-custody restrictions need a defined operational
   policy.
5. **Role and result authorization:** What is the approved role/permission
   matrix for entering, submitting, approving, and publishing results? May the
   same person both enter and approve results? The required status sequence is
   already fixed by policy.
6. **Finance:** Should one guardian payment be allocatable across invoices for
   multiple children? Define installments, refunds, discounts, waivers, credit
   notes, expenses, payroll, external payment reconciliation, receipt
   numbering, and rounding rules before implementation.
7. **Results:** Can a published result be amended, and what immutable revision
   or transcript history is required?
8. **Library/inventory:** Are barcode-level library copies and loans required?
   Which inventory assets are tracked, and should consumables have stock
   movement/valuation?
9. **Data migration:** Which browser registry is the source of truth for
   students, parents, years, teachers, and subjects? How should overlapping
   records and incompatible IDs be mapped? Must localStorage data be
   exported/imported, and who approves merges? Do not load demo arrays as
   production data.
10. **Retention/compliance:** What student-record, financial-record,
    document, and audit retention/deletion rules apply? Who can view/export
    sensitive data?

## 10. Recommended implementation phases

1. **Approve remaining requirements:** Resolve calendar-conversion,
   subject-eligibility, teacher assignment, guardian authorization, result
   permissions/amendment, finance, library/inventory, data migration, and
   retention questions above. The approved calendar, enrollment, role model,
   optional student accounts, ETB starting currency, and result lifecycle are
   design inputs, not open questions.
2. **Migration foundation:** Select the runner and history/checksum/locking
   approach; create a disposable PostgreSQL test database; establish naming,
   UUID, timestamp, and migration review conventions.
3. **Core and academic structure:** Implement identity/RBAC primitives and
   academic years/calendar labels/terms, grades, sections, subjects, and
   curriculum with focused constraints and seed only fixed reference data.
4. **People and registrar workflows:** Implement people/profile records,
   parent-student links, enrollment, promotion/transfer history, and a reviewed
   data-import plan from browser storage.
5. **Academic operations:** Add teacher assignments, attendance, exams,
   results, and publication workflows with transaction and uniqueness tests.
6. **Finance and operations:** Add fee schedules, invoices, payment
   allocations/receipts, expenses if approved, library circulation, inventory,
   and asset history.
7. **Communication and governance:** Add announcements, notifications,
   auditing, retention controls, permission checks, backups, and monitoring.
8. **API integration and cutover:** Implement backend routes/services,
   replace frontend demo persistence gradually, validate reconciliations,
   then retire local demo writes only after approved data migration and
   rollback planning.

## 11. Verification boundary

This phase updated only `backend/database/DATABASE_ARCHITECTURE.md`. No schema
or seed SQL was added, no tables were created, no migrations were run, and no
application, frontend, environment, package, or existing database files were
edited for this report. The backend SQL inputs remain empty, and the
`.env.example` absence and runtime/database state remain unresolved.
