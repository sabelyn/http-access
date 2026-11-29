import type { FailureReply, HeaderList } from "../../shared/contract.ts";
import { failure } from "../../shared/contract.ts";

export function parseHeaders(text: string): HeaderList | FailureReply {
  return text.trim().startsWith("{") ? parseJson(text) : parseLines(text);
}

const invalid = (message: string) =>
  failure("invalid-header", message, "headers");

function parseLines(text: string): HeaderList | FailureReply {
  const headers: HeaderList = [];
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) {
      continue;
    }
    const colon = line.indexOf(":");
    const name = line.slice(0, colon).trim();
    if (colon < 0 || !name) {
      return invalid(
        `Line ${index + 1} of the headers should be a name, a colon, and a value.`,
      );
    }
    headers.push([name, line.slice(colon + 1).trim()]);
  }
  return headers;
}

function parseJson(text: string): HeaderList | FailureReply {
  let value: object;
  try {
    value = JSON.parse(text);
  } catch {
    return invalid("The headers start like JSON, but aren't valid JSON.");
  }

  const headers: HeaderList = [];
  for (const [name, item] of Object.entries(value)) {
    if (!["string", "number", "boolean"].includes(typeof item)) {
      return invalid(`The value of the ${name} header must be text.`);
    }
    headers.push([name, String(item)]);
  }
  return headers;
}
