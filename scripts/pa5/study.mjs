// Shared by the local runner and its Node tests. No requests, storage or timers.
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const count = (n) => Number.isSafeInteger(n) && n >= 0;
const codes = new Set(
  "CAP CHANGED CONFIRM EMPTY FEW FORECAST HOURS ITEM MODEL MANUAL_ORDER UNAVAILABLE ORDER PIN PLACE RAIN REMOVED REPAIRS SCHEMA SELECTION TIME TOOLS TOTAL TRAVEL UNKNOWN".split(
    " ",
  ),
);
const tools = new Set(
  "get_profile search_places get_menu get_travel_time get_weather compute_cost validate_plan".split(
    " ",
  ),
);
const common = "event runId level time pid hostname reqId msg ";
const shape = (obj, keys) => obj && Object.keys(obj).every((key) => keys.split(" ").includes(key));
const errors = (list) => Array.isArray(list) && list.every((code) => codes.has(code));
const step = (s) =>
  s &&
  count(s.atMs) &&
  ("round" in s
    ? shape(s, "round atMs") && count(s.round)
    : shape(s, "seq tool atMs durationMs errors") &&
      tools.has(s.tool) &&
      count(s.seq) &&
      count(s.durationMs) &&
      (s.errors === undefined || errors(s.errors)));
function check(ok, message) {
  if (!ok) throw new Error(message);
}

export function site(value) {
  const url = new URL(value);
  check(
    url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash &&
      !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
    "Enter the public HTTPS origin only.",
  );
  return url.origin;
}

export function launch(origin, c) {
  const url = new URL("/chuyen-di", site(origin));
  for (const key of ["date", "start", "end", "origin", "budget"]) url.searchParams.set(key, c[key]);
  return url.href;
}

// Never reproduce an entire hosting log. Only exact, allowlisted JSON payloads
// for the operator's chosen run IDs may enter the public evidence.
function safe(row) {
  if (
    !uuid.test(row.runId) ||
    row.level !== 30 ||
    !count(row.time) ||
    (row.pid !== undefined && !count(row.pid)) ||
    (row.hostname !== undefined && !/^[a-z0-9-]{1,100}$/i.test(row.hostname)) ||
    (row.reqId !== undefined && !/^req-[a-z0-9]+$/i.test(row.reqId)) ||
    !count(row.repairs) ||
    !(row.warning === null || codes.has(row.warning))
  )
    return false;
  if (row.event === "planner.ranking")
    return (
      shape(row, `${common}source lastHttpStatus attempts repairs warning`) &&
      row.msg === "Planner ranking" &&
      ["groq", "offline", "fallback", "unavailable"].includes(row.source) &&
      (row.lastHttpStatus === null || count(row.lastHttpStatus)) &&
      count(row.attempts)
    );
  return (
    shape(
      row,
      `${common}mode openedAtMs edits stage status outcome durationMs elapsedMs steps toolCalls repairs warning validation errors`,
    ) &&
    row.msg === "Planner trace" &&
    ["agent", "manual"].includes(row.mode) &&
    ["propose", "manual", "manual-options", "confirm", "review", "save"].includes(row.stage) &&
    ["ok", "saved", "blocked", "replayed"].includes(row.outcome) &&
    [null, "passed", "failed"].includes(row.validation) &&
    [row.openedAtMs, row.edits, row.status, row.durationMs, row.elapsedMs, row.toolCalls].every(
      count,
    ) &&
    Array.isArray(row.steps) &&
    row.steps.every(step) &&
    errors(row.errors)
  );
}

export function readEvents(text, ids) {
  const wanted = new Set(ids);
  const byId = new Map();
  const seen = new Set();
  for (const line of text.split(/\r?\n/)) {
    if (!line.includes("planner.trace") && !line.includes("planner.ranking")) continue;
    const raw = line.slice(line.indexOf("{")).trim();
    let row;
    try {
      row = JSON.parse(raw);
    } catch {
      check(!ids.some((id) => raw.includes(id)), "Incomplete JSON event for a selected run.");
      continue;
    }
    if (!["planner.trace", "planner.ranking"].includes(row?.event) || !wanted.has(row.runId))
      continue;
    check(
      safe(row) && !raw.includes("```") && JSON.stringify(row) === raw,
      "Unexpected log fields or format. Use original compact planner JSON lines.",
    );
    if (seen.has(raw)) continue;
    seen.add(raw);
    if (!byId.has(row.runId)) byId.set(row.runId, []);
    byId.get(row.runId).push({ row, raw });
  }
  return byId;
}

export function measure(entries, mode) {
  check(entries?.length, "Missing log lines.");
  const trace = entries
    .filter((e) => e.row.event === "planner.trace")
    .sort((a, b) => a.row.elapsedMs - b.row.elapsedMs);
  const start = trace[0]?.row;
  const first = mode === "agent" ? "propose" : "manual";
  check(
    start?.stage === first &&
      start.outcome === "ok" &&
      start.status === 200 &&
      !start.warning &&
      start.errors.length === 0 &&
      trace.filter((e) => e.row.stage === first).length === 1,
    "Missing successful opening or wrong mode.",
  );
  const ranking = entries.filter((e) => e.row.event === "planner.ranking");
  check(
    mode === "agent"
      ? ranking.length === 1 &&
          ranking[0].row.source === "groq" &&
          ranking[0].row.attempts > 0 &&
          ranking[0].row.warning === null
      : !ranking.length,
    "Need one live Groq ranking for Agent and none for Manual.",
  );
  check(
    trace.every(
      ({ row: r }) =>
        r.runId === start.runId && r.mode === mode && r.openedAtMs === start.openedAtMs,
    ),
    "Mixed modes or opening times.",
  );
  const saves = trace.filter(({ row: r }) => r.outcome === "saved");
  check(saves.length === 1, "Need one original successful Save.");
  const end = saves[0].row;
  check(
    end.stage === "save" &&
      end.status === 200 &&
      end.validation === "passed" &&
      !end.warning &&
      !end.errors.length &&
      end.elapsedMs > 0,
    "Invalid final validation or Save.",
  );
  const through = trace.slice(0, trace.indexOf(saves[0]) + 1);
  check(
    through.some(
      ({ row: r }) =>
        r.stage === "confirm" &&
        r.status === 200 &&
        r.outcome === "ok" &&
        r.validation === "passed" &&
        !r.warning &&
        !r.errors.length,
    ),
    "Missing confirmation.",
  );
  const blocked = [];
  for (const { row: r } of through) if (r.validation === "failed") blocked.push(...r.errors);
  return {
    runId: end.runId,
    opened: start.openedAtMs,
    finished: start.openedAtMs + end.elapsedMs,
    ms: end.elapsedMs,
    edits: end.edits,
    blocked,
    raw: [...ranking, ...through].map((e) => e.raw),
  };
}

export function analyze(cases, session, text) {
  const ids = cases.flatMap((c) => [session[c.id]?.agent, session[c.id]?.manual]).filter(Boolean);
  const logs = readEvents(text, ids);
  const used = new Set();
  return cases.map((c) => {
    const pair = {};
    for (const mode of ["manual", "agent"]) {
      const id = session[c.id]?.[mode];
      try {
        check(typeof id === "string" && uuid.test(id), "Missing or invalid run ID.");
        check(!used.has(id), "Reused run ID.");
        used.add(id);
        pair[mode] = measure(logs.get(id), mode);
      } catch (error) {
        pair[mode] = { error: error.message };
      }
    }
    const { manual, agent } = pair;
    if (manual.error || agent.error) return { ...c, ...pair };
    const second = c.first === "manual" ? agent : manual;
    if (pair[c.first].finished > second.opened)
      return { ...c, ...pair, error: "Reversed or overlapping runs." };
    return {
      ...c,
      ...pair,
      ratio: agent.ms / manual.ms,
      loss: agent.ms > manual.ms || agent.edits > manual.edits,
    };
  });
}

export function median(rows) {
  check(
    rows.length === 10 && rows.every((row) => Number.isFinite(row.ratio) && row.ratio > 0),
    "Complete all ten valid pairs first.",
  );
  const values = rows.map((r) => r.ratio).sort((a, b) => a - b);
  return (values[4] + values[5]) / 2;
}

function clean(text) {
  check(
    typeof text === "string" &&
      text.trim() &&
      !/[<>|`\r\n@]/.test(text) &&
      !/(?:https?:|bearer |api.?key|password|cookie|gsk_|sk-\w{10})/i.test(text),
    "Use plain text without credentials, email or markup.",
  );
  return text.trim();
}

export function protocol(cases, origin) {
  return [
    "# Manual versus agent planning",
    "",
    "## Requests and method",
    "",
    "Ten team-authored, one-day requests use the shared Ho Chi Minh City catalog. Each task is to plan three distinct visits within the stated window and budget, with one item or ticket per member at each stop. Use food and café interests for every member. Leave individual caps blank. The amount is the total in VND. The tester is the owner. For a pair of travelers the second account joins before either run.",
    "",
    "| ID | Date | Hours (ICT) | Start | VND | People | First |",
    "| --- | --- | --- | --- | ---: | ---: | --- |",
    ...cases.map(
      (c) =>
        `| ${[
          origin ? `[${c.id}](${launch(origin, c)})` : c.id,
          c.date,
          `${c.start}–${c.end}`,
          `${c.origin} · ${c.name}`,
          c.budget,
          c.people,
          c.first,
        ].join(" | ")} |`,
    ),
    "",
    "One human completes both modes. Alternate the first mode across requests. Use a new run for each mode. Set the agent stop count to three, confirm the places and inspect the schedule before Save. In manual mode choose three places yourself. Keep the same group, profile and request for each pair. Never count a fallback ranking, a failed Save or a replay as a completion.",
    "",
    "The server starts timing at acceptance of the prefilled request (manual or propose), before weather lookup. The successful Save response finishes the interval. Parsing uses elapsedMs from that planner.trace line. Form setup and collecting evidence are outside the interval. Both modes include selection, review, edits and retries within the run. A blocked code is counted on each failed validation. Edits reflect field changes observed by the server, with one change per reordering or change of membership. Automatic retiming and unchanged retries do not add edits.",
    "",
    "For a repeat, open a request, match its settings and complete both modes. Find each run ID in the saved run log or the x-planner-run-id response header. Filter the deployment logs by that ID and match the opening, confirmation and successful Save. The trace does not contain the full input, so the tester records the request-to-run mapping.",
  ].join("\n");
}

export function report(cases, session, rows) {
  const result = median(rows);
  const tester = clean(session.tester);
  const origin = site(session.origin);
  check(
    rows.every((c) => ["yes", "no"].includes(session[c.id].seen)),
    "Record prior exposure for every request.",
  );
  const losses = rows.filter((c) => c.loss);
  const explained = losses.filter((c) => session[c.id].note?.trim());
  check(
    !losses.length || explained.length,
    "Explain at least one slower or more edit-heavy agent run in English.",
  );
  const codesFor = (r) => r.blocked.join(", ") || "None";
  return [
    protocol(cases, origin),
    "",
    "## Observed results",
    "",
    `Tester — ${tester}. [Public deployment](${origin}). Seen means the tester had seen this request before starting either run.`,
    "",
    "| ID | Seen | Manual ms | Agent ms | Agent / manual | Blocked manual | Blocked agent | Edits manual | Edits agent |",
    "| --- | --- | ---: | ---: | ---: | --- | --- | ---: | ---: |",
    ...rows.map(
      (c) =>
        `| ${[
          c.id,
          session[c.id].seen,
          c.manual.ms,
          c.agent.ms,
          c.ratio.toFixed(6),
          codesFor(c.manual),
          codesFor(c.agent),
          c.manual.edits,
          c.agent.edits,
        ].join(" | ")} |`,
    ),
    "",
    `The median of the ten individual agent/manual ratios is **${result.toFixed(8)}**. The mean of the fifth and sixth sorted ratios ${result <= 0.5 ? "meets" : "misses"} the target of at most 0.5. The verdict uses unrounded ratios.`,
    "",
    "## Where the agent lost",
    "",
    ...(losses.length
      ? explained.map((c) => `- ${c.id} — ${clean(session[c.id].note)}`)
      : [
          "No observed request had a slower agent or more agent edits. There is no losing example in this sample.",
        ]),
    "",
    "## Raw system events",
    "",
    ...rows.flatMap((c) =>
      [c.first, c.first === "agent" ? "manual" : "agent"].flatMap((m) => [
        `### ${c.id} · ${m} · ${c[m].runId}`,
        "",
        "```jsonl",
        ...c[m].raw,
        "```",
        "",
      ]),
    ),
  ].join("\n");
}
