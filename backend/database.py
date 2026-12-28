"""Database layer for SplitMate.

Supports MySQL (via PyMySQL) using environment variables loaded from `.env`.
If MySQL is not configured or cannot be reached at startup, it automatically
falls back to a local SQLite database so the app runs cleanly on first launch.

Schema (identical semantics in MySQL and SQLite):
1. groups_tbl (id, name, access_code, created_at)
2. users      (id, group_id FK -> groups_tbl.id, name, upi_id)
3. expenses   (id, group_id FK -> groups_tbl.id, paid_by FK -> users.id,
                 description, amount DECIMAL(10,2), created_at)
"""

from __future__ import annotations

import hashlib
import logging
import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Generator

from dotenv import load_dotenv

# Load `.env` from backend directory (if present)
BACKEND_DIR = Path(__file__).resolve().parent
load_dotenv(BACKEND_DIR / ".env")

logger = logging.getLogger("splitmate.db")

try:
    import pymysql
    from pymysql.cursors import DictCursor
except ImportError:  # pragma: no cover - optional if user only uses SQLite
    pymysql = None  # type: ignore[assignment]
    DictCursor = None  # type: ignore[assignment]

# Active engine is determined once during init_db(): "mysql" or "sqlite"
ACTIVE_ENGINE: str = "sqlite"
SQLITE_PATH: str = os.getenv(
    "SQLITE_PATH",
    "/tmp/splitmate.db" if os.getenv("VERCEL") else str(BACKEND_DIR / "splitmate.db"),
)


def _mysql_config() -> dict[str, Any] | None:
    """Return MySQL connection kwargs if MYSQL_HOST is configured, else None."""
    host = os.getenv("MYSQL_HOST", "").strip()
    if not host or pymysql is None:
        return None
    return {
        "host": host,
        "port": int(os.getenv("MYSQL_PORT", "3306")),
        "user": os.getenv("MYSQL_USER", "root"),
        "password": os.getenv("MYSQL_PASSWORD", ""),
        "database": os.getenv("MYSQL_DATABASE", "splitmate"),
        "connect_timeout": 2,
        "charset": "utf8mb4",
        "cursorclass": DictCursor,
        "autocommit": False,
        "ssl": {},
    }


def _try_connect_mysql() -> Any | None:
    """Attempt to connect to MySQL (creating the database if needed)."""
    cfg = _mysql_config()
    if cfg is None:
        return None

    db_name = cfg.pop("database")
    try:
        # Ensure database exists before connecting to it directly
        bootstrap_conn = pymysql.connect(**cfg)
        try:
            with bootstrap_conn.cursor() as cur:
                cur.execute(
                    f"CREATE DATABASE IF NOT EXISTS `{db_name}` "
                    "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
                )
            bootstrap_conn.commit()
        finally:
            bootstrap_conn.close()

        cfg["database"] = db_name
        return pymysql.connect(**cfg)
    except Exception as exc:
        logger.warning(
            "MySQL connection unavailable (%s). Falling back to SQLite (%s).",
            exc,
            SQLITE_PATH,
        )
        return None


def _connect_sqlite() -> sqlite3.Connection:
    conn = sqlite3.connect(SQLITE_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def placeholder() -> str:
    """Return the SQL parameter placeholder for the active DB engine."""
    return "%s" if ACTIVE_ENGINE == "mysql" else "?"


def get_engine() -> str:
    return ACTIVE_ENGINE


@contextmanager
def get_db() -> Generator[tuple[Any, str], None, None]:
    """Yield a (connection, engine) tuple with automatic commit/rollback/close."""
    if ACTIVE_ENGINE == "mysql":
        cfg = _mysql_config()
        if cfg is None:
            raise RuntimeError("MySQL configuration disappeared unexpectedly.")
        conn = pymysql.connect(**cfg)
        try:
            yield conn, "mysql"
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()
    else:
        conn = _connect_sqlite()
        try:
            yield conn, "sqlite"
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


def execute_fetchall(conn: Any, engine: str, sql: str, params: tuple[Any, ...] = ()) -> list[dict[str, Any]]:
    """Run a SELECT query and always return a list of plain dicts."""
    if engine == "mysql":
        with conn.cursor() as cur:
            cur.execute(sql, params)
            rows = cur.fetchall()
            return [dict(r) for r in rows]
    else:
        cur = conn.execute(sql, params)
        rows = cur.fetchall()
        return [dict(r) for r in rows]


def execute_fetchone(conn: Any, engine: str, sql: str, params: tuple[Any, ...] = ()) -> dict[str, Any] | None:
    """Run a SELECT query and return the first row as a dict, or None."""
    if engine == "mysql":
        with conn.cursor() as cur:
            cur.execute(sql, params)
            row = cur.fetchone()
            return dict(row) if row is not None else None
    else:
        cur = conn.execute(sql, params)
        row = cur.fetchone()
        return dict(row) if row is not None else None


def execute_insert(conn: Any, engine: str, sql: str, params: tuple[Any, ...] = ()) -> int:
    """Run an INSERT statement and return the newly generated primary key."""
    if engine == "mysql":
        with conn.cursor() as cur:
            cur.execute(sql, params)
            return int(cur.lastrowid)
    else:
        cur = conn.execute(sql, params)
        return int(cur.lastrowid)


def execute_delete(conn: Any, engine: str, sql: str, params: tuple[Any, ...] = ()) -> int:
    """Run a DELETE/UPDATE statement and return affected row count."""
    if engine == "mysql":
        with conn.cursor() as cur:
            cur.execute(sql, params)
            return int(cur.rowcount)
    else:
        cur = conn.execute(sql, params)
        return int(cur.rowcount)


def _create_tables_mysql(conn: Any) -> None:
    with conn.cursor() as cur:
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS groups_tbl (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(120) NOT NULL,
                access_code VARCHAR(128) NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                group_id INT NOT NULL,
                name VARCHAR(100) NOT NULL,
                upi_id VARCHAR(120) NULL,
                CONSTRAINT fk_users_group
                    FOREIGN KEY (group_id) REFERENCES groups_tbl(id)
                    ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS expenses (
                id INT AUTO_INCREMENT PRIMARY KEY,
                group_id INT NOT NULL,
                paid_by INT NOT NULL,
                description VARCHAR(255) NOT NULL,
                amount DECIMAL(10, 2) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT fk_expenses_group
                    FOREIGN KEY (group_id) REFERENCES groups_tbl(id)
                    ON DELETE CASCADE,
                CONSTRAINT fk_expenses_payer
                    FOREIGN KEY (paid_by) REFERENCES users(id)
                    ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            """
        )
    conn.commit()


def _create_tables_sqlite(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS groups_tbl (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            access_code TEXT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            group_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            upi_id TEXT NULL,
            FOREIGN KEY (group_id) REFERENCES groups_tbl(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS expenses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            group_id INTEGER NOT NULL,
            paid_by INTEGER NOT NULL,
            description TEXT NOT NULL,
            amount DECIMAL(10, 2) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (group_id) REFERENCES groups_tbl(id) ON DELETE CASCADE,
            FOREIGN KEY (paid_by) REFERENCES users(id) ON DELETE CASCADE
        );
        """
    )
    conn.commit()


def seed_demo_data(conn: Any, engine: str) -> None:
    """Seed the default 'Weekend Trip' demo group if the database is empty.

    Demonstrates:
- Shiva paid ₹600 for Cab         (net: -₹400)
- Rahul paid ₹900 for Food        (net: -₹100)
- Kiran paid ₹1,500 for Hotel Room (net: +₹500)
      Total = ₹3,000 | Fair Share = ₹1,000 | 2 Simplified Transfers:
        Shiva -> Kiran: ₹400.00
        Rahul -> Kiran: ₹100.00
    """
    existing = execute_fetchone(conn, engine, "SELECT COUNT(*) AS cnt FROM groups_tbl")
    return
    if existing and int(existing["cnt"]) > 0:
        return

    p = "%s" if engine == "mysql" else "?"
    group_id = execute_insert(
        conn, engine, f"INSERT INTO groups_tbl (name) VALUES ({p})", ("Weekend Trip",)
    )

    shiva_id = execute_insert(
        conn,
        engine,
        f"INSERT INTO users (group_id, name, upi_id) VALUES ({p}, {p}, {p})",
        (group_id, "Shiva", "shiva@okaxis"),
    )
    rahul_id = execute_insert(
        conn,
        engine,
        f"INSERT INTO users (group_id, name, upi_id) VALUES ({p}, {p}, {p})",
        (group_id, "Rahul", "rahul@okhdfcbank"),
    )
    kiran_id = execute_insert(
        conn,
        engine,
        f"INSERT INTO users (group_id, name, upi_id) VALUES ({p}, {p}, {p})",
        (group_id, "Kiran", "kiran@okicici"),
    )

    demo_expenses = [
        (group_id, shiva_id, "Cab", 600.00),
        (group_id, rahul_id, "Food", 900.00),
        (group_id, kiran_id, "Hotel Room", 1500.00),
    ]
    for g_id, payer_id, desc, amt in demo_expenses:
        execute_insert(
            conn,
            engine,
            f"INSERT INTO expenses (group_id, paid_by, description, amount) VALUES ({p}, {p}, {p}, {p})",
            (g_id, payer_id, desc, amt),
        )

    logger.info("Seeded demo group 'Weekend Trip' with 3 members and 3 expenses.")


def hash_code(code: str) -> str:
    """Hash a group PIN/access code using SHA-256."""
    return hashlib.sha256(code.strip().encode("utf-8")).hexdigest()


def init_db() -> str:
    """Initialize the database engine, create tables, and seed demo data."""
    global ACTIVE_ENGINE

    mysql_conn = _try_connect_mysql()
    if mysql_conn is not None:
        ACTIVE_ENGINE = "mysql"
        try:
            _create_tables_mysql(mysql_conn)
            seed_demo_data(mysql_conn, "mysql")
            mysql_conn.commit()
            logger.info("SplitMate initialized using MySQL database.")
        finally:
            mysql_conn.close()
    else:
        ACTIVE_ENGINE = "sqlite"
        Path(SQLITE_PATH).parent.mkdir(parents=True, exist_ok=True)
        sqlite_conn = _connect_sqlite()
        try:
            _create_tables_sqlite(sqlite_conn)
            seed_demo_data(sqlite_conn, "sqlite")
            sqlite_conn.commit()
            logger.info("SplitMate initialized using SQLite fallback at %s.", SQLITE_PATH)
        finally:
            sqlite_conn.close()

    return ACTIVE_ENGINE
