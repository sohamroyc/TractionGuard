import React from 'react';

interface TelemetryGaugesProps {
  frictionCoefficient: number;
  slipRatio: number;
  stoppingDistance: number;
  vehicleSpeed: number;
}

export const TelemetryGauges: React.FC<TelemetryGaugesProps> = ({
  frictionCoefficient,
  slipRatio,
  stoppingDistance,
  vehicleSpeed
}) => {
  // 1. Friction Coefficient Gauge math
  // Arc from -120 to +120 degrees
  const muPercent = Math.min(Math.max(frictionCoefficient, 0), 1);
  const muRotation = -120 + (muPercent * 240);
  
  // 2. Slip Ratio styling
  const slipPercent = Math.abs(slipRatio) * 100;
  const isSlipCritical = slipPercent > 15;
  const slipRotation = -120 + (Math.min(slipPercent / 40, 1) * 240); // Cap dial rendering at 40% slip
  
  // 3. Stopping Distance Track math
  // Say the max visual stopping distance scale is 120 meters
  const trackPercent = Math.min((stoppingDistance / 120) * 100, 90);

  return (
    <div className="gauges-section">
      {/* Friction and Slip Dials Row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
        {/* Friction Coefficient Card */}
        <div className="glass-panel gauge-card">
          <div className="metric-header" style={{ marginBottom: '8px' }}>Friction Coefficient</div>
          <div className="gauge-svg-container">
            <svg width="120" height="120" viewBox="0 0 150 150">
              {/* Gauge Background track */}
              <path 
                d="M 25 110 A 60 60 0 1 1 125 110" 
                fill="none" 
                stroke="rgba(255,255,255,0.05)" 
                strokeWidth="12" 
                strokeLinecap="round"
              />
              {/* Friction Range Colors (Low to High friction zones) */}
              {/* Red zone (Ice) */}
              <path 
                d="M 25 110 A 60 60 0 0 1 45 68" 
                fill="none" 
                stroke="#ef4444" 
                strokeWidth="12"
              />
              {/* Yellow zone (Mud/Wet) */}
              <path 
                d="M 45 68 A 60 60 0 0 1 95 31" 
                fill="none" 
                stroke="#f59e0b" 
                strokeWidth="12"
              />
              {/* Green zone (Dry) */}
              <path 
                d="M 95 31 A 60 60 0 0 1 125 110" 
                fill="none" 
                stroke="#10b981" 
                strokeWidth="12"
                strokeLinecap="round"
              />
              {/* Needle */}
              <g className="gauge-needle" style={{ transform: `rotate(${muRotation}deg)` }}>
                <polygon points="75,20 70,75 80,75" fill="var(--color-accent)" />
                <circle cx="75" cy="75" r="8" fill="var(--color-text-primary)" />
              </g>
            </svg>
            <div className="gauge-label-inner" style={{ color: frictionCoefficient < 0.3 ? 'var(--color-danger)' : frictionCoefficient < 0.6 ? 'var(--color-warning)' : 'var(--color-safe)' }}>
              μ {frictionCoefficient.toFixed(2)}
            </div>
          </div>
        </div>

        {/* Wheel Slip Ratio Card */}
        <div className="glass-panel gauge-card">
          <div className="metric-header" style={{ marginBottom: '8px' }}>Wheel Slip Ratio</div>
          <div className="gauge-svg-container">
            <svg width="120" height="120" viewBox="0 0 150 150">
              <path 
                d="M 25 110 A 60 60 0 1 1 125 110" 
                fill="none" 
                stroke="rgba(255,255,255,0.05)" 
                strokeWidth="12" 
                strokeLinecap="round"
              />
              {/* Normal zone (0-15%) */}
              <path 
                d="M 25 110 A 60 60 0 0 1 95 31" 
                fill="none" 
                stroke="rgba(255, 255, 255, 0.15)" 
                strokeWidth="12"
              />
              {/* Critical zone (>15%) */}
              <path 
                d="M 95 31 A 60 60 0 0 1 125 110" 
                fill="none" 
                stroke="#ef4444" 
                strokeWidth="12"
                strokeLinecap="round"
              />
              {/* Needle */}
              <g className="gauge-needle" style={{ transform: `rotate(${slipRotation}deg)` }}>
                <polygon points="75,20 70,75 80,75" fill={isSlipCritical ? 'var(--color-danger)' : 'var(--color-text-primary)'} />
                <circle cx="75" cy="75" r="8" fill="var(--color-text-primary)" />
              </g>
            </svg>
            <div className={`gauge-label-inner slip-value ${isSlipCritical ? 'danger' : ''}`}>
              {slipRatio >= 0 ? '+' : ''}{Math.round(slipRatio * 100)}%
            </div>
          </div>
        </div>
      </div>

      {/* Stopping Distance Visualizer */}
      <div className="stopping-distance-visualizer">
        <div className="metric-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Predictive Stopping Distance</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '14px', color: 'var(--color-accent)', fontWeight: 'bold' }}>
            {stoppingDistance.toFixed(1)} meters
          </span>
        </div>
        
        {/* Track visualization */}
        <div className="road-track">
          <div className="road-dashed-lines"></div>
          {/* Car position */}
          <div className="car-icon">🚗</div>
          {/* Braking zone indicator bar */}
          <div className="braking-zone" style={{ width: `${trackPercent}%` }}>
            {stoppingDistance > 0 && (
              <div className="braking-end-marker" style={{ left: '100%' }}></div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--color-text-secondary)', marginTop: '8px' }}>
          <span>0m</span>
          <span>Speed: {vehicleSpeed} km/h</span>
          <span>Target stopping limit (max 120m)</span>
        </div>
      </div>
    </div>
  );
};
