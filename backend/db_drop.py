# backend/db_drop.py
from sqlalchemy import text
from app.database.database import engine


def drop_all():
    print("Dropping all tables (including old unused tables)...")
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE;"))
        conn.execute(text("CREATE SCHEMA public;"))
    print("✓ All tables deleted successfully.")


if __name__ == "__main__":
    drop_all()