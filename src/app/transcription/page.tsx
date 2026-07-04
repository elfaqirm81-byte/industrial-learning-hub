import type { Metadata } from "next";
import Container from "@/components/Container";
import TranscriptionApp from "@/components/transcription/TranscriptionApp";

export const metadata: Metadata = {
  title: "Transcription audio — Industrial Learning Hub",
  description:
    "Transcrivez vos enregistrements audio en texte, gratuitement et directement dans votre navigateur.",
};

export default function Page() {
  return (
    <main>
      <Container>
        <div className="py-12 max-w-3xl mx-auto">
          <h1 className="text-3xl font-bold">Transcription audio</h1>
          <p className="text-gray-600 mt-2">
            Convertissez vos enregistrements (réunions, cours, notes vocales) en texte. Le traitement se fait
            dans votre navigateur : rien n’est envoyé sur un serveur, aucune clé API nécessaire.
          </p>
          <div className="mt-8">
            <TranscriptionApp />
          </div>
        </div>
      </Container>
    </main>
  );
}
