from datetime import datetime
from enum import Enum
from typing import Any, Generic, TypeVar

from pydantic import BaseModel, ConfigDict, Field, field_validator


class AppointmentStatus(str, Enum):
    scheduled = "scheduled"
    checked_in = "checked_in"
    in_progress = "in_progress"
    completed = "completed"
    cancelled = "cancelled"
    no_show = "no_show"


class AppointmentRecord(BaseModel):
    model_config = ConfigDict(extra="ignore")
    appointment_id: str = Field(min_length=1, max_length=100)
    status: AppointmentStatus
    department: str | None = Field(default=None, max_length=120)


class WaitTimeRecord(BaseModel):
    model_config = ConfigDict(extra="ignore")
    wait_minutes: float = Field(ge=0, le=7 * 24 * 60)
    department: str | None = Field(default=None, max_length=120)


class LabRecord(BaseModel):
    model_config = ConfigDict(extra="ignore")
    test_type: str = Field(min_length=1, max_length=120)
    ordered_at: datetime
    completed_at: datetime

    @field_validator("completed_at")
    @classmethod
    def completed_after_ordered(cls, value: datetime, info: Any) -> datetime:
        ordered = info.data.get("ordered_at")
        if ordered and value < ordered:
            raise ValueError("completed_at cannot be before ordered_at")
        return value


class PopulationRecord(BaseModel):
    model_config = ConfigDict(extra="ignore")
    age: int = Field(ge=0, le=130)
    department: str | None = Field(default=None, max_length=120)
    appointment_count: int = Field(default=0, ge=0, le=100000)


T = TypeVar("T")


class RejectedRow(BaseModel):
    row_number: int
    reason: str


class DatasetResponse(BaseModel, Generic[T]):
    valid_row_count: int
    rejected_rows: list[RejectedRow] = []


class AppointmentAnalyticsResponse(DatasetResponse[AppointmentRecord]):
    total_scheduled: int
    completed: int
    cancelled: int
    no_shows: int
    utilization_percentage: float


class WaitTimeAnalyticsResponse(DatasetResponse[WaitTimeRecord]):
    count: int
    average_wait_minutes: float
    median_wait_minutes: float
    maximum_wait_minutes: float
    by_department: dict[str, dict[str, float | int]]


class LabTurnaroundResponse(DatasetResponse[LabRecord]):
    count: int
    average_turnaround_minutes: float
    median_turnaround_minutes: float
    minimum_turnaround_minutes: float
    maximum_turnaround_minutes: float
    by_test_type: dict[str, dict[str, float | int]]


class PopulationSummaryResponse(DatasetResponse[PopulationRecord]):
    count: int
    age_group_distribution: dict[str, int]
    department_distribution: dict[str, int]
    appointment_volume: int
    average_age: float
    minimum_age: int | None
    maximum_age: int | None
