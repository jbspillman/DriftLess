import { useEffect, useState } from "react";
import { ApiError, products } from "../api/client";
import type { Product } from "../api/types";
import { useToast } from "../context/ToastContext";
import { RegionCheckboxList } from "./AddForms";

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

type UseCaseEntity = { id: number; product_id: number | null; code: string; name: string; applicable_region_ids: number[] };

export function UseCaseForm({
  title,
  entity,
  canEdit,
  onSave,
  onDelete,
}: {
  title: string;
  entity: UseCaseEntity;
  canEdit: boolean;
  onSave: (data: { product_id: number; code: string; name: string; applicable_region_ids: number[] }) => Promise<unknown>;
  onDelete: () => Promise<unknown>;
}) {
  const [productId, setProductId] = useState(entity.product_id !== null ? String(entity.product_id) : "");
  const [productList, setProductList] = useState<Product[]>([]);
  const [code, setCode] = useState(entity.code);
  const [name, setName] = useState(entity.name);
  const [regionIds, setRegionIds] = useState(entity.applicable_region_ids);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    products.list().then(setProductList).catch(() => setProductList([]));
  }, []);

  useEffect(() => {
    setProductId(entity.product_id !== null ? String(entity.product_id) : "");
    setCode(entity.code);
    setName(entity.name);
    setRegionIds(entity.applicable_region_ids);
  }, [entity]);

  async function handleSave() {
    setError(null);
    setSaving(true);
    try {
      await onSave({ product_id: Number(productId), code, name, applicable_region_ids: regionIds });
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
      {entity.product_id === null && (
        <p style={{ color: "#b45309" }}>
          No Product assigned yet - this Pattern predates that requirement. Assign one below.
        </p>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", maxWidth: 400 }}>
        <label>
          Product
          <select value={productId} disabled={!canEdit} onChange={(e) => setProductId(e.target.value)} style={inputStyle}>
            <option value="">(select)</option>
            {productList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Code
          <input value={code} disabled={!canEdit} onChange={(e) => setCode(e.target.value)} style={inputStyle} />
        </label>
        <label>
          Name
          <input value={name} disabled={!canEdit} onChange={(e) => setName(e.target.value)} style={inputStyle} />
        </label>
        <label>
          Applicable Regions (none checked = applies everywhere)
          {canEdit ? (
            <RegionCheckboxList selectedIds={regionIds} onChange={setRegionIds} />
          ) : (
            <span style={{ color: "#666" }}>{regionIds.length === 0 ? "Everywhere" : regionIds.join(", ")}</span>
          )}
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
    </div>
  );
}

type SiteEntity = { id: number; code: string; name: string; site_number: string };

export function SiteForm({
  title,
  entity,
  canEdit,
  onSave,
  onDelete,
  extraActions,
}: {
  title: string;
  entity: SiteEntity;
  canEdit: boolean;
  onSave: (data: { code: string; name: string; site_number: string }) => Promise<unknown>;
  onDelete: () => Promise<unknown>;
  extraActions?: React.ReactNode;
}) {
  const [siteNumber, setSiteNumber] = useState(entity.site_number);
  const [code, setCode] = useState(entity.code);
  const [name, setName] = useState(entity.name);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    setSiteNumber(entity.site_number);
    setCode(entity.code);
    setName(entity.name);
  }, [entity]);

  async function handleSave() {
    setError(null);
    setSaving(true);
    try {
      await onSave({ code, name, site_number: siteNumber });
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
          Site number (real-estate ID, globally unique)
          <input value={siteNumber} disabled={!canEdit} onChange={(e) => setSiteNumber(e.target.value)} style={inputStyle} />
        </label>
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
