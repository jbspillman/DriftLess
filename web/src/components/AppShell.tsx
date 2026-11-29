import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { ManageView } from "./ManageView";
import { ResolveLookup } from "./ResolveLookup";

export function AppShell() {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState<"lookup" | "manage">("lookup");

  if (!user) return null;

  return (
    <div style={{ fontFamily: "sans-serif", maxWidth: 1100, margin: "0 auto", padding: "1.5rem" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "1rem" }}>
        <div>
          <h1 style={{ margin: 0 }}>DriftLess</h1>
          <p style={{ margin: 0, color: "#666" }}>Layered configuration standards for NetApp ONTAP / Dell OneFS.</p>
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
          <button onClick={() => logout()} style={{ marginTop: "0.25rem" }}>
            Log out
          </button>
        </div>
      </header>

      <nav style={{ display: "flex", gap: "0.5rem", marginBottom: "1.5rem", borderBottom: "1px solid #e5e5e5" }}>
        <TabButton active={tab === "lookup"} onClick={() => setTab("lookup")}>
          Lookup
        </TabButton>
        <TabButton active={tab === "manage"} onClick={() => setTab("manage")}>
          Manage
        </TabButton>
      </nav>

      {tab === "lookup" ? <ResolveLookup /> : <ManageView canEdit={user.is_admin} />}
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
