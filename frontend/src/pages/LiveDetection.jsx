
import { useEffect, useRef, useState } from "react";
import {
  Camera, ScanEye, Activity, MapPin,
  CircleDot, Play, Square, ArrowLeft
} from "lucide-react";

const API = "https://wildsafe-1.onrender.com";

function LiveDetection({ onNavigate }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const busyRef = useRef(false);

  const [cameraRunning, setCameraRunning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [detections, setDetections] = useState([]);

  const startCamera = async () => {
    setLoading(true);
    setError("");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false
      });

      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setCameraRunning(true);
    } catch (err) {
      setError("Unable to access webcam. Allow camera permission and try again.");
    } finally {
      setLoading(false);
    }
  };

  const stopCamera = () => {
    const stream = videoRef.current?.srcObject;

    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }

    setCameraRunning(false);
    setDetections([]);
    setError("");
  };

  useEffect(() => {
    if (!cameraRunning) return;

    const detect = async () => {
      if (busyRef.current || !videoRef.current ||
          videoRef.current.readyState < 2) return;

      busyRef.current = true;

      try {
        const video = videoRef.current;
        const canvas = canvasRef.current;

        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;

        const context = canvas.getContext("2d");
        context.drawImage(video, 0, 0);

        const blob = await new Promise(resolve =>
          canvas.toBlob(resolve, "image/jpeg", 0.8)
        );

        if (!blob) return;

        const formData = new FormData();
        formData.append("file", blob, "frame.jpg");

        const response = await fetch(`${API}/detect-frame`, {
          method: "POST",
          body: formData
        });

        if (!response.ok) {
          throw new Error("YOLO inference failed");
        }

        const data = await response.json();
        setDetections(data.detections || []);
        setError("");
      } catch (err) {
        setError("Detection request failed. Check the API connection.");
      } finally {
        busyRef.current = false;
      }
    };

    const interval = setInterval(detect, 1500);
    detect();

    return () => clearInterval(interval);
  }, [cameraRunning]);

  useEffect(() => {
    return () => {
      const stream = videoRef.current?.srcObject;
      stream?.getTracks().forEach(track => track.stop());
    };
  }, []);

  return (
    <section className="dashboard-main">
      <button className="history-back" onClick={() => onNavigate?.("home")}>
        <ArrowLeft size={18} /> Back to Home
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
          <span className={`status-dot ${cameraRunning ? "camera-active" : ""}`} />
          {cameraRunning ? "CAMERA LIVE" : "CAMERA STANDBY"}
        </div>
      </header>

      <div className="panel camera-panel">
        <div className="panel-heading">
          <div>
            <h3>Primary Camera Feed</h3>
            <p>YOLO wildlife detection engine</p>
          </div>
          <span className={`live-tag ${cameraRunning ? "camera-live-tag" : ""}`}>
            {cameraRunning ? "● LIVE" : "● OFFLINE"}
          </span>
        </div>

        <div className="camera-placeholder live-camera">
          {cameraRunning ? (
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="wildsafe-live-feed"
            />
          ) : (
            <div className="camera-waiting">
              <Camera size={48} />
              <h3>Camera is on standby</h3>
              <p>Start the camera to begin wildlife detection.</p>
            </div>
          )}
        </div>

        <canvas ref={canvasRef} style={{ display: "none" }} />

        <div className="camera-controls">
          {!cameraRunning ? (
            <button
              className="camera-start-button"
              onClick={startCamera}
              disabled={loading}
            >
              <Play size={18} />
              {loading ? "Starting..." : "Start Camera"}
            </button>
          ) : (
            <button className="camera-stop-button" onClick={stopCamera}>
              <Square size={17} /> Stop Camera
            </button>
          )}
        </div>

        {error && <p className="camera-error">{error}</p>}
      </div>

      <div className="dashboard-grid detection-details">
        <div className="panel">
          <div className="panel-heading">
            <h3>Detection Information</h3>
            <ScanEye />
          </div>

          <div className="detail-row">
            <span>Detected Animal</span>
            <strong>{detections.length
              ? detections.map(d => d.animal).join(", ")
              : "None"}</strong>
          </div>

          <div className="detail-row">
            <span>Confidence Score</span>
            <strong>{detections.length
              ? detections.map(d => `${(d.confidence * 100).toFixed(1)}%`).join(", ")
              : "Waiting"}</strong>
          </div>

          <div className="detail-row">
            <span>Detection Status</span>
            <strong>{cameraRunning ? "Running" : "Standby"}</strong>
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
            <strong><CircleDot size={12} /> {cameraRunning ? "Camera active" : "Waiting"}</strong>
          </div>
        </div>
      </div>

      <div className="panel detection-engine">
        <div className="panel-heading">
          <h3>Detection Engine</h3>
          <Activity />
        </div>
        <p className="muted">YOLO wildlife model · 5 animal classes</p>
        <p className="muted">Deer · Elephant · Horse · Lion · Tiger</p>
      </div>

      <p className="camera-demo-note">
        Prototype demonstration: webcam runs locally and frames are sent
        to the cloud YOLO API for inference. ArUco zone tracking is separate.
      </p>
    </section>
  );
}

export default LiveDetection;
