export const TauriCommands = {
  getSettings: "get_settings",
  saveSettings: "save_settings",
  geminiGenerate: "gemini_generate",
  runTool: "run_tool",
  systemInfo: "system_info",
} as const;

export const AGENT_MAX_STEPS = 10;
export const DEFAULT_MODEL = "gemini-flash-latest";
export const HOTKEY_LABEL = "Ctrl+Shift+Space";
export const ACCENT_COLOR = "#7c5cff";

export const SUGGESTIONS = [
  "Найди мои PDF за этот месяц",
  "Переведи на английский то, что я скопировал",
  "Открой папку Загрузки",
  "Запусти калькулятор",
];

export const TOOL_LABELS: Record<string, string> = {
  search_files: "🔍 Ищу файлы",
  list_directory: "📂 Смотрю папку",
  read_text_file: "📄 Читаю файл",
  open_path: "📂 Открываю",
  open_url: "🌐 Открываю сайт",
  launch_app: "🚀 Запускаю программу",
  read_clipboard: "📋 Читаю буфер обмена",
  write_clipboard: "📋 Копирую в буфер",
  create_folder: "📁 Создаю папку",
  move_path: "↪️ Перемещаю",
  delete_to_trash: "🗑 Удаляю в Корзину",
  write_text_file: "✏️ Пишу файл",
};

export const AgentTexts = {
  done: "Готово.",
  tooLong: "Задача оказалась слишком длинной — я остановился. Попробуй разбить её на шаги.",
  declined: "Пользователь отказался выполнять это действие.",
  noKey: "Вставь API-ключ из Google AI Studio.",
} as const;
