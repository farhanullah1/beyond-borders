import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { api, type User } from "./api/client";
import { Layout } from "./components/Layout";
import { RegisterPage } from "./pages/RegisterPage";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ProfilePage } from "./pages/ProfilePage";
import { CountryDetailPage } from "./pages/CountryDetailPage";
import { UniversitiesPage } from "./pages/UniversitiesPage";
import { UniversityDetailPage } from "./pages/UniversityDetailPage";
import { ScholarshipsPage } from "./pages/ScholarshipsPage";
import { ScholarshipDetailPage } from "./pages/ScholarshipDetailPage";
import { ProfessorsPage } from "./pages/ProfessorsPage";
import { ProfessorDetailPage } from "./pages/ProfessorDetailPage";
import { GuidesPage } from "./pages/GuidesPage";
import { GuideDetailPage } from "./pages/GuideDetailPage";
import { TrackerPage } from "./pages/TrackerPage";
import { VisaPage } from "./pages/VisaPage";
import { CommunityPage } from "./pages/CommunityPage";
import { CommunityPostPage } from "./pages/CommunityPostPage";
import { NewPostPage } from "./pages/NewPostPage";
import { ModerationPage } from "./pages/ModerationPage";
import { DocumentsPage } from "./pages/DocumentsPage";
import { AssistantPage } from "./pages/AssistantPage";
import { ExplorePage } from "./pages/ExplorePage";
import { ComparePage } from "./pages/ComparePage";
import { AdminOverviewPage } from "./pages/admin/AdminOverviewPage";
import { AdminContentPage } from "./pages/admin/AdminContentPage";
import { AdminRecordPage } from "./pages/admin/AdminRecordPage";
import { AdminUsersPage } from "./pages/admin/AdminUsersPage";
import { AdminScholarshipUpdatesPage } from "./pages/admin/AdminScholarshipUpdatesPage";
import { AdminAssistantPage } from "./pages/admin/AdminAssistantPage";
import { AdminAuditPage } from "./pages/admin/AdminAuditPage";
import { NoAccess, canSee } from "./pages/admin/AdminShell";

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [completionPercent, setCompletionPercent] = useState(0);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    api
      .getMe()
      .then((res) => {
        setUser(res.user);
        setCompletionPercent(res.completion_percent);
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => setCheckingSession(false));
  }, []);

  if (checkingSession) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4" role="status" aria-label="Loading">
        <div className="bb-float flex h-16 w-16 items-center justify-center rounded-2xl bg-ink-900">
          <svg viewBox="0 0 24 24" className="h-8 w-8 animate-spin text-white" style={{ animationDuration: "3s" }} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9Z" />
          </svg>
        </div>
        <p className="text-sm font-semibold tracking-wide text-slate-500">Beyond Borders</p>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Layout
        user={user}
        onLogout={() => {
          setUser(null);
          setCompletionPercent(0);
        }}
      >
        <Routes>
          <Route
            path="/register"
            element={
              user ? (
                <Navigate to="/dashboard" replace />
              ) : (
                <RegisterPage
                  onAuth={(u, pct) => {
                    setUser(u);
                    setCompletionPercent(pct);
                  }}
                />
              )
            }
          />
          <Route
            path="/login"
            element={
              user ? (
                <Navigate to="/dashboard" replace />
              ) : (
                <LoginPage
                  onAuth={(u, pct) => {
                    setUser(u);
                    setCompletionPercent(pct);
                  }}
                />
              )
            }
          />
          <Route
            path="/dashboard"
            element={
              user ? (
                <DashboardPage user={user} completionPercent={completionPercent} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/profile"
            element={
              user ? (
                <ProfilePage
                  user={user}
                  onCompletionChange={setCompletionPercent}
                  onLogout={() => {
                    setUser(null);
                    setCompletionPercent(0);
                  }}
                />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          {/* Explore: countries (with world map), universities and professors on one page */}
          <Route path="/explore" element={<ExplorePage user={user} />} />
          <Route path="/compare" element={<ComparePage />} />
          {/* Module 2: public, no login needed */}
          <Route path="/countries" element={<Navigate to="/explore?tab=countries" replace />} />
          <Route path="/countries/:slug" element={<CountryDetailPage />} />
          {/* Module 3: public */}
          <Route path="/universities" element={<UniversitiesPage />} />
          <Route path="/universities/:id" element={<UniversityDetailPage />} />
          {/* Module 4: browsing is public; matching and saving need login */}
          <Route path="/scholarships" element={<ScholarshipsPage user={user} />} />
          <Route path="/scholarships/:id" element={<ScholarshipDetailPage user={user} />} />
          {/* Module 5: public; drafts use the profile when logged in */}
          <Route path="/professors" element={<ProfessorsPage />} />
          <Route path="/professors/:id" element={<ProfessorDetailPage user={user} />} />
          {/* Module 6: public; ticking steps needs login */}
          <Route path="/guides" element={<GuidesPage user={user} />} />
          <Route path="/guides/:slug" element={<GuideDetailPage user={user} />} />
          {/* Module 8: personal, login required */}
          {/* Module 10: public; ticking items needs login */}
          <Route path="/visa" element={<VisaPage user={user} />} />
          <Route path="/visa/:country" element={<VisaPage user={user} />} />
          {/* Module 11: reading is public; posting needs login; moderation is checked on the server */}
          <Route path="/community" element={<CommunityPage user={user} />} />
          <Route path="/community/new" element={user ? <NewPostPage /> : <Navigate to="/login" replace />} />
          {/* Admin console. The server checks the role on every request; this only hides the pages. */}
          <Route path="/admin" element={!user ? <Navigate to="/login" replace /> : canSee(user.role, "moderator") ? <AdminOverviewPage user={user} /> : <NoAccess />} />
          <Route path="/admin/content" element={!user ? <Navigate to="/login" replace /> : canSee(user.role, "admin") ? <AdminContentPage user={user} /> : <NoAccess />} />
          <Route path="/admin/content/:type" element={!user ? <Navigate to="/login" replace /> : canSee(user.role, "admin") ? <AdminContentPage user={user} /> : <NoAccess />} />
          <Route path="/admin/content/:type/:id" element={!user ? <Navigate to="/login" replace /> : canSee(user.role, "admin") ? <AdminRecordPage user={user} /> : <NoAccess />} />
          <Route path="/admin/scholarship-updates" element={!user ? <Navigate to="/login" replace /> : canSee(user.role, "admin") ? <AdminScholarshipUpdatesPage user={user} /> : <NoAccess />} />
          <Route path="/admin/assistant" element={!user ? <Navigate to="/login" replace /> : canSee(user.role, "admin") ? <AdminAssistantPage user={user} /> : <NoAccess />} />
          <Route path="/admin/users" element={!user ? <Navigate to="/login" replace /> : canSee(user.role, "admin") ? <AdminUsersPage user={user} /> : <NoAccess />} />
          <Route path="/admin/audit" element={!user ? <Navigate to="/login" replace /> : canSee(user.role, "admin") ? <AdminAuditPage user={user} /> : <NoAccess />} />
          <Route path="/community/moderation" element={user ? <ModerationPage /> : <Navigate to="/login" replace />} />
          <Route path="/community/:id" element={<CommunityPostPage user={user} />} />
          {/* Module 7: guidance public; progress and drafts need login */}
          <Route path="/documents" element={<DocumentsPage user={user} />} />
          <Route path="/documents/:docType" element={<DocumentsPage user={user} />} />
          {/* Module 9: AI assistant (needs login; the page explains this to visitors) */}
          <Route path="/assistant" element={<AssistantPage user={user} />} />
          <Route path="/tracker" element={user ? <TrackerPage /> : <Navigate to="/login" replace />} />
          <Route
            path="*"
            element={<Navigate to={user ? "/dashboard" : "/explore"} replace />}
          />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}

export default App;
