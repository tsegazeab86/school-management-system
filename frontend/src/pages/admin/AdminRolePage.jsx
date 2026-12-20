
import { useLocation, useNavigate } from "react-router-dom";

import AdminDashboard from "./AdminDashboard";
import ManageUsers from "./ManageUsers";
import ManageStudents from "./ManageStudents";
import ManageTeachers from "./ManageTeachers";
import ManageClasses from "./ManageClasses";
import ManageSubjects from "./ManageSubjects";
import AdminReports from "./AdminReports";
import SystemSettings from "./SystemSettings";
import ManageStaff from "./ManageStaff";
import ManageParents from "./ManageParents";
import AcademicYears from "./AcademicYears";
import ManageAttendance from "./ManageAttendance";
import ExaminationManagement from "./ExaminationManagement";
import ResultsManagement from "./ResultsManagement";

function AdminRolePage() {
    const location = useLocation();
    const navigate = useNavigate();

    const pages = {
        dashboard: AdminDashboard,
        users: ManageUsers,
        students: ManageStudents,
        teachers: ManageTeachers,
        classes: ManageClasses,
        subjects: ManageSubjects,
        reports: AdminReports,
        settings: SystemSettings,
        staff: ManageStaff,
        parents: ManageParents,
        "academic-years": AcademicYears,
        attendance: ManageAttendance,
        examinations: ExaminationManagement,
        results: ResultsManagement,
    };

    const pageKey = location.pathname.split("/").filter(Boolean).pop();

    const ActivePage = pages[pageKey] || AdminDashboard;

    const handleNavigate = (page) => {
        navigate(`/admin/${page}`);
    };

    return (
        <div className="admin-role-page">
            <ActivePage onNavigate={handleNavigate} />
        </div>
    );
}

export default AdminRolePage;
