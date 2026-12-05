const REPO_PATTERN = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/;

function githubHeaders(accept = "application/vnd.github+json") {
  const headers = {
    Accept: accept,
    "User-Agent": "cs2028-resources/1.0",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const token = (process.env.GITHUB_TOKEN || "").trim();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function json(data, status = 200, cache = "no-store") {
  return Response.json(data, {
    status,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": cache,
    },
  });
}

function formatRepo(repo) {
  return {
    fullName: repo.full_name,
    name: repo.name,
    owner: repo.owner?.login || "",
    description: repo.description || "",
    stars: repo.stargazers_count ?? 0,
    forks: repo.forks_count ?? 0,
    language: repo.language || "",
    topics: repo.topics || [],
    license: repo.license?.spdx_id || null,
    pushedAt: repo.pushed_at ? repo.pushed_at.slice(0, 10) : null,
    updatedAt: repo.updated_at ? repo.updated_at.slice(0, 10) : null,
    url: repo.html_url,
    archived: Boolean(repo.archived),
  };
}

export async function GET(request) {
  const url = new URL(request.url);
  const action = url.searchParams.get("action") || "repos";

  try {
    if (action === "readme") {
      const repo = (url.searchParams.get("repo") || "").trim();
      if (!REPO_PATTERN.test(repo)) {
        return json({ ok: false, error: "仓库名格式应为 owner/repo。" }, 400);
      }
      const response = await fetch(`https://api.github.com/repos/${repo}/readme`, {
        headers: githubHeaders("application/vnd.github.raw+json"),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        return json(
          { ok: false, error: `未能读取 README（HTTP ${response.status}）` },
          response.status === 404 ? 404 : 502,
        );
      }
      const markdown = await response.text();
      return json(
        {
          ok: true,
          repo,
          content: markdown.slice(0, 12000),
          truncated: markdown.length > 12000,
        },
        200,
        "public, s-maxage=3600, stale-while-revalidate=86400",
      );
    }

    if (action === "search") {
      const q = (url.searchParams.get("q") || "").trim();
      if (!q) {
        return json({ ok: false, error: "请输入搜索关键词。" }, 400);
      }
      const response = await fetch(
        `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=12`,
        {
          headers: githubHeaders(),
          signal: AbortSignal.timeout(10000),
        },
      );
      const payload = await response.json();
      if (!response.ok) {
        return json(
          { ok: false, error: payload.message || `GitHub 搜索失败（HTTP ${response.status}）` },
          response.status === 403 ? 429 : 502,
        );
      }
      return json(
        {
          ok: true,
          repos: (payload.items || []).map(formatRepo),
        },
        200,
        "public, s-maxage=1800, stale-while-revalidate=86400",
      );
    }

    const rawList = (url.searchParams.get("list") || "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => REPO_PATTERN.test(s))
      .slice(0, 20);

    if (!rawList.length) {
      return json({ ok: false, error: "请提供有效的仓库列表（owner/repo）。" }, 400);
    }

    const settled = await Promise.allSettled(
      rawList.map(async (repo) => {
        const response = await fetch(`https://api.github.com/repos/${repo}`, {
          headers: githubHeaders(),
          signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) {
          throw new Error(`${repo}: HTTP ${response.status}`);
        }
        return formatRepo(await response.json());
      }),
    );

    const repos = [];
    const errors = [];
    for (const item of settled) {
      if (item.status === "fulfilled") repos.push(item.value);
      else errors.push(item.reason?.message || "unknown error");
    }

    return json(
      { ok: true, repos, errors },
      200,
      "public, s-maxage=3600, stale-while-revalidate=86400",
    );
  } catch (error) {
    console.error("github api error:", error);
    return json({ ok: false, error: `GitHub 接口请求失败：${error.message}` }, 502);
  }
}
