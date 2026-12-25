import { useEffect, useRef, useState } from "react";

export default function VoiceInput({
  value,
  onChange,
  placeholder,
  id,
  className = "",
  buttonClassName = "",
  disabled = false,
  multiline = true,
  type = "text",
  rows = 3,
  lang = "en-US"
}) {
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);
  const shouldListenRef = useRef(false);
  const restartTimerRef = useRef(null);
  const latestValueRef = useRef(value);

  latestValueRef.current = value;

  const stopListening = () => {
    shouldListenRef.current = false;
    window.clearTimeout(restartTimerRef.current);
    restartTimerRef.current = null;
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    setListening(false);
    recognition?.stop();
  };

  const startRecognition = () => {
    if (!shouldListenRef.current || disabled) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      shouldListenRef.current = false;
      setListening(false);
      alert("Speech recognition is not supported in this browser. Try a supported browser such as Chrome or Edge.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = false;

    recognition.onstart = () => setListening(true);

    recognition.onresult = (event) => {
      const spokenText = Array.from(event.results)
        .slice(event.resultIndex)
        .filter((result) => result.isFinal)
        .map((result) => result[0].transcript.trim())
        .filter(Boolean)
        .join(" ");

      if (!spokenText) return;
      const currentText = latestValueRef.current || "";
      const nextValue = currentText ? `${currentText.trimEnd()} ${spokenText}` : spokenText;
      latestValueRef.current = nextValue;
      onChange(nextValue);
    };

    recognition.onerror = (event) => {
      console.error("Speech recognition error:", event.error);
      if (["not-allowed", "service-not-allowed", "audio-capture"].includes(event.error)) {
        shouldListenRef.current = false;
        setListening(false);
      }
    };

    recognition.onend = () => {
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      if (shouldListenRef.current && !disabled) {
        restartTimerRef.current = window.setTimeout(() => {
          restartTimerRef.current = null;
          startRecognition();
        }, 250);
      } else {
        setListening(false);
      }
    };

    try {
      recognition.start();
    } catch (error) {
      console.error("Could not start speech recognition:", error);
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      shouldListenRef.current = false;
      setListening(false);
    }
  };

  const toggleListening = () => {
    if (disabled) return;
    if (shouldListenRef.current) {
      stopListening();
      return;
    }
    shouldListenRef.current = true;
    startRecognition();
  };

  useEffect(() => {
    if (disabled && shouldListenRef.current) stopListening();
    return () => {
      shouldListenRef.current = false;
      window.clearTimeout(restartTimerRef.current);
      recognitionRef.current?.stop();
      recognitionRef.current = null;
    };
  }, [disabled]);

  const sharedProps = {
    id,
    value: value ?? "",
    placeholder,
    disabled,
    onChange: (event) => {
      latestValueRef.current = event.target.value;
      onChange(event.target.value);
    },
    className: `block w-full min-w-0 box-border ${className} pr-14`
  };

  return (
    <div className="relative w-full min-w-0">
      {multiline ? <textarea {...sharedProps} rows={rows} /> : <input {...sharedProps} type={type} />}
      <button
        type="button"
        onClick={toggleListening}
        disabled={disabled}
        aria-label={listening ? "Stop listening" : "Start voice input"}
        aria-pressed={listening}
        title={listening ? "Stop voice input" : "Speak to fill this field"}
        className={`absolute right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full text-base shadow-md transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${multiline ? "bottom-3" : "top-1/2 -translate-y-1/2"} ${listening ? "bg-[#a34235] text-white hover:bg-[#87372d]" : "bg-[#354834] text-white hover:bg-[#253626]"} ${buttonClassName}`}
      >
        {listening ? "⏹️" : "🎙️"}
      </button>
    </div>
  );
}
