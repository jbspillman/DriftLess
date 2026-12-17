"""config value source variable

Revision ID: d1e2f3a4b5c6
Revises: c3d4e5f6a7b8
Create Date: 2026-12-16 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd1e2f3a4b5c6'
down_revision: Union[str, Sequence[str], None] = 'c3d4e5f6a7b8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema.

    Raw ALTER TABLE ADD COLUMN (not op.add_column, not batch_alter_table) -
    two separate pre-existing SQLite/Alembic constraints in this codebase
    made both of the "normal" approaches fail:
      1. batch_alter_table reflects the whole table to rebuild it, which
         chokes on this table's existing stale `FOREIGN KEY(usecase_id)
         REFERENCES "usecases_old" (id)` left over from an earlier batch
         migration (unrelated pre-existing issue - "usecases_old" doesn't
         actually exist).
      2. op.add_column(..., sa.ForeignKey(...)) tries to add the FK as a
         separate ALTER CONSTRAINT step, which SQLite's dialect doesn't
         support at all outside batch mode.
    Plain `ADD COLUMN source_variable_id INTEGER` (no REFERENCES clause)
    sidesteps both. The model still declares the FK at the ORM level
    (ConfigValue.source_variable_id) for relationship/documentation
    purposes; SQLite doesn't enforce FKs by default anyway (no other column
    on this table has an enforced one either, despite several having
    ForeignKey() in the model).
    """
    op.execute('ALTER TABLE config_values ADD COLUMN source_variable_id INTEGER')


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('config_values', 'source_variable_id')
