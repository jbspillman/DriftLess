from dataclasses import dataclass
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.config_value import ConfigValue

# Higher weight = more specific = wins ties. All-null (global default) scores 0.
# business_unit_id (7) sits between site_id (5) and usecase_id (10): Region <
# Site < Business Unit < Use Case in specificity.
DIMENSION_WEIGHTS: dict[str, int] = {
    "environment_id": 1000,
    "product_version_id": 100,
    "namespace_type": 20,
    "usecase_id": 10,
    "business_unit_id": 7,
    "site_id": 5,
    "region_id": 1,
}


@dataclass(frozen=True)
class ScopeTarget:
    region_id: int | None = None
    site_id: int | None = None
    business_unit_id: int | None = None
    usecase_id: int | None = None
    product_version_id: int | None = None
    environment_id: int | None = None
    namespace_type: str | None = None


@dataclass(frozen=True)
class ResolvedValue:
    config_value: ConfigValue
    score: int


def _matches(config_value: ConfigValue, target: ScopeTarget) -> bool:
    for dimension in DIMENSION_WEIGHTS:
        cv_value = getattr(config_value, dimension)
        if cv_value is not None and cv_value != getattr(target, dimension):
            return False
    return True


def _score(config_value: ConfigValue) -> int:
    return sum(weight for dimension, weight in DIMENSION_WEIGHTS.items() if getattr(config_value, dimension) is not None)


def resolve_setting(db: Session, setting_id: int, target: ScopeTarget) -> ResolvedValue | None:
    candidates = db.scalars(select(ConfigValue).where(ConfigValue.setting_id == setting_id)).all()
    matches = [cv for cv in candidates if _matches(cv, target)]
    if not matches:
        return None
    best = max(matches, key=_score)
    return ResolvedValue(config_value=best, score=_score(best))


class _LiteralOnMissing(dict):
    """A format_map() mapping that leaves unsupplied placeholders as literal
    `{name}` text instead of raising KeyError - lets a CLI/API template render
    with whatever identifiers are known and the rest still shown as a
    template, rather than failing outright when only some are available."""

    def __missing__(self, key: str) -> str:
        return "{" + key + "}"


def render_template(template: Any, placeholders: dict[str, str]) -> Any:
    """Fills {placeholder} slots in a CLI string or an API {method, path, body} dict."""
    if template is None:
        return None
    mapping = _LiteralOnMissing(placeholders)
    if isinstance(template, str):
        return template.format_map(mapping)
    if isinstance(template, dict):
        rendered: dict[str, Any] = {"method": template.get("method"), "path": template.get("path", "").format_map(mapping)}
        if "body" in template and template["body"] is not None:
            rendered["body"] = _render_body(template["body"], mapping)
        return rendered
    return template


def _render_body(body: Any, mapping: dict[str, str]) -> Any:
    if isinstance(body, dict):
        return {key: _render_body(val, mapping) for key, val in body.items()}
    if isinstance(body, list):
        return [_render_body(val, mapping) for val in body]
    if isinstance(body, str):
        return body.format_map(mapping)
    return body
