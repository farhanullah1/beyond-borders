import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { api, type User } from "./api/client";
import { Layout } from "./components/Layout";
import { RegisterPage } from "./pages/RegisterPage";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ProfilePage } from "./pages/ProfilePage";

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
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        Loading...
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
                <ProfilePage onCompletionChange={setCompletionPercent} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="*"
            element={<Navigate to={user ? "/dashboard" : "/login"} replace />}
          />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}

export default App;
