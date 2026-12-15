"""Initial local metadata schema.

Revision ID: 001_initial
Revises:
"""
from alembic import op
from backend.db import Base

revision = "001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    Base.metadata.create_all(bind=op.get_bind())


def downgrade():
    Base.metadata.drop_all(bind=op.get_bind())
