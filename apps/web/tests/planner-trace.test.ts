import { randomUUID } from "node:crypto";
import { PassThrough, Readable } from "node:stream";
import type { NextApiRequest, NextApiResponse } from "next";
import { expect, it, vi } from "vitest";
import planner from "../pages/api/planner/[action]";

const request = vi.hoisted(() => vi.fn());
vi.mock("node:http", () => ({ request }));
vi.mock("node:https", () => ({ request }));

it("relays only the server-generated run ID and ignores a client-supplied ID", async () => {
  const header = "x-planner-run-id";
  const runId = randomUUID();
  for (const upstreamId of [runId, "invalid", undefined]) {
    const incoming = randomUUID();
    request.mockImplementation((_url, options, receive) => {
      expect(options.headers[header]).toBeUndefined();
      const upstream = new PassThrough();
      upstream.on("finish", () =>
        receive(
          Object.assign(Readable.from(["{}"]), {
            statusCode: 200,
            headers: { [header]: upstreamId },
          }),
        ),
      );
      return upstream;
    });
    const req = Object.assign(Readable.from(["{}"]), {
      method: "POST",
      query: { action: "propose" },
      socket: { remoteAddress: "127.0.0.1" },
      headers: { [header]: incoming, "content-type": "application/json" },
    });
    const res = Object.assign(new PassThrough(), { setHeader: vi.fn() });
    await planner(req as unknown as NextApiRequest, res as unknown as NextApiResponse);
    const forwarded = res.setHeader.mock.calls.filter(([name]) => name === header);
    expect(forwarded).toEqual(upstreamId === runId ? [[header, runId]] : []);
  }
});
