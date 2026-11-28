type TLevelListener = (speaking: boolean, level: number) => void;
type TCaptionListener = (text: string) => void;

let seq = 0;
let levelListener: TLevelListener | null = null;
let captionListener: TCaptionListener | null = null;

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

export const subscribeSpeechCaption = (cb: TCaptionListener) => {
  captionListener = cb;
  return () => {
    if (captionListener === cb) captionListener = null;
  };
};

export const emitCaption = (text: string) => {
  captionListener?.(text);
};
