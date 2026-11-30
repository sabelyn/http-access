export const methods = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
] as const;

export type Method = (typeof methods)[number];

export type HeaderList = [name: string, value: string][];

export const MEGABYTE = 1024 * 1024;
export const maxRequestBytes = 10 * MEGABYTE;
export const maxResponseBytes = 5 * MEGABYTE;
export const defaultTimeoutMs = 30_000;
export const maxTimeoutMs = 240_000;

export interface SendRequest {
  method: Method;
  url: string;
  headers: HeaderList;
  body: string;
  followRedirects: boolean;
  timeoutMs: number;
}

export interface ResponseReply {
  kind: "response";
  url: string;
  status: number;
  statusText: string;
  headers: HeaderList;
  contentType: string | null;
  body: string;
  size: number;
  truncated: boolean;
  durationMs: number;
  redirected: boolean;
  notes: string[];
}

export type FailureReason =
  | "invalid-url"
  | "invalid-header"
  | "invalid-timeout"
  | "blocked-port"
  | "too-large"
  | "refused"
  | "dns"
  | "unreachable"
  | "timeout"
  | "canceled"
  | "tls"
  | "closed"
  | "bad-response"
  | "redirects"
  | "network"
  | "rejected"
  | "app-unavailable";

export type RequestField = "url" | "headers" | "body" | "timeout";

export type HeaderPart = "name" | "value";

export interface HeaderLocation {
  index: number;
  part: HeaderPart;
}

export interface FailureReply {
  kind: "failure";
  reason: FailureReason;
  message: string;
  field?: RequestField;
  header?: HeaderLocation;
}

export type Reply = ResponseReply | FailureReply;

export function failure(
  reason: FailureReason,
  message: string,
  field?: RequestField,
): FailureReply {
  return { kind: "failure", reason, message, ...(field && { field }) };
}

export function headerFailure(
  message: string,
  index: number,
  part: HeaderPart,
): FailureReply {
  return {
    ...failure("invalid-header", message, "headers"),
    header: { index, part },
  };
}

export function parseSendRequest(value: unknown): SendRequest | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const { method, url, headers, body, followRedirects, timeoutMs } =
    value as Record<keyof SendRequest, unknown>;
  const isHeader = (header: unknown) =>
    Array.isArray(header) &&
    header.length === 2 &&
    header.every(part => typeof part === "string");

  const valid =
    methods.includes(method as Method) &&
    typeof url === "string" &&
    Array.isArray(headers) &&
    headers.every(isHeader) &&
    typeof body === "string" &&
    typeof followRedirects === "boolean" &&
    typeof timeoutMs === "number";
  return valid ? (value as SendRequest) : null;
}
