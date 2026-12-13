import { useEffect, useState } from "react";
import {
  ApiError,
  businessUnits,
  environments,
  fileClusters,
  globalDefaults,
  namespaces,
  placeholderDocs,
  products,
  productVersions,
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
  ProductVersion,
  Region,
  Site,
  UseCase,
} from "../api/types";
import { AddClusterForm, AddCodeNameForm, AddGlobalDefaultForm, AddNamespaceForm, AddPlaceholderDocForm, AddVersionForm } from "./AddForms";
import { CodeNameForm } from "./CodeNameForm";
import { SettingsForProductPanel } from "./SettingsForProductPanel";
import { TreeNav, type SelectedNode } from "./TreeNav";
import { useToast } from "../context/ToastContext";
import { prettyJson } from "../utils/json";

type AddMode =
  | { type: "region" }
  | { type: "businessunit" }
  | { type: "globaldefault" }
  | { type: "placeholderdoc" }
  | { type: "usecase" }
  | { type: "environment" }
  | { type: "product" }
  | { type: "site"; regionId: number }
  | { type: "version"; productId: number }
  | { type: "cluster"; siteId: number }
  | { type: "namespace"; clusterId: number };

export type OpenSettingTarget = { productId: number; settingId: number };

export function ManageView({
  canEdit,
  openTarget,
  onOpenTargetConsumed,
}: {
  canEdit: boolean;
  openTarget?: OpenSettingTarget | null;
  onOpenTargetConsumed?: () => void;
}) {
  const [selected, setSelected] = useState<SelectedNode | null>(null);
  const [addMode, setAddMode] = useState<AddMode | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  // Bumped on every deep-link jump (not just every openTarget object identity
  // change) so SettingsForProductPanel remounts even when re-jumping to a
  // different setting within the *same* product, where productId alone
  // wouldn't change and so wouldn't naturally trigger its own effect.
  const [linkNonce, setLinkNonce] = useState(0);
  const [pendingSettingId, setPendingSettingId] = useState<number | null>(null);

  useEffect(() => {
    if (!openTarget) return;
    setSelected({ type: "settings-for-product", productId: openTarget.productId });
    setPendingSettingId(openTarget.settingId);
    setLinkNonce((n) => n + 1);
    onOpenTargetConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openTarget]);

  function bump() {
    setRefreshKey((k) => k + 1);
  }

  return (
    <div style={{ display: "flex", gap: "1.5rem", alignItems: "flex-start" }}>
      <TreeNav
        selected={selected}
        onSelect={(node) => {
          setSelected(node);
          setAddMode(null);
        }}
        canEdit={canEdit}
        onAddRegion={() => setAddMode({ type: "region" })}
        onAddBusinessUnit={() => setAddMode({ type: "businessunit" })}
        onAddGlobalDefault={() => setAddMode({ type: "globaldefault" })}
        onAddPlaceholderDoc={() => setAddMode({ type: "placeholderdoc" })}
        onAddUseCase={() => setAddMode({ type: "usecase" })}
        onAddEnvironment={() => setAddMode({ type: "environment" })}
        onAddProduct={() => setAddMode({ type: "product" })}
        onAddCluster={(siteId) => setAddMode({ type: "cluster", siteId })}
        onAddNamespace={(clusterId) => setAddMode({ type: "namespace", clusterId })}
        refreshKey={refreshKey}
      />
      <div style={{ flex: 1, position: "sticky", top: "1rem", alignSelf: "flex-start" }}>
        {addMode?.type === "region" && (
          <AddCodeNameForm
            title="Add Region"
            onCancel={() => setAddMode(null)}
            onAdd={async (data) => {
              const created = await regions.create(data);
              bump();
              setAddMode(null);
              setSelected({ type: "region", id: created.id });
            }}
          />
        )}
        {addMode?.type === "businessunit" && (
          <AddCodeNameForm
            title="Add Business Unit"
            onCancel={() => setAddMode(null)}
            onAdd={async (data) => {
              const created = await businessUnits.create(data);
              bump();
              setAddMode(null);
              setSelected({ type: "businessunit", id: created.id });
            }}
          />
        )}
        {addMode?.type === "globaldefault" && (
          <AddGlobalDefaultForm
            onCancel={() => setAddMode(null)}
            onAdd={async (data) => {
              const created = await globalDefaults.create(data);
              bump();
              setAddMode(null);
              setSelected({ type: "globaldefault", id: created.id });
            }}
          />
        )}
        {addMode?.type === "placeholderdoc" && (
          <AddPlaceholderDocForm
            onCancel={() => setAddMode(null)}
            onAdd={async (data) => {
              const created = await placeholderDocs.create(data);
              bump();
              setAddMode(null);
              setSelected({ type: "placeholderdoc", id: created.id });
            }}
          />
        )}
        {addMode?.type === "usecase" && (
          <AddCodeNameForm
            title="Add UseCase / Pattern"
            onCancel={() => setAddMode(null)}
            onAdd={async (data) => {
              const created = await usecases.create(data);
              bump();
              setAddMode(null);
              setSelected({ type: "usecase", id: created.id });
            }}
          />
        )}
        {addMode?.type === "environment" && (
          <AddCodeNameForm
            title="Add Environment"
            onCancel={() => setAddMode(null)}
            onAdd={async (data) => {
              const created = await environments.create(data);
              bump();
              setAddMode(null);
              setSelected({ type: "environment", id: created.id });
            }}
          />
        )}
        {addMode?.type === "product" && (
          <AddCodeNameForm
            title="Add Product"
            onCancel={() => setAddMode(null)}
            onAdd={async (data) => {
              const created = await products.create(data);
              bump();
              setAddMode(null);
              setSelected({ type: "product", id: created.id });
            }}
          />
        )}
        {addMode?.type === "site" && (
          <AddCodeNameForm
            title="Add Site"
            onCancel={() => setAddMode(null)}
            onAdd={async (data) => {
              const created = await sites.create(addMode.regionId, data);
              bump();
              setAddMode(null);
              setSelected({ type: "site", id: created.id, regionId: addMode.regionId });
            }}
          />
        )}
        {addMode?.type === "version" && (
          <AddVersionForm
            onCancel={() => setAddMode(null)}
            onAdd={async (data) => {
              await productVersions.create(addMode.productId, data);
              bump();
              setAddMode(null);
              setSelected({ type: "product", id: addMode.productId });
            }}
          />
        )}
        {addMode?.type === "cluster" && (
          <AddClusterForm
            onCancel={() => setAddMode(null)}
            onAdd={async (data) => {
              const created = await fileClusters.create(addMode.siteId, data);
              bump();
              setAddMode(null);
              setSelected({ type: "cluster", id: created.id, siteId: addMode.siteId });
            }}
          />
        )}
        {addMode?.type === "namespace" && (
          <AddNamespaceForm
            onCancel={() => setAddMode(null)}
            onAdd={async (data) => {
              const created = await namespaces.create(addMode.clusterId, data);
              bump();
              setAddMode(null);
              setSelected({ type: "namespace", id: created.id, clusterId: addMode.clusterId });
            }}
          />
        )}

        {!addMode && selected?.type === "region" && (
          <RegionDetail
            regionId={selected.id}
            canEdit={canEdit}
            onChanged={bump}
            onDeleted={() => setSelected(null)}
            onAddSite={() => setAddMode({ type: "site", regionId: selected.id })}
          />
        )}
        {!addMode && selected?.type === "site" && (
          <SiteDetail
            siteId={selected.id}
            canEdit={canEdit}
            onChanged={bump}
            onDeleted={() => setSelected(null)}
            onAddCluster={() => setAddMode({ type: "cluster", siteId: selected.id })}
          />
        )}
        {!addMode && selected?.type === "cluster" && (
          <ClusterDetail
            clusterId={selected.id}
            canEdit={canEdit}
            onChanged={bump}
            onDeleted={() => setSelected(null)}
            onAddNamespace={() => setAddMode({ type: "namespace", clusterId: selected.id })}
          />
        )}
        {!addMode && selected?.type === "namespace" && (
          <NamespaceDetail namespaceId={selected.id} canEdit={canEdit} onChanged={bump} onDeleted={() => setSelected(null)} />
        )}
        {!addMode && selected?.type === "businessunit" && (
          <BusinessUnitDetail businessUnitId={selected.id} canEdit={canEdit} onChanged={bump} onDeleted={() => setSelected(null)} />
        )}
        {!addMode && selected?.type === "globaldefault" && (
          <GlobalDefaultDetail globalDefaultId={selected.id} canEdit={canEdit} onChanged={bump} onDeleted={() => setSelected(null)} />
        )}
        {!addMode && selected?.type === "placeholderdoc" && (
          <PlaceholderDocDetail placeholderDocId={selected.id} canEdit={canEdit} onChanged={bump} onDeleted={() => setSelected(null)} />
        )}
        {!addMode && selected?.type === "usecase" && (
          <UseCaseDetail usecaseId={selected.id} canEdit={canEdit} onChanged={bump} onDeleted={() => setSelected(null)} />
        )}
        {!addMode && selected?.type === "environment" && (
          <EnvironmentDetail envId={selected.id} canEdit={canEdit} onChanged={bump} onDeleted={() => setSelected(null)} />
        )}
        {!addMode && selected?.type === "product" && (
          <ProductDetail
            productId={selected.id}
            canEdit={canEdit}
            onChanged={bump}
            onDeleted={() => setSelected(null)}
            onAddVersion={() => setAddMode({ type: "version", productId: selected.id })}
          />
        )}
        {!addMode && selected?.type === "settings-for-product" && (
          <SettingsForProductPanel
            key={`${selected.productId}-${linkNonce}`}
            productId={selected.productId}
            canEdit={canEdit}
            initialSettingId={pendingSettingId ?? undefined}
          />
        )}
        {!addMode && !selected && <p style={{ color: "#666" }}>Pick something on the left to view{canEdit ? " or edit" : ""} it.</p>}
      </div>
    </div>
  );
}

function RegionDetail({
  regionId,
  canEdit,
  onChanged,
  onDeleted,
  onAddSite,
}: {
  regionId: number;
  canEdit: boolean;
  onChanged: () => void;
  onDeleted: () => void;
  onAddSite: () => void;
}) {
  const region = useLoaded<Region>(() => regions.list().then((list) => list.find((r) => r.id === regionId)!), [regionId]);
  if (!region) return null;
  return (
    <CodeNameForm
      title="Region"
      entity={region}
      canEdit={canEdit}
      onSave={async (data) => {
        await regions.update(regionId, data);
        onChanged();
      }}
      onDelete={async () => {
        await regions.remove(regionId);
        onChanged();
        onDeleted();
      }}
      extraActions={canEdit ? <button onClick={onAddSite}>+ Add Site in this Region</button> : undefined}
    />
  );
}

function SiteDetail({
  siteId,
  canEdit,
  onChanged,
  onDeleted,
  onAddCluster,
}: {
  siteId: number;
  canEdit: boolean;
  onChanged: () => void;
  onDeleted: () => void;
  onAddCluster: () => void;
}) {
  const site = useLoaded<Site>(async () => {
    const regionList = await regions.list();
    for (const region of regionList) {
      const regionSites = await sites.listByRegion(region.id);
      const found = regionSites.find((s) => s.id === siteId);
      if (found) return found;
    }
    return undefined;
  }, [siteId]);
  if (!site) return null;
  return (
    <CodeNameForm
      title="Site"
      entity={site}
      canEdit={canEdit}
      onSave={async (data) => {
        await sites.update(siteId, data);
        onChanged();
      }}
      onDelete={async () => {
        await sites.remove(siteId);
        onChanged();
        onDeleted();
      }}
      extraActions={canEdit ? <button onClick={onAddCluster}>+ Add File Cluster at this Site</button> : undefined}
    />
  );
}

function BusinessUnitDetail({
  businessUnitId,
  canEdit,
  onChanged,
  onDeleted,
}: {
  businessUnitId: number;
  canEdit: boolean;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const businessUnit = useLoaded<BusinessUnit>(
    () => businessUnits.list().then((list) => list.find((b) => b.id === businessUnitId)!),
    [businessUnitId],
  );
  if (!businessUnit) return null;
  return (
    <CodeNameForm
      title="Business Unit"
      entity={businessUnit}
      canEdit={canEdit}
      onSave={async (data) => {
        await businessUnits.update(businessUnitId, data);
        onChanged();
      }}
      onDelete={async () => {
        await businessUnits.remove(businessUnitId);
        onChanged();
        onDeleted();
      }}
    />
  );
}

function GlobalDefaultDetail({
  globalDefaultId,
  canEdit,
  onChanged,
  onDeleted,
}: {
  globalDefaultId: number;
  canEdit: boolean;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const globalDefault = useLoaded<GlobalDefault>(
    () => globalDefaults.list().then((list) => list.find((g) => g.id === globalDefaultId)!),
    [globalDefaultId],
  );
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [valueText, setValueText] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (globalDefault) {
      setCode(globalDefault.code);
      setName(globalDefault.name);
      setValueText(prettyJson(globalDefault.value));
      setDescription(globalDefault.description ?? "");
    }
  }, [globalDefault]);

  if (!globalDefault) return null;

  async function handleSave() {
    setError(null);
    let value: unknown;
    try {
      value = JSON.parse(valueText);
    } catch {
      setError("Value must be valid JSON");
      return;
    }
    try {
      await globalDefaults.update(globalDefaultId, { code, name, value, description: description || null });
      onChanged();
      showToast("Global default saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Save failed");
    }
  }

  async function handleDelete() {
    if (!window.confirm("Delete this global default?")) return;
    try {
      await globalDefaults.remove(globalDefaultId);
      onChanged();
      onDeleted();
      showToast("Global default deleted.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delete failed");
    }
  }

  return (
    <div>
      <h2>Global Default</h2>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", maxWidth: 480 }}>
        <label>
          Code
          <input value={code} disabled={!canEdit} onChange={(e) => setCode(e.target.value)} style={inputStyle} />
        </label>
        <label>
          Name
          <input value={name} disabled={!canEdit} onChange={(e) => setName(e.target.value)} style={inputStyle} />
        </label>
        <label>
          Value (JSON)
          <textarea
            value={valueText}
            disabled={!canEdit}
            onChange={(e) => setValueText(e.target.value)}
            rows={6}
            style={{ ...inputStyle, fontFamily: "monospace", fontSize: "0.85rem", resize: "vertical" }}
          />
        </label>
        <label>
          Description
          <textarea value={description} disabled={!canEdit} onChange={(e) => setDescription(e.target.value)} style={inputStyle} />
        </label>
      </div>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      {canEdit && (
        <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem" }}>
          <button onClick={handleSave}>Save</button>
          <button onClick={handleDelete} style={{ color: "crimson" }}>
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

function PlaceholderDocDetail({
  placeholderDocId,
  canEdit,
  onChanged,
  onDeleted,
}: {
  placeholderDocId: number;
  canEdit: boolean;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const placeholderDoc = useLoaded<PlaceholderDoc>(
    () => placeholderDocs.list().then((list) => list.find((p) => p.id === placeholderDocId)!),
    [placeholderDocId],
  );
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [howToFind, setHowToFind] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (placeholderDoc) {
      setCode(placeholderDoc.code);
      setName(placeholderDoc.name);
      setDescription(placeholderDoc.description ?? "");
      setHowToFind(placeholderDoc.how_to_find ?? "");
    }
  }, [placeholderDoc]);

  if (!placeholderDoc) return null;

  async function handleSave() {
    setError(null);
    try {
      await placeholderDocs.update(placeholderDocId, {
        code,
        name,
        description: description || null,
        how_to_find: howToFind || null,
      });
      onChanged();
      showToast("Placeholder doc saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Save failed");
    }
  }

  async function handleDelete() {
    if (!window.confirm("Delete this placeholder doc?")) return;
    try {
      await placeholderDocs.remove(placeholderDocId);
      onChanged();
      onDeleted();
      showToast("Placeholder doc deleted.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delete failed");
    }
  }

  return (
    <div>
      <h2>Placeholder</h2>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", maxWidth: 480 }}>
        <label>
          Code (as used in templates, e.g. admin_namespace_uuid)
          <input
            value={code}
            disabled={!canEdit}
            onChange={(e) => setCode(e.target.value)}
            style={{ ...inputStyle, fontFamily: "monospace" }}
          />
        </label>
        <label>
          Name
          <input value={name} disabled={!canEdit} onChange={(e) => setName(e.target.value)} style={inputStyle} />
        </label>
        <label>
          Description (what it's for)
          <textarea
            value={description}
            disabled={!canEdit}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            style={inputStyle}
          />
        </label>
        <label>
          How to find it on a live system
          <textarea
            value={howToFind}
            disabled={!canEdit}
            onChange={(e) => setHowToFind(e.target.value)}
            rows={4}
            style={inputStyle}
          />
        </label>
      </div>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      {canEdit && (
        <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem" }}>
          <button onClick={handleSave}>Save</button>
          <button onClick={handleDelete} style={{ color: "crimson" }}>
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

function UseCaseDetail({
  usecaseId,
  canEdit,
  onChanged,
  onDeleted,
}: {
  usecaseId: number;
  canEdit: boolean;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const usecase = useLoaded<UseCase>(() => usecases.list().then((list) => list.find((u) => u.id === usecaseId)!), [usecaseId]);
  if (!usecase) return null;
  return (
    <CodeNameForm
      title="UseCase / Pattern"
      entity={usecase}
      canEdit={canEdit}
      onSave={async (data) => {
        await usecases.update(usecaseId, data);
        onChanged();
      }}
      onDelete={async () => {
        await usecases.remove(usecaseId);
        onChanged();
        onDeleted();
      }}
    />
  );
}

function EnvironmentDetail({
  envId,
  canEdit,
  onChanged,
  onDeleted,
}: {
  envId: number;
  canEdit: boolean;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const env = useLoaded<Environment>(() => environments.list().then((list) => list.find((e) => e.id === envId)!), [envId]);
  if (!env) return null;
  return (
    <CodeNameForm
      title="Environment"
      entity={env}
      canEdit={canEdit}
      onSave={async (data) => {
        await environments.update(envId, data);
        onChanged();
      }}
      onDelete={async () => {
        await environments.remove(envId);
        onChanged();
        onDeleted();
      }}
    />
  );
}

function ProductDetail({
  productId,
  canEdit,
  onChanged,
  onDeleted,
  onAddVersion,
}: {
  productId: number;
  canEdit: boolean;
  onChanged: () => void;
  onDeleted: () => void;
  onAddVersion: () => void;
}) {
  const product = useLoaded<Product>(() => products.list().then((list) => list.find((p) => p.id === productId)!), [productId]);
  const [versions, setVersions] = useState<ProductVersion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copyTargets, setCopyTargets] = useState<Record<number, string>>({});
  const [copyStatus, setCopyStatus] = useState<Record<number, string>>({});
  const [expandedEndpoints, setExpandedEndpoints] = useState<Record<number, boolean>>({});
  const { showToast } = useToast();

  async function refreshVersions() {
    const list = await productVersions.listByProduct(productId);
    setVersions(list);
  }

  useEffect(() => {
    refreshVersions().catch(() => setVersions([]));
  }, [productId]);

  async function handleDeleteVersion(versionId: number) {
    if (!window.confirm("Delete this version?")) return;
    try {
      await productVersions.remove(versionId);
      await refreshVersions();
      onChanged();
      showToast("Product version deleted.");
    } catch {
      setError("Delete failed - it may still be referenced by a File Cluster or layered override.");
    }
  }

  async function handleCopy(sourceId: number) {
    const targetId = Number(copyTargets[sourceId]);
    if (!targetId) return;
    setCopyStatus((prev) => ({ ...prev, [sourceId]: "Copying..." }));
    try {
      const result = await productVersions.copyOverridesTo(sourceId, targetId);
      setCopyStatus((prev) => ({
        ...prev,
        [sourceId]: `Copied ${result.copied}${result.skipped ? `, skipped ${result.skipped} already there` : ""}.`,
      }));
    } catch (err) {
      setCopyStatus((prev) => ({ ...prev, [sourceId]: err instanceof ApiError ? err.message : "Copy failed." }));
    }
  }

  if (!product) return null;
  return (
    <CodeNameForm
      title="Product"
      entity={product}
      canEdit={canEdit}
      onSave={async (data) => {
        await products.update(productId, data);
        onChanged();
      }}
      onDelete={async () => {
        await products.remove(productId);
        onChanged();
        onDeleted();
      }}
      extraActions={
        <div style={{ marginTop: "1rem" }}>
          <h3 style={{ margin: "0 0 0.4rem" }}>Versions</h3>
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {versions.map((v) => (
              <li key={v.id} style={{ padding: "0.3rem 0", borderBottom: "1px solid #f0f0f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: "monospace" }}>
                  {v.version}
                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    <button
                      onClick={() => setExpandedEndpoints((prev) => ({ ...prev, [v.id]: !prev[v.id] }))}
                      style={{ fontSize: "0.8rem" }}
                    >
                      {expandedEndpoints[v.id] ? "Hide" : "Browse"} API endpoints ({v.spec_endpoints?.length ?? 0})
                    </button>
                    {canEdit && (
                      <button onClick={() => handleDeleteVersion(v.id)} style={{ color: "crimson", fontSize: "0.8rem" }}>
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                {expandedEndpoints[v.id] && (
                  <div style={{ marginTop: "0.3rem", fontSize: "0.8rem" }}>
                    {v.spec_endpoints && v.spec_endpoints.length > 0 ? (
                      <ul style={{ listStyle: "none", padding: 0, margin: 0, fontFamily: "monospace" }}>
                        {v.spec_endpoints.map((ep, idx) => (
                          <li key={idx}>
                            {ep.method} {ep.path}
                            {ep.summary && <span style={{ color: "#666", fontFamily: "sans-serif" }}> - {ep.summary}</span>}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <em style={{ color: "#999" }}>
                        No endpoints could be parsed from this version's spec - cross-check CLI-only settings manually
                        against the raw spec if needed.
                      </em>
                    )}
                  </div>
                )}
                {canEdit && versions.length > 1 && (
                  <div style={{ display: "flex", gap: "0.4rem", alignItems: "center", marginTop: "0.25rem", fontSize: "0.8rem" }}>
                    <span style={{ color: "#666" }}>Copy version-specific overrides to</span>
                    <select
                      value={copyTargets[v.id] ?? ""}
                      onChange={(e) => setCopyTargets((prev) => ({ ...prev, [v.id]: e.target.value }))}
                      style={{ fontSize: "0.8rem" }}
                    >
                      <option value="">(choose version)</option>
                      {versions
                        .filter((other) => other.id !== v.id)
                        .map((other) => (
                          <option key={other.id} value={other.id}>
                            {other.version}
                          </option>
                        ))}
                    </select>
                    <button onClick={() => handleCopy(v.id)} disabled={!copyTargets[v.id]} style={{ fontSize: "0.8rem" }}>
                      Copy
                    </button>
                    {copyStatus[v.id] && <span style={{ color: "#666" }}>{copyStatus[v.id]}</span>}
                  </div>
                )}
              </li>
            ))}
            {versions.length === 0 && <li style={{ color: "#999" }}>No versions yet.</li>}
          </ul>
          {error && <p style={{ color: "crimson" }}>{error}</p>}
          {canEdit && (
            <button onClick={onAddVersion} style={{ marginTop: "0.5rem" }}>
              + Add Version
            </button>
          )}
        </div>
      }
    />
  );
}

function ClusterDetail({
  clusterId,
  canEdit,
  onChanged,
  onDeleted,
  onAddNamespace,
}: {
  clusterId: number;
  canEdit: boolean;
  onChanged: () => void;
  onDeleted: () => void;
  onAddNamespace: () => void;
}) {
  const cluster = useLoaded<FileCluster>(async () => {
    const siteList = await siteListAcrossRegions();
    for (const site of siteList) {
      const clusters = await fileClusters.listBySite(site.id);
      const found = clusters.find((c) => c.id === clusterId);
      if (found) return found;
    }
    return undefined;
  }, [clusterId]);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (cluster) setName(cluster.name);
  }, [cluster]);

  if (!cluster) return null;

  async function handleSave() {
    try {
      await fileClusters.update(clusterId, { name });
      onChanged();
      showToast("File cluster saved.");
    } catch {
      setError("Save failed");
    }
  }

  async function handleDelete() {
    if (!window.confirm("Delete this cluster? Its namespaces will be orphaned.")) return;
    try {
      await fileClusters.remove(clusterId);
      onChanged();
      onDeleted();
      showToast("File cluster deleted.");
    } catch {
      setError("Delete failed");
    }
  }

  return (
    <div>
      <h2>File Cluster</h2>
      <label>
        Name
        <input value={name} disabled={!canEdit} onChange={(e) => setName(e.target.value)} style={inputStyle} />
      </label>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      {canEdit && (
        <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem" }}>
          <button onClick={handleSave}>Save</button>
          <button onClick={handleDelete} style={{ color: "crimson" }}>
            Delete
          </button>
          <button onClick={onAddNamespace}>+ Add Namespace</button>
        </div>
      )}
    </div>
  );
}

function NamespaceDetail({
  namespaceId,
  canEdit,
  onChanged,
  onDeleted,
}: {
  namespaceId: number;
  canEdit: boolean;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const namespace = useLoaded<Namespace>(async () => {
    const siteList = await siteListAcrossRegions();
    for (const site of siteList) {
      const clusters = await fileClusters.listBySite(site.id);
      for (const cluster of clusters) {
        const nsList = await namespaces.listByCluster(cluster.id);
        const found = nsList.find((n) => n.id === namespaceId);
        if (found) return found;
      }
    }
    return undefined;
  }, [namespaceId]);
  const [name, setName] = useState("");
  const [uuid, setUuid] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (namespace) {
      setName(namespace.name);
      setUuid(namespace.uuid ?? "");
    }
  }, [namespace]);

  if (!namespace) return null;

  async function handleSave() {
    try {
      await namespaces.update(namespaceId, { name, uuid: uuid || null });
      onChanged();
      showToast("Namespace saved.");
    } catch {
      setError("Save failed");
    }
  }

  async function handleDelete() {
    if (!window.confirm("Delete this namespace?")) return;
    try {
      await namespaces.remove(namespaceId);
      onChanged();
      onDeleted();
      showToast("Namespace deleted.");
    } catch {
      setError("Delete failed");
    }
  }

  return (
    <div>
      <h2>Namespace</h2>
      <p style={{ color: "#666" }}>
        Type: <strong>{namespace.type}</strong>
        {namespace.usecase_id ? ` · UseCase #${namespace.usecase_id}` : ""}
      </p>
      <label>
        Name
        <input value={name} disabled={!canEdit} onChange={(e) => setName(e.target.value)} style={inputStyle} />
      </label>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      {canEdit && (
        <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem" }}>
          <button onClick={handleSave}>Save</button>
          <button onClick={handleDelete} style={{ color: "crimson" }}>
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

async function siteListAcrossRegions(): Promise<Site[]> {
  const regionList = await regions.list();
  const siteLists = await Promise.all(regionList.map((r) => sites.listByRegion(r.id)));
  return siteLists.flat();
}

const inputStyle: React.CSSProperties = { display: "block", width: "100%", padding: "0.4rem" };

function useLoaded<T>(loader: () => Promise<T | undefined>, deps: unknown[]): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined);
  useEffect(() => {
    setValue(undefined);
    loader().then(setValue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}
