import React, { useState, useEffect } from "react";
import { Bell } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Sidebar, { type QueueSidebarTab } from "./Sidebar";
import { useAuth } from "../../context/AuthContext";
import "../../styles/dashboard.css";

/** Local initials keep the user's full name out of third-party avatar URLs. */
const getInitials = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (parts.length === 0) return "?";
  return parts.map((part) => Array.from(part)[0]?.toUpperCase() ?? "").join("");
};

interface DashboardLayoutProps {
  children?: React.ReactNode;
  title?: string;
  subtitle?: string;
  activeTab?: QueueSidebarTab;
  actions?: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  children,
  title,
  subtitle,
  activeTab,
  actions,
}) => {
  const { auth } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [isCollapsed, setIsCollapsed] = useState(() => {
    return localStorage.getItem("queue_sidebar_collapsed") === "true";
  });

  useEffect(() => {
    const handleStorage = () => {
      setIsCollapsed(
        localStorage.getItem("queue_sidebar_collapsed") === "true",
      );
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const userName = auth?.userData?.fullName || t("layout.defaultUserName");
  const userInitials = getInitials(userName);

  return (
    <div
      className={`dashboard-container ${isCollapsed ? "sidebar-collapsed" : ""}`}
    >
      <Sidebar
        activeTab={activeTab}
        isCollapsed={isCollapsed}
        onToggleCollapse={() => {
          const next = !isCollapsed;
          setIsCollapsed(next);
          localStorage.setItem("queue_sidebar_collapsed", String(next));
        }}
      />
      {/* it containes 2 things these are header and main */}
      <div className="main-content-wrapper">
        {/* ── Topbar ── */}
        <header className="mc-topbar">
          <div className="mc-topbar-icons">
            {/* Notification Bell */}
            <button
              className="mc-icon-btn"
              title={t("layout.notifications")}
              aria-label={t("layout.notifications")}
            >
              <Bell size={20} strokeWidth={1.8} />
              <span className="notification-dot" />
            </button>

            {/* User Profile Avatar */}
            <button
              className="mc-avatar-btn"
              title={userName}
              aria-label={userName}
              onClick={() => navigate("/settings")}
            >
              <span className="mc-avatar-initials" aria-hidden="true">
                {userInitials}
              </span>
            </button>
          </div>
        </header>

        {/* ── Main Lavender Background Content ── */}
        <main className="main-content">
          {(title || actions) && (
            <div className="mc-title-row">
              <div className="mc-title-left">
                {title && <h1 className="mc-title">{title}</h1>}
                {subtitle && <p className="mc-subtitle">{subtitle}</p>}
              </div>
              {actions && <div className="mc-title-actions">{actions}</div>}
            </div>
          )}

          <div className="animate-fade-in">{children}</div>
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
