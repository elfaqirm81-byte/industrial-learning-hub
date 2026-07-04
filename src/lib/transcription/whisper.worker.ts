import { pipeline, env, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";

// Les modèles sont téléchargés depuis le Hub Hugging Face puis mis en cache par le navigateur.
env.allowLocalModels = false;

type TranscribeRequest = {
  type: "transcribe";
  audio: Float32Array;
  model: string;
  language: string; // "auto" ou code langue ("fr", "en", ...)
};

let transcriber: AutomaticSpeechRecognitionPipeline | null = null;
let loadedModel: string | null = null;

self.addEventListener("message", async (event: MessageEvent<TranscribeRequest>) => {
  const { type } = event.data;
  if (type !== "transcribe") return;

  const { audio, model, language } = event.data;

  try {
    if (!transcriber || loadedModel !== model) {
      if (transcriber) {
        await transcriber.dispose();
        transcriber = null;
      }
      self.postMessage({ type: "status", message: "Téléchargement du modèle…" });
      transcriber = await pipeline("automatic-speech-recognition", model, {
        dtype: "q8",
        progress_callback: (progress) => {
          if (progress.status === "progress") {
            self.postMessage({
              type: "download",
              file: progress.file,
              progress: progress.progress ?? 0,
              loaded: progress.loaded ?? 0,
              total: progress.total ?? 0,
            });
          }
        },
      });
      loadedModel = model;
    }

    self.postMessage({ type: "status", message: "Transcription en cours…" });

    const result = await transcriber(audio, {
      language: language === "auto" ? undefined : language,
      task: "transcribe",
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: true,
    });

    self.postMessage({ type: "complete", result });
  } catch (error) {
    self.postMessage({ type: "error", error: error instanceof Error ? error.message : String(error) });
  }
});
