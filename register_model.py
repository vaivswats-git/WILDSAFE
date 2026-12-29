
import mlflow
import os

mlflow.set_tracking_uri("sqlite:///mlflow.db")
mlflow.set_experiment("WILDSAFE")

model_path = os.path.abspath("models/best.pt")

if not os.path.exists(model_path):
    raise FileNotFoundError(model_path)

with mlflow.start_run() as run:
    mlflow.log_artifact(model_path, artifact_path="model")
    run_id = run.info.run_id

print("Run ID:", run_id)

client = mlflow.tracking.MlflowClient()

artifacts = client.list_artifacts(run_id, "model")
print("Logged artifacts:", [a.path for a in artifacts])

model_uri = f"runs:/{run_id}/model"

try:
    client.create_registered_model("WILDSAFE_YOLO")
except Exception:
    pass

version = client.create_model_version(
    name="WILDSAFE_YOLO",
    source=model_uri,
    run_id=run_id
)

print("Model registered successfully!")
print("Model version:", version.version)
