import React from 'react';

interface CameraFeedProps {
  roadType: number;
  confidences: Record<string, number>;
  isProcessing: boolean;
}

const ROAD_INFO = [
  { id: 0, filename: 'road_dry.jpg', label: 'Dry Asphalt' },
  { id: 1, filename: 'road_wet.jpg', label: 'Wet Road' },
  { id: 2, filename: 'road_gravel.jpg', label: 'Gravel Road' },
  { id: 3, filename: 'road_mud.jpg', label: 'Muddy Road' },
  { id: 4, filename: 'road_snow.jpg', label: 'Snow/Ice Road' }
];

export const CameraFeed: React.FC<CameraFeedProps> = ({
  roadType,
  confidences,
  isProcessing
}) => {
  const activeRoad = ROAD_INFO.find((r) => r.id === roadType) || ROAD_INFO[0];
  
  // Custom generated synthetic images or canvas fallbacks are referenced here
  // We'll place the images in the public folder so they load instantly in the browser
  const imageSrc = `/${activeRoad.filename}`;

  return (
    <div className="glass-panel">
      <div className="panel-title">
        <span>Front Camera AI Feed</span>
        <span style={{ fontSize: '11px', color: 'var(--color-accent)' }}>
          {isProcessing ? '⚡ CV ENGINE ACTIVE' : '⚠️ CV ENGINE STANDBY'}
        </span>
      </div>

      <div className="camera-feed-container">
        {/* Main Camera Frame */}
        <img 
          src={imageSrc} 
          alt={activeRoad.label} 
          className="camera-feed-image"
          onError={(e) => {
            // Fallback to simple colored block if image not loaded yet
            const target = e.target as HTMLImageElement;
            target.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="600" height="340" viewBox="0 0 600 340"><rect width="100%" height="100%" fill="%231e293b"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="20" fill="%2394a3b8">Simulated Camera Feed</text></svg>';
          }}
        />

        {/* Dynamic Scanning Elements */}
        <div className="scan-line"></div>
        <div className="cv-overlay">
          <div>CAM_01 // WIDE_ANGLE</div>
          <div style={{ color: 'var(--color-accent)', marginTop: '4px' }}>
            CLASSIFIED: {activeRoad.label.toUpperCase()}
          </div>
        </div>
        <div className="cv-target-box"></div>
      </div>

      {/* Confidence bars */}
      <div className="confidence-list">
        <div style={{ fontSize: '12px', fontWeight: 'bold', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>
          Road Condition Confidence Scores
        </div>
        {ROAD_INFO.map((r) => {
          const confidence = confidences[r.label] !== undefined ? confidences[r.label] : (r.id === roadType ? 0.95 : 0.012);
          const pct = Math.round(confidence * 100);
          const isActive = r.id === roadType;

          return (
            <div key={r.id} className="confidence-item" style={{ opacity: isActive ? 1 : 0.6 }}>
              <span style={{ width: '100px' }}>{r.label}</span>
              <div className="confidence-bar-bg">
                <div 
                  className={`confidence-bar-fill ${isActive ? 'active' : ''}`} 
                  style={{ width: `${pct}%` }}
                ></div>
              </div>
              <span style={{ width: '40px', textAlign: 'right', fontWeight: isActive ? 'bold' : 'normal' }}>
                {pct}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
