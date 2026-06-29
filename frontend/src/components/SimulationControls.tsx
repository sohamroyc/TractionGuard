import React from 'react';

interface SimulationControlsProps {
  vehicleSpeed: number;
  setVehicleSpeed: (speed: number) => void;
  slipOffset: number;
  setSlipOffset: (offset: number) => void;
  brakeForce: number;
  setBrakeForce: (force: number) => void;
  steeringAngle: number;
  setSteeringAngle: (angle: number) => void;
  roadType: number;
  setRoadType: (type: number) => void;
  isMuted: boolean;
  setIsMuted: (muted: boolean) => void;
}

const ROAD_TYPES = [
  { id: 0, name: 'Dry Asphalt' },
  { id: 1, name: 'Wet Road' },
  { id: 2, name: 'Gravel Road' },
  { id: 3, name: 'Muddy Road' },
  { id: 4, name: 'Snow/Ice Road' }
];

export const SimulationControls: React.FC<SimulationControlsProps> = ({
  vehicleSpeed,
  setVehicleSpeed,
  slipOffset,
  setSlipOffset,
  brakeForce,
  setBrakeForce,
  steeringAngle,
  setSteeringAngle,
  roadType,
  setRoadType,
  isMuted,
  setIsMuted
}) => {
  return (
    <div className="glass-panel controls-sidebar">
      <div className="panel-title">
        <span>Simulation Controls</span>
        <button 
          className={`mute-btn ${isMuted ? 'active' : ''}`}
          onClick={() => setIsMuted(!isMuted)}
        >
          {isMuted ? '🔇 Muted' : '🔊 Audio On'}
        </button>
      </div>

      {/* Road Preset */}
      <div className="control-group">
        <label className="control-label">
          <span>Road Surface Type</span>
        </label>
        <div className="road-selection-grid">
          {ROAD_TYPES.map((t) => (
            <button
              key={t.id}
              className={`road-btn ${roadType === t.id ? 'active' : ''}`}
              onClick={() => setRoadType(t.id)}
            >
              {t.name}
            </button>
          ))}
        </div>
      </div>

      {/* Vehicle Speed */}
      <div className="control-group">
        <label className="control-label">
          <span>Vehicle Speed</span>
          <span className="control-value">{vehicleSpeed} km/h</span>
        </label>
        <input
          type="range"
          min="0"
          max="180"
          value={vehicleSpeed}
          onChange={(e) => setVehicleSpeed(Number(e.target.value))}
          className="slider-input"
        />
      </div>

      {/* Slip Offset */}
      <div className="control-group">
        <label className="control-label">
          <span>Wheel Slip Offset</span>
          <span className={`control-value ${slipOffset !== 0 ? 'slip-active' : ''}`} style={{ 
            color: slipOffset > 15 || slipOffset < -15 ? '#ef4444' : slipOffset !== 0 ? '#f59e0b' : 'var(--color-accent)'
          }}>
            {slipOffset > 0 ? `+${slipOffset}% (Spin)` : slipOffset < 0 ? `${slipOffset}% (Lock)` : '0% (Synced)'}
          </span>
        </label>
        <input
          type="range"
          min="-50"
          max="100"
          value={slipOffset}
          onChange={(e) => setSlipOffset(Number(e.target.value))}
          className="slider-input"
        />
        <div style={{ fontSize: '10px', color: 'var(--color-text-secondary)', marginTop: '4px', textAlign: 'center' }}>
          Simulates friction mismatch between tires and surface
        </div>
      </div>

      {/* Brake Force */}
      <div className="control-group">
        <label className="control-label">
          <span>Brake Force</span>
          <span className="control-value">{brakeForce}%</span>
        </label>
        <input
          type="range"
          min="0"
          max="100"
          value={brakeForce}
          onChange={(e) => setBrakeForce(Number(e.target.value))}
          className="slider-input"
        />
      </div>

      {/* Steering Angle */}
      <div className="control-group">
        <label className="control-label">
          <span>Steering Angle</span>
          <span className="control-value">
            {steeringAngle > 0 ? `R ${steeringAngle}°` : steeringAngle < 0 ? `L ${Math.abs(steeringAngle)}°` : '0° (Straight)'}
          </span>
        </label>
        <input
          type="range"
          min="-45"
          max="45"
          value={steeringAngle}
          onChange={(e) => setSteeringAngle(Number(e.target.value))}
          className="slider-input"
        />
      </div>
    </div>
  );
};
