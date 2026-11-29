import { useState } from "react";
import { ApiError } from "../api/client";
import type { DataType, ResourceLevel } from "../api/types";

export function AddCodeNameForm({
  title,
  onAdd,
  onCancel,
}: {
  title: string;
  onAdd: (data: { code: string; name: string }) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await onAdd({ code, name });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Create failed");
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ maxWidth: 400 }}>
      <h2>{title}</h2>
      <label>
        Code
        <input value={code} onChange={(e) => setCode(e.target.value)} required style={inputStyle} />
      </label>
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} required style={inputStyle} />
      </label>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem" }}>
        <button type="submit">Create</button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function AddVersionForm({
  onAdd,
  onCancel,
}: {
  onAdd: (data: { version: string }) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [version, setVersion] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await onAdd({ version });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Create failed");
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ maxWidth: 400 }}>
      <h2>Add Product Version</h2>
      <label>
        Version
        <input value={version} onChange={(e) => setVersion(e.target.value)} required style={inputStyle} />
      </label>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem" }}>
        <button type="submit">Create</button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

const RESOURCE_LEVELS: ResourceLevel[] = ["cluster", "namespace", "storage_pool", "path", "share_export"];
const DATA_TYPES: DataType[] = ["bool", "int", "string", "enum", "json"];

export function AddSettingForm({
  onAdd,
  onCancel,
}: {
  onAdd: (data: { key: string; display_name: string; data_type: DataType; resource_level: ResourceLevel }) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [key, setKey] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [dataType, setDataType] = useState<DataType>("bool");
  const [resourceLevel, setResourceLevel] = useState<ResourceLevel>("namespace");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await onAdd({ key, display_name: displayName, data_type: dataType, resource_level: resourceLevel });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Create failed");
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ maxWidth: 400 }}>
      <h2>Add Config Setting</h2>
      <label>
        Key
        <input value={key} onChange={(e) => setKey(e.target.value)} required style={inputStyle} placeholder="namespace.nfs.service.enabled" />
      </label>
      <label>
        Display name
        <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required style={inputStyle} />
      </label>
      <label>
        Data type
        <select value={dataType} onChange={(e) => setDataType(e.target.value as DataType)} style={inputStyle}>
          {DATA_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <label>
        Resource level
        <select value={resourceLevel} onChange={(e) => setResourceLevel(e.target.value as ResourceLevel)} style={inputStyle}>
          {RESOURCE_LEVELS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </label>
      <p style={{ color: "#666", fontSize: "0.85rem" }}>Templates and external IDs can be filled in after creation.</p>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem" }}>
        <button type="submit">Create</button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

const inputStyle: React.CSSProperties = { display: "block", width: "100%", padding: "0.4rem", marginBottom: "0.5rem" };
