from app.core.crud import make_crud_router
from app.models.placeholder_doc import PlaceholderDoc
from app.schemas.placeholder_doc import PlaceholderDocCreate, PlaceholderDocRead, PlaceholderDocUpdate

router = make_crud_router(
    model=PlaceholderDoc,
    create_schema=PlaceholderDocCreate,
    update_schema=PlaceholderDocUpdate,
    read_schema=PlaceholderDocRead,
    prefix="/api/placeholder-docs",
    tag="placeholder-docs",
)
