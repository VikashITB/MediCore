import io

from fastapi.testclient import TestClient

from analytics.main import app

API_KEY = "demo-analytics-key-change-me"
client = TestClient(app)
HEADERS = {"X-API-Key": API_KEY}


def test_health_and_authentication():
    assert client.get("/health").json()["status"] == "ok"
    assert client.post("/api/analytics/wait-times", json={"wait_times": []}).status_code == 401
    assert client.post("/api/analytics/wait-times", headers={"X-API-Key": "wrong"}, json={"wait_times": []}).status_code == 401


def test_appointment_utilization_calculation():
    response = client.post("/api/analytics/appointment-utilization", headers=HEADERS, json={"appointments": [
        {"appointment_id": "1", "status": "completed"}, {"appointment_id": "2", "status": "completed"},
        {"appointment_id": "3", "status": "cancelled"}, {"appointment_id": "4", "status": "no_show"},
    ]})
    assert response.status_code == 200
    assert response.json()["utilization_percentage"] == 50.0
    assert response.json()["cancelled"] == 1
    assert response.json()["no_shows"] == 1


def test_invalid_appointment_status_and_empty_dataset():
    invalid = client.post("/api/analytics/appointment-utilization", headers=HEADERS, json={"appointments": [{"appointment_id": "1", "status": "invalid"}]})
    assert invalid.status_code == 422
    empty = client.post("/api/analytics/appointment-utilization", headers=HEADERS, json={"appointments": []})
    assert empty.json()["valid_row_count"] == 0
    assert empty.json()["utilization_percentage"] == 0.0


def test_wait_times_and_department_summary():
    response = client.post("/api/analytics/wait-times", headers=HEADERS, json={"wait_times": [{"wait_minutes": 10, "department": "A"}, {"wait_minutes": 20, "department": "A"}, {"wait_minutes": 50, "department": "B"}]})
    data = response.json()
    assert data["average_wait_minutes"] == 26.67
    assert data["median_wait_minutes"] == 20.0
    assert data["maximum_wait_minutes"] == 50.0
    assert data["by_department"]["A"]["average_wait_minutes"] == 15.0


def test_lab_turnaround_and_boundaries():
    payload = {"lab_results": [{"test_type": "CBC", "ordered_at": "2025-01-01T10:00:00Z", "completed_at": "2025-01-01T11:00:00Z"}, {"test_type": "CBC", "ordered_at": "2025-01-01T10:00:00Z", "completed_at": "2025-01-01T12:00:00Z"}]}
    response = client.post("/api/analytics/lab-turnaround", headers=HEADERS, json=payload)
    assert response.json()["average_turnaround_minutes"] == 90.0
    assert response.json()["minimum_turnaround_minutes"] == 60.0
    invalid = client.post("/api/analytics/lab-turnaround", headers=HEADERS, json={"lab_results": [{"test_type": "CBC", "ordered_at": "2025-01-01T12:00:00Z", "completed_at": "2025-01-01T11:00:00Z"}]})
    assert invalid.status_code == 422


def test_population_summary():
    response = client.post("/api/analytics/population-summary", headers=HEADERS, json={"population": [{"age": 10, "department": "A", "appointment_count": 2}, {"age": 40, "department": "A", "appointment_count": 3}, {"age": 70, "department": "B", "appointment_count": 1}]})
    data = response.json()
    assert data["age_group_distribution"] == {"0-17": 1, "18-34": 0, "35-64": 1, "65+": 1}
    assert data["department_distribution"] == {"A": 2, "B": 1}
    assert data["appointment_volume"] == 6


def test_mixed_valid_invalid_csv_reports_rows():
    csv_data = "wait_minutes,department\n10,General Medicine\n-4,General Medicine\nnot-a-number,Laboratory\n"
    response = client.post("/api/analytics/wait-times", headers=HEADERS, files={"file": ("wait.csv", io.BytesIO(csv_data.encode()), "text/csv")})
    data = response.json()
    assert response.status_code == 200
    assert data["valid_row_count"] == 1
    assert [row["row_number"] for row in data["rejected_rows"]] == [3, 4]


def test_malformed_csv_is_safe():
    response = client.post("/api/analytics/wait-times", headers=HEADERS, files={"file": ("bad.csv", io.BytesIO(b"\xff\xfe"), "text/csv")})
    assert response.status_code == 200
    assert response.json()["valid_row_count"] == 0
    assert response.json()["rejected_rows"][0]["row_number"] == 1
