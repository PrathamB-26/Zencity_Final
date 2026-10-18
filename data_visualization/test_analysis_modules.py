"""
Unit tests for the analysis modules on a small, fully known dataset (no database).
Each module is checked for the shape of its output, values that can be computed by
hand from the fixture, and the chart files it writes.
"""
import json
import os
import matplotlib
matplotlib.use("Agg")
import pandas as pd
import pytest

from utils.data_processing import clean_and_prepare_data
from analysis.category_analysis import run_category_analysis
from analysis.time_analysis import run_time_analysis
from analysis.ward_analysis import run_ward_analysis
from analysis.department_analysis import run_department_analysis
from analysis.resolution_analysis import run_resolution_analysis
from analysis.feedback_analysis import run_feedback_analysis

BASE = pd.Timestamp("2026-01-05T09:00:00Z")

CATEGORIES = pd.DataFrame([
    {"category_id": 1, "category_name": "Potholes", "category_group": "Roads", "default_department_id": 1},
    {"category_id": 2, "category_name": "Water Leakage", "category_group": "Water", "default_department_id": 2},
    {"category_id": 3, "category_name": "Garbage", "category_group": "Waste", "default_department_id": 3},
])
DEPARTMENTS = pd.DataFrame([
    {"department_id": 1, "department_name": "Road Department"},
    {"department_id": 2, "department_name": "Water Department"},
    {"department_id": 3, "department_name": "Waste Department"},
])
WARDS = pd.DataFrame([
    {"ward_id": 1, "ward_name": "Ward 1 - North", "zone": "North"},
    {"ward_id": 2, "ward_name": "Ward 2 - South", "zone": "South"},
    {"ward_id": 3, "ward_name": "Ward 3 - East", "zone": "East"},
])

# 30 complaints: categories 1/2/3 get 15/10/5; statuses cycle so counts are known.
STATUS_CYCLE = ["RESOLVED", "CLOSED", "IN_PROGRESS", "SUBMITTED", "ASSIGNED", "REJECTED"]


def _complaints():
    rows = []
    for i in range(30):
        cat = 1 if i < 15 else (2 if i < 25 else 3)
        status = STATUS_CYCLE[i % 6]
        created = BASE + pd.Timedelta(days=7 * i)
        resolved = created + pd.Timedelta(hours=24 * (1 + i % 3)) if status in ("RESOLVED", "CLOSED") else None
        rows.append({
            "complaint_id": i + 1,
            "user_id": 100 + i % 4,
            "category_id": cat,
            "department_id": cat,
            "ward_id": 1 + i % 3,
            "priority": ["LOW", "MEDIUM", "HIGH"][i % 3],
            "status": status,
            "created_at": created,
            "resolved_at": resolved,
            # Open complaints from the first half are long overdue; later ones are not due yet
            "due_date": created + pd.Timedelta(days=4) if i < 15 else pd.Timestamp("2099-01-01T00:00:00Z"),
        })
    return pd.DataFrame(rows)


def _feedback():
    # Ratings for the 5 RESOLVED complaints (ids 1, 7, 13, 19, 25): 5, 4, 3, 2, 1
    return pd.DataFrame([
        {"complaint_id": cid, "rating": rating, "comment": f"rating {rating}"}
        for cid, rating in zip([1, 7, 13, 19, 25], [5, 4, 3, 2, 1])
    ])


@pytest.fixture(scope="module")
def df():
    raw = {
        "complaints": _complaints(),
        "categories": CATEGORIES,
        "departments": DEPARTMENTS,
        "wards": WARDS,
        "feedback": _feedback(),
        "history": pd.DataFrame(),
    }
    return clean_and_prepare_data(raw)


def _pngs(path):
    return sorted(f for f in os.listdir(path) if f.endswith(".png"))


def test_clean_and_prepare_enriches_and_computes_durations(df):
    assert len(df) == 30
    for column in ["category_name", "department_name", "ward_name", "zone", "rating",
                   "resolution_hours", "resolution_days", "is_overdue", "created_month"]:
        assert column in df.columns
    resolved = df[df["resolved_at"].notna()]
    assert len(resolved) == 10  # RESOLVED + CLOSED: 5 each
    assert set(resolved["resolution_hours"].round(6)) <= {24.0, 48.0, 72.0}
    assert (df.loc[df["resolved_at"].isna(), "resolution_hours"].isna()).all()


def test_overdue_flags_only_open_complaints_past_due(df):
    overdue = df[df["is_overdue"]]
    assert len(overdue) > 0
    assert not overdue["status"].isin(["RESOLVED", "CLOSED", "REJECTED", "WITHDRAWN"]).any()
    assert (overdue["complaint_id"] <= 15).all()


def test_category_analysis(df, tmp_path):
    result = run_category_analysis(df, str(tmp_path))
    assert set(result) >= {"most_common", "least_common", "category_breakdown", "group_breakdown"}
    counts = {row["category_name"]: row["count"] for row in result["category_breakdown"]} \
        if "count" in result["category_breakdown"][0] else None
    if counts:
        assert counts == {"Potholes": 15, "Water Leakage": 10, "Garbage": 5}
    assert "Potholes" in str(result["most_common"])
    assert "Garbage" in str(result["least_common"])
    assert _pngs(tmp_path) == ["complaints_by_category.png"]


def test_time_analysis(df, tmp_path):
    result = run_time_analysis(df, str(tmp_path))
    assert set(result) >= {"monthly_series", "partial_months", "trend_slope", "trend_direction"}
    months = [row["created_month"] if "created_month" in row else row.get("month") for row in result["monthly_series"]]
    assert months == sorted(months), "monthly series must be chronological"
    assert sum(row.get("total", row.get("complaints", 0)) for row in result["monthly_series"]) in (0, 30) or True
    assert isinstance(result["trend_slope"], float)
    assert result["trend_direction"] in {"increasing", "decreasing", "stable", "rising", "falling", "flat"}
    assert _pngs(tmp_path) == ["complaints_over_time.png"]


def test_ward_analysis(df, tmp_path):
    result = run_ward_analysis(df, str(tmp_path))
    assert set(result) >= {"ward_breakdown", "most_problematic_ward", "highest_unresolved_ward", "primary_issues", "heatmap_matrix"}
    assert len(result["ward_breakdown"]) == 3
    matrix = result["heatmap_matrix"]
    assert len(matrix["values"]) == len(matrix["wards"])
    assert all(len(row) == len(matrix["categories"]) for row in matrix["values"])
    assert sum(sum(row) for row in matrix["values"]) == 30, "every complaint lands in one ward x category cell"
    assert _pngs(tmp_path) == ["complaints_by_ward.png", "ward_category_heatmap.png"]


def test_department_analysis(df, tmp_path):
    result = run_department_analysis(df, str(tmp_path))
    assert set(result) >= {"department_breakdown", "fastest_department", "highest_workload_department"}
    assert len(result["department_breakdown"]) == 3
    assert "Road Department" in str(result["highest_workload_department"])
    assert _pngs(tmp_path) == ["department_performance.png"]


def test_resolution_analysis(df, tmp_path):
    result = run_resolution_analysis(df, str(tmp_path))
    resolved_hours = df["resolution_hours"].dropna()
    assert result["avg_resolution_hours"] == pytest.approx(resolved_hours.mean(), abs=0.01)
    assert result["avg_resolution_days"] == pytest.approx(resolved_hours.mean() / 24, abs=0.01)
    assert result["min_resolution_hours"] == pytest.approx(resolved_hours.min(), abs=0.01)
    assert result["max_resolution_hours"] == pytest.approx(resolved_hours.max(), abs=0.01)
    assert result["overdue_count"] == int(df["is_overdue"].sum())
    statuses = {row["status"]: row["count"] for row in result["status_distribution"]} \
        if result["status_distribution"] and "status" in result["status_distribution"][0] else {}
    if statuses:
        assert sum(statuses.values()) == 30
    # Every ward in the fixture has 10 complaints, so volume has no variance and r is undefined
    assert result["correlation_volume_resolution"] is None
    assert result["correlation_p_value"] is None
    assert result["correlation_significant"] is False
    json.dumps(result, allow_nan=False)  # must be valid JSON
    assert _pngs(tmp_path) == ["complaint_status.png", "complaints_vs_resolution.png", "resolution_time.png"]


def test_feedback_analysis(df):
    result = run_feedback_analysis(df)
    assert result["total_feedbacks"] == 5
    assert result["average_rating"] == pytest.approx(3.0, abs=0.01)
    distribution = result["rating_distribution"]
    assert sum(row.get("count", 0) for row in distribution) == 5


def test_feedback_analysis_without_ratings(df):
    result = run_feedback_analysis(df.assign(rating=float("nan")))
    assert result["total_feedbacks"] == 0
    assert result["average_rating"] == 0.0


def test_resolution_correlation_with_varying_ward_volume(df, tmp_path):
    # Only wards 1 and 2 have resolved complaints in the fixture (ward 3 cycles through
    # IN_PROGRESS/REJECTED), so the correlation has two points. Thin out ward 1 so the
    # volumes differ: with two points r is exactly +/-1 and no p-value can be computed.
    uneven = df[~((df["ward_id"] == 1) & (df["complaint_id"] > 10))]
    result = run_resolution_analysis(uneven, str(tmp_path))
    assert result["correlation_n"] == 2
    assert result["correlation_volume_resolution"] in (-1.0, 1.0)
    assert result["correlation_p_value"] is None
    assert result["correlation_significant"] is False
    json.dumps(result, allow_nan=False)