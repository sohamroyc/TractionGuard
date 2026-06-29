import os
import pickle
import numpy as np
import cv2
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional

# Setup FastAPI App
app = FastAPI(title="TractionGuard AI API", description="AI-powered tire-road friction and risk prediction server")

# Enable CORS for frontend connection
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Allow all origins for local dev
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Paths for models
MODEL_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "ml")
ROAD_CLASSIFIER_PATH = os.path.join(MODEL_DIR, "road_classifier.pkl")
FRICTION_REGRESSOR_PATH = os.path.join(MODEL_DIR, "friction_regressor.pkl")
RISK_PREDICTOR_PATH = os.path.join(MODEL_DIR, "risk_predictor.pkl")

# Global variables to store loaded models
road_classifier = None
friction_regressor = None
risk_predictor = None

def load_models():
    global road_classifier, friction_regressor, risk_predictor
    try:
        if os.path.exists(ROAD_CLASSIFIER_PATH):
            with open(ROAD_CLASSIFIER_PATH, "rb") as f:
                road_classifier = pickle.load(f)
        if os.path.exists(FRICTION_REGRESSOR_PATH):
            with open(FRICTION_REGRESSOR_PATH, "rb") as f:
                friction_regressor = pickle.load(f)
        if os.path.exists(RISK_PREDICTOR_PATH):
            with open(RISK_PREDICTOR_PATH, "rb") as f:
                risk_predictor = pickle.load(f)
        print("All models loaded successfully.")
    except Exception as e:
        print(f"Error loading models: {e}. Make sure to run ml/train_models.py first.")

# Load models on startup
@app.on_event("startup")
async def startup_event():
    load_models()

# Telemetry API models
class TelemetryRequest(BaseModel):
    vehicle_speed: float    # km/h
    wheel_rpm: float        # RPM
    brake_force: float      # percentage (0-100)
    steering_angle: float   # degrees (-45 to 45)
    road_type: int          # 0: dry, 1: wet, 2: gravel, 3: mud, 4: snow

class TelemetryResponse(BaseModel):
    wheel_speed_kmh: float
    slip_ratio: float
    friction_coefficient: float
    stopping_distance: float
    risk_score: float
    risk_category: str

# Helper features extractor
def extract_features_from_bytes(file_bytes):
    # Convert bytes to numpy array
    nparr = np.frombuffer(file_bytes, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if img is None:
        return None
    
    # Resize to standard size used in training
    img = cv2.resize(img, (300, 300))
    
    # HSV stats
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    h, s, v = cv2.split(hsv)
    mean_h, std_h = np.mean(h), np.std(h)
    mean_s, std_s = np.mean(s), np.std(s)
    mean_v, std_v = np.mean(v), np.std(v)
    
    # Edge density
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 50, 150)
    edge_density = np.sum(edges > 0) / edges.size
    
    # Laplacian variance
    laplacian_var = cv2.Laplacian(gray, cv2.CV_64F).var()
    
    return [mean_h, std_h, mean_s, std_s, mean_v, std_v, edge_density, laplacian_var]

@app.get("/")
def read_root():
    return {
        "status": "online",
        "project": "TractionGuard AI Backend",
        "models_loaded": {
            "road_classifier": road_classifier is not None,
            "friction_regressor": friction_regressor is not None,
            "risk_predictor": risk_predictor is not None
        }
    }

@app.post("/predict/road-condition")
async def predict_road_condition(file: UploadFile = File(...)):
    global road_classifier
    if road_classifier is None:
        # Reload models if not loaded yet
        load_models()
        if road_classifier is None:
            raise HTTPException(status_code=503, detail="Road surface classification model is not available. Please train models.")
    
    try:
        contents = await file.read()
        features = extract_features_from_bytes(contents)
        if features is None:
            raise HTTPException(status_code=400, detail="Invalid image file format.")
        
        # Reshape for inference
        features_arr = np.array([features])
        
        # Predict probabilities
        probabilities = road_classifier.predict_proba(features_arr)[0]
        prediction = int(road_classifier.predict(features_arr)[0])
        
        classes = ["Dry Asphalt", "Wet Road", "Gravel Road", "Muddy Road", "Snow/Ice Road"]
        confidences = {classes[i]: float(probabilities[i]) for i in range(len(classes))}
        
        return {
            "predicted_class_id": prediction,
            "predicted_class": classes[prediction],
            "confidence": float(probabilities[prediction]),
            "all_confidences": confidences
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Inference error: {str(e)}")

@app.post("/predict/telemetry", response_model=TelemetryResponse)
def predict_telemetry(req: TelemetryRequest):
    global friction_regressor, risk_predictor
    if friction_regressor is None or risk_predictor is None:
        load_models()
        if friction_regressor is None or risk_predictor is None:
            raise HTTPException(status_code=503, detail="Telemetry machine learning models are not available. Please train models.")
            
    # Constants
    TIRE_RADIUS = 0.33 # meters
    G = 9.81 # m/s^2
    
    # 1. Calculate wheel speed in km/h based on Wheel RPM
    # wheel speed in m/s = (RPM * 2 * pi * r) / 60
    # wheel speed in km/h = wheel speed in m/s * 3.6
    wheel_speed_mps = (req.wheel_rpm * 2 * np.pi * TIRE_RADIUS) / 60.0
    wheel_speed_kmh = wheel_speed_mps * 3.6
    
    # 2. Calculate Slip Ratio: (Wheel Speed - Vehicle Speed) / Vehicle Speed
    # Prevent division by zero
    v_speed = max(req.vehicle_speed, 0.5) # clamp min speed to 0.5 km/h for slip calculations
    raw_slip = (wheel_speed_kmh - req.vehicle_speed) / v_speed
    
    # Clip slip ratio between realistic physical bounds: -1.0 (fully locked wheel sliding) to 2.0 (spinning wheel)
    slip_ratio = np.clip(raw_slip, -1.0, 2.0)
    
    # 3. Predict Friction Coefficient (mu) using Regression Model
    # Features: [road_type, speed, brake_force, steering_angle, slip_ratio]
    features_friction = np.array([[
        float(req.road_type),
        req.vehicle_speed,
        req.brake_force,
        req.steering_angle,
        float(abs(slip_ratio)) # Model trained on absolute slip magnitude
    ]])
    
    mu = float(friction_regressor.predict(features_friction)[0])
    
    # 4. Predict Risk Score (0-100) using Decision Tree Model
    # Features: [speed, mu, slip_ratio, steering_angle, brake_force]
    features_risk = np.array([[
        req.vehicle_speed,
        mu,
        float(abs(slip_ratio)),
        req.steering_angle,
        req.brake_force
    ]])
    
    risk_score = float(risk_predictor.predict(features_risk)[0])
    
    # Determine risk category
    if risk_score <= 30.0:
        risk_category = "safe"
    elif risk_score <= 60.0:
        risk_category = "warning"
    else:
        risk_category = "danger"
        
    # 5. Calculate safe stopping distance based on road friction: d = v^2 / (2 * mu * g)
    # v is speed in m/s
    v_mps = req.vehicle_speed / 3.6
    if v_mps > 0:
        stopping_distance = (v_mps ** 2) / (2.0 * mu * G)
    else:
        stopping_distance = 0.0
        
    return TelemetryResponse(
        wheel_speed_kmh=float(wheel_speed_kmh),
        slip_ratio=float(slip_ratio),
        friction_coefficient=float(mu),
        stopping_distance=float(stopping_distance),
        risk_score=float(risk_score),
        risk_category=risk_category
    )
