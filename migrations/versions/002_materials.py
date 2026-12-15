"""Project-scoped material library.

Revision ID: 002_materials
Revises: 001_initial
"""
from alembic import op
from backend.db import Material

revision = "002_materials"
down_revision = "001_initial"
branch_labels = None
depends_on = None


def upgrade():
    Material.__table__.create(bind=op.get_bind(), checkfirst=True)


def downgrade():
    Material.__table__.drop(bind=op.get_bind(), checkfirst=True)
