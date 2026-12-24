"use client";

import { useCallback, useEffect, useState } from "react";
import "./observability.css";

type SloStatus = {
  id: string;
  name: string;
  target: string;
  observed: string;
  status: "pass" | "breach" | "no_data";
};

type AlertRow = {
  id: string;
  runId: string | null;
  rule: string;
  severity: "warning" | "critical";
  firedAt: string;
  threshold: string;
  observed: string;
  message: string;
};

type Summary = {
  service: string;
  window: "1h" | "24h" | "7d" | "all";
  windowHours: number;
  generatedAt: string;
  plansPerHour: number;
  savedPlans: number;
  startedRuns: number;
  latencyMs: { p50: number | null; p90: number | null };
  toolStructure: { total: number; valid: number; invalid: number; validRate: number | null };
  repairs: { totalRounds: number; runsWithRepairs: number; recovered: number; exhausted: number };
  blockedViolations: Record<string, number>;
  limitStops: { tools: number; time: number; repairs: number };
  model: {
    names: string[];
    calls: number;
    errors: number;
    timeouts: number;
    invalidRankings: number;
    promptTokens: number;
    completionTokens: number;
  };
  cost: {
    totalUsd: number;
    avgPerSavedPlanUsd: number;
    ceilingUsd: number;
    ceilingStatus: "ok" | "exceeded";
    sampleSavedRunIds: string[];
  };
  slos: SloStatus[];
  recentAlerts: AlertRow[];
};

type RunTrace = {
  runId: string;
  service: string;
  events: Record<string, unknown>[];
  alerts: AlertRow[];
};

const WINDOWS: Summary["window"][] = ["1h", "24h", "7d", "all"];

function formatIct(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour12: false,
  });
}

export default function ObservabilityPage() {
  const [accessKey, setAccessKey] = useState("");
  const [windowKey, setWindowKey] = useState<Summary["window"]>("24h");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [runQuery, setRunQuery] = useState("");
  const [runTrace, setRunTrace] = useState<RunTrace | null>(null);

  const loadSummary = useCallback(async (credential: string, range: Summary["window"]) => {
    const trimmed = credential.trim();
    if (!trimmed) {
      setError("Nhập mã đọc chỉ-xem (read-only access key) để xem dashboard.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/observability/summary?window=${range}`, {
        method: "GET",
        headers: { authorization: `Bearer ${trimmed}` },
        cache: "no-store",
      });
      if (!res.ok) {
        setSummary(null);
        setError(
          res.status === 503
            ? "Observability chưa được cấu hình trên máy chủ (503)."
            : `Không thể tải dữ liệu (HTTP ${res.status}).`,
        );
        return;
      }
      setSummary((await res.json()) as Summary);
    } catch {
      setError("Không thể kết nối tới API quan sát.");
    } finally {
      setLoading(false);
    }
  }, []);

  const inspectRun = useCallback(
    async (runId: string) => {
      const trimmedId = runId.trim();
      const trimmedKey = accessKey.trim();
      if (!trimmedKey || !trimmedId) return;
      setRunQuery(trimmedId);
      setError("");
      try {
        const res = await fetch(`/api/observability/runs/${encodeURIComponent(trimmedId)}`, {
          method: "GET",
          headers: { authorization: `Bearer ${trimmedKey}` },
          cache: "no-store",
        });
        if (!res.ok) {
          setRunTrace(null);
          setError(`Không tìm thấy trace cho Run ID (HTTP ${res.status}).`);
          return;
        }
        setRunTrace((await res.json()) as RunTrace);
      } catch {
        setError("Lỗi khi tra cứu trace theo Run ID.");
      }
    },
    [accessKey],
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paramValue = params.get("token")?.trim() ?? "";
    if (paramValue) {
      setAccessKey(paramValue);
      void loadSummary(paramValue, "24h");
    }
  }, [loadSummary]);

  const violationEntries = summary ? Object.entries(summary.blockedViolations) : [];

  return (
    <main className="shell obs-page">
      <div className="obs-header">
        <div>
          <span className="obs-badge">Read-only · Zero-cost self-hosted</span>
          <h1>Production Observability</h1>
          <p className="obs-subtitle">
            Logs, metrics, SLOs, alerts và trace theo Run ID cho AI Travel Planner. Chế độ chỉ đọc,
            không chứa PII, prompt hay secret.
          </p>
        </div>
      </div>

      <div className="obs-controls">
        <input
          type="password"
          className="obs-input"
          placeholder="Read-only access key"
          value={accessKey}
          onChange={(e) => setAccessKey(e.target.value)}
          aria-label="Read-only access key"
        />
        <button
          type="button"
          className="obs-btn"
          onClick={() => void loadSummary(accessKey, windowKey)}
          disabled={loading}
        >
          {loading ? "Đang tải..." : "Tải dữ liệu"}
        </button>
        {WINDOWS.map((range) => (
          <button
            key={range}
            type="button"
            className={`obs-btn obs-btn-ghost ${windowKey === range ? "obs-btn-active" : ""}`}
            onClick={() => {
              setWindowKey(range);
              if (accessKey.trim()) void loadSummary(accessKey, range);
            }}
          >
            {range}
          </button>
        ))}
      </div>

      {error && (
        <div className="obs-error" role="alert">
          {error}
        </div>
      )}

      {summary && (
        <>
          <p className="obs-detail">
            Service: <code>{summary.service}</code> · Window: <strong>{summary.window}</strong> (
            {summary.windowHours}h) · Updated: {formatIct(summary.generatedAt)} ICT
          </p>

          <section className="obs-grid" aria-label="Key production metrics">
            <article className="obs-card">
              <h3>Plans / hour</h3>
              <p className="obs-metric">{summary.plansPerHour}</p>
              <p className="obs-detail">
                Saved: {summary.savedPlans} · Started runs: {summary.startedRuns}
              </p>
            </article>
            <article className="obs-card">
              <h3>Latency (p50 / p90)</h3>
              <p className="obs-metric">
                {summary.latencyMs.p50 ?? "—"} / {summary.latencyMs.p90 ?? "—"} ms
              </p>
              <p className="obs-detail">Open request → Save (or latest stage)</p>
            </article>
            <article className="obs-card">
              <h3>Tool structure rate</h3>
              <p className="obs-metric">
                {summary.toolStructure.validRate === null
                  ? "—"
                  : `${summary.toolStructure.validRate}%`}
              </p>
              <p className="obs-detail">
                Valid: {summary.toolStructure.valid} / {summary.toolStructure.total} (invalid:{" "}
                {summary.toolStructure.invalid})
              </p>
            </article>
            <article className="obs-card">
              <h3>Repair rounds</h3>
              <p className="obs-metric">{summary.repairs.totalRounds}</p>
              <p className="obs-detail">
                Runs: {summary.repairs.runsWithRepairs} · Recovered: {summary.repairs.recovered} ·
                Exhausted: {summary.repairs.exhausted}
              </p>
            </article>
            <article className="obs-card">
              <h3>Blocked violations</h3>
              <p className="obs-metric">
                {violationEntries.reduce((sum, [, count]) => sum + count, 0)}
              </p>
              <p className="obs-detail">
                {violationEntries.length
                  ? violationEntries.map(([code, count]) => `${code}: ${count}`).join(" · ")
                  : "None"}
              </p>
            </article>
            <article className="obs-card">
              <h3>Safety limit stops</h3>
              <p className="obs-metric">
                {summary.limitStops.tools + summary.limitStops.time + summary.limitStops.repairs}
              </p>
              <p className="obs-detail">
                12-call: {summary.limitStops.tools} · 90s: {summary.limitStops.time} · Repairs:{" "}
                {summary.limitStops.repairs}
              </p>
            </article>
            <article className="obs-card">
              <h3>Model errors / timeouts</h3>
              <p className="obs-metric">
                {summary.model.errors} / {summary.model.timeouts}
              </p>
              <p className="obs-detail">
                Calls: {summary.model.calls} · Tokens: {summary.model.promptTokens} in /{" "}
                {summary.model.completionTokens} out
              </p>
              <p className="obs-detail">
                Models: {summary.model.names.length ? summary.model.names.join(", ") : "none"}
              </p>
            </article>
            <article className="obs-card">
              <h3>Cost vs ceiling</h3>
              <p className="obs-metric">${summary.cost.totalUsd.toFixed(4)}</p>
              <p className="obs-detail">
                Avg/plan: ${summary.cost.avgPerSavedPlanUsd.toFixed(4)} · Ceiling: $
                {summary.cost.ceilingUsd.toFixed(2)} ({summary.cost.ceilingStatus})
              </p>
            </article>
          </section>

          <section className="obs-section">
            <h2>SLOs</h2>
            <div className="obs-table-wrap">
              <table className="obs-table">
                <thead>
                  <tr>
                    <th>SLO</th>
                    <th>Target</th>
                    <th>Observed</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.slos.map((slo) => (
                    <tr key={slo.id}>
                      <td>{slo.name}</td>
                      <td>{slo.target}</td>
                      <td>{slo.observed}</td>
                      <td>
                        <span
                          className={`obs-pill ${
                            slo.status === "pass"
                              ? "obs-pass"
                              : slo.status === "breach"
                                ? "obs-breach"
                                : "obs-nodata"
                          }`}
                        >
                          {slo.status.toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="obs-section">
            <h2>Fired alerts</h2>
            <div className="obs-table-wrap">
              <table className="obs-table">
                <thead>
                  <tr>
                    <th>Time (ICT / UTC)</th>
                    <th>Rule</th>
                    <th>Severity</th>
                    <th>Run ID</th>
                    <th>Threshold vs Observed</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.recentAlerts.length ? (
                    summary.recentAlerts.map((alert) => (
                      <tr key={alert.id}>
                        <td>
                          {formatIct(alert.firedAt)}
                          <br />
                          <small>{alert.firedAt}</small>
                        </td>
                        <td>
                          <code>{alert.rule}</code>
                          <br />
                          <small>{alert.message}</small>
                        </td>
                        <td>
                          <span
                            className={`obs-pill ${
                              alert.severity === "critical" ? "obs-critical" : "obs-warning"
                            }`}
                          >
                            {alert.severity.toUpperCase()}
                          </span>
                        </td>
                        <td>
                          {alert.runId ? (
                            <button
                              type="button"
                              className="obs-link-btn"
                              onClick={() => void inspectRun(alert.runId ?? "")}
                            >
                              {alert.runId}
                            </button>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td>
                          {alert.threshold} → {alert.observed}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5}>Chưa có cảnh báo nào được kích hoạt.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="obs-section">
            <h2>Single Run ID trace inspector</h2>
            <div className="obs-controls">
              <input
                type="text"
                className="obs-input"
                placeholder="UUID (x-planner-run-id)"
                value={runQuery}
                onChange={(e) => setRunQuery(e.target.value)}
                aria-label="Run ID"
              />
              <button type="button" className="obs-btn" onClick={() => void inspectRun(runQuery)}>
                Tra cứu trace
              </button>
            </div>
            {runTrace && <pre className="obs-trace">{JSON.stringify(runTrace, null, 2)}</pre>}
          </section>
        </>
      )}
    </main>
  );
}
