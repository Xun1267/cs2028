import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseArxivAtom } from "../api/arxiv.js";
import { POST as compilePost, normalizeWandboxResult } from "../api/compile.js";
import { GET as codeforcesGet } from "../api/codeforces.js";
import { GET as githubGet } from "../api/github.js";
import {
  emptyRetestData,
  upsertRetestRecord,
  deleteRetestRecord,
  recordStats,
} from "../public/retest/model.mjs";
import { RESEARCH_ARXIV_MAP } from "../public/arxiv-papers.js";

test("retest model upserts, deduplicates by problemId, computes stats, and deletes", () => {
  let state = emptyRetestData();
  state = upsertRetestRecord(state, {
    problemId: "cf-1900A",
    title: "1900A Cover in Water",
    source: "Codeforces",
    status: "wip",
    durationMin: 20,
    tags: ["greedy"],
    date: "2026-12-01",
  });
  state = upsertRetestRecord(state, {
    problemId: "cf-1900A",
    title: "1900A Cover in Water",
    source: "Codeforces",
    status: "ac",
    durationMin: 25,
    tags: ["greedy"],
    date: "2026-12-01",
  });
  state = upsertRetestRecord(state, {
    title: "PAT A1001",
    source: "PAT",
    status: "review",
    durationMin: 15,
    tags: ["implementation"],
    date: "2026-12-02",
  });
  const stats = recordStats(state.records);
  assert.equal(stats.total, 2);
  assert.equal(stats.acCount, 1);
  assert.equal(stats.reviewCount, 1);
  assert.equal(stats.acRate, 0.5);
  assert.equal(stats.totalMinutes, 40);

  const idToDelete = state.records[0].id;
  state = deleteRetestRecord(state, idToDelete);
  assert.equal(state.records.length, 1);
});

test("parseArxivAtom extracts entries, authors, categories, and PDF links", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <feed xmlns="http://www.w3.org/2005/Atom" xmlns:opensearch="http://a9.com/-/spec/opensearch/1.1/" xmlns:arxiv="http://arxiv.org/schemas/atom">
    <opensearch:totalResults>42</opensearch:totalResults>
    <entry>
      <id>http://arxiv.org/abs/2611.12345v1</id>
      <published>2026-11-20T12:00:00Z</published>
      <updated>2026-11-21T08:00:00Z</updated>
      <title>Efficient KV Cache &amp; Scheduling</title>
      <summary>A study on &lt;fast&gt; LLM inference.</summary>
      <author><name>Alice Zhang</name></author>
      <author><name>Bob Li</name></author>
      <arxiv:primary_category term="cs.DC" />
      <link title="pdf" href="http://arxiv.org/pdf/2611.12345v1" rel="related" type="application/pdf"/>
    </entry>
  </feed>`;
  const parsed = parseArxivAtom(xml);
  assert.equal(parsed.total, 42);
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.entries[0].id, "2611.12345v1");
  assert.equal(parsed.entries[0].title, "Efficient KV Cache & Scheduling");
  assert.equal(parsed.entries[0].summary, "A study on <fast> LLM inference.");
  assert.deepEqual(parsed.entries[0].authors, ["Alice Zhang", "Bob Li"]);
  assert.equal(parsed.entries[0].primaryCategory, "cs.DC");
  assert.equal(parsed.entries[0].pdfUrl, "https://arxiv.org/pdf/2611.12345v1");
});

test("compile API validates input and normalizes Wandbox responses", async () => {
  const badReq = new Request("https://example.com/api/compile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ compiler: "unknown-lang", code: "x" }),
  });
  const badRes = await compilePost(badReq);
  assert.equal(badRes.status, 400);

  const emptyReq = new Request("https://example.com/api/compile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ compiler: "g++-15", code: "   " }),
  });
  const emptyRes = await compilePost(emptyReq);
  assert.equal(emptyRes.status, 400);

  const normalized = normalizeWandboxResult(
    { status: "0", program_output: "42\n", compiler_error: "", program_error: "" },
    "g++-15",
  );
  assert.equal(normalized.ok, true);
  assert.equal(normalized.engine, "wandbox");
  assert.equal(normalized.exitCode, 0);
  assert.equal(normalized.output, "42\n");
});

test("codeforces and github API handlers validate invalid inputs", async () => {
  const cfRes = await codeforcesGet(new Request("https://example.com/api/codeforces?action=user&handle=bad%20handle!"));
  assert.equal(cfRes.status, 400);

  const ghRes = await githubGet(new Request("https://example.com/api/github?action=readme&repo=invalid"));
  assert.equal(ghRes.status, 400);

  const ghEmpty = await githubGet(new Request("https://example.com/api/github?action=repos&list="));
  assert.equal(ghEmpty.status, 400);
});

test("all research directions map to arXiv and resource catalog is valid", async () => {
  const directions = JSON.parse(await readFile(new URL("../public/data/research-directions.json", import.meta.url), "utf8"));
  for (const row of directions) {
    assert.ok(RESEARCH_ARXIV_MAP[row.id], `Missing arXiv mapping for ${row.id}`);
  }
  const catalog = JSON.parse(await readFile(new URL("../public/resources/catalog.json", import.meta.url), "utf8"));
  assert.ok(Array.isArray(catalog) && catalog.length >= 10);
  for (const item of catalog) {
    assert.match(item.repo, /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/);
    assert.ok(item.title && item.category);
  }
});
