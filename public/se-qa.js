const SE_CACHE_PREFIX = "cs2028-se-v1:";

export const KNOWLEDGE_PRESETS = {
  "k-408-overview": {
    site: "cs",
    chips: ["time complexity", "P vs NP", "amortized analysis", "operating system kernel"],
  },
  "k-408-ds": {
    site: "cs",
    chips: ["AVL tree rotation", "B+ tree", "dijkstra negative", "quicksort complexity", "KMP algorithm"],
  },
  "k-408-co": {
    site: "cs",
    chips: ["cache coherence", "instruction pipelining", "IEEE 754 floating point", "branch prediction"],
  },
  "k-408-os": {
    site: "cs",
    chips: ["virtual memory page fault", "deadlock banker", "semaphore mutex", "CPU scheduling"],
  },
  "k-408-cn": {
    site: "cs",
    chips: ["TCP congestion control", "sliding window", "ARP protocol", "subnetting CIDR"],
  },
};

function decodeHtml(text) {
  const el = document.createElement("textarea");
  el.innerHTML = String(text || "");
  return el.value;
}

export async function searchStackExchange({ query, site = "cs", pagesize = 6 }) {
  const clean = String(query || "").trim();
  if (!clean) return [];
  const safeSite = site === "stackoverflow" ? "stackoverflow" : "cs";
  const cacheKey = `${SE_CACHE_PREFIX}${safeSite}:${clean.toLowerCase()}`;

  try {
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) return JSON.parse(cached);
  } catch {
    // Ignore sessionStorage errors.
  }

  const params = new URLSearchParams({
    order: "desc",
    sort: "votes",
    accepted: "True",
    q: clean,
    site: safeSite,
    pagesize: String(pagesize),
  });
  const response = await fetch(`https://api.stackexchange.com/2.3/search/advanced?${params.toString()}`);
  if (!response.ok) {
    throw new Error(`Stack Exchange HTTP ${response.status}`);
  }
  const payload = await response.json();
  if (payload.error_message) {
    throw new Error(payload.error_message);
  }
  const items = (payload.items || []).map((item) => ({
    id: item.question_id,
    title: decodeHtml(item.title),
    link: item.link,
    score: item.score ?? 0,
    answerCount: item.answer_count ?? 0,
    tags: (item.tags || []).slice(0, 4),
    isAnswered: Boolean(item.is_answered),
  }));

  try {
    sessionStorage.setItem(cacheKey, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors.
  }
  return items;
}

export function renderSeWidget({
  esc,
  id,
  title = "Stack Exchange 底层概念与问答检索",
  defaultSite = "cs",
  chips = [],
  placeholder = "输入英文概念或报错关键词，如 virtual memory / segmentation fault",
}) {
  const chipHtml = chips.length
    ? `<div class="se-chips">${chips
        .map(
          (chip) =>
            `<button type="button" class="se-chip" data-se-chip="${esc(chip)}" data-se-target="${esc(id)}">${esc(chip)}</button>`,
        )
        .join("")}</div>`
    : "";

  return `<section class="se-widget" data-se-widget="${esc(id)}">
    <div class="se-head">
      <strong>${esc(title)}</strong>
      <span class="small muted">直连 Stack Exchange API（免 Key · 支持跨域）</span>
    </div>
    <form class="filters se-form" data-se-form="${esc(id)}">
      <label>社区
        <select name="site">
          <option value="cs"${defaultSite === "cs" ? " selected" : ""}>CS Theory (理论/408概念)</option>
          <option value="stackoverflow"${defaultSite === "stackoverflow" ? " selected" : ""}>Stack Overflow (C/C++/报错)</option>
        </select>
      </label>
      <label>英文检索词
        <input name="q" placeholder="${esc(placeholder)}" autocomplete="off" />
      </label>
      <button type="submit">检索原解</button>
    </form>
    ${chipHtml}
    <div class="se-results" data-se-results="${esc(id)}">
      <p class="small muted">点击上方高频考点词或输入英文关键词即可加载高赞英文原解。</p>
    </div>
  </section>`;
}

export function bindSeWidgets(root, { esc }) {
  if (!root) return;

  async function runQuery(widget, query, siteOverride) {
    const id = widget.dataset.seWidget;
    const form = widget.querySelector(`[data-se-form="${id}"]`);
    const resultsBox = widget.querySelector(`[data-se-results="${id}"]`);
    const input = form?.querySelector('input[name="q"]');
    const siteSelect = form?.querySelector('select[name="site"]');
    const site = siteOverride || siteSelect?.value || "cs";
    if (input && query) input.value = query;
    const term = (query ?? input?.value ?? "").trim();
    if (!term) return;

    resultsBox.innerHTML = '<p class="small muted">正在查询 Stack Exchange 高赞问答…</p>';
    try {
      const items = await searchStackExchange({ query: term, site });
      if (!items.length) {
        resultsBox.innerHTML = '<p class="small muted">未检索到带采纳答案的问题，可尝试精简英文关键词。</p>';
        return;
      }
      resultsBox.innerHTML = `<ul class="se-list">${items
        .map(
          (item) => `<li>
            <a href="${esc(item.link)}" target="_blank" rel="noopener noreferrer">${esc(item.title)} ↗</a>
            <span class="small muted num">${item.score} 赞 · ${item.answerCount} 回答${item.tags.length ? " · " + esc(item.tags.join(", ")) : ""}</span>
          </li>`,
        )
        .join("")}</ul>`;
    } catch (error) {
      resultsBox.innerHTML = `<p class="retest-error">检索失败：${esc(error.message)}</p>`;
    }
  }

  root.addEventListener("submit", (event) => {
    const form = event.target.closest("[data-se-form]");
    if (!form) return;
    event.preventDefault();
    const widget = form.closest("[data-se-widget]");
    if (widget) runQuery(widget);
  });

  root.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-se-chip]");
    if (!chip) return;
    const widget = chip.closest("[data-se-widget]");
    if (widget) runQuery(widget, chip.dataset.seChip);
  });
}
