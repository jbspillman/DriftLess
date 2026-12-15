"""site number

Revision ID: a1b2c3d4e5f6
Revises: e0f1a2b3c4d5
Create Date: 2026-12-14 16:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, Sequence[str], None] = 'e0f1a2b3c4d5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    with op.batch_alter_table('sites', schema=None) as batch_op:
        batch_op.add_column(sa.Column('site_number', sa.String(length=16), nullable=False))
        batch_op.create_unique_constraint('uq_site_site_number', ['site_number'])


def downgrade() -> None:
    """Downgrade schema."""
    with op.batch_alter_table('sites', schema=None) as batch_op:
        batch_op.drop_constraint('uq_site_site_number', type_='unique')
        batch_op.drop_column('site_number')
