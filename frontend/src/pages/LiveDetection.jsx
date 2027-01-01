
import { useEffect, useRef, useState } from "react";
import {
  Camera,
  ScanEye,
  Activity,
  MapPin,
  CircleDot,
  Play,
  Square,
  ArrowLeft,
  RefreshCw
} from "lucide-react";

const API = "https://wildsafe-1.onrender.com";

function LiveDetection({ onNavigate }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const busyRef = useRef(false);

  const [cameraRunning, setCameraRunning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [detections, setDetections] = useState([]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setCameraRunning(false);
    setDetections([]);
    setError("");
    busyRef.current = false;
  };

  const startCamera = async () => {
    setLoading(true);
    setError("");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user"
        },
        audio: false
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setCameraRunning(true);
    } catch (err) {
      console.error("Camera error:", err);

      setError(
        "Unable to access webcam. Allow camera permission and try again."
      );

      stopCamera();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!cameraRunning) return;

    const detect = async () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (
        busyRef.current ||
        !video ||
        !canvas ||
        video.readyState < 2
      ) {
        return;
      }

      busyRef.current = true;

      try {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;

        const context = canvas.getContext("2d");
        context.drawImage(video, 0, 0);

        const blob = await new Promise((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", 0.8)
        );

        if (!blob) return;

        const formData = new FormData();
        formData.append("file", blob, "wildlife-frame.jpg");

        const response = await fetch(`${API}/detect-frame`, {
          method: "POST",
          body: formData
        });

        if (!response.ok) {
          throw new Error("YOLO detection request failed.");
        }

        const data = await response.json();
        setDetections(data.detections || []);
      } catch (err) {
        console.error("Detection error:", err);
        setError("Unable to connect to the YOLO detection service.");
      } finally {
        busyRef.current = false;
      }
    };

    const interval = setInterval(detect, 1000);

    return () => clearInterval(interval);
  }, [cameraRunning]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const animalNames = [
    ...new Set(detections.map((item) => item.animal))
  ];

  return (
    <section className="dashboard-main">

      <button
        className="history-back"
        onClick={() => onNavigate?.("home")}
      >
        <ArrowLeft size={18} />
        Back to Home
      </button>

      <header className="dashboard-header">
        <div>
          <p className="eyebrow">WILDSAFE / PROTOTYPE DEMO</p>
          <h1>Live Detection</h1>
          <p className="muted">
            Real-time wildlife identification and zone monitoring.
          </p>
        </div>

        <div className="system-status">
          <span
            className={`status-dot ${
              cameraRunning ? "camera-active" : ""
            }`}
          />
          {cameraRunning ? "CAMERA LIVE" : "CAMERA STANDBY"}
        </div>
      </header>

      <div className="panel camera-panel">

        <div className="panel-heading">
          <div>
            <h3>Primary Camera Feed</h3>
            <p>Cloud YOLO wildlife detection engine</p>
          </div>

          <span
            className={`live-tag ${
              cameraRunning ? "camera-live-tag" : ""
            }`}
          >
            {cameraRunning ? "● LIVE" : "● OFFLINE"}
          </span>
        </div>

        <div className="camera-placeholder live-camera">

          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="wildsafe-live-feed"
            style={{
              display: cameraRunning ? "block" : "none",
              width: "100%",
              height: "100%",
              objectFit: "contain"
            }}
          />

          <canvas
            ref={canvasRef}
            style={{ display: "none" }}
          />

          {!cameraRunning && (
            <div className="camera-waiting">
              <Camera size={48} />
              <h3>Camera is on standby</h3>
              <p>
                Start the camera to begin real-time wildlife detection.
              </p>
            </div>
          )}

        </div>

        <div className="camera-controls">

          {!cameraRunning ? (
            <button
              className="camera-start-button"
              onClick={startCamera}
              disabled={loading}
            >
              {loading ? (
                <RefreshCw size={18} className="camera-spinner" />
              ) : (
                <Play size={18} />
              )}
              {loading ? "Starting..." : "Start Camera"}
            </button>
          ) : (
            <button
              className="camera-stop-button"
              onClick={stopCamera}
              disabled={loading}
            >
              <Square size={17} />
              Stop Camera
            </button>
          )}

        </div>

        {error && (
          <p className="camera-error">{error}</p>
        )}

      </div>

      <div className="dashboard-grid detection-details">

        <div className="panel">
          <div className="panel-heading">
            <h3>Detection Information</h3>
            <ScanEye />
          </div>

          <div className="detail-row">
            <span>Detected Animal</span>
            <strong>
              {animalNames.length
                ? animalNames.join(", ")
                : "None"}
            </strong>
          </div>

          <div className="detail-row">
            <span>Confidence Score</span>
            <strong>
              {detections.length
                ? `${(Math.max(...detections.map(
                    (item) => item.confidence
                  )) * 100).toFixed(2)}%`
                : "--"}
            </strong>
          </div>

          <div className="detail-row">
            <span>Detection Status</span>
            <strong>
              {cameraRunning ? "Running" : "Standby"}
            </strong>
          </div>

          <div className="detail-row">
            <span>Animals Detected</span>
            <strong>{detections.length}</strong>
          </div>
        </div>

        <div className="panel">
          <div className="panel-heading">
            <h3>Zone Information</h3>
            <MapPin />
          </div>

          <div className="detail-row">
            <span>Detected Zones</span>
            <strong>ArUco integration pending</strong>
          </div>

          <div className="detail-row">
            <span>ArUco Tracker</span>
            <strong>Not connected</strong>
          </div>

          <div className="detail-row">
            <span>Tracking Status</span>
            <strong>
              <CircleDot size={12} />
              {cameraRunning ? "Monitoring" : "Waiting"}
            </strong>
          </div>
        </div>

      </div>

      <div className="panel detection-engine">
        <div className="panel-heading">
          <h3>Detection Engine</h3>
          <Activity />
        </div>

        <p className="muted">
          YOLO wildlife model · 5 animal classes
        </p>

        <p className="muted">
          Deer · Elephant · Horse · Lion · Tiger
        </p>
      </div>

      <p className="camera-demo-note">
        Prototype demonstration: webcam runs locally and frames are
        sent to the cloud YOLO API for inference. ArUco zone tracking
        is separate.
      </p>

    </section>
  );
}

export default LiveDetection;
