import { useEffect, useState } from "react";
import {
  environments as environmentsApi,
  fileClusters,
  namespaces,
  products,
  productVersions,
  regions,
  sites,
  usecases,
} from "../api/client";
import type { Environment, FileCluster, Namespace, Product, ProductVersion, Region, Site, UseCase } from "../api/types";

export type SelectedNode =
  | { type: "region"; id: number }
  | { type: "site"; id: number; regionId: number }
  | { type: "cluster"; id: number; siteId: number }
  | { type: "namespace"; id: number; clusterId: number }
  | { type: "usecase"; id: number }
  | { type: "environment"; id: number }
  | { type: "product"; id: number }
  | { type: "version"; id: number; productId: number }
  | { type: "settings-for-product"; productId: number };

type TreeNavProps = {
  selected: SelectedNode | null;
  onSelect: (node: SelectedNode) => void;
  canEdit: boolean;
  onAddRegion: () => void;
  onAddUseCase: () => void;
  onAddEnvironment: () => void;
  onAddProduct: () => void;
  onAddCluster: (siteId: number) => void;
  onAddNamespace: (clusterId: number) => void;
  refreshKey: number;
};

/** Refetches children for every currently-expanded id, without touching which ids are expanded. */
function refreshExpandedMap<T>(
  currentMap: Record<number, T[]>,
  fetcher: (id: number) => Promise<T[]>,
  setter: (next: Record<number, T[]>) => void,
) {
  const ids = Object.keys(currentMap).map(Number);
  if (ids.length === 0) return;
  Promise.all(ids.map((id) => fetcher(id))).then((results) => {
    const next: Record<number, T[]> = {};
    ids.forEach((id, idx) => {
      next[id] = results[idx];
    });
    setter(next);
  });
}

export function TreeNav({
  selected,
  onSelect,
  canEdit,
  onAddRegion,
  onAddUseCase,
  onAddEnvironment,
  onAddProduct,
  onAddCluster,
  onAddNamespace,
  refreshKey,
}: TreeNavProps) {
  const [regionList, setRegionList] = useState<Region[]>([]);
  const [usecaseList, setUsecaseList] = useState<UseCase[]>([]);
  const [environmentList, setEnvironmentList] = useState<Environment[]>([]);
  const [productList, setProductList] = useState<Product[]>([]);

  const [expandedRegions, setExpandedRegions] = useState<Record<number, Site[]>>({});
  const [expandedSites, setExpandedSites] = useState<Record<number, FileCluster[]>>({});
  const [expandedClusters, setExpandedClusters] = useState<Record<number, Namespace[]>>({});
  const [expandedProducts, setExpandedProducts] = useState<Record<number, ProductVersion[]>>({});

  useEffect(() => {
    regions.list().then(setRegionList).catch(() => setRegionList([]));
    usecases.list().then(setUsecaseList).catch(() => setUsecaseList([]));
    environmentsApi.list().then(setEnvironmentList).catch(() => setEnvironmentList([]));
    products.list().then(setProductList).catch(() => setProductList([]));
  }, [refreshKey]);

  useEffect(() => {
    // Refresh contents of whatever is currently expanded (so a create/edit/
    // delete elsewhere shows up) without collapsing anything - the tree
    // should stay at whatever depth the user left it.
    refreshExpandedMap(expandedRegions, (id) => sites.listByRegion(id), setExpandedRegions);
    refreshExpandedMap(expandedSites, (id) => fileClusters.listBySite(id), setExpandedSites);
    refreshExpandedMap(expandedClusters, (id) => namespaces.listByCluster(id), setExpandedClusters);
    refreshExpandedMap(expandedProducts, (id) => productVersions.listByProduct(id), setExpandedProducts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  async function toggleRegion(regionId: number) {
    if (expandedRegions[regionId]) {
      const next = { ...expandedRegions };
      delete next[regionId];
      setExpandedRegions(next);
      return;
    }
    const regionSites = await sites.listByRegion(regionId);
    setExpandedRegions({ ...expandedRegions, [regionId]: regionSites });
  }

  async function toggleSite(siteId: number) {
    if (expandedSites[siteId]) {
      const next = { ...expandedSites };
      delete next[siteId];
      setExpandedSites(next);
      return;
    }
    const clusters = await fileClusters.listBySite(siteId);
    setExpandedSites({ ...expandedSites, [siteId]: clusters });
  }

  async function toggleCluster(clusterId: number) {
    if (expandedClusters[clusterId]) {
      const next = { ...expandedClusters };
      delete next[clusterId];
      setExpandedClusters(next);
      return;
    }
    const clusterNamespaces = await namespaces.listByCluster(clusterId);
    setExpandedClusters({ ...expandedClusters, [clusterId]: clusterNamespaces });
  }

  async function toggleProduct(productId: number) {
    if (expandedProducts[productId]) {
      const next = { ...expandedProducts };
      delete next[productId];
      setExpandedProducts(next);
      return;
    }
    const versions = await productVersions.listByProduct(productId);
    setExpandedProducts({ ...expandedProducts, [productId]: versions });
  }

  const isSelected = (node: SelectedNode) =>
    selected?.type === node.type &&
    "id" in selected &&
    "id" in node &&
    selected.id === node.id;

  return (
    <nav
      style={{
        width: 300,
        borderRight: "1px solid #e5e5e5",
        paddingRight: "1rem",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
        fontSize: "0.82rem",
        lineHeight: 1.5,
      }}
    >
      <Section title="Regions" onAdd={canEdit ? onAddRegion : undefined}>
        {regionList.map((region) => (
          <div key={region.id}>
            <Row
              label={`${region.code} - ${region.name}`}
              selected={isSelected({ type: "region", id: region.id })}
              onClick={() => onSelect({ type: "region", id: region.id })}
              onToggle={() => toggleRegion(region.id)}
              expanded={!!expandedRegions[region.id]}
            />
            {expandedRegions[region.id] && (
              <Indent>
                {expandedRegions[region.id].length === 0 && <Muted>no sites</Muted>}
                {expandedRegions[region.id].map((site) => (
                  <div key={site.id}>
                    <Row
                      label={`${site.code} - ${site.name}`}
                      selected={isSelected({ type: "site", id: site.id, regionId: region.id })}
                      onClick={() => onSelect({ type: "site", id: site.id, regionId: region.id })}
                      onToggle={() => toggleSite(site.id)}
                      expanded={!!expandedSites[site.id]}
                    />
                    {expandedSites[site.id] && (
                      <Indent>
                        {expandedSites[site.id].length === 0 && <Muted>no clusters</Muted>}
                        {expandedSites[site.id].map((cluster) => (
                          <div key={cluster.id}>
                            <Row
                              label={cluster.name}
                              selected={isSelected({ type: "cluster", id: cluster.id, siteId: site.id })}
                              onClick={() => onSelect({ type: "cluster", id: cluster.id, siteId: site.id })}
                              onToggle={() => toggleCluster(cluster.id)}
                              expanded={!!expandedClusters[cluster.id]}
                            />
                            {expandedClusters[cluster.id] && (
                              <Indent>
                                {expandedClusters[cluster.id].length === 0 && <Muted>no namespaces</Muted>}
                                {expandedClusters[cluster.id].map((ns) => (
                                  <Row
                                    key={ns.id}
                                    label={`${ns.name} (${ns.type})`}
                                    selected={isSelected({ type: "namespace", id: ns.id, clusterId: cluster.id })}
                                    onClick={() => onSelect({ type: "namespace", id: ns.id, clusterId: cluster.id })}
                                  />
                                ))}
                                {canEdit && <AddLeaf label="+ namespace" onClick={() => onAddNamespace(cluster.id)} />}
                              </Indent>
                            )}
                          </div>
                        ))}
                        {canEdit && <AddLeaf label="+ cluster" onClick={() => onAddCluster(site.id)} />}
                      </Indent>
                    )}
                  </div>
                ))}
              </Indent>
            )}
          </div>
        ))}
      </Section>

      <Section title="UseCases / Patterns" onAdd={canEdit ? onAddUseCase : undefined}>
        {usecaseList.map((uc) => (
          <Row
            key={uc.id}
            label={`${uc.code} - ${uc.name}`}
            selected={isSelected({ type: "usecase", id: uc.id })}
            onClick={() => onSelect({ type: "usecase", id: uc.id })}
          />
        ))}
      </Section>

      <Section title="Environments" onAdd={canEdit ? onAddEnvironment : undefined}>
        {environmentList.map((env) => (
          <Row
            key={env.id}
            label={`${env.code} - ${env.name}`}
            selected={isSelected({ type: "environment", id: env.id })}
            onClick={() => onSelect({ type: "environment", id: env.id })}
          />
        ))}
      </Section>

      <Section title="Products" onAdd={canEdit ? onAddProduct : undefined}>
        {productList.map((product) => (
          <div key={product.id}>
            <Row
              label={`${product.code} - ${product.name}`}
              selected={isSelected({ type: "product", id: product.id })}
              onClick={() => onSelect({ type: "product", id: product.id })}
              onToggle={() => toggleProduct(product.id)}
              expanded={!!expandedProducts[product.id]}
            />
            {expandedProducts[product.id] && (
              <Indent>
                {expandedProducts[product.id].map((version) => (
                  <Row
                    key={version.id}
                    label={version.version}
                    selected={isSelected({ type: "version", id: version.id, productId: product.id })}
                    onClick={() => onSelect({ type: "version", id: version.id, productId: product.id })}
                  />
                ))}
                <Row
                  label="settings..."
                  selected={selected?.type === "settings-for-product" && selected.productId === product.id}
                  onClick={() => onSelect({ type: "settings-for-product", productId: product.id })}
                />
              </Indent>
            )}
          </div>
        ))}
      </Section>
    </nav>
  );
}

function Section({ title, onAdd, children }: { title: string; onAdd?: () => void; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: "1.25rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong style={{ letterSpacing: "0.02em" }}>{title}</strong>
        {onAdd && (
          <button onClick={onAdd} style={{ fontSize: "0.75rem", padding: "0.1rem 0.4rem", fontFamily: "inherit" }}>
            + add
          </button>
        )}
      </div>
      <div>{children}</div>
    </div>
  );
}

/** A nested level, with a left guide line like a JSON/code tree explorer. */
function Indent({ children }: { children: React.ReactNode }) {
  return <div style={{ marginLeft: "0.5rem", paddingLeft: "0.75rem", borderLeft: "1px solid #e0e0e0" }}>{children}</div>;
}

function Row({
  label,
  selected,
  onClick,
  onToggle,
  expanded,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
  onToggle?: () => void;
  expanded?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.3rem",
        padding: "0.1rem 0.25rem",
        borderRadius: 3,
        background: selected ? "#eef2ff" : hovered ? "#f6f6f6" : "transparent",
        cursor: "pointer",
      }}
    >
      {onToggle ? (
        <span onClick={onToggle} style={{ width: "0.9rem", display: "inline-block", color: "#888", userSelect: "none" }}>
          {expanded ? "▾" : "▸"}
        </span>
      ) : (
        <span style={{ width: "0.9rem", display: "inline-block" }} />
      )}
      <span onClick={onClick} style={{ flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {label}
      </span>
    </div>
  );
}

function AddLeaf({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div
      onClick={onClick}
      style={{
        color: "#2563eb",
        cursor: "pointer",
        padding: "0.1rem 0.25rem",
        marginTop: "0.1rem",
      }}
    >
      {label}
    </div>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <div style={{ color: "#999", padding: "0.1rem 0.25rem" }}>{children}</div>;
}
