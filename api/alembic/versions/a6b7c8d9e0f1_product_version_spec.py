"""product version required spec attachment and parsed endpoints

Revision ID: a6b7c8d9e0f1
Revises: f5a6b7c8d9e0
Create Date: 2026-12-05 00:00:05.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a6b7c8d9e0f1'
down_revision: Union[str, Sequence[str], None] = 'f5a6b7c8d9e0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('product_versions', sa.Column('spec_content', sa.Text(), nullable=True))
    # Backfill any pre-existing rows (created before this requirement
    # existed) with an empty spec before enforcing NOT NULL - new rows
    # created from here on must supply a real one via ProductVersionCreate.
    op.execute("UPDATE product_versions SET spec_content = '' WHERE spec_content IS NULL")
    with op.batch_alter_table('product_versions', schema=None) as batch_op:
        batch_op.alter_column('spec_content', existing_type=sa.Text(), nullable=False)
    op.add_column('product_versions', sa.Column('spec_endpoints', sa.JSON(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('product_versions', 'spec_endpoints')
    op.drop_column('product_versions', 'spec_content')
