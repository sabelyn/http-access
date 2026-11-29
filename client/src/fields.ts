import type {
  FailureReply,
  HeaderList,
  Method,
  SendRequest,
} from "../../shared/contract.ts";
import { defaultTimeoutMs, failure } from "../../shared/contract.ts";

export interface RequestFields {
  method: Method;
  url: string;
  headers: string;
  body: string;
  followRedirects: boolean;
  timeout: string;
}

export const emptyFields: RequestFields = {
  method: "GET",
  url: "",
  headers: "",
  body: "",
  followRedirects: false,
  timeout: String(defaultTimeoutMs / 1000),
};

export function toRequest(fields: RequestFields): SendRequest | FailureReply {
  const headers = parseHeaders(fields.headers);
  if (!headers) {
    return failure(
      "invalid-header",
      "The request headers must be a JSON object, with text or numbers as values.",
      "headers",
    );
  }
  const { method, url, body, followRedirects, timeout } = fields;
  const timeoutMs = Number(timeout) * 1000;
  return { method, url, headers, body, followRedirects, timeoutMs };
}

function parseHeaders(text: string): HeaderList | null {
  if (!text.trim()) {
    return [];
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  const entries = Object.entries(value);
  const valid = entries.every(([, v]) =>
    ["string", "number", "boolean"].includes(typeof v),
  );
  return valid ? entries.map(([name, v]) => [name, String(v)]) : null;
}
