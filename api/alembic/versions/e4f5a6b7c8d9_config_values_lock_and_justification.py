"""config values lock and justification fields

Revision ID: e4f5a6b7c8d9
Revises: d3e4f5a6b7c8
Create Date: 2026-12-05 00:00:03.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e4f5a6b7c8d9'
down_revision: Union[str, Sequence[str], None] = 'd3e4f5a6b7c8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('config_values', sa.Column('change_request_ref', sa.String(length=128), nullable=True))
    op.add_column('config_values', sa.Column('is_locked', sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column('config_values', sa.Column('locked_by', sa.String(length=128), nullable=True))
    op.add_column('config_values', sa.Column('locked_at', sa.DateTime(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('config_values', 'locked_at')
    op.drop_column('config_values', 'locked_by')
    op.drop_column('config_values', 'is_locked')
    op.drop_column('config_values', 'change_request_ref')
