
from pydantic import BaseModel
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pathlib import Path
from datetime import datetime
from ultralytics import YOLO
import numpy as np
import cv2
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

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(exist_ok=True)

MODEL_PATH = BASE_DIR / "models" / "best.pt"

DETECTIONS_FILE = DATA_DIR / "detections.json"
ALERTS_FILE = DATA_DIR / "alerts.json"

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("WILDSAFE")

model = None


def get_model():
    global model

    if model is None:
        if not MODEL_PATH.exists():
            raise HTTPException(500, "YOLO model not found")
        model = YOLO(str(MODEL_PATH))

    return model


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


@app.post("/detect-frame")
async def detect_frame(file: UploadFile = File(...)):
    contents = await file.read()

    image = cv2.imdecode(
        np.frombuffer(contents, np.uint8),
        cv2.IMREAD_COLOR
    )

    if image is None:
        raise HTTPException(400, "Invalid image")

    try:
        results = get_model().predict(
            image,
            imgsz=640,
            conf=0.25,
            device="cpu",
            verbose=False
        )

        detections = []

        for result in results:
            for box in result.boxes:
                class_id = int(box.cls[0])
                confidence = float(box.conf[0])

                detections.append({
                    "animal": result.names[class_id],
                    "confidence": round(confidence, 4),
                    "box": [
                        round(float(x), 2)
                        for x in box.xyxy[0].tolist()
                    ]
                })

        return {"detections": detections}

    except HTTPException:
        raise
    except Exception as error:
        logger.exception("YOLO inference failed")
        raise HTTPException(500, "YOLO inference failed")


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
