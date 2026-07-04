"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  decodeAudioTo16kMono,
  chunksToSrt,
  formatClockTime,
  downloadText,
  type TranscriptChunk,
} from "@/lib/transcription/audio";

const MODELS = [
  { id: "onnx-community/whisper-tiny", label: "Rapide (tiny, ~40 Mo)" },
  { id: "onnx-community/whisper-base", label: "Équilibré (base, ~80 Mo)" },
  { id: "onnx-community/whisper-small", label: "Précis (small, ~250 Mo)" },
];

const LANGUAGES = [
  { id: "auto", label: "Détection automatique" },
  { id: "fr", label: "Français" },
  { id: "en", label: "Anglais" },
  { id: "ar", label: "Arabe" },
  { id: "es", label: "Espagnol" },
  { id: "de", label: "Allemand" },
];

type Status = "idle" | "decoding" | "loading-model" | "transcribing" | "done" | "error";

type DownloadProgress = { file: string; progress: number };

export default function FileTranscriber() {
  const workerRef = useRef<Worker | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const [model, setModel] = useState(MODELS[1].id);
  const [language, setLanguage] = useState("fr");
  const [status, setStatus] = useState<Status>("idle");
  const [statusMessage, setStatusMessage] = useState("");
  const [downloads, setDownloads] = useState<DownloadProgress[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [chunks, setChunks] = useState<TranscriptChunk[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const worker = new Worker(new URL("../../lib/transcription/whisper.worker.ts", import.meta.url), {
      type: "module",
    });
    workerRef.current = worker;

    worker.addEventListener("message", (event) => {
      const data = event.data;
      switch (data.type) {
        case "download":
          setStatus("loading-model");
          setDownloads((prev) => {
            const next = prev.filter((d) => d.file !== data.file);
            return [...next, { file: data.file, progress: data.progress }];
          });
          break;
        case "status":
          setStatusMessage(data.message);
          if (data.message.includes("Transcription")) {
            setStatus("transcribing");
            setDownloads([]);
          }
          break;
        case "complete":
          setStatus("done");
          setStatusMessage("");
          setText((data.result.text ?? "").trim());
          setChunks(Array.isArray(data.result.chunks) ? data.result.chunks : []);
          break;
        case "error":
          setStatus("error");
          setError(
            /failed to fetch|network/i.test(data.error)
              ? "Téléchargement du modèle impossible. Vérifiez votre connexion internet (le modèle est récupéré depuis huggingface.co au premier lancement) puis réessayez."
              : data.error
          );
          break;
      }
    });

    return () => worker.terminate();
  }, []);

  const transcribeBlob = useCallback(
    async (blob: Blob, name: string) => {
      setError(null);
      setText("");
      setChunks([]);
      setDownloads([]);
      setFileName(name);
      setStatus("decoding");
      setStatusMessage("Lecture du fichier audio…");
      try {
        const audio = await decodeAudioTo16kMono(blob);
        setStatusMessage("Préparation du modèle…");
        workerRef.current?.postMessage({ type: "transcribe", audio, model, language }, [audio.buffer]);
      } catch {
        setStatus("error");
        setError("Impossible de lire ce fichier. Formats supportés : MP3, WAV, M4A, OGG, WebM, FLAC…");
      }
    },
    [model, language]
  );

  const onFileSelected = useCallback(
    (file: File | undefined | null) => {
      if (!file) return;
      void transcribeBlob(file, file.name);
    },
    [transcribeBlob]
  );

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.addEventListener("dataavailable", (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      });
      recorder.addEventListener("stop", () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType });
        void transcribeBlob(blob, "enregistrement-micro");
      });
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setError(null);
    } catch {
      setError("Accès au micro refusé. Autorisez le micro dans votre navigateur.");
    }
  }, [transcribeBlob]);

  const stopRecording = useCallback(() => {
    mediaRecorderRef.current?.stop();
    mediaRecorderRef.current = null;
    setIsRecording(false);
  }, []);

  const busy = status === "decoding" || status === "loading-model" || status === "transcribing";

  const copyText = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const baseName = (fileName ?? "transcription").replace(/\.[^.]+$/, "");

  return (
    <div className="space-y-6">
      {/* Options */}
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="block">
          <span className="text-sm font-medium">Modèle</span>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            disabled={busy}
            className="mt-1 w-full rounded-xl border px-3 py-2 text-sm bg-white"
          >
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium">Langue de l’audio</span>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            disabled={busy}
            className="mt-1 w-full rounded-xl border px-3 py-2 text-sm bg-white"
          >
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Zone de dépôt */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          onFileSelected(e.dataTransfer.files?.[0]);
        }}
        className={`rounded-2xl border-2 border-dashed p-8 text-center transition ${
          dragOver ? "border-gray-900 bg-gray-50" : "border-gray-300 bg-white"
        }`}
      >
        <p className="font-medium">Glissez-déposez un fichier audio ici</p>
        <p className="text-sm text-gray-500 mt-1">MP3, WAV, M4A, OGG, WebM, FLAC…</p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <label className="inline-block rounded-xl bg-gray-900 text-white px-4 py-2 text-sm cursor-pointer hover:opacity-90">
            Choisir un fichier
            <input
              type="file"
              accept="audio/*,video/mp4,video/webm"
              className="hidden"
              disabled={busy}
              onChange={(e) => {
                onFileSelected(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <span className="text-sm text-gray-400">ou</span>
          {isRecording ? (
            <button
              onClick={stopRecording}
              className="rounded-xl border border-red-600 text-red-600 px-4 py-2 text-sm hover:bg-red-50"
            >
              <span className="inline-block w-2 h-2 rounded-full bg-red-600 animate-pulse mr-2" />
              Arrêter l’enregistrement
            </button>
          ) : (
            <button
              onClick={startRecording}
              disabled={busy}
              className="rounded-xl border px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              🎙️ Enregistrer au micro
            </button>
          )}
        </div>
        <p className="text-xs text-gray-400 mt-4">
          100 % local : l’audio est traité dans votre navigateur et n’est envoyé sur aucun serveur.
        </p>
      </div>

      {/* Progression */}
      {busy && (
        <div className="rounded-2xl border p-5 bg-white space-y-3">
          <div className="flex items-center gap-3">
            <span className="inline-block w-4 h-4 border-2 border-gray-300 border-t-gray-900 rounded-full animate-spin" />
            <p className="text-sm font-medium">
              {fileName && <span className="text-gray-500">{fileName} — </span>}
              {statusMessage || "Traitement…"}
            </p>
          </div>
          {status === "loading-model" && (
            <div className="space-y-2">
              <p className="text-xs text-gray-500">
                Premier lancement : le modèle est téléchargé une seule fois puis mis en cache.
              </p>
              {downloads
                .filter((d) => d.progress < 100)
                .map((d) => (
                  <div key={d.file}>
                    <div className="flex justify-between text-xs text-gray-500">
                      <span className="truncate">{d.file}</span>
                      <span>{Math.round(d.progress)}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-gray-100 mt-1">
                      <div
                        className="h-1.5 rounded-full bg-gray-900 transition-all"
                        style={{ width: `${d.progress}%` }}
                      />
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Erreur */}
      {status === "error" && error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
      )}

      {/* Résultat */}
      {status === "done" && (
        <div className="rounded-2xl border p-5 bg-white space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">Transcription {fileName ? `— ${fileName}` : ""}</h3>
            <div className="flex flex-wrap gap-2">
              <button onClick={copyText} className="rounded-xl border px-3 py-1.5 text-sm hover:bg-gray-50">
                {copied ? "✓ Copié" : "Copier"}
              </button>
              <button
                onClick={() => downloadText(`${baseName}.txt`, text)}
                className="rounded-xl border px-3 py-1.5 text-sm hover:bg-gray-50"
              >
                Télécharger .txt
              </button>
              {chunks.length > 0 && (
                <button
                  onClick={() => downloadText(`${baseName}.srt`, chunksToSrt(chunks))}
                  className="rounded-xl border px-3 py-1.5 text-sm hover:bg-gray-50"
                >
                  Sous-titres .srt
                </button>
              )}
            </div>
          </div>

          {text ? (
            <>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={8}
                className="w-full rounded-xl border p-3 text-sm leading-relaxed"
              />
              {chunks.length > 0 && (
                <details>
                  <summary className="text-sm font-medium cursor-pointer">
                    Segments horodatés ({chunks.length})
                  </summary>
                  <ul className="mt-3 space-y-1 max-h-64 overflow-y-auto">
                    {chunks.map((chunk, i) => (
                      <li key={i} className="text-sm flex gap-3">
                        <span className="text-gray-400 font-mono text-xs shrink-0 pt-0.5">
                          {formatClockTime(chunk.timestamp[0])}
                        </span>
                        <span>{chunk.text.trim()}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          ) : (
            <p className="text-sm text-gray-500">Aucune parole détectée dans cet audio.</p>
          )}
        </div>
      )}
    </div>
  );
}
