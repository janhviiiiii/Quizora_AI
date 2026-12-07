// Student profile: same account settings as the teacher Settings page
// (profile summary, display-name editing, password change, confirmed log out).
import AccountSettings from "@/components/account/AccountSettings";
import StudentScreen from "@/components/student/StudentScreen";

export default function StudentProfileScreen() {
  return (
    <StudentScreen>
      <AccountSettings role="student" title="Profile" subtitle="Manage your profile and account security." />
    </StudentScreen>
  );
}
