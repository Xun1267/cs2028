export const RETEST_STORAGE_KEY = "cs2028-retest-v1";

export const RETEST_TAGS = [
  { value: "", label: "全部标签" },
  { value: "implementation", label: "模拟与基础 (implementation)" },
  { value: "data structures", label: "数据结构 (data structures)" },
  { value: "dp", label: "动态规划 (dp)" },
  { value: "graphs", label: "图论 (graphs)" },
  { value: "trees", label: "树结构 (trees)" },
  { value: "greedy", label: "贪心 (greedy)" },
  { value: "binary search", label: "二分查找 (binary search)" },
  { value: "strings", label: "字符串 (strings)" },
  { value: "math", label: "数学与数论 (math)" },
  { value: "shortest paths", label: "最短路 (shortest paths)" },
];

export const RATING_BANDS = [
  { value: "all", label: "全部难度", min: 0, max: 4000 },
  { value: "starter", label: "入门基础 (800–1000)", min: 800, max: 1000 },
  { value: "core", label: "复试主流 (1100–1300)", min: 1100, max: 1300 },
  { value: "advanced", label: "拔高冲刺 (1400–1600)", min: 1400, max: 1600 },
];

export const STATUS_LABELS = {
  ac: "已通过",
  wip: "补题中",
  review: "待复盘",
};

export function todayBeijing() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function emptyRetestData() {
  return {
    handle: "",
    records: [],
  };
}

export function loadRetestData() {
  try {
    const raw = JSON.parse(localStorage.getItem(RETEST_STORAGE_KEY) || "null");
    if (!raw || typeof raw !== "object") return emptyRetestData();
    return {
      handle: typeof raw.handle === "string" ? raw.handle.trim() : "",
      records: Array.isArray(raw.records) ? raw.records.filter(isValidRecord) : [],
    };
  } catch {
    return emptyRetestData();
  }
}

export function saveRetestData(data) {
  const clean = {
    handle: typeof data?.handle === "string" ? data.handle.trim() : "",
    records: Array.isArray(data?.records) ? data.records.filter(isValidRecord) : [],
  };
  try {
    localStorage.setItem(RETEST_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors in restricted browsing contexts.
  }
  return clean;
}

export function isValidRecord(entry) {
  return Boolean(
    entry &&
      typeof entry === "object" &&
      typeof entry.id === "string" &&
      entry.id.trim() &&
      typeof entry.title === "string" &&
      entry.title.trim() &&
      ["ac", "wip", "review"].includes(entry.status),
  );
}

export function upsertRetestRecord(data, entry) {
  const today = todayBeijing();
  const id =
    entry.id ||
    `rec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const normalized = {
    id,
    problemId: String(entry.problemId || "").trim(),
    title: String(entry.title || "").trim(),
    url: typeof entry.url === "string" && /^https?:\/\//i.test(entry.url) ? entry.url.trim() : "",
    source: String(entry.source || "Codeforces").trim(),
    status: ["ac", "wip", "review"].includes(entry.status) ? entry.status : "ac",
    rating: Number.isFinite(Number(entry.rating)) && Number(entry.rating) > 0 ? Number(entry.rating) : null,
    tags: Array.isArray(entry.tags)
      ? entry.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
      : [],
    durationMin:
      Number.isFinite(Number(entry.durationMin)) && Number(entry.durationMin) >= 0
        ? Math.round(Number(entry.durationMin))
        : null,
    note: String(entry.note || "").trim().slice(0, 400),
    date: /^\d{4}-\d{2}-\d{2}$/.test(entry.date || "") ? entry.date : today,
    updatedAt: today,
  };
  if (!normalized.title) throw new Error("题目名称不能为空");

  const existingIndex = data.records.findIndex(
    (r) => r.id === normalized.id || (normalized.problemId && r.problemId === normalized.problemId),
  );
  const nextRecords = [...data.records];
  if (existingIndex >= 0) {
    normalized.id = nextRecords[existingIndex].id;
    nextRecords[existingIndex] = normalized;
  } else {
    nextRecords.unshift(normalized);
  }
  return { ...data, records: nextRecords };
}

export function deleteRetestRecord(data, id) {
  return {
    ...data,
    records: data.records.filter((r) => r.id !== id),
  };
}

export function recordStats(records = []) {
  const ordered = [...records].sort(
    (a, b) => (b.date || "").localeCompare(a.date || "") || (b.id || "").localeCompare(a.id || ""),
  );
  const total = ordered.length;
  const acCount = ordered.filter((r) => r.status === "ac").length;
  const wipCount = ordered.filter((r) => r.status === "wip").length;
  const reviewCount = ordered.filter((r) => r.status === "review").length;
  const totalMinutes = ordered.reduce((sum, r) => sum + (Number(r.durationMin) || 0), 0);
  const tagMap = new Map();
  for (const r of ordered) {
    for (const tag of r.tags || []) {
      tagMap.set(tag, (tagMap.get(tag) || 0) + 1);
    }
  }
  return {
    ordered,
    total,
    acCount,
    wipCount,
    reviewCount,
    acRate: total ? acCount / total : 0,
    totalMinutes,
    topTags: [...tagMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6),
  };
}
