import json
import logging
import logging.handlers
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import inspect as sa_inspect

from app.core.config import settings

_logger = logging.getLogger("driftless.audit")
_logger.setLevel(logging.INFO)

if not _logger.handlers:
    # Always log locally too, so audit events are visible in dev even
    # without a syslog server reachable.
    _console_handler = logging.StreamHandler()
    _console_handler.setFormatter(logging.Formatter("AUDIT %(message)s"))
    _logger.addHandler(_console_handler)
    try:
        _syslog_handler = logging.handlers.SysLogHandler(address=(settings.syslog_host, settings.syslog_port))
        _logger.addHandler(_syslog_handler)
    except OSError:
        # No syslog server reachable at startup - console logging still works.
        pass


def serialize_model(instance: Any) -> dict[str, Any]:
    """Flat dict of a SQLAlchemy model's own columns (no relationships)."""
    mapper = sa_inspect(instance).mapper
    return {col.key: getattr(instance, col.key) for col in mapper.column_attrs}


def emit_audit_event(
    *,
    action: str,
    entity: str,
    entity_id: Any,
    actor: str,
    before: dict[str, Any] | None = None,
    after: dict[str, Any] | None = None,
) -> None:
    event = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "action": action,
        "entity": entity,
        "entity_id": entity_id,
        "actor": actor,
        "before": before,
        "after": after,
    }
    try:
        _logger.info(json.dumps(event, default=str))
    except Exception:
        # Audit logging must never break the request it's auditing.
        pass
