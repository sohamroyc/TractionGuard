import os
import requests
import json

BASE_URL = "http://localhost:8000"

def test_health():
    print("Testing health check endpoint...")
    try:
        response = requests.get(f"{BASE_URL}/")
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        data = response.json()
        assert data["status"] == "online"
        assert data["models_loaded"]["road_classifier"] is True, "Road Classifier not loaded!"
        assert data["models_loaded"]["friction_regressor"] is True, "Friction Regressor not loaded!"
        assert data["models_loaded"]["risk_predictor"] is True, "Risk Predictor not loaded!"
        print("[OK] Health check passed!")
    except Exception as e:
        print(f"[FAIL] Health check failed: {e}")
        return False
    return True

def test_telemetry():
    print("Testing telemetry inference endpoint...")
    
    # Test case 1: Dry road, moderate speed, no slip
    payload_dry = {
        "vehicle_speed": 80.0,
        "wheel_rpm": 643.0, # ~80 km/h synced
        "brake_force": 20.0,
        "steering_angle": 0.0,
        "road_type": 0 # Dry Asphalt
    }
    
    # Test case 2: Snow/Ice road, high speed, high brake
    payload_snow = {
        "vehicle_speed": 80.0,
        "wheel_rpm": 643.0,
        "brake_force": 80.0,
        "steering_angle": 10.0,
        "road_type": 4 # Snow/Ice
    }

    try:
        # Request 1 (Dry)
        res_dry = requests.post(f"{BASE_URL}/predict/telemetry", json=payload_dry)
        assert res_dry.status_code == 200, f"Expected 200, got {res_dry.status_code}"
        data_dry = res_dry.json()
        
        # Validate keys
        keys = ["wheel_speed_kmh", "slip_ratio", "friction_coefficient", "stopping_distance", "risk_score", "risk_category"]
        for key in keys:
            assert key in data_dry, f"Missing key '{key}' in telemetry response"
            
        # Request 2 (Snow)
        res_snow = requests.post(f"{BASE_URL}/predict/telemetry", json=payload_snow)
        data_snow = res_snow.json()
        
        print(f"  Dry Road Mu: {data_dry['friction_coefficient']:.2f}, Stopping Dist: {data_dry['stopping_distance']:.1f}m, Risk: {data_dry['risk_score']:.1f} ({data_dry['risk_category']})")
        print(f"  Snow Road Mu: {data_snow['friction_coefficient']:.2f}, Stopping Dist: {data_snow['stopping_distance']:.1f}m, Risk: {data_snow['risk_score']:.1f} ({data_snow['risk_category']})")
        
        # Physical validations
        assert data_dry["friction_coefficient"] > data_snow["friction_coefficient"], "Dry friction should be greater than snow friction"
        assert data_snow["stopping_distance"] > data_dry["stopping_distance"], "Stopping distance on snow should be longer than dry asphalt"
        assert data_snow["risk_score"] > data_dry["risk_score"], "Risk on snow should be higher than dry asphalt"
        
        print("[OK] Telemetry calculations behave correctly!")
    except Exception as e:
        print(f"[FAIL] Telemetry test failed: {e}")
        return False
    return True

def test_image_classification():
    print("Testing image classification endpoint...")
    # Find generated road image
    img_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "road_wet.jpg")
    if not os.path.exists(img_path):
        print("[FAIL] Skip image test: road_wet.jpg not found")
        return False
        
    try:
        with open(img_path, "rb") as f:
            files = {"file": ("road_wet.jpg", f, "image/jpeg")}
            response = requests.post(f"{BASE_URL}/predict/road-condition", files=files)
            
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        data = response.json()
        
        assert "predicted_class" in data
        assert "confidence" in data
        assert "all_confidences" in data
        
        print(f"  Classified as: {data['predicted_class']} (Confidence: {data['confidence']*100:.1f}%)")
        print("[OK] Image classification endpoint passed!")
    except Exception as e:
        print(f"[FAIL] Image classification failed: {e}")
        return False
    return True

if __name__ == "__main__":
    print("Starting integration tests on http://localhost:8000...\n")
    h_ok = test_health()
    t_ok = test_telemetry()
    i_ok = test_image_classification()
    
    if h_ok and t_ok and i_ok:
        print("\n=== ALL TESTS PASSED SUCCESSFULLY ===")
    else:
        print("\n=== SOME TESTS FAILED ===")
