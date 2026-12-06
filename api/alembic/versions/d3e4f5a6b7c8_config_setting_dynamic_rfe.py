"""config setting dynamic value flag and vendor rfe tracking

Revision ID: d3e4f5a6b7c8
Revises: c2d3e4f5a6b7
Create Date: 2026-12-05 00:00:02.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd3e4f5a6b7c8'
down_revision: Union[str, Sequence[str], None] = 'c2d3e4f5a6b7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('config_settings', sa.Column('is_dynamic_value', sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column('config_settings', sa.Column('vendor_rfe_reference', sa.String(length=128), nullable=True))
    op.add_column('config_settings', sa.Column('vendor_rfe_expected_date', sa.Date(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('config_settings', 'vendor_rfe_expected_date')
    op.drop_column('config_settings', 'vendor_rfe_reference')
    op.drop_column('config_settings', 'is_dynamic_value')
