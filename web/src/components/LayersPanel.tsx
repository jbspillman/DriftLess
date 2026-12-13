import { Fragment, useEffect, useState } from "react";
import {
  ApiError,
  businessUnits,
  configValues,
  environments as environmentsApi,
  globalDefaults,
  productVersions,
  regions,
  sites,
  usecases,
} from "../api/client";
import type {
  BusinessUnit,
  ConfigSetting,
  ConfigValue,
  ConfigValueHistoryEntry,
  Environment,
  GlobalDefault,
  NamespaceType,
  ProductVersion,
  Region,
  Site,
  UseCase,
} from "../api/types";
import { useToast } from "../context/ToastContext";
import { prettyJson } from "../utils/json";

function scopeSummary(cv: ConfigValue, lookups: Lookups): string {
  const parts: string[] = [];
  if (cv.namespace_type) parts.push(`Namespace=${cv.namespace_type}`);
  if (cv.region_id) parts.push(`Region=${lookups.regions.find((r) => r.id === cv.region_id)?.code ?? cv.region_id}`);
  if (cv.site_id) parts.push(`Site=${lookups.sites.find((s) => s.id === cv.site_id)?.code ?? cv.site_id}`);
  if (cv.business_unit_id)
    parts.push(`BusinessUnit=${lookups.businessUnits.find((b) => b.id === cv.business_unit_id)?.code ?? cv.business_unit_id}`);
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
  businessUnits: BusinessUnit[];
  usecases: UseCase[];
  environments: Environment[];
  versions: ProductVersion[];
  globalDefaults: GlobalDefault[];
};

export function LayersPanel({ setting, canEdit }: { setting: ConfigSetting; canEdit: boolean }) {
  const [values, setValues] = useState<ConfigValue[]>([]);
  const [lookups, setLookups] = useState<Lookups>({
    regions: [],
    sites: [],
    businessUnits: [],
    usecases: [],
    environments: [],
    versions: [],
    globalDefaults: [],
  });
  const [showAdd, setShowAdd] = useState(false);
  const [editingValue, setEditingValue] = useState<ConfigValue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [historyByValueId, setHistoryByValueId] = useState<Record<number, ConfigValueHistoryEntry[]>>({});
  const { showToast } = useToast();

  async function refresh() {
    const vals = await configValues.listBySetting(setting.id);
    setValues(vals);
  }

  useEffect(() => {
    refresh().catch(() => setValues([]));
    Promise.all([
      regions.list(),
      businessUnits.list(),
      usecases.list(),
      environmentsApi.list(),
      productVersions.listByProduct(setting.product_id),
      globalDefaults.list(),
    ]).then(([r, b, u, e, v, g]) =>
      setLookups({ regions: r, sites: [], businessUnits: b, usecases: u, environments: e, versions: v, globalDefaults: g }),
    );
    setShowAdd(false);
    setEditingValue(null);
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

  async function handleLock(id: number) {
    try {
      await configValues.lock(id);
      await refresh();
      showToast("Override locked - tested and closed out.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Lock failed");
    }
  }

  async function handleUnlock(id: number) {
    if (!window.confirm("Unlock this override? It can be edited or removed again once unlocked.")) return;
    try {
      await configValues.unlock(id);
      await refresh();
      showToast("Override unlocked.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unlock failed");
    }
  }

  async function toggleHistory(id: number) {
    if (historyByValueId[id]) {
      setHistoryByValueId((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    try {
      const entries = await configValues.history(id);
      setHistoryByValueId((prev) => ({ ...prev, [id]: entries }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load history");
    }
  }

  return (
    <div style={{ marginTop: "1.5rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h3 style={{ margin: 0 }}>Layers (scoped overrides)</h3>
        {canEdit && (
          <button
            onClick={() => {
              setEditingValue(null);
              setShowAdd(!showAdd);
            }}
          >
            {showAdd ? "Cancel" : "+ Add override"}
          </button>
        )}
      </div>
      {error && <p style={{ color: "crimson" }}>{error}</p>}

      {(showAdd || editingValue) && (
        <AddLayerForm
          setting={setting}
          lookups={lookups}
          existing={editingValue}
          onCancel={() => {
            setShowAdd(false);
            setEditingValue(null);
          }}
          onSaved={async () => {
            setShowAdd(false);
            setEditingValue(null);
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
            <th style={thStyle}>Change request</th>
            <th style={thStyle}>Created by</th>
            <th style={thStyle}>Status</th>
            {canEdit && <th style={thStyle} />}
          </tr>
        </thead>
        <tbody>
          {values.map((cv) => (
            <Fragment key={cv.id}>
              <tr>
                <td style={tdStyle}>{scopeSummary(cv, lookups)}</td>
                <td style={tdStyle}>
                  <pre style={jsonPreStyle}>{prettyJson(cv.value)}</pre>
                </td>
                <td style={tdStyle}>{cv.notes ?? ""}</td>
                <td style={tdStyle}>{cv.change_request_ref ?? ""}</td>
                <td style={tdStyle}>{cv.created_by}</td>
                <td style={tdStyle}>
                  {cv.is_locked ? (
                    <span style={{ color: "#166534", fontWeight: 600 }}>🔒 locked by {cv.locked_by}</span>
                  ) : (
                    <span style={{ color: "#999" }}>draft</span>
                  )}
                </td>
                {canEdit && (
                  <td style={{ ...tdStyle, display: "flex", gap: "0.4rem" }}>
                    <button
                      onClick={() => {
                        setShowAdd(false);
                        setEditingValue(cv);
                      }}
                      disabled={cv.is_locked}
                      title={cv.is_locked ? "Unlock first to edit" : undefined}
                    >
                      Edit
                    </button>
                    {cv.is_locked ? (
                      <button onClick={() => handleUnlock(cv.id)}>Unlock</button>
                    ) : (
                      <button onClick={() => handleLock(cv.id)}>Mark tested &amp; lock</button>
                    )}
                    <button onClick={() => handleDelete(cv.id)} disabled={cv.is_locked} style={{ color: "crimson" }}>
                      Remove
                    </button>
                    <button onClick={() => toggleHistory(cv.id)}>{historyByValueId[cv.id] ? "Hide history" : "History"}</button>
                  </td>
                )}
              </tr>
              {historyByValueId[cv.id] && (
                <tr key={`${cv.id}-history`}>
                  <td style={tdStyle} colSpan={canEdit ? 7 : 6}>
                    {historyByValueId[cv.id].length === 0 ? (
                      <em style={{ color: "#999" }}>No prior versions - this override hasn't been changed yet.</em>
                    ) : (
                      <table style={{ width: "100%", borderCollapse: "collapse" }}>
                        <thead>
                          <tr>
                            <th style={thStyle}>At</th>
                            <th style={thStyle}>By</th>
                            <th style={thStyle}>Prior value</th>
                            <th style={thStyle}>Prior notes</th>
                            <th style={thStyle}>Prior change request</th>
                          </tr>
                        </thead>
                        <tbody>
                          {historyByValueId[cv.id].map((h) => (
                            <tr key={h.id}>
                              <td style={tdStyle}>{new Date(h.at).toLocaleString()}</td>
                              <td style={tdStyle}>{h.by}</td>
                              <td style={tdStyle}>
                                <pre style={jsonPreStyle}>{prettyJson(h.value)}</pre>
                              </td>
                              <td style={tdStyle}>{h.notes ?? ""}</td>
                              <td style={tdStyle}>{h.change_request_ref ?? ""}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
          {values.length === 0 && (
            <tr>
              <td style={tdStyle} colSpan={canEdit ? 7 : 6}>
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
  onSaved,
  onCancel,
  existing,
}: {
  setting: ConfigSetting;
  lookups: Lookups;
  onSaved: () => Promise<void>;
  onCancel: () => void;
  existing: ConfigValue | null;
}) {
  const [regionId, setRegionId] = useState(existing?.region_id ? String(existing.region_id) : "");
  const [siteId, setSiteId] = useState(existing?.site_id ? String(existing.site_id) : "");
  const [businessUnitId, setBusinessUnitId] = useState(existing?.business_unit_id ? String(existing.business_unit_id) : "");
  const [usecaseId, setUsecaseId] = useState(existing?.usecase_id ? String(existing.usecase_id) : "");
  const [versionId, setVersionId] = useState(existing?.product_version_id ? String(existing.product_version_id) : "");
  const [environmentId, setEnvironmentId] = useState(existing?.environment_id ? String(existing.environment_id) : "");
  const [namespaceType, setNamespaceType] = useState<"" | NamespaceType>(existing?.namespace_type ?? "");
  const [value, setValue] = useState(existing ? (typeof existing.value === "string" ? existing.value : prettyJson(existing.value)) : "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [changeRequestRef, setChangeRequestRef] = useState(existing?.change_request_ref ?? "");
  const [prefillId, setPrefillId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  function handlePrefill(id: string) {
    setPrefillId(id);
    if (!id) return;
    const picked = lookups.globalDefaults.find((g) => g.id === Number(id));
    if (picked) setValue(prettyJson(picked.value));
  }

  const filteredSites = regionId ? lookups.sites.filter((s) => s.region_id === Number(regionId)) : lookups.sites;

  function parseValue(): unknown {
    if (setting.data_type === "bool") return value === "true";
    // Valid-JSON-syntax check, not a data-type-specific check - if it
    // parses as JSON (number, array, object, quoted string, ...), use that;
    // otherwise treat it as a literal string. Same pattern as the API SET
    // payload box (parseBodyText in SettingsForProductPanel.tsx).
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const fields = {
      region_id: regionId ? Number(regionId) : null,
      site_id: siteId ? Number(siteId) : null,
      business_unit_id: businessUnitId ? Number(businessUnitId) : null,
      usecase_id: usecaseId ? Number(usecaseId) : null,
      product_version_id: versionId ? Number(versionId) : null,
      environment_id: environmentId ? Number(environmentId) : null,
      namespace_type: namespaceType || null,
      value: parseValue(),
      notes: notes || null,
      change_request_ref: changeRequestRef || null,
    };
    try {
      if (existing) {
        await configValues.update(existing.id, fields);
        showToast("Override updated.");
      } else {
        await configValues.create({ setting_id: setting.id, ...fields });
        showToast("Override added.");
      }
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : existing ? "Update failed" : "Invalid value or create failed");
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ border: "1px solid #ddd", padding: "0.75rem", marginTop: "0.5rem" }}>
      {existing && <strong>Editing override #{existing.id}</strong>}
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
        <ScopeSelect
          label="Business Unit"
          value={businessUnitId}
          onChange={setBusinessUnitId}
          options={lookups.businessUnits.map((b) => [b.id, b.code])}
        />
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
            <textarea
              value={value}
              onChange={(e) => setValue(e.target.value)}
              required
              rows={5}
              style={{ ...inputStyle, fontFamily: "monospace", fontSize: "0.85rem", resize: "vertical" }}
              placeholder='A number, "a quoted string", ["a", "list"], or an {"object"} - or just plain text, which is stored as-is.'
            />
          )}
        </label>
      </div>
      {lookups.globalDefaults.length > 0 && (
        <label>
          Prefill value from Global Default (copies in once, doesn't stay linked)
          <select value={prefillId} onChange={(e) => handlePrefill(e.target.value)} style={inputStyle}>
            <option value="">(none)</option>
            {lookups.globalDefaults.map((g) => (
              <option key={g.id} value={g.id}>
                {g.code} - {g.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Notes (why this differs from default)
        <input value={notes} onChange={(e) => setNotes(e.target.value)} style={inputStyle} />
      </label>
      <label>
        Change request reference
        <input value={changeRequestRef} onChange={(e) => setChangeRequestRef(e.target.value)} style={inputStyle} />
      </label>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button type="submit">{existing ? "Save changes" : "Add override"}</button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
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
const jsonPreStyle: React.CSSProperties = {
  margin: 0,
  fontFamily: "monospace",
  fontSize: "0.8rem",
  whiteSpace: "pre-wrap",
  wordBreak: "break-word",
};
