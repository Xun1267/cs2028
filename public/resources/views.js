const RESOURCES_STORAGE_KEY = "cs2028-resources-v1";
const REPO_PATTERN = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/;

function loadUserRepos() {
  try {
    const raw = JSON.parse(localStorage.getItem(RESOURCES_STORAGE_KEY) || "null");
    if (Array.isArray(raw)) return raw.filter((r) => typeof r === "string" && REPO_PATTERN.test(r));
  } catch {
    // Ignore storage issues.
  }
  return [];
}

function saveUserRepos(repos) {
  try {
    localStorage.setItem(RESOURCES_STORAGE_KEY, JSON.stringify(repos));
  } catch {
    // Ignore quota issues.
  }
}

export function createResourcesViews({ esc, heading, sect, empty, notify }) {
  let root;
  let catalog = [];
  let catalogLoaded = false;
  let userRepos = loadUserRepos();
  let metaByRepo = new Map();
  let readmeCache = new Map();
  let openReadmes = new Set();
  let activeCategory = "全部";
  let keyword = "";
  let loadingMeta = false;
  let metaError = "";
  let searchState = { loading: false, error: "", query: "", results: [] };

  async function ensureCatalog() {
    if (catalogLoaded) return;
    const response = await fetch("./resources/catalog.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    catalog = await response.json();
    catalogLoaded = true;
  }

  function allReposList() {
    const curated = catalog.map((item) => item.repo);
    const extra = userRepos.filter((r) => !curated.includes(r));
    return [...curated, ...extra];
  }

  async function refreshMetadata() {
    const list = allReposList();
    if (!list.length) return;
    loadingMeta = true;
    metaError = "";
    paint();
    try {
      const response = await fetch(`/api/github?action=repos&list=${encodeURIComponent(list.join(","))}`);
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || `HTTP ${response.status}`);
      for (const item of data.repos || []) {
        metaByRepo.set(item.fullName, item);
      }
    } catch (error) {
      metaError = `${error.message}（当前展示静态目录信息；部署至 Vercel 后自动同步实时 Star 与更新时间）`;
    } finally {
      loadingMeta = false;
      paint();
    }
  }

  async function toggleReadme(repo) {
    if (openReadmes.has(repo)) {
      openReadmes.delete(repo);
      paint();
      return;
    }
    openReadmes.add(repo);
    if (!readmeCache.has(repo)) {
      readmeCache.set(repo, { loading: true, content: "", error: "" });
      paint();
      try {
        const response = await fetch(`/api/github?action=readme&repo=${encodeURIComponent(repo)}`);
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error(data.error || `HTTP ${response.status}`);
        readmeCache.set(repo, {
          loading: false,
          content: data.content + (data.truncated ? "\n\n……（内容较长，已截断，请前往 GitHub 原仓库查看完整 README）" : ""),
          error: "",
        });
      } catch (error) {
        readmeCache.set(repo, { loading: false, content: "", error: error.message });
      }
    }
    paint();
  }

  function combinedItems() {
    const items = catalog.map((item) => ({
      ...item,
      isCustom: false,
      meta: metaByRepo.get(item.repo) || null,
    }));
    for (const repo of userRepos) {
      if (items.some((i) => i.repo === repo)) continue;
      items.push({
        repo,
        category: "自选收藏仓库",
        title: repo,
        note: "手动添加的 GitHub 开源仓库。",
        isCustom: true,
        meta: metaByRepo.get(repo) || null,
      });
    }
    return items.filter((item) => {
      if (activeCategory !== "全部" && item.category !== activeCategory) return false;
      if (!keyword) return true;
      const hay = `${item.repo} ${item.title} ${item.note} ${item.meta?.description || ""}`.toLowerCase();
      return hay.includes(keyword.toLowerCase());
    });
  }

  function renderRepoCard(item) {
    const m = item.meta;
    const isSaved = userRepos.includes(item.repo);
    const isOpen = openReadmes.has(item.repo);
    const readme = readmeCache.get(item.repo);
    const repoUrl = m?.url || `https://github.com/${item.repo}`;

    return `<article class="panel resource-card">
      <div class="resource-head">
        <div>
          <span class="small muted">${esc(item.category)}</span>
          <h3><a href="${esc(repoUrl)}" target="_blank" rel="noopener noreferrer">${esc(item.title)} ↗</a></h3>
          <p class="small muted mono">${esc(item.repo)}</p>
        </div>
        <div class="actions">
          <button type="button" data-res-readme="${esc(item.repo)}">${isOpen ? "收起 README" : "预览 README"}</button>
          ${
            item.isCustom
              ? `<button type="button" data-res-remove="${esc(item.repo)}">移除</button>`
              : isSaved
                ? `<button type="button" data-res-remove="${esc(item.repo)}">已加入自选</button>`
                : `<button type="button" data-res-add="${esc(item.repo)}">收藏仓库</button>`
          }
        </div>
      </div>
      <p>${esc(m?.description || item.note)}</p>
      ${m?.description && item.note && m.description !== item.note ? `<p class="small muted">${esc(item.note)}</p>` : ""}
      <div class="resource-stats small muted num">
        ${m ? `<span>★ ${m.stars.toLocaleString("zh-CN")}</span><span>Fork ${m.forks.toLocaleString("zh-CN")}</span><span>最近更新 ${m.pushedAt || m.updatedAt || "—"}</span>${m.language ? `<span>${esc(m.language)}</span>` : ""}` : "<span>等待同步实时统计…</span>"}
      </div>
      ${
        isOpen
          ? `<div class="resource-readme">${
              readme?.loading
                ? '<p class="small muted">正在拉取 README 文档…</p>'
                : readme?.error
                  ? `<p class="retest-error">${esc(readme.error)}</p>`
                  : `<pre class="resource-readme-pre">${esc(readme?.content || "")}</pre>`
            }</div>`
          : ""
      }
    </article>`;
  }

  function renderSearchPanel() {
    return `<section class="panel">
      ${sect("GitHub 开源资料实时检索 / 手动添加仓库")}
      <div class="resource-tools">
        <form class="filters" id="resSearchForm">
          <label>搜索 GitHub 开源仓库
            <input name="q" value="${esc(searchState.query)}" placeholder="如：408 真题 / 计算机复试 / 某校机试" autocomplete="off" />
          </label>
          <button type="submit" class="btn">搜索仓库</button>
        </form>
        <form class="filters" id="resCustomForm">
          <label>手动添加（owner/repo）
            <input name="repo" placeholder="例如：krahets/hello-algo" autocomplete="off" />
          </label>
          <button type="submit">添加到资料库</button>
        </form>
      </div>
      ${
        searchState.loading
          ? '<p class="small muted">正在搜索 GitHub 仓库…</p>'
          : searchState.error
            ? `<p class="retest-error">${esc(searchState.error)}</p>`
            : searchState.results.length
              ? `<div class="resource-search-results">${searchState.results
                  .map(
                    (r) => `<div class="resource-search-row">
                      <div>
                        <a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer"><strong>${esc(r.fullName)}</strong> ↗</a>
                        <p class="small muted">${esc(r.description || "无简介")} · ★ ${r.stars.toLocaleString("zh-CN")} · 更新于 ${r.pushedAt || "—"}</p>
                      </div>
                      <button type="button" data-res-add="${esc(r.fullName)}">${userRepos.includes(r.fullName) ? "已收藏" : "加入资料库"}</button>
                    </div>`,
                  )
                  .join("")}</div>`
              : ""
      }
    </section>`;
  }

  function paint() {
    if (!root) return;
    const categories = ["全部", ...new Set(catalog.map((i) => i.category)), ...(userRepos.length ? ["自选收藏仓库"] : [])];
    const items = combinedItems();

    root.innerHTML =
      heading("开源资料库", "通过 GitHub REST API 自动同步 408 复习笔记、历年真题与复试机试开源项目动态。") +
      `<section class="panel">
        <div class="actions" role="tablist" aria-label="资料分类">
          ${categories
            .map(
              (c) =>
                `<button type="button" class="${activeCategory === c ? "btn" : ""}" data-res-cat="${esc(c)}">${esc(c)}</button>`,
            )
            .join("")}
        </div>
        <div class="filters resource-filter-bar">
          <label>关键词过滤
            <input id="resKeyword" value="${esc(keyword)}" placeholder="筛选仓库名称或说明…" autocomplete="off" />
          </label>
          <button type="button" id="resRefreshMeta" ${loadingMeta ? "disabled" : ""}>${loadingMeta ? "同步中…" : "刷新 GitHub 状态"}</button>
        </div>
        ${metaError ? `<p class="small muted">${esc(metaError)}</p>` : ""}
      </section>` +
      (items.length ? items.map(renderRepoCard).join("") : empty("当前分类或关键词下没有仓库。")) +
      renderSearchPanel();

    bind();
  }

  function bind() {
    if (!root) return;
    const kw = root.querySelector("#resKeyword");
    if (kw) {
      kw.oninput = (e) => {
        keyword = e.target.value;
        paint();
        const nextKw = root.querySelector("#resKeyword");
        if (nextKw) {
          nextKw.focus();
          nextKw.setSelectionRange(keyword.length, keyword.length);
        }
      };
    }

    const refreshBtn = root.querySelector("#resRefreshMeta");
    if (refreshBtn) refreshBtn.onclick = refreshMetadata;

    const searchForm = root.querySelector("#resSearchForm");
    if (searchForm) {
      searchForm.onsubmit = async (e) => {
        e.preventDefault();
        const q = String(new FormData(searchForm).get("q") || "").trim();
        if (!q) return;
        searchState = { loading: true, error: "", query: q, results: [] };
        paint();
        try {
          const response = await fetch(`/api/github?action=search&q=${encodeURIComponent(q)}`);
          const data = await response.json();
          if (!response.ok || !data.ok) throw new Error(data.error || `HTTP ${response.status}`);
          searchState = { loading: false, error: "", query: q, results: data.repos || [] };
        } catch (error) {
          searchState = { loading: false, error: error.message, query: q, results: [] };
        }
        paint();
      };
    }

    const customForm = root.querySelector("#resCustomForm");
    if (customForm) {
      customForm.onsubmit = (e) => {
        e.preventDefault();
        const repo = String(new FormData(customForm).get("repo") || "").trim();
        if (!REPO_PATTERN.test(repo)) {
          notify("仓库格式应为 owner/repo，例如 krahets/hello-algo");
          return;
        }
        if (!userRepos.includes(repo)) {
          userRepos = [repo, ...userRepos];
          saveUserRepos(userRepos);
        }
        notify(`已加入资料库：${repo}`);
        refreshMetadata();
      };
    }

    root.onclick = (e) => {
      const catBtn = e.target.closest("[data-res-cat]");
      if (catBtn) {
        activeCategory = catBtn.dataset.resCat;
        paint();
        return;
      }
      const readmeBtn = e.target.closest("[data-res-readme]");
      if (readmeBtn) {
        toggleReadme(readmeBtn.dataset.resReadme);
        return;
      }
      const addBtn = e.target.closest("[data-res-add]");
      if (addBtn) {
        const repo = addBtn.dataset.resAdd;
        if (!userRepos.includes(repo)) {
          userRepos = [repo, ...userRepos];
          saveUserRepos(userRepos);
          notify(`已收藏仓库：${repo}`);
          refreshMetadata();
        }
        return;
      }
      const removeBtn = e.target.closest("[data-res-remove]");
      if (removeBtn) {
        const repo = removeBtn.dataset.resRemove;
        userRepos = userRepos.filter((r) => r !== repo);
        saveUserRepos(userRepos);
        notify(`已移除：${repo}`);
        paint();
      }
    };
  }

  async function mount(container) {
    root = container;
    if (!catalogLoaded) {
      root.innerHTML = heading("开源资料库") + '<p class="muted">正在读取资料目录…</p>';
      try {
        await ensureCatalog();
      } catch (error) {
        root.innerHTML = heading("开源资料库") + `<p class="retest-error">目录加载失败：${esc(error.message)}</p>`;
        return;
      }
    }
    paint();
    if (!metaByRepo.size) refreshMetadata();
  }

  return { mount };
}
