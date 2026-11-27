export type TPart = Record<string, any>;

export interface IContent {
  role: "user" | "model";
  parts: TPart[];
}

export interface IAgentHooks {
  onTool: (name: string) => void;
  confirm: (question: string) => Promise<boolean>;
}

export interface ISystemInfo {
  os?: string;
  folders?: Record<string, string>;
}
