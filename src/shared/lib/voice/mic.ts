export interface IMicStream {
  ctx: AudioContext;
  stream: MediaStream;
  node: ScriptProcessorNode;
  close: () => void;
}

const BUFFER_SIZE = 4096;

export const openMic = async (onFrame: (e: AudioProcessingEvent) => void, sampleRate?: number): Promise<IMicStream> => {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
  });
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
