import os
import matplotlib
matplotlib.use("Agg")
import pytest
from fastapi import HTTPException
from fastapi.responses import FileResponse
from api import (
    app,
    root,
    health_check,
    get_summary,
    get_categories,
    get_wards,
    get_departments,
    get_monthly,
    get_resolution,
    get_feedback,
    get_chart,
    refresh_analytics,
    ALLOWED_CHARTS,
    INTERNAL_SERVICE_KEY,
    CHARTS_DIR,
)

# =============================================================================
# 1. API Metadata & Service Health
# =============================================================================

def test_api_metadata():
    assert app.title == "ZenCity Analytics & Data Visualization API"
    assert app.version == "1.0.0"

def test_root_endpoint():
    data = root()
    assert isinstance(data, dict)
    assert data["status"] == "operational"
    assert data["service"] == "ZenCity Smart City Analytics Engine"
    assert data["documentation"] == "/docs"

def test_health_check_endpoint():
    data = health_check()
    assert isinstance(data, dict)
    assert data["status"] == "healthy"
    assert "timestamp" in data
    assert "data_ready" in data
    assert data["data_ready"] is True
    assert data["service"] == "ZenCity Smart City Analytics Engine"

# =============================================================================
# 2. Analytics Statistics & KPI Endpoints
# =============================================================================

def test_summary_endpoint():
    data = get_summary()
    assert isinstance(data, dict)
    assert "generated_at" in data
    assert "kpis" in data
    kpis = data["kpis"]
    assert "total_complaints" in kpis
    assert isinstance(kpis["total_complaints"], int)
    assert kpis["total_complaints"] >= 1000
    assert "resolution_rate" in kpis
    assert isinstance(kpis["resolution_rate"], (int, float))
    assert 0 <= kpis["resolution_rate"] <= 100

def test_categories_endpoint():
    data = get_categories()
    assert isinstance(data, dict)
    assert "most_common" in data
    assert "category_breakdown" in data
    assert isinstance(data["category_breakdown"], list)
    assert len(data["category_breakdown"]) > 0

def test_wards_endpoint():
    data = get_wards()
    assert isinstance(data, dict)
    assert "most_problematic_ward" in data
    assert "highest_unresolved_ward" in data
    assert "ward_breakdown" in data
    assert isinstance(data["ward_breakdown"], list)
    assert len(data["ward_breakdown"]) > 0

def test_departments_endpoint():
    data = get_departments()
    assert isinstance(data, dict)
    assert "department_breakdown" in data
    assert isinstance(data["department_breakdown"], list)
    assert len(data["department_breakdown"]) > 0

def test_monthly_endpoint():
    data = get_monthly()
    assert isinstance(data, dict)
    assert "monthly_series" in data
    assert isinstance(data["monthly_series"], list)

def test_resolution_endpoint():
    data = get_resolution()
    assert isinstance(data, dict)
    assert "avg_resolution_hours" in data
    assert "avg_resolution_days" in data
    assert "status_distribution" in data
    assert "overdue_count" in data
    assert isinstance(data["status_distribution"], list)

def test_feedback_endpoint():
    data = get_feedback()
    assert isinstance(data, dict)
    assert "total_feedbacks" in data
    assert "average_rating" in data
    assert isinstance(data["average_rating"], (int, float))
    assert 1.0 <= data["average_rating"] <= 5.0
    assert "rating_distribution" in data
    assert isinstance(data["rating_distribution"], list)

# =============================================================================
# 3. Chart Delivery & Security Restrictions
# =============================================================================

def test_valid_chart_retrieval():
    response = get_chart("complaint_status.png")
    assert isinstance(response, FileResponse)
    assert response.media_type == "image/png"
    assert os.path.exists(response.path)

def test_chart_security_disallowed():
    with pytest.raises(HTTPException) as exc_info:
        get_chart("unauthorized_chart.png")
    assert exc_info.value.status_code == 400
    assert "Invalid or disallowed" in exc_info.value.detail

def test_chart_security_path_traversal():
    with pytest.raises(HTTPException) as exc_info:
        get_chart("../../api.py")
    assert exc_info.value.status_code in (400, 403)

def test_chart_security_allowed_list():
    assert "complaint_status.png" in ALLOWED_CHARTS
    assert "complaints_by_category.png" in ALLOWED_CHARTS
    assert "complaints_by_ward.png" in ALLOWED_CHARTS
    assert "ward_category_heatmap.png" in ALLOWED_CHARTS
    assert "department_performance.png" in ALLOWED_CHARTS
    assert "resolution_time.png" in ALLOWED_CHARTS
    assert "complaints_over_time.png" in ALLOWED_CHARTS
    assert "complaints_vs_resolution.png" in ALLOWED_CHARTS

# =============================================================================
# 4. Pipeline Refresh & Service Authentication
# =============================================================================

def test_refresh_token_validation():
    # Without token
    with pytest.raises(HTTPException) as exc_info:
        refresh_analytics(x_internal_token=None)
    assert exc_info.value.status_code == 403

    # With invalid token
    with pytest.raises(HTTPException) as exc_info:
        refresh_analytics(x_internal_token="wrong-token-value")
    assert exc_info.value.status_code == 403

def test_refresh_analytics_authorized():
    res = refresh_analytics(x_internal_token=INTERNAL_SERVICE_KEY)
    assert isinstance(res, dict)
    assert res["status"] == "success"
    assert "generated_at" in res
    assert "total_complaints" in res

def test_verify_internal_token_unit():
    from api import verify_internal_token, get_internal_service_key

    # Valid token passes
    assert verify_internal_token(x_internal_token=INTERNAL_SERVICE_KEY) is True

    # Missing token raises 403
    with pytest.raises(HTTPException) as exc_info:
        verify_internal_token(x_internal_token=None)
    assert exc_info.value.status_code == 403
    assert "Valid X-Internal-Token required" in exc_info.value.detail

    # Invalid token raises 403
    with pytest.raises(HTTPException) as exc_info:
        verify_internal_token(x_internal_token="invalid_token_12345")
    assert exc_info.value.status_code == 403
    assert "Valid X-Internal-Token required" in exc_info.value.detail

def test_production_internal_key_rejection(monkeypatch):
    from api import get_internal_service_key

    monkeypatch.setenv("NODE_ENV", "production")

    # Reject missing or empty key
    monkeypatch.delenv("INTERNAL_SERVICE_KEY", raising=False)
    with pytest.raises(RuntimeError) as exc_info:
        get_internal_service_key()
    assert "FATAL SECURITY CONFIGURATION" in str(exc_info.value)

    # Reject default placeholder keys
    for weak_key in ["zencity-internal-service-secret", "replace_with_secure_internal_service_key", "changeme"]:
        monkeypatch.setenv("INTERNAL_SERVICE_KEY", weak_key)
        with pytest.raises(RuntimeError) as exc_info:
            get_internal_service_key()
        assert "FATAL SECURITY CONFIGURATION" in str(exc_info.value)

    # Reject short key (< 16 chars)
    monkeypatch.setenv("INTERNAL_SERVICE_KEY", "short_key_123")
    with pytest.raises(RuntimeError) as exc_info:
        get_internal_service_key()
    assert "FATAL SECURITY CONFIGURATION" in str(exc_info.value)

    # Accept valid key (>= 16 chars, non-default)
    valid_key = "very_secure_high_entropy_service_key_2026"
    monkeypatch.setenv("INTERNAL_SERVICE_KEY", valid_key)
    assert get_internal_service_key() == valid_key

# =============================================================================
# 5. Analytics Correctness, Invariants & Engine Hardening
# =============================================================================

def test_mathematical_kpi_invariants():
    data = get_summary()
    kpis = data.get("kpis", {})
    total = kpis.get("total_complaints", 0)
    resolved = kpis.get("resolved_complaints", 0)
    in_prog = kpis.get("in_progress_complaints", 0)
    pending = kpis.get("pending_complaints", 0)
    rejected = kpis.get("rejected_complaints", 0)

    # Invariant 1: Total complaints equals sum of mutually exclusive partitions
    assert total == resolved + in_prog + pending + rejected

    # Invariant 2: Resolution rate precision and bounds
    rate = kpis.get("resolution_rate", 0.0)
    assert 0.0 <= rate <= 100.0
    expected_rate = round(resolved / total * 100, 1) if total > 0 else 0.0
    assert abs(rate - expected_rate) < 0.01

def test_database_engine_pool_pre_ping():
    from database.db_connection import get_engine
    engine = get_engine()
    assert getattr(engine.pool, "_pre_ping", False) is True

def test_refresh_refuses_to_overlap_a_running_generation():
    import main as main_mod

    assert main_mod.GENERATION_LOCK.acquire(blocking=False)
    try:
        with pytest.raises(main_mod.GenerationInProgress):
            main_mod.generate_full_analytics(blocking=False)
        with pytest.raises(HTTPException) as exc_info:
            refresh_analytics(x_internal_token=INTERNAL_SERVICE_KEY)
        assert exc_info.value.status_code == 409
    finally:
        main_mod.GENERATION_LOCK.release()

def test_analytics_json_is_replaced_atomically():
    import json as json_mod
    from api import OUTPUT_JSON_PATH

    refresh_analytics(x_internal_token=INTERNAL_SERVICE_KEY)
    assert not os.path.exists(OUTPUT_JSON_PATH + ".tmp")
    with open(OUTPUT_JSON_PATH, encoding="utf-8") as f:
        assert "kpis" in json_mod.load(f)

def test_db_connection_fails_closed_without_seed_fallback(monkeypatch):
    import database.db_connection as db_mod

    def mock_broken_engine():
        raise ConnectionRefusedError("Simulated PostgreSQL network partition")

    monkeypatch.setattr(db_mod, "get_engine", mock_broken_engine)

    with pytest.raises(RuntimeError) as exc_info:
        db_mod.load_data_from_db()
    assert "PostgreSQL connection failed" in str(exc_info.value)
    assert not hasattr(db_mod, "parse_seed_sql")

def test_pipeline_reads_live_postgresql():
    import database.db_connection as db_mod

    data = db_mod.load_data_from_db()
    assert data["source"] == "postgresql"
    assert len(data["complaints"]) > 0
    assert "tracking_code" in data["complaints"].columns

def test_clean_and_prepare_data_empty_dataset():
    import pandas as pd
    from utils.data_processing import clean_and_prepare_data

    empty_raw = {
        "complaints": pd.DataFrame(),
        "categories": pd.DataFrame(columns=["category_id", "category_name", "category_group"]),
        "departments": pd.DataFrame(columns=["department_id", "department_name"]),
        "wards": pd.DataFrame(columns=["ward_id", "ward_name", "zone"]),
        "feedback": pd.DataFrame(),
        "history": pd.DataFrame(),
    }
    result = clean_and_prepare_data(empty_raw)
    assert result.empty is True
    assert "resolution_hours" in result.columns
    assert "is_overdue" in result.columns
    assert "category_name" in result.columns

def test_safe_ward_name_splitting(tmp_path):
    import pandas as pd
    from analysis.ward_analysis import run_ward_analysis
    from analysis.resolution_analysis import run_resolution_analysis

    # Dataset containing non-delimited ward names
    df_test = pd.DataFrame([
        {
            "complaint_id": 1,
            "ward_id": 101,
            "ward_name": "WardNorth",  # No " - " delimiter
            "zone": "NorthZone",
            "category_name": "Potholes",
            "department_name": "Roads Department",
            "status": "RESOLVED",
            "resolution_hours": 12.0,
            "resolution_days": 0.5,
            "is_overdue": False,
            "priority": "HIGH",
        },
        {
            "complaint_id": 2,
            "ward_id": 102,
            "ward_name": "Ward 2 - South District",  # Standard delimited name
            "zone": "SouthZone",
            "category_name": "Garbage",
            "department_name": "Sanitation Department",
            "status": "SUBMITTED",
            "resolution_hours": None,
            "resolution_days": None,
            "is_overdue": False,
            "priority": "MEDIUM",
        }
    ])

    out_dir = str(tmp_path)
    # Should not raise IndexError
    ward_res = run_ward_analysis(df_test, out_dir)
    assert isinstance(ward_res, dict)
    assert "ward_breakdown" in ward_res

    res_res = run_resolution_analysis(df_test, out_dir)
    assert isinstance(res_res, dict)
    assert "avg_resolution_hours" in res_res




# =============================================================================
# Audit regressions: statistical honesty of charts
# =============================================================================

def test_correlation_p_value_helper():
    from analysis.resolution_analysis import _correlation_p_value
    assert _correlation_p_value(0.0, 10) == pytest.approx(1.0, abs=1e-9)
    assert _correlation_p_value(0.47, 12) == pytest.approx(0.123, abs=0.005)
    assert _correlation_p_value(0.9, 12) < 0.001


def test_time_analysis_flags_partial_latest_month(tmp_path):
    import pandas as pd
    from analysis.time_analysis import run_time_analysis

    dates = (
        list(pd.date_range("2026-06-02", periods=10, freq="2D"))
        + list(pd.date_range("2026-07-01", periods=12, freq="2D"))
        + list(pd.date_range("2026-08-01", periods=14, freq="2D"))
        + [pd.Timestamp("2026-09-02"), pd.Timestamp("2026-09-03")]
    )
    df = pd.DataFrame({"created_at": pd.to_datetime(dates, utc=True)})
    df["complaint_id"] = range(1, len(df) + 1)
    df["resolved_at"] = pd.NaT
    df["category_name"] = "Roads"
    df["created_month"] = df["created_at"].dt.strftime("%Y-%m")
    result = run_time_analysis(df, str(tmp_path))
    assert result["partial_months"], "newest month should be flagged as incomplete"
    flags = [row.get("partial") for row in result["monthly_series"]]
    assert flags[-1] is True and not any(flags[:-1])
