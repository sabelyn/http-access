import type { FailureReply, HeaderList, SendRequest } from "./contract.ts";
import {
  failure,
  headerFailure,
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
      `Enter a timeout up to ${maxTimeoutMs / 1000} seconds.`,
      "timeout",
    );
  }

  const notes: string[] = [];
  const canHaveBody = method !== "GET" && method !== "HEAD";
  if (!canHaveBody && request.body) {
    notes.push(
      `Body not sent with ${method}.`,
    );
  }

  const body =
    canHaveBody && request.body
      ? new TextEncoder().encode(request.body)
      : undefined;
  if (body && body.length > maxRequestBytes) {
    return failure(
      "too-large",
      `The body is over ${maxRequestBytes / MEGABYTE} MB.`,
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
    return invalid("Enter a full URL.");
  }

  const scheme = /^([a-z][a-z0-9+.-]*):(?:\/\/|(?!\d))/i.exec(text)?.[1];
  if (scheme && !/^https?$/i.test(scheme)) {
    return invalid(
      "Enter an http or https URL.",
    );
  }

  let url: URL;
  try {
    url = new URL(scheme ? text : `http://${text}`);
  } catch {
    return invalid("Invalid URL.");
  }
  if (url.username || url.password) {
    return invalid(
      "Remove the username and password from the URL.",
    );
  }
  return ok(url.href);
}

export function findHeader(list: HeaderList, name: string): number {
  return list.findIndex(header => header[0].toLowerCase() === name);
}

function buildHeaders(list: HeaderList, bodyLength: number): Result<Headers> {
  const headers = new Headers();

  for (const [index, [name, value]] of list.entries()) {
    if (!name && !value) {
      continue;
    }
    if (!name) {
      return headerFailure(
        `Enter a name for header ${index + 1}.`,
        index,
        "name",
      );
    }
    try {
      new Headers().append(name, "");
    } catch {
      return headerFailure(`Invalid header name: ${name}`, index, "name");
    }
    try {
      headers.append(name, value);
    } catch {
      return headerFailure(`Invalid value for ${name}.`, index, "value");
    }
  }

  const contentLength = headers.get("content-length");
  if (contentLength !== null && contentLength !== String(bodyLength)) {
    return headerFailure(
      `Content-Length should be ${bodyLength}.`,
      findHeader(list, "content-length"),
      "value",
    );
  }
  return ok(headers);
}
