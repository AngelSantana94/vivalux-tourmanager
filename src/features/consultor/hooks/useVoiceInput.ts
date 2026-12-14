import { useRef, useState } from "react";

// Dictado por voz del navegador (Web Speech API). Lo reconocido se añade al
// final del texto del input.
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type RecognitionCtor = new () => Recognition;

export function useVoiceInput(appendText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const recognRef = useRef<Recognition | null>(null);

  const toggle = () => {
    const w = window as unknown as {
      SpeechRecognition?: RecognitionCtor;
      webkitSpeechRecognition?: RecognitionCtor;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      alert("Tu navegador no soporta reconocimiento de voz.");
      return;
    }
    if (listening) {
      recognRef.current?.stop();
      setListening(false);
      return;
    }
    const recog = new SR();
    recog.lang = "es-ES";
    recog.interimResults = false;
    recog.onresult = (e) => {
      appendText(e.results[0][0].transcript);
      setListening(false);
    };
    recog.onerror = () => setListening(false);
    recog.onend = () => setListening(false);
    recog.start();
    recognRef.current = recog;
    setListening(true);
  };

  return { listening, toggle };
}
