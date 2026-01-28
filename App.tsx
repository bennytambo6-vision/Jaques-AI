
import React, { useState, useEffect, useRef, useCallback } from 'react';
import HUD from './components/HUD';
import StatusPanel from './components/StatusPanel';
import Controls from './components/Controls';
import { RobotService } from './services/robotService';
import { GeminiService, GroundingLink } from './services/geminiService';
import { WakeWordService } from './services/wakeWordService';
import { RobotStatus, InteractionState, RobotCommand } from './types';

const App: React.FC = () => {
  const [status, setStatus] = useState<RobotStatus>(RobotService.getInstance().getStatus());
  const [interactionState, setInteractionState] = useState<InteractionState>('IDLE');
  const [transcription, setTranscription] = useState('');
  const [isSystemActive, setIsSystemActive] = useState(false);
  const [isBooted, setIsBooted] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'nav' | 'system' | 'search'>('chat');
  const [groundingLinks, setGroundingLinks] = useState<GroundingLink[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [needsClickToSync, setNeedsClickToSync] = useState(true);
  
  const geminiRef = useRef<GeminiService | null>(null);
  const wakeWordRef = useRef<WakeWordService | null>(null);
  const inactivityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Function to return to initial standby screen
  const enterStandbyMode = useCallback(async () => {
    console.log('[System] Inatividade total detectada. Retornando ao Standby...');
    if (isSystemActive) {
      await geminiRef.current?.stop();
    }
    wakeWordRef.current?.stop();
    setIsSystemActive(false);
    setIsBooted(false);
    setInteractionState('IDLE');
    setTranscription('');
    setGroundingLinks([]);
    setActiveTab('chat');
    
    // Reactivate passive listening after a short delay
    setTimeout(() => {
      wakeWordRef.current?.start();
    }, 1000);
  }, [isSystemActive]);

  // Reset inactivity timer - this will be called on ANY activity
  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimerRef.current) {
      clearTimeout(inactivityTimerRef.current);
    }
    
    // Timer starts as soon as we are "Booted" (out of the first screen)
    if (isBooted) {
      inactivityTimerRef.current = setTimeout(() => {
        enterStandbyMode();
      }, 30000); // 30 seconds of total silence/no interaction
    }
  }, [isBooted, enterStandbyMode]);

  // Handle Initial Start and Wake Word Setup
  const syncAndStartListening = useCallback(() => {
    if (!needsClickToSync) return;
    setNeedsClickToSync(false);
    
    if (!wakeWordRef.current) {
      wakeWordRef.current = new WakeWordService(() => {
        console.log('[App] Wake word detectada!');
        handleToggleSystem(true);
      });
    }
    wakeWordRef.current.start();
  }, [needsClickToSync]);

  const handleToggleSystem = useCallback(async (isFirstBoot = false) => {
    if (!isSystemActive || isFirstBoot) {
      wakeWordRef.current?.stop();
      setInteractionState('LISTENING');
      try {
        if (!geminiRef.current) {
          geminiRef.current = new GeminiService();
        }
        await geminiRef.current.connect({
          onMessage: (text, type) => {
            setTranscription(text);
            if (type === 'ai') setInteractionState('SPEAKING');
            else setInteractionState('LISTENING');
          },
          onStatusChange: (status) => console.log('Gemini Status:', status),
          onGroundingLinks: (links) => {
            setGroundingLinks(prev => {
              const combined = [...prev, ...links];
              const unique = Array.from(new Map(combined.map(item => [item.uri, item])).values());
              return unique.slice(-8);
            });
          }
        });
        setIsSystemActive(true);
        if (isFirstBoot) setIsBooted(true);
      } catch (err) {
        console.error(err);
        setInteractionState('ERROR');
        wakeWordRef.current?.start();
      }
    } else {
      await geminiRef.current?.stop();
      setIsSystemActive(false);
      setInteractionState('IDLE');
      setTranscription('');
      setGroundingLinks([]);
      wakeWordRef.current?.start();
    }
  }, [isSystemActive]);

  // RESET TIMER ON PHYSICAL INTERACTION (Click, Touch, Key)
  useEffect(() => {
    const activityEvents = ['mousedown', 'keydown', 'touchstart'];
    const handleGlobalActivity = () => resetInactivityTimer();

    if (isBooted) {
      activityEvents.forEach(event => window.addEventListener(event, handleGlobalActivity));
      resetInactivityTimer();
    }
    return () => {
      activityEvents.forEach(event => window.removeEventListener(event, handleGlobalActivity));
    };
  }, [isBooted, resetInactivityTimer]);

  // RESET TIMER ON VOICE ACTIVITY (When transcription changes or state is active)
  useEffect(() => {
    if (isBooted && (transcription || interactionState !== 'IDLE')) {
      resetInactivityTimer();
    }
  }, [transcription, interactionState, isBooted, resetInactivityTimer]);

  // Keep robot status updated
  useEffect(() => {
    const statusInterval = setInterval(() => {
      setStatus(RobotService.getInstance().getStatus());
    }, 1000);
    return () => clearInterval(statusInterval);
  }, []);

  const handleCommand = useCallback(async (cmd: RobotCommand) => {
    await RobotService.getInstance().sendCommand(cmd);
    setTranscription(`Executando: ${cmd}`);
    resetInactivityTimer();
  }, [resetInactivityTimer]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    
    setIsSearching(true);
    setInteractionState('THINKING');
    try {
      if (!geminiRef.current) geminiRef.current = new GeminiService();
      const result = await geminiRef.current.searchWeb(searchQuery);
      setTranscription(result.text);
      if (result.links.length > 0) {
        setGroundingLinks(prev => {
          const combined = [...prev, ...result.links];
          const unique = Array.from(new Map(combined.map(item => [item.uri, item])).values());
          return unique.slice(-8);
        });
      }
    } catch (err) {
      console.error(err);
      setTranscription("Erro ao realizar busca web.");
    } finally {
      setIsSearching(false);
      setInteractionState('IDLE');
      setSearchQuery('');
      resetInactivityTimer();
    }
  };

  if (!isBooted) {
    return (
      <div 
        onClick={syncAndStartListening}
        className="h-screen w-screen bg-[#020617] flex flex-col items-center justify-center p-8 text-center cursor-pointer active:scale-[0.99] transition-transform"
      >
        <div className="mb-12 relative">
          {!needsClickToSync && (
            <div className="absolute -inset-24 bg-cyan-500/5 rounded-full animate-pulse blur-3xl pointer-events-none" />
          )}
          <div className="w-40 h-40 border-2 border-cyan-500/10 rounded-full animate-ping absolute inset-0" />
          <div className="w-40 h-40 border-2 border-cyan-500/20 rounded-full animate-pulse relative z-10 flex items-center justify-center">
            <div className={`w-6 h-6 rounded-full transition-all duration-1000 ${needsClickToSync ? 'bg-cyan-900' : 'bg-cyan-400 shadow-[0_0_30px_rgba(34,211,238,1)]'}`} />
            {!needsClickToSync && (
              <div className="absolute inset-4 border-t-2 border-cyan-400/40 rounded-full animate-spin" />
            )}
          </div>
        </div>

        <h1 className="font-orbitron text-5xl font-bold text-gold tracking-[0.3em] mb-4">JAQUES AI</h1>
        
        <div className="space-y-2 h-12 flex flex-col justify-center">
          {needsClickToSync ? (
            <p className="text-cyan-600 font-light animate-pulse tracking-widest uppercase text-xs">
              Toque em qualquer lugar para sincronizar
            </p>
          ) : (
            <>
              <p className="text-cyan-400 font-light tracking-widest uppercase text-xs">
                Escuta passiva ativada
              </p>
              <p className="text-cyan-500/40 font-orbitron font-bold text-lg animate-pulse tracking-[0.2em]">
                DIGA: "JAQUES"
              </p>
            </>
          )}
        </div>

        <div className="mt-12 text-[9px] text-cyan-900 uppercase tracking-[0.4em] max-w-xs leading-relaxed opacity-50">
          Brain Interface v4.0.1 <br /> 
          Standing by for voice activation...
        </div>

        <div className="absolute top-8 left-8 w-16 h-16 border-t-2 border-l-2 border-cyan-500/10" />
        <div className="absolute top-8 right-8 w-16 h-16 border-t-2 border-r-2 border-cyan-500/10" />
        <div className="absolute bottom-8 left-8 w-16 h-16 border-b-2 border-l-2 border-cyan-500/10" />
        <div className="absolute bottom-8 right-8 w-16 h-16 border-b-2 border-r-2 border-cyan-500/10" />
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-[#020617] overflow-hidden relative selection:bg-cyan-500 selection:text-black">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(6,182,212,0.1)_0%,transparent_100%)] pointer-events-none" />

      {/* Top Status Bar */}
      <div className="h-8 bg-black/40 border-b border-cyan-500/10 flex items-center px-6 justify-between text-[8px] font-orbitron tracking-widest uppercase text-cyan-700">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <div className={`w-1.5 h-1.5 rounded-full ${!isSystemActive ? 'bg-emerald-500 animate-pulse' : 'bg-cyan-900'}`} />
            Escuta Passiva: {!isSystemActive ? 'ATIVA' : 'SUSPENSA'}
          </span>
          <span>Wake Word: "JAQUES"</span>
        </div>
        <span>Core Status: OPTIMAL</span>
      </div>

      <main className="flex-1 flex overflow-hidden relative">
        {activeTab === 'nav' && (
          <div className="absolute left-0 top-0 bottom-0 z-40 animate-[slide-in_0.3s_ease-out]">
            <Controls onCommand={handleCommand} />
          </div>
        )}

        {activeTab === 'system' && (
          <div className="absolute right-0 top-0 bottom-0 z-40 animate-[slide-in-right_0.3s_ease-out]">
            <StatusPanel status={status} />
          </div>
        )}

        {activeTab === 'search' && (
          <div className="absolute left-0 right-0 top-16 z-40 flex justify-center px-8 animate-[slide-down_0.3s_ease-out]">
            <form onSubmit={handleSearchSubmit} className="w-full max-w-2xl bg-black/60 backdrop-blur-xl border border-cyan-500/30 p-4 rounded-b-2xl shadow-[0_10px_40px_rgba(0,0,0,0.8)]">
              <div className="flex gap-4">
                <input 
                  type="text" 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Pesquisa Global JAQUES..."
                  className="flex-1 bg-cyan-950/20 border border-cyan-500/20 rounded-lg px-4 py-2 text-cyan-100 placeholder:text-cyan-800 focus:outline-none focus:border-cyan-400 transition-colors"
                />
                <button 
                  disabled={isSearching}
                  type="submit" 
                  className="px-6 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:bg-cyan-900 text-black font-bold rounded-lg transition-all"
                >
                  {isSearching ? 'BUSCANDO...' : 'PESQUISAR'}
                </button>
              </div>
            </form>
          </div>
        )}

        <section className="flex-1 relative">
           <HUD state={interactionState} transcription={transcription} />

           {groundingLinks.length > 0 && (
             <div className="absolute bottom-12 right-12 flex flex-col gap-2 z-30 max-h-[40vh] overflow-y-auto pr-2 custom-scrollbar">
               <h4 className="text-[10px] font-orbitron text-cyan-500 uppercase tracking-widest mb-2 border-b border-cyan-500/20 flex items-center justify-between">
                 <span>Inteligência de Grounding</span>
                 <button onClick={() => setGroundingLinks([])} className="text-red-800 hover:text-red-500">LIMPAR</button>
               </h4>
               {groundingLinks.map((link, idx) => (
                 <a 
                   key={idx} 
                   href={link.uri} 
                   target="_blank" 
                   rel="noopener noreferrer"
                   className="flex items-center gap-2 bg-cyan-950/60 border border-cyan-500/30 px-3 py-2 rounded-md hover:bg-cyan-400 hover:text-black transition-all text-[10px] group"
                 >
                   <span className="truncate max-w-[150px]">{link.title}</span>
                 </a>
               ))}
             </div>
           )}
        </section>
      </main>

      <nav className="h-28 flex items-center justify-center px-8 glass-panel z-50 border-t border-cyan-500/20">
        <div className="flex items-center gap-12">
          <button 
            onClick={() => handleToggleSystem()}
            className={`flex flex-col items-center gap-2 group transition-all ${isSystemActive ? 'text-cyan-400' : 'text-cyan-900 hover:text-cyan-700'}`}
          >
            <div className={`p-4 rounded-xl border ${isSystemActive ? 'border-cyan-400 bg-cyan-400/10 shadow-[0_0_15px_rgba(34,211,238,0.3)]' : 'border-cyan-900'}`}>
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
              </svg>
            </div>
            <span className="text-[10px] font-orbitron tracking-widest uppercase">Live Voice</span>
          </button>

          <button 
            onClick={() => setActiveTab(activeTab === 'search' ? 'chat' : 'search')}
            className={`flex flex-col items-center gap-2 group transition-all ${activeTab === 'search' ? 'text-cyan-400' : 'text-cyan-900 hover:text-cyan-700'}`}
          >
            <div className={`p-4 rounded-xl border ${activeTab === 'search' ? 'border-cyan-400 bg-cyan-400/10 shadow-[0_0_15px_rgba(34,211,238,0.3)]' : 'border-cyan-900'}`}>
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <span className="text-[10px] font-orbitron tracking-widest uppercase">Web Search</span>
          </button>

          <button 
            onClick={() => setActiveTab(activeTab === 'nav' ? 'chat' : 'nav')}
            className={`flex flex-col items-center gap-2 group transition-all ${activeTab === 'nav' ? 'text-cyan-400' : 'text-cyan-900 hover:text-cyan-700'}`}
          >
            <div className={`p-4 rounded-xl border ${activeTab === 'nav' ? 'border-cyan-400 bg-cyan-400/10' : 'border-cyan-900'}`}>
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A2 2 0 013 15.488V6.002a2 2 0 011.332-1.888L10 2l6.668 2.114A2 2 0 0118 6.002v9.486a2 2 0 01-1.106 1.789L11 20l-2 0z" />
              </svg>
            </div>
            <span className="text-[10px] font-orbitron tracking-widest uppercase">Controles</span>
          </button>

          <button 
            onClick={() => setActiveTab(activeTab === 'system' ? 'chat' : 'system')}
            className={`flex flex-col items-center gap-2 group transition-all ${activeTab === 'system' ? 'text-cyan-400' : 'text-cyan-900 hover:text-cyan-700'}`}
          >
            <div className={`p-4 rounded-xl border ${activeTab === 'system' ? 'border-cyan-400 bg-cyan-400/10' : 'border-cyan-900'}`}>
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <span className="text-[10px] font-orbitron tracking-widest uppercase">Sistema</span>
          </button>
        </div>
      </nav>

      <div className="absolute top-0 left-0 w-32 h-32 border-t border-l border-cyan-500/20 pointer-events-none" />
      <div className="absolute top-0 right-0 w-32 h-32 border-t border-r border-cyan-500/20 pointer-events-none" />
    </div>
  );
};

export default App;
