type TLevelListener = (speaking: boolean, level: number) => void;

let seq = 0;
let levelListener: TLevelListener | null = null;

export const nextSpeechSeq = () => ++seq;
export const currentSpeechSeq = () => seq;

export const subscribeSpeechLevel = (cb: TLevelListener) => {
  levelListener = cb;
  return () => {
    if (levelListener === cb) levelListener = null;
  };
};

export const emitSpeech = (speaking: boolean, level: number) => {
  levelListener?.(speaking, level);
};
