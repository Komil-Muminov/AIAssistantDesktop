import { useCallback, useEffect, useRef } from "react";
import { BARGE_IN_MS, BARGE_IN_RMS, FOLLOW_UP_DELAY_MS } from "@/shared/config";
import { openMic, type IMicStream } from "@/shared/lib/voice";

interface IOptions {
  enabled: boolean;
  speaking: boolean;
  busy: boolean;
  recording: boolean;
  listen: () => void;
}

const rms = (data: Float32Array) => Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / (data.length || 1));

export const useConversation = ({ enabled, speaking, busy, recording, listen }: IOptions) => {
  const voiceTurn = useRef(false);
  const wasSpeaking = useRef(false);
  const listenRef = useRef(listen);
  listenRef.current = listen;

  useEffect(() => {
    if (recording) voiceTurn.current = true;
  }, [recording]);

  useEffect(() => {
    const ended = wasSpeaking.current && !speaking;
    wasSpeaking.current = speaking;
    if (!ended || !enabled || !voiceTurn.current || busy || recording) return;
    const id = window.setTimeout(() => listenRef.current(), FOLLOW_UP_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [speaking, enabled, busy, recording]);

  useEffect(() => {
    if (!enabled || !speaking || !voiceTurn.current) return;
    let mic: IMicStream | null = null;
    let closed = false;
    let loudSince = 0;
    let fired = false;
    openMic((e) => {
      if (fired) return;
      const now = Date.now();
      if (rms(e.inputBuffer.getChannelData(0)) < BARGE_IN_RMS) {
        loudSince = 0;
        return;
      }
      loudSince = loudSince || now;
      if (now - loudSince < BARGE_IN_MS) return;
      fired = true;
      listenRef.current();
    })
      .then((m) => (closed ? m.close() : (mic = m)))
      .catch(() => undefined);
    return () => {
      closed = true;
      mic?.close();
    };
  }, [enabled, speaking]);

  const endTurn = useCallback(() => {
    voiceTurn.current = false;
  }, []);

  return { endTurn };
};
