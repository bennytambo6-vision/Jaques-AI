
import { GoogleGenAI, LiveServerMessage, Modality, Type, FunctionDeclaration, GenerateContentResponse } from '@google/genai';
import { RobotCommand } from '../types';
import { RobotService } from './robotService';
import { SYSTEM_PROMPT } from '../constants.tsx';

// Audio Helpers
function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

export interface GroundingLink {
  title: string;
  uri: string;
  source: 'maps' | 'search';
}

export class GeminiService {
  private ai: any;
  private sessionPromise: Promise<any> | null = null;
  private audioContext: AudioContext | null = null;
  private outputAudioContext: AudioContext | null = null;
  private nextStartTime = 0;
  private sources = new Set<AudioBufferSourceNode>();
  private robotService = RobotService.getInstance();

  constructor() {
    this.ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  }

  async searchWeb(query: string): Promise<{ text: string; links: GroundingLink[] }> {
    const response: GenerateContentResponse = await this.ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: query,
      config: {
        tools: [{ googleSearch: {} }],
        thinkingConfig: { thinkingBudget: 0 } // Low latency for search results too
      },
    });

    const links: GroundingLink[] = response.candidates?.[0]?.groundingMetadata?.groundingChunks?.map((chunk: any) => {
      if (chunk.web) {
        return { title: chunk.web.title, uri: chunk.web.uri, source: 'search' };
      }
      return null;
    }).filter(Boolean) || [];

    return { text: response.text || '', links };
  }

  async fastChat(message: string): Promise<string> {
    const response = await this.ai.models.generateContent({
      model: 'gemini-flash-lite-latest',
      contents: message,
      config: {
        thinkingConfig: { thinkingBudget: 0 }
      }
    });
    return response.text || '';
  }

  private async getPosition(): Promise<GeolocationPosition | null> {
    return new Promise((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(resolve, () => resolve(null));
    });
  }

  async connect(callbacks: {
    onMessage?: (text: string, type: 'user' | 'ai') => void;
    onStatusChange?: (status: string) => void;
    onGroundingLinks?: (links: GroundingLink[]) => void;
  }) {
    if (this.sessionPromise) return;

    this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
    this.outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });

    const robotControlTool: FunctionDeclaration = {
      name: 'controlRobot',
      parameters: {
        type: Type.OBJECT,
        description: 'Control the robot movement and navigation.',
        properties: {
          command: {
            type: Type.STRING,
            description: 'The movement command or destination.',
            enum: Object.values(RobotCommand),
          },
        },
        required: ['command'],
      },
    };

    const webSearchTool: FunctionDeclaration = {
      name: 'webSearch',
      parameters: {
        type: Type.OBJECT,
        description: 'Search the internet for real-time information, news, or complex queries.',
        properties: {
          query: {
            type: Type.STRING,
            description: 'The search query to lookup on the web.',
          },
        },
        required: ['query'],
      },
    };

    this.sessionPromise = this.ai.live.connect({
      model: 'gemini-2.5-flash-native-audio-preview-12-2025',
      callbacks: {
        onopen: () => {
          console.log('[Gemini] Connected with Advanced Grounding Tools');
          this.startMicStream();
          callbacks.onStatusChange?.('Conectado');
        },
        onmessage: async (message: LiveServerMessage) => {
          const audioBase64 = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
          if (audioBase64 && this.outputAudioContext) {
            const buffer = await decodeAudioData(decode(audioBase64), this.outputAudioContext, 24000, 1);
            const source = this.outputAudioContext.createBufferSource();
            source.buffer = buffer;
            source.connect(this.outputAudioContext.destination);
            
            this.nextStartTime = Math.max(this.nextStartTime, this.outputAudioContext.currentTime);
            source.start(this.nextStartTime);
            this.nextStartTime += buffer.duration;
            this.sources.add(source);
            source.onended = () => this.sources.delete(source);
          }

          if (message.serverContent?.outputTranscription) {
            callbacks.onMessage?.(message.serverContent.outputTranscription.text, 'ai');
          }
          if (message.serverContent?.inputTranscription) {
            callbacks.onMessage?.(message.serverContent.inputTranscription.text, 'user');
          }

          const groundingMetadata = (message as any).serverContent?.groundingMetadata;
          if (groundingMetadata?.groundingChunks) {
            const links: GroundingLink[] = groundingMetadata.groundingChunks
              .map((chunk: any) => {
                 if (chunk.maps) return { title: chunk.maps.title || 'Local no Mapa', uri: chunk.maps.uri, source: 'maps' as const };
                 return null;
              })
              .filter(Boolean);
            
            if (links.length > 0) {
              callbacks.onGroundingLinks?.(links);
            }
          }

          if (message.toolCall) {
            for (const fc of message.toolCall.functionCalls) {
              if (fc.name === 'controlRobot') {
                const cmd = (fc.args as any).command as RobotCommand;
                await this.robotService.sendCommand(cmd);
                
                const session = await this.sessionPromise;
                session.sendToolResponse({
                  functionResponses: {
                    id: fc.id,
                    name: fc.name,
                    response: { result: 'Comando executado com sucesso.' },
                  }
                });
              } else if (fc.name === 'webSearch') {
                const query = (fc.args as any).query;
                callbacks.onStatusChange?.(`Pesquisando: ${query}`);
                
                const searchResult = await this.searchWeb(query);
                if (searchResult.links.length > 0) {
                  callbacks.onGroundingLinks?.(searchResult.links);
                }

                const session = await this.sessionPromise;
                session.sendToolResponse({
                  functionResponses: {
                    id: fc.id,
                    name: fc.name,
                    response: { result: `Resultados para "${query}": ${searchResult.text}` },
                  }
                });
              }
            }
          }

          if (message.serverContent?.interrupted) {
            this.sources.forEach(s => s.stop());
            this.sources.clear();
            this.nextStartTime = 0;
          }
        },
        onerror: (e: any) => console.error('[Gemini] Error:', e),
        onclose: () => {
          this.sessionPromise = null;
          callbacks.onStatusChange?.('Desconectado');
        }
      },
      config: {
        responseModalities: [Modality.AUDIO],
        systemInstruction: SYSTEM_PROMPT + "\nVocê tem acesso à Busca na Web. Se o usuário perguntar sobre notícias ou informações em tempo real, use a ferramenta webSearch.",
        thinkingConfig: { thinkingBudget: 0 }, // DISABLE THINKING FOR MINIMUM LATENCY
        tools: [
          { functionDeclarations: [robotControlTool, webSearchTool] }
        ],
        outputAudioTranscription: {},
        inputAudioTranscription: {},
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } // SWITCHED TO FEMININE VOICE 'Kore'
        }
      }
    });

    return this.sessionPromise;
  }

  private async startMicStream() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const source = this.audioContext!.createMediaStreamSource(stream);
      const processor = this.audioContext!.createScriptProcessor(4096, 1, 1);

      processor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);
        const l = inputData.length;
        const int16 = new Int16Array(l);
        for (let i = 0; i < l; i++) {
          int16[i] = inputData[i] * 32768;
        }
        const pcmData = encode(new Uint8Array(int16.buffer));
        
        this.sessionPromise?.then(session => {
          session.sendRealtimeInput({
            media: { data: pcmData, mimeType: 'audio/pcm;rate=16000' }
          });
        });
      };

      source.connect(processor);
      processor.connect(this.audioContext!.destination);
    } catch (err) {
      console.error('Failed to get mic stream', err);
    }
  }

  async stop() {
    const session = await this.sessionPromise;
    session?.close();
    this.sessionPromise = null;
    this.audioContext?.close();
    this.outputAudioContext?.close();
  }
}
