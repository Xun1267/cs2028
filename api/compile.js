const ALLOWED_COMPILERS = new Set([
  "gcc-15",
  "g++-15",
  "g++-15-cpp20",
  "python-3.14",
]);

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request) {
  const apiKey = (process.env.ONLINECOMPILER_API_KEY || "").trim();
  if (!apiKey) {
    return json(
      {
        ok: false,
        configured: false,
        error:
          "服务端尚未配置 ONLINECOMPILER_API_KEY。请在 OnlineCompiler.io 免费领取 API Key 后，添加到 Vercel 项目的 Environment Variables 中并重新部署。",
      },
      503,
    );
  }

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

  try {
    const response = await fetch("https://api.onlinecompiler.io/api/run-code-sync/", {
      method: "POST",
      headers: {
        Authorization: apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ compiler, code, input }),
      signal: AbortSignal.timeout(15000),
    });

    const rawText = await response.text();
    let payload;
    try {
      payload = JSON.parse(rawText);
    } catch {
      payload = { error: rawText || `HTTP ${response.status}` };
    }

    if (!response.ok) {
      return json(
        {
          ok: false,
          configured: true,
          error: payload.detail || payload.message || payload.error || `编译服务返回 HTTP ${response.status}`,
        },
        response.status === 401 || response.status === 403 ? 502 : response.status,
      );
    }

    return json({
      ok: true,
      configured: true,
      compiler,
      output: payload.output ?? payload.stdout ?? "",
      error: payload.error ?? payload.stderr ?? "",
      exitCode: payload.exit_code ?? payload.exitCode ?? 0,
      status: payload.status ?? "finished",
      time: payload.time ?? payload.run_time ?? null,
      memory: payload.memory ?? null,
    });
  } catch (error) {
    console.error("onlinecompiler api error:", error);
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
