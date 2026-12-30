import React, { useEffect, useState } from 'react';
import { usePortal } from '../context/PortalContext';

interface SpeakButtonProps {
  text: string;
  label?: string;
}

export const SpeakButton: React.FC<SpeakButtonProps> = ({
  text,
  label = 'Listen',
}) => {
  const { language } = usePortal();
  const [speaking, setSpeaking] = useState(false);
  const supported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    return () => {
      if (supported && speaking) {
        window.speechSynthesis.cancel();
      }
    };
  }, [supported, speaking]);

  if (!supported) return null;

  const handleToggle = () => {
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang =
      language === 'hi' ? 'hi-IN' : language === 'kn' ? 'kn-IN' : 'en-IN';
    utterance.rate = 0.94;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={speaking ? 'Stop reading aloud' : `Listen: ${label}`}
      title={speaking ? 'Stop voice readout' : 'Listen aloud (Voice Assistant)'}
      className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-md border font-label text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
        speaking
          ? 'bg-harvest-yellow text-on-harvest border-harvest-yellow'
          : 'bg-light-surface-container-low text-light-primary border-light-outline-variant hover:bg-light-surface-container'
      }`}
    >
      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
        {speaking ? 'stop_circle' : 'volume_up'}
      </span>
      <span>{speaking ? 'Stop' : label}</span>
    </button>
  );
};
