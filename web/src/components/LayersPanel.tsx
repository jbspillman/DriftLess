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

function isGlobalDefaultScope(cv: ConfigValue): boolean {
  return (
    !cv.region_id &&
    !cv.site_id &&
    !cv.business_unit_id &&
    !cv.usecase_id &&
    !cv.product_version_id &&
    !cv.environment_id &&
    !cv.namespace_type
  );
}

// Mirrors DIMENSION_WEIGHTS in api/app/services/resolution.py exactly - used
// here purely for display ordering (most general first), not resolution
// itself. Global default naturally sorts first since it scores 0.
function scoreOf(cv: ConfigValue): number {
  let score = 0;
  if (cv.region_id) score += 1;
  if (cv.site_id) score += 5;
  if (cv.business_unit_id) score += 7;
  if (cv.usecase_id) score += 10;
  if (cv.namespace_type) score += 20;
  if (cv.product_version_id) score += 100;
  if (cv.environment_id) score += 1000;
  return score;
}

function scopeSummary(cv: ConfigValue, lookups: Lookups): string {
  const parts: string[] = [];
  if (cv.namespace_type) parts.push(`Namespace=${cv.namespace_type}`);
  if (cv.region_id) parts.push(`Region=${lookups.regions.find((r) => r.id === cv.region_id)?.code ?? cv.region_id}`);
  if (cv.site_id) {
    const site = lookups.sites.find((s) => s.id === cv.site_id);
    parts.push(`Site=${site ? `[${site.site_number}] ${site.code}` : cv.site_id}`);
  }
  if (cv.business_unit_id)
    parts.push(`BusinessUnit=${lookups.businessUnits.find((b) => b.id === cv.business_unit_id)?.code ?? cv.business_unit_id}`);
  if (cv.usecase_id) parts.push(`UseCase=${lookups.usecases.find((u) => u.id === cv.usecase_id)?.code ?? cv.usecase_id}`);
  if (cv.product_version_id)
    parts.push(`Version=${lookups.versions.find((v) => v.id === cv.product_version_id)?.version ?? cv.product_version_id}`);
  if (cv.environment_id)
    parts.push(`Env=${lookups.environments.find((e) => e.id === cv.environment_id)?.code ?? cv.environment_id}`);
  return parts.length ? parts.join(", ") : "Global Default";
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
  const [showGlobalForm, setShowGlobalForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyByValueId, setHistoryByValueId] = useState<Record<number, ConfigValueHistoryEntry[]>>({});
  const { showToast } = useToast();

  async function refresh() {
    const vals = await configValues.listBySetting(setting.id);
    setValues(vals);
  }

  function closeAllForms() {
    setShowAdd(false);
    setEditingValue(null);
    setShowGlobalForm(false);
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
    closeAllForms();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setting.id]);

  useEffect(() => {
    Promise.all(lookups.regions.map((r) => sites.listByRegion(r.id))).then((lists) =>
      setLookups((prev) => ({ ...prev, sites: lists.flat() })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookups.regions]);

  const sortedValues = [...values].sort((a, b) => scoreOf(a) - scoreOf(b));
  const globalDefault = values.find(isGlobalDefaultScope) ?? null;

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
        <h3 style={{ margin: 0 }}>Layers</h3>
        {canEdit && (
          <button
            onClick={() => {
              setEditingValue(null);
              setShowGlobalForm(false);
              setShowAdd(!showAdd);
            }}
          >
            {showAdd ? "Cancel" : "+ Add override"}
          </button>
        )}
      </div>
      <p style={{ color: "#666", fontSize: "0.85rem", margin: "0.25rem 0 0" }}>
        Ordered most-general to most-specific, matching the resolution engine's own weighting - the Global default
        (always first) applies everywhere nothing below it matches.
      </p>
      {error && <p style={{ color: "crimson" }}>{error}</p>}

      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: "0.75rem" }}>
        <thead>
          <tr>
            <th style={thStyle}>Weight</th>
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
          {globalDefault === null && (
            <tr>
              <td style={tdStyle}>0</td>
              <td style={tdStyle}>Global Default</td>
              <td style={tdStyle} colSpan={5}>
                <em style={{ color: "#999" }}>Not set - nothing resolves here until a more specific layer matches.</em>
              </td>
              {canEdit && (
                <td style={tdStyle}>
                  <button
                    onClick={() => {
                      setShowAdd(false);
                      setEditingValue(null);
                      setShowGlobalForm(true);
                    }}
                  >
                    + Set
                  </button>
                </td>
              )}
            </tr>
          )}
          {sortedValues.map((cv) => {
            const isGlobal = isGlobalDefaultScope(cv);
            return (
              <Fragment key={cv.id}>
                <tr>
                  <td style={tdStyle}>{scoreOf(cv)}</td>
                  <td style={tdStyle}>
                    {scopeSummary(cv, lookups)}
                    {cv.source_variable_id && (
                      <div style={{ color: "#999", fontSize: "0.75rem" }}>
                        from Variable: {lookups.globalDefaults.find((g) => g.id === cv.source_variable_id)?.code ?? cv.source_variable_id}
                      </div>
                    )}
                  </td>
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
                          if (isGlobal) {
                            setEditingValue(null);
                            setShowGlobalForm(true);
                          } else {
                            setShowGlobalForm(false);
                            setEditingValue(cv);
                          }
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
                    <td style={tdStyle} colSpan={canEdit ? 8 : 7}>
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
            );
          })}
        </tbody>
      </table>

      {showGlobalForm && (
        <GlobalDefaultEditForm
          setting={setting}
          lookups={lookups}
          existing={globalDefault}
          onCancel={() => setShowGlobalForm(false)}
          onSaved={async () => {
            setShowGlobalForm(false);
            await refresh();
          }}
        />
      )}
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
  const [prefillId, setPrefillId] = useState(existing?.source_variable_id ? String(existing.source_variable_id) : "");
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  // This form is only ever opened for a scoped override now - the global
  // default (all dimensions null) always goes through GlobalDefaultEditForm
  // instead, so there's no risk here of silently repurposing the one
  // all-null row into a scoped one.

  function handlePrefill(id: string) {
    setPrefillId(id);
    if (!id) return;
    const picked = lookups.globalDefaults.find((g) => g.id === Number(id));
    if (picked) setValue(prettyJson(picked.value));
  }

  const filteredSites = regionId ? lookups.sites.filter((s) => s.region_id === Number(regionId)) : lookups.sites;

  function parseValue(): unknown {
    if (setting.data_type === "bool") return value === "true";
    // ListValueEditor always hands back a JSON array string - drop blank
    // rows (e.g. the single empty row a fresh list starts with) rather than
    // saving them as real elements.
    if (setting.data_type === "list") {
      try {
        return (JSON.parse(value) as string[]).filter((item) => item.trim() !== "");
      } catch {
        return [];
      }
    }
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
      source_variable_id: prefillId ? Number(prefillId) : null,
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
        Leave any dimension blank to mean "applies regardless" at that level.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "0.5rem" }}>
        <label>
          Namespace type
          <select
            value={namespaceType}
            onChange={(e) => setNamespaceType(e.target.value as "" | NamespaceType)}
            style={inputStyle}
          >
            <option value="">(any)</option>
            <option value="admin">admin</option>
            <option value="data">data</option>
          </select>
        </label>
        <ScopeSelect label="Region" value={regionId} onChange={setRegionId} options={lookups.regions.map((r) => [r.id, r.code])} />
        <ScopeSelect
          label="Site"
          value={siteId}
          onChange={setSiteId}
          options={filteredSites.map((s) => [s.id, `[${s.site_number}] ${s.code}`])}
        />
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
          ) : setting.data_type === "list" ? (
            <ListValueEditor value={value} onChange={setValue} />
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
          Prefill value from Variable (copies in once, doesn't stay linked)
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

/** The Global default's own edit form - value only, no scope pickers at all,
 * since by definition it has none. Creates the all-null ConfigValue if
 * `existing` is null, otherwise updates it in place - same end state either
 * way, no need for the caller to know which case it is. */
function GlobalDefaultEditForm({
  setting,
  lookups,
  existing,
  onSaved,
  onCancel,
}: {
  setting: ConfigSetting;
  lookups: Lookups;
  existing: ConfigValue | null;
  onSaved: () => Promise<void>;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(existing ? (typeof existing.value === "string" ? existing.value : prettyJson(existing.value)) : "");
  const [notes, setNotes] = useState(existing?.notes ?? "Global Default.");
  const [prefillId, setPrefillId] = useState(existing?.source_variable_id ? String(existing.source_variable_id) : "");
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  function handlePrefill(id: string) {
    setPrefillId(id);
    if (!id) return;
    const picked = lookups.globalDefaults.find((g) => g.id === Number(id));
    if (picked) setValue(prettyJson(picked.value));
  }

  function parseValue(): unknown {
    if (setting.data_type === "bool") return value === "true";
    if (setting.data_type === "list") {
      try {
        return (JSON.parse(value) as string[]).filter((item) => item.trim() !== "");
      } catch {
        return [];
      }
    }
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const sourceVariableId = prefillId ? Number(prefillId) : null;
      if (existing) {
        await configValues.update(existing.id, { value: parseValue(), notes: notes || null, source_variable_id: sourceVariableId });
        showToast("Global Default updated.");
      } else {
        await configValues.create({
          setting_id: setting.id,
          value: parseValue(),
          notes: notes || null,
          source_variable_id: sourceVariableId,
        });
        showToast("Global Default created.");
      }
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Save failed");
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ border: "1px solid #ddd", padding: "0.75rem", marginTop: "0.5rem", maxWidth: 480 }}>
      <strong>{existing ? "Editing global default" : "Set global default"}</strong>
      <p style={{ color: "#666", fontSize: "0.85rem", margin: "0.25rem 0 0.5rem" }}>
        Applies everywhere nothing more specific matches - no scope to pick here, that's the point.
      </p>
      <label>
        Value ({setting.data_type})
        {setting.data_type === "bool" ? (
          <select value={value} onChange={(e) => setValue(e.target.value)} style={inputStyle} required>
            <option value="">(choose)</option>
            <option value="true">true</option>
            <option value="false">false</option>
          </select>
        ) : setting.data_type === "list" ? (
          <ListValueEditor value={value} onChange={setValue} />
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
      {lookups.globalDefaults.length > 0 && (
        <label>
          Prefill value from Variable (copies in once, doesn't stay linked)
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
        Notes
        <input value={notes} onChange={(e) => setNotes(e.target.value)} style={inputStyle} />
      </label>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button type="submit">{existing ? "Save" : "Create"}</button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Repeatable-row editor for "list" data_type settings (e.g. NTP servers) -
 * each row is one array element, applied via its own separate CLI/API call
 * at resolve time (see resolve.py's per-element rendering) since the vendor
 * API has no "set the whole list" request. Still backs the same JSON-array
 * string state as the plain textarea, just with a friendlier input than
 * hand-typing JSON. */
function ListValueEditor({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  let items: string[];
  try {
    const parsed = JSON.parse(value || "[]");
    items = Array.isArray(parsed) && parsed.length > 0 ? parsed.map(String) : [""];
  } catch {
    items = [""];
  }

  function commit(next: string[]) {
    onChange(JSON.stringify(next));
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
      {items.map((item, i) => (
        <div key={i} style={{ display: "flex", gap: "0.35rem" }}>
          <input
            value={item}
            onChange={(e) => {
              const next = [...items];
              next[i] = e.target.value;
              commit(next);
            }}
            style={inputStyle}
          />
          <button type="button" onClick={() => commit(items.filter((_, idx) => idx !== i))} disabled={items.length === 1}>
            Remove
          </button>
        </div>
      ))}
      <button type="button" onClick={() => commit([...items, ""])} style={{ alignSelf: "flex-start" }}>
        + Add
      </button>
    </div>
  );
}

function ScopeSelect({
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [number, string][];
  disabled?: boolean;
}) {
  return (
    <label>
      {label}
      <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} style={inputStyle}>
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
