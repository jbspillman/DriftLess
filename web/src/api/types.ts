export type Region = { id: number; code: string; name: string };
export type Site = { id: number; region_id: number; code: string; name: string };
export type UseCase = { id: number; code: string; name: string };
export type Environment = { id: number; code: string; name: string };
export type Product = { id: number; code: string; name: string };
export type ProductVersion = { id: number; product_id: number; version: string };

export type FileCluster = { id: number; name: string; site_id: number; product_version_id: number; environment_id: number };

export type NamespaceType = "admin" | "data";
export type Namespace = { id: number; cluster_id: number; name: string; type: NamespaceType; usecase_id: number | null };

export type ResourceLevel = "cluster" | "namespace" | "storage_pool" | "path" | "share_export";
export type DataType = "bool" | "int" | "string" | "enum" | "json";

export type ApiTemplate = { method: string; path: string; body?: unknown };

export type ConfigSetting = {
  id: number;
  product_id: number;
  key: string;
  display_name: string;
  description: string | null;
  data_type: DataType;
  resource_level: ResourceLevel;
  api_get_template: ApiTemplate | null;
  api_set_template: ApiTemplate | null;
  cli_get_template: string | null;
  cli_set_template: string | null;
  external_control_policy_id: string | null;
  external_config_setting_id: string | null;
  has_api: boolean;
  // Empty = defaults to the latest version of this setting's product.
  applicable_version_ids: number[];
  effective_applicable_version_ids: number[];
};

export type ConfigValue = {
  id: number;
  setting_id: number;
  region_id: number | null;
  site_id: number | null;
  usecase_id: number | null;
  product_version_id: number | null;
  environment_id: number | null;
  namespace_type: NamespaceType | null;
  value: unknown;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_by: string | null;
  updated_at: string | null;
};

export type MatchedScope = {
  region_id: number | null;
  site_id: number | null;
  usecase_id: number | null;
  product_version_id: number | null;
  environment_id: number | null;
  namespace_type: NamespaceType | null;
  score: number;
};

export type ResolvedSetting = {
  setting_key: string;
  resource_level: ResourceLevel;
  value: unknown;
  matched_scope: MatchedScope | null;
  applicable: boolean;
  api_get: ApiTemplate | null;
  api_set: ApiTemplate | null;
  cli_get: string | null;
  cli_set: string | null;
  render_error: string | null;
};

export type CurrentUser = { id: number; username: string; is_admin: boolean };

export type AdminUser = {
  id: number;
  username: string;
  is_admin: boolean;
  is_admin_effective: boolean;
  is_admin_via_allowlist: boolean;
  created_at: string;
};

export type SystemSettings = { syslog_host: string; syslog_port: number };
