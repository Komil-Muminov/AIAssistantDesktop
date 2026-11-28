const str = (description: string) => ({ type: "STRING", description });

const MAIL_FIELDS = {
  to: str("Адрес получателя"),
  subject: str("Тема"),
  body: str("Текст письма"),
  thread_id: str("thread_id письма, на которое отвечаем (необязательно)"),
  in_reply_to: str("message_id письма, на которое отвечаем (необязательно)"),
};

export const GOOGLE_TOOL_DECLARATIONS = [
  {
    name: "gmail_search",
    description:
      "Ищет письма в Gmail пользователя. query — синтаксис поиска Gmail: «is:unread», «from:bank», «newer_than:2d», «is:important». Возвращает отправителя, тему, дату, начало текста и id.",
    parameters: {
      type: "OBJECT",
      properties: { query: str("Поисковый запрос Gmail"), max: { type: "INTEGER", description: "Сколько писем (до 25)" } },
    },
  },
  {
    name: "gmail_read",
    description: "Читает полный текст письма по id из gmail_search.",
    parameters: { type: "OBJECT", properties: { id: str("id письма") }, required: ["id"] },
  },
  {
    name: "gmail_draft",
    description: "Создаёт черновик письма в Gmail (не отправляет). По умолчанию используй его, а не gmail_send.",
    parameters: { type: "OBJECT", properties: MAIL_FIELDS, required: ["to", "body"] },
  },
  {
    name: "gmail_send",
    description: "Отправляет письмо от имени пользователя. Только если он прямо попросил отправить. Пользователь подтвердит.",
    parameters: { type: "OBJECT", properties: MAIL_FIELDS, required: ["to", "body"] },
  },
  {
    name: "calendar_events",
    description: "События Google Календаря. Без from — с начала сегодняшнего дня. days — на сколько дней вперёд (1 — сегодня, 7 — неделя).",
    parameters: {
      type: "OBJECT",
      properties: { from: str("Начало: ГГГГ-ММ-ДДTЧЧ:ММ (необязательно)"), days: { type: "INTEGER", description: "Сколько дней" } },
    },
  },
  {
    name: "calendar_create",
    description: "Создаёт событие в Google Календаре. Время — местное, формат ГГГГ-ММ-ДДTЧЧ:ММ. Без end — длится час.",
    parameters: {
      type: "OBJECT",
      properties: {
        title: str("Название"),
        start: str("Начало ГГГГ-ММ-ДДTЧЧ:ММ"),
        end: str("Конец ГГГГ-ММ-ДДTЧЧ:ММ (необязательно)"),
        description: str("Описание"),
        location: str("Место"),
      },
      required: ["title", "start"],
    },
  },
];
