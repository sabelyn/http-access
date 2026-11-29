import type { FailureReply, HeaderList, SendRequest } from "./contract.ts";
import {
  failure,
  maxRequestBytes,
  maxTimeoutMs,
  MEGABYTE,
} from "./contract.ts";

export interface PreparedRequest {
  kind: "prepared";
  url: string;
  headers: Headers;
  body: Uint8Array<ArrayBuffer> | undefined;
  notes: string[];
}

type Result<T> = { kind: "ok"; value: T } | FailureReply;

const ok = <T>(value: T): Result<T> => ({ kind: "ok", value });

export function prepare(request: SendRequest): PreparedRequest | FailureReply {
  const url = normalizeUrl(request.url);
  if (url.kind === "failure") {
    return url;
  }

  const { timeoutMs, method } = request;
  if (!(timeoutMs >= 1 && timeoutMs <= maxTimeoutMs)) {
    return failure(
      "invalid-timeout",
      `The timeout must be more than 0 and no more than ${maxTimeoutMs / 1000} seconds.`,
      "timeout",
    );
  }

  const notes: string[] = [];
  const canHaveBody = method !== "GET" && method !== "HEAD";
  if (!canHaveBody && request.body) {
    notes.push(
      `The body wasn't sent, because ${method} requests can't have one here.`,
    );
  }

  const body =
    canHaveBody && request.body
      ? new TextEncoder().encode(request.body)
      : undefined;
  if (body && body.length > maxRequestBytes) {
    return failure(
      "too-large",
      `The body is larger than the ${maxRequestBytes / MEGABYTE} MB limit.`,
      "body",
    );
  }

  const headers = buildHeaders(request.headers, body?.length ?? 0);
  if (headers.kind === "failure") {
    return headers;
  }
  if (body && !headers.value.has("content-type")) {
    headers.value.set("content-type", "application/json");
  }

  return {
    kind: "prepared",
    url: url.value,
    headers: headers.value,
    body,
    notes,
  };
}

export function normalizeUrl(input: string): Result<string> {
  const invalid = (message: string) => failure("invalid-url", message, "url");
  const text = input.trim();
  if (!text) {
    return invalid("Enter a URL.");
  }
  if (text.startsWith("/")) {
    return invalid("The URL needs a host, such as localhost:3000.");
  }

  const scheme = /^([a-z][a-z0-9+.-]*):(?:\/\/|(?!\d))/i.exec(text)?.[1];
  if (scheme && !/^https?$/i.test(scheme)) {
    return invalid(
      `Only http and https URLs can be sent. This one starts with "${scheme}:".`,
    );
  }

  let url: URL;
  try {
    url = new URL(scheme ? text : `http://${text}`);
  } catch {
    return invalid("That isn't a valid URL.");
  }
  if (url.username || url.password) {
    return invalid(
      "URLs can't include a username or password. Use an Authorization header instead.",
    );
  }
  return ok(url.href);
}

function buildHeaders(list: HeaderList, bodyLength: number): Result<Headers> {
  const invalid = (message: string) =>
    failure("invalid-header", message, "headers");
  const headers = new Headers();

  for (const [name, value] of list) {
    try {
      new Headers().append(name, "");
    } catch {
      return invalid(`"${name}" isn't a valid header name.`);
    }
    try {
      headers.append(name, value);
    } catch {
      return invalid(
        `The value of the ${name} header has characters that headers can't contain.`,
      );
    }
  }

  const contentLength = headers.get("content-length");
  if (contentLength !== null && contentLength !== String(bodyLength)) {
    return invalid(
      `The Content-Length header is ${contentLength}, but the body is ${bodyLength} bytes. You can leave it out to have it filled in.`,
    );
  }
  return ok(headers);
}
