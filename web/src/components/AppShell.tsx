import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { AdminPanel } from "./AdminPanel";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { ManageView, type OpenSettingTarget } from "./ManageView";
import { ResolveLookup } from "./ResolveLookup";

// Edit this to change the subtitle shown under the DriftLess title.
const APP_TAGLINE = "Layered configuration and RBAC policy manager.";

const PAGE_SIDE_PADDING = "16px";

type Tab = "lookup" | "manage" | "admin";

/** There's no router library here - this is the whole routing layer. The
 * hash is the only part of the URL that can change without a page reload,
 * so a plain `<a href="#manage/product/1/setting/30">` works as a real,
 * bookmarkable/shareable link while staying a single-page app. */
function parseHash(hash: string): { tab: Tab; openTarget: OpenSettingTarget | null } {
  const path = hash.replace(/^#/, "");
  const settingMatch = path.match(/^manage\/product\/(\d+)\/setting\/(\d+)$/);
  if (settingMatch) {
    return { tab: "manage", openTarget: { productId: Number(settingMatch[1]), settingId: Number(settingMatch[2]) } };
  }
  if (path === "manage" || path === "admin" || path === "lookup") {
    return { tab: path, openTarget: null };
  }
  return { tab: "lookup", openTarget: null };
}

export function AppShell() {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState<Tab>(() => parseHash(window.location.hash).tab);
  const [openTarget, setOpenTarget] = useState<OpenSettingTarget | null>(() => parseHash(window.location.hash).openTarget);
  const [showChangePassword, setShowChangePassword] = useState(false);

  useEffect(() => {
    function onHashChange() {
      const parsed = parseHash(window.location.hash);
      setTab(parsed.tab);
      setOpenTarget(parsed.openTarget);
    }
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  function selectTab(next: Tab) {
    setTab(next);
    window.location.hash = next;
  }

  if (!user) return null;

  return (
    <div style={{ fontFamily: "sans-serif", padding: `1.5rem ${PAGE_SIDE_PADDING}` }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.5rem" }}>
        <div>
          <h1 style={{ margin: 0, lineHeight: 1.2 }}>DriftLess</h1>
          <p style={{ margin: "0.25rem 0 0", color: "#666" }}>{APP_TAGLINE}</p>
        </div>
        <div style={{ textAlign: "right" }}>
          <div>
            {user.username}{" "}
            <span
              style={{
                fontSize: "0.75rem",
                padding: "0.1rem 0.4rem",
                borderRadius: 4,
                background: user.is_admin ? "#dcfce7" : "#f3f4f6",
                color: user.is_admin ? "#166534" : "#555",
              }}
            >
              {user.is_admin ? "admin" : "read-only"}
            </span>
          </div>
          <div style={{ marginTop: "0.4rem", display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
            <button onClick={() => setShowChangePassword((v) => !v)}>
              {showChangePassword ? "Cancel" : "Change password"}
            </button>
            <button onClick={() => logout()}>Log out</button>
          </div>
          {showChangePassword && <ChangePasswordForm onDone={() => setShowChangePassword(false)} />}
        </div>
      </header>

      <nav style={{ display: "flex", gap: "0.5rem", marginBottom: "1.5rem", borderBottom: "1px solid #e5e5e5" }}>
        <TabButton active={tab === "lookup"} onClick={() => selectTab("lookup")}>
          Lookup
        </TabButton>
        <TabButton active={tab === "manage"} onClick={() => selectTab("manage")}>
          Manage
        </TabButton>
        {user.is_admin && (
          <TabButton active={tab === "admin"} onClick={() => selectTab("admin")}>
            Admin
          </TabButton>
        )}
      </nav>

      {tab === "lookup" && <ResolveLookup />}
      {tab === "manage" && (
        <ManageView canEdit={user.is_admin} openTarget={openTarget} onOpenTargetConsumed={() => setOpenTarget(null)} />
      )}
      {tab === "admin" && user.is_admin && <AdminPanel />}
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: "0.5rem 1rem",
        border: "none",
        borderBottom: active ? "2px solid #2563eb" : "2px solid transparent",
        background: "none",
        fontWeight: active ? 600 : 400,
        cursor: "pointer",
      }}
    >
      {children}
    </button>
  );
}
