export type Region = { id: number; code: string; name: string };
export type Site = { id: number; region_id: number; code: string; name: string; site_number: string };
export type BusinessUnit = { id: number; code: string; name: string };
export type GlobalDefault = { id: number; code: string; name: string; value: unknown; description: string | null };
export type PlaceholderDoc = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  how_to_find: string | null;
};
export type UseCase = {
  id: number;
  product_id: number | null;
  code: string;
  name: string;
  applicable_region_ids: number[];
  effective_applicable_region_ids: number[];
};
export type SiteApprovedDesign = { id: number; site_id: number; usecase_id: number; product_version_id: number; notes: string | null };
export type Environment = { id: number; code: string; name: string };
export type Product = { id: number; code: string; name: string };
export type SpecEndpoint = { method: string; path: string; summary: string | null };
export type ProductVersion = {
  id: number;
  product_id: number;
  version: string;
  spec_content: string;
  spec_endpoints: SpecEndpoint[] | null;
};

export type FileCluster = { id: number; name: string; site_id: number; product_version_id: number; environment_id: number };

export type NamespaceType = "admin" | "data";
export type Namespace = {
  id: number;
  cluster_id: number;
  name: string;
  type: NamespaceType;
  usecase_id: number | null;
  uuid: string | null;
};

export type ResourceLevel = "cluster" | "namespace" | "storage_pool" | "path" | "share_export";
export type DataType = "bool" | "int" | "string" | "enum" | "json" | "list";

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
  is_dynamic_value: boolean;
  vendor_rfe_reference: string | null;
  vendor_rfe_expected_date: string | null;
  has_api: boolean;
  // Empty = defaults to the latest version of this setting's product.
  applicable_version_ids: number[];
  effective_applicable_version_ids: number[];
  // Empty = applies to both admin and data namespaces.
  applicable_namespace_types: NamespaceType[];
  effective_applicable_namespace_types: NamespaceType[];
};

export type ConfigValue = {
  id: number;
  setting_id: number;
  region_id: number | null;
  site_id: number | null;
  business_unit_id: number | null;
  usecase_id: number | null;
  product_version_id: number | null;
  environment_id: number | null;
  namespace_type: NamespaceType | null;
  value: unknown;
  notes: string | null;
  change_request_ref: string | null;
  created_by: string;
  created_at: string;
  updated_by: string | null;
  updated_at: string | null;
  is_locked: boolean;
  locked_by: string | null;
  locked_at: string | null;
  // Set when this value was created via "Prefill from Variable" - lets
  // editing that Variable later offer to push the new value out here too.
  source_variable_id: number | null;
};

export type VariableImpactItem = {
  config_value_id: number;
  setting_id: number;
  setting_key: string;
  region_id: number | null;
  site_id: number | null;
  business_unit_id: number | null;
  usecase_id: number | null;
  product_version_id: number | null;
  environment_id: number | null;
  namespace_type: NamespaceType | null;
  current_value: unknown;
  is_locked: boolean;
};

export type VariableApplyResult = {
  updated_config_value_ids: number[];
  skipped_locked_config_value_ids: number[];
};

export type ConfigValueHistoryEntry = {
  id: number;
  config_value_id: number;
  value: unknown;
  notes: string | null;
  change_request_ref: string | null;
  action: string;
  by: string;
  at: string;
};

export type MatchedScope = {
  config_value_id: number;
  region_id: number | null;
  site_id: number | null;
  business_unit_id: number | null;
  usecase_id: number | null;
  product_version_id: number | null;
  environment_id: number | null;
  namespace_type: NamespaceType | null;
  score: number;
  source_variable_code: string | null;
};

export type ResolvedSetting = {
  setting_id: number;
  setting_key: string;
  resource_level: ResourceLevel;
  value: unknown;
  matched_scope: MatchedScope | null;
  applicable: boolean;
  api_get: ApiTemplate | null;
  api_set: ApiTemplate | null;
  cli_get: string | null;
  cli_set: string | null;
  // Populated instead of api_set/cli_set for "list" data_type settings -
  // the set-template rendered once per element, not once for the whole value.
  api_set_each: ApiTemplate[] | null;
  cli_set_each: string[] | null;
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
