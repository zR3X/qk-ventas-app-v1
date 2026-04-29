"""
Migra datos de SQLite local a MySQL remoto.
Uso:
    python migrate_to_mysql.py --host 10.55.1.20 --user root --password TU_PASSWORD --db ventas_precios
"""
import argparse
import sqlite3
import sys

def migrate(host, port, user, password, db_name):
    try:
        import pymysql
    except ImportError:
        print("Instala pymysql: pip install pymysql")
        sys.exit(1)

    sqlite_path = "ventas_precios.db"

    # ── Conectar a SQLite ────────────────────────────────────────────
    src = sqlite3.connect(sqlite_path)
    src.row_factory = sqlite3.Row

    # ── Conectar a MySQL ─────────────────────────────────────────────
    dst = pymysql.connect(host=host, port=port, user=user, password=password,
                          charset="utf8mb4", autocommit=False)
    cur = dst.cursor()

    print(f"Conectado a MySQL {host}:{port}")

    # Crear base de datos si no existe
    cur.execute(f"CREATE DATABASE IF NOT EXISTS `{db_name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci")
    cur.execute(f"USE `{db_name}`")
    dst.commit()

    # ── Crear esquema con SQLAlchemy ─────────────────────────────────
    import os
    os.environ["DATABASE_URL"] = f"mysql+pymysql://{user}:{password}@{host}:{port}/{db_name}?charset=utf8mb4"
    from database import engine, Base
    import app.models.models  # registra todos los modelos
    print("Creando tablas en MySQL...")
    Base.metadata.create_all(bind=engine)
    print("  ✓ Tablas creadas")

    # ── Migrar datos tabla por tabla ─────────────────────────────────
    tablas = [
        "usuario", "cliente", "punto_entrega", "material", "planta",
        "tabla_general", "ysd549", "simulacion", "tipo_cambio", "audit_log"
    ]

    for tabla in tablas:
        rows = src.execute(f"SELECT * FROM {tabla}").fetchall()
        if not rows:
            print(f"  {tabla}: vacía, omitida")
            continue

        cols = rows[0].keys()
        placeholders = ", ".join(["%s"] * len(cols))
        col_names = ", ".join([f"`{c}`" for c in cols])
        sql = f"INSERT IGNORE INTO `{tabla}` ({col_names}) VALUES ({placeholders})"

        data = [tuple(row) for row in rows]

        cur.executemany(sql, data)
        dst.commit()
        print(f"  ✓ {tabla}: {len(data)} registros migrados")

    src.close()
    dst.close()
    print("\n✅ Migración completada.")
    print(f"\nAgrega esto a tu .env en el servidor:")
    print(f'DATABASE_URL=mysql+pymysql://{user}:{password}@{host}:{port}/{db_name}?charset=utf8mb4')


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Migrar SQLite → MySQL")
    parser.add_argument("--host",     default="10.55.1.20")
    parser.add_argument("--port",     type=int, default=3306)
    parser.add_argument("--user",     required=True)
    parser.add_argument("--password", required=True)
    parser.add_argument("--db",       default="ventas_precios")
    args = parser.parse_args()

    migrate(args.host, args.port, args.user, args.password, args.db)
