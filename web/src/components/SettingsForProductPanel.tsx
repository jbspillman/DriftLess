import { useEffect, useState } from "react";
import { ApiError, configSettings, configValues, products, productVersions } from "../api/client";
import type { ConfigSetting, DataType, NamespaceType, Product, ProductVersion, ResourceLevel } from "../api/types";
import { AddSettingForm } from "./AddForms";
import { LayersPanel } from "./LayersPanel";
import { Indent, Row, treeFontStyle } from "./treeParts";
import { useToast } from "../context/ToastContext";

const RESOURCE_LEVEL_ORDER: ResourceLevel[] = ["cluster", "namespace", "storage_pool", "path", "share_export"];

export function SettingsForProductPanel({
  productId,
  canEdit,
  initialSettingId,
}: {
  productId: number;
  canEdit: boolean;
  initialSettingId?: number;
}) {
  const [settingsList, setSettingsList] = useState<ConfigSetting[]>([]);
  const [product, setProduct] = useState<Product | null>(null);
  const [selected, setSelected] = useState<ConfigSetting | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [expandedLevels, setExpandedLevels] = useState<Record<string, boolean>>({});

  async function refresh() {
    const list = await configSettings.list({ product_id: productId });
    setSettingsList(list);
    return list;
  }

  async function handleChanged() {
    const list = await refresh();
    setSelected((current) => (current ? list.find((s) => s.id === current.id) ?? current : current));
  }

  async function handleDuplicated(newSetting: ConfigSetting) {
    await refresh();
    setSelected(newSetting);
  }

  useEffect(() => {
    refresh()
      .then((list) => {
        // Expand every resource-level group by default so settings are
        // immediately visible, rather than requiring a click per level.
        const levelsPresent = RESOURCE_LEVEL_ORDER.filter((level) => list.some((s) => s.resource_level === level));
        setExpandedLevels(Object.fromEntries(levelsPresent.map((level) => [level, true])));
        if (initialSettingId) {
          const target = list.find((s) => s.id === initialSettingId);
          if (target) setSelected(target);
        }
      })
      .catch(() => setSettingsList([]));
    products.list().then((list) => setProduct(list.find((p) => p.id === productId) ?? null)).catch(() => setProduct(null));
    if (!initialSettingId) setSelected(null);
    setShowAdd(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  const byLevel = RESOURCE_LEVEL_ORDER.map((level) => ({
    level,
    settings: settingsList.filter((s) => s.resource_level === level),
  })).filter((group) => group.settings.length > 0);

  return (
    <div style={{ display: "flex", gap: "1.5rem", alignItems: "flex-start" }}>
      <div style={{ width: 420, ...treeFontStyle }}>
        {product && (
          <div style={{ color: "#666", fontSize: "0.75rem", letterSpacing: "0.05em", textTransform: "uppercase" }}>
            {product.code} - {product.name}
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <strong style={{ letterSpacing: "0.02em" }}>Settings</strong>
          {canEdit && (
            <button
              onClick={() => {
                setShowAdd(true);
                setSelected(null);
              }}
              style={{ fontSize: "0.75rem", padding: "0.1rem 0.4rem", fontFamily: "inherit" }}
            >
              + add
            </button>
          )}
        </div>
        {byLevel.map(({ level, settings }) => (
          <div key={level}>
            <Row
              label={`${level} (${settings.length})`}
              selected={false}
              onClick={() => setExpandedLevels((prev) => ({ ...prev, [level]: !prev[level] }))}
              onToggle={() => setExpandedLevels((prev) => ({ ...prev, [level]: !prev[level] }))}
              expanded={!!expandedLevels[level]}
            />
            {expandedLevels[level] && (
              <Indent>
                {settings.map((s) => (
                  <Row
                    key={s.id}
                    label={`${s.key}${s.has_api ? "" : " (CLI only)"}`}
                    selected={selected?.id === s.id}
                    onClick={() => {
                      setSelected(s);
                      setShowAdd(false);
                    }}
                  />
                ))}
              </Indent>
            )}
          </div>
        ))}
        {byLevel.length === 0 && <p style={{ color: "#999", margin: "0.5rem 0" }}>No settings yet.</p>}
      </div>

      <div style={{ flex: 1, position: "sticky", top: "1rem", alignSelf: "flex-start" }}>
        {showAdd && (
          <AddSettingForm
            onCancel={() => setShowAdd(false)}
            onAdd={async ({ global_value, ...settingData }) => {
              const created = await configSettings.create({ product_id: productId, description: null, ...settingData } as Omit<
                ConfigSetting,
                "id" | "has_api"
              >);
              // Every scope dimension left null - the actual global default,
              // per the resolution engine's own definition of one (score 0,
              // the fallback once nothing more specific matches).
              await configValues.create({
                setting_id: created.id,
                value: global_value,
                notes: "Global Default set at creation.",
              });
              await refresh();
              setShowAdd(false);
              setSelected(created);
            }}
          />
        )}
        {selected && (
          <SettingDetail
            setting={selected}
            canEdit={canEdit}
            onChanged={handleChanged}
            onDeleted={() => setSelected(null)}
            onDuplicated={handleDuplicated}
          />
        )}
        {!showAdd && !selected && <p style={{ color: "#666" }}>Pick a setting on the left to view or edit it.</p>}
      </div>
    </div>
  );
}

function SettingDetail({
  setting,
  canEdit,
  onChanged,
  onDeleted,
  onDuplicated,
}: {
  setting: ConfigSetting;
  canEdit: boolean;
  onChanged: () => Promise<void>;
  onDeleted: () => void;
  onDuplicated: (newSetting: ConfigSetting) => Promise<void>;
}) {
  const [showDuplicate, setShowDuplicate] = useState(false);
  const [duplicateKey, setDuplicateKey] = useState("");
  const [key, setKey] = useState(setting.key);
  const [displayName, setDisplayName] = useState(setting.display_name);
  const [description, setDescription] = useState(setting.description ?? "");
  const [dataType, setDataType] = useState<DataType>(setting.data_type);
  const [resourceLevel, setResourceLevel] = useState<ResourceLevel>(setting.resource_level);
  const [cliOnly, setCliOnly] = useState(!setting.has_api);
  const [cliGet, setCliGet] = useState(setting.cli_get_template ?? "");
  const [cliSet, setCliSet] = useState(setting.cli_set_template ?? "");
  const [apiGetPath, setApiGetPath] = useState(setting.api_get_template?.path ?? "");
  const [apiSetMethod, setApiSetMethod] = useState(setting.api_set_template?.method ?? "PATCH");
  const [apiSetPath, setApiSetPath] = useState(setting.api_set_template?.path ?? "");
  const [apiSetBody, setApiSetBody] = useState(bodyToText(setting.api_set_template?.body));
  const [controlPolicyId, setControlPolicyId] = useState(setting.external_control_policy_id ?? "");
  const [configSettingId, setConfigSettingId] = useState(setting.external_config_setting_id ?? "");
  const [isDynamicValue, setIsDynamicValue] = useState(setting.is_dynamic_value);
  const [vendorRfeReference, setVendorRfeReference] = useState(setting.vendor_rfe_reference ?? "");
  const [vendorRfeExpectedDate, setVendorRfeExpectedDate] = useState(setting.vendor_rfe_expected_date ?? "");
  const [applicableVersionIds, setApplicableVersionIds] = useState<number[]>(setting.applicable_version_ids);
  const [applicableNamespaceTypes, setApplicableNamespaceTypes] = useState<NamespaceType[]>(setting.applicable_namespace_types);
  const [versionList, setVersionList] = useState<ProductVersion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    setKey(setting.key);
    setDisplayName(setting.display_name);
    setDescription(setting.description ?? "");
    setDataType(setting.data_type);
    setResourceLevel(setting.resource_level);
    setCliOnly(!setting.has_api);
    setCliGet(setting.cli_get_template ?? "");
    setCliSet(setting.cli_set_template ?? "");
    setApiGetPath(setting.api_get_template?.path ?? "");
    setApiSetMethod(setting.api_set_template?.method ?? "PATCH");
    setApiSetPath(setting.api_set_template?.path ?? "");
    setApiSetBody(bodyToText(setting.api_set_template?.body));
    setControlPolicyId(setting.external_control_policy_id ?? "");
    setConfigSettingId(setting.external_config_setting_id ?? "");
    setIsDynamicValue(setting.is_dynamic_value);
    setVendorRfeReference(setting.vendor_rfe_reference ?? "");
    setVendorRfeExpectedDate(setting.vendor_rfe_expected_date ?? "");
    setApplicableVersionIds(setting.applicable_version_ids);
    setApplicableNamespaceTypes(setting.applicable_namespace_types);
    setShowDuplicate(false);
    setDuplicateKey("");
  }, [setting]);

  useEffect(() => {
    productVersions.listByProduct(setting.product_id).then(setVersionList).catch(() => setVersionList([]));
  }, [setting.product_id]);

  function toggleVersion(versionId: number) {
    setApplicableVersionIds((prev) =>
      prev.includes(versionId) ? prev.filter((id) => id !== versionId) : [...prev, versionId],
    );
  }

  function toggleNamespaceType(type: NamespaceType) {
    setApplicableNamespaceTypes((prev) => (prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]));
  }

  async function handleSave() {
    setError(null);
    try {
      await configSettings.update(setting.id, {
        key,
        display_name: displayName,
        description: description || null,
        data_type: cliOnly ? "string" : dataType,
        resource_level: resourceLevel,
        cli_get_template: cliGet || null,
        cli_set_template: cliSet || null,
        api_get_template: !cliOnly && apiGetPath ? { method: "GET", path: apiGetPath } : null,
        api_set_template:
          !cliOnly && apiSetPath ? { method: apiSetMethod, path: apiSetPath, body: parseBodyText(apiSetBody) } : null,
        external_control_policy_id: controlPolicyId || null,
        external_config_setting_id: configSettingId || null,
        is_dynamic_value: isDynamicValue,
        vendor_rfe_reference: vendorRfeReference || null,
        vendor_rfe_expected_date: vendorRfeExpectedDate || null,
        applicable_version_ids: applicableVersionIds,
        applicable_namespace_types: applicableNamespaceTypes,
      });
      await onChanged();
      showToast("Config setting saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Invalid template JSON or save failed");
    }
  }

  async function handleToggleCliOnly(checked: boolean) {
    setCliOnly(checked);
    setError(null);
    if (!checked) {
      // Unchecking alone has nothing meaningful to persist - has_api is
      // driven by whether the API template fields actually have content.
      // Fill those in and hit Save to really enable API support; saving
      // an empty payload here would just get immediately overwritten back
      // to CLI-only on refresh (has_api would still be false).
      return;
    }
    try {
      // Data type only matters for a real API JSON body - force it back to
      // string once there's no API template to need real typing.
      setDataType("string");
      await configSettings.update(setting.id, { api_get_template: null, api_set_template: null, data_type: "string" });
      await onChanged();
      showToast("Marked CLI-only.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update CLI-only flag");
    }
  }

  async function handleDuplicate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const copy = await configSettings.duplicate(setting.id, duplicateKey);
      await onDuplicated(copy);
      showToast(`Duplicated as ${copy.key}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Duplicate failed");
    }
  }

  async function handleDelete() {
    if (!window.confirm("Delete this setting? Its layered overrides will be orphaned.")) return;
    try {
      await configSettings.remove(setting.id);
      await onChanged();
      onDeleted();
      showToast("Config setting deleted.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delete failed");
    }
  }

  return (
    <div>
      <h2>Config Setting</h2>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", maxWidth: 700 }}>
        <label>
          Key
          <input value={key} disabled={!canEdit} onChange={(e) => setKey(e.target.value)} style={monoInputStyle} />
        </label>
        <label>
          Display name
          <input value={displayName} disabled={!canEdit} onChange={(e) => setDisplayName(e.target.value)} style={inputStyle} />
        </label>
        <label>
          Description
          <textarea value={description} disabled={!canEdit} onChange={(e) => setDescription(e.target.value)} style={inputStyle} />
        </label>
        <div style={{ display: "flex", gap: "1rem" }}>
          <label style={{ flex: 1 }}>
            Data type
            <select
              value={cliOnly ? "string" : dataType}
              disabled={!canEdit || cliOnly}
              onChange={(e) => setDataType(e.target.value as DataType)}
              style={inputStyle}
            >
              {(["bool", "int", "string", "enum", "json", "list"] as DataType[]).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            {cliOnly && (
              <span style={{ color: "#999", fontSize: "0.8rem" }}>
                Locked to string - only matters once this setting has an API template.
              </span>
            )}
          </label>
          <label style={{ flex: 1 }}>
            Resource level
            <select
              value={resourceLevel}
              disabled={!canEdit}
              onChange={(e) => setResourceLevel(e.target.value as ResourceLevel)}
              style={inputStyle}
            >
              {(["cluster", "namespace", "storage_pool", "path", "share_export"] as ResourceLevel[]).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          CLI get template
          <input value={cliGet} disabled={!canEdit} onChange={(e) => setCliGet(e.target.value)} style={monoInputStyle} />
        </label>
        <label>
          CLI set template
          <textarea
            value={cliSet}
            disabled={!canEdit}
            onChange={(e) => setCliSet(e.target.value)}
            rows={4}
            style={monoTextareaStyle}
          />
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexDirection: "row" }}>
          <input
            type="checkbox"
            checked={isDynamicValue}
            disabled={!canEdit}
            onChange={(e) => setIsDynamicValue(e.target.checked)}
          />
          Dynamic value (e.g. a timestamp) - never literally drift-checked, even once resolved
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexDirection: "row" }}>
          <input type="checkbox" checked={cliOnly} disabled={!canEdit} onChange={(e) => handleToggleCliOnly(e.target.checked)} />
          CLI only (no REST API) - checking this saves immediately; unchecking requires filling in
          the API templates below and clicking Save
        </label>
        {cliOnly && (
          <div style={{ display: "flex", gap: "1rem" }}>
            <label style={{ flex: 1 }}>
              Vendor RFE reference (tracking the missing API)
              <input
                value={vendorRfeReference}
                disabled={!canEdit}
                onChange={(e) => setVendorRfeReference(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label style={{ flex: 1 }}>
              Vendor RFE expected release date
              <input
                type="date"
                value={vendorRfeExpectedDate}
                disabled={!canEdit}
                onChange={(e) => setVendorRfeExpectedDate(e.target.value)}
                style={inputStyle}
              />
            </label>
          </div>
        )}
        {!cliOnly && (
          <>
            <label>
              API GET endpoint (method is always GET)
              <input
                value={apiGetPath}
                disabled={!canEdit}
                onChange={(e) => setApiGetPath(e.target.value)}
                style={monoInputStyle}
                placeholder="/api/security/banner"
              />
            </label>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <label style={{ width: 110 }}>
                API SET method
                <select value={apiSetMethod} disabled={!canEdit} onChange={(e) => setApiSetMethod(e.target.value)} style={inputStyle}>
                  {["POST", "PATCH", "PUT"].map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
              <label style={{ flex: 1 }}>
                API SET endpoint
                <input
                  value={apiSetPath}
                  disabled={!canEdit}
                  onChange={(e) => setApiSetPath(e.target.value)}
                  style={monoInputStyle}
                  placeholder="/api/security/banner"
                />
              </label>
            </div>
            <label>
              API SET payload - JSON, plain text, or any other format the target API expects
              <textarea
                value={apiSetBody}
                disabled={!canEdit}
                onChange={(e) => setApiSetBody(e.target.value)}
                rows={6}
                style={monoTextareaStyle}
                placeholder='{"message": "{value}"}'
              />
            </label>
          </>
        )}
        <div style={{ display: "flex", gap: "1rem" }}>
          <label style={{ flex: 1 }}>
            External Control-Policy ID
            <input value={controlPolicyId} disabled={!canEdit} onChange={(e) => setControlPolicyId(e.target.value)} style={inputStyle} />
          </label>
          <label style={{ flex: 1 }}>
            External Config-Setting ID
            <input value={configSettingId} disabled={!canEdit} onChange={(e) => setConfigSettingId(e.target.value)} style={inputStyle} />
          </label>
        </div>
        <div>
          <div>Applicable versions</div>
          <p style={{ color: "#666", fontSize: "0.85rem", margin: "0.15rem 0 0.4rem" }}>
            Leave none checked to apply to every version of this product.
            {applicableVersionIds.length > 0 && " Checking specific versions restricts this setting to just those."}
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
            {versionList.map((v) => (
              <label key={v.id} style={{ display: "flex", alignItems: "center", gap: "0.3rem", fontFamily: "monospace" }}>
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={applicableVersionIds.includes(v.id)}
                  onChange={() => toggleVersion(v.id)}
                />
                {v.version}
              </label>
            ))}
            {versionList.length === 0 && <span style={{ color: "#999" }}>No versions defined for this product yet.</span>}
          </div>
        </div>
        <div>
          <div>Applicable namespace types</div>
          <p style={{ color: "#666", fontSize: "0.85rem", margin: "0.15rem 0 0.4rem" }}>
            Leave none checked to apply to both admin and data namespaces.
            {applicableNamespaceTypes.length > 0 && " Checking a specific type restricts this setting to just that one."}
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
            {(["admin", "data"] as NamespaceType[]).map((t) => (
              <label key={t} style={{ display: "flex", alignItems: "center", gap: "0.3rem", fontFamily: "monospace" }}>
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={applicableNamespaceTypes.includes(t)}
                  onChange={() => toggleNamespaceType(t)}
                />
                {t}
              </label>
            ))}
          </div>
        </div>
      </div>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      {canEdit && (
        <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem" }}>
          <button onClick={handleSave}>Save</button>
          <button onClick={() => setShowDuplicate((v) => !v)}>{showDuplicate ? "Cancel duplicate" : "Duplicate..."}</button>
          <button onClick={handleDelete} style={{ color: "crimson" }}>
            Delete setting
          </button>
        </div>
      )}
      {canEdit && showDuplicate && (
        <form onSubmit={handleDuplicate} style={{ border: "1px solid #ddd", padding: "0.75rem", marginTop: "0.5rem", maxWidth: 480 }}>
          <p style={{ color: "#666", fontSize: "0.85rem", margin: "0 0 0.5rem" }}>
            Copies every field on this setting (templates, flags, applicable versions/namespace types) onto a new
            setting under the same product with the key below. Does not copy layered overrides - the new setting
            starts with none.
          </p>
          <label>
            New key
            <input
              value={duplicateKey}
              onChange={(e) => setDuplicateKey(e.target.value)}
              required
              style={monoInputStyle}
              placeholder="namespace.nfs.service.enabled"
            />
          </label>
          <button type="submit" style={{ marginTop: "0.5rem" }}>
            Create duplicate
          </button>
        </form>
      )}

      <LayersPanel setting={setting} canEdit={canEdit} />
    </div>
  );
}

const inputStyle: React.CSSProperties = { display: "block", width: "100%", padding: "0.4rem" };
const monoInputStyle: React.CSSProperties = { ...inputStyle, fontFamily: "monospace", fontSize: "0.85rem" };
const monoTextareaStyle: React.CSSProperties = { ...monoInputStyle, resize: "vertical" };

/** The payload textarea isn't JSON-only - if it doesn't parse as JSON, send it as a literal string. */
function parseBodyText(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function bodyToText(body: unknown): string {
  if (body === undefined || body === null) return "";
  return typeof body === "string" ? body : JSON.stringify(body, null, 2);
}
