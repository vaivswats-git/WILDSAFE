
import mlflow
from ultralytics import YOLO

mlflow.set_tracking_uri("sqlite:///mlflow.db")

model_uri = "models:/WILDSAFE_YOLO/1"

model_path = mlflow.artifacts.download_artifacts(
    run_id="191c16a42fcb4be4a36ed5ea333b6281",
    artifact_path="model/best.pt"
)

model = YOLO(model_path)

image_path = "test.jpg"

results = model.predict(
    source=image_path,
    conf=0.5,
    save=True
)

for r in results:
    print("Detected classes:", r.boxes.cls.tolist())
    print("Confidence:", r.boxes.conf.tolist())

print("Prediction completed!")
