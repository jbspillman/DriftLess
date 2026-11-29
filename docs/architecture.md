# DriftLess Architecture

## Scope

- **File Engineering** authors and owns the standards (the layered policy tree).
- **End users / automation** query DriftLess to know what to build, and get back the exact API call or CLI command to do it.
- **SRE / Risk** own live drift detection, monitoring, and remediation tracking — they pull the "expected standard" from DriftLess and compare it against reality themselves.
- DriftLess **never** connects to a live ONTAP/OneFS cluster, scans for drift, or tracks remediation. It is a source-of-truth + payload generator only.

## Stack

- Backend: FastAPI, SQLAlchemy, Alembic, SQLite (dev; swappable to Postgres/MySQL via `DRIFTLESS_DATABASE_URL`)
- Frontend: React + TypeScript (Vite)
- Auth: local-account login; an admin-username allowlist (`DRIFTLESS_ADMIN_USERNAMES`) grants write access, everyone else is read-only
- Audit: structured events emitted to a syslog server (`DRIFTLESS_SYSLOG_HOST` / `DRIFTLESS_SYSLOG_PORT`) on every write

## Domain model

Independent scope-dimension catalogs:
- **Region** (NAMR, SAMR, EMEA, APAC, SWISS, LATAM, CARD_SVCS, ...)
- **Site** — belongs to a Region
- **UseCase/Pattern** (UserFile, AppFile, AppLite, Vault, ...) — global catalog, not nested under Region/Site
- **Product** (NetApp ONTAP, Dell OneFS) → **ProductVersion**
- **Environment** (PRD, UAT)

**ConfigSetting** — the catalog of what can be configured, scoped to exactly one Product:
- `key`, `display_name`, `description`, `data_type`
- `resource_level` — which physical/logical object the setting targets: `cluster` / `namespace` / `storage_pool` / `path` / `share_export`. ("Namespace" is this org's unifying term for a NetApp SVM or Dell OneFS Access Zone.) This determines which placeholders a setting's templates need filled in.
- `api_get_template` / `api_set_template` (method + path + body, with placeholders like `{file_cluster}`, `{file_namespace}`, `{file_storage_pool}`, `{file_path}`, `{file_share_export_name}`)
- `cli_get_template` / `cli_set_template`
- `has_api` — derived flag so CLI-only settings can be filtered
- `external_control_policy_id`, `external_config_setting_id` — opaque refs from an external compliance system

Explicitly **not** supported: matching/overriding based on parsing or pattern-matching the actual Namespace *name* (e.g. regex on name suffixes). That was considered and rejected — naming conventions are fragile and already a separate, evolving problem outside DriftLess. If a true exception is ever needed, the escape hatch is an explicit override tied to one literal, named instance — never a pattern.

**FileCluster** — a real (or planned) cluster, belongs to a Site: `name`, `site_id`, `product_version_id`, `environment_id`.

**Namespace** — a NetApp SVM / OneFS Access Zone, belongs to a FileCluster: `name`, `type` (`admin` | `data`), `usecase_id` (nullable — Admin namespaces often won't have one; Data namespaces are usually planned per UseCase up front, though more get added later as needed). Admin namespaces carry cluster-wide settings (base/global, sometimes region/site/usecase-specific too); Data namespaces are the customer-facing NFS/SMB access points. Both are independently layerable.

**ConfigValue** — the layered assignment (the actual policy):
- FK to `ConfigSetting`
- Nullable scope FKs: `region_id`, `site_id`, `usecase_id`, `product_version_id`, `environment_id` (null = wildcard at that dimension)
- `namespace_type` (`admin` | `data`, nullable) — not a FK, a classification filter, same null-is-wildcard semantics as the others
- `value` (validated against the setting's `data_type`)
- `created_by` / `created_at` / `updated_by` / `updated_at`

### Resolution algorithm

Given a target scope and a setting: collect every `ConfigValue` for that setting whose non-null dimensions all match the target. Among matches, the most specific wins via a weighted score:

```
Environment       1000
ProductVersion      100
NamespaceType        20
UseCase              10
Site                  5
Region                1
```

Sum the weights of the dimensions that are non-null *and* matched; highest score wins. All-null is the global default (score 0). These weights are a starting point, not fixed — expect to tune once real settings/overrides exist.

## API (sketch)

- `GET /api/resolve?setting_key=...&region=...&site=...&usecase=...&product_version=...&environment=...` → resolved value + matching rule + rendered API call + rendered CLI command
- `GET /api/resolve/bulk?region=...&site=...&usecase=...&product_version=...&environment=...` → full resolved config set for a scope (the primary "what should this cluster look like" endpoint)
- CRUD routers per catalog table — reads open to any authenticated user, writes gated to the admin allowlist
- `POST /api/auth/login` — session-based auth

## Frontend

Left pane: drill-down tree (Region → Site → UseCase → Product/Version → Environment, plus a Settings catalog browser). Right pane: resolved view + edit form, edit controls hidden for non-admins. Login screen gates the app.

## Build phases

0. Scaffold (this commit) — FastAPI + SQLite/SQLAlchemy/Alembic, health check; Vite/React skeleton; repo structure.
1. Catalog CRUD + seed data matching `_ideas.txt` examples.
2. ConfigSetting catalog (templates, external IDs, `has_api`).
3. ConfigValue + resolution engine (highest-risk piece — needs solid unit tests).
4. Auth (local accounts, admin allowlist enforcement).
5. Audit (syslog event emission on writes).
6. Frontend (tree nav, edit panel, login, read-only gating).
7. Polish (JSON export, docs, GitHub).
