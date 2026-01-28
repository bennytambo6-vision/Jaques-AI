
import React from 'react';
import { RobotCommand } from '../types';

interface ControlsProps {
  onCommand: (cmd: RobotCommand) => void;
}

const Controls: React.FC<ControlsProps> = ({ onCommand }) => {
  return (
    <div className="p-6 border-r border-cyan-500/20 bg-black/40 backdrop-blur-md w-72 h-full flex flex-col gap-6">
      <h2 className="font-orbitron text-sm tracking-widest text-cyan-500 uppercase border-b border-cyan-500/30 pb-2">
        Controle do Robô
      </h2>

      <div className="space-y-4">
        <h3 className="text-[10px] uppercase text-cyan-600 tracking-[0.2em] mb-2 font-bold">Comandos de Operação</h3>
        
        <button 
          onClick={() => onCommand(RobotCommand.STOP)}
          className="w-full py-3 bg-red-950/40 border border-red-500/50 text-red-400 hover:bg-red-500 hover:text-white text-xs font-bold uppercase tracking-widest transition-all rounded-sm shadow-[0_0_15px_rgba(239,68,68,0.1)] hover:shadow-[0_0_20px_rgba(239,68,68,0.3)]"
        >
          Paragem de Emergência
        </button>

        <button 
          onClick={() => onCommand(RobotCommand.FOLLOW)}
          className="w-full py-3 bg-emerald-950/40 border border-emerald-500/50 text-emerald-400 hover:bg-emerald-500 hover:text-white text-xs font-bold uppercase tracking-widest transition-all rounded-sm"
        >
          Modo Acompanhar
        </button>

        <button 
          onClick={() => onCommand(RobotCommand.HOME)}
          className="w-full py-3 bg-blue-950/40 border border-blue-500/50 text-blue-400 hover:bg-blue-500 hover:text-white text-xs font-bold uppercase tracking-widest transition-all rounded-sm"
        >
          Retornar à Base
        </button>
      </div>

      <div className="mt-auto p-4 border border-cyan-500/10 rounded-lg bg-cyan-950/5">
        <div className="text-[9px] text-cyan-700 uppercase tracking-widest mb-1">Status Operacional</div>
        <div className="text-[10px] text-cyan-300 font-mono">AGUARDANDO COMANDO DE VOZ OU MANUAL...</div>
      </div>
    </div>
  );
};

export default Controls;
