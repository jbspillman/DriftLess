"""usecase product_id

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-12-14 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c3d4e5f6a7b8'
down_revision: Union[str, Sequence[str], None] = 'b2c3d4e5f6a7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema.

    `code` was globally unique before this; it's now unique per-product
    instead (same convention as ProductVersion.version). SQLite's original
    `UNIQUE (code)` was declared inline with no name, so Alembic's batch
    `drop_constraint` can't target it directly - rebuild the table instead,
    which is safe here since SQLite never enforces the FK constraints that
    reference usecases.id (confirmed: no PRAGMA foreign_keys=ON anywhere in
    this app) and every id is preserved by the INSERT...SELECT below.
    """
    op.rename_table('usecases', 'usecases_old')
    op.create_table(
        'usecases',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('product_id', sa.Integer(), sa.ForeignKey('products.id'), nullable=True),
        sa.Column('code', sa.String(length=32), nullable=False),
        sa.Column('name', sa.String(length=128), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('product_id', 'code', name='uq_usecase_product_code'),
    )
    op.execute("INSERT INTO usecases (id, code, name) SELECT id, code, name FROM usecases_old")
    op.drop_table('usecases_old')


def downgrade() -> None:
    """Downgrade schema."""
    op.rename_table('usecases', 'usecases_new')
    op.create_table(
        'usecases',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('code', sa.String(length=32), nullable=False),
        sa.Column('name', sa.String(length=128), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('code'),
    )
    op.execute("INSERT INTO usecases (id, code, name) SELECT id, code, name FROM usecases_new")
    op.drop_table('usecases_new')
