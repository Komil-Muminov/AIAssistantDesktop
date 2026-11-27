export type TPart = Record<string, any>;

export interface IContent {
  role: "user" | "model";
  parts: TPart[];
}

export interface IUsageInfo {
  model?: string;
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface IAgentHooks {
  onTool: (name: string) => void;
  onText: (step: number, text: string) => void;
  onStatus?: (status: string) => void;
  onUsage?: (usage: IUsageInfo) => void;
  confirm: (question: string) => Promise<boolean>;
}

export interface ISystemInfo {
  os?: string;
  folders?: Record<string, string>;
}
