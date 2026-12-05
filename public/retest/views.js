import {
  RATING_BANDS,
  RETEST_TAGS,
  STATUS_LABELS,
  deleteRetestRecord,
  loadRetestData,
  recordStats,
  saveRetestData,
  todayBeijing,
  upsertRetestRecord,
} from "./model.mjs";

const decimal = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 });

export function createRetestViews({ esc, heading, sect, table, empty, notify, openSandbox }) {
  let root;
  let state = loadRetestData();
  let filters = { tag: "", band: "core", q: "" };
  let problemsState = { loading: false, error: "", daily: null, problems: [], total: 0 };
  let userState = { loading: false, error: "", payload: null };
  let loadedOnce = false;

  function renderTagPills(tags = []) {
    if (!tags.length) return '<span class="small muted">—</span>';
    return tags
      .slice(0, 4)
      .map((t) => `<span class="tag-pill">${esc(t)}</span>`)
      .join("");
  }

  function renderDailyCard() {
    if (problemsState.loading && !problemsState.daily) {
      return `<section class="panel">${sect("今日机试一题")}<p class="muted">正在从 Codeforces 题库拉取题目…</p></section>`;
    }
    if (!problemsState.daily) {
      return `<section class="panel">${sect("今日机试一题")}${
        problemsState.error
          ? `<p class="retest-error">${esc(problemsState.error)}</p><button type="button" data-retest-action="reload-problems">重新拉取</button>`
          : empty("暂无可用题目")
      }</section>`;
    }
    const p = problemsState.daily;
    return `<section class="panel retest-daily">
      ${sect(`今日机试一题 · ${p.date || todayBeijing()}`)}
      <div class="retest-daily-head">
        <div>
          <h3><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.id)} · ${esc(p.name)} ↗</a></h3>
          <p class="small muted">难度分 ${esc(p.rating ?? "未定")} · 已通过 ${esc(p.solvedCount.toLocaleString("zh-CN"))} 人</p>
        </div>
        <div class="actions">
          <button type="button" class="btn" data-retest-sandbox="${esc(p.id)}">在代码沙盒打开</button>
          <button type="button" data-retest-log="${esc(p.id)}">记入机试记录</button>
        </div>
      </div>
      <div class="tag-list">${renderTagPills(p.tags)}</div>
    </section>`;
  }

  function problemPoolMap() {
    const map = new Map();
    if (problemsState.daily) map.set(problemsState.daily.id, problemsState.daily);
    for (const p of problemsState.problems) map.set(p.id, p);
    return map;
  }

  function renderProblemsPanel() {
    const rows = problemsState.problems;
    const listHtml = problemsState.loading
      ? `<p class="muted">正在加载 Codeforces 题库…</p>`
      : problemsState.error
        ? `<p class="retest-error">${esc(problemsState.error)}</p><button type="button" data-retest-action="reload-problems">重试加载</button>`
        : !rows.length
          ? empty("当前筛选条件下没有匹配题目，可放宽难度或切换标签。")
          : table(
              ["题号与名称", "难度", "算法标签", "通过人数", "操作"],
              rows.map((p) => [
                `<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer"><strong>${esc(p.id)}</strong> ${esc(p.name)} ↗</a>`,
                `<span class="num">${esc(p.rating ?? "—")}</span>`,
                `<div class="tag-list">${renderTagPills(p.tags)}</div>`,
                `<span class="num">${esc(p.solvedCount.toLocaleString("zh-CN"))}</span>`,
                `<div class="retest-row-actions">
                  <button type="button" data-retest-sandbox="${esc(p.id)}">沙盒</button>
                  <button type="button" data-retest-log="${esc(p.id)}">打卡</button>
                </div>`,
              ]),
              "retest-table",
            );

    return `<section class="panel">
      ${sect("Codeforces 复试算法题库" + (problemsState.total ? ` · 匹配 ${problemsState.total} 题` : ""))}
      <form class="filters retest-filters" id="retestFilterForm">
        <label>算法标签
          <select name="tag">
            ${RETEST_TAGS.map((t) => `<option value="${esc(t.value)}"${filters.tag === t.value ? " selected" : ""}>${esc(t.label)}</option>`).join("")}
          </select>
        </label>
        <label>难度区间
          <select name="band">
            ${RATING_BANDS.map((b) => `<option value="${esc(b.value)}"${filters.band === b.value ? " selected" : ""}>${esc(b.label)}</option>`).join("")}
          </select>
        </label>
        <label>关键词
          <input name="q" value="${esc(filters.q)}" placeholder="题号或英文题名" autocomplete="off" />
        </label>
        <button type="submit" class="btn">筛选题库</button>
      </form>
      ${listHtml}
    </section>`;
  }

  function renderUserPanel() {
    let body = "";
    if (userState.loading) {
      body = `<p class="muted">正在查询 ${esc(state.handle)} 的提交记录…</p>`;
    } else if (userState.error) {
      body = `<p class="retest-error">${esc(userState.error)}</p>`;
    } else if (userState.payload) {
      const { user, stats, recent } = userState.payload;
      body = `
        <dl class="prep-metrics">
          <div><dt>当前 Rating</dt><dd class="num">${esc(user.rating ?? "未定级")}</dd></div>
          <div><dt>历史最高</dt><dd class="num">${esc(user.maxRating ?? "—")}</dd></div>
          <div><dt>近 ${stats.sampledSubmissions} 次 AC 率</dt><dd class="num">${decimal.format(stats.acRate * 100)}%</dd></div>
          <div><dt>样本独立 AC 题数</dt><dd class="num">${esc(stats.uniqueSolved)} 题</dd></div>
        </dl>
        ${
          stats.topTags.length
            ? `<div class="retest-subblock"><h4>近期 AC 标签分布</h4><div class="tag-list">${stats.topTags
                .map((t) => `<span class="tag-pill">${esc(t.tag)} × ${t.count}</span>`)
                .join("")}</div></div>`
            : ""
        }
        ${
          recent.length
            ? `<div class="retest-subblock"><h4>最近提交记录</h4>${table(
                ["题目", "结果", "语言", "提交时间"],
                recent.map((s) => [
                  s.url
                    ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.contestId)}${esc(s.index)} ${esc(s.name)} ↗</a>`
                    : esc(s.name),
                  `<span class="retest-verdict ${s.verdict === "OK" ? "is-ac" : "is-fail"}">${esc(s.verdict)}</span>`,
                  esc(s.language || "—"),
                  `<time>${new Date(s.timeSeconds * 1000).toISOString().slice(0, 10)}</time>`,
                ]),
              )}</div>`
            : ""
        }
      `;
    } else {
      body = empty("输入 Codeforces 用户名（Handle）即可同步个人 Rating、通过率与近期提交统计。");
    }

    return `<section class="panel">
      ${sect("Codeforces 个人刷题统计")}
      <form class="filters retest-handle-form" id="retestHandleForm">
        <label>Codeforces Handle
          <input name="handle" value="${esc(state.handle)}" placeholder="例如 tourist 或个人账号" autocomplete="off" />
        </label>
        <button type="submit" class="btn">同步统计</button>
      </form>
      ${body}
    </section>`;
  }

  function renderRecordsPanel() {
    const stats = recordStats(state.records);
    return `<section class="panel">
      ${sect("本地机试记录与打卡（与「备考记录」同步）")}
      <dl class="prep-metrics">
        <div><dt>累计记录</dt><dd class="num">${stats.total} 题</dd></div>
        <div><dt>已通过 (AC)</dt><dd class="num">${stats.acCount} 题</dd></div>
        <div><dt>通过率</dt><dd class="num">${stats.total ? decimal.format(stats.acRate * 100) : 0}%</dd></div>
        <div><dt>累计练习时长</dt><dd class="num">${stats.totalMinutes} 分钟</dd></div>
      </dl>
      <form class="filters retest-record-form" id="retestRecordForm">
        <label>题目名称 *
          <input name="title" required placeholder="如：CF1900A / PAT 甲级 1001 / 二叉树层序" />
        </label>
        <label>来源平台
          <input name="source" value="Codeforces" placeholder="Codeforces / 洛谷 / 牛客 / 机试真题" />
        </label>
        <label>状态
          <select name="status">
            <option value="ac">已通过 (AC)</option>
            <option value="wip">补题中</option>
            <option value="review">待复盘</option>
          </select>
        </label>
        <label>耗时（分钟）
          <input name="durationMin" type="number" min="0" max="600" placeholder="30" />
        </label>
        <label>原题链接（可选）
          <input name="url" type="url" placeholder="https://..." />
        </label>
        <label>复盘笔记
          <input name="note" placeholder="思路关键点、边界或坑点" />
        </label>
        <button type="submit" class="btn">新增记录</button>
      </form>
      ${
        stats.ordered.length
          ? table(
              ["日期", "题目", "来源", "状态", "耗时", "复盘笔记", "操作"],
              stats.ordered.map((r) => [
                `<time>${esc(r.date || "—")}</time>`,
                r.url
                  ? `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.title)} ↗</a>`
                  : esc(r.title),
                esc(r.source || "—"),
                `<select class="retest-status-select" data-retest-status="${esc(r.id)}" aria-label="修改状态">
                  ${Object.entries(STATUS_LABELS)
                    .map(([val, text]) => `<option value="${val}"${r.status === val ? " selected" : ""}>${text}</option>`)
                    .join("")}
                </select>`,
                `<span class="num">${r.durationMin != null ? `${r.durationMin}m` : "—"}</span>`,
                esc(r.note || "—"),
                `<button type="button" data-retest-delete="${esc(r.id)}">删除</button>`,
              ]),
              "retest-records-table",
            )
          : empty("暂无本地机试打卡记录。可从上方题库点击「打卡」快速记入，或直接手动新增。")
      }
    </section>`;
  }

  function paint() {
    if (!root) return;
    root.innerHTML =
      heading("复试机试", "基于 Codeforces 公开题库与个人机试打卡记录，联动代码沙盒演练。") +
      renderDailyCard() +
      renderProblemsPanel() +
      renderUserPanel() +
      renderRecordsPanel();
    bind();
  }

  async function loadProblems() {
    const band = RATING_BANDS.find((b) => b.value === filters.band) || RATING_BANDS[0];
    problemsState = { ...problemsState, loading: true, error: "" };
    paint();
    try {
      const qs = new URLSearchParams({
        action: "problems",
        tag: filters.tag,
        minRating: String(band.min),
        maxRating: String(band.max),
        q: filters.q,
        limit: "24",
      });
      const response = await fetch(`/api/codeforces?${qs.toString()}`);
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || `HTTP ${response.status}`);
      problemsState = {
        loading: false,
        error: "",
        daily: data.daily || null,
        problems: data.problems || [],
        total: data.total || 0,
      };
    } catch (error) {
      problemsState = {
        ...problemsState,
        loading: false,
        error: `题库加载失败：${error.message}（若在本地纯静态预览，部署到 Vercel 后会自动启用 /api/codeforces）。`,
      };
    }
    paint();
  }

  async function loadUser(handle) {
    const clean = handle.trim();
    if (!clean) return;
    userState = { loading: true, error: "", payload: null };
    paint();
    try {
      const response = await fetch(`/api/codeforces?action=user&handle=${encodeURIComponent(clean)}`);
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || `HTTP ${response.status}`);
      userState = { loading: false, error: "", payload: data };
    } catch (error) {
      userState = { loading: false, error: error.message, payload: null };
    }
    paint();
  }

  function bind() {
    if (!root) return;
    const filterForm = root.querySelector("#retestFilterForm");
    if (filterForm) {
      filterForm.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(filterForm);
        filters = {
          tag: String(fd.get("tag") || ""),
          band: String(fd.get("band") || "all"),
          q: String(fd.get("q") || "").trim(),
        };
        loadProblems();
      };
    }

    const handleForm = root.querySelector("#retestHandleForm");
    if (handleForm) {
      handleForm.onsubmit = (e) => {
        e.preventDefault();
        const handle = String(new FormData(handleForm).get("handle") || "").trim();
        if (!handle) {
          notify("请输入 Codeforces Handle");
          return;
        }
        state = saveRetestData({ ...state, handle });
        loadUser(handle);
      };
    }

    const recordForm = root.querySelector("#retestRecordForm");
    if (recordForm) {
      recordForm.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(recordForm);
        try {
          state = saveRetestData(
            upsertRetestRecord(state, {
              title: fd.get("title"),
              source: fd.get("source"),
              status: fd.get("status"),
              durationMin: fd.get("durationMin") ? Number(fd.get("durationMin")) : null,
              url: fd.get("url"),
              note: fd.get("note"),
            }),
          );
          notify("已新增机试记录");
          paint();
        } catch (err) {
          notify(err.message);
        }
      };
    }

    root.onclick = (e) => {
      const reloadBtn = e.target.closest('[data-retest-action="reload-problems"]');
      if (reloadBtn) {
        loadProblems();
        return;
      }
      const sandboxBtn = e.target.closest("[data-retest-sandbox]");
      if (sandboxBtn) {
        const problem = problemPoolMap().get(sandboxBtn.dataset.retestSandbox);
        if (problem && openSandbox) openSandbox(problem);
        return;
      }
      const logBtn = e.target.closest("[data-retest-log]");
      if (logBtn) {
        const problem = problemPoolMap().get(logBtn.dataset.retestLog);
        if (!problem) return;
        state = saveRetestData(
          upsertRetestRecord(state, {
            problemId: `cf-${problem.id}`,
            title: `${problem.id} ${problem.name}`,
            url: problem.url,
            source: "Codeforces",
            status: "ac",
            rating: problem.rating,
            tags: problem.tags,
          }),
        );
        notify(`已记入机试记录：${problem.id} ${problem.name}`);
        paint();
        return;
      }
      const delBtn = e.target.closest("[data-retest-delete]");
      if (delBtn) {
        state = saveRetestData(deleteRetestRecord(state, delBtn.dataset.retestDelete));
        notify("已删除该条机试记录");
        paint();
      }
    };

    root.onchange = (e) => {
      const sel = e.target.closest("[data-retest-status]");
      if (!sel) return;
      const target = state.records.find((r) => r.id === sel.dataset.retestStatus);
      if (!target) return;
      state = saveRetestData(upsertRetestRecord(state, { ...target, status: sel.value }));
      notify(`已更新状态为「${STATUS_LABELS[sel.value]}」`);
      paint();
    };
  }

  function mount(container) {
    root = container;
    state = loadRetestData();
    paint();
    if (!loadedOnce) {
      loadedOnce = true;
      loadProblems();
      if (state.handle) loadUser(state.handle);
    }
  }

  return { mount };
}
