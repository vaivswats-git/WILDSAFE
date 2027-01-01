
from pydantic import BaseModel
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pathlib import Path
from datetime import datetime, timedelta
from ultralytics import YOLO
import numpy as np
import cv2
import json
import logging
import uuid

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

# Cooldown tracking
recent_alerts = {}
DETECTION_COOLDOWN = 30
ALERT_COOLDOWN = 30

# Prototype animal categories
CROP_ANIMALS = ["deer", "elephant"]
LIFE_ANIMALS = ["elephant", "lion", "tiger"]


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
            data = json.load(file)
            return data if isinstance(data, list) else []
    except (json.JSONDecodeError, OSError):
        return []


def save_record(file_path, record):
    records = read_records(file_path)

    record.setdefault("timestamp", datetime.now().isoformat())
    records.append(record)

    with open(file_path, "w", encoding="utf-8") as file:
        json.dump(records, file, indent=4)


def generate_alert(animal, category, confidence):
    now = datetime.now()
    key = f"alert_{animal.lower()}_{category}"

    previous = recent_alerts.get(key)

    if previous and now - previous < timedelta(seconds=ALERT_COOLDOWN):
        return False

    risk = 80 if animal.lower() in ["lion", "tiger"] else 65

    if category == "crop":
        message = f"{animal} detected. Potential crop damage risk."
        action = "Monitor the area and protect nearby crops."
        life_risk = None
        crop_risk = risk

    else:
        message = f"{animal} detected. Potential life safety risk."
        action = "Maintain a safe distance and avoid approaching the animal."
        life_risk = risk
        crop_risk = None

    record = {
        "id": str(uuid.uuid4()),
        "animal": animal,
        "category": category,
        "confidence": round(confidence, 4),
        "lifeRisk": life_risk,
        "cropRisk": crop_risk,
        "zone": "Zone unavailable",
        "message": message,
        "action": action,
        "timestamp": now.isoformat()
    }

    save_record(ALERTS_FILE, record)
    recent_alerts[key] = now

    logger.warning(
        "Alert generated: %s - %s",
        animal,
        category
    )

    return True


@app.get("/")
def home():
    return {
        "message": "WILDSAFE Cloud API is running"
    }


@app.get("/health")
def health():
    return {
        "status": "online",
        "service": "WILDSAFE Cloud API"
    }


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
        new_alerts = []

        for result in results:
            for box in result.boxes:

                class_id = int(box.cls[0])
                confidence = float(box.conf[0])
                animal = result.names[class_id]
                animal_lower = animal.lower()

                now = datetime.now()

                detection = {
                    "id": str(uuid.uuid4()),
                    "animal": animal,
                    "confidence": round(confidence, 4),
                    "risk": (
                        80 if animal_lower in ["lion", "tiger"]
                        else 65 if animal_lower == "elephant"
                        else 40
                    ),
                    "zone": "Zone unavailable",
                    "timestamp": now.isoformat(),
                    "box": [
                        round(float(x), 2)
                        for x in box.xyxy[0].tolist()
                    ]
                }

                detections.append(detection)

                # Save detection once per animal per cooldown
                detection_key = f"detection_{animal_lower}"
                previous = recent_alerts.get(detection_key)

                if (
                    not previous
                    or now - previous >= timedelta(
                        seconds=DETECTION_COOLDOWN
                    )
                ):
                    save_record(DETECTIONS_FILE, detection)
                    recent_alerts[detection_key] = now

                    logger.info(
                        "Detection saved: %s",
                        animal
                    )

                # Life safety alert
                if animal_lower in LIFE_ANIMALS:

                    if generate_alert(
                        animal,
                        "life",
                        confidence
                    ):
                        new_alerts.append({
                            "animal": animal,
                            "category": "life"
                        })

                # Crop protection alert
                if animal_lower in CROP_ANIMALS:

                    if generate_alert(
                        animal,
                        "crop",
                        confidence
                    ):
                        new_alerts.append({
                            "animal": animal,
                            "category": "crop"
                        })

        return {
            "detections": detections,
            "new_alerts": new_alerts
        }

    except HTTPException:
        raise

    except Exception:
        logger.exception("YOLO inference failed")
        raise HTTPException(
            500,
            "YOLO inference failed"
        )


@app.get("/detections")
def get_detections():
    return read_records(DETECTIONS_FILE)


@app.post("/detections")
def create_detection(record: dict):
    save_record(DETECTIONS_FILE, record)

    logger.info(
        "Detection recorded: %s",
        record.get("animal")
    )

    return {
        "message": "Detection saved",
        "record": record
    }


@app.get("/alerts")
def get_alerts():
    return read_records(ALERTS_FILE)


@app.post("/alerts")
def create_alert(record: dict):
    save_record(ALERTS_FILE, record)

    logger.warning(
        "Alert generated: %s",
        record.get("animal")
    )

    return {
        "message": "Alert saved",
        "record": record
    }


class PreferenceRequest(BaseModel):
    preference: str


alarm_preference = "life"


@app.post("/alarm/preference")
def update_alarm_preference(data: PreferenceRequest):
    global alarm_preference

    if data.preference not in ["life", "crop", "both"]:
        return {
            "status": "error",
            "message": "Invalid preference"
        }

    alarm_preference = data.preference

    logger.info(
        "Alarm preference updated: %s",
        alarm_preference
    )

    return {
        "status": "success",
        "preference": alarm_preference
    }
