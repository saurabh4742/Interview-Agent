'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Mic, Send, Volume2, StopCircle, Loader2, Bot, 
  Play, Save, Code2, Terminal, Sparkles, ChevronDown, Video, Mic as MicIcon, ScreenShare 
} from 'lucide-react';
import { CodeBubble } from './CodeBubble';
import Webcam from 'react-webcam';
import Editor from '@monaco-editor/react';

// --- CONFIG: Language Boilerplates ---
const LANGUAGE_CONFIG: Record<string, { label: string; snippet: string }> = {
  javascript: {
    label: 'JavaScript',
    snippet: `// Solve the problem in JavaScript
function solution(args) {
  // Your code here
  console.log("Hello World");
  return args;
}`
  },
  python: {
    label: 'Python',
    snippet: `# Solve the problem in Python
def solution(args):
    # Your code here
    print("Hello World")
    return args
`
  },
  java: {
    label: 'Java',
    snippet: `// Solve the problem in Java
public class Solution {
    public static void main(String[] args) {
        // Your code here
        System.out.println("Hello World");
    }
}`
  },
  cpp: {
    label: 'C++',
    snippet: `// Solve the problem in C++
#include <iostream>
using namespace std;

int main() {
    // Your code here
    cout << "Hello World" << endl;
    return 0;
}`
  }
};

export default function InterviewPage() {
  // --- STATE: UI FLOW ---
  const [hasStarted, setHasStarted] = useState(false); 
  const [sessionId, setSessionId] = useState<string>('');
  const [isUploading, setIsUploading] = useState(false);

  // --- STATE: CHAT ---
  const [input, setInput] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isVoicesLoaded, setIsVoicesLoaded] = useState(false);
  
  // --- STATE: EDITOR & RECORDING ---
  const [language, setLanguage] = useState('javascript');
  const [code, setCode] = useState(LANGUAGE_CONFIG['javascript'].snippet);
  
  const [isRecording, setIsRecording] = useState(false);
  
  // Storage for chunks
  const screenChunksRef = useRef<Blob[]>([]); 
  const camChunksRef = useRef<Blob[]>([]); 

  // --- REFS ---
  const recognitionRef = useRef<any>(null);
  const silenceTimerRef = useRef<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  
  const webcamRef = useRef<Webcam>(null);
  
  // Recorders
  const screenRecorderRef = useRef<MediaRecorder | null>(null);
  const camRecorderRef = useRef<MediaRecorder | null>(null);

  // NEW: Refs to hold the actual streams so we can stop them later
  const globalScreenStreamRef = useRef<MediaStream | null>(null);
  const globalWebcamStreamRef = useRef<MediaStream | null>(null);

  // --- 1. CHAT CONFIGURATION ---
  const { messages, status, sendMessage, setMessages } = useChat({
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
    if (hasStarted) {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, hasStarted]);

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

      // Auto-grow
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

  // --- 6. DUAL RECORDING LOGIC (SCREEN + CAM) ---
  
  const startDualRecording = async () => {
    try {
        const newSessionId = `id_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        setSessionId(newSessionId);

        // 1. Capture Screen
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: false 
        });
        globalScreenStreamRef.current = screenStream; // Store ref to stop later

        // 2. Capture Cam/Mic
        const micStream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: true 
        });
        globalWebcamStreamRef.current = micStream; // Store ref to stop later

        // 3. Init Recorders
        screenChunksRef.current = [];
        screenRecorderRef.current = new MediaRecorder(screenStream, { mimeType: "video/webm; codecs=vp9" });
        screenRecorderRef.current.ondataavailable = (e) => { if(e.data.size > 0) screenChunksRef.current.push(e.data); };
        
        camChunksRef.current = [];
        camRecorderRef.current = new MediaRecorder(micStream, { mimeType: "video/webm; codecs=vp9" });
        camRecorderRef.current.ondataavailable = (e) => { if(e.data.size > 0) camChunksRef.current.push(e.data); };

        // 4. Start
        screenRecorderRef.current.start();
        camRecorderRef.current.start();
        setIsRecording(true);
        setHasStarted(true);

        // Native Browser "Stop Sharing" listener
        screenStream.getVideoTracks()[0].onended = () => {
            handleEndInterview(); 
        };

    } catch (err) {
        console.error("Error starting recording:", err);
        alert("Permission denied or cancelled. Screen recording is required.");
    }
  };

  const uploadBlob = async (blob: Blob, filename: string) => {
    const formData = new FormData();
    formData.append('file', blob, filename);
    try {
        await fetch('/api/upload', { method: 'POST', body: formData });
        console.log(`Uploaded: ${filename}`);
    } catch (err) {
        console.error(`Failed to upload ${filename}`, err);
    }
  };

  const handleEndInterview = async () => {
    // 1. Stop Recorders
    if (screenRecorderRef.current && screenRecorderRef.current.state !== 'inactive') {
        screenRecorderRef.current.stop();
    }
    if (camRecorderRef.current && camRecorderRef.current.state !== 'inactive') {
        camRecorderRef.current.stop();
    }

    // 2. CRITICAL: Stop the actual MediaStreams (Remove "Sharing this tab" bar)
    if (globalScreenStreamRef.current) {
        globalScreenStreamRef.current.getTracks().forEach(track => track.stop());
    }
    if (globalWebcamStreamRef.current) {
        // Optional: Keep webcam on if you want, but usually good to stop everything
        globalWebcamStreamRef.current.getTracks().forEach(track => track.stop());
    }

    setIsRecording(false);
    setIsUploading(true);

    // 3. Wait & Upload
    setTimeout(async () => {
        const currentId = sessionId || `id_${Date.now()}`;

        if (screenChunksRef.current.length > 0) {
            const screenBlob = new Blob(screenChunksRef.current, { type: "video/webm" });
            await uploadBlob(screenBlob, `interview_${currentId}_screen.webm`);
        }

        if (camChunksRef.current.length > 0) {
            const camBlob = new Blob(camChunksRef.current, { type: "video/webm" });
            await uploadBlob(camBlob, `interview_${currentId}_camera.webm`);
        }

        // 4. Reset
        setMessages([]);
        setCode(LANGUAGE_CONFIG['javascript'].snippet);
        setLanguage('javascript');
        setInput('');
        setHasStarted(false);
        setIsUploading(false);
    }, 2000);
  };

  // --- 7. EDITOR LOGIC ---
  const handleLanguageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newLang = e.target.value;
    setLanguage(newLang);
    setCode(LANGUAGE_CONFIG[newLang].snippet);
  };

  const submitCodeToAI = () => {
    const prompt = `I have written the following code in ${language}: \n\n\`\`\`${language}\n${code}\n\`\`\`\n\nPlease evaluate it.`;
    sendMessage({ text: prompt });
  };


  // --- 8. RENDER: LOADING SCREEN ---
  if (!isVoicesLoaded) {
    return (
      <div className="flex flex-col h-screen items-center justify-center bg-zinc-950 text-gray-100">
        <Loader2 className="w-10 h-10 text-white animate-spin mb-4" />
        <h2 className="text-xl font-light tracking-wide">Initializing Interviewer...</h2>
      </div>
    );
  }

  // --- 9. RENDER: UPLOADING OVERLAY ---
  if (isUploading) {
      return (
          <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center text-white animate-in fade-in duration-300">
              <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-6"></div>
              <h2 className="text-2xl font-bold mb-2">Submitting Interview...</h2>
              <p className="text-zinc-400">Uploading screen and camera recordings securely.</p>
              <p className="text-zinc-500 text-sm mt-4">Do not close this window.</p>
          </div>
      );
  }

  // --- 10. RENDER: START SCREEN OVERLAY ---
  if (!hasStarted) {
      return (
          <div className="flex h-screen w-full bg-zinc-950 text-white items-center justify-center p-4">
              <div className="max-w-2xl w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-12 text-center shadow-2xl">
                  <div className="w-20 h-20 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-8">
                      <Bot className="w-10 h-10 text-green-500" />
                  </div>
                  <h1 className="text-4xl font-bold mb-4 tracking-tight">Technical Interview</h1>
                  <p className="text-zinc-400 text-lg mb-8 max-w-lg mx-auto leading-relaxed">
                      AI-driven assessment with live coding environment. 
                      <br/>
                      <span className="text-zinc-500 text-sm">You will be prompted to share your screen. Two separate recordings (Screen + Camera) will be generated.</span>
                  </p>
                  <div className="flex flex-col gap-4 max-w-sm mx-auto mb-10 text-sm text-zinc-500">
                      <div className="flex items-center gap-3 bg-zinc-950/50 p-3 rounded-lg border border-zinc-800/50">
                          <ScreenShare className="w-5 h-5 text-zinc-400" />
                          <span>Screen Recording</span>
                          <span className="ml-auto text-yellow-500 text-xs">Required</span>
                      </div>
                      <div className="flex items-center gap-3 bg-zinc-950/50 p-3 rounded-lg border border-zinc-800/50">
                          <MicIcon className="w-5 h-5 text-zinc-400" />
                          <span>Microphone & Cam</span>
                          <span className="ml-auto text-green-500">✔</span>
                      </div>
                  </div>
                  <button 
                      onClick={startDualRecording}
                      className="w-full max-w-sm py-4 bg-white text-black text-lg font-semibold rounded-xl hover:bg-zinc-200 transition-all shadow-[0_0_20px_rgba(255,255,255,0.1)] hover:shadow-[0_0_30px_rgba(255,255,255,0.2)] active:scale-95"
                  >
                      Start Interview
                  </button>
              </div>
          </div>
      )
  }

  // --- 11. RENDER: MAIN INTERFACE ---
  return (
    <div className="flex h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-zinc-700 selection:text-white overflow-hidden animate-in fade-in duration-500">
      
      {/* === LEFT COLUMN: CHAT (40%) === */}
      <div className="w-[40%] flex flex-col border-r border-zinc-800 h-full relative">
        {/* Header */}
        <header className="p-4 bg-zinc-950 flex items-center justify-between border-b border-zinc-800 shrink-0">
          <div className="flex items-center gap-2 cursor-pointer hover:bg-zinc-900 px-3 py-1.5 rounded-lg transition-colors">
            <span className="font-medium text-lg text-zinc-200">AI Interview</span>
            <span className='text-sm text-[#0069a8]'>Saurabh</span>
          </div>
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
                  <span className="text-xs text-zinc-500">Auto-send</span>
                </div>
              )}
          </div>
        </header>

        {/* Messages - Flex Grow to Fill Space */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center mt-20 text-center opacity-0 animate-in fade-in slide-in-from-bottom-4 duration-700">
              <div className="w-12 h-12 bg-zinc-800 rounded-full flex items-center justify-center mb-4">
                <Bot className="w-6 h-6 text-white" />
              </div>
              <h2 className="text-lg font-semibold mb-1">Ready to interview.</h2>
              <p className="text-sm text-zinc-500">Good luck!</p>
            </div>
          )}

          {messages.map((m) => {
            const content = m.parts ? m.parts.map(p => p.type === 'text' ? p.text : '').join('') : m.content;
            const isUser = m.role === 'user';
            return (
              <div key={m.id} className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
                {!isUser && (
                  <div className="w-6 h-6 rounded-full bg-green-600/20 flex items-center justify-center flex-shrink-0 mt-1 border border-green-600/30">
                    <Bot className="w-3 h-3 text-green-500" />
                  </div>
                )}
                <div className={`max-w-[90%] ${isUser ? 'bg-zinc-800 text-zinc-100 px-4 py-2 rounded-2xl rounded-tr-sm text-sm' : 'text-zinc-200 text-sm'}`}>
                  <CodeBubble content={content} />
                </div>
              </div>
            );
          })}
          {status === 'streaming' && (
            <div className="flex gap-3">
               <div className="w-6 h-6 rounded-full bg-green-600/20 flex items-center justify-center flex-shrink-0 border border-green-600/30"><Bot className="w-3 h-3 text-green-500" /></div>
               <div className="flex items-center gap-1 mt-2">
                 <div className="w-1.5 h-1.5 bg-zinc-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                 <div className="w-1.5 h-1.5 bg-zinc-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                 <div className="w-1.5 h-1.5 bg-zinc-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
               </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Footer Input - Fixed at Bottom of Flex Column (No Absolute) */}
        <div className="p-4 bg-gradient-to-t from-zinc-950 via-zinc-950 to-transparent shrink-0">
           <form onSubmit={handleFormSubmit} className="relative flex items-end gap-2 bg-zinc-800/80 backdrop-blur-md border border-zinc-700/50 rounded-[20px] p-2 shadow-lg ring-1 ring-white/5 focus-within:ring-white/10 transition-all">
              <button 
                type="button" 
                onClick={isListening ? stopListeningManual : startListening} 
                className={`p-2 rounded-full transition-all flex-shrink-0 ${
                  isListening 
                    ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30 animate-pulse' 
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-700'
                }`}
              >
                {isListening ? <StopCircle className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              <textarea
                ref={textareaRef}
                className="flex-1 max-h-[150px] min-h-[24px] bg-transparent border-0 focus:ring-0 text-zinc-100 placeholder:text-zinc-500 resize-none py-2 px-1 leading-6 text-sm"
                placeholder={isListening ? "Listening..." : "Type your answer..."}
                value={input} 
                rows={1}
                onInput={handleInputResize}
                onKeyDown={handleKeyDown}
                disabled={status !== 'ready'}
              />

              <button 
                type="submit" 
                disabled={status !== 'ready' || !input.trim()} 
                className={`p-2 rounded-xl transition-all flex-shrink-0 ${
                  input.trim() 
                    ? 'bg-white text-black hover:bg-zinc-200' 
                    : 'bg-zinc-700 text-zinc-500 cursor-not-allowed'
                }`}
              >
                <Send className="w-4 h-4" />
              </button>
           </form>
           <p className="text-[10px] text-zinc-500 text-center mt-2">AI can make mistakes.</p>
        </div>
      </div>

      {/* === RIGHT COLUMN: WEBCAM & EDITOR (60%) === */}
      <div className="w-[60%] flex flex-col bg-[#09090b]">
        {/* Webcam */}
        <div className="h-[220px] flex border-b border-zinc-800 bg-[#0c0c0e] p-4 gap-6 items-center shrink-0">
            <div className="relative aspect-video h-full rounded-xl overflow-hidden bg-black border border-zinc-800 shadow-2xl">
                <Webcam 
                    ref={webcamRef}
                    audio={false} 
                    muted={true}
                    className="w-full h-full object-cover opacity-90"
                />
                <div className="absolute top-3 right-3 flex gap-1">
                    {isRecording && <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse shadow-[0_0_12px_rgba(239,68,68,0.8)]" />}
                </div>
            </div>
            <div className="flex flex-col justify-center gap-3">
                <div>
                    <div className="text-zinc-200 font-semibold text-lg flex items-center gap-2">
                        Live Session <div className={`w-2 h-2 rounded-full ${isRecording ? 'bg-red-500 animate-pulse' : 'bg-zinc-500'}`}></div>
                    </div>
                    <div className="text-zinc-500 text-xs mt-1">
                        {isRecording ? "Recording Screen & Mic..." : "Waiting to start..."}
                    </div>
                </div>
                {hasStarted && (
                    <button onClick={handleEndInterview} className="flex items-center gap-2 px-5 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded-lg text-sm font-medium transition-all">
                        <Save className="w-4 h-4" /> End & Upload
                    </button>
                )}
            </div>
        </div>

        {/* Editor */}
        <div className="flex-1 flex flex-col relative bg-[#1e1e1e] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 bg-[#1e1e1e] border-b border-[#2b2b2b] select-none">
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2 text-zinc-400">
                      <Code2 className="w-4 h-4" />
                      <span className="text-xs font-semibold tracking-wide uppercase">Editor</span>
                    </div>
                    <div className="relative group">
                        <select value={language} onChange={handleLanguageChange} className="appearance-none bg-[#2d2d2d] hover:bg-[#363636] text-zinc-200 text-xs font-medium pl-3 pr-8 py-1.5 rounded-md border border-[#3f3f3f] focus:outline-none focus:border-blue-500/50 transition-colors cursor-pointer">
                            {Object.keys(LANGUAGE_CONFIG).map((lang) => (
                              <option key={lang} value={lang}>{LANGUAGE_CONFIG[lang].label}</option>
                            ))}
                        </select>
                        <ChevronDown className="w-3 h-3 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none group-hover:text-zinc-200" />
                    </div>
                </div>
                <div className="flex items-center gap-3">
                   <button onClick={submitCodeToAI} disabled={status === 'streaming'} className="px-3 py-1.5 bg-blue-600/90 hover:bg-blue-600 text-white text-xs font-medium rounded-md transition-all flex items-center gap-2 shadow-lg shadow-blue-900/20 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed">
                       <Sparkles className="w-3 h-3" />
                       <span className="hidden sm:inline">Evaluate Code</span>
                       <span className="sm:hidden">Run</span>
                   </button>
                </div>
            </div>
            <div className="flex-1 relative bg-[#1e1e1e]">
                <Editor height="100%" theme="vs-dark" language={language} value={code} onChange={(value) => setCode(value || '')} options={{ minimap: { enabled: false }, fontSize: 14, lineHeight: 24, fontFamily: "'JetBrains Mono', 'Fira Code', monospace", fontLigatures: true, cursorBlinking: "smooth", cursorSmoothCaretAnimation: "on", smoothScrolling: true, padding: { top: 20, bottom: 20 }, scrollBeyondLastLine: false, automaticLayout: true, renderLineHighlight: "all", bracketPairColorization: { enabled: true }}} />
            </div>
            <div className="h-6 bg-[#007acc] text-white text-[10px] flex items-center justify-between px-3 select-none">
                 <div className="flex items-center gap-3"><span className="flex items-center gap-1"><Terminal className="w-3 h-3"/> Ready</span></div>
                 <div className="flex items-center gap-3 opacity-90"><span>Ln 1, Col 1</span><span>UTF-8</span><span>{LANGUAGE_CONFIG[language].label}</span></div>
            </div>
        </div>
      </div>
    </div>
  );
}