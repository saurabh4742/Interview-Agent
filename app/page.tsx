'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { useState, useEffect, useRef } from 'react';
import { Mic, Send, Volume2, StopCircle, Loader2, Bot, User } from 'lucide-react';
import { CodeBubble } from './CodeBubble';

export default function InterviewPage() {
  const [input, setInput] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isVoicesLoaded, setIsVoicesLoaded] = useState(false);
  
  const recognitionRef = useRef<any>(null);
  const silenceTimerRef = useRef<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // --- 1. CHAT CONFIGURATION ---
  const { messages, status, sendMessage } = useChat({
    transport: new DefaultChatTransport({
      api: '/api/chat',
    }),
    onFinish: ({ message }) => {
      if (message?.parts) {
        const textToSpeak = message.parts
          .filter(p => p.type === 'text')
          .map(p => (p as any).text)
          .join('');
        if (textToSpeak) {
          setTimeout(() => {
            speak(textToSpeak);
          }, 1000); 
        }
      }
    },
  });

  const [isListening, setIsListening] = useState(false);

  // --- 2. VOICE LOADING LOGIC ---
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const loadVoices = () => {
      const available = window.speechSynthesis.getVoices();
      if (available.length > 0) {
        setVoices(available);
        setIsVoicesLoaded(true);
      }
    };

    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;

    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // --- 3. SPEAKING LOGIC ---
  const speak = (text: string) => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      
      const currentVoices = window.speechSynthesis.getVoices();
      const preferredVoice = currentVoices.find(v => v.name.includes('Google US English')) 
                          || currentVoices.find(v => v.name.includes('Zira'))
                          || currentVoices.find(v => v.name.includes('Female'))
                          || currentVoices[0];

      if (preferredVoice) {
        utterance.voice = preferredVoice;
        utterance.rate = 0.95;
        utterance.pitch = 1; 
      }
      
      window.speechSynthesis.speak(utterance);
    }
  };

  // --- 4. LISTENING LOGIC ---
  const startListening = () => {
    // @ts-ignore
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return alert("Use Chrome for voice.");

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = true;

    recognition.onstart = () => setIsListening(true);
    
    recognition.onresult = (event: any) => {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);

      let currentTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        currentTranscript += event.results[i][0].transcript;
      }
      setInput(currentTranscript);

      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
        textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
      }

      silenceTimerRef.current = setTimeout(() => {
        recognition.stop();
        setIsListening(false);
        if (currentTranscript.trim()) {
           sendMessage({ text: currentTranscript });
           setInput('');
           if (textareaRef.current) textareaRef.current.style.height = 'auto';
        }
      }, 2500); 
    };

    recognition.onend = () => {
      setIsListening(false);
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    };
    
    recognitionRef.current = recognition;
    recognition.start();
  };

  const stopListeningManual = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    }
  };

  // --- 5. SUBMISSION LOGIC ---
  const submitMessage = () => {
    if (!input.trim()) return;
    stopListeningManual();
    sendMessage({ text: input });
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitMessage();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitMessage();
    }
  };

  const handleInputResize = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const target = e.target;
    target.style.height = 'auto';
    target.style.height = `${target.scrollHeight}px`;
  };

  // --- 6. RENDER: LOADING SCREEN ---
  if (!isVoicesLoaded) {
    return (
      <div className="flex flex-col h-screen items-center justify-center bg-zinc-950 text-gray-100">
        <Loader2 className="w-10 h-10 text-white animate-spin mb-4" />
        <h2 className="text-xl font-light tracking-wide">Initializing Interviewer...</h2>
      </div>
    );
  }

  // --- 7. RENDER: MAIN APP ---
  return (
    <div className="flex flex-col h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-zinc-700 selection:text-white">
      
      {/* HEADER: Minimalist */}
      <header className="p-4 bg-zinc-950 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-2 cursor-pointer hover:bg-zinc-900 px-3 py-1.5 rounded-lg transition-colors">
          <span className="font-medium text-lg text-zinc-200">AI Interview</span>
          <span className="text-zinc-500 text-lg">By</span>
          <span className='text-sm text-[#0069a8]'>Saurabh</span>
        </div>
        
        {/* Status Badge */}
        <div className="flex items-center gap-2 px-3 py-1 bg-zinc-900 rounded-full border border-zinc-800">
           {isListening ? (
             <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                </span>
                <span className="text-xs text-zinc-300 font-medium">Listening</span>
             </div>
           ) : (
             <div className="flex items-center gap-2">
               <Volume2 className="w-3 h-3 text-zinc-500" />
               <span className="text-xs text-zinc-500">Auto-send enabled</span>
             </div>
           )}
        </div>
      </header>

      {/* CHAT AREA: Centered Column */}
      <main className="flex-1 overflow-y-auto w-full">
        <div className="max-w-6xl mx-auto flex flex-col gap-6 p-4 pb-32">
          
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-[50vh] text-center opacity-0 animate-in fade-in slide-in-from-bottom-4 duration-700">
              <div className="w-16 h-16 bg-zinc-800 rounded-full flex items-center justify-center mb-6">
                <Bot className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-2xl font-semibold mb-2">I'm ready to interview you.</h2>
              <p className="text-zinc-500">Tap the microphone below or type to begin.</p>
            </div>
          )}

          {messages.map((m) => {
            const content = m.parts 
              ? m.parts.map(p => p.type === 'text' ? p.text : '').join('')
              : m.content;

            const isUser = m.role === 'user';

            return (
              <div key={m.id} className={`flex gap-4 ${isUser ? 'justify-end' : 'justify-start'}`}>
                
                {/* AI Avatar (Left side only) */}
                {!isUser && (
                  <div className="w-8 h-8 rounded-full bg-green-600/20 flex items-center justify-center flex-shrink-0 mt-1 border border-green-600/30">
                    <Bot className="w-5 h-5 text-green-500" />
                  </div>
                )}

                {/* Message Bubble */}
                <div className={`max-w-[85%] md:max-w-[75%] ${
                  isUser 
                    ? 'bg-zinc-800 text-zinc-100 px-5 py-3 rounded-3xl rounded-tr-md' 
                    : 'text-zinc-100 px-1 py-1' // AI looks like text document, less like a bubble
                }`}>
                  <CodeBubble content={content} />
                </div>

                {/* User Avatar (Right side only - optional, often omitted in GPT style but good for clarity) */}
                {isUser && (
                   <div className="w-8 h-8 rounded-full bg-zinc-700 flex items-center justify-center flex-shrink-0 mt-1">
                      <User className="w-5 h-5 text-zinc-300" />
                   </div>
                )}
              </div>
            );
          })}
          
          {status === 'streaming' && (
            <div className="flex gap-4">
               <div className="w-8 h-8 rounded-full bg-green-600/20 flex items-center justify-center flex-shrink-0 border border-green-600/30">
                  <Bot className="w-5 h-5 text-green-500" />
               </div>
               <div className="flex items-center gap-1 mt-2">
                 <div className="w-2 h-2 bg-zinc-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                 <div className="w-2 h-2 bg-zinc-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                 <div className="w-2 h-2 bg-zinc-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
               </div>
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>
      </main>

      {/* FOOTER: Floating Input Bar */}
      <footer className="fixed bottom-0 left-0 w-full bg-gradient-to-t from-zinc-950 via-zinc-950 to-transparent pb-6 pt-10 px-4">
        <div className="max-w-3xl mx-auto">
           <form onSubmit={handleFormSubmit} className="relative flex items-end gap-2 bg-zinc-800/80 backdrop-blur-md border border-zinc-700/50 rounded-[26px] p-2 shadow-lg ring-1 ring-white/5 focus-within:ring-white/10 transition-all">
             
             {/* Mic Button (Left) */}
             <button 
                type="button" 
                onClick={isListening ? stopListeningManual : startListening} 
                className={`p-3 rounded-full transition-all flex-shrink-0 ${
                  isListening 
                    ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30 animate-pulse' 
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-700'
                }`}
              >
                {isListening ? <StopCircle className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {/* Text Area (Middle) */}
              <textarea
                ref={textareaRef}
                className="flex-1 max-h-[200px] min-h-[24px] bg-transparent border-0 focus:ring-0 text-zinc-100 placeholder:text-zinc-500 resize-none py-3.5 px-2 leading-6"
                placeholder={isListening ? "Listening..." : "Message AI Interviewer..."}
                value={input} 
                rows={1}
                onInput={handleInputResize}
                onKeyDown={handleKeyDown}
                disabled={status !== 'ready'}
              />

              {/* Send Button (Right) */}
              <button 
                type="submit" 
                disabled={status !== 'ready' || !input.trim()} 
                className={`p-2.5 mb-1 rounded-xl transition-all flex-shrink-0 ${
                  input.trim() 
                    ? 'bg-white text-black hover:bg-zinc-200' 
                    : 'bg-zinc-700 text-zinc-500 cursor-not-allowed'
                }`}
              >
                <Send className="w-4 h-4" />
              </button>

           </form>
           
           <div className="text-center mt-2">
             <p className="text-[10px] text-zinc-500">
               AI can make mistakes. Consider checking important information.
             </p>
           </div>
        </div>
      </footer>

    </div>
  );
}