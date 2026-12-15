import { useEffect, useState } from "react";
import {
  businessUnits,
  environments as environmentsApi,
  fileClusters,
  globalDefaults,
  namespaces,
  placeholderDocs,
  products,
  regions,
  sites,
  usecases,
} from "../api/client";
import type {
  BusinessUnit,
  Environment,
  FileCluster,
  GlobalDefault,
  Namespace,
  PlaceholderDoc,
  Product,
  Region,
  Site,
  UseCase,
} from "../api/types";
import { AddLeaf, byName, Indent, Muted, Row, Section, treeFontStyle } from "./treeParts";

export type SelectedNode =
  | { type: "region"; id: number }
  | { type: "site"; id: number; regionId: number }
  | { type: "cluster"; id: number; siteId: number }
  | { type: "namespace"; id: number; clusterId: number }
  | { type: "businessunit"; id: number }
  | { type: "globaldefault"; id: number }
  | { type: "placeholderdoc"; id: number }
  | { type: "usecase"; id: number }
  | { type: "environment"; id: number }
  | { type: "product"; id: number }
  | { type: "settings-for-product"; productId: number };

type TreeNavProps = {
  selected: SelectedNode | null;
  onSelect: (node: SelectedNode) => void;
  canEdit: boolean;
  onAddRegion: () => void;
  onAddBusinessUnit: () => void;
  onAddGlobalDefault: () => void;
  onAddPlaceholderDoc: () => void;
  onAddUseCase: () => void;
  onAddEnvironment: () => void;
  onAddProduct: () => void;
  onAddCluster: (siteId: number) => void;
  onAddNamespace: (clusterId: number) => void;
  refreshKey: number;
};

/** Refetches children for every currently-expanded id, without touching which ids are expanded. */
function refreshExpandedMap<T extends { name: string }>(
  currentMap: Record<number, T[]>,
  fetcher: (id: number) => Promise<T[]>,
  setter: (next: Record<number, T[]>) => void,
) {
  const ids = Object.keys(currentMap).map(Number);
  if (ids.length === 0) return;
  Promise.all(ids.map((id) => fetcher(id))).then((results) => {
    const next: Record<number, T[]> = {};
    ids.forEach((id, idx) => {
      next[id] = byName(results[idx]);
    });
    setter(next);
  });
}

export function TreeNav({
  selected,
  onSelect,
  canEdit,
  onAddRegion,
  onAddBusinessUnit,
  onAddGlobalDefault,
  onAddPlaceholderDoc,
  onAddUseCase,
  onAddEnvironment,
  onAddProduct,
  onAddCluster,
  onAddNamespace,
  refreshKey,
}: TreeNavProps) {
  const [regionList, setRegionList] = useState<Region[]>([]);
  const [businessUnitList, setBusinessUnitList] = useState<BusinessUnit[]>([]);
  const [globalDefaultList, setGlobalDefaultList] = useState<GlobalDefault[]>([]);
  const [placeholderDocList, setPlaceholderDocList] = useState<PlaceholderDoc[]>([]);
  const [usecaseList, setUsecaseList] = useState<UseCase[]>([]);
  const [environmentList, setEnvironmentList] = useState<Environment[]>([]);
  const [productList, setProductList] = useState<Product[]>([]);

  const [expandedRegions, setExpandedRegions] = useState<Record<number, Site[]>>({});
  const [expandedSites, setExpandedSites] = useState<Record<number, FileCluster[]>>({});
  const [expandedClusters, setExpandedClusters] = useState<Record<number, Namespace[]>>({});

  useEffect(() => {
    regions.list().then((list) => setRegionList(byName(list))).catch(() => setRegionList([]));
    businessUnits.list().then((list) => setBusinessUnitList(byName(list))).catch(() => setBusinessUnitList([]));
    globalDefaults.list().then((list) => setGlobalDefaultList(byName(list))).catch(() => setGlobalDefaultList([]));
    placeholderDocs.list().then((list) => setPlaceholderDocList(byName(list))).catch(() => setPlaceholderDocList([]));
    usecases.list().then((list) => setUsecaseList(byName(list))).catch(() => setUsecaseList([]));
    environmentsApi.list().then((list) => setEnvironmentList(byName(list))).catch(() => setEnvironmentList([]));
    products.list().then((list) => setProductList(byName(list))).catch(() => setProductList([]));
  }, [refreshKey]);

  useEffect(() => {
    // Refresh contents of whatever is currently expanded (so a create/edit/
    // delete elsewhere shows up) without collapsing anything - the tree
    // should stay at whatever depth the user left it.
    refreshExpandedMap(expandedRegions, (id) => sites.listByRegion(id), setExpandedRegions);
    refreshExpandedMap(expandedSites, (id) => fileClusters.listBySite(id), setExpandedSites);
    refreshExpandedMap(expandedClusters, (id) => namespaces.listByCluster(id), setExpandedClusters);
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
    setExpandedRegions({ ...expandedRegions, [regionId]: byName(regionSites) });
  }

  async function toggleSite(siteId: number) {
    if (expandedSites[siteId]) {
      const next = { ...expandedSites };
      delete next[siteId];
      setExpandedSites(next);
      return;
    }
    const clusters = await fileClusters.listBySite(siteId);
    setExpandedSites({ ...expandedSites, [siteId]: byName(clusters) });
  }

  async function toggleCluster(clusterId: number) {
    if (expandedClusters[clusterId]) {
      const next = { ...expandedClusters };
      delete next[clusterId];
      setExpandedClusters(next);
      return;
    }
    const clusterNamespaces = await namespaces.listByCluster(clusterId);
    setExpandedClusters({ ...expandedClusters, [clusterId]: byName(clusterNamespaces) });
  }

  const isSelected = (node: SelectedNode) =>
    selected?.type === node.type &&
    "id" in selected &&
    "id" in node &&
    selected.id === node.id;

  return (
    <nav style={{ width: 300, borderRight: "1px solid #e5e5e5", paddingRight: "1rem", ...treeFontStyle }}>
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
                      label={`[${site.site_number}] ${site.code}`}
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

      <Section title="Business Units" onAdd={canEdit ? onAddBusinessUnit : undefined}>
        {businessUnitList.map((bu) => (
          <Row
            key={bu.id}
            label={`${bu.code} - ${bu.name}`}
            selected={isSelected({ type: "businessunit", id: bu.id })}
            onClick={() => onSelect({ type: "businessunit", id: bu.id })}
          />
        ))}
      </Section>

      <Section title="Global Defaults" onAdd={canEdit ? onAddGlobalDefault : undefined}>
        {globalDefaultList.map((gd) => (
          <Row
            key={gd.id}
            label={`${gd.code} - ${gd.name}`}
            selected={isSelected({ type: "globaldefault", id: gd.id })}
            onClick={() => onSelect({ type: "globaldefault", id: gd.id })}
          />
        ))}
      </Section>

      <Section title="Placeholders" onAdd={canEdit ? onAddPlaceholderDoc : undefined}>
        {placeholderDocList.map((pd) => (
          <Row
            key={pd.id}
            label={`${pd.code} - ${pd.name}`}
            selected={isSelected({ type: "placeholderdoc", id: pd.id })}
            onClick={() => onSelect({ type: "placeholderdoc", id: pd.id })}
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
            />
            <Indent>
              <Row
                label="settings..."
                selected={selected?.type === "settings-for-product" && selected.productId === product.id}
                onClick={() => onSelect({ type: "settings-for-product", productId: product.id })}
              />
            </Indent>
          </div>
        ))}
      </Section>
    </nav>
  );
}
