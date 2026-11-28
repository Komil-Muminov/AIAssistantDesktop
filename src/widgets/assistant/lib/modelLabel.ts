export const modelLabel = (model?: string) => {
  const name = model?.trim() ?? "";
  if (/lite/i.test(name)) return "Flash Lite";
  if (/flash/i.test(name)) return "Flash";
  if (/pro/i.test(name)) return "Pro";
  return name;
};
