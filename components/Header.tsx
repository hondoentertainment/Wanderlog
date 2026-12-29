import React, { useEffect, useRef, useState } from 'react';
import { AccountMenu } from './AccountMenu';
import { NAV_ITEMS, type AppView } from './navigation';

const OmniBox: React.FC<{
  onLog: (name: string) => void;
  onSearch: (q: string) => void;
  onAsk: (q: string) => void;
  onImageUpload?: (file: File) => void;
  onVoiceTranscription?: (text: string) => void;
  isLoading?: boolean;
}> = ({ onLog, onSearch, onAsk, onImageUpload, onVoiceTranscription, isLoading }) => {
  const [value, setValue] = useState('');
  const [isListening, setIsListening] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const recognitionRef = useRef<any>(null);
  const voiceHandler = useRef(onVoiceTranscription);
  voiceHandler.current = onVoiceTranscription;
  const canListen = 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;

  useEffect(() => {
    if (canListen) {
      const SpeechRecognition = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;
      recognitionRef.current.lang = 'en-US';

      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setValue(transcript);
        setIsListening(false);
        voiceHandler.current?.(transcript);
      };

      recognitionRef.current.onerror = () => setIsListening(false);
      recognitionRef.current.onend = () => setIsListening(false);
    }
  }, [canListen]);

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
    } else {
      setIsListening(true);
      recognitionRef.current?.start();
    }
  };

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && value.trim()) {
      if (value.startsWith('?')) {
        onAsk(value.substring(1).trim());
      } else if (value.toLowerCase().startsWith('go ')) {
        onLog(value.substring(3).trim());
      } else {
        onSearch(value.trim());
      }
      setValue('');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onImageUpload) {
      onImageUpload(file);
    }
    e.target.value = '';
  };

  return (
    <div className="relative group w-full max-w-2xl mx-auto">
      <div className="absolute inset-0 bg-[#00e054]/5 blur-xl group-focus-within:bg-[#00e054]/10 transition-all rounded-full" />
      <div className={`relative flex items-center bg-[#1b2228]/80 backdrop-blur-md border border-[#2c3440] rounded-full px-5 py-3 md:px-6 md:py-4 focus-within:border-[#00e054]/50 transition-all shadow-2xl ${isLoading ? 'animate-pulse ring-1 ring-[#00e054]/30' : ''}`}>
        <i className={`fas ${isLoading ? 'fa-circle-notch fa-spin' : 'fa-search'} text-[#9ab] mr-4 group-focus-within:text-[#00e054] transition-colors`} />
        <input
          type="text"
          aria-label="Search your places, log one with go, or ask Jules with ?"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKey}
          id="main-search-input"
          placeholder="Search, or type “go Lisbon” to log it"
          className="bg-transparent border-none outline-none text-white w-full min-w-0 text-base md:text-lg placeholder-[#9ab] font-medium"
        />
        <div className="flex gap-4 items-center pl-4 border-l border-[#2c3440]">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept="image/*"
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="text-[#9ab] hover:text-[#00e054] transition-colors"
            title="Log a place from a photo or ticket"
            aria-label="Log a place from a photo or ticket"
          >
            <i className="fas fa-camera text-lg"></i>
          </button>
          {canListen && (
          <button
            onClick={toggleListening}
            className={`transition-colors ${isListening ? 'text-[#00e054] animate-pulse' : 'text-[#9ab] hover:text-[#00e054]'}`}
            title="Log a place by voice"
            aria-label="Log a place by voice"
          >
            <i className={`fas ${isListening ? 'fa-microphone-lines' : 'fa-microphone'} text-lg`}></i>
          </button>
          )}
          <div className="hidden group-focus-within:flex gap-2">
            <kbd className="px-2 py-1 bg-[#2c3440] text-xs text-[#9ab] rounded uppercase font-black">Enter</kbd>
          </div>
        </div>
      </div>
    </div>
  );
};

interface HeaderProps {
  currentView: AppView;
  onViewChange: (view: AppView) => void;
  onAdd: () => void;
  onSignIn: () => void;
  onOmniLog: (name: string) => void;
  onOmniSearch: (q: string) => void;
  onOmniAsk: (q: string) => void;
  onOmniImageUpload: (file: File) => void;
  onOmniVoiceTranscription: (text: string) => void;
  isOmniLoading: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentView,
  onViewChange,
  onAdd,
  onSignIn,
  onOmniLog,
  onOmniSearch,
  onOmniAsk,
  onOmniImageUpload,
  onOmniVoiceTranscription,
  isOmniLoading,
}) => (
  <header className="sticky top-0 z-50 px-4 md:px-6 py-4 md:py-6 flex flex-col items-center gap-4 md:gap-6 bg-[#14181c]/90 backdrop-blur-lg">
    <div className="w-full max-w-7xl flex justify-between items-center gap-4">
      <button
        type="button"
        onClick={() => onViewChange('history')}
        className="flex items-center gap-3 shrink-0"
      >
        <span className="w-10 h-10 bg-[#2c3440] rounded-full flex items-center justify-center border-2 border-[#00e054]">
          <i className="fas fa-location-arrow text-[#00e054]" aria-hidden="true" />
        </span>
        <span className="text-white font-black tracking-tighter text-xl uppercase italic">Wanderlog</span>
      </button>

      <nav aria-label="Main" className="hidden md:flex bg-[#1b2228] border border-[#2c3440] rounded-full px-2 py-1.5">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`nav-${item.id}`}
            aria-current={currentView === item.id ? 'page' : undefined}
            onClick={() => onViewChange(item.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-colors ${
              currentView === item.id ? 'bg-[#00e054] text-[#14181c]' : 'text-[#9ab] hover:text-white'
            }`}
          >
            <i className={`fas ${item.icon}`} aria-hidden="true" />
            {item.label}
          </button>
        ))}
      </nav>

      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onAdd}
          className="hidden md:inline-flex items-center gap-2 bg-[#00e054] text-[#14181c] px-4 py-2.5 rounded-full text-xs font-bold hover:bg-white transition-colors"
        >
          <i className="fas fa-plus" aria-hidden="true" />
          Log a place
        </button>
        <AccountMenu onNavigate={onViewChange} onSignIn={onSignIn} />
      </div>
    </div>

    <div className="w-full max-w-3xl">
      <OmniBox
        onLog={onOmniLog}
        onSearch={onOmniSearch}
        onAsk={onOmniAsk}
        onImageUpload={onOmniImageUpload}
        onVoiceTranscription={onOmniVoiceTranscription}
        isLoading={isOmniLoading}
      />
    </div>
  </header>
);
