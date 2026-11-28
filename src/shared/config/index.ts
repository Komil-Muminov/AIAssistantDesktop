export const TauriCommands = {
  getSettings: "get_settings",
  saveSettings: "save_settings",
  getAutostart: "get_autostart",
  setAutostart: "set_autostart",
  geminiStream: "gemini_stream",
  geminiCancel: "gemini_cancel",
  ttsSpeak: "tts_speak",
  storeGet: "store_get",
  storeSet: "store_set",
  runTool: "run_tool",
  systemInfo: "system_info",
  verifyKey: "verify_key",
  loadWakeModel: "load_wake_model",
  transcribeAudio: "transcribe_audio",
  pasteText: "paste_text",
  googleConnect: "google_connect",
  googleStatus: "google_status",
  googleDisconnect: "google_disconnect",
} as const;

export const AI_STUDIO_URL = "https://aistudio.google.com/apikey";
export const GOOGLE_CONSOLE_URL = "https://console.cloud.google.com/apis/credentials";
export const WAKE_WORD = "феномен";
export const WAKE_GRAMMAR = JSON.stringify([WAKE_WORD, `${WAKE_WORD} просыпайся`, "[unk]"]);
export const VOICE_SAMPLE_RATE = 16000;
export const VOICE_MAX_SECONDS = 30;
export const VOICE_NO_SPEECH_MS = 6000;
export const SILENCE_RMS = 0.012;
export const SILENCE_STOP_MS = 1500;
export const SPEECH_LANG = "ru-RU";
export const FOLLOW_UP_DELAY_MS = 350;
export const BARGE_IN_RMS = 0.05;
export const BARGE_IN_MS = 300;

export const PrefKeys = {
  voiceReplies: "phenomen.voiceReplies",
  wakeWord: "phenomen.wakeWord",
  alwaysOnTop: "phenomen.alwaysOnTop",
  webSearch: "phenomen.webSearch",
  templates: "phenomen.templates",
  ttsVoice: "phenomen.ttsVoice",
  ttsRate: "phenomen.ttsRate",
  micDevice: "phenomen.micDevice",
  theme: "phenomen.theme",
  jarvisStyle: "phenomen.jarvisStyle",
  geminiVoice: "phenomen.geminiVoice",
  conversation: "phenomen.conversation",
} as const;

export const TTS_MAX_CHARS = 1200;
export const DEFAULT_GEMINI_VOICE = "Charon";
export const GEMINI_VOICES = [
  { value: "Charon", label: "Charon — спокойный, мужской" },
  { value: "Orus", label: "Orus — твёрдый, мужской" },
  { value: "Fenrir", label: "Fenrir — живой, мужской" },
  { value: "Puck", label: "Puck — бодрый, мужской" },
  { value: "Iapetus", label: "Iapetus — чёткий, мужской" },
  { value: "Algenib", label: "Algenib — с хрипотцой, мужской" },
  { value: "Kore", label: "Kore — уверенный, женский" },
  { value: "Aoede", label: "Aoede — лёгкий, женский" },
  { value: "Leda", label: "Leda — молодой, женский" },
  { value: "Zephyr", label: "Zephyr — яркий, женский" },
] as const;

export const AGENT_MAX_STEPS = 10;
export const AGENT_STEP_DELAY_MS = 1200;
export const DEFAULT_MODEL = "gemini-flash-lite-latest";
export const MODEL_PRESETS = [
  { value: "gemini-flash-lite-latest", label: "Flash Lite (экономичная)" },
  { value: "gemini-flash-latest", label: "Flash (стандартная)" },
] as const;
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
  capture_screen: "🖥 Смотрю на экран",
  read_document: "📑 Читаю документ",
  remember: "🧠 Запоминаю",
  forget: "🧠 Забываю",
  set_reminder: "⏰ Ставлю напоминание",
  list_reminders: "⏰ Смотрю напоминания",
  cancel_reminder: "⏰ Отменяю напоминание",
  system_control: "🎛 Управляю компьютером",
  create_folder: "📁 Создаю папку",
  move_path: "↪️ Перемещаю",
  delete_to_trash: "🗑 Удаляю в Корзину",
  write_text_file: "✏️ Пишу файл",
  fetch_url: "🌐 Читаю страницу",
  run_command: "💻 Выполняю команду",
  napominalka: "⏰ Напоминалка",
  window_control: "🪟 Управляю окнами",
  read_folder: "📚 Читаю документы в папке",
  batch_rename: "✏️ Переименовываю файлы",
  process_images: "🖼 Обрабатываю картинки",
  gmail_search: "📧 Смотрю почту",
  gmail_read: "📧 Читаю письмо",
  gmail_draft: "📝 Пишу черновик",
  gmail_send: "📤 Отправляю письмо",
  calendar_events: "📅 Смотрю календарь",
  calendar_create: "📅 Создаю событие",
};

export const AgentTexts = {
  done: "Готово.",
  cancelled: "Запрос остановлен.",
  tooLong: "Задача оказалась слишком длинной — я остановился. Попробуй разбить её на шаги.",
  declined: "Пользователь отказался выполнять это действие.",
  noKey: "Вставь API-ключ из Google AI Studio.",
  voiceMessage: "🎙 Голосовое сообщение",
  voicePrompt:
    "Это голосовое сообщение пользователя. Сначала на первой строке напиши точную расшифровку его слов строго в формате [Вы: «текст»], а со следующей строки выполни просьбу и ответь.",
  micDenied: "Нет доступа к микрофону. Разреши его в Параметры → Конфиденциальность → Микрофон.",
  wakeLoading: "Загружаю модель для слова «Феномен» (~45 МБ, один раз)…",
  wakeReady: "Слушаю. Скажи «Феномен», чтобы позвать меня.",
  noConnection: "Не получилось связаться с Gemini. Проверь интернет или VPN и нажми «Повторить».",
  waitingOnline: "📡 Нет интернета — отправлю, как только связь появится.",
} as const;

export const StoreNames = { history: "history", memory: "memory" } as const;
export const REMINDER_EVENT = "reminder";
export const PTT_EVENT = "push-to-talk";
export const PTT_HOTKEY_LABEL = "Ctrl+Shift+M";
export const DICTATE_EVENT = "dictate";
export const DICTATE_HOTKEY_LABEL = "Ctrl+Shift+D";
export const HISTORY_MAX_CONTENTS = 40;
export const HISTORY_MAX_MESSAGES = 200;
