"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { downloadText } from "@/lib/transcription/audio";

const LANGUAGES = [
  { id: "fr-FR", label: "Français" },
  { id: "en-US", label: "Anglais" },
  { id: "ar-MA", label: "Arabe" },
  { id: "es-ES", label: "Espagnol" },
  { id: "de-DE", label: "Allemand" },
];

export default function LiveDictation() {
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const keepListeningRef = useRef(false);

  // true côté serveur pour éviter un mismatch d'hydratation, puis valeur réelle côté client
  const supported = useSyncExternalStore(
    () => () => {},
    () => Boolean(window.SpeechRecognition || window.webkitSpeechRecognition),
    () => true
  );
  const [listening, setListening] = useState(false);
  const [language, setLanguage] = useState("fr-FR");
  const [finalText, setFinalText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return () => {
      keepListeningRef.current = false;
      recognitionRef.current?.abort();
    };
  }, []);

  const start = () => {
    const Ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!Ctor) return;

    const recognition = new Ctor();
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          const sentence = result[0].transcript.trim();
          if (sentence) setFinalText((prev) => (prev ? `${prev} ${sentence}` : sentence));
        } else {
          interim += result[0].transcript;
        }
      }
      setInterimText(interim);
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        keepListeningRef.current = false;
        setListening(false);
        setError("Accès au micro refusé. Autorisez le micro dans votre navigateur.");
      }
      // "no-speech" et "network" : on laisse onend relancer l'écoute
    };

    recognition.onend = () => {
      setInterimText("");
      // Le navigateur coupe l'écoute après un silence : on relance tant que l'utilisateur n'a pas arrêté
      if (keepListeningRef.current) {
        try {
          recognition.start();
        } catch {
          setListening(false);
        }
      } else {
        setListening(false);
      }
    };

    keepListeningRef.current = true;
    recognitionRef.current = recognition;
    setError(null);
    recognition.start();
    setListening(true);
  };

  const stop = () => {
    keepListeningRef.current = false;
    recognitionRef.current?.stop();
    setListening(false);
  };

  const copyText = async () => {
    await navigator.clipboard.writeText(finalText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!supported) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
        La dictée en direct n’est pas prise en charge par ce navigateur. Utilisez Chrome, Edge ou Safari —
        ou passez par l’onglet « Fichier audio » qui fonctionne partout.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid sm:grid-cols-2 gap-4 items-end">
        <label className="block">
          <span className="text-sm font-medium">Langue</span>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            disabled={listening}
            className="mt-1 w-full rounded-xl border px-3 py-2 text-sm bg-white"
          >
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        {listening ? (
          <button
            onClick={stop}
            className="rounded-xl border border-red-600 text-red-600 px-4 py-2 text-sm hover:bg-red-50"
          >
            <span className="inline-block w-2 h-2 rounded-full bg-red-600 animate-pulse mr-2" />
            Arrêter la dictée
          </button>
        ) : (
          <button
            onClick={start}
            className="rounded-xl bg-gray-900 text-white px-4 py-2 text-sm hover:opacity-90"
          >
            🎙️ Démarrer la dictée
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
      )}

      <div className="rounded-2xl border p-5 bg-white space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold">Texte dicté</h3>
          <div className="flex gap-2">
            <button
              onClick={copyText}
              disabled={!finalText}
              className="rounded-xl border px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              {copied ? "✓ Copié" : "Copier"}
            </button>
            <button
              onClick={() => downloadText("dictee.txt", finalText)}
              disabled={!finalText}
              className="rounded-xl border px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              Télécharger .txt
            </button>
            <button
              onClick={() => {
                setFinalText("");
                setInterimText("");
              }}
              disabled={!finalText && !interimText}
              className="rounded-xl border px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              Effacer
            </button>
          </div>
        </div>
        <textarea
          value={finalText}
          onChange={(e) => setFinalText(e.target.value)}
          rows={8}
          placeholder={listening ? "Parlez, le texte apparaît ici…" : "Cliquez sur « Démarrer la dictée » puis parlez."}
          className="w-full rounded-xl border p-3 text-sm leading-relaxed"
        />
        {interimText && <p className="text-sm text-gray-400 italic">{interimText}…</p>}
        <p className="text-xs text-gray-400">
          Astuce : la reconnaissance vocale du navigateur peut envoyer l’audio à un service en ligne
          (Google/Apple selon le navigateur). Pour un traitement 100 % local, utilisez l’onglet « Fichier audio ».
        </p>
      </div>
    </div>
  );
}
