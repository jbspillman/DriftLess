import { useEffect, useState } from "react";
import { ApiError } from "../api/client";
import { useToast } from "../context/ToastContext";

type Entity = { id: number; code: string; name: string };

export function CodeNameForm<T extends Entity>({
  title,
  entity,
  canEdit,
  onSave,
  onDelete,
  extraActions,
}: {
  title: string;
  entity: T;
  canEdit: boolean;
  onSave: (data: { code: string; name: string }) => Promise<unknown>;
  onDelete: () => Promise<unknown>;
  extraActions?: React.ReactNode;
}) {
  const [code, setCode] = useState(entity.code);
  const [name, setName] = useState(entity.name);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    setCode(entity.code);
    setName(entity.name);
  }, [entity]);

  async function handleSave() {
    setError(null);
    setSaving(true);
    try {
      await onSave({ code, name });
      showToast(`${title} saved.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete this ${title.toLowerCase()}?`)) return;
    setError(null);
    try {
      await onDelete();
      showToast(`${title} deleted.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delete failed");
    }
  }

  return (
    <div>
      <h2>{title}</h2>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", maxWidth: 400 }}>
        <label>
          Code
          <input value={code} disabled={!canEdit} onChange={(e) => setCode(e.target.value)} style={inputStyle} />
        </label>
        <label>
          Name
          <input value={name} disabled={!canEdit} onChange={(e) => setName(e.target.value)} style={inputStyle} />
        </label>
      </div>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      {canEdit && (
        <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem" }}>
          <button onClick={handleSave} disabled={saving}>
            Save
          </button>
          <button onClick={handleDelete} style={{ color: "crimson" }}>
            Delete
          </button>
        </div>
      )}
      {extraActions}
    </div>
  );
}

const inputStyle: React.CSSProperties = { display: "block", width: "100%", padding: "0.4rem" };
