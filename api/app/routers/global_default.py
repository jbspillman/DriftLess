from app.core.crud import make_crud_router
from app.models.global_default import GlobalDefault
from app.schemas.global_default import GlobalDefaultCreate, GlobalDefaultRead, GlobalDefaultUpdate

router = make_crud_router(
    model=GlobalDefault,
    create_schema=GlobalDefaultCreate,
    update_schema=GlobalDefaultUpdate,
    read_schema=GlobalDefaultRead,
    prefix="/api/global-defaults",
    tag="global-defaults",
)
