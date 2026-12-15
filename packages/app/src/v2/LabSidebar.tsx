/** Original lab sidebar DOM, with production routes, auth and permissions. */
import { useEffect, useState } from "react";
import { LayoutGroup, motion } from "framer-motion";
import {
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
} from "lucide-react";
import type { AuthUser } from "@/contexts/AuthContext";
import { useAppLanguage } from "@/contexts/AppLanguageContext";
import { useOptionalAppearance } from "@/contexts/AppearanceContext";
import { canUserAccess } from "@/lib/featureControl";
import { loadSidebarCollapsed, saveSidebarCollapsed } from "@/lib/sidebarState";
import type { ProtectionLevel } from "@/lib/protectionHealth";
import { navGroups, type Page } from "./navigation";
interface Props {
  activePage: Page;
  onNavigate: (page: Page) => void;
  user?: AuthUser | null;
  onLogout?: () => void;
  level?: ProtectionLevel;
  serviceUnavailable?: boolean;
  analysisOperational?: boolean;
  defaultCollapsed?: boolean;
}
export default function LabSidebar({
  activePage,
  onNavigate,
  user,
  onLogout,
  level,
  serviceUnavailable = false,
  analysisOperational = false,
  defaultCollapsed = false,
}: Props) {
  const { language, messages, text } = useAppLanguage();
  const transitions = useOptionalAppearance()?.effects.transitions ?? false;
  const { shell } = messages;
  const [collapsed, setCollapsed] = useState(
    () => defaultCollapsed || loadSidebarCollapsed(),
  );
  useEffect(() => saveSidebarCollapsed(collapsed), [collapsed]);
  const groups = navGroups
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => canUserAccess(i.feature, user)),
    }))
    .filter((g) => g.items.length);
  return (
    <aside
      className="sidebar lab-sidebar"
      lang={language}
      data-collapsed={collapsed ? "true" : "false"}
      data-cs-sidebar="main"
      aria-label={shell.mainNavigation}
      onKeyDown={(e) => {
        if (e.key === "Escape" && collapsed) setCollapsed(false);
      }}
    >
      <button
        className="brand"
        onClick={() => onNavigate("dashboard")}
        aria-label={shell.overview}
      >
        <span className="brand-mark">
          <img src="./brand/tile.png" alt="" width={38} height={38} />
        </span>
        <span>
          <strong>
            CyberSafe<span>®</span>
          </strong>
          <small>ASSISTANT</small>
        </span>
      </button>
      <div className="workspace-label">
        <span className="workspace-avatar">
          {user?.name.trim().charAt(0) || "?"}
        </span>
        <div>
          <strong>{user?.name || shell.session}</strong>
          <small>{shell.personalWorkspace}</small>
        </div>
        <ChevronRight size={14} />
      </div>
      <nav aria-label={shell.mainNavigation}>
        <LayoutGroup>
        {groups.map((g) => (
          <div className="nav-group" key={g.id}>
            <div className="nav-label">
              {messages.navigationGroups[g.id].toLocaleUpperCase(language)}
            </div>
            {g.items.map((i) => {
              const label = messages.navigation[i.id];
              const active =
                i.id === activePage ||
                (i.id === "threats" && activePage === "quarantine");
              return (
                <button
                  key={i.id}
                  className={active ? "active" : undefined}
                  aria-current={active ? "page" : undefined}
                  aria-label={label}
                  title={collapsed ? label : undefined}
                  onClick={() => onNavigate(i.id)}
                >
                  <i.icon size={i.iconSize ?? 18} strokeWidth={i.iconStrokeWidth ?? 1.65} />
                  <span>{label}</span>
                  {active && (transitions ? (
                    <motion.i aria-hidden="true" className="nav-indicator" layoutId="sidebar-accent-rail"
                      transition={{ layout: { type: "spring", stiffness: 540, damping: 42, mass: 0.65 } }} />
                  ) : <i aria-hidden="true" className="nav-indicator" />)}
                </button>
              );
            })}
          </div>
        ))}
        </LayoutGroup>
      </nav>
      <div data-cs-matrix-dock="" aria-hidden="true" style={{height:'var(--matrix-dock-slot-h, 0px)',flexShrink:0}} />
      <div className="sidebar-bottom" data-cs-reserve="matrix">
        <div
          className="isolation"
          data-unavailable={serviceUnavailable ? "true" : undefined}
          title={!serviceUnavailable && analysisOperational ? shell.engineDetail : undefined}
        >
          <span className="isolation-dot" />
          <span>
            {serviceUnavailable ? text("Serviço indisponível", "Service unavailable")
              : analysisOperational ? shell.engines : level ? messages.protection[level] : shell.checking}
            <small>{serviceUnavailable ? text("Sem leitura da proteção", "No protection reading") : shell.reportedStatus}</small>
          </span>
        </div>
        <button
          className="collapse-button"
          aria-label={collapsed ? shell.expand : shell.collapse}
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? (
            <PanelLeftOpen size={17} />
          ) : (
            <PanelLeftClose size={17} />
          )}
          <span>{shell.collapse}</span>
        </button>
        {onLogout && (
          <button
            className="collapse-button"
            onClick={onLogout}
            aria-label={shell.signOut}
          >
            <LogOut size={17} />
            <span>{shell.signOut}</span>
          </button>
        )}
      </div>
    </aside>
  );
}
