# MediCore synthetic analytics service

This is an internal/demo FastAPI service for operational analytics over synthetic hospital data. It does not generate diagnoses, treatment recommendations or clinical predictions.

## Setup and run

From the repository root in PowerShell:

```powershell
py -3.11 -m venv .venv
.\\.venv\\Scripts\\Activate.ps1
python -m pip install -r analytics\\requirements.txt
Copy-Item analytics\\.env.example analytics\\.env
python -m uvicorn analytics.main:app --host 0.0.0.0 --port 8000
```

Swagger is available at `http://localhost:8000/docs`.

Run tests and checks:

```powershell
python -m pytest analytics\\tests -q
python -m compileall -q analytics
python -m pip check
```

Set `ANALYTICS_API_KEY` to a long internal key before sharing the service. Requests to analytics endpoints require the `X-API-Key` header. The development fallback key is only for local synthetic demonstrations.

## Endpoints

- `GET /health`
- `POST /api/analytics/appointment-utilization`
- `POST /api/analytics/wait-times`
- `POST /api/analytics/lab-turnaround`
- `POST /api/analytics/population-summary`

JSON requests use an endpoint-specific array key, such as `appointments`, `wait_times`, `lab_results` or `population`. The same POST endpoints accept a multipart CSV upload using the `file` field. CSV responses include `valid_row_count` and rejected row numbers/reasons; one malformed row does not discard valid rows.

Example:

```powershell
$headers = @{ "X-API-Key" = "replace-with-a-long-internal-analytics-key" }
$body = @{ appointments = @(
  @{ appointment_id = "DEMO-1"; status = "completed" },
  @{ appointment_id = "DEMO-2"; status = "cancelled" },
  @{ appointment_id = "DEMO-3"; status = "no_show" }
) } | ConvertTo-Json -Depth 5
Invoke-RestMethod -Uri http://localhost:8000/api/analytics/appointment-utilization -Method Post -Headers $headers -ContentType "application/json" -Body $body
```

When containerized, the Express API calls `http://analytics:8000/api/analytics/appointment-utilization` through the authenticated proxy at `POST /api/analytics/appointment-utilization`. The API owns the internal key and applies a configurable timeout; the browser never receives the analytics secret.
