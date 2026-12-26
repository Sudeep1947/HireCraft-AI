import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, Sun, Moon } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { useTheme } from "../../contexts/ThemeContext";
import { notificationsApi } from "../../api/notifications";
import { NotificationCenter } from "../notifications/NotificationCenter";
import { GlobalSearchBar } from "../search/GlobalSearchBar";
import { ConnectionStatus } from "./ConnectionStatus";

function getInitials(name?: string): string {
  if (!name) return "GB";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatRoleLabel(role?: string): string {
  if (!role) return "Candidate";
  if (role === "super_admin") return "System Admin";
  if (role === "admin") return "Admin";
  if (role === "organization_admin") return "Org Admin";
  if (role === "hr_manager" || role === "hr") return "HR Manager";
  if (role === "recruiter") return "Recruiter";
  if (role === "candidate") return "Candidate";
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export function Header() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);
  const [isNotifOpen, setIsNotifOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const fetchCount = () => {
      if (document.hidden) return;
      notificationsApi
        .getUnreadCount()
        .then((data) => {
          if (active && data && typeof data.count === "number") {
            setUnreadCount(data.count);
          }
        })
        .catch(() => {});
    };
    fetchCount();
    const interval = setInterval(fetchCount, 25_000);
    const onVisibility = () => {
      if (!document.hidden) fetchCount();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [user]);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const displayName = user?.full_name || (user?.roles?.includes("super_admin") ? "System Admin" : user?.roles?.includes("admin") ? "Admin" : "Gagan B");
  const roleLabel = formatRoleLabel(user?.roles?.[0] || "candidate");

  return (
    <header className="bg-white/95 dark:bg-[#0B1733]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-[#1E3A5F]/70 shadow-xs h-16 flex items-center justify-between px-6 md:px-8 sticky top-0 z-40 shrink-0 transition-colors">
      {/* Global Live Role-Aware Search Bar */}
      <GlobalSearchBar className="w-72 sm:w-80 md:w-96" />

      <div className="flex items-center gap-3 sm:gap-4">
        {/* Live Backend Connection Status Indicator */}
        <ConnectionStatus />

        {/* Theme Toggle Button (Light/Dark Mode) */}
        <button
          onClick={toggleTheme}
          className={`p-2 rounded-full transition-colors cursor-pointer flex items-center justify-center ${
            theme === "dark"
              ? "text-amber-400 hover:text-amber-300 hover:bg-[#122441] ring-1 ring-amber-400/20"
              : "text-slate-500 hover:text-slate-700 hover:bg-slate-100 ring-1 ring-slate-200/60"
          }`}
          aria-label={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
          title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
        >
          {theme === "dark" ? (
            <Sun className="h-5 w-5 transition-transform duration-300 hover:rotate-45" />
          ) : (
            <Moon className="h-5 w-5 transition-transform duration-300 hover:-rotate-12" />
          )}
        </button>

        {/* Notifications Bell with Live Badge */}
        <button
          onClick={() => setIsNotifOpen((prev) => !prev)}
          className={`relative p-2 rounded-full transition-colors cursor-pointer ${
            isNotifOpen
              ? "bg-blue-50 text-blue-600 dark:bg-[#122441] dark:text-blue-400"
              : "text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-[#122441]"
          }`}
          aria-label="Notifications"
          title="Open Notifications"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
          </svg>
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow-xs">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>

        {/* User Info & Avatar */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-white font-bold text-xs shadow-md shadow-blue-500/20 ring-1 ring-blue-400/30">
            {getInitials(displayName)}
          </div>
          <div className="hidden sm:flex flex-col text-left">
            <span className="text-sm font-bold text-slate-800 dark:text-[#F8FAFC] leading-tight">
              {displayName}
            </span>
            <span className="text-[10px] font-semibold w-fit px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/60 leading-none mt-0.5">
              {roleLabel}
            </span>
          </div>
        </div>

        {/* Sign Out Button */}
        <button
          onClick={handleLogout}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 dark:border-[#203858] dark:bg-[#0D1B33] dark:hover:bg-[#122441] transition-colors cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Sign out</span>
        </button>
      </div>

      {/* Slide-over Notifications Center Drawer */}
      <NotificationCenter
        isOpen={isNotifOpen}
        onClose={() => setIsNotifOpen(false)}
        onUnreadCountChange={setUnreadCount}
      />
    </header>
  );
}
