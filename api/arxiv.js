function decodeEntities(text) {
  return String(text || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/\s+/g, " ")
    .trim();
}

function tagText(xml, tag) {
  const match = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? decodeEntities(match[1]) : "";
}

export function parseArxivAtom(xml) {
  const totalMatch = xml.match(/<opensearch:totalResults[^>]*>(\d+)<\/opensearch:totalResults>/i);
  const total = totalMatch ? Number(totalMatch[1]) : 0;
  const entries = [];

  for (const match of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/gi)) {
    const block = match[1];
    const idUrl = tagText(block, "id");
    const arxivId = idUrl.replace(/^https?:\/\/arxiv\.org\/abs\//i, "").trim();
    const authors = [...block.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/gi)].map((m) =>
      decodeEntities(m[1]),
    );
    const pdfMatch = block.match(/<link[^>]*title=["']pdf["'][^>]*href=["']([^"']+)["']/i)
      || block.match(/<link[^>]*href=["']([^"']+)["'][^>]*title=["']pdf["']/i);
    const catMatch = block.match(/<arxiv:primary_category[^>]*term=["']([^"']+)["']/i)
      || block.match(/<category[^>]*term=["']([^"']+)["']/i);
    const pdfUrl = pdfMatch
      ? pdfMatch[1].replace(/^http:/i, "https:")
      : arxivId
        ? `https://arxiv.org/pdf/${arxivId}`
        : "";

    entries.push({
      id: arxivId || idUrl,
      title: tagText(block, "title"),
      summary: tagText(block, "summary"),
      published: tagText(block, "published").slice(0, 10),
      updated: tagText(block, "updated").slice(0, 10),
      authors,
      primaryCategory: catMatch ? catMatch[1] : "",
      absUrl: idUrl.replace(/^http:/i, "https:"),
      pdfUrl,
    });
  }

  return { total, entries };
}

function buildSearchQuery({ cat, q, author }) {
  const parts = [];
  if (cat) {
    const cats = cat
      .split(/[,\s]+/)
      .map((item) => item.trim())
      .filter((item) => /^[a-zA-Z-]+\.[a-zA-Z-]+$/.test(item));
    if (cats.length === 1) parts.push(`cat:${cats[0]}`);
    else if (cats.length > 1) parts.push(`(${cats.map((c) => `cat:${c}`).join(" OR ")})`);
  }
  if (author) {
    const cleanAuthor = author.replace(/["()]/g, " ").trim();
    if (cleanAuthor) parts.push(`au:"${cleanAuthor}"`);
  }
  if (q) {
    const cleanQ = q.replace(/["()]/g, " ").trim();
    if (cleanQ) parts.push(`all:${cleanQ}`);
  }
  return parts.join(" AND ") || "cat:cs.AI";
}

export async function GET(request) {
  const url = new URL(request.url);
  const cat = (url.searchParams.get("cat") || "").trim();
  const q = (url.searchParams.get("q") || "").trim();
  const author = (url.searchParams.get("author") || "").trim();
  const max = Math.min(20, Math.max(1, Number(url.searchParams.get("max") || 8)));

  const searchQuery = buildSearchQuery({ cat, q, author });
  const endpoint =
    `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(searchQuery)}` +
    `&sortBy=submittedDate&sortOrder=descending&start=0&max_results=${max}`;

  try {
    const response = await fetch(endpoint, {
      headers: { "User-Agent": "cs2028-arxiv-reader/1.0" },
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      throw new Error(`arXiv HTTP ${response.status}`);
    }
    const xml = await response.text();
    const parsed = parseArxivAtom(xml);
    return Response.json(
      { ok: true, query: searchQuery, ...parsed },
      {
        status: 200,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "public, s-maxage=14400, stale-while-revalidate=86400",
        },
      },
    );
  } catch (error) {
    console.error("arxiv api error:", error);
    return Response.json(
      { ok: false, error: `arXiv 论文检索失败：${error.message}` },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
