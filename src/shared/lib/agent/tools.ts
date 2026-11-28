import { APP_TOOL_DECLARATIONS } from "./toolsApps";
import { EXTRA_TOOL_DECLARATIONS } from "./toolsExtra";
import { GOOGLE_TOOL_DECLARATIONS } from "./toolsGoogle";

const str = (description: string) => ({ type: "STRING", description });

const obj = (properties: Record<string, object>, required: string[]) => ({ type: "OBJECT", properties, required });

const pathOnly = (description: string) => obj({ path: str(description) }, ["path"]);

export const TOOL_DECLARATIONS = [
  {
    name: "search_files",
    description:
      "Ищет файлы и папки по части имени. Без directory ищет по Рабочему столу, Документам, Загрузкам, Изображениям, Музыке и Видео.",
    parameters: obj(
      {
        query: str("Слова, которые должны быть в имени (без учёта регистра)"),
        directory: str("Папка для поиска (необязательно)"),
        extension: str("Расширение без точки, например pdf (необязательно)"),
        max_results: { type: "INTEGER", description: "Сколько результатов вернуть, по умолчанию 30" },
      },
      ["query"],
    ),
  },
  { name: "list_directory", description: "Показывает содержимое папки.", parameters: pathOnly("Путь к папке") },
  {
    name: "read_text_file",
    description:
      "Читает текстовый файл (txt, md, код, csv, json…) до 200 КБ — чтобы пересказать, перевести или ответить по нему.",
    parameters: pathOnly("Путь к файлу"),
  },
  {
    name: "open_path",
    description: "Открывает файл или папку в программе по умолчанию (Проводник для папок).",
    parameters: pathOnly("Путь"),
  },
  {
    name: "open_url",
    description: "Открывает сайт в браузере. Для поиска в интернете используй https://www.google.com/search?q=...",
    parameters: obj({ url: str("Адрес") }, ["url"]),
  },
  {
    name: "launch_app",
    description:
      "Запускает программу Windows по имени: notepad, calc, mspaint, explorer, chrome, msedge, winword, excel, code, spotify, ms-settings: и т.п.",
    parameters: obj({ name: str("Имя программы или путь к ней") }, ["name"]),
  },
  {
    name: "read_clipboard",
    description: "Читает текст из буфера обмена (например, чтобы перевести скопированный текст).",
  },
  {
    name: "capture_screen",
    description:
      "Делает снимок экрана пользователя, чтобы увидеть, что на нём (ошибка, текст, окно). Используй, когда спрашивают про экран.",
  },
  {
    name: "write_clipboard",
    description: "Кладёт текст в буфер обмена (например, готовый перевод).",
    parameters: obj({ text: str("Текст") }, ["text"]),
  },
  {
    name: "create_folder",
    description: "Создаёт папку (вместе с недостающими родительскими).",
    parameters: pathOnly("Путь новой папки"),
  },
  {
    name: "move_path",
    description:
      "Перемещает или переименовывает файл/папку. Если to — существующая папка, объект кладётся внутрь неё. Не перезаписывает.",
    parameters: obj({ from: str("Откуда"), to: str("Куда (новый путь или папка)") }, ["from", "to"]),
  },
  {
    name: "delete_to_trash",
    description: "Удаляет файл или папку в Корзину (можно восстановить).",
    parameters: pathOnly("Путь"),
  },
  {
    name: "write_text_file",
    description: "Создаёт или перезаписывает текстовый файл.",
    parameters: obj({ path: str("Путь к файлу"), content: str("Содержимое") }, ["path", "content"]),
  },
  ...EXTRA_TOOL_DECLARATIONS,
  ...APP_TOOL_DECLARATIONS,
  ...GOOGLE_TOOL_DECLARATIONS,
];
