export const RESEARCH_ARXIV_MAP = {
  "r-ai": { cat: "cs.AI", q: "" },
  "r-ml": { cat: "cs.LG", q: "" },
  "r-deep": { cat: "cs.LG,cs.NE", q: "deep learning" },
  "r-nlp": { cat: "cs.CL", q: "" },
  "r-llm": { cat: "cs.CL", q: "large language model" },
  "r-vision": { cat: "cs.CV", q: "" },
  "r-multimodal": { cat: "cs.CV,cs.CL", q: "multimodal" },
  "r-mining": { cat: "cs.DB,cs.IR", q: "data mining" },
  "r-recsys": { cat: "cs.IR", q: "recommendation" },
  "r-systems": { cat: "cs.OS,cs.DC", q: "" },
  "r-os": { cat: "cs.OS", q: "" },
  "r-database": { cat: "cs.DB", q: "" },
  "r-distributed": { cat: "cs.DC", q: "" },
  "r-cloud": { cat: "cs.DC", q: "cloud native serverless" },
  "r-software": { cat: "cs.SE", q: "" },
  "r-program": { cat: "cs.PL", q: "" },
  "r-security": { cat: "cs.CR", q: "" },
  "r-crypto": { cat: "cs.CR", q: "cryptography" },
  "r-network": { cat: "cs.NI", q: "" },
  "r-embedded": { cat: "cs.AR,cs.SY", q: "embedded" },
  "r-graphics": { cat: "cs.GR", q: "" },
  "r-hpc": { cat: "cs.DC,cs.PF", q: "high performance computing" },
  "r-algorithm": { cat: "cs.DS,cs.CC", q: "" },
  "r-robotics": { cat: "cs.RO", q: "" },
  "r-privacy": { cat: "cs.CR", q: "privacy preserving" },
  "r-mlsys": { cat: "cs.DC,cs.LG", q: "machine learning systems inference" },
};

export const ARXIV_CATEGORIES = [
  { value: "", label: "全部分类 (cs.*)" },
  { value: "cs.AI", label: "cs.AI · 人工智能" },
  { value: "cs.CL", label: "cs.CL · 自然语言处理 / LLM" },
  { value: "cs.CV", label: "cs.CV · 计算机视觉" },
  { value: "cs.LG", label: "cs.LG · 机器学习" },
  { value: "cs.OS", label: "cs.OS · 操作系统" },
  { value: "cs.DB", label: "cs.DB · 数据库" },
  { value: "cs.DC", label: "cs.DC · 分布式与集群系统" },
  { value: "cs.NI", label: "cs.NI · 计算机网络" },
  { value: "cs.CR", label: "cs.CR · 网络安全与密码学" },
  { value: "cs.SE", label: "cs.SE · 软件工程" },
  { value: "cs.PL", label: "cs.PL · 程序设计与编译" },
  { value: "cs.DS", label: "cs.DS · 数据结构与算法" },
  { value: "cs.RO", label: "cs.RO · 机器人与具身智能" },
  { value: "cs.IR", label: "cs.IR · 信息检索与推荐" },
  { value: "cs.GR", label: "cs.GR · 计算机图形学" },
  { value: "cs.AR", label: "cs.AR · 体系结构" },
];

const cache = new Map();

export async function queryArxiv({ cat = "", q = "", author = "", max = 6 }) {
  const key = JSON.stringify({ cat, q, author, max });
  if (cache.has(key)) return cache.get(key);

  const qs = new URLSearchParams({
    cat,
    q,
    author,
    max: String(max),
  });
  const response = await fetch(`/api/arxiv?${qs.toString()}`);
  const payload = await response.json();
  if (!response.ok || !payload.ok) {
    throw new Error(payload.error || `HTTP ${response.status}`);
  }
  cache.set(key, payload);
  return payload;
}

export function renderArxivEntries(entries = [], { esc }) {
  if (!entries.length) {
    return '<p class="small muted">未检索到匹配的 arXiv 论文，可尝试调整英文关键词或作者姓名拼写。</p>';
  }
  return `<div class="arxiv-list">${entries
    .map((item) => {
      const authors = item.authors.slice(0, 5).join(", ") + (item.authors.length > 5 ? " et al." : "");
      return `<article class="arxiv-card">
        <div class="arxiv-card-meta small muted">
          ${item.primaryCategory ? `<span class="tag-pill">${esc(item.primaryCategory)}</span>` : ""}
          <time>${esc(item.published)}</time>
          <span>${esc(item.id)}</span>
        </div>
        <h4><a href="${esc(item.absUrl)}" target="_blank" rel="noopener noreferrer">${esc(item.title)} ↗</a></h4>
        <p class="small muted">${esc(authors || "未知作者")}</p>
        <details class="arxiv-abstract">
          <summary>展开英文摘要与 PDF</summary>
          <p>${esc(item.summary)}</p>
          <div class="actions">
            <a class="button" href="${esc(item.absUrl)}" target="_blank" rel="noopener noreferrer">arXiv 摘要页 ↗</a>
            ${item.pdfUrl ? `<a class="button btn" href="${esc(item.pdfUrl)}" target="_blank" rel="noopener noreferrer">阅读 PDF ↗</a>` : ""}
          </div>
        </details>
      </article>`;
    })
    .join("")}</div>`;
}

export function renderArxivSearchPanel({
  esc,
  sect,
  id,
  title = "arXiv 论文与导师方向检索",
  note = "支持按细分领域、英文研究关键词或导师英文姓名（如 Kaiming He / Ion Stoica）检索最新预印本与 PDF。",
  defaultCat = "",
  defaultQ = "",
  defaultAuthor = "",
  autoLoad = false,
}) {
  return `<section class="panel arxiv-panel" data-arxiv-widget="${esc(id)}" data-arxiv-autoload="${autoLoad ? "1" : "0"}">
    ${sect(title)}
    ${note ? `<p class="small muted">${esc(note)}</p>` : ""}
    <form class="filters arxiv-form" data-arxiv-form="${esc(id)}">
      <label>学科分类
        <select name="cat">
          ${ARXIV_CATEGORIES.map((c) => `<option value="${esc(c.value)}"${defaultCat === c.value ? " selected" : ""}>${esc(c.label)}</option>`).join("")}
        </select>
      </label>
      <label>研究关键词（英文）
        <input name="q" value="${esc(defaultQ)}" placeholder="如 attention / kv cache / B-tree" autocomplete="off" />
      </label>
      <label>导师 / 作者姓名
        <input name="author" value="${esc(defaultAuthor)}" placeholder="英文拼音或姓名，如 Zhi-Hua Zhou" autocomplete="off" />
      </label>
      <button type="submit" class="btn">检索论文</button>
    </form>
    <div class="arxiv-results" data-arxiv-results="${esc(id)}">
      <p class="small muted">${autoLoad ? "正在拉取该方向近期论文…" : "输入研究关键词或导师姓名后点击「检索论文」。"}</p>
    </div>
  </section>`;
}

export function renderDirectionArxiv({ esc, sect, record }) {
  const mapped = RESEARCH_ARXIV_MAP[record.id] || { cat: "cs.AI", q: "" };
  const primaryCat = mapped.cat.split(",")[0];
  return renderArxivSearchPanel({
    esc,
    sect,
    id: `dir-${record.id}`,
    title: `${record.title} · arXiv 最新论文`,
    note: `已自动关联分类 ${mapped.cat}，可继续输入英文子方向关键词或目标导师姓名精确筛选。`,
    defaultCat: primaryCat,
    defaultQ: mapped.q,
    autoLoad: true,
  });
}

export function bindArxivWidgets(root, { esc }) {
  if (!root) return;

  async function execute(widget) {
    const id = widget.dataset.arxivWidget;
    const form = widget.querySelector(`[data-arxiv-form="${id}"]`);
    const box = widget.querySelector(`[data-arxiv-results="${id}"]`);
    if (!form || !box) return;

    const fd = new FormData(form);
    const cat = String(fd.get("cat") || "").trim();
    const q = String(fd.get("q") || "").trim();
    const author = String(fd.get("author") || "").trim();
    if (!cat && !q && !author) {
      box.innerHTML = '<p class="small muted">请至少选择一个学科分类，或输入关键词/作者姓名。</p>';
      return;
    }

    box.innerHTML = '<p class="small muted">正在从 arXiv 检索最新文献…</p>';
    try {
      const payload = await queryArxiv({ cat, q, author, max: 6 });
      box.innerHTML = renderArxivEntries(payload.entries, { esc });
    } catch (error) {
      box.innerHTML = `<p class="retest-error">${esc(error.message)}（若在本地纯静态预览，部署到 Vercel 后会自动启用 /api/arxiv）。</p>`;
    }
  }

  root.addEventListener("submit", (event) => {
    const form = event.target.closest("[data-arxiv-form]");
    if (!form) return;
    event.preventDefault();
    const widget = form.closest("[data-arxiv-widget]");
    if (widget) execute(widget);
  });

  for (const widget of root.querySelectorAll('[data-arxiv-widget][data-arxiv-autoload="1"]')) {
    execute(widget);
  }
}
