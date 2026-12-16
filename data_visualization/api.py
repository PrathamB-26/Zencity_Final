import os
import matplotlib
matplotlib.use("Agg")
import json
import secrets
import datetime
from typing import Optional, Any
from dotenv import load_dotenv
from pydantic import BaseModel
from fastapi import FastAPI, HTTPException, Header, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from analysis.predictive_model import get_predictor, predict_resolution_time, train_resolution_model

# Load environment variables deterministically from local .env
_base_dir = os.path.dirname(os.path.abspath(__file__))
_local_env = os.path.join(_base_dir, ".env")
if os.path.exists(_local_env):
    load_dotenv(_local_env)
else:
    load_dotenv()

from main import generate_full_analytics, GenerationInProgress

WEAK_INTERNAL_KEYS = {
    "zencity-internal-service-secret",
    "replace_with_secure_internal_service_key",
    "changeme",
    "secret",
    "password",
    "1234567890123456",
}

def get_internal_service_key() -> str:
    key = os.getenv("INTERNAL_SERVICE_KEY")
    if os.getenv("NODE_ENV") == "production":
        if not key or key in WEAK_INTERNAL_KEYS or len(key) < 16:
            raise RuntimeError(
                "FATAL SECURITY CONFIGURATION: In production mode, INTERNAL_SERVICE_KEY must be set to a secure string of at least 16 characters and cannot be a default placeholder."
            )
        return key
    return key or "zencity-internal-service-secret"

INTERNAL_SERVICE_KEY = get_internal_service_key()

def verify_internal_token(x_internal_token: Optional[str] = Header(None, alias="X-Internal-Token")) -> bool:
    expected_key = get_internal_service_key()
    if not x_internal_token or not secrets.compare_digest(x_internal_token, expected_key):
        raise HTTPException(status_code=403, detail="Forbidden: Valid X-Internal-Token required.")
    return True

from contextlib import asynccontextmanager
import asyncio
from concurrent.futures import ThreadPoolExecutor

_executor = ThreadPoolExecutor(max_workers=1)

def _safe_generate_analytics():
    try:
        # Skip rather than queue when a refresh is already producing fresh output
        generate_full_analytics(blocking=False)
    except GenerationInProgress:
        print("[Analytics] Background generation skipped: a refresh is already running.")
    except Exception as e:
        print(f"[Analytics] Background generation failed: {e}")

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Run analytics pipeline in background — do NOT block uvicorn startup
    loop = asyncio.get_event_loop()
    loop.run_in_executor(_executor, _safe_generate_analytics)
    
    # Schedule refresh every 30 minutes
    async def periodic_refresh():
        while True:
            await asyncio.sleep(30 * 60)
            loop.run_in_executor(_executor, _safe_generate_analytics)
            
    refresh_task = asyncio.create_task(periodic_refresh())
    yield
    refresh_task.cancel()
    _executor.shutdown(wait=False)

app = FastAPI(
    title="ZenCity Analytics & Data Visualization API",
    description="Python Data Analysis API powered by Pandas, NumPy, Matplotlib & Seaborn",
    version="1.0.0",
    lifespan=lifespan
)

# Enable CORS for React frontend and Express backend
cors_origins_env = os.getenv("CORS_ORIGIN", "")
allowed_origins = [o.strip() for o in cors_origins_env.split(",") if o.strip()]
if not allowed_origins:
    if os.getenv("NODE_ENV") == "production":
        allowed_origins = []
    else:
        allowed_origins = [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:5000",
            "http://127.0.0.1:5000",
        ]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CHARTS_DIR = os.path.join(BASE_DIR, "charts")
DASHBOARD_DATA_DIR = os.path.join(BASE_DIR, "dashboard_data")
OUTPUT_JSON_PATH = os.path.join(DASHBOARD_DATA_DIR, "analytics_output.json")

def load_cached_analytics():
    if not os.path.exists(OUTPUT_JSON_PATH):
        # Generate if not exists
        return generate_full_analytics()
    with open(OUTPUT_JSON_PATH, "r", encoding="utf-8") as f:
        return json.load(f)

@app.get("/")
def root():
    return {
        "service": "ZenCity Smart City Analytics Engine",
        "status": "operational",
        "documentation": "/docs"
    }

@app.get("/health")
@app.get("/api/health")
def health_check():
    import sys
    charts_count = len([f for f in os.listdir(CHARTS_DIR) if f.endswith(".png")]) if os.path.exists(CHARTS_DIR) else 0
    return {
        "status": "healthy",
        "service": "ZenCity Smart City Analytics Engine",
        "version": "1.0.0",
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "python_version": sys.version.split(" ")[0],
        "data_ready": os.path.exists(OUTPUT_JSON_PATH),
        "charts_count": charts_count
    }


@app.get("/api/analytics/summary", dependencies=[Depends(verify_internal_token)])
def get_summary():
    data = load_cached_analytics()
    return {
        "generated_at": data.get("generated_at"),
        "kpis": data.get("kpis", {})
    }

@app.get("/api/analytics/full", dependencies=[Depends(verify_internal_token)])
def get_full_analytics():
    data = load_cached_analytics()
    return data

@app.get("/api/analytics/categories", dependencies=[Depends(verify_internal_token)])
def get_categories():
    data = load_cached_analytics()
    return data.get("category_statistics", {})

@app.get("/api/analytics/wards", dependencies=[Depends(verify_internal_token)])
def get_wards():
    data = load_cached_analytics()
    return data.get("ward_statistics", {})

@app.get("/api/analytics/departments", dependencies=[Depends(verify_internal_token)])
def get_departments():
    data = load_cached_analytics()
    return data.get("department_statistics", {})

@app.get("/api/analytics/monthly", dependencies=[Depends(verify_internal_token)])
def get_monthly():
    data = load_cached_analytics()
    return data.get("time_statistics", {})

@app.get("/api/analytics/resolution", dependencies=[Depends(verify_internal_token)])
def get_resolution():
    data = load_cached_analytics()
    return data.get("resolution_statistics", {})

@app.get("/api/analytics/feedback", dependencies=[Depends(verify_internal_token)])
def get_feedback():
    data = load_cached_analytics()
    return data.get("feedback_statistics", {})

class PredictionRequest(BaseModel):
    category_id: Optional[Any] = None
    priority: Optional[str] = "MEDIUM"
    ward_id: Optional[Any] = None
    title: Optional[str] = ""
    description: Optional[str] = ""
    created_at: Optional[str] = None

@app.post("/api/analytics/predict-resolution", dependencies=[Depends(verify_internal_token)])
def predict_resolution_endpoint(payload: PredictionRequest):
    predictor = get_predictor()
    if predictor.model is None:
        try:
            from database.db_connection import load_data_from_db
            from utils.data_processing import clean_and_prepare_data
            raw_data = load_data_from_db()
            df = clean_and_prepare_data(raw_data)
            predictor.train(df)
        except Exception as e:
            print(f"[Analytics] On-demand predictive model training fallback: {e}")

    features = payload.model_dump() if hasattr(payload, "model_dump") else payload.dict()
    result = predictor.predict(features)
    return {
        "success": True,
        "prediction": result,
    }

@app.get("/api/analytics/predict-resolution", dependencies=[Depends(verify_internal_token)])
def predict_resolution_query(
    category_id: Optional[str] = None,
    priority: Optional[str] = "MEDIUM",
    ward_id: Optional[str] = None,
    title: Optional[str] = "",
    created_at: Optional[str] = None,
):
    predictor = get_predictor()
    if predictor.model is None:
        try:
            from database.db_connection import load_data_from_db
            from utils.data_processing import clean_and_prepare_data
            raw_data = load_data_from_db()
            df = clean_and_prepare_data(raw_data)
            predictor.train(df)
        except Exception as e:
            print(f"[Analytics] On-demand predictive model training fallback: {e}")

    result = predictor.predict({
        "category_id": category_id,
        "priority": priority,
        "ward_id": ward_id,
        "title": title,
        "created_at": created_at,
    })
    return {
        "success": True,
        "prediction": result,
    }

@app.post("/api/analytics/refresh")
def refresh_analytics(x_internal_token: Optional[str] = Header(None, alias="X-Internal-Token")):
    verify_internal_token(x_internal_token)
    try:
        updated_data = generate_full_analytics(blocking=False)
        return {
            "status": "success",
            "message": "Analytics and charts successfully refreshed from database.",
            "generated_at": updated_data.get("generated_at"),
            "total_complaints": updated_data.get("kpis", {}).get("total_complaints")
        }
    except GenerationInProgress:
        raise HTTPException(status_code=409, detail="Analytics generation is already running. Try again shortly.")
    except Exception as e:
        is_production = os.getenv("NODE_ENV") == "production"
        err_msg = "Refresh pipeline execution failed." if is_production else f"Refresh failed: {str(e)}"
        raise HTTPException(status_code=500, detail=err_msg)

ALLOWED_CHARTS = {
    "complaint_status.png",
    "complaints_by_category.png",
    "complaints_by_ward.png",
    "complaints_over_time.png",
    "complaints_vs_resolution.png",
    "department_performance.png",
    "resolution_time.png",
    "ward_category_heatmap.png",
}

@app.get("/charts/{chart_name}", dependencies=[Depends(verify_internal_token)])
def get_chart(chart_name: str):
    safe_name = os.path.basename(chart_name)
    if safe_name not in ALLOWED_CHARTS:
        raise HTTPException(status_code=400, detail="Invalid or disallowed chart identifier")
    file_path = os.path.abspath(os.path.join(CHARTS_DIR, safe_name))
    if not file_path.startswith(os.path.abspath(CHARTS_DIR)):
        raise HTTPException(status_code=403, detail="Access denied")
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Chart not found")
    return FileResponse(file_path, media_type="image/png")


if __name__ == "__main__":
    import uvicorn
    host = os.getenv("HOST", "127.0.0.1")
    try:
        raw_port = os.getenv("PORT", "8000")
        port = int(raw_port)
        if port < 1 or port > 65535:
            raise ValueError(f"Port {port} out of range")
    except (ValueError, TypeError) as ex:
        print(f"[CONFIG ERROR] Invalid PORT specified ({ex}). Defaulting to 8000.")
        port = 8000
    uvicorn.run("api:app", host=host, port=port, reload=True)

