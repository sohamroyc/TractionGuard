import React, { useState, useEffect } from 'react';
import { SimulationControls } from './components/SimulationControls';
import { CameraFeed } from './components/CameraFeed';
import { TelemetryGauges } from './components/TelemetryGauges';
import { AlertPanel } from './components/AlertPanel';

interface TelemetryHistory {
  friction: number[];
  slip: number[];
  risk: number[];
}

const TIRE_RADIUS = 0.33; // meters

export default function App() {
  // Control Panel States
  const [vehicleSpeed, setVehicleSpeed] = useState<number>(80); // km/h
  const [slipOffset, setSlipOffset] = useState<number>(0); // percent offset
  const [brakeForce, setBrakeForce] = useState<number>(10); // percent
  const [steeringAngle, setSteeringAngle] = useState<number>(0); // degrees
  const [roadType, setRoadType] = useState<number>(0); // 0: dry, 1: wet, ...
  
  // Audio Config
  const [isMuted, setIsMuted] = useState<boolean>(true);

  // Connection & API States
  const [isBackendOnline, setIsBackendOnline] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  // Result Metrics States
  const [wheelSpeed, setWheelSpeed] = useState<number>(80);
  const [slipRatio, setSlipRatio] = useState<number>(0);
  const [frictionCoefficient, setFrictionCoefficient] = useState<number>(0.92);
  const [stoppingDistance, setStoppingDistance] = useState<number>(24.0);
  const [riskScore, setRiskScore] = useState<number>(15.0);
  const [riskCategory, setRiskCategory] = useState<string>('safe');
  
  // Confidence state (Dry, Wet, Gravel, Mud, Snow/Ice)
  const [confidences, setConfidences] = useState<Record<string, number>>({
    'Dry Asphalt': 0.98,
    'Wet Road': 0.005,
    'Gravel Road': 0.005,
    'Muddy Road': 0.005,
    'Snow/Ice Road': 0.005
  });

  // History for charts
  const [history, setHistory] = useState<TelemetryHistory>({
    friction: Array(20).fill(0.9),
    slip: Array(20).fill(0),
    risk: Array(20).fill(15)
  });

  // Calculate Wheel RPM dynamically from vehicle speed + slip offset
  // Base wheel speed is synced to vehicle speed, then modified by slipOffset
  const calculateWheelRPM = (speedKmh: number, offsetPct: number): number => {
    const baseWheelSpeedKmh = speedKmh * (1 + offsetPct / 100);
    const baseWheelSpeedMps = baseWheelSpeedKmh / 3.6;
    // RPM = (mps * 60) / (2 * pi * r)
    const rpm = (baseWheelSpeedMps * 60) / (2 * Math.PI * TIRE_RADIUS);
    return Math.round(rpm);
  };

  const wheelRpm = calculateWheelRPM(vehicleSpeed, slipOffset);

  // 1. Backend Health Check Polling
  useEffect(() => {
    const checkBackend = async () => {
      try {
        const res = await fetch('http://localhost:8000/');
        if (res.ok) {
          setIsBackendOnline(true);
        } else {
          setIsBackendOnline(false);
        }
      } catch (err) {
        console.warn("Backend connection check failed:", err);
        setIsBackendOnline(false);
      }
    };
    checkBackend();
    const interval = setInterval(checkBackend, 4000);
    return () => clearInterval(interval);
  }, []);

  // 2. Main Computation Loop: FastAPI vs. Local JS Dynamics Fallback
  useEffect(() => {
    setIsProcessing(true);
    
    // Map road type index to names
    const roadNames = ['Dry Asphalt', 'Wet Road', 'Gravel Road', 'Muddy Road', 'Snow/Ice Road'];
    const ROAD_INFO = [
      { id: 0, filename: 'road_dry.jpg', label: 'Dry Asphalt' },
      { id: 1, filename: 'road_wet.jpg', label: 'Wet Road' },
      { id: 2, filename: 'road_gravel.jpg', label: 'Gravel Road' },
      { id: 3, filename: 'road_mud.jpg', label: 'Muddy Road' },
      { id: 4, filename: 'road_snow.jpg', label: 'Snow/Ice Road' }
    ];

    const runInference = async () => {
      if (isBackendOnline) {
        try {
          // 1. Fetch active road condition image classification from backend
          const activeRoad = ROAD_INFO.find((r) => r.id === roadType) || ROAD_INFO[0];
          let nextConf: Record<string, number> = {};
          
          try {
            const imgRes = await fetch(`/${activeRoad.filename}`);
            if (imgRes.ok) {
              const blob = await imgRes.blob();
              const file = new File([blob], activeRoad.filename, { type: 'image/jpeg' });
              const formData = new FormData();
              formData.append('file', file);
              
              const roadRes = await fetch('http://localhost:8000/predict/road-condition', {
                method: 'POST',
                body: formData
              });
              
              if (roadRes.ok) {
                const roadData = await roadRes.json();
                nextConf = roadData.all_confidences;
              }
            }
          } catch (imgErr) {
            console.warn("Failed to perform image classification via backend:", imgErr);
          }
          
          // Fallback if image classification failed or response is empty
          if (Object.keys(nextConf).length === 0) {
            roadNames.forEach((n, i) => {
              nextConf[n] = i === roadType ? 0.92 + Math.random() * 0.05 : 0.01 + Math.random() * 0.01;
            });
          }
          
          // 2. Fetch telemetry predictions from backend
          const res = await fetch('http://localhost:8000/predict/telemetry', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              vehicle_speed: vehicleSpeed,
              wheel_rpm: wheelRpm,
              brake_force: brakeForce,
              steering_angle: steeringAngle,
              road_type: roadType
            })
          });
          
          if (res.ok) {
            const data = await res.json();
            setWheelSpeed(data.wheel_speed_kmh);
            setSlipRatio(data.slip_ratio);
            setFrictionCoefficient(data.friction_coefficient);
            setStoppingDistance(data.stopping_distance);
            setRiskScore(data.risk_score);
            setRiskCategory(data.risk_category);
            setConfidences(nextConf);
            setIsProcessing(false);
            return;
          }
        } catch (err) {
          console.warn("Telemetry API request failed, switching to local backup model:", err);
        }
      }

      // --- LOCAL DYNAMICS BACKUP MODEL ---
      // Simulates the physical dynamics & ML predictions locally in JS
      setTimeout(() => {
        // Base friction parameters
        const baseMuMap = [0.92, 0.50, 0.65, 0.35, 0.15];
        const baseMu = baseMuMap[roadType];
        
        // Calculated wheel speed (km/h)
        const computedWheelSpeedKmh = (wheelRpm * 2 * Math.PI * TIRE_RADIUS / 60) * 3.6;
        
        // Slip ratio calculation
        const safeV = Math.max(vehicleSpeed, 0.5);
        const computedSlipRatio = (computedWheelSpeedKmh - vehicleSpeed) / safeV;
        const slipAbs = Math.abs(computedSlipRatio);
        
        // Friction adjustments: drops with speed, steering, and high slip
        let mu = baseMu - (0.0008 * vehicleSpeed) - (0.0015 * Math.abs(steeringAngle));
        if (slipAbs > 0.15) {
          mu -= 0.25 * ((slipAbs - 0.15) / 0.25);
        }
        mu = Math.max(0.08, Math.min(mu, 0.98));
        
        // Stopping distance: d = v^2 / 2ug
        const vMps = vehicleSpeed / 3.6;
        const dist = vMps > 0 ? (vMps * vMps) / (2.0 * mu * 9.81) : 0.0;
        
        // Skid Risk calculation
        let risk = (vehicleSpeed / 160.0) * 30.0 + ((1.0 - mu) * 30.0);
        if (slipAbs > 0.15) {
          risk += 40.0 * ((slipAbs - 0.15) / 0.25);
        }
        risk += (brakeForce / 100.0) * (1.0 - mu) * 20.0;
        risk += (Math.abs(steeringAngle) / 45.0) * (vehicleSpeed / 160.0) * 15.0;
        risk = Math.max(0, Math.min(risk, 100));
        
        let cat = 'safe';
        if (risk > 60.0) cat = 'danger';
        else if (risk > 30.0) cat = 'warning';
        
        setWheelSpeed(computedWheelSpeedKmh);
        setSlipRatio(computedSlipRatio);
        setFrictionCoefficient(mu);
        setStoppingDistance(dist);
        setRiskScore(risk);
        setRiskCategory(cat);
        
        // Update confidences
        const nextConf: Record<string, number> = {};
        roadNames.forEach((n, i) => {
          nextConf[n] = i === roadType ? 0.94 + Math.random() * 0.04 : 0.01 + Math.random() * 0.01;
        });
        setConfidences(nextConf);
        setIsProcessing(false);
      }, 50);
    };

    runInference();
  }, [vehicleSpeed, slipOffset, brakeForce, steeringAngle, roadType, isBackendOnline, wheelRpm]);

  // 3. Roll telemetry history for charts
  useEffect(() => {
    const timer = setInterval(() => {
      setHistory((prev) => {
        const nextFriction = [...prev.friction.slice(1), frictionCoefficient];
        const nextSlip = [...prev.slip.slice(1), slipRatio];
        const nextRisk = [...prev.risk.slice(1), riskScore];
        return {
          friction: nextFriction,
          slip: nextSlip,
          risk: nextRisk
        };
      });
    }, 200);
    return () => clearInterval(timer);
  }, [frictionCoefficient, slipRatio, riskScore]);

  const roadNames = ['Dry Asphalt', 'Wet Road', 'Gravel Road', 'Muddy Road', 'Snow/Ice Road'];
  const activeRoadName = roadNames[roadType];

  // Helper to generate SVG polyline path string from array of numbers
  const generateSvgPath = (data: number[], minVal: number, maxVal: number): string => {
    const width = 300;
    const height = 50;
    const step = width / (data.length - 1);
    const valRange = maxVal - minVal;
    
    const points = data.map((val, idx) => {
      const x = idx * step;
      // Invert Y axis for SVG (0 is top)
      const clampedVal = Math.max(minVal, Math.min(val, maxVal));
      const y = height - ((clampedVal - minVal) / valRange) * height;
      return `${x},${y}`;
    });
    
    return points.join(' ');
  };

  return (
    <div className="app-container">
      {/* Header Panel */}
      <header className="app-header">
        <div className="logo-section">
          <h1>TRACTIONGUARD AI <span>PREDICTIVE SAFETY</span></h1>
        </div>
        <div className="status-badge">
          <div className={`status-dot pulse ${isBackendOnline ? 'online' : 'offline'}`}></div>
          <span>
            API Mode: {isBackendOnline ? 'FastAPI Connected' : 'Offline Fallback'}
          </span>
        </div>
      </header>

      {/* Main Grid Layout */}
      <main className="dashboard-grid">
        {/* Sidebar Controls */}
        <SimulationControls
          vehicleSpeed={vehicleSpeed}
          setVehicleSpeed={setVehicleSpeed}
          slipOffset={slipOffset}
          setSlipOffset={setSlipOffset}
          brakeForce={brakeForce}
          setBrakeForce={setBrakeForce}
          steeringAngle={steeringAngle}
          setSteeringAngle={setSteeringAngle}
          roadType={roadType}
          setRoadType={setRoadType}
          isMuted={isMuted}
          setIsMuted={setIsMuted}
        />

        {/* Dash Board Metrics and Feeds */}
        <div className="main-display">
          
          {/* Top Row: Numeric Telemetry Cards */}
          <div className="top-metrics-row">
            
            {/* Speed card */}
            <div className="glass-panel metric-card">
              <div className="metric-header">Vehicle Speed</div>
              <div className="metric-value-container">
                <span className="metric-value">{vehicleSpeed}</span>
                <span className="metric-unit">km/h</span>
              </div>
              <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)', marginTop: '8px' }}>
                Wheel equiv: {Math.round(wheelSpeed)} km/h
              </div>
            </div>

            {/* Friction Card */}
            <div className="glass-panel metric-card">
              <div className="metric-header">Traction Est.</div>
              <div className="metric-value-container">
                <span className="metric-value" style={{ 
                  color: frictionCoefficient < 0.3 ? 'var(--color-danger)' : frictionCoefficient < 0.6 ? 'var(--color-warning)' : 'var(--color-safe)'
                }}>
                  {frictionCoefficient.toFixed(2)}
                </span>
                <span className="metric-unit">μ</span>
              </div>
              <div className="sparkline-container">
                <svg width="100%" height="45" viewBox="0 0 300 50" preserveAspectRatio="none">
                  <polyline 
                    points={generateSvgPath(history.friction, 0.05, 1.0)} 
                    className="sparkline-path" 
                  />
                </svg>
              </div>
            </div>

            {/* Skid Risk Card */}
            <div className="glass-panel metric-card">
              <div className="metric-header">Skid Risk Index</div>
              <div className="metric-value-container">
                <span className="metric-value" style={{ 
                  color: riskCategory === 'danger' ? 'var(--color-danger)' : riskCategory === 'warning' ? 'var(--color-warning)' : 'var(--color-safe)'
                }}>
                  {Math.round(riskScore)}
                </span>
                <span className="metric-unit">/100</span>
              </div>
              <div className="sparkline-container">
                <svg width="100%" height="45" viewBox="0 0 300 50" preserveAspectRatio="none">
                  <polyline 
                    points={generateSvgPath(history.risk, 0, 100)} 
                    className="sparkline-path risk" 
                  />
                </svg>
              </div>
            </div>

          </div>

          {/* Middle Row: Camera Feed and Gauges */}
          <div className="feed-and-gauges-grid">
            <CameraFeed
              roadType={roadType}
              confidences={confidences}
              isProcessing={isProcessing}
            />

            <TelemetryGauges
              frictionCoefficient={frictionCoefficient}
              slipRatio={slipRatio}
              stoppingDistance={stoppingDistance}
              vehicleSpeed={vehicleSpeed}
            />
          </div>

          {/* Driver Warning Banner */}
          <AlertPanel
            riskScore={riskScore}
            riskCategory={riskCategory}
            slipRatio={slipRatio}
            roadName={activeRoadName}
            isMuted={isMuted}
          />

        </div>
      </main>
    </div>
  );
}
