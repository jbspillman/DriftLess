from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import get_current_user
from app.models.config_setting import ConfigSetting
from app.models.config_value import ConfigValue
from app.models.namespace import NamespaceType
from app.models.user import User
from app.schemas.resolve import ResolvedSettingRead
from app.services.resolution import ScopeTarget, render_template, resolve_setting

router = APIRouter(prefix="/api/resolve", tags=["resolve"])

# Query params that are scope dimensions, not template placeholders - every
# other query param on a resolve request is treated as a placeholder value.
# This is deliberately open-ended: Engineering can invent new placeholder
# names at any time (documented in the Placeholders catalog) without any
# backend code change, since there's no longer a fixed enumerated list.
_SCOPE_PARAM_NAMES = frozenset(
    {
        "setting_id",
        "product_id",
        "region_id",
        "site_id",
        "business_unit_id",
        "usecase_id",
        "product_version_id",
        "environment_id",
        "namespace_type",
    }
)


def _extract_placeholders(request: Request) -> dict[str, str]:
    return {key: value for key, value in request.query_params.items() if key not in _SCOPE_PARAM_NAMES and value != ""}


def _render_for_setting(setting: ConfigSetting, value: Any, placeholders: dict[str, str]) -> dict[str, Any]:
    # set_placeholders carries "value" at its real resolved type (bool/int/
    # dict/...), not coerced to str - render_template needs that to render a
    # bool correctly in both a CLI flag (lowercase) and a JSON body (a real
    # boolean, not a quoted string).
    # Unsupplied placeholders render as literal `{name}` text (see
    # render_template/_LiteralOnMissing) rather than failing - so a CLI/API
    # command still renders with whatever identifiers are known, and the
    # rest still shown as a template. render_error is reserved for a
    # genuinely malformed template (e.g. an unmatched brace), not a missing
    # placeholder - that's expected and common, not an error.
    set_placeholders = {**placeholders, "value": value}
    try:
        return {
            "api_get": render_template(setting.api_get_template, placeholders),
            "api_set": render_template(setting.api_set_template, set_placeholders),
            "cli_get": render_template(setting.cli_get_template, placeholders),
            "cli_set": render_template(setting.cli_set_template, set_placeholders),
            "render_error": None,
        }
    except (ValueError, IndexError) as exc:
        return {
            "api_get": None,
            "api_set": None,
            "cli_get": None,
            "cli_set": None,
            "render_error": f"Malformed template for setting '{setting.key}': {exc}",
        }


def _is_applicable(setting: ConfigSetting, target_version_id: int | None, target_namespace_type: str | None) -> bool:
    # No specific version/namespace-type targeted - can't judge either way, so don't block.
    if target_version_id is not None and target_version_id not in setting.effective_applicable_version_ids:
        return False
    if target_namespace_type is not None and target_namespace_type not in setting.effective_applicable_namespace_types:
        return False
    return True


def _resolve_item(db: Session, setting: ConfigSetting, target: ScopeTarget, placeholders: dict[str, str]) -> dict:
    resolved = resolve_setting(db, setting.id, target)
    value = resolved.config_value.value if resolved else None
    matched_scope = None
    if resolved:
        cv: ConfigValue = resolved.config_value
        matched_scope = {
            "config_value_id": cv.id,
            "region_id": cv.region_id,
            "site_id": cv.site_id,
            "business_unit_id": cv.business_unit_id,
            "usecase_id": cv.usecase_id,
            "product_version_id": cv.product_version_id,
            "environment_id": cv.environment_id,
            "namespace_type": cv.namespace_type,
            "score": resolved.score,
        }
    return {
        "setting_id": setting.id,
        "setting_key": setting.key,
        "resource_level": setting.resource_level,
        "value": value,
        "matched_scope": matched_scope,
        "applicable": _is_applicable(setting, target.product_version_id, target.namespace_type),
        **_render_for_setting(setting, value, placeholders),
    }


@router.get("", response_model=ResolvedSettingRead)
def resolve_single(
    request: Request,
    setting_id: int = Query(...),
    region_id: int | None = Query(default=None),
    site_id: int | None = Query(default=None),
    business_unit_id: int | None = Query(default=None),
    usecase_id: int | None = Query(default=None),
    product_version_id: int | None = Query(default=None),
    environment_id: int | None = Query(default=None),
    namespace_type: NamespaceType | None = Query(default=None),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> dict:
    setting = db.get(ConfigSetting, setting_id)
    if setting is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Config setting not found")

    target = ScopeTarget(
        region_id=region_id,
        site_id=site_id,
        business_unit_id=business_unit_id,
        usecase_id=usecase_id,
        product_version_id=product_version_id,
        environment_id=environment_id,
        namespace_type=namespace_type.value if namespace_type else None,
    )
    return _resolve_item(db, setting, target, _extract_placeholders(request))


@router.get("/bulk", response_model=list[ResolvedSettingRead])
def resolve_bulk(
    request: Request,
    product_id: int = Query(...),
    region_id: int | None = Query(default=None),
    site_id: int | None = Query(default=None),
    business_unit_id: int | None = Query(default=None),
    usecase_id: int | None = Query(default=None),
    product_version_id: int | None = Query(default=None),
    environment_id: int | None = Query(default=None),
    namespace_type: NamespaceType | None = Query(default=None),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> list[dict]:
    settings = list(db.scalars(select(ConfigSetting).where(ConfigSetting.product_id == product_id)).all())
    target = ScopeTarget(
        region_id=region_id,
        site_id=site_id,
        business_unit_id=business_unit_id,
        usecase_id=usecase_id,
        product_version_id=product_version_id,
        environment_id=environment_id,
        namespace_type=namespace_type.value if namespace_type else None,
    )
    placeholders = _extract_placeholders(request)
    return [_resolve_item(db, setting, target, placeholders) for setting in settings]
