"""config setting applicable namespace types

Revision ID: e0f1a2b3c4d5
Revises: d9e0f1a2b3c4
Create Date: 2026-12-06 01:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e0f1a2b3c4d5'
down_revision: Union[str, Sequence[str], None] = 'd9e0f1a2b3c4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('config_settings', sa.Column('applicable_namespace_types', sa.JSON(), nullable=True))
    # Backfill existing rows to an explicit empty list - ConfigSettingRead
    # always returns a list (never null), matching applicable_version_ids.
    op.execute("UPDATE config_settings SET applicable_namespace_types = '[]' WHERE applicable_namespace_types IS NULL")


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('config_settings', 'applicable_namespace_types')
