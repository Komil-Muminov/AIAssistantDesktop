import { PrefKeys } from "@/shared/config";

export interface IMicStream {
  ctx: AudioContext;
  stream: MediaStream;
  node: ScriptProcessorNode;
  close: () => void;
}

const BUFFER_SIZE = 4096;

export const listMics = async (): Promise<MediaDeviceInfo[]> => {
  try {
    const devices = await navigator.mediaDevices?.enumerateDevices?.();
    return (devices ?? []).filter((d) => d.kind === "audioinput");
  } catch {
    return [];
  }
};

const getAudioStream = async () => {
  const deviceId = localStorage.getItem(PrefKeys.micDevice) ?? "";
  const base = { channelCount: 1, echoCancellation: true, noiseSuppression: true };
  if (deviceId) {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: { ...base, deviceId: { exact: deviceId } } });
    } catch {
      // Fallback to system default if saved mic is disconnected
    }
  }
  return navigator.mediaDevices.getUserMedia({ audio: base });
};

export const openMic = async (onFrame: (e: AudioProcessingEvent) => void, sampleRate?: number): Promise<IMicStream> => {
  const stream = await getAudioStream();
  const ctx = new AudioContext(sampleRate ? { sampleRate } : undefined);
  const source = ctx.createMediaStreamSource(stream);
  const node = ctx.createScriptProcessor(BUFFER_SIZE, 1, 1);
  node.onaudioprocess = onFrame;
  source.connect(node);
  node.connect(ctx.destination);
  const close = () => {
    node.onaudioprocess = null;
    node.disconnect();
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    ctx.close().catch(() => undefined);
  };
  return { ctx, stream, node, close };
};
