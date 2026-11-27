// Мозг Феномена: диалог с Gemini + цикл function calling.
// Ключ API живёт только в Rust (команда gemini_generate), сюда он не попадает.

import { invoke } from "@tauri-apps/api/core";

type Part = Record<string, any>;
interface Content {
  role: "user" | "model";
  parts: Part[];
}

export interface AgentHooks {
  onTool: (name: string, args: Record<string, any>) => void;
  confirm: (question: string) => Promise<boolean>;
}

const MAX_STEPS = 10;

const S = "STRING";
const str = (description: string) => ({ type: S, description });

const TOOLS = [
  {
    name: "search_files",
    description:
      "Ищет файлы и папки по части имени. Без directory ищет по Рабочему столу, Документам, Загрузкам, Изображениям, Музыке и Видео.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: str("Слова, которые должны быть в имени (без учёта регистра)"),
        directory: str("Папка для поиска (необязательно)"),
        extension: str("Расширение без точки, например pdf (необязательно)"),
        max_results: { type: "INTEGER", description: "Сколько результатов вернуть, по умолчанию 30" },
      },
      required: ["query"],
    },
  },
  {
    name: "list_directory",
    description: "Показывает содержимое папки.",
    parameters: { type: "OBJECT", properties: { path: str("Путь к папке") }, required: ["path"] },
  },
  {
    name: "read_text_file",
    description: "Читает текстовый файл (txt, md, код, csv, json…) до 200 КБ — чтобы пересказать, перевести или ответить по нему.",
    parameters: { type: "OBJECT", properties: { path: str("Путь к файлу") }, required: ["path"] },
  },
  {
    name: "open_path",
    description: "Открывает файл или папку в программе по умолчанию (Проводник для папок).",
    parameters: { type: "OBJECT", properties: { path: str("Путь") }, required: ["path"] },
  },
  {
    name: "open_url",
    description: "Открывает сайт в браузере. Для поиска в интернете используй https://www.google.com/search?q=...",
    parameters: { type: "OBJECT", properties: { url: str("Адрес") }, required: ["url"] },
  },
  {
    name: "launch_app",
    description:
      "Запускает программу Windows по имени: notepad, calc, mspaint, explorer, chrome, msedge, winword, excel, code, spotify, ms-settings: и т.п.",
    parameters: { type: "OBJECT", properties: { name: str("Имя программы или путь к ней") }, required: ["name"] },
  },
  {
    name: "read_clipboard",
    description: "Читает текст из буфера обмена (например, чтобы перевести скопированный текст).",
  },
  {
    name: "write_clipboard",
    description: "Кладёт текст в буфер обмена (например, готовый перевод).",
    parameters: { type: "OBJECT", properties: { text: str("Текст") }, required: ["text"] },
  },
  {
    name: "create_folder",
    description: "Создаёт папку (вместе с недостающими родительскими).",
    parameters: { type: "OBJECT", properties: { path: str("Путь новой папки") }, required: ["path"] },
  },
  {
    name: "move_path",
    description: "Перемещает или переименовывает файл/папку. Если to — существующая папка, объект кладётся внутрь неё. Не перезаписывает.",
    parameters: {
      type: "OBJECT",
      properties: { from: str("Откуда"), to: str("Куда (новый путь или папка)") },
      required: ["from", "to"],
    },
  },
  {
    name: "delete_to_trash",
    description: "Удаляет файл или папку в Корзину (можно восстановить).",
    parameters: { type: "OBJECT", properties: { path: str("Путь") }, required: ["path"] },
  },
  {
    name: "write_text_file",
    description: "Создаёт или перезаписывает текстовый файл.",
    parameters: {
      type: "OBJECT",
      properties: { path: str("Путь к файлу"), content: str("Содержимое") },
      required: ["path", "content"],
    },
  },
];

const RISKY_EXT = /\.(exe|bat|cmd|ps1|vbs|vbe|js|jse|wsf|msi|scr|com|lnk|reg)$/i;

/** Возвращает вопрос для подтверждения или null, если действие безопасное. */
function confirmationFor(name: string, a: Record<string, any>): string | null {
  switch (name) {
    case "move_path":
      return `Переместить\n${a.from}\n→ ${a.to}?`;
    case "delete_to_trash":
      return `Удалить в Корзину\n${a.path}?`;
    case "write_text_file":
      return `Записать файл (если он есть — будет перезаписан)\n${a.path}?`;
    case "open_path":
    case "launch_app": {
      const target = String(a.path ?? a.name ?? "");
      return RISKY_EXT.test(target) ? `Запустить исполняемый файл\n${target}?` : null;
    }
    default:
      return null;
  }
}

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

let systemInfo: any = null;

async function systemPrompt(): Promise<string> {
  systemInfo ??= await invoke("system_info");
  const now = new Date().toLocaleString("ru-RU", { dateStyle: "full", timeStyle: "short" });
  const folders = Object.entries(systemInfo.folders ?? {})
    .map(([k, v]) => `- ${k}: ${v}`)
    .join("\n");
  return `Ты — Феномен, личный ИИ-помощник на компьютере пользователя (Windows).
Сейчас: ${now}.

Стандартные папки пользователя:
${folders}

Правила:
- Отвечай на языке пользователя (обычно русский), коротко и по делу, по-дружески.
- Для действий на компьютере используй функции, а не объясняй, как сделать вручную.
- Если путь неизвестен — сначала найди файл через search_files или list_directory, не выдумывай пути.
- Опасные действия (перемещение, удаление, запись) приложение само подтверждает у пользователя — просто вызывай функцию. Если пользователь отказался, не повторяй.
- Для перевода «скопированного/выделенного» текста читай буфер обмена (read_clipboard). Готовый перевод можно положить обратно через write_clipboard, если попросят.
- Если действие не удалось — честно скажи, что пошло не так.`;
}

export class Agent {
  private history: Content[] = [];

  reset() {
    this.history = [];
  }

  async send(text: string, hooks: AgentHooks): Promise<string> {
    const checkpoint = this.history.length;
    this.history.push({ role: "user", parts: [{ text }] });

    try {
      for (let step = 0; step < MAX_STEPS; step++) {
        const res: any = await invoke("gemini_generate", {
          body: {
            systemInstruction: { parts: [{ text: await systemPrompt() }] },
            contents: this.history,
            tools: [{ functionDeclarations: TOOLS }],
          },
        });

        const cand = res?.candidates?.[0];
        const content: Content | undefined = cand?.content;
        if (!content?.parts?.length) {
          const reason = res?.promptFeedback?.blockReason ?? cand?.finishReason ?? "пустой ответ";
          throw new Error(`Gemini не ответил (${reason}).`);
        }
        // Сохраняем ответ модели как есть (включая служебные подписи мыслей).
        this.history.push({ role: "model", parts: content.parts });

        const calls = content.parts.filter((p) => p.functionCall);
        if (calls.length === 0) {
          return content.parts
            .filter((p) => typeof p.text === "string" && !p.thought)
            .map((p) => p.text)
            .join("")
            .trim();
        }

        const responses: Part[] = [];
        for (const { functionCall: fc } of calls) {
          const args = fc.args ?? {};
          let response: Record<string, any>;
          const question = confirmationFor(fc.name, args);
          if (question && !(await hooks.confirm(question))) {
            response = { error: "Пользователь отказался выполнять это действие." };
          } else {
            hooks.onTool(fc.name, args);
            try {
              response = { result: await invoke("run_tool", { name: fc.name, args }) };
            } catch (e) {
              response = { error: String(e) };
            }
          }
          responses.push({
            functionResponse: { name: fc.name, ...(fc.id ? { id: fc.id } : {}), response },
          });
        }
        this.history.push({ role: "user", parts: responses });
      }
      return "Задача оказалась слишком длинной — я остановился. Попробуй разбить её на шаги.";
    } catch (e) {
      // Не оставляем историю в сломанном состоянии.
      this.history.length = checkpoint;
      throw e;
    }
  }
}
