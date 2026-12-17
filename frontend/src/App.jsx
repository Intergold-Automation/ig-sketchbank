// frontend/src/App.jsx
import React, { useState, useEffect } from "react";
import {
  api,
  getAuthToken,
  setAuthSession,
  clearAuthSession,
  USER_STORAGE_KEY,
} from "./services/api";
import Navbar from "./components/common/Navbar";
import Tab1Upload from "./components/tabs/Tab1Upload";
import TextualSearch from "./components/tabs/TextualSearch";
import ImageSimilarity from "./components/tabs/ImageSimilarity";
import MasterManager from "./components/tabs/MasterManager";
import ProductivityReport from "./components/tabs/ProductivityReport";
import LogsViewer from "./components/tabs/LogsViewer";
import AdminUsers from "./components/tabs/AdminUsers";

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [activeTab, setActiveTab] = useState("Sketch Upload");

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const isAdmin = user?.role?.toLowerCase() === "admin";

  useEffect(() => {
    const restoreSession = async () => {
      const token = getAuthToken();
      if (!token) {
        clearAuthSession();
        setCheckingSession(false);
        return;
      }

      const cached = localStorage.getItem(USER_STORAGE_KEY);
      if (cached) {
        try {
          setUser(JSON.parse(cached));
        } catch {
          // Ignore invalid cache; getMe() below will refresh it
        }
      }

      try {
        const freshProfile = await api.getMe();
        setUser((prev) => ({ ...(prev || {}), ...freshProfile }));
      } catch {
        clearAuthSession();
        setUser(null);
      } finally {
        setCheckingSession(false);
      }
    };

    restoreSession();

    const handleUnauthorized = () => {
      setUser(null);
      setActiveTab("Sketch Upload");
      setError("Your session has expired or your account was suspended.");
    };

    window.addEventListener("sketchbank:unauthorized", handleUnauthorized);
    return () =>
      window.removeEventListener("sketchbank:unauthorized", handleUnauthorized);
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await api.login(username, password);
      setAuthSession(data);
      setUser(data);
      setActiveTab("Sketch Upload");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    clearAuthSession();
    setUser(null);
    setUsername("");
    setPassword("");
    setActiveTab("Sketch Upload");
  };

  const renderActiveTab = () => {
    switch (activeTab) {
      case "Sketch Upload":
        return <Tab1Upload userId={user.user_id} />;
      case "Textual Search":
        return <TextualSearch />;
      case "Image Similarity":
        return <ImageSimilarity />;
      case "Master Data":
        return <MasterManager />;
      case "Productivity Report":
        return <ProductivityReport />;
      case "Logs":
        return <LogsViewer />;
      case "User Management":
        return isAdmin ? <AdminUsers currentUserId={user.user_id} /> : null;
      case "My Profile":
        return (
          <div className="max-w-md mx-auto w-full bg-white border border-slate-200 rounded-2xl p-8 space-y-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">User Profile</h2>
                <p className="text-xs text-slate-500">Active signed-in session</p>
              </div>
              <span className="px-3 py-1 bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold rounded-full uppercase">
                {user.role}
              </span>
            </div>

            <div className="space-y-3 font-mono text-sm bg-slate-50 p-4 rounded-xl border border-slate-200 text-slate-700">
              <div className="flex justify-between">
                <span className="text-slate-500">User ID:</span>
                <span className="font-semibold text-slate-900">{user.user_id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Username:</span>
                <span className="font-semibold text-blue-600">{user.username}</span>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="w-full py-2.5 bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 font-semibold rounded-lg text-sm transition"
            >
              Log Out
            </button>
          </div>
        );
      default:
        return null;
    }
  };

  if (checkingSession) {
    return (
      <main className="min-h-screen bg-[#f4f7fb] flex items-center justify-center text-slate-500 text-sm">
        Verifying session...
      </main>
    );
  }

  if (!user) {
    return (
      <main className="min-h-screen bg-[#f4f7fb] flex flex-col items-center justify-center p-6 text-slate-800">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 shadow-xl space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 mx-auto rounded-xl bg-blue-600 flex items-center justify-center text-white text-xl shadow-md">
              💍
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Jewelry OS
            </h1>
            <p className="text-xs text-slate-500">Sign in to access Sketchbank</p>
          </div>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-600 text-xs rounded-lg text-center font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                Username
              </label>
              <input
                type="text"
                required
                placeholder="Enter username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white text-sm transition"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                Password
              </label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white text-sm transition"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 font-semibold rounded-lg text-sm text-white shadow-md shadow-blue-500/20 transition disabled:opacity-50"
            >
              {loading ? "Authenticating..." : "Sign In"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-slate-800 flex flex-col">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
      />

      <main className="flex-1 max-w-[1700px] w-full mx-auto p-6 flex flex-col">
        {renderActiveTab()}
      </main>
    </div>
  );
}