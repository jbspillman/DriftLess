import type {
  AdminUser,
  ConfigSetting,
  ConfigValue,
  CurrentUser,
  Environment,
  FileCluster,
  Namespace,
  NamespaceType,
  Product,
  ProductVersion,
  Region,
  ResolvedSetting,
  Site,
  SystemSettings,
  UseCase,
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
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = body.detail ?? detail;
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
};

export const regions = {
  list: () => get<Region[]>("/api/regions"),
  create: (data: { code: string; name: string }) => post<Region>("/api/regions", data),
  update: (id: number, data: Partial<{ code: string; name: string }>) => put<Region>(`/api/regions/${id}`, data),
  remove: (id: number) => del(`/api/regions/${id}`),
};

export const sites = {
  listByRegion: (regionId: number) => get<Site[]>(`/api/regions/${regionId}/sites`),
  create: (regionId: number, data: { code: string; name: string }) =>
    post<Site>(`/api/regions/${regionId}/sites`, data),
  update: (id: number, data: Partial<{ code: string; name: string }>) => put<Site>(`/api/sites/${id}`, data),
  remove: (id: number) => del(`/api/sites/${id}`),
};

export const usecases = {
  list: () => get<UseCase[]>("/api/usecases"),
  create: (data: { code: string; name: string }) => post<UseCase>("/api/usecases", data),
  update: (id: number, data: Partial<{ code: string; name: string }>) => put<UseCase>(`/api/usecases/${id}`, data),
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
  create: (productId: number, data: { version: string }) =>
    post<ProductVersion>(`/api/products/${productId}/versions`, data),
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
  create: (clusterId: number, data: { name: string; type: NamespaceType; usecase_id?: number | null }) =>
    post<Namespace>(`/api/clusters/${clusterId}/namespaces`, data),
  update: (id: number, data: Partial<{ name: string; type: NamespaceType; usecase_id: number | null }>) =>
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
};

export const configValues = {
  listBySetting: (settingId: number) => get<ConfigValue[]>(`/api/values?setting_id=${settingId}`),
  create: (data: {
    setting_id: number;
    region_id?: number | null;
    site_id?: number | null;
    usecase_id?: number | null;
    product_version_id?: number | null;
    environment_id?: number | null;
    namespace_type?: NamespaceType | null;
    value: unknown;
    notes?: string | null;
  }) => post<ConfigValue>("/api/values", data),
  remove: (id: number) => del(`/api/values/${id}`),
};

export const resolve = {
  bulk: (params: {
    product_id: number;
    region_id?: number;
    site_id?: number;
    usecase_id?: number;
    product_version_id?: number;
    environment_id?: number;
    namespace_type?: NamespaceType;
    file_cluster?: string;
    file_namespace?: string;
    admin_namespace?: string;
    admin_namespace_uuid?: string;
    data_namespace?: string;
    file_storage_pool?: string;
    file_path?: string;
    file_share_export_name?: string;
  }) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== "") qs.set(key, String(value));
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
