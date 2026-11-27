const RISKY_EXT = /\.(exe|bat|cmd|ps1|vbs|vbe|js|jse|wsf|msi|scr|com|lnk|reg)$/i;

type TArgs = Record<string, any>;

const runTarget = (a: TArgs) => {
  const target = String(a?.path ?? a?.name ?? "");
  return RISKY_EXT.test(target) ? `Запустить исполняемый файл\n${target}?` : null;
};

const QUESTIONS: Record<string, (a: TArgs) => string | null> = {
  move_path: (a) => `Переместить\n${a?.from}\n→ ${a?.to}?`,
  delete_to_trash: (a) => `Удалить в Корзину\n${a?.path}?`,
  write_text_file: (a) => `Записать файл (если он есть — будет перезаписан)\n${a?.path}?`,
  open_path: runTarget,
  launch_app: runTarget,
};

export const confirmationFor = (name: string, args: TArgs) => QUESTIONS[name]?.(args) ?? null;
