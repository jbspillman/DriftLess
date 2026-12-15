"""usecase applicable regions and site approved designs

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
Create Date: 2026-12-14 17:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b2c3d4e5f6a7'
down_revision: Union[str, Sequence[str], None] = 'a1b2c3d4e5f6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'usecase_applicable_regions',
        sa.Column('usecase_id', sa.Integer(), sa.ForeignKey('usecases.id'), primary_key=True),
        sa.Column('region_id', sa.Integer(), sa.ForeignKey('regions.id'), primary_key=True),
    )
    op.create_table(
        'site_approved_designs',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('site_id', sa.Integer(), sa.ForeignKey('sites.id'), nullable=False),
        sa.Column('usecase_id', sa.Integer(), sa.ForeignKey('usecases.id'), nullable=False),
        sa.Column('product_version_id', sa.Integer(), sa.ForeignKey('product_versions.id'), nullable=False),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.UniqueConstraint('site_id', 'usecase_id', 'product_version_id', name='uq_site_usecase_version'),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table('site_approved_designs')
    op.drop_table('usecase_applicable_regions')
