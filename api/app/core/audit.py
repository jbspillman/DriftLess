import json
import logging
import logging.handlers
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import inspect as sa_inspect

from app.core.config import settings
from app.core.db import SessionLocal

_logger = logging.getLogger("driftless.audit")
_logger.setLevel(logging.INFO)

if not _logger.handlers:
    # Always log locally too, so audit events are visible in dev even
    # without a syslog server reachable.
    _console_handler = logging.StreamHandler()
    _console_handler.setFormatter(logging.Formatter("AUDIT %(message)s"))
    _logger.addHandler(_console_handler)


def serialize_model(instance: Any) -> dict[str, Any]:
    """Flat dict of a SQLAlchemy model's own columns (no relationships)."""
    mapper = sa_inspect(instance).mapper
    return {col.key: getattr(instance, col.key) for col in mapper.column_attrs}


def _current_syslog_target() -> tuple[str, int]:
    """Reads the Admin-panel-editable syslog target from the DB, falling
    back to the DRIFTLESS_SYSLOG_HOST/PORT env defaults if nothing has been
    saved there yet. A fresh lookup/handler per call (not cached) so a
    change saved in the Admin panel takes effect immediately, with no
    restart - audit volume here is low enough that this is cheap."""
    from app.models.system_settings import SystemSettings  # local import avoids a circular import at module load

    db = SessionLocal()
    try:
        row = db.get(SystemSettings, 1)
        if row is not None:
            return row.syslog_host, row.syslog_port
    finally:
        db.close()
    return settings.syslog_host, settings.syslog_port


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
    message = json.dumps(event, default=str)
    try:
        _logger.info(message)
    except Exception:
        # Audit logging must never break the request it's auditing.
        pass

    host, port = _current_syslog_target()
    try:
        syslog_handler = logging.handlers.SysLogHandler(address=(host, port))
        record = _logger.makeRecord(_logger.name, logging.INFO, __file__, 0, message, None, None)
        syslog_handler.emit(record)
        syslog_handler.close()
    except Exception:
        pass
