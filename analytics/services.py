from collections.abc import Iterable

import pandas as pd

from .models import (
    AppointmentAnalyticsResponse,
    AppointmentRecord,
    LabRecord,
    LabTurnaroundResponse,
    PopulationRecord,
    PopulationSummaryResponse,
    RejectedRow,
    WaitTimeAnalyticsResponse,
    WaitTimeRecord,
)


def appointment_utilization(records: Iterable[AppointmentRecord], rejected: list[RejectedRow] | None = None) -> AppointmentAnalyticsResponse:
    items = list(records)
    frame = pd.DataFrame([item.model_dump() for item in items])
    counts = frame["status"].value_counts() if not frame.empty else pd.Series(dtype="int64")
    total = len(items)
    completed = int(counts.get("completed", 0))
    return AppointmentAnalyticsResponse(
        valid_row_count=total, rejected_rows=rejected or [], total_scheduled=total,
        completed=completed, cancelled=int(counts.get("cancelled", 0)), no_shows=int(counts.get("no_show", 0)),
        utilization_percentage=round((completed / total) * 100, 2) if total else 0.0,
    )


def wait_time_analytics(records: Iterable[WaitTimeRecord], rejected: list[RejectedRow] | None = None) -> WaitTimeAnalyticsResponse:
    items = list(records)
    frame = pd.DataFrame([item.model_dump() for item in items])
    values = frame["wait_minutes"] if not frame.empty else pd.Series(dtype="float64")
    grouped: dict[str, dict[str, float | int]] = {}
    if not frame.empty:
        for department, group in frame.groupby(frame["department"].fillna("Unspecified")):
            series = group["wait_minutes"]
            grouped[str(department)] = {"count": int(series.count()), "average_wait_minutes": round(float(series.mean()), 2), "median_wait_minutes": round(float(series.median()), 2), "maximum_wait_minutes": round(float(series.max()), 2)}
    return WaitTimeAnalyticsResponse(valid_row_count=len(items), rejected_rows=rejected or [], count=len(items), average_wait_minutes=round(float(values.mean()), 2) if len(values) else 0.0, median_wait_minutes=round(float(values.median()), 2) if len(values) else 0.0, maximum_wait_minutes=round(float(values.max()), 2) if len(values) else 0.0, by_department=grouped)


def lab_turnaround(records: Iterable[LabRecord], rejected: list[RejectedRow] | None = None) -> LabTurnaroundResponse:
    items = list(records)
    durations = [(item.completed_at - item.ordered_at).total_seconds() / 60 for item in items]
    frame = pd.DataFrame({"test_type": [item.test_type for item in items], "turnaround": durations})
    grouped: dict[str, dict[str, float | int]] = {}
    if not frame.empty:
        for test_type, group in frame.groupby("test_type"):
            series = group["turnaround"]
            grouped[str(test_type)] = {"count": int(series.count()), "average_turnaround_minutes": round(float(series.mean()), 2), "median_turnaround_minutes": round(float(series.median()), 2)}
    series = frame["turnaround"] if not frame.empty else pd.Series(dtype="float64")
    return LabTurnaroundResponse(valid_row_count=len(items), rejected_rows=rejected or [], count=len(items), average_turnaround_minutes=round(float(series.mean()), 2) if len(series) else 0.0, median_turnaround_minutes=round(float(series.median()), 2) if len(series) else 0.0, minimum_turnaround_minutes=round(float(series.min()), 2) if len(series) else 0.0, maximum_turnaround_minutes=round(float(series.max()), 2) if len(series) else 0.0, by_test_type=grouped)


def population_summary(records: Iterable[PopulationRecord], rejected: list[RejectedRow] | None = None) -> PopulationSummaryResponse:
    items = list(records)
    frame = pd.DataFrame([item.model_dump() for item in items])
    groups = {"0-17": 0, "18-34": 0, "35-64": 0, "65+": 0}
    for age in frame["age"] if not frame.empty else []:
        key = "0-17" if age <= 17 else "18-34" if age <= 34 else "35-64" if age <= 64 else "65+"
        groups[key] += 1
    departments = frame["department"].fillna("Unspecified").value_counts().to_dict() if not frame.empty else {}
    return PopulationSummaryResponse(valid_row_count=len(items), rejected_rows=rejected or [], count=len(items), age_group_distribution=groups, department_distribution={str(k): int(v) for k, v in departments.items()}, appointment_volume=int(frame["appointment_count"].sum()) if not frame.empty else 0, average_age=round(float(frame["age"].mean()), 2) if not frame.empty else 0.0, minimum_age=int(frame["age"].min()) if not frame.empty else None, maximum_age=int(frame["age"].max()) if not frame.empty else None)
