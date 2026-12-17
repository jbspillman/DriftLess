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
  siteApprovedDesigns,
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
  SiteApprovedDesign,
  UseCase,
  VariableImpactItem,
} from "../api/types";
import {
  AddClusterForm,
  AddCodeNameForm,
  AddGlobalDefaultForm,
  AddNamespaceForm,
  AddPlaceholderDocForm,
  AddSiteForm,
  AddUseCaseForm,
  AddVersionForm,
} from "./AddForms";
import { CodeNameForm, SiteForm, UseCaseForm } from "./CodeNameForm";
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
          <AddUseCaseForm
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
          <AddSiteForm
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
    <div>
      <SiteForm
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
      <ApprovedDesignsManager siteId={siteId} canEdit={canEdit} />
    </div>
  );
}

function ApprovedDesignsManager({ siteId, canEdit }: { siteId: number; canEdit: boolean }) {
  const [designs, setDesigns] = useState<SiteApprovedDesign[]>([]);
  const [usecaseList, setUsecaseList] = useState<UseCase[]>([]);
  const [productList, setProductList] = useState<Product[]>([]);
  const [versionsByProduct, setVersionsByProduct] = useState<Record<number, ProductVersion[]>>({});
  const [usecaseId, setUsecaseId] = useState("");
  const [productId, setProductId] = useState("");
  const [versionId, setVersionId] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  function reload() {
    siteApprovedDesigns.listBySite(siteId).then(setDesigns).catch(() => setDesigns([]));
  }

  useEffect(() => {
    reload();
    usecases.list().then(setUsecaseList).catch(() => setUsecaseList([]));
    products.list().then(setProductList).catch(() => setProductList([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId]);

  // Versions for every product, fetched eagerly rather than only for
  // whichever product happens to be selected in the add-form below - the
  // table needs to resolve every existing design's product/version
  // regardless of add-form state.
  useEffect(() => {
    if (productList.length === 0) return;
    Promise.all(productList.map((p) => productVersions.listByProduct(p.id).then((list) => [p.id, list] as const))).then((pairs) =>
      setVersionsByProduct(Object.fromEntries(pairs)),
    );
  }, [productList]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await siteApprovedDesigns.create(siteId, {
        usecase_id: Number(usecaseId),
        product_version_id: Number(versionId),
        notes: notes || null,
      });
      setUsecaseId("");
      setProductId("");
      setVersionId("");
      setNotes("");
      reload();
      showToast("Approved design added.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Add failed");
    }
  }

  async function handleRemove(id: number) {
    await siteApprovedDesigns.remove(id);
    reload();
    showToast("Approved design removed.");
  }

  const versionList = productId ? (versionsByProduct[Number(productId)] ?? []) : [];

  return (
    <div style={{ marginTop: "1.5rem" }}>
      <h3>Approved Designs</h3>
      <p style={{ color: "#666", fontSize: "0.85rem" }}>
        Which Product + Version combos are approved at this Site, per UseCase/Pattern - e.g. a small site may not have
        room for a full-size cluster. No row here for a given Pattern means nothing is approved for it yet (deny-by-
        default) - the Lookup page only offers what's listed below.
      </p>
      {designs.length === 0 && <p style={{ color: "#999" }}>No approved designs yet.</p>}
      {designs.length > 0 && (
        <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "0.75rem" }}>
          <thead>
            <tr>
              {["Pattern", "Product", "Version", "Notes", ""].map((h) => (
                <th key={h} style={{ textAlign: "left", borderBottom: "2px solid #ddd", padding: "0.3rem" }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {designs.map((d) => {
              const usecase = usecaseList.find((u) => u.id === d.usecase_id);
              const version = Object.values(versionsByProduct)
                .flat()
                .find((v) => v.id === d.product_version_id);
              const product = version ? productList.find((p) => p.id === version.product_id) : undefined;
              return (
                <tr key={d.id}>
                  <td style={{ borderBottom: "1px solid #eee", padding: "0.3rem" }}>{usecase?.name ?? d.usecase_id}</td>
                  <td style={{ borderBottom: "1px solid #eee", padding: "0.3rem" }}>{product?.name ?? "-"}</td>
                  <td style={{ borderBottom: "1px solid #eee", padding: "0.3rem" }}>{version?.version ?? d.product_version_id}</td>
                  <td style={{ borderBottom: "1px solid #eee", padding: "0.3rem" }}>{d.notes ?? ""}</td>
                  <td style={{ borderBottom: "1px solid #eee", padding: "0.3rem" }}>
                    {canEdit && (
                      <button onClick={() => handleRemove(d.id)} style={{ color: "crimson" }}>
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {canEdit && (
        <form onSubmit={handleAdd} style={{ display: "flex", gap: "0.5rem", alignItems: "flex-end", flexWrap: "wrap", maxWidth: 700 }}>
          <label>
            Pattern
            <select value={usecaseId} onChange={(e) => setUsecaseId(e.target.value)} required style={inputStyle}>
              <option value="">(select)</option>
              {usecaseList.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Product
            <select value={productId} onChange={(e) => setProductId(e.target.value)} required style={inputStyle}>
              <option value="">(select)</option>
              {productList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Version
            <select value={versionId} onChange={(e) => setVersionId(e.target.value)} required disabled={!productId} style={inputStyle}>
              <option value="">(select)</option>
              {versionList.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.version}
                </option>
              ))}
            </select>
          </label>
          <label>
            Notes (why)
            <input value={notes} onChange={(e) => setNotes(e.target.value)} style={inputStyle} placeholder="e.g. limited DC space" />
          </label>
          <button type="submit">+ Approve</button>
        </form>
      )}
      {error && <p style={{ color: "crimson" }}>{error}</p>}
    </div>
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
  const [impact, setImpact] = useState<VariableImpactItem[] | null>(null);
  const [pendingValue, setPendingValue] = useState<unknown>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (globalDefault) {
      setCode(globalDefault.code);
      setName(globalDefault.name);
      setValueText(prettyJson(globalDefault.value));
      setDescription(globalDefault.description ?? "");
    }
    setImpact(null);
  }, [globalDefault]);

  if (!globalDefault) return null;

  function parseValueText(): unknown {
    return JSON.parse(valueText);
  }

  // Save always updates the Variable's own row. If anything was ever
  // prefilled from it, this first shows what else WOULD change instead of
  // saving outright - editing a Variable shouldn't silently ripple into
  // overrides nobody's reviewed, see GlobalDefault.__doc__.
  async function handleSaveClick() {
    setError(null);
    let value: unknown;
    try {
      value = parseValueText();
    } catch {
      setError("Value must be valid JSON");
      return;
    }
    try {
      const affected = await globalDefaults.impact(globalDefaultId);
      if (affected.length === 0) {
        await saveVariableOnly(value);
        return;
      }
      setPendingValue(value);
      setImpact(affected);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to check impact");
    }
  }

  async function saveVariableOnly(value: unknown) {
    try {
      await globalDefaults.update(globalDefaultId, { code, name, value, description: description || null });
      setImpact(null);
      onChanged();
      showToast("Variable saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Save failed");
    }
  }

  async function handleApplyEverywhere() {
    try {
      await globalDefaults.update(globalDefaultId, { code, name, value: pendingValue, description: description || null });
      const result = await globalDefaults.apply(globalDefaultId, pendingValue);
      setImpact(null);
      onChanged();
      const skipped = result.skipped_locked_config_value_ids.length;
      showToast(
        `Variable saved. Updated ${result.updated_config_value_ids.length} override(s)` +
          (skipped > 0 ? `, skipped ${skipped} locked (unlock to apply).` : "."),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Apply failed");
    }
  }

  async function handleDelete() {
    if (!window.confirm("Delete this variable?")) return;
    try {
      await globalDefaults.remove(globalDefaultId);
      onChanged();
      onDeleted();
      showToast("Variable deleted.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delete failed");
    }
  }

  return (
    <div>
      <h2>Variable</h2>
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
      {impact && (
        <div style={{ border: "1px solid #ddd", borderRadius: 6, padding: "0.75rem", marginTop: "0.75rem", maxWidth: 700 }}>
          <strong>
            {impact.length} override{impact.length === 1 ? "" : "s"} were prefilled from this Variable:
          </strong>
          <table style={{ width: "100%", borderCollapse: "collapse", marginTop: "0.5rem" }}>
            <thead>
              <tr>
                <th style={thStyle}>Setting</th>
                <th style={thStyle}>Scope</th>
                <th style={thStyle}>Current value</th>
                <th style={thStyle}>Status</th>
              </tr>
            </thead>
            <tbody>
              {impact.map((item) => (
                <tr key={item.config_value_id}>
                  <td style={tdStyle}>{item.setting_key}</td>
                  <td style={tdStyle}>{rawScopeSummary(item)}</td>
                  <td style={tdStyle}>
                    <pre style={jsonPreStyle}>{prettyJson(item.current_value)}</pre>
                  </td>
                  <td style={tdStyle}>
                    {item.is_locked ? (
                      <span style={{ color: "#999" }}>locked - will be skipped</span>
                    ) : (
                      <span style={{ color: "#166534" }}>will update to the new value</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p style={{ color: "#666", fontSize: "0.85rem", marginTop: "0.5rem" }}>
            An override typed independently (never prefilled from this Variable) never shows up here and is never touched.
          </p>
          <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
            <button onClick={handleApplyEverywhere}>Save &amp; apply to unlocked overrides</button>
            <button onClick={() => saveVariableOnly(pendingValue)}>Only update the Variable</button>
            <button onClick={() => setImpact(null)}>Cancel</button>
          </div>
        </div>
      )}
      {canEdit && !impact && (
        <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem" }}>
          <button onClick={handleSaveClick}>Save</button>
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
    <div>
      <UseCaseForm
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
      <UseCaseApprovedDesignsManager usecaseId={usecaseId} productId={usecase.product_id} canEdit={canEdit} />
    </div>
  );
}

function UseCaseApprovedDesignsManager({
  usecaseId,
  productId,
  canEdit,
}: {
  usecaseId: number;
  productId: number | null;
  canEdit: boolean;
}) {
  const [designs, setDesigns] = useState<SiteApprovedDesign[]>([]);
  const [siteList, setSiteList] = useState<Site[]>([]);
  const [versionList, setVersionList] = useState<ProductVersion[]>([]);
  const [siteId, setSiteId] = useState("");
  const [versionId, setVersionId] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  function reload() {
    siteApprovedDesigns.listByUsecase(usecaseId).then(setDesigns).catch(() => setDesigns([]));
  }

  useEffect(() => {
    reload();
    siteListAcrossRegions().then(setSiteList).catch(() => setSiteList([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usecaseId]);

  useEffect(() => {
    if (!productId) {
      setVersionList([]);
      return;
    }
    productVersions.listByProduct(productId).then(setVersionList).catch(() => setVersionList([]));
  }, [productId]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await siteApprovedDesigns.createForUsecase(usecaseId, {
        site_id: Number(siteId),
        product_version_id: Number(versionId),
        notes: notes || null,
      });
      setSiteId("");
      setVersionId("");
      setNotes("");
      reload();
      showToast("Approved design added.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Add failed");
    }
  }

  async function handleRemove(id: number) {
    await siteApprovedDesigns.remove(id);
    reload();
    showToast("Approved design removed.");
  }

  return (
    <div style={{ marginTop: "1.5rem" }}>
      <h3>Approved Designs</h3>
      <p style={{ color: "#666", fontSize: "0.85rem" }}>
        Which Sites have this Pattern approved, and at which Version - the reciprocal view to the one on each Site's
        own detail page. No row for a Site means this Pattern isn't approved there yet (deny-by-default).
      </p>
      {!productId && <p style={{ color: "#b45309" }}>Assign a Product to this Pattern above before adding approved designs.</p>}
      {designs.length === 0 && <p style={{ color: "#999" }}>No approved designs yet.</p>}
      {designs.length > 0 && (
        <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "0.75rem" }}>
          <thead>
            <tr>
              {["Site", "Version", "Notes", ""].map((h) => (
                <th key={h} style={{ textAlign: "left", borderBottom: "2px solid #ddd", padding: "0.3rem" }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {designs.map((d) => {
              const site = siteList.find((s) => s.id === d.site_id);
              const version = versionList.find((v) => v.id === d.product_version_id);
              return (
                <tr key={d.id}>
                  <td style={{ borderBottom: "1px solid #eee", padding: "0.3rem" }}>
                    {site ? `[${site.site_number}] ${site.code}` : d.site_id}
                  </td>
                  <td style={{ borderBottom: "1px solid #eee", padding: "0.3rem" }}>{version?.version ?? d.product_version_id}</td>
                  <td style={{ borderBottom: "1px solid #eee", padding: "0.3rem" }}>{d.notes ?? ""}</td>
                  <td style={{ borderBottom: "1px solid #eee", padding: "0.3rem" }}>
                    {canEdit && (
                      <button onClick={() => handleRemove(d.id)} style={{ color: "crimson" }}>
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {canEdit && productId && (
        <form onSubmit={handleAdd} style={{ display: "flex", gap: "0.5rem", alignItems: "flex-end", flexWrap: "wrap", maxWidth: 700 }}>
          <label>
            Site
            <select value={siteId} onChange={(e) => setSiteId(e.target.value)} required style={inputStyle}>
              <option value="">(select)</option>
              {siteList.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.site_number}] {s.code}
                </option>
              ))}
            </select>
          </label>
          <label>
            Version
            <select value={versionId} onChange={(e) => setVersionId(e.target.value)} required style={inputStyle}>
              <option value="">(select)</option>
              {versionList.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.version}
                </option>
              ))}
            </select>
          </label>
          <label>
            Notes (why)
            <input value={notes} onChange={(e) => setNotes(e.target.value)} style={inputStyle} placeholder="e.g. limited DC space" />
          </label>
          <button type="submit">+ Approve</button>
        </form>
      )}
      {error && <p style={{ color: "crimson" }}>{error}</p>}
    </div>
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
  const [editingVersion, setEditingVersion] = useState<Record<number, boolean>>({});
  const [versionDrafts, setVersionDrafts] = useState<Record<number, { version: string; spec_content: string }>>({});
  const { showToast } = useToast();

  async function refreshVersions() {
    const list = await productVersions.listByProduct(productId);
    setVersions(list);
  }

  useEffect(() => {
    refreshVersions().catch(() => setVersions([]));
  }, [productId]);

  function toggleEditVersion(v: ProductVersion) {
    setEditingVersion((prev) => ({ ...prev, [v.id]: !prev[v.id] }));
    setVersionDrafts((prev) => (prev[v.id] ? prev : { ...prev, [v.id]: { version: v.version, spec_content: v.spec_content } }));
  }

  async function handleSaveVersion(versionId: number) {
    const draft = versionDrafts[versionId];
    if (!draft) return;
    try {
      await productVersions.update(versionId, draft);
      await refreshVersions();
      setEditingVersion((prev) => ({ ...prev, [versionId]: false }));
      showToast("Product version saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Save failed");
    }
  }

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
                      <button onClick={() => toggleEditVersion(v)} style={{ fontSize: "0.8rem" }}>
                        {editingVersion[v.id] ? "Cancel edit" : "Edit"}
                      </button>
                    )}
                    {canEdit && (
                      <button onClick={() => handleDeleteVersion(v.id)} style={{ color: "crimson", fontSize: "0.8rem" }}>
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                {canEdit && editingVersion[v.id] && versionDrafts[v.id] && (
                  <div style={{ marginTop: "0.4rem", display: "flex", flexDirection: "column", gap: "0.4rem", maxWidth: 520 }}>
                    <label style={{ fontSize: "0.8rem" }}>
                      Version
                      <input
                        value={versionDrafts[v.id].version}
                        onChange={(e) =>
                          setVersionDrafts((prev) => ({ ...prev, [v.id]: { ...prev[v.id], version: e.target.value } }))
                        }
                        style={{ ...inputStyle, fontFamily: "monospace" }}
                      />
                    </label>
                    <label style={{ fontSize: "0.8rem" }}>
                      Swagger/OpenAPI spec (YAML or JSON)
                      <textarea
                        value={versionDrafts[v.id].spec_content}
                        onChange={(e) =>
                          setVersionDrafts((prev) => ({ ...prev, [v.id]: { ...prev[v.id], spec_content: e.target.value } }))
                        }
                        rows={10}
                        style={{ ...inputStyle, fontFamily: "monospace", fontSize: "0.8rem", resize: "vertical" }}
                      />
                    </label>
                    <div>
                      <button onClick={() => handleSaveVersion(v.id)} style={{ fontSize: "0.8rem" }}>
                        Save
                      </button>
                    </div>
                  </div>
                )}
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
const thStyle: React.CSSProperties = { textAlign: "left", borderBottom: "2px solid #ddd", padding: "0.4rem", fontSize: "0.85rem" };
const tdStyle: React.CSSProperties = { borderBottom: "1px solid #eee", padding: "0.4rem", fontSize: "0.85rem", verticalAlign: "top" };
const jsonPreStyle: React.CSSProperties = { margin: 0, fontFamily: "monospace", fontSize: "0.8rem", whiteSpace: "pre-wrap", wordBreak: "break-word" };

// Raw scope summary for the Variable impact preview - no name lookups
// (region/site/etc. names) since this component doesn't load those
// catalogs; just shows which scope dimensions are set and their raw ids.
// Good enough to recognize "yes that's the EMEA one", not meant to match
// LayersPanel's fuller scopeSummary() exactly.
function rawScopeSummary(item: VariableImpactItem): string {
  const parts: string[] = [];
  if (item.region_id) parts.push(`region_id=${item.region_id}`);
  if (item.site_id) parts.push(`site_id=${item.site_id}`);
  if (item.business_unit_id) parts.push(`business_unit_id=${item.business_unit_id}`);
  if (item.usecase_id) parts.push(`usecase_id=${item.usecase_id}`);
  if (item.product_version_id) parts.push(`product_version_id=${item.product_version_id}`);
  if (item.environment_id) parts.push(`environment_id=${item.environment_id}`);
  if (item.namespace_type) parts.push(`namespace_type=${item.namespace_type}`);
  return parts.length ? parts.join(", ") : "Global Default";
}

function useLoaded<T>(loader: () => Promise<T | undefined>, deps: unknown[]): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined);
  useEffect(() => {
    setValue(undefined);
    loader().then(setValue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}
