"""Idempotent seed data matching the examples in _ideas.txt.

Run with: ../.venv/Scripts/python.exe scripts/seed.py
"""

from app.core.db import SessionLocal
from app.models.catalog import Environment, Product, ProductVersion, Region, UseCase

REGIONS = [
    ("NAMR", "North America"),
    ("SAMR", "South America"),
    ("EMEA", "Europe, Middle East & Africa"),
    ("APAC", "Asia Pacific"),
    ("SWISS", "Switzerland"),
    ("LATAM", "Latin America"),
    ("CARD_SVCS", "Card Services"),
]

USE_CASES = [
    ("UserFile", "User File Services"),
    ("AppFile", "Application File Services"),
    ("AppLite", "Lightweight Application File Services"),
    ("Vault", "Vault / Archive"),
]

ENVIRONMENTS = [
    ("PRD", "Production"),
    ("UAT", "UAT / Test / Dev"),
]

PRODUCTS = {
    "ONTAP": ("NetApp ONTAP", ["9.13.1", "9.14.1", "9.15.1"]),
    "ONEFS": ("Dell OneFS (PowerScale)", ["9.5.0.0", "9.7.0.0", "9.8.0.0"]),
}


def _get_or_create_coded(db, model, code: str, name: str):
    existing = db.query(model).filter_by(code=code).first()
    if existing:
        return existing
    item = model(code=code, name=name)
    db.add(item)
    db.flush()
    return item


def seed() -> None:
    db = SessionLocal()
    try:
        for code, name in REGIONS:
            _get_or_create_coded(db, Region, code, name)
        for code, name in USE_CASES:
            _get_or_create_coded(db, UseCase, code, name)
        for code, name in ENVIRONMENTS:
            _get_or_create_coded(db, Environment, code, name)
        for code, (name, versions) in PRODUCTS.items():
            product = _get_or_create_coded(db, Product, code, name)
            for version in versions:
                exists = (
                    db.query(ProductVersion)
                    .filter_by(product_id=product.id, version=version)
                    .first()
                )
                if not exists:
                    db.add(ProductVersion(product_id=product.id, version=version))
        db.commit()
        print("Seed complete.")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
