const ALLOWED_ORIGIN = "*";

function json(data, status = 200, cache = "no-store") {
  return Response.json(data, {
    status,
    headers: {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Cache-Control": cache,
    },
  });
}

function beijingDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function dateHash(seed) {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function problemUrl(problem) {
  return `https://codeforces.com/problemset/problem/${problem.contestId}/${problem.index}`;
}

async function fetchCodeforces(endpoint) {
  const response = await fetch(`https://codeforces.com/api/${endpoint}`, {
    headers: { "User-Agent": "cs2028-retest-client/1.0" },
    signal: AbortSignal.timeout(12000),
  });
  const payload = await response.json();
  if (!response.ok || payload.status !== "OK") {
    throw new Error(payload.comment || `Codeforces HTTP ${response.status}`);
  }
  return payload.result;
}

export async function GET(request) {
  const url = new URL(request.url);
  const action = url.searchParams.get("action") || "problems";

  try {
    if (action === "user") {
      const handle = (url.searchParams.get("handle") || "").trim();
      if (!/^[a-zA-Z0-9_.-]{1,40}$/.test(handle)) {
        return json({ ok: false, error: "请输入有效的 Codeforces 用户名（Handle）。" }, 400);
      }

      const [infoList, submissions] = await Promise.all([
        fetchCodeforces(`user.info?handles=${encodeURIComponent(handle)}`),
        fetchCodeforces(`user.status?handle=${encodeURIComponent(handle)}&from=1&count=150`),
      ]);
      const user = infoList[0];
      const solved = new Map();
      const tagCounts = new Map();
      let acCount = 0;

      for (const sub of submissions) {
        if (sub.verdict !== "OK" || !sub.problem) continue;
        acCount += 1;
        const key = `${sub.problem.contestId || ""}-${sub.problem.index || ""}`;
        if (!solved.has(key)) {
          solved.set(key, {
            contestId: sub.problem.contestId,
            index: sub.problem.index,
            name: sub.problem.name,
            rating: sub.problem.rating ?? null,
            tags: sub.problem.tags || [],
            url: sub.problem.contestId ? problemUrl(sub.problem) : null,
            creationTimeSeconds: sub.creationTimeSeconds,
          });
          for (const tag of sub.problem.tags || []) {
            tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
          }
        }
      }

      const recent = submissions.slice(0, 15).map((sub) => ({
        id: sub.id,
        contestId: sub.problem?.contestId ?? null,
        index: sub.problem?.index ?? "",
        name: sub.problem?.name ?? "Unknown",
        rating: sub.problem?.rating ?? null,
        tags: sub.problem?.tags || [],
        verdict: sub.verdict || "UNKNOWN",
        language: sub.programmingLanguage || "",
        timeSeconds: sub.creationTimeSeconds,
        url: sub.problem?.contestId ? problemUrl(sub.problem) : null,
      }));

      const topTags = [...tagCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([tag, count]) => ({ tag, count }));

      return json(
        {
          ok: true,
          user: {
            handle: user.handle,
            rating: user.rating ?? null,
            maxRating: user.maxRating ?? null,
            rank: user.rank ?? "unrated",
            avatar: user.titlePhoto || user.avatar || null,
          },
          stats: {
            sampledSubmissions: submissions.length,
            acSubmissions: acCount,
            uniqueSolved: solved.size,
            acRate: submissions.length ? acCount / submissions.length : 0,
            topTags,
          },
          recent,
        },
        200,
        "public, s-maxage=120, stale-while-revalidate=300",
      );
    }

    const tag = (url.searchParams.get("tag") || "").trim();
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    const minRating = Number(url.searchParams.get("minRating") || 0);
    const maxRating = Number(url.searchParams.get("maxRating") || 4000);
    const limit = Math.min(40, Math.max(1, Number(url.searchParams.get("limit") || 24)));

    const endpoint = tag
      ? `problemset.problems?tags=${encodeURIComponent(tag)}`
      : "problemset.problems";
    const result = await fetchCodeforces(endpoint);
    const statsByKey = new Map(
      (result.problemStatistics || []).map((s) => [`${s.contestId}-${s.index}`, s.solvedCount]),
    );

    const eligible = [];
    for (const p of result.problems || []) {
      if (!p.contestId || !p.index) continue;
      const rating = p.rating ?? null;
      if (minRating > 0 && (!rating || rating < minRating)) continue;
      if (maxRating < 4000 && (!rating || rating > maxRating)) continue;
      if (q) {
        const hay = `${p.contestId}${p.index} ${p.name} ${(p.tags || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      eligible.push({
        id: `${p.contestId}${p.index}`,
        contestId: p.contestId,
        index: p.index,
        name: p.name,
        rating,
        tags: p.tags || [],
        solvedCount: statsByKey.get(`${p.contestId}-${p.index}`) ?? 0,
        url: problemUrl(p),
      });
    }

    const today = beijingDate();
    const dailyPool = (result.problems || []).filter(
      (p) => p.contestId && p.index && p.rating >= 900 && p.rating <= 1300,
    );
    const dailyRaw = dailyPool.length
      ? dailyPool[dateHash(today) % dailyPool.length]
      : eligible[0] || null;
    const daily = dailyRaw
      ? {
          id: `${dailyRaw.contestId}${dailyRaw.index}`,
          contestId: dailyRaw.contestId,
          index: dailyRaw.index,
          name: dailyRaw.name,
          rating: dailyRaw.rating ?? null,
          tags: dailyRaw.tags || [],
          solvedCount: statsByKey.get(`${dailyRaw.contestId}-${dailyRaw.index}`) ?? 0,
          url: problemUrl(dailyRaw),
          date: today,
        }
      : null;

    return json(
      {
        ok: true,
        total: eligible.length,
        daily,
        problems: eligible.slice(0, limit),
      },
      200,
      "public, s-maxage=3600, stale-while-revalidate=86400",
    );
  } catch (error) {
    console.error("codeforces api error:", error);
    return json(
      { ok: false, error: `Codeforces 接口请求失败：${error.message}` },
      502,
    );
  }
}
