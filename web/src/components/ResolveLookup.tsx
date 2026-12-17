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
  siteApprovedDesigns,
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
  SiteApprovedDesign,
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
  const [allVersions, setAllVersions] = useState<ProductVersion[]>([]);
  const [approvedDesigns, setApprovedDesigns] = useState<SiteApprovedDesign[]>([]);
  const [results, setResults] = useState<ResolvedSetting[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Hard restriction: once both Site and Pattern are picked, Product/Version
  // narrow to only what Engineering has explicitly approved for that pair -
  // deny-by-default (see SiteApprovedDesign on the backend), not a hint.
  const restrictingToApprovedDesigns = Boolean(siteId && usecaseId);
  const approvedVersionIds = new Set(approvedDesigns.map((d) => d.product_version_id));
  const approvedProductIds = new Set(
    allVersions.filter((v) => approvedVersionIds.has(v.id)).map((v) => v.product_id),
  );
  const visibleProductList = restrictingToApprovedDesigns ? productList.filter((p) => approvedProductIds.has(p.id)) : productList;

  // Pattern options narrow by Region (UseCase.effective_applicable_region_ids,
  // empty = applies everywhere) - independent of the Site+Pattern -> Product/
  // Version restriction above, which is about physical capacity, not policy.
  // Also narrow by Product, since a Pattern now belongs to exactly one.
  const visibleUsecaseList = usecaseList.filter((u) => {
    if (productId && u.product_id !== Number(productId)) return false;
    if (regionId && !u.effective_applicable_region_ids.includes(Number(regionId))) return false;
    return true;
  });

  // Default Environment to PRD once the list loads, same "sensible default,
  // not a hard requirement" spirit as Version defaulting to latest above -
  // a user can still pick UAT, this just saves the click for the common case.
  useEffect(() => {
    if (!environmentId && environmentList.length > 0) {
      const prd = environmentList.find((e) => e.code === "PRD");
      if (prd) setEnvironmentId(String(prd.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [environmentList]);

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
    productVersions
      .listByProduct(Number(productId))
      .then((list) => (restrictingToApprovedDesigns ? list.filter((v) => approvedVersionIds.has(v.id)) : list))
      .then((filtered) => {
        setVersionList(filtered);
        // Default to "latest" (highest id = most recently onboarded version)
        // once a Product is picked and nothing's been chosen yet.
        setVersionId((current) => {
          if (current && filtered.some((v) => String(v.id) === current)) return current;
          if (filtered.length === 0) return "";
          return String(filtered.reduce((latest, v) => (v.id > latest.id ? v : latest)).id);
        });
      })
      .catch(() => setVersionList([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, restrictingToApprovedDesigns, approvedDesigns]);

  // All versions across every product, purely to map an approved design's
  // product_version_id back to its product_id (so the Product dropdown
  // itself can be narrowed, not just Version once a Product is chosen).
  useEffect(() => {
    if (productList.length === 0) {
      setAllVersions([]);
      return;
    }
    Promise.all(productList.map((p) => productVersions.listByProduct(p.id)))
      .then((lists) => setAllVersions(lists.flat()))
      .catch(() => setAllVersions([]));
  }, [productList]);

  useEffect(() => {
    if (!siteId || !usecaseId) {
      setApprovedDesigns([]);
      return;
    }
    siteApprovedDesigns
      .listBySite(Number(siteId), Number(usecaseId))
      .then(setApprovedDesigns)
      .catch(() => setApprovedDesigns([]));
  }, [siteId, usecaseId]);

  // If a Product was already picked before Site+Pattern narrowed things
  // down, and it's no longer approved for this pair, drop the stale
  // selection instead of leaving it selected but hidden from the dropdown.
  useEffect(() => {
    if (restrictingToApprovedDesigns && productId && !approvedProductIds.has(Number(productId))) {
      setProductId("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restrictingToApprovedDesigns, approvedDesigns]);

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
    if (ms.site_id) {
      const site = siteList.find((s) => s.id === ms.site_id);
      parts.push(`Site=${site ? `[${site.site_number}] ${site.code}` : ms.site_id}`);
    }
    if (ms.business_unit_id)
      parts.push(`BusinessUnit=${businessUnitList.find((b) => b.id === ms.business_unit_id)?.code ?? ms.business_unit_id}`);
    if (ms.usecase_id) parts.push(`UseCase=${usecaseList.find((u) => u.id === ms.usecase_id)?.code ?? ms.usecase_id}`);
    if (ms.product_version_id)
      parts.push(`Version=${versionList.find((v) => v.id === ms.product_version_id)?.version ?? ms.product_version_id}`);
    if (ms.environment_id)
      parts.push(`Env=${environmentList.find((e) => e.id === ms.environment_id)?.code ?? ms.environment_id}`);
    return parts.length ? parts.join(", ") : "Global Default";
  }

  return (
    <div>
      <h2>Resolve expected configuration</h2>
      <p style={{ color: "#666" }}>
        Pick a scope, optionally fill in the identifiers for the cluster/namespace/etc. you're building, and resolve
        the expected configuration for that combination.
      </p>

      {/* Product/UseCase/Environment are the main decision - everything else
          here narrows an already-chosen Product/UseCase further and is
          genuinely optional (a ConfigValue with those dimensions left null
          still resolves via the global default), so they get their own grid
          below, visually secondary to this one. */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.5rem", maxWidth: 600 }}>
        <label style={labelStyle}>
          Product
          <select
            value={productId}
            onChange={(e) => {
              const newProductId = e.target.value;
              setProductId(newProductId);
              // Pattern no longer necessarily valid either, if it belongs to
              // a different Product than the one just picked.
              if (usecaseId) {
                const usecase = usecaseList.find((u) => String(u.id) === usecaseId);
                if (usecase && newProductId && usecase.product_id !== Number(newProductId)) {
                  setUsecaseId("");
                }
              }
            }}
            style={selectStyle}
            disabled={restrictingToApprovedDesigns && visibleProductList.length === 0}
          >
            <option value="">(select)</option>
            {visibleProductList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {restrictingToApprovedDesigns && visibleProductList.length === 0 && (
            <span style={{ color: "#b45309", fontSize: "0.8rem" }}>
              No approved designs for this Site + Pattern yet - add one under Manage &gt; Site.
            </span>
          )}
        </label>
        <label style={labelStyle}>
          UseCase / Pattern
          <select value={usecaseId} onChange={(e) => setUsecaseId(e.target.value)} style={selectStyle}>
            <option value="">(any)</option>
            {visibleUsecaseList.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
        <label style={labelStyle}>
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
      </div>

      <p style={{ color: "#666", fontSize: "0.85rem", margin: "1rem 0 0.5rem" }}>Optional - narrows the match further</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.5rem", maxWidth: 600 }}>
        <label style={labelStyle}>
          Region
          <select
            value={regionId}
            onChange={(e) => {
              const newRegionId = e.target.value;
              setRegionId(newRegionId);
              setSiteId(""); // explicit region change - Site no longer necessarily valid
              // Pattern no longer necessarily valid either, if it's restricted
              // to specific regions and this isn't one of them.
              if (usecaseId) {
                const usecase = usecaseList.find((u) => String(u.id) === usecaseId);
                if (usecase && newRegionId && !usecase.effective_applicable_region_ids.includes(Number(newRegionId))) {
                  setUsecaseId("");
                }
              }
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
        <label style={labelStyle}>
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
                {regionId
                  ? `[${s.site_number}] ${s.code}`
                  : `[${s.site_number}] ${s.code} (${regionList.find((r) => r.id === s.region_id)?.code ?? s.region_id})`}
              </option>
            ))}
          </select>
        </label>
        <label style={labelStyle}>
          Product Version
          <select value={versionId} onChange={(e) => setVersionId(e.target.value)} style={selectStyle} disabled={!productId}>
            <option value="">(any)</option>
            {versionList.map((v) => (
              <option key={v.id} value={v.id}>
                {v.version}
              </option>
            ))}
          </select>
          {restrictingToApprovedDesigns && productId && versionList.length === 0 && (
            <span style={{ color: "#b45309", fontSize: "0.8rem" }}>No approved version of this Product for this Site + Pattern.</span>
          )}
        </label>
        <label style={labelStyle}>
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
        <label style={labelStyle}>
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
              {["Setting", "Resource Level", "Applicable", "Value", "Applied At", "API Get", "API Set", "CLI Get", "CLI Set", "Note"].map((h) => (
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
                  {r.value === null ? (
                    <em>unset</em>
                  ) : r.matched_scope?.source_variable_code ? (
                    <ExpandableJson label={`Variable: ${r.matched_scope.source_variable_code}`} content={r.value} />
                  ) : (
                    <pre style={jsonPreStyle}>{prettyJson(r.value)}</pre>
                  )}
                </td>
                <td style={tdStyle}>
                  {appliedAtLabel(r.matched_scope)}
                  {r.matched_scope && (
                    <div style={{ color: "#999", fontSize: "0.75rem" }}>ConfigValue #{r.matched_scope.config_value_id}</div>
                  )}
                </td>
                <td style={tdStyle}>{r.api_get ? <ExpandableJson label="view" content={r.api_get} /> : "-"}</td>
                <td style={tdStyle}>
                  {r.api_set_each ? (
                    <ExpandableJson label={`view (${r.api_set_each.length})`} content={r.api_set_each} />
                  ) : r.api_set ? (
                    <ExpandableJson label="view" content={r.api_set} />
                  ) : (
                    "-"
                  )}
                </td>
                <td style={{ ...tdStyle, fontFamily: "monospace", fontSize: "0.85rem" }}>{r.cli_get ?? "-"}</td>
                <td style={{ ...tdStyle, fontFamily: "monospace", fontSize: "0.85rem" }}>
                  {r.cli_set_each ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
                      {r.cli_set_each.map((cmd, i) => (
                        <div key={i}>{cmd}</div>
                      ))}
                    </div>
                  ) : (
                    r.cli_set ?? "-"
                  )}
                </td>
                <td style={{ ...tdStyle, color: "#b45309" }}>{r.render_error ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Keeps the API Get/Set columns out of the way until someone actually
 * needs them - a "view" link that expands the rendered JSON inline below
 * it. Click-to-expand rather than hover: a floating hover box risked
 * overlapping/covering content further down the page for rows near the
 * bottom, and hover is generally less reliable for something you want to
 * actually read or copy from. Inline expansion just pushes the row taller
 * instead, no overlap possible. */
function ExpandableJson({ label, content }: { label: string; content: unknown }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div>
      <a
        href="#"
        onClick={(e) => {
          e.preventDefault();
          setExpanded((v) => !v);
        }}
        style={{ fontSize: "0.8rem" }}
      >
        {expanded ? "hide" : label}
      </a>
      {expanded && <pre style={jsonPreStyle}>{prettyJson(content)}</pre>}
    </div>
  );
}

const selectStyle: React.CSSProperties = { display: "block", width: "100%", padding: "0.3rem", fontSize: "0.85rem" };
const inputStyle: React.CSSProperties = { display: "block", width: "100%", padding: "0.3rem", fontSize: "0.85rem" };
const labelStyle: React.CSSProperties = { fontSize: "0.8rem", fontWeight: 600, color: "#444" };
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
