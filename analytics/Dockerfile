FROM python:3.11-slim
WORKDIR /app
COPY analytics/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY analytics ./analytics
RUN useradd --create-home --uid 10001 appuser
USER appuser
EXPOSE 8000
CMD ["python", "-m", "uvicorn", "analytics.main:app", "--host", "0.0.0.0", "--port", "8000"]
