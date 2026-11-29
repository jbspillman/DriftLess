import { useEffect, useState } from "react";
import { products, productVersions, regions, sites, usecases, environments as environmentsApi } from "../api/client";
import type { Environment, Product, ProductVersion, Region, Site, UseCase } from "../api/types";

export type SelectedNode =
  | { type: "region"; id: number }
  | { type: "site"; id: number; regionId: number }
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
  refreshKey: number;
};

export function TreeNav({ selected, onSelect, canEdit, onAddRegion, onAddUseCase, onAddEnvironment, onAddProduct, refreshKey }: TreeNavProps) {
  const [regionList, setRegionList] = useState<Region[]>([]);
  const [usecaseList, setUsecaseList] = useState<UseCase[]>([]);
  const [environmentList, setEnvironmentList] = useState<Environment[]>([]);
  const [productList, setProductList] = useState<Product[]>([]);

  const [expandedRegions, setExpandedRegions] = useState<Record<number, Site[]>>({});
  const [expandedProducts, setExpandedProducts] = useState<Record<number, ProductVersion[]>>({});

  useEffect(() => {
    regions.list().then(setRegionList).catch(() => setRegionList([]));
    usecases.list().then(setUsecaseList).catch(() => setUsecaseList([]));
    environmentsApi.list().then(setEnvironmentList).catch(() => setEnvironmentList([]));
    products.list().then(setProductList).catch(() => setProductList([]));
    setExpandedRegions({});
    setExpandedProducts({});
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
    <nav style={{ width: 280, borderRight: "1px solid #e5e5e5", paddingRight: "1rem", fontSize: "0.9rem" }}>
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
              <div style={{ paddingLeft: "1.25rem" }}>
                {expandedRegions[region.id].length === 0 && <Muted>no sites</Muted>}
                {expandedRegions[region.id].map((site) => (
                  <Row
                    key={site.id}
                    label={`${site.code} - ${site.name}`}
                    selected={isSelected({ type: "site", id: site.id, regionId: region.id })}
                    onClick={() => onSelect({ type: "site", id: site.id, regionId: region.id })}
                  />
                ))}
              </div>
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
              <div style={{ paddingLeft: "1.25rem" }}>
                {expandedProducts[product.id].map((version) => (
                  <Row
                    key={version.id}
                    label={version.version}
                    selected={isSelected({ type: "version", id: version.id, productId: product.id })}
                    onClick={() => onSelect({ type: "version", id: version.id, productId: product.id })}
                  />
                ))}
                <Row
                  label="Config settings..."
                  selected={selected?.type === "settings-for-product" && selected.productId === product.id}
                  onClick={() => onSelect({ type: "settings-for-product", productId: product.id })}
                />
              </div>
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
        <strong>{title}</strong>
        {onAdd && (
          <button onClick={onAdd} style={{ fontSize: "0.8rem", padding: "0.1rem 0.4rem" }}>
            + Add
          </button>
        )}
      </div>
      <div>{children}</div>
    </div>
  );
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
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.25rem",
        padding: "0.15rem 0",
        background: selected ? "#eef2ff" : "transparent",
        cursor: "pointer",
      }}
    >
      {onToggle ? (
        <span onClick={onToggle} style={{ width: "1rem", display: "inline-block" }}>
          {expanded ? "▼" : "▶"}
        </span>
      ) : (
        <span style={{ width: "1rem", display: "inline-block" }} />
      )}
      <span onClick={onClick} style={{ flex: 1 }}>
        {label}
      </span>
    </div>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <div style={{ color: "#999", fontSize: "0.8rem" }}>{children}</div>;
}
