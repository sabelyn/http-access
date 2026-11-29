import type { ResponseReply } from "../../shared/contract.ts";
import { formatSize } from "./format.ts";
import { formatJson } from "./json.ts";

const textType =
  /^text\/|[/+](json|xml|yaml|x-yaml|javascript|ecmascript|x-www-form-urlencoded|graphql)\b/i;
const binaryType = /^(image|audio|video|font)\/|\/(pdf|zip|gzip)\b/i;

export function describeBody(reply: ResponseReply): string {
  if (reply.size === 0) {
    return "The response body is empty.";
  }
  const text = decode(reply);
  if (text === null) {
    const type = reply.contentType ?? "unknown type";
    return `The response body is binary, so it isn't shown. It is ${formatSize(reply.size)} of ${type}.`;
  }
  return formatJson(text) ?? text;
}

function decode(reply: ResponseReply): string | null {
  const type = reply.contentType ?? "";
  const isText = textType.test(type);
  if (!isText && binaryType.test(type)) {
    return null;
  }

  const bytes = toBytes(reply.body);
  if (isText) {
    const charset = /charset="?([^\s;"]+)/i.exec(type)?.[1];
    return decodeAs(charset, bytes) ?? decodeAs("utf-8", bytes);
  }
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes, {
      stream: reply.truncated,
    });
    return text.includes("\0") ? null : text;
  } catch {
    return null;
  }
}

function decodeAs(
  charset: string | undefined,
  bytes: Uint8Array<ArrayBuffer>,
): string | null {
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return null;
  }
}

function toBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
