import { bindSeWidgets, renderSeWidget } from "../se-qa.js";
import { loadRetestData, saveRetestData, upsertRetestRecord } from "../retest/model.mjs";

const SANDBOX_STORAGE_KEY = "cs2028-sandbox-v1";

export const COMPILERS = [
  { id: "g++-15", label: "C++17 (GCC 15)", ext: "cpp" },
  { id: "g++-15-cpp20", label: "C++20 (GCC 15)", ext: "cpp" },
  { id: "gcc-15", label: "C (GCC 15)", ext: "c" },
  { id: "python-3.14", label: "Python 3.14", ext: "py" },
];

export const CODE_TEMPLATES = [
  {
    id: "cpp-io",
    title: "C++ · 复试机试快读模板",
    compiler: "g++-15",
    code: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    if (!(cin >> n)) return 0;
    vector<int> a(n);
    for (int &x : a) cin >> x;
    sort(a.begin(), a.end());

    for (int i = 0; i < n; ++i) {
        if (i) cout << ' ';
        cout << a[i];
    }
    cout << '\\n';
    return 0;
}
`,
    input: "5\n4 1 5 2 3\n",
    expected: "1 2 3 4 5\n",
  },
  {
    id: "c-linked-list",
    title: "C / 408 · 单链表原地逆置",
    compiler: "gcc-15",
    code: `#include <stdio.h>
#include <stdlib.h>

typedef struct LNode {
    int data;
    struct LNode *next;
} LNode;

LNode* reverseList(LNode *head) {
    LNode *prev = NULL, *curr = head;
    while (curr != NULL) {
        LNode *next = curr->next;
        curr->next = prev;
        prev = curr;
        curr = next;
    }
    return prev;
}

int main(void) {
    int n, x;
    if (scanf("%d", &n) != 1) return 0;
    LNode *head = NULL, *tail = NULL;
    for (int i = 0; i < n; ++i) {
        scanf("%d", &x);
        LNode *node = (LNode*)malloc(sizeof(LNode));
        node->data = x;
        node->next = NULL;
        if (!head) head = tail = node;
        else { tail->next = node; tail = node; }
    }
    head = reverseList(head);
    for (LNode *p = head; p != NULL; p = p->next) {
        printf("%d%s", p->data, p->next ? " " : "\\n");
    }
    return 0;
}
`,
    input: "5\n10 20 30 40 50\n",
    expected: "50 40 30 20 10\n",
  },
  {
    id: "cpp-tree",
    title: "C++ / 408 · 二叉树先序与层序遍历",
    compiler: "g++-15",
    code: `#include <bits/stdc++.h>
using namespace std;

struct TreeNode {
    int val;
    TreeNode *left = nullptr, *right = nullptr;
    TreeNode(int v) : val(v) {}
};

// 按层序数组构建二叉树，-1 表示空节点
TreeNode* build(const vector<int>& a) {
    if (a.empty() || a[0] == -1) return nullptr;
    auto *root = new TreeNode(a[0]);
    queue<TreeNode*> q;
    q.push(root);
    size_t i = 1;
    while (!q.empty() && i < a.size()) {
        auto *cur = q.front(); q.pop();
        if (i < a.size() && a[i] != -1) {
            cur->left = new TreeNode(a[i]);
            q.push(cur->left);
        }
        ++i;
        if (i < a.size() && a[i] != -1) {
            cur->right = new TreeNode(a[i]);
            q.push(cur->right);
        }
        ++i;
    }
    return root;
}

void preorder(TreeNode *u) {
    if (!u) return;
    cout << u->val << ' ';
    preorder(u->left);
    preorder(u->right);
}

int main() {
    int x;
    vector<int> a;
    while (cin >> x) a.push_back(x);
    TreeNode *root = build(a);
    preorder(root);
    cout << '\\n';
    return 0;
}
`,
    input: "1 2 3 -1 4 5 6\n",
    expected: "1 2 4 3 5 6 \n",
  },
  {
    id: "cpp-dijkstra",
    title: "C++ / 408 · Dijkstra 最短路",
    compiler: "g++-15",
    code: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n, m, s;
    if (!(cin >> n >> m >> s)) return 0;
    vector<vector<pair<int, int>>> g(n + 1);
    for (int i = 0; i < m; ++i) {
        int u, v, w;
        cin >> u >> v >> w;
        g[u].push_back({v, w});
    }

    const long long INF = 1e18;
    vector<long long> dist(n + 1, INF);
    priority_queue<pair<long long, int>, vector<pair<long long, int>>, greater<>> pq;
    dist[s] = 0;
    pq.push({0, s});

    while (!pq.empty()) {
        auto [d, u] = pq.top(); pq.pop();
        if (d > dist[u]) continue;
        for (auto [v, w] : g[u]) {
            if (dist[u] + w < dist[v]) {
                dist[v] = dist[u] + w;
                pq.push({dist[v], v});
            }
        }
    }

    for (int i = 1; i <= n; ++i) {
        cout << (dist[i] == INF ? -1 : dist[i]) << (i == n ? '\\n' : ' ');
    }
    return 0;
}
`,
    input: "4 5 1\n1 2 2\n1 3 5\n2 3 1\n2 4 6\n3 4 2\n",
    expected: "0 2 3 5\n",
  },
  {
    id: "cpp-mergesort",
    title: "C++ / 408 · 归并排序与逆序对计数",
    compiler: "g++-15",
    code: `#include <bits/stdc++.h>
using namespace std;

long long mergeCount(vector<int>& a, int l, int r, vector<int>& tmp) {
    if (l >= r) return 0;
    int mid = l + (r - l) / 2;
    long long ans = mergeCount(a, l, mid, tmp) + mergeCount(a, mid + 1, r, tmp);
    int i = l, j = mid + 1, k = l;
    while (i <= mid && j <= r) {
        if (a[i] <= a[j]) tmp[k++] = a[i++];
        else {
            ans += (mid - i + 1);
            tmp[k++] = a[j++];
        }
    }
    while (i <= mid) tmp[k++] = a[i++];
    while (j <= r) tmp[k++] = a[j++];
    for (int p = l; p <= r; ++p) a[p] = tmp[p];
    return ans;
}

int main() {
    int n;
    if (!(cin >> n)) return 0;
    vector<int> a(n), tmp(n);
    for (int &x : a) cin >> x;
    cout << "inversions=" << mergeCount(a, 0, n - 1, tmp) << '\\n';
    return 0;
}
`,
    input: "5\n5 4 3 2 1\n",
    expected: "inversions=10\n",
  },
  {
    id: "py-dp",
    title: "Python · 背包 / DP 快速验算",
    compiler: "python-3.14",
    code: `import sys

data = list(map(int, sys.stdin.read().split()))
if data:
    n, cap = data[0], data[1]
    dp = [0] * (cap + 1)
    idx = 2
    for _ in range(n):
        w, v = data[idx], data[idx + 1]
        idx += 2
        for c in range(cap, w - 1, -1):
            dp[c] = max(dp[c], dp[c - w] + v)
    print(dp[cap])
`,
    input: "3 4\n1 15\n3 20\n4 30\n",
    expected: "35\n",
  },
];

function loadSavedDraft() {
  try {
    const raw = JSON.parse(localStorage.getItem(SANDBOX_STORAGE_KEY) || "null");
    if (raw && typeof raw === "object") {
      return {
        compiler: raw.compiler || CODE_TEMPLATES[0].compiler,
        templateId: raw.templateId || CODE_TEMPLATES[0].id,
        code: typeof raw.code === "string" ? raw.code : CODE_TEMPLATES[0].code,
        input: typeof raw.input === "string" ? raw.input : CODE_TEMPLATES[0].input,
        expected: typeof raw.expected === "string" ? raw.expected : CODE_TEMPLATES[0].expected,
        history: Array.isArray(raw.history) ? raw.history.slice(0, 5) : [],
      };
    }
  } catch {
    // Ignore storage issues.
  }
  return {
    compiler: CODE_TEMPLATES[0].compiler,
    templateId: CODE_TEMPLATES[0].id,
    code: CODE_TEMPLATES[0].code,
    input: CODE_TEMPLATES[0].input,
    expected: CODE_TEMPLATES[0].expected,
    history: [],
  };
}

function saveDraft(draft) {
  try {
    localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore quota errors.
  }
}

export function createSandboxViews({ esc, heading, sect, notify }) {
  let root;
  let draft = loadSavedDraft();
  let activeProblem = null;
  let running = false;
  let result = null;
  let showExpected = false;

  function setProblem(problem) {
    activeProblem = problem;
    if (problem) {
      draft = {
        ...draft,
        compiler: "g++-15",
        code:
          `// Problem: ${problem.id} ${problem.name}\n` +
          `// Link: ${problem.url}\n` +
          CODE_TEMPLATES[0].code,
        input: "",
        expected: "",
      };
      saveDraft(draft);
    }
  }

  function judgeBanner() {
    if (!result || !result.ok || !showExpected || !draft.expected.trim()) return "";
    const norm = (s) => String(s || "").replace(/\r\n/g, "\n").trimEnd();
    const matched = norm(result.output) === norm(draft.expected);
    return `<div class="sandbox-judge ${matched ? "is-ac" : "is-wa"}">
      ${matched ? "样例通过：实际输出与期望输出一致 (AC)" : "输出不一致 (WA)：请检查空格、换行或边界条件"}
    </div>`;
  }

  function renderOutput() {
    if (running) {
      return `<div class="sandbox-output-body"><p class="muted">正在提交至 OnlineCompiler 沙盒运行…</p></div>`;
    }
    if (!result) {
      return `<div class="sandbox-output-body"><p class="small muted">点击「运行代码」（或按 Ctrl/Cmd + Enter）查看编译与运行输出。</p></div>`;
    }
    if (!result.ok) {
      const setupNote = result.configured === false
        ? `<p class="small">配置方法：前往 <a href="https://api.onlinecompiler.io/compilers/api-keys" target="_blank" rel="noopener noreferrer">OnlineCompiler.io ↗</a> 免费领 Key，在 Vercel 项目 Settings → Environment Variables 中新增 <code>ONLINECOMPILER_API_KEY</code> 后重新部署即可。</p>`
        : "";
      return `<div class="sandbox-output-body">
        <p class="retest-error">${esc(result.error)}</p>
        ${setupNote}
      </div>`;
    }
    const meta = [
      `退出码 ${result.exitCode}`,
      result.time != null ? `耗时 ${result.time}s` : "",
      result.memory != null ? `内存 ${result.memory}` : "",
    ]
      .filter(Boolean)
      .join(" · ");

    return `<div class="sandbox-output-body">
      <div class="sandbox-meta small muted num">${esc(meta)}</div>
      ${judgeBanner()}
      ${result.output ? `<pre class="sandbox-pre">${esc(result.output)}</pre>` : '<p class="small muted">（标准输出为空）</p>'}
      ${result.error ? `<div class="sandbox-stderr"><strong>编译/错误输出</strong><pre class="sandbox-pre is-err">${esc(result.error)}</pre></div>` : ""}
    </div>`;
  }

  function renderProblemBanner() {
    if (!activeProblem) return "";
    return `<section class="panel sandbox-problem-banner">
      <div>
        <span class="small muted">当前关联机试题</span>
        <h3><a href="${esc(activeProblem.url)}" target="_blank" rel="noopener noreferrer">${esc(activeProblem.id)} · ${esc(activeProblem.name)} ↗</a></h3>
      </div>
      <div class="actions">
        <button type="button" class="btn" id="sandboxMarkAc">记为 AC 并打卡</button>
        <button type="button" id="sandboxClearProblem">解除关联</button>
      </div>
    </section>`;
  }

  function renderHistory() {
    if (!draft.history.length) return "";
    return `<section class="panel">
      ${sect("最近运行快照（本地保存）")}
      <div class="sandbox-history-list">
        ${draft.history
          .map(
            (item, idx) => `<button type="button" class="sandbox-history-item" data-sandbox-restore="${idx}">
              <strong>${esc(item.compiler)}</strong>
              <span class="small muted">${esc(item.timeLabel)} · ${esc(item.preview)}</span>
            </button>`,
          )
          .join("")}
      </div>
    </section>`;
  }

  function paint() {
    if (!root) return;
    root.innerHTML =
      heading("代码沙盒", "支持 C / C++ / Python 在线编译运行，内置 408 数据结构与复试机试常用模板。") +
      renderProblemBanner() +
      `<section class="panel sandbox-toolbar">
        <div class="filters">
          <label>编译器
            <select id="sandboxCompiler">
              ${COMPILERS.map((c) => `<option value="${esc(c.id)}"${draft.compiler === c.id ? " selected" : ""}>${esc(c.label)}</option>`).join("")}
            </select>
          </label>
          <label>载入 408 / 机试模板
            <select id="sandboxTemplate">
              ${CODE_TEMPLATES.map((t) => `<option value="${esc(t.id)}"${draft.templateId === t.id ? " selected" : ""}>${esc(t.title)}</option>`).join("")}
            </select>
          </label>
          <button type="button" id="sandboxApplyTemplate">套用模板</button>
          <button type="button" class="btn" id="sandboxRun" ${running ? "disabled" : ""}>${running ? "运行中…" : "运行代码 (⌘/Ctrl+Enter)"}</button>
        </div>
      </section>
      <div class="sandbox-grid">
        <section class="panel sandbox-editor-panel">
          <div class="sandbox-pane-head">
            <strong>源代码编辑器</strong>
            <span class="small muted num" id="sandboxCharCount">${draft.code.length} 字符</span>
          </div>
          <textarea id="sandboxCode" class="sandbox-code" spellcheck="false" aria-label="源代码">${esc(draft.code)}</textarea>
        </section>
        <div class="sandbox-side">
          <section class="panel">
            <div class="sandbox-pane-head">
              <strong>标准输入 (stdin)</strong>
              <label class="sandbox-toggle"><input type="checkbox" id="sandboxExpectedToggle"${showExpected ? " checked" : ""} /> 对比期望输出</label>
            </div>
            <textarea id="sandboxInput" class="sandbox-io" rows="5" placeholder="输入测试样例数据…" spellcheck="false">${esc(draft.input)}</textarea>
            <div id="sandboxExpectedBox"${showExpected ? "" : " hidden"}>
              <label class="small muted" for="sandboxExpected">期望输出 (Expected stdout)</label>
              <textarea id="sandboxExpected" class="sandbox-io" rows="4" placeholder="粘贴期望输出用于自动比对 AC/WA…" spellcheck="false">${esc(draft.expected)}</textarea>
            </div>
          </section>
          <section class="panel">
            <div class="sandbox-pane-head">
              <strong>运行结果</strong>
              <button type="button" id="sandboxClearOut">清空输出</button>
            </div>
            <div id="sandboxOutput">${renderOutput()}</div>
          </section>
        </div>
      </div>` +
      renderHistory() +
      renderSeWidget({
        esc,
        id: "sandbox-se",
        title: "遇到编译报错或算法/底层概念疑问？检索英文原解",
        defaultSite: "stackoverflow",
        chips: ["segmentation fault", "std::sort comparator", "time limit exceeded", "dijkstra priority_queue"],
        placeholder: "例如：pointer to pointer C / vector out of range",
      });

    bind();
    bindSeWidgets(root, { esc });
  }

  async function runCode() {
    if (running) return;
    const codeEl = root.querySelector("#sandboxCode");
    const inputEl = root.querySelector("#sandboxInput");
    const expectedEl = root.querySelector("#sandboxExpected");
    const compilerEl = root.querySelector("#sandboxCompiler");
    draft = {
      ...draft,
      compiler: compilerEl.value,
      code: codeEl.value,
      input: inputEl.value,
      expected: expectedEl ? expectedEl.value : draft.expected,
    };
    const snapshot = {
      compiler: draft.compiler,
      code: draft.code,
      input: draft.input,
      expected: draft.expected,
      timeLabel: new Date().toLocaleTimeString("zh-CN", { hour12: false }),
      preview: draft.code.split("\n").find((l) => l.trim() && !l.trim().startsWith("//"))?.trim().slice(0, 40) || "代码草稿",
    };
    draft.history = [snapshot, ...draft.history.filter((h) => h.code !== draft.code)].slice(0, 5);
    saveDraft(draft);

    running = true;
    result = null;
    paint();

    try {
      const response = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          compiler: draft.compiler,
          code: draft.code,
          input: draft.input,
        }),
      });
      result = await response.json();
    } catch (error) {
      result = {
        ok: false,
        configured: true,
        error: `请求编译接口失败：${error.message}（若在本地纯静态服务器，请部署至 Vercel 后使用在线沙盒）。`,
      };
    } finally {
      running = false;
      paint();
    }
  }

  function bind() {
    if (!root) return;
    const codeEl = root.querySelector("#sandboxCode");
    const inputEl = root.querySelector("#sandboxInput");
    const expectedEl = root.querySelector("#sandboxExpected");
    const compilerEl = root.querySelector("#sandboxCompiler");
    const templateEl = root.querySelector("#sandboxTemplate");
    const charCountEl = root.querySelector("#sandboxCharCount");

    const syncDraft = () => {
      draft = {
        ...draft,
        compiler: compilerEl.value,
        templateId: templateEl.value,
        code: codeEl.value,
        input: inputEl.value,
        expected: expectedEl ? expectedEl.value : draft.expected,
      };
      if (charCountEl) charCountEl.textContent = `${draft.code.length} 字符`;
      saveDraft(draft);
    };

    codeEl.oninput = syncDraft;
    inputEl.oninput = syncDraft;
    if (expectedEl) expectedEl.oninput = syncDraft;
    compilerEl.onchange = syncDraft;

    codeEl.onkeydown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        runCode();
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        const start = codeEl.selectionStart;
        const end = codeEl.selectionEnd;
        codeEl.value = codeEl.value.slice(0, start) + "  " + codeEl.value.slice(end);
        codeEl.selectionStart = codeEl.selectionEnd = start + 2;
        syncDraft();
      }
    };

    root.querySelector("#sandboxApplyTemplate").onclick = () => {
      const tpl = CODE_TEMPLATES.find((t) => t.id === templateEl.value);
      if (!tpl) return;
      draft = {
        ...draft,
        templateId: tpl.id,
        compiler: tpl.compiler,
        code: tpl.code,
        input: tpl.input,
        expected: tpl.expected,
      };
      result = null;
      saveDraft(draft);
      notify(`已载入模板：${tpl.title}`);
      paint();
    };

    root.querySelector("#sandboxRun").onclick = runCode;
    root.querySelector("#sandboxClearOut").onclick = () => {
      result = null;
      paint();
    };
    root.querySelector("#sandboxExpectedToggle").onchange = (e) => {
      showExpected = e.target.checked;
      root.querySelector("#sandboxExpectedBox").hidden = !showExpected;
    };

    const markAcBtn = root.querySelector("#sandboxMarkAc");
    if (markAcBtn && activeProblem) {
      markAcBtn.onclick = () => {
        const retest = loadRetestData();
        saveRetestData(
          upsertRetestRecord(retest, {
            problemId: `cf-${activeProblem.id}`,
            title: `${activeProblem.id} ${activeProblem.name}`,
            url: activeProblem.url,
            source: "Codeforces",
            status: "ac",
            rating: activeProblem.rating,
            tags: activeProblem.tags,
            note: "在代码沙盒完成验证",
          }),
        );
        notify(`已将 ${activeProblem.id} 记为已通过 (AC)`);
      };
    }

    const clearProbBtn = root.querySelector("#sandboxClearProblem");
    if (clearProbBtn) {
      clearProbBtn.onclick = () => {
        activeProblem = null;
        paint();
      };
    }

    root.querySelectorAll("[data-sandbox-restore]").forEach((btn) => {
      btn.onclick = () => {
        const snap = draft.history[Number(btn.dataset.sandboxRestore)];
        if (!snap) return;
        draft = {
          ...draft,
          compiler: snap.compiler,
          code: snap.code,
          input: snap.input,
          expected: snap.expected || "",
        };
        saveDraft(draft);
        notify("已恢复历史运行快照");
        paint();
      };
    });
  }

  function mount(container) {
    root = container;
    paint();
  }

  return { mount, setProblem };
}
