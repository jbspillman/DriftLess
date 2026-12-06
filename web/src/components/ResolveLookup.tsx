import { useEffect, useState } from "react";
import {
  ApiError,
  businessUnits,
  environments,
  fileClusters,
  namespaces,
  products,
  productVersions,
  regions,
  resolve,
  sites,
  usecases,
} from "../api/client";
import { prettyJson } from "../utils/json";
import type {
  BusinessUnit,
  Environment,
  FileCluster,
  Namespace,
  NamespaceType,
  Product,
  ProductVersion,
  Region,
  ResolvedSetting,
  Site,
  UseCase,
} from "../api/types";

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

  const [regionId, setRegionId] = useState<string>("");
  const [siteId, setSiteId] = useState<string>("");
  const [businessUnitId, setBusinessUnitId] = useState<string>("");
  const [usecaseId, setUsecaseId] = useState<string>("");
  const [productId, setProductId] = useState<string>("");
  const [versionId, setVersionId] = useState<string>("");
  const [environmentId, setEnvironmentId] = useState<string>("");
  const [namespaceType, setNamespaceType] = useState<"" | NamespaceType>("");

  const [fileCluster, setFileCluster] = useState("");
  const [fileNamespace, setFileNamespace] = useState("");
  const [adminNamespace, setAdminNamespace] = useState("");
  const [adminNamespaceUuid, setAdminNamespaceUuid] = useState("");
  const [dataNamespace, setDataNamespace] = useState("");
  const [fileStoragePool, setFileStoragePool] = useState("");
  const [filePath, setFilePath] = useState("");
  const [fileShareExportName, setFileShareExportName] = useState("");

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

  async function handleClusterChange(newClusterId: string) {
    setClusterId(newClusterId);
    setDataNamespaceId("");
    if (!newClusterId) {
      setDataNamespaceList([]);
      return;
    }
    const cluster = clusterList.find((c) => String(c.id) === newClusterId);
    if (!cluster) return;
    setFileCluster(cluster.name);

    const nsList = await namespaces.listByCluster(cluster.id).catch(() => [] as Namespace[]);
    const adminNs = nsList.find((n) => n.type === "admin");
    if (adminNs) {
      setAdminNamespace(adminNs.name);
      setAdminNamespaceUuid(adminNs.uuid ?? "");
    } else {
      // Convention: ONTAP's admin SVM is generally named the same as the
      // cluster; OneFS has no per-cluster admin SVM, it's always "System".
      setAdminNamespace(selectedProduct?.code === "ONEFS" ? "System" : cluster.name);
      setAdminNamespaceUuid("");
    }
    const dataNsList = nsList.filter((n) => n.type === "data");
    setDataNamespaceList(dataNsList);
    setDataNamespace("");
  }

  function handleDataNamespaceChange(newId: string) {
    setDataNamespaceId(newId);
    const ns = dataNamespaceList.find((n) => String(n.id) === newId);
    setDataNamespace(ns?.name ?? "");
  }

  async function handleResolve() {
    if (!productId) {
      setError("Pick a Product first.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const data = await resolve.bulk({
        product_id: Number(productId),
        region_id: regionId ? Number(regionId) : undefined,
        site_id: siteId ? Number(siteId) : undefined,
        business_unit_id: businessUnitId ? Number(businessUnitId) : undefined,
        usecase_id: usecaseId ? Number(usecaseId) : undefined,
        product_version_id: versionId ? Number(versionId) : undefined,
        environment_id: environmentId ? Number(environmentId) : undefined,
        namespace_type: namespaceType || undefined,
        file_cluster: fileCluster,
        file_namespace: fileNamespace,
        admin_namespace: adminNamespace,
        admin_namespace_uuid: adminNamespaceUuid,
        data_namespace: dataNamespace,
        file_storage_pool: fileStoragePool,
        file_path: filePath,
        file_share_export_name: fileShareExportName,
      });
      setResults(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Resolve failed");
      setResults(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h2>Resolve expected configuration</h2>
      <p style={{ color: "#666" }}>
        Pick a scope, optionally fill in the identifiers for the cluster/namespace/etc. you're building, and resolve
        the expected configuration for that combination.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.75rem", maxWidth: 760 }}>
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

      <h3 style={{ marginTop: "1.5rem" }}>Target identifiers (optional)</h3>
      <p style={{ color: "#666", fontSize: "0.9rem" }}>
        Fill in whichever identifiers apply so rendered CLI/API calls can be filled in - leave blank for settings that
        don't need them. Or pick a real cluster from your inventory below to auto-fill them.
      </p>

      {siteId && productId && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.75rem", maxWidth: 760, marginBottom: "0.75rem" }}>
          <label>
            Cluster (from inventory)
            <select value={clusterId} onChange={(e) => handleClusterChange(e.target.value)} style={selectStyle}>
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
              <select value={dataNamespaceId} onChange={(e) => handleDataNamespaceChange(e.target.value)} style={selectStyle}>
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
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.75rem", maxWidth: 760 }}>
        <label>
          File Cluster
          <input value={fileCluster} onChange={(e) => setFileCluster(e.target.value)} style={inputStyle} />
        </label>
        <label>
          File Namespace
          <input value={fileNamespace} onChange={(e) => setFileNamespace(e.target.value)} style={inputStyle} />
        </label>
        <label>
          Admin Namespace
          <input value={adminNamespace} onChange={(e) => setAdminNamespace(e.target.value)} style={inputStyle} />
        </label>
        <label>
          Admin Namespace UUID
          <input value={adminNamespaceUuid} onChange={(e) => setAdminNamespaceUuid(e.target.value)} style={inputStyle} />
        </label>
        <label>
          Data Namespace
          <input value={dataNamespace} onChange={(e) => setDataNamespace(e.target.value)} style={inputStyle} />
        </label>
        <label>
          File Storage Pool
          <input value={fileStoragePool} onChange={(e) => setFileStoragePool(e.target.value)} style={inputStyle} />
        </label>
        <label>
          File Path
          <input value={filePath} onChange={(e) => setFilePath(e.target.value)} style={inputStyle} />
        </label>
        <label>
          File Share/Export Name
          <input value={fileShareExportName} onChange={(e) => setFileShareExportName(e.target.value)} style={inputStyle} />
        </label>
      </div>

      <button onClick={handleResolve} disabled={loading} style={{ marginTop: "1.25rem", padding: "0.6rem 1.25rem" }}>
        {loading ? "Resolving..." : "Resolve"}
      </button>
      {error && <p style={{ color: "crimson" }}>{error}</p>}

      {results && (
        <table style={{ marginTop: "1.5rem", width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              {["Setting", "Resource Level", "Applicable", "Value", "CLI Get", "CLI Set", "Note"].map((h) => (
                <th key={h} style={thStyle}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.setting_key} style={{ opacity: r.applicable ? 1 : 0.5 }}>
                <td style={tdStyle}>{r.setting_key}</td>
                <td style={tdStyle}>{r.resource_level}</td>
                <td style={tdStyle}>{r.applicable ? "yes" : "no (version)"}</td>
                <td style={tdStyle}>
                  {r.value === null ? <em>unset</em> : <pre style={jsonPreStyle}>{prettyJson(r.value)}</pre>}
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
const thStyle: React.CSSProperties = { textAlign: "left", borderBottom: "2px solid #ddd", padding: "0.4rem" };
const tdStyle: React.CSSProperties = { borderBottom: "1px solid #eee", padding: "0.4rem", verticalAlign: "top" };
const jsonPreStyle: React.CSSProperties = {
  margin: 0,
  fontFamily: "monospace",
  fontSize: "0.8rem",
  whiteSpace: "pre-wrap",
  wordBreak: "break-word",
};
