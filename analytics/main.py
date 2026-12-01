import json
from collections.abc import Callable
from typing import Any, TypeVar

from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ValidationError

from .config import get_settings
from .csv_utils import parse_csv_rows
from .models import AppointmentRecord, LabRecord, PopulationRecord, WaitTimeRecord
from .security import require_api_key
from .services import appointment_utilization, lab_turnaround, population_summary, wait_time_analytics

app = FastAPI(title="MediCore Synthetic Analytics", version="0.1.0", description="Internal/demo operational analytics only; synthetic data required.")
T = TypeVar("T", bound=BaseModel)


def safe_validation_details(error: ValidationError | RequestValidationError) -> list[dict[str, Any]]:
    return [{"loc": [str(part) for part in item.get("loc", [])], "message": item.get("msg", "Invalid value"), "type": item.get("type", "validation_error")} for item in error.errors()]


@app.exception_handler(RequestValidationError)
async def request_validation_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(status_code=422, content={"error": {"code": "VALIDATION_ERROR", "message": "Request data is invalid", "details": safe_validation_details(exc)}})


@app.exception_handler(Exception)
async def safe_error_handler(_request: Request, _exc: Exception) -> JSONResponse:
    return JSONResponse(status_code=500, content={"error": {"code": "INTERNAL_ERROR", "message": "Analytics request could not be processed"}})


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "medicore-analytics", "mode": "synthetic-demo"}


async def load_records(request: Request, file: UploadFile | None, model: type[T], payload_key: str) -> tuple[list[T], list[Any]]:
    settings = get_settings()
    content_length = request.headers.get("content-length")
    if content_length and int(content_length) > settings.analytics_max_body_bytes:
        raise HTTPException(status_code=413, detail="Analytics input is too large")
    if file:
        content = await file.read(settings.analytics_max_body_bytes + 1)
        if len(content) > settings.analytics_max_body_bytes:
            raise HTTPException(status_code=413, detail="Analytics input is too large")
        return parse_csv_rows(content, model)
    try:
        body = await request.json()
    except json.JSONDecodeError as error:
        raise HTTPException(status_code=400, detail="Request body must be valid JSON or CSV") from error
    if isinstance(body, list):
        rows = body
    elif isinstance(body, dict) and isinstance(body.get(payload_key), list):
        rows = body[payload_key]
    else:
        raise HTTPException(status_code=422, detail=f"Expected a '{payload_key}' array")
    try:
        return [model.model_validate(row) for row in rows], []
    except ValidationError as error:
        raise HTTPException(status_code=422, detail=safe_validation_details(error)) from error


@app.post("/api/analytics/appointment-utilization", dependencies=[Depends(require_api_key)])
async def appointment_utilization_endpoint(request: Request, file: UploadFile | None = File(default=None)):
    records, rejected = await load_records(request, file, AppointmentRecord, "appointments")
    return appointment_utilization(records, rejected)


@app.post("/api/analytics/wait-times", dependencies=[Depends(require_api_key)])
async def wait_times_endpoint(request: Request, file: UploadFile | None = File(default=None)):
    records, rejected = await load_records(request, file, WaitTimeRecord, "wait_times")
    return wait_time_analytics(records, rejected)


@app.post("/api/analytics/lab-turnaround", dependencies=[Depends(require_api_key)])
async def lab_turnaround_endpoint(request: Request, file: UploadFile | None = File(default=None)):
    records, rejected = await load_records(request, file, LabRecord, "lab_results")
    return lab_turnaround(records, rejected)


@app.post("/api/analytics/population-summary", dependencies=[Depends(require_api_key)])
async def population_summary_endpoint(request: Request, file: UploadFile | None = File(default=None)):
    records, rejected = await load_records(request, file, PopulationRecord, "population")
    return population_summary(records, rejected)
