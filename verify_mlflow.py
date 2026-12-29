
import mlflow
from mlflow.tracking import MlflowClient
from ultralytics import YOLO

mlflow.set_tracking_uri("sqlite:///mlflow.db")

client = MlflowClient()

# Check registered model
model = client.get_registered_model("WILDSAFE_YOLO")
print("Model:", model.name)

# Check version
version = client.get_model_version("WILDSAFE_YOLO", "1")
print("Version:", version.version)
print("Status:", version.status)
print("Source:", version.source)

# Download model artifact
model_path = mlflow.artifacts.download_artifacts(
    run_id=version.run_id,
    artifact_path="model/best.pt"
)

# Load YOLO model
yolo = YOLO(model_path)

print("YOLO model loaded successfully!")
print("MLflow verification completed!")
