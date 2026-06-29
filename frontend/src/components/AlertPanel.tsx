import React, { useEffect, useRef } from 'react';

interface AlertPanelProps {
  riskScore: number;
  riskCategory: string;
  slipRatio: number;
  roadName: string;
  isMuted: boolean;
}

export const AlertPanel: React.FC<AlertPanelProps> = ({
  riskScore,
  riskCategory,
  slipRatio,
  roadName,
  isMuted
}) => {
  const audioContextRef = useRef<AudioContext | null>(null);
  const beepIntervalRef = useRef<number | null>(null);
  const prevCategoryRef = useRef<string>('safe');

  // 1. Voice Alert Speech Synthesis
  useEffect(() => {
    if (isMuted) return;
    
    // Speak only when transitioning to a worse state
    if (riskCategory !== prevCategoryRef.current) {
      let speechText = '';
      
      if (riskCategory === 'warning') {
        speechText = `Warning. Slippery ${roadName} detected. Reduce speed.`;
      } else if (riskCategory === 'danger') {
        if (Math.abs(slipRatio) > 0.15) {
          speechText = "Danger. High wheel slip detected. Loss of traction imminent.";
        } else {
          speechText = "Danger. Critical skidding risk. Slow down immediately.";
        }
      }
      
      if (speechText && 'speechSynthesis' in window) {
        // Cancel ongoing speech to play the new alert immediately
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(speechText);
        utterance.rate = 1.0;
        utterance.pitch = 1.0;
        window.speechSynthesis.speak(utterance);
      }
      
      prevCategoryRef.current = riskCategory;
    }
  }, [riskCategory, slipRatio, roadName, isMuted]);

  // 2. Synthesize Warning Beeps via Web Audio API
  useEffect(() => {
    // Clear any existing beep loops
    if (beepIntervalRef.current) {
      window.clearInterval(beepIntervalRef.current);
      beepIntervalRef.current = null;
    }

    if (isMuted || riskCategory === 'safe') {
      return;
    }

    // Initialize AudioContext lazily
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }

    const ctx = audioContextRef.current;
    
    const playBeep = (freq: number, duration: number) => {
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      
      gain.gain.setValueAtTime(0.08, ctx.currentTime); // Low volume
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration); // Fade out
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start();
      osc.stop(ctx.currentTime + duration);
    };

    if (riskCategory === 'warning') {
      // Play 600Hz beep every 1.5 seconds
      playBeep(600, 0.25);
      beepIntervalRef.current = window.setInterval(() => {
        playBeep(600, 0.25);
      }, 1500);
    } else if (riskCategory === 'danger') {
      // Play rapid 800Hz double-beeps every 0.6 seconds
      const playDangerDoubleBeep = () => {
        playBeep(850, 0.1);
        setTimeout(() => {
          playBeep(850, 0.1);
        }, 150);
      };
      
      playDangerDoubleBeep();
      beepIntervalRef.current = window.setInterval(() => {
        playDangerDoubleBeep();
      }, 700);
    }

    return () => {
      if (beepIntervalRef.current) {
        window.clearInterval(beepIntervalRef.current);
      }
    };
  }, [riskCategory, isMuted]);

  // Alert banner properties based on category
  let alertClass = 'safe';
  let titleText = 'SYSTEM ACTIVE // NORMAL';
  let descText = 'Tire-road traction is optimal. Drive safely.';
  let iconText = '🟢';

  if (riskCategory === 'warning') {
    alertClass = 'warning';
    titleText = 'WARNING // SLIPPERY ROAD';
    descText = `Reduced friction coefficient detected on ${roadName}. Maintain distance and avoid abrupt steering.`;
    iconText = '⚠️';
  } else if (riskCategory === 'danger') {
    alertClass = 'danger';
    titleText = 'DANGER // CRITICAL TRACTION LOSS';
    descText = Math.abs(slipRatio) > 0.15 
      ? 'CRITICAL WHEEL SLIP DETECTED! Braking effectiveness reduced. Release brakes slightly or stabilize steer.'
      : 'SKIDDING RISK CRITICAL! High speed on low friction road. Slow down immediately.';
    iconText = '🚨';
  }

  return (
    <div className={`driver-alert-panel ${alertClass}`}>
      <div className="alert-icon-wrapper">
        <span>{iconText}</span>
      </div>
      <div className="alert-message-content">
        <div className="alert-title" style={{ 
          color: riskCategory === 'danger' ? 'var(--color-danger)' : riskCategory === 'warning' ? 'var(--color-warning)' : 'var(--color-safe)' 
        }}>
          {titleText}
        </div>
        <div className="alert-desc">{descText}</div>
      </div>
      <div style={{ textAlign: 'right' }}>
        <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)', fontFamily: 'var(--font-mono)' }}>
          RISK SCORE
        </div>
        <div style={{ 
          fontSize: '28px', 
          fontWeight: 'bold', 
          fontFamily: 'var(--font-mono)',
          color: riskCategory === 'danger' ? 'var(--color-danger)' : riskCategory === 'warning' ? 'var(--color-warning)' : 'var(--color-safe)'
        }}>
          {Math.round(riskScore)}/100
        </div>
      </div>
    </div>
  );
};
