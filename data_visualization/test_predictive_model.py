import pytest
import pandas as pd
import numpy as np
from datetime import datetime, timezone, timedelta
from fastapi import HTTPException

from api import (
    app,
    verify_internal_token,
    predict_resolution_endpoint,
    predict_resolution_query,
    PredictionRequest,
    get_internal_service_key,
)
from analysis.predictive_model import (
    ResolutionPredictor,
    prepare_training_features,
    predict_resolution_time,
    train_resolution_model,
    SLA_TARGET_HOURS,
)
from database.db_connection import load_data_from_db


def make_mock_complaint_dataset(n_samples=50):
    """Generates synthetic resolved complaints for testing ML training pipeline."""
    categories = [1, 2, 3, 4]
    wards = [101, 102, 103, 104]
    priorities = ["CRITICAL", "HIGH", "MEDIUM", "LOW"]
    base_time = datetime(2025, 1, 1, 10, 0, tzinfo=timezone.utc)

    records = []
    for i in range(n_samples):
        cat = categories[i % len(categories)]
        ward = wards[i % len(wards)]
        prio = priorities[i % len(priorities)]
        sla = SLA_TARGET_HOURS[prio]
        created = base_time + timedelta(days=i)
        # Duration roughly correlates with SLA
        duration = sla * (0.6 + 0.8 * np.random.rand())
        resolved = created + timedelta(hours=duration)

        records.append({
            "complaint_id": i + 1,
            "title": f"Complaint issue #{i + 1}",
            "status": "RESOLVED",
            "category_id": cat,
            "ward_id": ward,
            "priority": prio,
            "created_at": created.isoformat(),
            "resolved_at": resolved.isoformat(),
        })

    return pd.DataFrame(records)


def test_prepare_training_features_empty():
    X, y = prepare_training_features(pd.DataFrame())
    assert X.empty
    assert y.empty


def test_prepare_training_features_filtering():
    df = make_mock_complaint_dataset(30)
    # Add open/unresolved and negative duration rows
    df.loc[0, "status"] = "SUBMITTED"
    df.loc[1, "resolved_at"] = None

    X, y = prepare_training_features(df)
    assert len(X) == 28
    assert len(y) == 28
    assert "priority_val" in X.columns
    assert "category_id" in X.columns
    assert "ward_id" in X.columns


def test_predictor_training_and_prediction():
    predictor = ResolutionPredictor()
    df = make_mock_complaint_dataset(40)

    train_res = predictor.train(df)
    assert train_res["success"] is True
    assert train_res["samples"] == 40
    assert train_res["mae_hours"] >= 0.0

    # Predict for a new complaint
    pred = predictor.predict({
        "category_id": 1,
        "ward_id": 101,
        "priority": "HIGH",
        "title": "Broken water main leaking on street",
        "created_at": datetime.now(timezone.utc).isoformat(),
    })

    assert "estimated_hours" in pred
    assert "estimated_days" in pred
    assert "estimated_completion_date" in pred
    assert pred["sla_target_hours"] == 48
    assert pred["estimated_hours"] >= 2.0
    assert pred["confidence"] in ["high", "medium", "low"]
    assert pred["model_type"] == "RidgeRegression_ML"


def test_predictor_fallback_when_untrained():
    predictor = ResolutionPredictor()
    # No training done
    pred = predictor.predict({
        "priority": "CRITICAL",
        "created_at": "2025-06-01T12:00:00Z",
    })
    assert pred["estimated_hours"] == 24.0
    assert pred["sla_target_hours"] == 24
    assert pred["confidence"] == "low"
    assert pred["model_type"] == "SLA_Baseline"


def test_api_predict_resolution_unauthorized():
    with pytest.raises(HTTPException) as exc_info:
        verify_internal_token(x_internal_token="invalid-token")
    assert exc_info.value.status_code == 403


def test_api_predict_resolution_endpoint():
    req = PredictionRequest(
        category_id=2,
        ward_id=102,
        priority="HIGH",
        title="Pothole near central library",
    )
    res = predict_resolution_endpoint(req)
    assert res["success"] is True
    pred = res["prediction"]
    assert "estimated_hours" in pred
    assert "estimated_days" in pred
    assert pred["sla_target_hours"] == 48

    # Test query-based function
    res_get = predict_resolution_query(
        priority="MEDIUM",
        category_id="1",
        ward_id="101",
    )
    assert res_get["success"] is True
    assert res_get["prediction"]["sla_target_hours"] == 96


def test_load_data_from_db_optional_months():
    frames = load_data_from_db(months=18)
    assert "complaints" in frames
    assert "categories" in frames
    assert frames["source"] == "postgresql"
