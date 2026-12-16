import os
import pandas as pd
from sqlalchemy import create_engine, text
from dotenv import load_dotenv

# Load environment variables with fallback to module directory
_module_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_env_file = os.path.join(_module_dir, ".env")
if os.path.exists(_env_file):
    load_dotenv(_env_file)
else:
    load_dotenv()

DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = os.getenv("DB_PORT", "5432")
DB_NAME = os.getenv("DB_NAME", "zencity_db")
DB_USER = os.getenv("DB_USER", "postgres")
DB_PASSWORD = os.getenv("DB_PASSWORD", "postgres")

def get_db_url():
    return f"postgresql+psycopg://{DB_USER}:{DB_PASSWORD}@{DB_HOST}:{DB_PORT}/{DB_NAME}"

def get_engine():
    """Returns SQLAlchemy engine for PostgreSQL database connection."""
    return create_engine(get_db_url(), connect_args={"connect_timeout": 2}, pool_pre_ping=True)


def load_data_from_db(months=None):
    """
    Reads the tables the analytics pipeline needs from PostgreSQL into DataFrames.
    PostgreSQL is the only data source: if it is unreachable this raises, and the
    API keeps serving the last generated analytics_output.json.
    Optionally accepts `months` to apply an 18-month (or custom) rolling window filter on complaints.
    """
    try:
        engine = get_engine()
        with engine.connect() as conn:
            if months and isinstance(months, (int, float)) and months > 0:
                complaints_query = text(f"SELECT * FROM complaints WHERE created_at >= NOW() - INTERVAL '{int(months)} months'")
            else:
                complaints_query = text("SELECT * FROM complaints")

            frames = {
                "complaints": pd.read_sql(complaints_query, conn),
                "categories": pd.read_sql(text("SELECT * FROM categories"), conn),
                "departments": pd.read_sql(text("SELECT * FROM departments"), conn),
                "wards": pd.read_sql(text("SELECT * FROM wards"), conn),
                "feedback": pd.read_sql(text("SELECT * FROM feedback"), conn),
                "history": pd.read_sql(text("SELECT * FROM complaint_status_history"), conn),
            }
    except Exception as e:
        raise RuntimeError(f"PostgreSQL connection failed; analytics cannot be generated: {e}") from e

    print("[INFO] Successfully connected to PostgreSQL database.")
    frames["source"] = "postgresql"
    return frames