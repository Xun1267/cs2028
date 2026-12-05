const ALLOWED_COMPILERS = new Set([
  "gcc-15",
  "g++-15",
  "g++-15-cpp20",
  "python-3.14",
]);

const WANDBOX_MAP = {
  "gcc-15": { compiler: "gcc-13.2.0-c", options: "warning" },
  "g++-15": { compiler: "gcc-13.2.0", options: "gnu++17" },
  "g++-15-cpp20": {
    compiler: "gcc-13.2.0",
    "compiler-option-raw": "-std=gnu++20",
  },
  "python-3.14": { compiler: "cpython-3.14.10" },
};

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function normalizeWandboxResult(payload, compiler) {
  const exitCode = Number(payload?.status ?? 0);
  const stderr = [payload?.compiler_error, payload?.program_error]
    .filter((s) => typeof s === "string" && s.trim())
    .join("\n");
  return {
    ok: true,
    configured: true,
    engine: "wandbox",
    compiler,
    output: payload?.program_output ?? "",
    error: stderr,
    exitCode: Number.isFinite(exitCode) ? exitCode : 0,
    status: payload?.signal ? `signal:${payload.signal}` : exitCode === 0 ? "finished" : "error",
    time: null,
    memory: null,
  };
}

async function runViaWandbox({ compiler, code, input }) {
  const spec = WANDBOX_MAP[compiler];
  const response = await fetch("https://wandbox.org/api/compile.json", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...spec,
      code,
      stdin: input,
    }),
    signal: AbortSignal.timeout(25000),
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload?.error || `Wandbox HTTP ${response.status}`);
  }
  return normalizeWandboxResult(payload, compiler);
}

async function runViaOnlineCompiler({ apiKey, compiler, code, input }) {
  const response = await fetch("https://api.onlinecompiler.io/api/run-code-sync/", {
    method: "POST",
    headers: {
      Authorization: apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ compiler, code, input }),
    signal: AbortSignal.timeout(25000),
  });
  const rawText = await response.text();
  let payload;
  try {
    payload = JSON.parse(rawText);
  } catch {
    payload = { error: rawText || `HTTP ${response.status}` };
  }
  if (!response.ok) {
    throw new Error(
      payload.detail || payload.message || payload.error || `OnlineCompiler HTTP ${response.status}`,
    );
  }
  return {
    ok: true,
    configured: true,
    engine: "onlinecompiler",
    compiler,
    output: payload.output ?? payload.stdout ?? "",
    error: payload.error ?? payload.stderr ?? "",
    exitCode: payload.exit_code ?? payload.exitCode ?? 0,
    status: payload.status ?? "finished",
    time: payload.time ?? payload.run_time ?? null,
    memory: payload.memory ?? null,
  };
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, configured: true, error: "请求体须为有效 JSON。" }, 400);
  }

  const compiler = String(body?.compiler || "").trim();
  const code = typeof body?.code === "string" ? body.code : "";
  const input = typeof body?.input === "string" ? body.input : "";

  if (!ALLOWED_COMPILERS.has(compiler)) {
    return json(
      {
        ok: false,
        configured: true,
        error: `不支持的编译器：${compiler || "空"}。可选：${[...ALLOWED_COMPILERS].join("、")}`,
      },
      400,
    );
  }
  if (!code.trim()) {
    return json({ ok: false, configured: true, error: "代码内容不能为空。" }, 400);
  }
  if (code.length > 65536 || input.length > 32768) {
    return json(
      { ok: false, configured: true, error: "代码或输入内容超出单次运行长度上限（64KB / 32KB）。" },
      413,
    );
  }

  const apiKey = (process.env.ONLINECOMPILER_API_KEY || "").trim();
  if (apiKey) {
    try {
      return json(await runViaOnlineCompiler({ apiKey, compiler, code, input }));
    } catch (error) {
      console.error("onlinecompiler error, falling back to wandbox:", error);
    }
  }

  try {
    return json(await runViaWandbox({ compiler, code, input }));
  } catch (error) {
    console.error("wandbox compile error:", error);
    return json(
      {
        ok: false,
        configured: true,
        error: `在线运行请求失败：${error.message}`,
      },
      502,
    );
  }
}
