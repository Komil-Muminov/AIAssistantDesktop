const RISKY_EXT = /\.(exe|bat|cmd|ps1|vbs|vbe|js|jse|wsf|msi|scr|com|lnk|reg)$/i;

type TArgs = Record<string, any>;

const runTarget = (a: TArgs) => {
  const target = String(a?.path ?? a?.name ?? "");
  return RISKY_EXT.test(target) ? `Запустить исполняемый файл\n${target}?` : null;
};

const POWER_QUESTIONS: Record<string, string> = {
  sleep: "Перевести компьютер в сон?",
  shutdown: "Выключить компьютер? Несохранённая работа пропадёт.",
  restart: "Перезагрузить компьютер? Несохранённая работа пропадёт.",
};

const QUESTIONS: Record<string, (a: TArgs) => string | null> = {
  system_control: (a) => POWER_QUESTIONS[a?.action] ?? null,
  move_path: (a) => `Переместить\n${a?.from}\n→ ${a?.to}?`,
  delete_to_trash: (a) => `Удалить в Корзину\n${a?.path}?`,
  write_text_file: (a) => `Записать файл (если он есть — будет перезаписан)\n${a?.path}?`,
  run_command: (a) => `Выполнить команду?\n${a?.command}`,
  open_path: runTarget,
  launch_app: runTarget,
};

export const confirmationFor = (name: string, args: TArgs) => QUESTIONS[name]?.(args) ?? null;
