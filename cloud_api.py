from pydantic import BaseModel
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pathlib import Path
from datetime import datetime
import json
import logging

app = FastAPI(title="WILDSAFE Cloud API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATA_DIR = Path("data")
DATA_DIR.mkdir(exist_ok=True)

DETECTIONS_FILE = DATA_DIR / "detections.json"
ALERTS_FILE = DATA_DIR / "alerts.json"

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("WILDSAFE")


def read_records(file_path):
    if not file_path.exists():
        return []

    try:
        with open(file_path, "r", encoding="utf-8") as file:
            return json.load(file)
    except (json.JSONDecodeError, OSError):
        return []


def save_record(file_path, record):
    records = read_records(file_path)
    record.setdefault("timestamp", datetime.now().isoformat())
    records.append(record)

    with open(file_path, "w", encoding="utf-8") as file:
        json.dump(records, file, indent=4)


@app.get("/")
def home():
    return {"message": "WILDSAFE Cloud API is running"}


@app.get("/health")
def health():
    return {"status": "online", "service": "WILDSAFE Cloud API"}


@app.get("/detections")
def get_detections():
    return read_records(DETECTIONS_FILE)


@app.post("/detections")
def create_detection(record: dict):
    save_record(DETECTIONS_FILE, record)
    logger.info("Detection recorded: %s", record.get("animal"))
    return {"message": "Detection saved", "record": record}


@app.get("/alerts")
def get_alerts():
    return read_records(ALERTS_FILE)


@app.post("/alerts")
def create_alert(record: dict):
    save_record(ALERTS_FILE, record)
    logger.warning("Alert generated: %s", record.get("animal"))
    return {"message": "Alert saved", "record": record}

class PreferenceRequest(BaseModel):
    preference: str

alarm_preference = "life"

@app.post("/alarm/preference")
def update_alarm_preference(data: PreferenceRequest):
    global alarm_preference

    if data.preference not in ["life", "crop", "both"]:
        return {"status": "error", "message": "Invalid preference"}

    alarm_preference = data.preference

    logger.info("Alarm preference updated: %s", alarm_preference)

    return {
        "status": "success",
        "preference": alarm_preference
    }