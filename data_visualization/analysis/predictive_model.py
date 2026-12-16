import os
import math
import numpy as np
import pandas as pd
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, Optional

from sklearn.pipeline import Pipeline
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, r2_score

SLA_TARGET_HOURS: Dict[str, float] = {
    "CRITICAL": 24.0,
    "HIGH": 48.0,
    "MEDIUM": 96.0,
    "LOW": 168.0,
}

PRIORITY_NUMERIC: Dict[str, int] = {
    "CRITICAL": 1,
    "HIGH": 2,
    "MEDIUM": 3,
    "LOW": 4,
}


def prepare_training_features(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.Series]:
    """
    Extracts predictive features and resolution duration (in hours) from resolved complaints.
    Filters invalid records and extreme outliers (> 90 days or < 0.5 hours).
    """
    if df is None or df.empty:
        return pd.DataFrame(), pd.Series(dtype=float)

    # Filter to complaints that reached resolved state
    resolved = df[df["status"].isin(["RESOLVED", "CLOSED"])].copy()
    if resolved.empty:
        return pd.DataFrame(), pd.Series(dtype=float)

    # Convert timestamps
    resolved["created_dt"] = pd.to_datetime(resolved["created_at"], errors="coerce", utc=True)
    resolved["resolved_dt"] = pd.to_datetime(resolved["resolved_at"], errors="coerce", utc=True)

    # Keep records with valid timestamps and positive duration
    valid = resolved[resolved["created_dt"].notna() & resolved["resolved_dt"].notna()].copy()
    if valid.empty:
        return pd.DataFrame(), pd.Series(dtype=float)

    valid["duration_hours"] = (
        (valid["resolved_dt"] - valid["created_dt"]).dt.total_seconds() / 3600.0
    )

    # Clip realistic municipal boundaries: 30 minutes to 90 days (2160 hours)
    valid = valid[(valid["duration_hours"] >= 0.5) & (valid["duration_hours"] <= 2160.0)]
    if len(valid) < 5:
        return pd.DataFrame(), pd.Series(dtype=float)

    features = pd.DataFrame()
    features["category_id"] = valid["category_id"].fillna(0).astype(str)
    features["ward_id"] = valid["ward_id"].fillna(0).astype(str)
    features["priority_val"] = (
        valid["priority"].str.upper().map(PRIORITY_NUMERIC).fillna(3).astype(int)
    )
    features["hour_of_day"] = valid["created_dt"].dt.hour.fillna(12).astype(int)
    features["day_of_week"] = valid["created_dt"].dt.dayofweek.fillna(0).astype(int)
    features["title_length"] = valid["title"].fillna("").str.len().astype(int)

    return features, valid["duration_hours"]


class ResolutionPredictor:
    def __init__(self):
        self.model: Optional[Pipeline] = None
        self.trained_at: Optional[datetime] = None
        self.training_samples: int = 0
        self.mae: float = 0.0
        self.r2: float = 0.0
        self.known_categories: set[str] = set()
        self.known_wards: set[str] = set()

    def train(self, df_complaints: pd.DataFrame) -> Dict[str, Any]:
        """
        Trains the Ridge regression pipeline on resolved complaints.
        """
        X, y = prepare_training_features(df_complaints)
        if len(X) < 10:
            self.model = None
            self.training_samples = len(X)
            return {
                "success": False,
                "reason": "Insufficient resolved complaint history (< 10 records). Falling back to SLA defaults.",
                "samples": len(X),
            }

        self.known_categories = set(X["category_id"].unique())
        self.known_wards = set(X["ward_id"].unique())

        cat_features = ["category_id", "ward_id"]
        num_features = ["priority_val", "hour_of_day", "day_of_week", "title_length"]

        preprocessor = ColumnTransformer(
            transformers=[
                ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), cat_features),
                ("num", StandardScaler(), num_features),
            ]
        )

        pipeline = Pipeline([
            ("preprocessor", preprocessor),
            ("regressor", Ridge(alpha=1.0)),
        ])

        pipeline.fit(X, y)
        preds = pipeline.predict(X)

        self.model = pipeline
        self.trained_at = datetime.now(timezone.utc)
        self.training_samples = len(X)
        self.mae = float(round(mean_absolute_error(y, preds), 2))
        self.r2 = float(round(r2_score(y, preds), 4))

        return {
            "success": True,
            "samples": self.training_samples,
            "mae_hours": self.mae,
            "r2_score": self.r2,
            "trained_at": self.trained_at.isoformat(),
        }

    def predict(self, complaint: Dict[str, Any]) -> Dict[str, Any]:
        """
        Predicts resolution hours for a given complaint dictionary.
        """
        priority_str = str(complaint.get("priority", "MEDIUM")).upper()
        sla_hours = SLA_TARGET_HOURS.get(priority_str, 96.0)
        priority_val = PRIORITY_NUMERIC.get(priority_str, 3)

        category_id = str(complaint.get("category_id", "0"))
        ward_id = str(complaint.get("ward_id", "0"))
        title = str(complaint.get("title", ""))

        # Created time parsing
        raw_created = complaint.get("created_at")
        if raw_created:
            try:
                if isinstance(raw_created, datetime):
                    created_dt = raw_created.astimezone(timezone.utc)
                else:
                    created_dt = pd.to_datetime(raw_created, utc=True)
            except Exception:
                created_dt = datetime.now(timezone.utc)
        else:
            created_dt = datetime.now(timezone.utc)

        hour_of_day = getattr(created_dt, "hour", 12)
        day_of_week = getattr(created_dt, "weekday", lambda: 0)()

        # If model is unavailable or untrained, use SLA targets
        if self.model is None:
            predicted_hours = sla_hours
            confidence = "low"
            factors = [
                f"SLA Target Default: {priority_str} priority ({int(sla_hours)}h standard)",
                "Insufficient historical model training data",
            ]
            model_used = "SLA_Baseline"
        else:
            input_df = pd.DataFrame([{
                "category_id": category_id,
                "ward_id": ward_id,
                "priority_val": priority_val,
                "hour_of_day": hour_of_day,
                "day_of_week": day_of_week,
                "title_length": len(title),
            }])

            raw_pred = float(self.model.predict(input_df)[0])
            # Blend prediction with SLA target (70% model, 30% SLA prior) for stability
            blended_pred = 0.7 * raw_pred + 0.3 * sla_hours
            # Clamp between 2 hours and 720 hours (30 days)
            predicted_hours = float(np.clip(blended_pred, 2.0, 720.0))

            # Confidence determination
            has_cat = category_id in self.known_categories
            has_ward = ward_id in self.known_wards
            if has_cat and has_ward and self.r2 > 0.3:
                confidence = "high"
            elif has_cat or has_ward:
                confidence = "medium"
            else:
                confidence = "low"

            factors = [
                f"Priority weight: {priority_str}",
                f"Category historical benchmark: {'Known pattern' if has_cat else 'General municipal average'}",
                f"Ward logistics: {'Active ward profile' if has_ward else 'Standard regional delivery'}",
            ]
            model_used = "RidgeRegression_ML"

        estimated_hours = round(float(predicted_hours), 1)
        estimated_days = round(estimated_hours / 24.0, 1)

        # Projected completion date
        completion_dt = created_dt + timedelta(hours=estimated_hours)

        return {
            "estimated_hours": estimated_hours,
            "estimated_days": estimated_days,
            "estimated_completion_date": completion_dt.isoformat(),
            "confidence": confidence,
            "sla_target_hours": int(sla_hours),
            "model_type": model_used,
            "factors": factors,
        }


# Global singleton predictor instance
_predictor = ResolutionPredictor()


def get_predictor() -> ResolutionPredictor:
    return _predictor


def train_resolution_model(df_complaints: pd.DataFrame) -> Dict[str, Any]:
    return _predictor.train(df_complaints)


def predict_resolution_time(complaint: Dict[str, Any]) -> Dict[str, Any]:
    return _predictor.predict(complaint)
