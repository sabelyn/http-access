import type { Reply, SendRequest } from "../shared/contract.ts";
import { failure, maxResponseBytes, MEGABYTE } from "../shared/contract.ts";
import { prepare } from "../shared/prepare.ts";
import { describeFetchError } from "./failures.ts";

const refusedHeaders = ["expect", "keep-alive", "transfer-encoding", "upgrade"];

export default async function sendRequest(
  request: SendRequest,
  canceled: AbortSignal,
): Promise<Reply> {
  const prepared = prepare(request);
  if (prepared.kind === "failure") {
    return prepared;
  }

  const { url, headers, body, notes } = prepared;
  const refused = refusedHeaders.find(name => headers.has(name));
  if (refused) {
    return failure(
      "invalid-header",
      `The ${refused} header can't be sent, because fetch doesn't support it.`,
      "headers",
    );
  }
  const host = headers.get("host");
  if (host !== null && host.toLowerCase() !== new URL(url).host) {
    return failure(
      "invalid-header",
      "The Host header can't be changed, because fetch always takes it from the URL.",
      "headers",
    );
  }
  if (headers.has("sec-fetch-mode")) {
    notes.push("The Sec-Fetch-Mode header was replaced, because fetch sets it.");
  }
  if (!headers.has("user-agent")) {
    headers.set("user-agent", "http-access");
  }

  const timedOut = AbortSignal.timeout(Math.ceil(request.timeoutMs));
  const start = performance.now();

  try {
    const response = await fetch(url, {
      method: request.method,
      headers,
      body,
      redirect: request.followRedirects ? "follow" : "manual",
      signal: AbortSignal.any([canceled, timedOut]),
    });
    const { bytes, truncated } = await readBody(response);
    if (truncated) {
      notes.push(
        `The response is larger than ${maxResponseBytes / MEGABYTE} MB, so only the first ${maxResponseBytes / MEGABYTE} MB is included.`,
      );
    }

    return {
      kind: "response",
      url: response.url || url,
      status: response.status,
      statusText: response.statusText,
      headers: [...response.headers],
      contentType: response.headers.get("content-type"),
      body: bytes.toString("base64"),
      size: bytes.length,
      truncated,
      durationMs: Math.round(performance.now() - start),
      redirected: response.redirected,
      notes,
    };
  } catch (err) {
    if (canceled.aborted) {
      return failure("canceled", "The request was canceled.");
    }
    if (timedOut.aborted) {
      return failure(
        "timeout",
        `No complete response within ${request.timeoutMs / 1000} seconds.`,
      );
    }
    return describeFetchError(err, url);
  }
}

async function readBody(response: Response) {
  const chunks: Uint8Array[] = [];
  let size = 0;
  let truncated = false;

  for await (const chunk of response.body ?? []) {
    const room = maxResponseBytes - size;
    chunks.push(chunk.subarray(0, room));
    size += Math.min(chunk.length, room);
    if (chunk.length > room) {
      truncated = true;
      break;
    }
  }
  return { bytes: Buffer.concat(chunks, size), truncated };
}
