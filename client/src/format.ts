import type { Reply } from "../../shared/contract.ts";

const oneDecimal = (n: number) => String(Math.round(n * 10) / 10);

const maxUrlLength = 200;

const shorten = (url: string) =>
  url.length > maxUrlLength ? `${url.slice(0, maxUrlLength)}…` : url;

export function formatSize(bytes: number): string {
  if (bytes < 1024) {
    return bytes === 1 ? "1 byte" : `${bytes} bytes`;
  }
  const kilobytes = oneDecimal(bytes / 1024);
  return Number(kilobytes) < 1024
    ? `${kilobytes} KB`
    : `${oneDecimal(bytes / 1024 / 1024)} MB`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) {
    return ms === 1 ? "1 millisecond" : `${ms} milliseconds`;
  }
  const seconds = oneDecimal(ms / 1000);
  return seconds === "1" ? "1 second" : `${seconds} seconds`;
}

export function outcomeOf(reply: Reply): "good" | "moved" | "bad" {
  if (reply.kind === "failure" || reply.status >= 400) {
    return "bad";
  }
  return reply.status >= 300 ? "moved" : "good";
}

export function summarize(reply: Reply): string {
  if (reply.kind === "failure") {
    return reply.message;
  }
  const { status, statusText, headers, size, durationMs } = reply;
  const location = headers.find(([name]) => name === "location")?.[1];
  const parts = [`${status} ${statusText}`.trim()];
  if (status >= 300 && status < 400 && location) {
    parts.push(`redirects to ${shorten(location)}`);
  }
  parts.push(
    size === 0 ? "empty" : formatSize(size),
    formatDuration(durationMs),
  );
  return parts.join(", ");
}

export function notesFor(reply: Reply): string[] {
  if (reply.kind === "failure") {
    return [];
  }
  return reply.redirected
    ? [...reply.notes, `Redirected to ${shorten(reply.url)}.`]
    : reply.notes;
}
