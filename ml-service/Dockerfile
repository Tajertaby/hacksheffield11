FROM python:3.12-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
ENV ML_DB_PATH=/data/ml-service.sqlite3
RUN mkdir -p /data && useradd --create-home ml && chown ml /data
USER ml
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
