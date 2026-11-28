const str = (description: string) => ({ type: "STRING", description });

const SYSTEM_ACTIONS = [
  "volume_set",
  "volume_up",
  "volume_down",
  "mute_toggle",
  "brightness_set",
  "lock",
  "sleep",
  "shutdown",
  "restart",
  "media_play_pause",
  "media_next",
  "media_prev",
  "media_stop",
];

export const EXTRA_TOOL_DECLARATIONS = [
  {
    name: "read_document",
    description: "Открывает PDF, Word (.docx) или картинку, чтобы пересказать, перевести или ответить по ним. До 18 МБ.",
    parameters: { type: "OBJECT", properties: { path: str("Путь к файлу") }, required: ["path"] },
  },
  {
    name: "remember",
    description:
      "Запоминает факт о пользователе навсегда (имя, где лежат проекты, предпочтения). Вызывай, когда просят запомнить.",
    parameters: { type: "OBJECT", properties: { fact: str("Короткий факт от третьего лица") }, required: ["fact"] },
  },
  {
    name: "forget",
    description: "Забывает факты, в которых встречается указанный текст.",
    parameters: { type: "OBJECT", properties: { query: str("Текст для поиска в фактах") }, required: ["query"] },
  },
  {
    name: "set_reminder",
    description:
      "Таймер, будильник или напоминание: в срок придёт уведомление Windows, звук и голос. «Через 10 минут» — in_minutes. «В 7:00», «в 18:30» (будильник) — передай at в формате ЧЧ:ММ, минуты посчитаются сами. Срок до 30 дней.",
    parameters: {
      type: "OBJECT",
      properties: {
        text: str("Текст напоминания"),
        in_minutes: { type: "NUMBER", description: "Через сколько минут напомнить" },
        at: { type: "STRING", description: "Время ЧЧ:ММ (ближайшее такое время)" },
      },
      required: ["text"],
    },
  },
  { name: "list_reminders", description: "Показывает активные напоминания и сколько минут до каждого." },
  {
    name: "cancel_reminder",
    description: "Отменяет напоминание по id (id бери из list_reminders).",
    parameters: { type: "OBJECT", properties: { id: { type: "INTEGER", description: "id напоминания" } }, required: ["id"] },
  },
  {
    name: "system_control",
    description:
      "Управляет компьютером: громкость (volume_set 0–100, volume_up, volume_down, mute_toggle), яркость экрана ноутбука (brightness_set 0–100), блокировка (lock), сон (sleep), выключение (shutdown), перезагрузка (restart), музыка и видео (media_play_pause — пауза/продолжить, media_next, media_prev, media_stop).",
    parameters: {
      type: "OBJECT",
      properties: {
        action: { type: "STRING", enum: SYSTEM_ACTIONS, description: "Действие" },
        value: { type: "INTEGER", description: "Процент 0–100 для volume_set и brightness_set" },
      },
      required: ["action"],
    },
  },
  {
    name: "fetch_url",
    description:
      "Скачивает и читает текст веб-страницы (http/https), чтобы ответить на вопрос или пересказать содержимое.",
    parameters: { type: "OBJECT", properties: { url: str("Адрес страницы") }, required: ["url"] },
  },
  {
    name: "run_command",
    description:
      "Выполняет команду в PowerShell (Windows) и возвращает stdout/stderr. Используй для проверок, git, конвертации и т.п. Всегда спрашивает подтверждение у пользователя.",
    parameters: {
      type: "OBJECT",
      properties: {
        command: str("Команда PowerShell"),
        cwd: str("Рабочая папка (необязательно)"),
      },
      required: ["command"],
    },
  },
];
