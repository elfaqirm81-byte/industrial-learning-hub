"use client";

import { useState } from "react";
import FileTranscriber from "./FileTranscriber";
import LiveDictation from "./LiveDictation";

type Tab = "file" | "live";

export default function TranscriptionApp() {
  const [tab, setTab] = useState<Tab>("file");

  return (
    <div>
      <div className="flex gap-2 border-b">
        <button
          onClick={() => setTab("file")}
          className={`px-4 py-2.5 text-sm font-medium -mb-px border-b-2 transition ${
            tab === "file" ? "border-gray-900 text-gray-900" : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          Fichier audio
        </button>
        <button
          onClick={() => setTab("live")}
          className={`px-4 py-2.5 text-sm font-medium -mb-px border-b-2 transition ${
            tab === "live" ? "border-gray-900 text-gray-900" : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          Dictée en direct
        </button>
      </div>
      <div className="mt-6">{tab === "file" ? <FileTranscriber /> : <LiveDictation />}</div>
    </div>
  );
}
