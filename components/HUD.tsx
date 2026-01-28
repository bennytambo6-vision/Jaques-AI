
import React from 'react';
import { InteractionState } from '../types';

interface HUDProps {
  state: InteractionState;
  transcription: string;
}

const HUD: React.FC<HUDProps> = ({ state, transcription }) => {
  const isIdle = state === 'IDLE';

  return (
    <div className="relative flex flex-col items-center justify-center h-full w-full overflow-hidden">
      {/* Cinematic Title from Image */}
      <div className="absolute top-12 left-0 right-0 text-center z-30">
        <h2 className="font-orbitron text-3xl font-bold tracking-[0.4em] text-gold">
          JAQUES AI
        </h2>
      </div>

      {/* Background Ambience */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(6,182,212,0.15)_0%,transparent_70%)]" />

      {/* Central Core Structure */}
      <div className="relative w-80 h-80 flex items-center justify-center">
        {/* Horizontal Lens Flare */}
        <div className="lens-flare" />
        
        {/* Outer Rotating Rings */}
        <div className="absolute inset-0 border border-cyan-500/10 rounded-full animate-[spin_40s_linear_infinite]" />
        <div className="absolute inset-4 border border-cyan-500/20 rounded-full animate-[spin_25s_linear_infinite_reverse]" />
        <div className="absolute inset-10 border-2 border-dashed border-cyan-500/5 rounded-full" />

        {/* Pulsing Core */}
        <div className={`relative w-48 h-48 rounded-full flex items-center justify-center transition-transform duration-500 ${!isIdle ? 'scale-110' : 'scale-100'}`}>
          {/* Internal Glow Layers */}
          <div className="absolute inset-0 bg-cyan-500/10 rounded-full blur-2xl" />
          <div className="absolute inset-8 bg-cyan-400/20 rounded-full blur-xl animate-pulse" />
          
          {/* Main SVG Core */}
          <svg viewBox="0 0 100 100" className="w-full h-full relative z-10 glow-blue">
            <circle cx="50" cy="50" r="48" fill="none" stroke="currentColor" strokeWidth="0.5" className="text-cyan-500/30" />
            
            {/* Concentric Progress Rings */}
            <circle 
              cx="50" cy="50" r="40" 
              fill="none" stroke="currentColor" strokeWidth="2" 
              strokeDasharray="180 360"
              className={`text-cyan-400 animate-[spin_4s_linear_infinite] ${isIdle ? 'opacity-30' : 'opacity-100'}`} 
            />
            <circle 
              cx="50" cy="50" r="32" 
              fill="none" stroke="currentColor" strokeWidth="1" 
              strokeDasharray="40 10"
              className="text-cyan-500 animate-[spin_8s_linear_infinite_reverse]" 
            />

            {/* Solid Center */}
            <circle cx="50" cy="50" r="12" className={`fill-cyan-400 transition-all duration-300 ${!isIdle ? 'scale-125' : 'scale-100'}`} />
            <circle cx="50" cy="50" r="16" fill="none" stroke="currentColor" strokeWidth="1" className="text-cyan-400/50" />
          </svg>

          {/* Active Rings */}
          {!isIdle && (
            <>
              <div className="absolute inset-0 border border-cyan-400/40 rounded-full pulse-ring" />
              <div className="absolute inset-0 border border-cyan-400/20 rounded-full pulse-ring [animation-delay:1s]" />
            </>
          )}
        </div>
      </div>

      {/* Voice Status Text - Removed transcription <p> */}
      <div className="mt-16 z-20 max-w-xl text-center px-4">
        <div className="text-[10px] font-orbitron tracking-[0.5em] text-cyan-600 uppercase">
          {isIdle ? 'Sistema em Espera - Chame "Jaques"' : `Sistemas Ativos - ${state}`}
        </div>
      </div>

      <div className="absolute inset-0 hud-scanline opacity-10 pointer-events-none" />
    </div>
  );
};

export default HUD;
