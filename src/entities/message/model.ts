export type TMessageKind = "user" | "bot" | "error" | "tool" | "confirm";

export interface IMessage {
  id: number;
  kind: TMessageKind;
  text: string;
  answered?: boolean;
  approved?: boolean;
  retryable?: boolean;
}
