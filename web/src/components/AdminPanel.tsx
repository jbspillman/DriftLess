import { useEffect, useState } from "react";
import { admin, ApiError } from "../api/client";
import type { AdminUser, SystemSettings } from "../api/types";
import { useToast } from "../context/ToastContext";

export function AdminPanel() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "2.5rem", maxWidth: 800 }}>
      <UsersSection />
      <SystemSettingsSection />
    </div>
  );
}

function UsersSection() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  async function refresh() {
    try {
      setUsers(await admin.listUsers());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load users");
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function handleToggle(user: AdminUser) {
    try {
      await admin.setUserAdmin(user.id, !user.is_admin);
      await refresh();
      showToast(`${user.username} is now ${!user.is_admin ? "an admin" : "read-only"}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update user");
    }
  }

  return (
    <section>
      <h2>Users</h2>
      <p style={{ color: "#666" }}>
        Grant or revoke admin access per user here. Usernames in <code>DRIFTLESS_ADMIN_USERNAMES</code> are always
        admin regardless of this setting (shown as "allowlist") - that env-based grant is a standing bootstrap/
        break-glass mechanism and can't be revoked from this panel.
      </p>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: "0.75rem" }}>
        <thead>
          <tr>
            <th style={thStyle}>Username</th>
            <th style={thStyle}>Created</th>
            <th style={thStyle}>Status</th>
            <th style={thStyle} />
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td style={tdStyle}>{u.username}</td>
              <td style={tdStyle}>{new Date(u.created_at).toLocaleDateString()}</td>
              <td style={tdStyle}>
                {u.is_admin_via_allowlist ? (
                  <Badge color="#166534" bg="#dcfce7">
                    admin (allowlist)
                  </Badge>
                ) : u.is_admin ? (
                  <Badge color="#166534" bg="#dcfce7">
                    admin
                  </Badge>
                ) : (
                  <Badge color="#555" bg="#f3f4f6">
                    read-only
                  </Badge>
                )}
              </td>
              <td style={tdStyle}>
                {!u.is_admin_via_allowlist && (
                  <button onClick={() => handleToggle(u)} style={{ fontSize: "0.8rem" }}>
                    {u.is_admin ? "Revoke admin" : "Grant admin"}
                  </button>
                )}
              </td>
            </tr>
          ))}
          {users.length === 0 && (
            <tr>
              <td style={tdStyle} colSpan={4}>
                <em>No users yet.</em>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}

function SystemSettingsSection() {
  const [syslogHost, setSyslogHost] = useState("");
  const [syslogPort, setSyslogPort] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    admin
      .getSettings()
      .then((s: SystemSettings) => {
        setSyslogHost(s.syslog_host);
        setSyslogPort(String(s.syslog_port));
        setLoaded(true);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load settings"));
  }, []);

  async function handleSave() {
    setError(null);
    try {
      await admin.updateSettings({ syslog_host: syslogHost, syslog_port: Number(syslogPort) });
      showToast("System settings saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Save failed");
    }
  }

  return (
    <section>
      <h2>System Settings</h2>
      <p style={{ color: "#666" }}>
        Where audit events (every create/update/delete) get sent, as <code>host:port</code>. Takes effect
        immediately on save - no restart needed.
      </p>
      {loaded && (
        <div style={{ display: "flex", gap: "1rem", alignItems: "flex-end", maxWidth: 500 }}>
          <label style={{ flex: 2 }}>
            Syslog Server
            <input value={syslogHost} onChange={(e) => setSyslogHost(e.target.value)} style={inputStyle} />
          </label>
          <label style={{ flex: 1 }}>
            Port
            <input
              type="number"
              value={syslogPort}
              onChange={(e) => setSyslogPort(e.target.value)}
              style={inputStyle}
            />
          </label>
          <button onClick={handleSave} style={{ marginBottom: "0.1rem" }}>
            Save
          </button>
        </div>
      )}
      {error && <p style={{ color: "crimson" }}>{error}</p>}
    </section>
  );
}

function Badge({ children, color, bg }: { children: React.ReactNode; color: string; bg: string }) {
  return (
    <span style={{ fontSize: "0.75rem", padding: "0.1rem 0.5rem", borderRadius: 4, background: bg, color }}>
      {children}
    </span>
  );
}

const inputStyle: React.CSSProperties = { display: "block", width: "100%", padding: "0.4rem" };
const thStyle: React.CSSProperties = { textAlign: "left", borderBottom: "2px solid #ddd", padding: "0.4rem", fontSize: "0.85rem" };
const tdStyle: React.CSSProperties = { borderBottom: "1px solid #eee", padding: "0.4rem", fontSize: "0.85rem" };
