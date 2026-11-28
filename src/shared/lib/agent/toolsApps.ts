const NAPOMINALKA_ACTIONS = [
  "status",
  "add_reminder",
  "remove_reminder",
  "pause",
  "resume",
  "break_now",
  "settings",
  "open_panel",
];

export const APP_TOOL_DECLARATIONS = [
  {
    name: "napominalka",
    description:
      "Управляет «Напоминалкой» пользователя (точка на экране): перерывы для глаз по правилу 20-20-20 и свои напоминания до 8 часов. Для напоминаний до 8 часов предпочитай её, а не set_reminder. status — что сейчас (список напоминаний с id, когда следующий перерыв, пауза). add_reminder — text (до 60 символов) и minutes (1–480). remove_reminder — id из status. pause — pause: \"30\", \"60\" или \"tomorrow\" (не беспокоить). resume — снять паузу. break_now — kind: eyes или long. settings — enabled, sound, everyMin, eyesSec, longEvery, longMin. open_panel — показать панель.",
    parameters: {
      type: "OBJECT",
      properties: {
        action: { type: "STRING", enum: NAPOMINALKA_ACTIONS, description: "Действие" },
        text: { type: "STRING", description: "Текст напоминания" },
        minutes: { type: "NUMBER", description: "Через сколько минут (1–480)" },
        id: { type: "STRING", description: "id напоминания" },
        pause: { type: "STRING", enum: ["30", "60", "tomorrow"], description: "Длина паузы" },
        kind: { type: "STRING", enum: ["eyes", "long"], description: "Вид перерыва" },
        enabled: { type: "BOOLEAN", description: "Перерывы включены" },
        sound: { type: "BOOLEAN", description: "Звук" },
        everyMin: { type: "INTEGER", description: "Каждые N минут (1–240)" },
        eyesSec: { type: "INTEGER", description: "Отдых глаз, секунд (5–120)" },
        longEvery: { type: "INTEGER", description: "Большой перерыв каждый N-й раз (1–10)" },
        longMin: { type: "INTEGER", description: "Большой перерыв, минут (1–30)" },
      },
      required: ["action"],
    },
  },
  {
    name: "window_control",
    description:
      "Окна Windows: list — какие окна открыты; focus — переключиться на приложение («переключись на Telegram»); minimize, maximize; close — закрыть окно приложения; show_desktop — свернуть всё. app — часть имени процесса или заголовка окна (chrome, telegram, word).",
    parameters: {
      type: "OBJECT",
      properties: {
        action: { type: "STRING", enum: ["list", "focus", "minimize", "maximize", "close", "show_desktop"], description: "Действие" },
        app: { type: "STRING", description: "Имя приложения или часть заголовка окна" },
      },
      required: ["action"],
    },
  },
  {
    name: "read_folder",
    description:
      "Читает сразу все документы в папке (txt, md, csv, json, docx, pdf — до 40 файлов), чтобы ответить на вопрос по ним: «что в договорах за октябрь», «найди в отчётах сумму». contains — фильтр по имени файла.",
    parameters: {
      type: "OBJECT",
      properties: {
        path: { type: "STRING", description: "Папка" },
        contains: { type: "STRING", description: "Часть имени файла (необязательно)" },
        recursive: { type: "BOOLEAN", description: "Смотреть и во вложенных папках" },
      },
      required: ["path"],
    },
  },
  {
    name: "batch_rename",
    description:
      "Пакетное переименование файлов в папке. mode: prefix / suffix (добавить value), replace (find → value), numbered (value + 01, 02…), lowercase. Сначала всегда вызывай без apply и покажи пользователю предпросмотр, потом с apply=true.",
    parameters: {
      type: "OBJECT",
      properties: {
        path: { type: "STRING", description: "Папка" },
        mode: { type: "STRING", enum: ["prefix", "suffix", "replace", "numbered", "lowercase"], description: "Как переименовать" },
        value: { type: "STRING", description: "Что добавить или на что заменить" },
        find: { type: "STRING", description: "Что заменить (для replace)" },
        extensions: { type: "STRING", description: "Только эти расширения через запятую, например jpg,png" },
        apply: { type: "BOOLEAN", description: "true — применить, иначе предпросмотр" },
      },
      required: ["path", "mode"],
    },
  },
  {
    name: "process_images",
    description:
      "Сжимает, уменьшает или конвертирует все картинки в папке (jpg, png, webp). Результат кладётся в подпапку «Феномен — обработано», оригиналы не трогаются.",
    parameters: {
      type: "OBJECT",
      properties: {
        path: { type: "STRING", description: "Папка с картинками" },
        format: { type: "STRING", enum: ["jpg", "png", "webp"], description: "Формат результата" },
        max_side: { type: "INTEGER", description: "Максимальная сторона в пикселях (0 — не менять размер)" },
        quality: { type: "INTEGER", description: "Качество JPEG 30–100 (по умолчанию 82)" },
      },
      required: ["path"],
    },
  },
];
