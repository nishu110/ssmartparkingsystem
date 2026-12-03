"""MySQL connection pool and query helpers for ParkEase."""
from contextlib import contextmanager
from mysql.connector import pooling
from config import Config

_pool = None


def get_pool():
    """Return a lazily initialized MySQL connection pool."""
    global _pool
    if _pool is None:
        _pool = pooling.MySQLConnectionPool(
            pool_name="parkease_pool",
            pool_size=8,
            pool_reset_session=True,
            host=Config.MYSQL_HOST,
            port=Config.MYSQL_PORT,
            user=Config.MYSQL_USER,
            password=Config.MYSQL_PASSWORD,
            database=Config.MYSQL_DATABASE,
        )
    return _pool


@contextmanager
def db_cursor(dictionary=True, commit=False):
    """Yield a MySQL cursor inside a managed connection/transaction."""
    conn = get_pool().get_connection()
    cursor = conn.cursor(dictionary=dictionary)
    try:
        yield conn, cursor
        if commit:
            conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()
