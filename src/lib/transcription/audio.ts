/** Décode un fichier/blob audio en mono 16 kHz (format attendu par Whisper). */
export async function decodeAudioTo16kMono(blob: Blob): Promise<Float32Array> {
  const arrayBuffer = await blob.arrayBuffer();
  const ctx = new AudioContext({ sampleRate: 16000 });
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    if (decoded.numberOfChannels === 1) {
      return decoded.getChannelData(0);
    }
    const length = decoded.length;
    const mixed = new Float32Array(length);
    for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
      const data = decoded.getChannelData(ch);
      for (let i = 0; i < length; i++) mixed[i] += data[i] / decoded.numberOfChannels;
    }
    return mixed;
  } finally {
    await ctx.close();
  }
}

export type TranscriptChunk = {
  timestamp: [number, number | null];
  text: string;
};

function formatSrtTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.round((seconds - Math.floor(seconds)) * 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

/** Convertit les segments horodatés en sous-titres SRT. */
export function chunksToSrt(chunks: TranscriptChunk[]): string {
  return chunks
    .map((chunk, i) => {
      const [start, end] = chunk.timestamp;
      return `${i + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(end ?? start)}\n${chunk.text.trim()}\n`;
    })
    .join("\n");
}

export function formatClockTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
