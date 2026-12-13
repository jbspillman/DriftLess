import { useEffect, useState } from "react";
import {
  ApiError,
  businessUnits,
  environments,
  fileClusters,
  namespaces,
  placeholderDocs,
  products,
  productVersions,
  regions,
  resolve,
  sites,
  usecases,
} from "../api/client";
import { byName } from "./treeParts";
import { prettyJson } from "../utils/json";
import type {
  BusinessUnit,
  Environment,
  FileCluster,
  MatchedScope,
  Namespace,
  NamespaceType,
  PlaceholderDoc,
  Product,
  ProductVersion,
  Region,
  ResolvedSetting,
  Site,
  UseCase,
} from "../api/types";

/** PlaceholderDoc.code is stored with the literal braces (e.g. "{admin_namespace_ontap_name}")
 * since that's how it's typed into a template - strip them to get the actual key used for
 * substitution and for the resolve query param. */
function placeholderKey(code: string): string {
  return code.replace(/[{}]/g, "");
}

function useList<T>(loader: () => Promise<T[]>, deps: unknown[] = []): T[] {
  const [items, setItems] = useState<T[]>([]);
  useEffect(() => {
    loader().then(setItems).catch(() => setItems([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return items;
}

export function ResolveLookup() {
  const regionList = useList<Region>(regions.list);
  const businessUnitList = useList<BusinessUnit>(businessUnits.list);
  const usecaseList = useList<UseCase>(usecases.list);
  const environmentList = useList<Environment>(environments.list);
  const productList = useList<Product>(products.list);
  const placeholderDocList = useList<PlaceholderDoc>(() => placeholderDocs.list().then(byName));

  const [regionId, setRegionId] = useState<string>("");
  const [siteId, setSiteId] = useState<string>("");
  const [businessUnitId, setBusinessUnitId] = useState<string>("");
  const [usecaseId, setUsecaseId] = useState<string>("");
  const [productId, setProductId] = useState<string>("");
  const [versionId, setVersionId] = useState<string>("");
  const [environmentId, setEnvironmentId] = useState<string>("");
  const [namespaceType, setNamespaceType] = useState<"" | NamespaceType>("");

  // Open-ended placeholder values, keyed by bare placeholder name (no braces).
  // Not an enumerated list - any key here just rides along as a query param,
  // and the backend treats any non-scope query param as a placeholder.
  const [placeholderValues, setPlaceholderValues] = useState<Record<string, string>>({});
  const [adHocPlaceholders, setAdHocPlaceholders] = useState<{ key: string; value: string }[]>([]);

  function setPlaceholder(key: string, value: string) {
    setPlaceholderValues((prev) => ({ ...prev, [key]: value }));
  }

  const [siteList, setSiteList] = useState<Site[]>([]);
  const [versionList, setVersionList] = useState<ProductVersion[]>([]);
  const [results, setResults] = useState<ResolvedSetting[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [clusterId, setClusterId] = useState("");
  const [clusterList, setClusterList] = useState<FileCluster[]>([]);
  const [dataNamespaceList, setDataNamespaceList] = useState<Namespace[]>([]);
  const [dataNamespaceId, setDataNamespaceId] = useState("");

  useEffect(() => {
    // Only (re)fetches the list for the dropdown - does NOT clear siteId,
    // since Site can set Region itself (see its onChange below) and that
    // would otherwise immediately wipe the just-made Site selection.
    if (!regionId) {
      Promise.all(regionList.map((r) => sites.listByRegion(r.id)))
        .then((lists) => setSiteList(lists.flat()))
        .catch(() => setSiteList([]));
      return;
    }
    sites.listByRegion(Number(regionId)).then(setSiteList).catch(() => setSiteList([]));
  }, [regionId, regionList]);

  useEffect(() => {
    if (!productId) {
      setVersionList([]);
      setVersionId("");
      return;
    }
    productVersions.listByProduct(Number(productId)).then(setVersionList).catch(() => setVersionList([]));
  }, [productId]);

  useEffect(() => {
    // Clusters belonging to the selected Site, narrowed to the selected
    // Product's versions (a cluster is only relevant here if it's running
    // the platform you're resolving settings for).
    setClusterId("");
    setDataNamespaceList([]);
    setDataNamespaceId("");
    if (!siteId || versionList.length === 0) {
      setClusterList([]);
      return;
    }
    const versionIds = new Set(versionList.map((v) => v.id));
    fileClusters
      .listBySite(Number(siteId))
      .then((list) => setClusterList(list.filter((c) => versionIds.has(c.product_version_id))))
      .catch(() => setClusterList([]));
  }, [siteId, versionList]);

  const selectedProduct = productList.find((p) => String(p.id) === productId);
  const platform = selectedProduct?.code.toLowerCase() ?? "";

  async function handleClusterChange(newClusterId: string) {
    setClusterId(newClusterId);
    setDataNamespaceId("");
    if (!newClusterId) {
      setDataNamespaceList([]);
      return;
    }
    const cluster = clusterList.find((c) => String(c.id) === newClusterId);
    if (!cluster) return;
    setPlaceholder("file_cluster", cluster.name);

    const nsList = await namespaces.listByCluster(cluster.id).catch(() => [] as Namespace[]);
    const adminNs = nsList.find((n) => n.type === "admin");
    const adminName = adminNs ? adminNs.name : selectedProduct?.code === "ONEFS" ? "System" : cluster.name;
    setPlaceholder("admin_namespace", adminName);
    setPlaceholder(`admin_namespace_${platform}_name`, adminName);
    if (adminNs?.uuid) {
      setPlaceholder("admin_namespace_uuid", adminNs.uuid);
      setPlaceholder(`admin_namespace_${platform}_uuid`, adminNs.uuid);
    }
    const dataNsList = nsList.filter((n) => n.type === "data");
    setDataNamespaceList(dataNsList);
  }

  function handleDataNamespaceChange(newId: string) {
    setDataNamespaceId(newId);
    const ns = dataNamespaceList.find((n) => String(n.id) === newId);
    if (!ns) return;
    setPlaceholder("data_namespace", ns.name);
    setPlaceholder(`data_namespace_${platform}_name`, ns.name);
    if (ns.uuid) {
      setPlaceholder(`data_namespace_${platform}_uuid`, ns.uuid);
    }
  }

  function addAdHocPlaceholder() {
    setAdHocPlaceholders((prev) => [...prev, { key: "", value: "" }]);
  }

  function updateAdHocPlaceholder(index: number, field: "key" | "value", value: string) {
    setAdHocPlaceholders((prev) => prev.map((p, i) => (i === index ? { ...p, [field]: value } : p)));
  }

  function removeAdHocPlaceholder(index: number) {
    setAdHocPlaceholders((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleResolve() {
    if (!productId) {
      setError("Pick a Product first.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const allPlaceholders = { ...placeholderValues };
      for (const { key, value } of adHocPlaceholders) {
        if (key) allPlaceholders[key] = value;
      }
      const data = await resolve.bulk(
        {
          product_id: Number(productId),
          region_id: regionId ? Number(regionId) : undefined,
          site_id: siteId ? Number(siteId) : undefined,
          business_unit_id: businessUnitId ? Number(businessUnitId) : undefined,
          usecase_id: usecaseId ? Number(usecaseId) : undefined,
          product_version_id: versionId ? Number(versionId) : undefined,
          environment_id: environmentId ? Number(environmentId) : undefined,
          namespace_type: namespaceType || undefined,
        },
        allPlaceholders,
      );
      setResults(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Resolve failed");
      setResults(null);
    } finally {
      setLoading(false);
    }
  }

  // Mirrors scopeSummary() in LayersPanel.tsx - same "which dimensions are
  // set, resolved to a readable code" idea, but driven off a resolved
  // matched_scope instead of a raw ConfigValue, since this page doesn't load
  // every setting's full override list up front.
  function appliedAtLabel(ms: MatchedScope | null): string {
    if (!ms) return "No value set";
    const parts: string[] = [];
    if (ms.namespace_type) parts.push(`Namespace=${ms.namespace_type}`);
    if (ms.region_id) parts.push(`Region=${regionList.find((r) => r.id === ms.region_id)?.code ?? ms.region_id}`);
    if (ms.site_id) parts.push(`Site=${siteList.find((s) => s.id === ms.site_id)?.code ?? ms.site_id}`);
    if (ms.business_unit_id)
      parts.push(`BusinessUnit=${businessUnitList.find((b) => b.id === ms.business_unit_id)?.code ?? ms.business_unit_id}`);
    if (ms.usecase_id) parts.push(`UseCase=${usecaseList.find((u) => u.id === ms.usecase_id)?.code ?? ms.usecase_id}`);
    if (ms.product_version_id)
      parts.push(`Version=${versionList.find((v) => v.id === ms.product_version_id)?.version ?? ms.product_version_id}`);
    if (ms.environment_id)
      parts.push(`Env=${environmentList.find((e) => e.id === ms.environment_id)?.code ?? ms.environment_id}`);
    return parts.length ? parts.join(", ") : "Global default";
  }

  return (
    <div>
      <h2>Resolve expected configuration</h2>
      <p style={{ color: "#666" }}>
        Pick a scope, optionally fill in the identifiers for the cluster/namespace/etc. you're building, and resolve
        the expected configuration for that combination.
      </p>

      {/* Ordered to match how a build engineer actually asks for this: "retrieve the config to build
          <Product> for <Business Unit> in <Region>/<Site>, <Version>, as a <Environment> cluster." Site/Version
          are structural cascades (Site narrows by the chosen Region, Version by the chosen Product) - Business
          Unit/Region/UseCase stay independent since nothing ties them together in the data model. */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.75rem", maxWidth: 760 }}>
        <label>
          Product
          <select value={productId} onChange={(e) => setProductId(e.target.value)} style={selectStyle}>
            <option value="">(select)</option>
            {productList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Business Unit
          <select value={businessUnitId} onChange={(e) => setBusinessUnitId(e.target.value)} style={selectStyle}>
            <option value="">(any)</option>
            {businessUnitList.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Region
          <select
            value={regionId}
            onChange={(e) => {
              setRegionId(e.target.value);
              setSiteId(""); // explicit region change - Site no longer necessarily valid
            }}
            style={selectStyle}
          >
            <option value="">(any)</option>
            {regionList.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Site
          <select
            value={siteId}
            onChange={(e) => {
              const newSiteId = e.target.value;
              setSiteId(newSiteId);
              // Site implies its Region, and the resolution engine matches
              // dimensions independently (it doesn't infer hierarchy) - so
              // keep Region in sync or region-scoped overrides silently stop matching.
              if (newSiteId) {
                const site = siteList.find((s) => String(s.id) === newSiteId);
                if (site) setRegionId(String(site.region_id));
              }
            }}
            style={selectStyle}
          >
            <option value="">(any)</option>
            {siteList.map((s) => (
              <option key={s.id} value={s.id}>
                {regionId ? s.name : `${s.name} (${regionList.find((r) => r.id === s.region_id)?.code ?? s.region_id})`}
              </option>
            ))}
          </select>
        </label>
        <label>
          Product Version
          <select value={versionId} onChange={(e) => setVersionId(e.target.value)} style={selectStyle} disabled={!productId}>
            <option value="">(any)</option>
            {versionList.map((v) => (
              <option key={v.id} value={v.id}>
                {v.version}
              </option>
            ))}
          </select>
        </label>
        <label>
          Environment
          <select value={environmentId} onChange={(e) => setEnvironmentId(e.target.value)} style={selectStyle}>
            <option value="">(any)</option>
            {environmentList.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          UseCase / Pattern
          <select value={usecaseId} onChange={(e) => setUsecaseId(e.target.value)} style={selectStyle}>
            <option value="">(any)</option>
            {usecaseList.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Namespace Type
          <select
            value={namespaceType}
            onChange={(e) => setNamespaceType(e.target.value as "" | NamespaceType)}
            style={selectStyle}
          >
            <option value="">(any)</option>
            <option value="admin">Admin</option>
            <option value="data">Data</option>
          </select>
        </label>
      </div>

      <details style={{ marginTop: "1.5rem" }}>
        <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: "1.1rem" }}>Target identifiers (optional)</summary>
        <p style={{ color: "#666", fontSize: "0.9rem" }}>
          Fill in whichever placeholders apply so rendered CLI/API calls can be filled in - leave blank for settings
          that don't need them. Or pick a real cluster from your inventory below to auto-fill them. This list comes
          from the Placeholders catalog (Manage tab) - add more there as new ones come up.
        </p>

        {siteId && productId && (
          <div
            style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.75rem", maxWidth: 520, marginBottom: "0.75rem" }}
          >
            <label>
              Cluster (from inventory)
              <select value={clusterId} onChange={(e) => handleClusterChange(e.target.value)} style={compactSelectStyle}>
                <option value="">(none - fill in manually below)</option>
                {clusterList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {clusterList.length === 0 && (
                <span style={{ color: "#999", fontSize: "0.8rem" }}>No clusters at this Site for this Product/version.</span>
              )}
            </label>
            {dataNamespaceList.length > 0 && (
              <label>
                Data Namespace (from inventory)
                <select value={dataNamespaceId} onChange={(e) => handleDataNamespaceChange(e.target.value)} style={compactSelectStyle}>
                  <option value="">(none)</option>
                  {dataNamespaceList.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.75rem", maxWidth: 520 }}>
          {placeholderDocList.map((doc) => {
            const key = placeholderKey(doc.code);
            return (
              <label key={doc.id}>
                {doc.name}
                <input
                  value={placeholderValues[key] ?? ""}
                  onChange={(e) => setPlaceholder(key, e.target.value)}
                  style={compactInputStyle}
                  placeholder={doc.code}
                />
                {doc.description && <span style={{ color: "#999", fontSize: "0.75rem" }}>{doc.description}</span>}
              </label>
            );
          })}
          {placeholderDocList.length === 0 && (
            <p style={{ color: "#999", gridColumn: "1 / -1" }}>
              No placeholders documented yet - add them under "Placeholders" in the Manage tab.
            </p>
          )}
        </div>

        <div style={{ marginTop: "0.75rem" }}>
          {adHocPlaceholders.map((p, i) => (
            <div key={i} style={{ display: "flex", gap: "0.5rem", marginBottom: "0.4rem", maxWidth: 520 }}>
              <input
                value={p.key}
                onChange={(e) => updateAdHocPlaceholder(i, "key", e.target.value)}
                style={{ ...compactInputStyle, flex: 1, fontFamily: "monospace" }}
                placeholder="placeholder_name"
              />
              <input
                value={p.value}
                onChange={(e) => updateAdHocPlaceholder(i, "value", e.target.value)}
                style={{ ...compactInputStyle, flex: 1 }}
                placeholder="value"
              />
              <button type="button" onClick={() => removeAdHocPlaceholder(i)} style={{ color: "crimson" }}>
                Remove
              </button>
            </div>
          ))}
          <button type="button" onClick={addAdHocPlaceholder} style={{ fontSize: "0.85rem" }}>
            + Add a one-off placeholder (not yet in the catalog)
          </button>
        </div>
      </details>

      <button onClick={handleResolve} disabled={loading} style={{ marginTop: "1.25rem", padding: "0.6rem 1.25rem" }}>
        {loading ? "Resolving..." : "Resolve"}
      </button>
      {error && <p style={{ color: "crimson" }}>{error}</p>}

      {results && (
        <table style={{ marginTop: "1.5rem", width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              {["Setting", "Resource Level", "Applicable", "Value", "Applied At", "CLI Get", "CLI Set", "Note"].map((h) => (
                <th key={h} style={thStyle}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.setting_key} style={{ opacity: r.applicable ? 1 : 0.5 }}>
                <td style={tdStyle}>
                  {r.setting_key}
                  {productId && (
                    <>
                      {" "}
                      <a href={`#manage/product/${productId}/setting/${r.setting_id}`} style={{ fontSize: "0.75rem" }}>
                        (manage)
                      </a>
                    </>
                  )}
                </td>
                <td style={tdStyle}>{r.resource_level}</td>
                <td style={tdStyle}>{r.applicable ? "yes" : "no (version)"}</td>
                <td style={tdStyle}>
                  {r.value === null ? <em>unset</em> : <pre style={jsonPreStyle}>{prettyJson(r.value)}</pre>}
                </td>
                <td style={tdStyle}>
                  {appliedAtLabel(r.matched_scope)}
                  {r.matched_scope && (
                    <div style={{ color: "#999", fontSize: "0.75rem" }}>ConfigValue #{r.matched_scope.config_value_id}</div>
                  )}
                </td>
                <td style={{ ...tdStyle, fontFamily: "monospace", fontSize: "0.85rem" }}>{r.cli_get ?? "-"}</td>
                <td style={{ ...tdStyle, fontFamily: "monospace", fontSize: "0.85rem" }}>{r.cli_set ?? "-"}</td>
                <td style={{ ...tdStyle, color: "#b45309" }}>{r.render_error ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

const selectStyle: React.CSSProperties = { display: "block", width: "100%", padding: "0.4rem" };
const inputStyle: React.CSSProperties = { display: "block", width: "100%", padding: "0.4rem" };
// Smaller controls for the Target Identifiers section - that grid has many
// more fields than the main scope picker above it, so full-size selects/
// inputs there felt oversized.
const compactSelectStyle: React.CSSProperties = { display: "block", width: "100%", maxWidth: 200, padding: "0.25rem", fontSize: "0.85rem" };
const compactInputStyle: React.CSSProperties = { display: "block", width: "100%", maxWidth: 200, padding: "0.25rem", fontSize: "0.85rem" };
const thStyle: React.CSSProperties = { textAlign: "left", borderBottom: "2px solid #ddd", padding: "0.4rem" };
const tdStyle: React.CSSProperties = { borderBottom: "1px solid #eee", padding: "0.4rem", verticalAlign: "top" };
const jsonPreStyle: React.CSSProperties = {
  margin: 0,
  fontFamily: "monospace",
  fontSize: "0.8rem",
  whiteSpace: "pre-wrap",
  wordBreak: "break-word",
};
