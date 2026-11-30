import { useEffect, useState } from "react";
import { ApiError, configValues, environments as environmentsApi, productVersions, regions, sites, usecases } from "../api/client";
import type { ConfigSetting, ConfigValue, Environment, NamespaceType, ProductVersion, Region, Site, UseCase } from "../api/types";
import { useToast } from "../context/ToastContext";

function scopeSummary(cv: ConfigValue, lookups: Lookups): string {
  const parts: string[] = [];
  if (cv.namespace_type) parts.push(`Namespace=${cv.namespace_type}`);
  if (cv.region_id) parts.push(`Region=${lookups.regions.find((r) => r.id === cv.region_id)?.code ?? cv.region_id}`);
  if (cv.site_id) parts.push(`Site=${lookups.sites.find((s) => s.id === cv.site_id)?.code ?? cv.site_id}`);
  if (cv.usecase_id) parts.push(`UseCase=${lookups.usecases.find((u) => u.id === cv.usecase_id)?.code ?? cv.usecase_id}`);
  if (cv.product_version_id)
    parts.push(`Version=${lookups.versions.find((v) => v.id === cv.product_version_id)?.version ?? cv.product_version_id}`);
  if (cv.environment_id)
    parts.push(`Env=${lookups.environments.find((e) => e.id === cv.environment_id)?.code ?? cv.environment_id}`);
  return parts.length ? parts.join(", ") : "Global default";
}

type Lookups = {
  regions: Region[];
  sites: Site[];
  usecases: UseCase[];
  environments: Environment[];
  versions: ProductVersion[];
};

export function LayersPanel({ setting, canEdit }: { setting: ConfigSetting; canEdit: boolean }) {
  const [values, setValues] = useState<ConfigValue[]>([]);
  const [lookups, setLookups] = useState<Lookups>({ regions: [], sites: [], usecases: [], environments: [], versions: [] });
  const [showAdd, setShowAdd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  async function refresh() {
    const vals = await configValues.listBySetting(setting.id);
    setValues(vals);
  }

  useEffect(() => {
    refresh().catch(() => setValues([]));
    Promise.all([regions.list(), usecases.list(), environmentsApi.list(), productVersions.listByProduct(setting.product_id)]).then(
      ([r, u, e, v]) => setLookups({ regions: r, sites: [], usecases: u, environments: e, versions: v }),
    );
    setShowAdd(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setting.id]);

  useEffect(() => {
    Promise.all(lookups.regions.map((r) => sites.listByRegion(r.id))).then((lists) =>
      setLookups((prev) => ({ ...prev, sites: lists.flat() })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookups.regions]);

  async function handleDelete(id: number) {
    if (!window.confirm("Remove this override?")) return;
    try {
      await configValues.remove(id);
      await refresh();
      showToast("Override removed.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delete failed");
    }
  }

  return (
    <div style={{ marginTop: "1.5rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h3 style={{ margin: 0 }}>Layers (scoped overrides)</h3>
        {canEdit && <button onClick={() => setShowAdd(!showAdd)}>{showAdd ? "Cancel" : "+ Add override"}</button>}
      </div>
      {error && <p style={{ color: "crimson" }}>{error}</p>}

      {showAdd && (
        <AddLayerForm
          setting={setting}
          lookups={lookups}
          onAdded={async () => {
            setShowAdd(false);
            await refresh();
          }}
        />
      )}

      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: "0.75rem" }}>
        <thead>
          <tr>
            <th style={thStyle}>Scope</th>
            <th style={thStyle}>Value</th>
            <th style={thStyle}>Notes</th>
            <th style={thStyle}>Created by</th>
            {canEdit && <th style={thStyle} />}
          </tr>
        </thead>
        <tbody>
          {values.map((cv) => (
            <tr key={cv.id}>
              <td style={tdStyle}>{scopeSummary(cv, lookups)}</td>
              <td style={tdStyle}>{JSON.stringify(cv.value)}</td>
              <td style={tdStyle}>{cv.notes ?? ""}</td>
              <td style={tdStyle}>{cv.created_by}</td>
              {canEdit && (
                <td style={tdStyle}>
                  <button onClick={() => handleDelete(cv.id)} style={{ color: "crimson" }}>
                    Remove
                  </button>
                </td>
              )}
            </tr>
          ))}
          {values.length === 0 && (
            <tr>
              <td style={tdStyle} colSpan={canEdit ? 5 : 4}>
                <em>No overrides yet - nothing resolves for this setting until one is added.</em>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function AddLayerForm({
  setting,
  lookups,
  onAdded,
}: {
  setting: ConfigSetting;
  lookups: Lookups;
  onAdded: () => Promise<void>;
}) {
  const [regionId, setRegionId] = useState("");
  const [siteId, setSiteId] = useState("");
  const [usecaseId, setUsecaseId] = useState("");
  const [versionId, setVersionId] = useState("");
  const [environmentId, setEnvironmentId] = useState("");
  const [namespaceType, setNamespaceType] = useState<"" | NamespaceType>("");
  const [value, setValue] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  const filteredSites = regionId ? lookups.sites.filter((s) => s.region_id === Number(regionId)) : lookups.sites;

  function parseValue(): unknown {
    if (setting.data_type === "bool") return value === "true";
    if (setting.data_type === "int") return Number(value);
    if (setting.data_type === "json") return JSON.parse(value);
    return value;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await configValues.create({
        setting_id: setting.id,
        region_id: regionId ? Number(regionId) : null,
        site_id: siteId ? Number(siteId) : null,
        usecase_id: usecaseId ? Number(usecaseId) : null,
        product_version_id: versionId ? Number(versionId) : null,
        environment_id: environmentId ? Number(environmentId) : null,
        namespace_type: namespaceType || null,
        value: parseValue(),
        notes: notes || null,
      });
      await onAdded();
      showToast("Override added.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Invalid value or create failed");
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ border: "1px solid #ddd", padding: "0.75rem", marginTop: "0.5rem" }}>
      <p style={{ color: "#666", fontSize: "0.85rem", margin: "0 0 0.5rem" }}>
        Leave any dimension blank to mean "applies regardless" at that level - leave all blank for a global default.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "0.5rem" }}>
        <label>
          Namespace type
          <select value={namespaceType} onChange={(e) => setNamespaceType(e.target.value as "" | NamespaceType)} style={inputStyle}>
            <option value="">(any)</option>
            <option value="admin">admin</option>
            <option value="data">data</option>
          </select>
        </label>
        <ScopeSelect label="Region" value={regionId} onChange={setRegionId} options={lookups.regions.map((r) => [r.id, r.code])} />
        <ScopeSelect label="Site" value={siteId} onChange={setSiteId} options={filteredSites.map((s) => [s.id, s.code])} />
        <ScopeSelect label="UseCase" value={usecaseId} onChange={setUsecaseId} options={lookups.usecases.map((u) => [u.id, u.code])} />
        <ScopeSelect
          label="Product Version"
          value={versionId}
          onChange={setVersionId}
          options={lookups.versions.map((v) => [v.id, v.version])}
        />
        <ScopeSelect
          label="Environment"
          value={environmentId}
          onChange={setEnvironmentId}
          options={lookups.environments.map((e) => [e.id, e.code])}
        />
        <label>
          Value ({setting.data_type})
          {setting.data_type === "bool" ? (
            <select value={value} onChange={(e) => setValue(e.target.value)} style={inputStyle} required>
              <option value="">(choose)</option>
              <option value="true">true</option>
              <option value="false">false</option>
            </select>
          ) : (
            <input value={value} onChange={(e) => setValue(e.target.value)} style={inputStyle} required />
          )}
        </label>
      </div>
      <label>
        Notes
        <input value={notes} onChange={(e) => setNotes(e.target.value)} style={inputStyle} />
      </label>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <button type="submit">Add override</button>
    </form>
  );
}

function ScopeSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [number, string][];
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} style={inputStyle}>
        <option value="">(any)</option>
        {options.map(([id, text]) => (
          <option key={id} value={id}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

const inputStyle: React.CSSProperties = { display: "block", width: "100%", padding: "0.35rem" };
const thStyle: React.CSSProperties = { textAlign: "left", borderBottom: "2px solid #ddd", padding: "0.35rem", fontSize: "0.85rem" };
const tdStyle: React.CSSProperties = { borderBottom: "1px solid #eee", padding: "0.35rem", fontSize: "0.85rem" };
