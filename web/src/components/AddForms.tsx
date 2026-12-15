import { useEffect, useState } from "react";
import { ApiError, environments, productVersions, products, regions, usecases } from "../api/client";
import type { DataType, Environment, NamespaceType, Product, ProductVersion, Region, ResourceLevel, UseCase } from "../api/types";
import { useToast } from "../context/ToastContext";

export function RegionCheckboxList({
  selectedIds,
  onChange,
}: {
  selectedIds: number[];
  onChange: (ids: number[]) => void;
}) {
  const [regionList, setRegionList] = useState<Region[]>([]);

  useEffect(() => {
    regions.list().then(setRegionList).catch(() => setRegionList([]));
  }, []);

  function toggle(id: number) {
    onChange(selectedIds.includes(id) ? selectedIds.filter((i) => i !== id) : [...selectedIds, id]);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", maxHeight: 150, overflowY: "auto" }}>
      {regionList.map((r) => (
        <label key={r.id} style={{ fontWeight: "normal", display: "flex", alignItems: "center", gap: "0.4rem" }}>
          <input type="checkbox" checked={selectedIds.includes(r.id)} onChange={() => toggle(r.id)} />
          {r.name}
        </label>
      ))}
      {regionList.length === 0 && <span style={{ color: "#999", fontSize: "0.85rem" }}>No regions yet.</span>}
    </div>
  );
}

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
  const { showToast } = useToast();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await onAdd({ code, name });
      showToast(`${title} created.`);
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

export function AddUseCaseForm({
  onAdd,
  onCancel,
}: {
  onAdd: (data: { product_id: number; code: string; name: string; applicable_region_ids: number[] }) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [productId, setProductId] = useState("");
  const [productList, setProductList] = useState<Product[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [regionIds, setRegionIds] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    products.list().then(setProductList).catch(() => setProductList([]));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await onAdd({ product_id: Number(productId), code, name, applicable_region_ids: regionIds });
      showToast("UseCase / Pattern created.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Create failed");
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ maxWidth: 400 }}>
      <h2>Add UseCase / Pattern</h2>
      <label>
        Product
        <select value={productId} onChange={(e) => setProductId(e.target.value)} required style={inputStyle}>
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
        <input value={code} onChange={(e) => setCode(e.target.value)} required style={inputStyle} />
      </label>
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} required style={inputStyle} />
      </label>
      <label>
        Applicable Regions (none checked = applies everywhere)
        <RegionCheckboxList selectedIds={regionIds} onChange={setRegionIds} />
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

export function AddSiteForm({
  onAdd,
  onCancel,
}: {
  onAdd: (data: { code: string; name: string; site_number: string }) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [siteNumber, setSiteNumber] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await onAdd({ code, name, site_number: siteNumber });
      showToast("Site created.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Create failed");
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ maxWidth: 400 }}>
      <h2>Add Site</h2>
      <label>
        Site number (real-estate ID, globally unique)
        <input value={siteNumber} onChange={(e) => setSiteNumber(e.target.value)} required style={inputStyle} placeholder="00070" />
      </label>
      <label>
        Code
        <input value={code} onChange={(e) => setCode(e.target.value)} required style={inputStyle} placeholder="NA-NE-CRL01" />
      </label>
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} required style={inputStyle} placeholder="Carlstadt, NJ" />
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

export function AddGlobalDefaultForm({
  onAdd,
  onCancel,
}: {
  onAdd: (data: { code: string; name: string; value: unknown; description: string | null }) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [valueText, setValueText] = useState('[\n  ""\n]');
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    let value: unknown;
    try {
      value = JSON.parse(valueText);
    } catch {
      setError("Value must be valid JSON - e.g. a list of servers: [\"10.0.0.1\", \"10.0.0.2\"]");
      return;
    }
    try {
      await onAdd({ code, name, value, description: description || null });
      showToast("Global default created.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Create failed");
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ maxWidth: 480 }}>
      <h2>Add Global Default</h2>
      <p style={{ color: "#666", fontSize: "0.85rem" }}>
        A reusable reference value (e.g. standard NTP/DNS/LDAP servers) independent of any platform. Picking one when
        creating a setting's override copies this value in once - it does not stay linked.
      </p>
      <label>
        Code
        <input value={code} onChange={(e) => setCode(e.target.value)} required style={inputStyle} placeholder="NTP_STD" />
      </label>
      <label>
        Name
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          style={inputStyle}
          placeholder="Standard NTP Servers"
        />
      </label>
      <label>
        Value (JSON)
        <textarea
          value={valueText}
          onChange={(e) => setValueText(e.target.value)}
          required
          rows={6}
          style={{ ...inputStyle, fontFamily: "monospace", fontSize: "0.85rem", resize: "vertical" }}
        />
      </label>
      <label>
        Description
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} style={inputStyle} />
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

export function AddPlaceholderDocForm({
  onAdd,
  onCancel,
}: {
  onAdd: (data: { code: string; name: string; description: string | null; how_to_find: string | null }) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [howToFind, setHowToFind] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await onAdd({ code, name, description: description || null, how_to_find: howToFind || null });
      showToast("Placeholder doc created.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Create failed");
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ maxWidth: 480 }}>
      <h2>Add Placeholder</h2>
      <p style={{ color: "#666", fontSize: "0.85rem" }}>
        Documents a template placeholder (e.g. <code>admin_namespace_uuid</code>) - what it means and how to find its
        real value on a live system. Reference material only, not enforced anywhere.
      </p>
      <label>
        Code (as used in templates)
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
          style={{ ...inputStyle, fontFamily: "monospace" }}
          placeholder="admin_namespace_uuid"
        />
      </label>
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} required style={inputStyle} placeholder="Admin Namespace UUID" />
      </label>
      <label>
        Description (what it's for)
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} style={inputStyle} />
      </label>
      <label>
        How to find it on a live system
        <textarea value={howToFind} onChange={(e) => setHowToFind(e.target.value)} rows={4} style={inputStyle} />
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
  onAdd: (data: { version: string; spec_content: string }) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [version, setVersion] = useState("");
  const [specContent, setSpecContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await onAdd({ version, spec_content: specContent });
      showToast("Product version created.");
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
      <label>
        Swagger/OpenAPI spec (YAML or JSON)
        <textarea
          value={specContent}
          onChange={(e) => setSpecContent(e.target.value)}
          required
          rows={10}
          style={{ ...inputStyle, fontFamily: "monospace", fontSize: "0.8rem", resize: "vertical" }}
          placeholder="Required even if unchanged from the prior minor release - paste the vendor's full spec here."
        />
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

export function AddClusterForm({
  onAdd,
  onCancel,
}: {
  onAdd: (data: { name: string; product_version_id: number; environment_id: number }) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [productId, setProductId] = useState("");
  const [versionId, setVersionId] = useState("");
  const [environmentId, setEnvironmentId] = useState("");
  const [productList, setProductList] = useState<Product[]>([]);
  const [versionList, setVersionList] = useState<ProductVersion[]>([]);
  const [environmentList, setEnvironmentList] = useState<Environment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    products.list().then(setProductList).catch(() => setProductList([]));
    environments.list().then(setEnvironmentList).catch(() => setEnvironmentList([]));
  }, []);

  useEffect(() => {
    if (!productId) {
      setVersionList([]);
      setVersionId("");
      return;
    }
    productVersions.listByProduct(Number(productId)).then(setVersionList).catch(() => setVersionList([]));
  }, [productId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await onAdd({ name, product_version_id: Number(versionId), environment_id: Number(environmentId) });
      showToast("File cluster created.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Create failed");
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ maxWidth: 400 }}>
      <h2>Add File Cluster</h2>
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} required style={inputStyle} />
      </label>
      <label>
        Product
        <select value={productId} onChange={(e) => setProductId(e.target.value)} required style={inputStyle}>
          <option value="">(select)</option>
          {productList.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Version
        <select value={versionId} onChange={(e) => setVersionId(e.target.value)} required disabled={!productId} style={inputStyle}>
          <option value="">(select)</option>
          {versionList.map((v) => (
            <option key={v.id} value={v.id}>
              {v.version}
            </option>
          ))}
        </select>
      </label>
      <label>
        Environment
        <select value={environmentId} onChange={(e) => setEnvironmentId(e.target.value)} required style={inputStyle}>
          <option value="">(select)</option>
          {environmentList.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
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

export function AddNamespaceForm({
  onAdd,
  onCancel,
}: {
  onAdd: (data: { name: string; type: NamespaceType; usecase_id?: number | null; uuid?: string | null }) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [type, setType] = useState<NamespaceType>("data");
  const [usecaseId, setUsecaseId] = useState("");
  const [uuid, setUuid] = useState("");
  const [usecaseList, setUsecaseList] = useState<UseCase[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    usecases.list().then(setUsecaseList).catch(() => setUsecaseList([]));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await onAdd({ name, type, usecase_id: usecaseId ? Number(usecaseId) : null, uuid: uuid || null });
      showToast("Namespace created.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Create failed");
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ maxWidth: 400 }}>
      <h2>Add Namespace</h2>
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} required style={inputStyle} />
      </label>
      <label>
        Type
        <select value={type} onChange={(e) => setType(e.target.value as NamespaceType)} style={inputStyle}>
          <option value="admin">Admin</option>
          <option value="data">Data</option>
        </select>
      </label>
      <label>
        UseCase / Pattern (optional - usually set for Data namespaces)
        <select value={usecaseId} onChange={(e) => setUsecaseId(e.target.value)} style={inputStyle}>
          <option value="">(none)</option>
          {usecaseList.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        UUID (optional - the real SVM/Access Zone UUID, if known; DriftLess never looks this up live)
        <input value={uuid} onChange={(e) => setUuid(e.target.value)} style={inputStyle} />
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

export function AddSettingForm({
  onAdd,
  onCancel,
}: {
  onAdd: (data: {
    key: string;
    display_name: string;
    data_type: DataType;
    resource_level: ResourceLevel;
    global_value: unknown;
  }) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [key, setKey] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [resourceLevel, setResourceLevel] = useState<ResourceLevel>("namespace");
  const [globalValue, setGlobalValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  function parseGlobalValue(): unknown {
    // Same JSON-syntax-or-literal-string idiom as the override value box
    // (parseValue in LayersPanel.tsx) - a number/array/object/quoted string
    // parses as that; anything else is stored as the literal text.
    try {
      return JSON.parse(globalValue);
    } catch {
      return globalValue;
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      // Every setting starts CLI-only (no templates yet) - Data Type only
      // matters once it has an API body with real typed values, so it
      // defaults to string here and gets set properly in the detail panel
      // once an API template is added.
      await onAdd({
        key,
        display_name: displayName,
        data_type: "string",
        resource_level: resourceLevel,
        global_value: parseGlobalValue(),
      });
      showToast("Config setting created with its global default value.");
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
        Resource level
        <select value={resourceLevel} onChange={(e) => setResourceLevel(e.target.value as ResourceLevel)} style={inputStyle}>
          {RESOURCE_LEVELS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </label>
      <label>
        Global default value
        <textarea
          value={globalValue}
          onChange={(e) => setGlobalValue(e.target.value)}
          required
          rows={3}
          style={{ ...inputStyle, fontFamily: "monospace", fontSize: "0.85rem", resize: "vertical" }}
          placeholder='A number, "a quoted string", ["a", "list"], or an {"object"} - or just plain text, which is stored as-is.'
        />
      </label>
      <p style={{ color: "#666", fontSize: "0.85rem" }}>
        This becomes the setting's global default (an override scoped to nothing - applies everywhere until
        something more specific wins). Templates, external IDs, and applicable versions (defaults to all versions)
        can be filled in after creation. Data type defaults to string (CLI-only) - set it once an API template
        needs real typed values.
      </p>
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
