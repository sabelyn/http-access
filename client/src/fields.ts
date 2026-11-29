import type {
  FailureReply,
  Method,
  SendRequest,
} from "../../shared/contract.ts";
import { defaultTimeoutMs } from "../../shared/contract.ts";
import { prepare } from "../../shared/prepare.ts";
import { parseHeaders } from "./headers.ts";
import { isJson } from "./json.ts";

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
  if ("kind" in headers) {
    return headers;
  }
  const { method, url, body, followRedirects, timeout } = fields;
  const timeoutMs = Number(timeout) * 1000;
  const request = { method, url, headers, body, followRedirects, timeoutMs };
  const prepared = prepare(request);
  return prepared.kind === "failure" ? prepared : request;
}

export function bodyNote({ method, headers, body }: RequestFields): string {
  if (!body || method === "GET" || method === "HEAD" || isJson(body)) {
    return "";
  }
  const list = parseHeaders(headers);
  const contentType =
    "kind" in list
      ? undefined
      : list.find(([name]) => name.toLowerCase() === "content-type")?.[1];
  const sentAsJson =
    contentType === undefined || /[/+]json\b/i.test(contentType);
  return sentAsJson
    ? "The body isn't valid JSON. It will still be sent as typed."
    : "";
}
