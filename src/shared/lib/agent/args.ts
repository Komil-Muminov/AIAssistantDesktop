type TArgs = Record<string, any>;

const TIME_RE = /^(\d{1,2})[:.](\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

const minutesUntil = (at: string) => {
  const match = TIME_RE.exec(at.trim());
  if (!match) return null;
  const target = new Date();
  target.setHours(Number(match[1]), Number(match[2]), 0, 0);
  const diff = target.getTime() - Date.now();
  return Math.round(((diff > 0 ? diff : diff + DAY_MS) / 60000) * 10) / 10;
};

export const prepareArgs = (name: string, args: TArgs): TArgs => {
  if (name !== "set_reminder" || typeof args?.at !== "string") return args;
  const minutes = minutesUntil(args.at);
  return minutes === null ? args : { ...args, in_minutes: minutes };
};
