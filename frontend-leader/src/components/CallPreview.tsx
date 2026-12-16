import { useEffect, useRef, useState } from "react";
import { Play, Square } from "lucide-react";
import { useI18n } from "../i18n";
import { Button } from "./ui/button";
import { localEnglishVoice, spokenWorkload } from "./call-preview";

export function useCallPreview() {
  const { t } = useI18n();
  const [playing, setPlaying] = useState<number | null>(null);
  const [failed, setFailed] = useState<number | null>(null);
  const current = useRef<SpeechSynthesisUtterance | null>(null);

  function cancel() {
    if (!current.current) return;
    current.current = null;
    window.speechSynthesis.cancel();
  }

  useEffect(() => {
    // Start loading the voice list before the first click.
    window.speechSynthesis?.getVoices();
    return cancel;
  }, []);

  function toggle(position: number, text: string) {
    cancel();
    setPlaying(null);
    setFailed(null);
    if (playing === position) return;
    const synth = window.speechSynthesis;
    const voice = synth && localEnglishVoice(synth.getVoices());
    if (!voice || !window.SpeechSynthesisUtterance) {
      setFailed(position);
      return;
    }

    const call = new SpeechSynthesisUtterance(spokenWorkload(text));
    call.voice = voice;
    call.lang = voice.lang;
    call.rate = 0.95;
    current.current = call;
    const finish = (error: boolean) => {
      if (current.current !== call) return;
      current.current = null;
      setPlaying(null);
      if (error) setFailed(position);
    };
    call.onend = () => finish(false);
    call.onerror = () => finish(true);
    setPlaying(position);
    try {
      synth.speak(call);
    } catch {
      finish(true);
    }
  }

  return (position: number, text: string) => (
    <div className="mt-2">
      <Button type="button" onClick={() => toggle(position, text)}>
        {playing === position
          ? <><Square size={15} />{t("stopCallPreview")}</>
          : <><Play size={15} />{t("playCallPreview")}</>}
      </Button>
      {failed === position && <p role="alert">{t("callPreviewError")}</p>}
    </div>
  );
}
