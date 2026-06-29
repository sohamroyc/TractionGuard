import os
import pickle
import numpy as np
import pandas as pd
import cv2
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.tree import DecisionTreeRegressor

# Ensure directories exist
os.makedirs("ml", exist_ok=True)
os.makedirs("data", exist_ok=True)

def generate_procedural_textures():
    """Generates procedural texture images representing different road conditions."""
    print("Generating procedural road texture images...")
    
    # 1. Dry Asphalt (dark gray, fine grain)
    dry = np.full((300, 300, 3), 60, dtype=np.uint8) # Dark gray base
    noise = np.random.normal(0, 8, dry.shape).astype(np.float32)
    dry = np.clip(dry + noise, 0, 255).astype(np.uint8)
    cv2.imwrite("data/road_dry.jpg", dry)
    
    # 2. Wet Road (very dark gray with specular reflections/puddles)
    wet = np.full((300, 300, 3), 35, dtype=np.uint8) # Darker gray base
    noise = np.random.normal(0, 4, wet.shape).astype(np.float32)
    wet = np.clip(wet + noise, 0, 255).astype(np.uint8)
    # Add a couple of specular highlight patches (puddles)
    cv2.circle(wet, (100, 150), 40, (110, 110, 110), -1)
    cv2.circle(wet, (220, 80), 25, (95, 95, 95), -1)
    # Blur to make puddles look smooth and reflective
    wet = cv2.GaussianBlur(wet, (15, 15), 0)
    cv2.imwrite("data/road_wet.jpg", wet)
    
    # 3. Gravel Road (gray-brown, coarse texture with pebble shapes)
    gravel = np.full((300, 300, 3), [80, 95, 105], dtype=np.uint8) # Brownish-gray base
    # Draw many small pebbles of random sizes and shades
    np.random.seed(42)
    for _ in range(400):
        x = np.random.randint(0, 300)
        y = np.random.randint(0, 300)
        r = np.random.randint(2, 6)
        color = [int(c) for c in np.random.randint(50, 160, size=3)]
        cv2.circle(gravel, (x, y), r, color, -1)
    # Add some noise
    noise = np.random.normal(0, 5, gravel.shape).astype(np.float32)
    gravel = np.clip(gravel + noise, 0, 255).astype(np.uint8)
    cv2.imwrite("data/road_gravel.jpg", gravel)
    
    # 4. Mud Road (medium brown with darker wet tire tracks)
    mud = np.full((300, 300, 3), [40, 55, 75], dtype=np.uint8) # RGB: Brown base
    # Add tire tracks (curved dark lines)
    cv2.ellipse(mud, (150, 150), (120, 40), 45, 0, 360, (25, 35, 45), 15)
    cv2.ellipse(mud, (150, 150), (100, 30), 45, 0, 360, (25, 35, 45), 10)
    # Blur tracks to blend into mud
    mud = cv2.GaussianBlur(mud, (11, 11), 0)
    # Add some fine mud noise
    noise = np.random.normal(0, 8, mud.shape).astype(np.float32)
    mud = np.clip(mud + noise, 0, 255).astype(np.uint8)
    cv2.imwrite("data/road_mud.jpg", mud)
    
    # 5. Snow/Ice Road (high-contrast white/light gray with ice patches)
    snow = np.full((300, 300, 3), 220, dtype=np.uint8) # White-ish base
    # Add ice patches (light blue-gray)
    cv2.rectangle(snow, (50, 50), (180, 200), (235, 220, 200), -1)
    cv2.rectangle(snow, (150, 100), (280, 280), (240, 225, 205), -1)
    # Add snow drift textures
    snow = cv2.GaussianBlur(snow, (21, 21), 0)
    noise = np.random.normal(0, 10, snow.shape).astype(np.float32)
    snow = np.clip(snow + noise, 0, 255).astype(np.uint8)
    cv2.imwrite("data/road_snow.jpg", snow)
    
    print("Texture images successfully created in backend/data/ directory.")

def extract_features(img):
    """Extracts OpenCV features from a road image (H, S, V stats, edge density, and contrast)."""
    # Convert to HSV to capture color/saturation characteristics
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    h, s, v = cv2.split(hsv)
    
    # Extract mean and standard deviation of H, S, V channels
    mean_h, std_h = np.mean(h), np.std(h)
    mean_s, std_s = np.mean(s), np.std(s)
    mean_v, std_v = np.mean(v), np.std(v)
    
    # Extract edge density using Canny
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 50, 150)
    edge_density = np.sum(edges > 0) / edges.size
    
    # Extract texture contrast (Laplacian variance)
    laplacian_var = cv2.Laplacian(gray, cv2.CV_64F).var()
    
    return [mean_h, std_h, mean_s, std_s, mean_v, std_v, edge_density, laplacian_var]

def train_road_classifier():
    """Trains a RandomForestClassifier to identify the road condition from OpenCV features."""
    print("Training Road Surface Classifier...")
    classes = ["dry", "wet", "gravel", "mud", "snow"]
    
    X = []
    y = []
    
    # Load base images and create augmented samples to build a robust dataset
    for idx, cls in enumerate(classes):
        base_img = cv2.imread(f"data/road_{cls}.jpg")
        if base_img is None:
            raise FileNotFoundError(f"Failed to load data/road_{cls}.jpg")
        
        # Extract features from base image
        features = extract_features(base_img)
        X.append(features)
        y.append(idx)
        
        # Generate 60 augmented samples per class (changing brightness, contrast, noise)
        for i in range(60):
            # Random brightness adjustment
            brightness_factor = np.random.uniform(0.7, 1.3)
            adj_img = np.clip(base_img * brightness_factor, 0, 255).astype(np.uint8)
            
            # Random noise addition
            noise = np.random.normal(0, np.random.uniform(1, 5), adj_img.shape).astype(np.float32)
            adj_img = np.clip(adj_img + noise, 0, 255).astype(np.uint8)
            
            # Extract features from augmented image
            features = extract_features(adj_img)
            X.append(features)
            y.append(idx)
            
    X = np.array(X)
    y = np.array(y)
    
    clf = RandomForestClassifier(n_estimators=50, random_state=42)
    clf.fit(X, y)
    
    # Save the trained model
    with open("ml/road_classifier.pkl", "wb") as f:
        pickle.dump(clf, f)
    
    print(f"Road Classifier trained successfully. Dataset size: {len(X)} samples. Accuracy on training: {clf.score(X, y)*100:.2f}%")

def train_friction_regressor():
    """Trains a RandomForestRegressor to predict the friction coefficient (mu)."""
    print("Training Friction Regressor...")
    
    # Generate synthetic vehicle dynamics dataset
    # Features: [road_type_idx, speed_kmh, brake_force_pct, steering_angle, slip_ratio]
    np.random.seed(42)
    n_samples = 2000
    
    road_type = np.random.randint(0, 5, n_samples) # 0: dry, 1: wet, 2: gravel, 3: mud, 4: snow
    speed = np.random.uniform(0, 160, n_samples)
    brake_force = np.random.uniform(0, 100, n_samples)
    steering_angle = np.random.uniform(-45, 45, n_samples)
    slip_ratio = np.random.uniform(0, 0.4, n_samples)
    
    # Base friction mapping:
    # Dry: 0.92, Wet: 0.50, Gravel: 0.65, Mud: 0.35, Snow: 0.15
    base_mu = np.choose(road_type, [0.92, 0.50, 0.65, 0.35, 0.15])
    
    # Dynamics adjustments:
    # 1. Friction drops slightly at high speeds (tire temperature, hydrodynamic lift)
    speed_drop = -0.0008 * speed
    
    # 2. Friction drops significantly if slip ratio exceeds critical threshold (peak is around 12% - 18%)
    # Let's model a slip-friction curve (like Pacejka magic formula)
    # For slip < 0.15, friction increases/remains high. For slip > 0.15, it drops by up to 30%.
    slip_drop = np.where(slip_ratio > 0.15, -0.25 * (slip_ratio - 0.15) / 0.25, 0.0)
    
    # 3. High steering angles reduce available longitudinal friction (friction circle concept)
    steering_drop = -0.0015 * np.abs(steering_angle)
    
    # Calculate final mu
    mu = base_mu + speed_drop + slip_drop + steering_drop
    # Clamp mu to realistic physical bounds
    mu = np.clip(mu, 0.08, 0.98)
    
    X = np.column_stack((road_type, speed, brake_force, steering_angle, slip_ratio))
    y = mu
    
    reg = RandomForestRegressor(n_estimators=40, random_state=42)
    reg.fit(X, y)
    
    with open("ml/friction_regressor.pkl", "wb") as f:
        pickle.dump(reg, f)
        
    print(f"Friction Regressor trained successfully. R^2 score on training: {reg.score(X, y)*100:.2f}%")

def train_risk_predictor():
    """Trains a DecisionTreeRegressor to calculate a skid risk score (0-100)."""
    print("Training Risk Predictor...")
    
    # Features: [speed_kmh, mu, slip_ratio, steering_angle, brake_force_pct]
    np.random.seed(42)
    n_samples = 2000
    
    speed = np.random.uniform(0, 160, n_samples)
    mu = np.random.uniform(0.08, 0.98, n_samples)
    slip_ratio = np.random.uniform(0, 0.4, n_samples)
    steering_angle = np.random.uniform(-45, 45, n_samples)
    brake_force = np.random.uniform(0, 100, n_samples)
    
    # Risk calculation rules:
    # 1. Base risk is higher at high speeds and lower friction
    risk = (speed / 160.0) * 30.0 + ((1.0 - mu) * 30.0)
    
    # 2. Extreme slip ratio represents active wheel lock or spin - risk goes straight up
    # If slip > 0.15, risk increases dramatically
    risk += np.where(slip_ratio > 0.15, 40.0 * (slip_ratio - 0.15) / 0.25, 0.0)
    
    # 3. High brake force on low friction roads causes skidding risk
    risk += (brake_force / 100.0) * (1.0 - mu) * 20.0
    
    # 4. Severe steering angles at speed cause lateral slide risks
    risk += (np.abs(steering_angle) / 45.0) * (speed / 160.0) * 15.0
    
    # Clamp risk to 0-100 scale
    risk = np.clip(risk, 0, 100)
    
    X = np.column_stack((speed, mu, slip_ratio, steering_angle, brake_force))
    y = risk
    
    reg = DecisionTreeRegressor(max_depth=6, random_state=42)
    reg.fit(X, y)
    
    with open("ml/risk_predictor.pkl", "wb") as f:
        pickle.dump(reg, f)
        
    print(f"Risk Predictor trained successfully. R^2 score: {reg.score(X, y)*100:.2f}%")

if __name__ == "__main__":
    generate_procedural_textures()
    train_road_classifier()
    train_friction_regressor()
    train_risk_predictor()
    print("All models trained and saved successfully.")
