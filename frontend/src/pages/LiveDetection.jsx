
import { useEffect, useRef, useState } from "react";
import {
  Camera, ScanEye, Activity, MapPin,
  CircleDot, Play, Square, ArrowLeft, Volume2
} from "lucide-react";

const API = "https://wildsafe-1.onrender.com";

const CROP_ANIMALS = ["deer", "elephant"];
const LIFE_ANIMALS = ["elephant", "lion", "tiger"];

function LiveDetection({ onNavigate }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const audioRef = useRef(null);
  const busyRef = useRef(false);
  const alarmRef = useRef(null);
  const alarmTimeRef = useRef(0);

  const [cameraRunning, setCameraRunning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [detections, setDetections] = useState([]);
  const [preference, setPreference] = useState(
    () => localStorage.getItem("wildsafe_alarm_preference") || "both"
  );
  const [soundEnabled, setSoundEnabled] = useState(
    () => localStorage.getItem("wildsafe_sound_enabled") !== "false"
  );
  const [alarmStatus, setAlarmStatus] = useState("Alarm inactive");

  const stopAlarm = () => {
    if (alarmRef.current) {
      clearInterval(alarmRef.current);
      alarmRef.current = null;
    }

    if (audioRef.current) {
      audioRef.current.oscillators.forEach((oscillator) => {
        try {
          oscillator.stop();
        } catch {}
      });
      audioRef.current.context.close();
      audioRef.current = null;
    }

    setAlarmStatus("Alarm inactive");
  };

  const playAlarm = async (type) => {
    if (!soundEnabled || !cameraRunning) return;

    const now = Date.now();

    // Avoid restarting the same alarm on every video frame.
    if (alarmTimeRef.current > now - 2000) return;

    stopAlarm();
    alarmTimeRef.current = now;

    try {
      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

      const context = new AudioContextClass();
      await context.resume();

      const oscillator = context.createOscillator();
      const gain = context.createGain();

      oscillator.type = type === "life" ? "sawtooth" : "square";
      oscillator.frequency.value = type === "life" ? 950 : 650;
      gain.gain.value = 0.12;

      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();

      audioRef.current = {
        context,
        oscillators: [oscillator]
      };

      // Pulsing alarm pattern.
      let audible = true;

      alarmRef.current = setInterval(() => {
        if (!audioRef.current) return;

        gain.gain.setTargetAtTime(
          audible ? 0.12 : 0.001,
          context.currentTime,
          0.03
        );

        audible = !audible;
      }, type === "life" ? 250 : 550);

      setAlarmStatus(
        type === "life"
          ? "LIFE SAFETY ALARM ACTIVE"
          : "CROP PROTECTION ALARM ACTIVE"
      );
    } catch (err) {
      console.error("Audio error:", err);
      setError("Click Start Camera again to enable browser audio.");
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    if (videoRef.current) videoRef.current.srcObject = null;

    stopAlarm();
    setCameraRunning(false);
    setDetections([]);
    setError("");
  };

  const startCamera = async () => {
    setLoading(true);
    setError("");

    try {
      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

      const audioContext = new AudioContextClass();
      await audioContext.resume();
      await audioContext.close();

      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setCameraRunning(true);
    } catch (err) {
      console.error(err);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setError("Unable to start camera. Check camera permission.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const syncSettings = () => {
      setPreference(
        localStorage.getItem("wildsafe_alarm_preference") || "both"
      );

      setSoundEnabled(
        localStorage.getItem("wildsafe_sound_enabled") !== "false"
      );
    };

    window.addEventListener("wildsafe-settings-updated", syncSettings);
    window.addEventListener("storage", syncSettings);

    return () => {
      window.removeEventListener("wildsafe-settings-updated", syncSettings);
      window.removeEventListener("storage", syncSettings);
    };
  }, []);

  useEffect(() => {
    if (!cameraRunning) return;

    let active = true;

    const detect = async () => {
      if (busyRef.current) return;

      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (!video || !canvas || video.readyState < 2) return;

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
          throw new Error(`Detection API error: ${response.status}`);
        }

        const data = await response.json();

        if (!active) return;

        const currentDetections = data.detections || [];
        setDetections(currentDetections);

        const animals = currentDetections.map(
          (item) => item.animal.toLowerCase()
        );

        const cropFound = animals.some((animal) =>
          CROP_ANIMALS.includes(animal)
        );

        const lifeFound = animals.some((animal) =>
          LIFE_ANIMALS.includes(animal)
        );

        const shouldPlayLife =
          preference === "life" || preference === "both";

        const shouldPlayCrop =
          preference === "crop" || preference === "both";

        if (shouldPlayLife && lifeFound) {
          await playAlarm("life");
        } else if (shouldPlayCrop && cropFound) {
          await playAlarm("crop");
        } else {
          stopAlarm();
        }

        setError("");
      } catch (err) {
        if (active) {
          setError(err.message || "Detection connection failed.");
          stopAlarm();
        }
      } finally {
        busyRef.current = false;
      }
    };

    const interval = setInterval(detect, 1500);
    detect();

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [cameraRunning, preference, soundEnabled]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      stopAlarm();
    };
  }, []);

  const animalNames = [
    ...new Set(detections.map((item) => item.animal))
  ];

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
            <p>Cloud YOLO wildlife detection engine</p>
          </div>
          <span className={`live-tag ${cameraRunning ? "camera-live-tag" : ""}`}>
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

          {!cameraRunning && (
            <div className="camera-waiting">
              <Camera size={48} />
              <h3>Camera is on standby</h3>
              <p>Start the camera to begin detection.</p>
            </div>
          )}

          <canvas ref={canvasRef} hidden />
        </div>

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

      <div className="panel detection-engine">
        <div className="panel-heading">
          <h3><Volume2 size={18} /> Alarm System</h3>
          <Activity />
        </div>

        <p>{alarmStatus}</p>
        <p className="muted">
          Selected preference: {preference === "life"
            ? "Life Safety"
            : preference === "crop"
              ? "Crop Protection"
              : "Both"}
        </p>
        <p className="muted">
          Sound: {soundEnabled ? "Enabled" : "Disabled"}
        </p>
      </div>

      <div className="dashboard-grid detection-details">
        <div className="panel">
          <div className="panel-heading">
            <h3>Detection Information</h3>
            <ScanEye />
          </div>

          <div className="detail-row">
            <span>Detected Animal</span>
            <strong>{animalNames.join(", ") || "None"}</strong>
          </div>

          <div className="detail-row">
            <span>Confidence Score</span>
            <strong>
              {detections.length
                ? `${(Math.max(...detections.map(d => d.confidence)) * 100).toFixed(2)}%`
                : "--"}
            </strong>
          </div>

          <div className="detail-row">
            <span>Detection Status</span>
            <strong>{cameraRunning ? "Running" : "Standby"}</strong>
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

      <p className="camera-demo-note">
        Browser webcam with cloud YOLO inference and browser-generated
        alarm sounds. ArUco zone tracking is separate.
      </p>
    </section>
  );
}

export default LiveDetection;
