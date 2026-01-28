
export class WakeWordService {
  private recognition: any;
  private isListening: boolean = false;
  private onWakeWord: () => void;

  constructor(onWakeWord: () => void) {
    this.onWakeWord = onWakeWord;
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    
    if (SpeechRecognition) {
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = 'pt-BR';

      this.recognition.onresult = (event: any) => {
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            const transcript = event.results[i][0].transcript.toLowerCase();
            console.log('[WakeWord] Heard:', transcript);
            if (transcript.includes('jaques') || transcript.includes('jacques') || transcript.includes('jack')) {
              this.onWakeWord();
            }
          }
        }
      };

      this.recognition.onend = () => {
        if (this.isListening) {
          this.recognition.start();
        }
      };

      this.recognition.onerror = (event: any) => {
        console.error('[WakeWord] Error:', event.error);
        if (event.error === 'not-allowed') {
          this.isListening = false;
        }
      };
    }
  }

  start() {
    if (this.recognition && !this.isListening) {
      this.isListening = true;
      try {
        this.recognition.start();
        console.log('[WakeWord] Started passive listening...');
      } catch (e) {
        console.error('[WakeWord] Start failed:', e);
      }
    }
  }

  stop() {
    this.isListening = false;
    if (this.recognition) {
      this.recognition.stop();
      console.log('[WakeWord] Stopped passive listening.');
    }
  }
}
