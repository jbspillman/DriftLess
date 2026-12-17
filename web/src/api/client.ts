import type {
  AdminUser,
  BusinessUnit,
  ConfigSetting,
  ConfigValue,
  ConfigValueHistoryEntry,
  CurrentUser,
  Environment,
  FileCluster,
  GlobalDefault,
  Namespace,
  NamespaceType,
  PlaceholderDoc,
  Product,
  ProductVersion,
  Region,
  ResolvedSetting,
  Site,
  SiteApprovedDesign,
  SystemSettings,
  UseCase,
  VariableApplyResult,
  VariableImpactItem,
} from "./types";

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:8000";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
  });
  if (!res.ok) {
    let detail: string = res.statusText;
    try {
      const body = await res.json();
      // FastAPI's own validation errors (422) shape detail as a list of
      // {loc, msg, type} objects, not a plain string - without this, a
      // non-string detail got passed straight into Error's message, which
      // JS silently stringifies via ToString (giving the useless literal
      // "[object Object]" for an object/single-element array) instead of
      // throwing, so the real validation reason was lost.
      if (Array.isArray(body.detail)) {
        detail = body.detail.map((e: { loc?: unknown[]; msg?: string }) => `${(e.loc ?? []).join(".")}: ${e.msg ?? e}`).join("; ");
      } else if (typeof body.detail === "string") {
        detail = body.detail;
      } else if (body.detail) {
        detail = JSON.stringify(body.detail);
      }
    } catch {
      // response body wasn't JSON - keep statusText
    }
    throw new ApiError(res.status, detail);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const get = <T>(path: string) => request<T>(path);
const post = <T>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) });
const put = <T>(path: string, body: unknown) => request<T>(path, { method: "PUT", body: JSON.stringify(body) });
const del = (path: string) => request<void>(path, { method: "DELETE" });

export const auth = {
  me: () => get<CurrentUser>("/api/auth/me"),
  login: (username: string, password: string) => post<CurrentUser>("/api/auth/login", { username, password }),
  register: (username: string, password: string) => post<CurrentUser>("/api/auth/register", { username, password }),
  logout: () => post<void>("/api/auth/logout", {}),
  changePassword: (currentPassword: string, newPassword: string) =>
    post<void>("/api/auth/change-password", { current_password: currentPassword, new_password: newPassword }),
};

export const regions = {
  list: () => get<Region[]>("/api/regions"),
  create: (data: { code: string; name: string }) => post<Region>("/api/regions", data),
  update: (id: number, data: Partial<{ code: string; name: string }>) => put<Region>(`/api/regions/${id}`, data),
  remove: (id: number) => del(`/api/regions/${id}`),
};

export const sites = {
  listByRegion: (regionId: number) => get<Site[]>(`/api/regions/${regionId}/sites`),
  create: (regionId: number, data: { code: string; name: string; site_number: string }) =>
    post<Site>(`/api/regions/${regionId}/sites`, data),
  update: (id: number, data: Partial<{ code: string; name: string; site_number: string }>) => put<Site>(`/api/sites/${id}`, data),
  remove: (id: number) => del(`/api/sites/${id}`),
};

export const siteApprovedDesigns = {
  listBySite: (siteId: number, usecaseId?: number) => {
    const qs = usecaseId !== undefined ? `?usecase_id=${usecaseId}` : "";
    return get<SiteApprovedDesign[]>(`/api/sites/${siteId}/approved-designs${qs}`);
  },
  create: (siteId: number, data: { usecase_id: number; product_version_id: number; notes?: string | null }) =>
    post<SiteApprovedDesign>(`/api/sites/${siteId}/approved-designs`, data),
  listByUsecase: (usecaseId: number) => get<SiteApprovedDesign[]>(`/api/usecases/${usecaseId}/approved-designs`),
  createForUsecase: (usecaseId: number, data: { site_id: number; product_version_id: number; notes?: string | null }) =>
    post<SiteApprovedDesign>(`/api/usecases/${usecaseId}/approved-designs`, data),
  remove: (id: number) => del(`/api/site-approved-designs/${id}`),
};

export const businessUnits = {
  list: () => get<BusinessUnit[]>("/api/business-units"),
  create: (data: { code: string; name: string }) => post<BusinessUnit>("/api/business-units", data),
  update: (id: number, data: Partial<{ code: string; name: string }>) =>
    put<BusinessUnit>(`/api/business-units/${id}`, data),
  remove: (id: number) => del(`/api/business-units/${id}`),
};

export const globalDefaults = {
  list: () => get<GlobalDefault[]>("/api/global-defaults"),
  create: (data: { code: string; name: string; value: unknown; description?: string | null }) =>
    post<GlobalDefault>("/api/global-defaults", data),
  update: (id: number, data: Partial<{ code: string; name: string; value: unknown; description: string | null }>) =>
    put<GlobalDefault>(`/api/global-defaults/${id}`, data),
  remove: (id: number) => del(`/api/global-defaults/${id}`),
  // Every ConfigValue created via "Prefill from Variable" against this one.
  impact: (id: number) => get<VariableImpactItem[]>(`/api/global-defaults/${id}/impact`),
  // Pushes `value` out to every unlocked ConfigValue from impact() above -
  // does NOT itself update the Variable's own row, call update() for that.
  apply: (id: number, value: unknown) => post<VariableApplyResult>(`/api/global-defaults/${id}/apply`, { value }),
};

export const placeholderDocs = {
  list: () => get<PlaceholderDoc[]>("/api/placeholder-docs"),
  create: (data: { code: string; name: string; description?: string | null; how_to_find?: string | null }) =>
    post<PlaceholderDoc>("/api/placeholder-docs", data),
  update: (id: number, data: Partial<{ code: string; name: string; description: string | null; how_to_find: string | null }>) =>
    put<PlaceholderDoc>(`/api/placeholder-docs/${id}`, data),
  remove: (id: number) => del(`/api/placeholder-docs/${id}`),
};

export const usecases = {
  list: (productId?: number) => get<UseCase[]>(`/api/usecases${productId !== undefined ? `?product_id=${productId}` : ""}`),
  create: (data: { product_id: number; code: string; name: string; applicable_region_ids?: number[] }) =>
    post<UseCase>("/api/usecases", data),
  update: (id: number, data: Partial<{ product_id: number; code: string; name: string; applicable_region_ids: number[] }>) =>
    put<UseCase>(`/api/usecases/${id}`, data),
  remove: (id: number) => del(`/api/usecases/${id}`),
};

export const environments = {
  list: () => get<Environment[]>("/api/environments"),
  create: (data: { code: string; name: string }) => post<Environment>("/api/environments", data),
  update: (id: number, data: Partial<{ code: string; name: string }>) =>
    put<Environment>(`/api/environments/${id}`, data),
  remove: (id: number) => del(`/api/environments/${id}`),
};

export const products = {
  list: () => get<Product[]>("/api/products"),
  create: (data: { code: string; name: string }) => post<Product>("/api/products", data),
  update: (id: number, data: Partial<{ code: string; name: string }>) => put<Product>(`/api/products/${id}`, data),
  remove: (id: number) => del(`/api/products/${id}`),
};

export const productVersions = {
  listByProduct: (productId: number) => get<ProductVersion[]>(`/api/products/${productId}/versions`),
  create: (productId: number, data: { version: string; spec_content: string }) =>
    post<ProductVersion>(`/api/products/${productId}/versions`, data),
  update: (id: number, data: Partial<{ version: string; spec_content: string }>) =>
    put<ProductVersion>(`/api/product-versions/${id}`, data),
  remove: (id: number) => del(`/api/product-versions/${id}`),
  copyOverridesTo: (sourceVersionId: number, targetVersionId: number) =>
    post<{ copied: number; skipped: number }>(`/api/product-versions/${sourceVersionId}/copy-overrides-to`, {
      target_version_id: targetVersionId,
    }),
};

export const fileClusters = {
  listBySite: (siteId: number) => get<FileCluster[]>(`/api/sites/${siteId}/clusters`),
  create: (siteId: number, data: { name: string; product_version_id: number; environment_id: number }) =>
    post<FileCluster>(`/api/sites/${siteId}/clusters`, data),
  update: (id: number, data: Partial<{ name: string; product_version_id: number; environment_id: number }>) =>
    put<FileCluster>(`/api/clusters/${id}`, data),
  remove: (id: number) => del(`/api/clusters/${id}`),
};

export const namespaces = {
  listByCluster: (clusterId: number) => get<Namespace[]>(`/api/clusters/${clusterId}/namespaces`),
  create: (clusterId: number, data: { name: string; type: NamespaceType; usecase_id?: number | null; uuid?: string | null }) =>
    post<Namespace>(`/api/clusters/${clusterId}/namespaces`, data),
  update: (id: number, data: Partial<{ name: string; type: NamespaceType; usecase_id: number | null; uuid: string | null }>) =>
    put<Namespace>(`/api/namespaces/${id}`, data),
  remove: (id: number) => del(`/api/namespaces/${id}`),
};

export const configSettings = {
  list: (filters?: { product_id?: number; resource_level?: string; has_api?: boolean }) => {
    const params = new URLSearchParams();
    if (filters?.product_id !== undefined) params.set("product_id", String(filters.product_id));
    if (filters?.resource_level) params.set("resource_level", filters.resource_level);
    if (filters?.has_api !== undefined) params.set("has_api", String(filters.has_api));
    const qs = params.toString();
    return get<ConfigSetting[]>(`/api/settings${qs ? `?${qs}` : ""}`);
  },
  create: (data: Omit<ConfigSetting, "id" | "has_api">) => post<ConfigSetting>("/api/settings", data),
  update: (id: number, data: Partial<Omit<ConfigSetting, "id" | "product_id" | "has_api">>) =>
    put<ConfigSetting>(`/api/settings/${id}`, data),
  remove: (id: number) => del(`/api/settings/${id}`),
  duplicate: (id: number, newKey: string) => post<ConfigSetting>(`/api/settings/${id}/duplicate`, { new_key: newKey }),
};

export const configValues = {
  listBySetting: (settingId: number) => get<ConfigValue[]>(`/api/values?setting_id=${settingId}`),
  create: (data: {
    setting_id: number;
    region_id?: number | null;
    site_id?: number | null;
    business_unit_id?: number | null;
    usecase_id?: number | null;
    product_version_id?: number | null;
    environment_id?: number | null;
    namespace_type?: NamespaceType | null;
    value: unknown;
    notes?: string | null;
    change_request_ref?: string | null;
    source_variable_id?: number | null;
  }) => post<ConfigValue>("/api/values", data),
  update: (
    id: number,
    data: {
      region_id?: number | null;
      site_id?: number | null;
      business_unit_id?: number | null;
      usecase_id?: number | null;
      product_version_id?: number | null;
      environment_id?: number | null;
      namespace_type?: NamespaceType | null;
      value?: unknown;
      notes?: string | null;
      change_request_ref?: string | null;
      source_variable_id?: number | null;
    },
  ) => put<ConfigValue>(`/api/values/${id}`, data),
  remove: (id: number) => del(`/api/values/${id}`),
  lock: (id: number) => post<ConfigValue>(`/api/values/${id}/lock`, {}),
  unlock: (id: number) => post<ConfigValue>(`/api/values/${id}/unlock`, {}),
  history: (id: number) => get<ConfigValueHistoryEntry[]>(`/api/values/${id}/history`),
};

export const resolve = {
  // `placeholders` is an open-ended map, not an enumerated list - any key
  // not recognized as a scope dimension by the backend is treated as a
  // template placeholder value, so new placeholder names (documented in the
  // Placeholders catalog) work without any client or server code change.
  bulk: (
    params: {
      product_id: number;
      region_id?: number;
      site_id?: number;
      business_unit_id?: number;
      usecase_id?: number;
      product_version_id?: number;
      environment_id?: number;
      namespace_type?: NamespaceType;
    },
    placeholders: Record<string, string> = {},
  ) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) qs.set(key, String(value));
    });
    Object.entries(placeholders).forEach(([key, value]) => {
      if (value) qs.set(key, value);
    });
    return get<ResolvedSetting[]>(`/api/resolve/bulk?${qs.toString()}`);
  },
};

export const admin = {
  listUsers: () => get<AdminUser[]>("/api/admin/users"),
  setUserAdmin: (id: number, isAdmin: boolean) => put<AdminUser>(`/api/admin/users/${id}`, { is_admin: isAdmin }),
  getSettings: () => get<SystemSettings>("/api/admin/settings"),
  updateSettings: (data: SystemSettings) => put<SystemSettings>("/api/admin/settings", data),
};
