const fs = require("fs");
const vm = require("vm");

const html = fs.readFileSync("index.html", "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

class Element {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.listeners = {};
    this.dataset = {};
    this.className = "";
    this.id = "";
    this.type = "";
    this.value = "";
    this.textContent = "";
    this.innerHTMLValue = "";
  }

  set innerHTML(value) {
    this.innerHTMLValue = value;
    this.children = [];
    if (!value) return;
    if (value.includes("titleInput")) {
      const title = new Element("input");
      title.id = "titleInput";
      title.value = decodeAttr(value.match(/id="titleInput" value="([^"]*)"/)?.[1] || "");
      register(title);
      const content = new Element("textarea");
      content.id = "contentInput";
      content.value = decodeHtml(value.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)?.[1] || "");
      register(content);
      const duplicate = new Element("button");
      duplicate.id = "duplicateNote";
      register(duplicate);
      const remove = new Element("button");
      remove.id = "deleteNote";
      register(remove);
      this.children.push(title, content, duplicate, remove);
    }
  }

  get innerHTML() {
    return this.innerHTMLValue;
  }

  append(...nodes) {
    this.children.push(...nodes);
  }

  addEventListener(type, callback) {
    this.listeners[type] = callback;
  }

  focus() {
    activeElement = this;
  }

  closest(selector) {
    if (selector === ".note-item" && this.className.includes("note-item")) return this;
    return null;
  }
}

const elements = new Map();
let activeElement = null;
const storage = new Map();
storage.set("simple-notes-app", JSON.stringify([
  {
    id: "old-sample-1",
    title: "今日计划",
    content: "1. 整理项目想法\n2. 记录会议要点\n3. 晚上复盘今天的进展",
    updatedAt: Date.now()
  },
  {
    id: "old-sample-2",
    title: "灵感摘录",
    content: "把零散想法先收进来，再慢慢整理成可执行的清单。",
    updatedAt: Date.now()
  }
]));

function decodeHtml(value) {
  return value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function decodeAttr(value) {
  return decodeHtml(value).replaceAll("&quot;", "\"");
}

function register(element) {
  if (element.id) elements.set(`#${element.id}`, element);
  return element;
}

const noteList = register(new Element("ul"));
noteList.id = "noteList";
elements.set("#noteList", noteList);

const editorMount = register(new Element("div"));
editorMount.id = "editorMount";
elements.set("#editorMount", editorMount);

const addNote = register(new Element("button"));
addNote.id = "addNote";
elements.set("#addNote", addNote);

const searchInput = register(new Element("input"));
searchInput.id = "searchInput";
elements.set("#searchInput", searchInput);

const document = {
  querySelector(selector) {
    return elements.get(selector) || null;
  },
  createElement(tagName) {
    return new Element(tagName);
  }
};

const context = {
  console,
  document,
  crypto: { randomUUID: () => `id-${Math.random().toString(16).slice(2)}` },
  Date,
  Intl,
  localStorage: {
    getItem: (key) => storage.get(key) || null,
    setItem: (key, value) => storage.set(key, value)
  }
};

vm.createContext(context);
vm.runInContext(script, context);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

assert(noteList.children.length === 1, "初始空状态没有渲染出来");
assert(noteList.children[0].className === "empty-list", "初始列表应为空状态");
assert(!html.includes("noteCount"), "界面不应再包含笔记数量元素");
assert(!elements.get("#titleInput"), "初始为空时不应显示编辑输入框");

addNote.listeners.click();
assert(noteList.children.length === 1, "新增笔记后列表没有更新");
assert(activeElement?.id === "titleInput", "新增后标题输入框没有获得焦点");

const titleInput = elements.get("#titleInput");
titleInput.value = "测试笔记";
const titleInputBeforeEdit = titleInput;
editorMount.listeners.input({ target: titleInput });
assert(storage.get("simple-notes-app").includes("测试笔记"), "标题编辑没有保存到 localStorage");
assert(elements.get("#titleInput") === titleInputBeforeEdit, "标题输入时不应重新创建输入框");

titleInput.selectionStart = 2;
titleInput.selectionEnd = 2;
titleInput.value = "测试中笔记";
editorMount.listeners.input({ target: titleInput });
assert(elements.get("#titleInput") === titleInputBeforeEdit, "修改标题中间字符时输入框被替换");
assert(titleInput.selectionStart === 2, "修改标题中间字符时光标位置被打乱");

const contentInput = elements.get("#contentInput");
contentInput.value = "这是一段验证内容";
editorMount.listeners.input({ target: contentInput });
assert(storage.get("simple-notes-app").includes("这是一段验证内容"), "正文编辑没有保存到 localStorage");

searchInput.value = "验证内容";
searchInput.listeners.input({ target: searchInput });
assert(noteList.children.length === 1, "搜索没有筛出目标笔记");

editorMount.listeners.click({ target: elements.get("#duplicateNote") });
assert(noteList.children.length === 2, "复制笔记失败");

editorMount.listeners.click({ target: elements.get("#deleteNote") });
assert(noteList.children.length === 1, "删除笔记失败");

console.log("验证通过：布局、初始渲染、新增、编辑、搜索、复制、删除、localStorage 保存均正常。");
