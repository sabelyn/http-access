import type {
  FailureReply,
  HeaderList,
  HeaderPart,
  Method,
  SendRequest,
} from "../../shared/contract.ts";
import { defaultTimeoutMs } from "../../shared/contract.ts";
import { prepare } from "../../shared/prepare.ts";

export interface HeaderRow {
  id: number;
  name: string;
  value: string;
}

export interface RequestFields {
  method: Method;
  url: string;
  headers: HeaderRow[];
  body: string;
  followRedirects: boolean;
  timeout: string;
}

export const emptyFields: RequestFields = {
  method: "GET",
  url: "",
  headers: [],
  body: "",
  followRedirects: false,
  timeout: String(defaultTimeoutMs / 1000),
};

export const headerInputId = (id: number, part: HeaderPart) =>
  `header-${part}-${id}`;

export function toRequest(fields: RequestFields): SendRequest | FailureReply {
  const headers: HeaderList = fields.headers.map(row => [
    row.name.trim(),
    row.value.trim(),
  ]);
  const { method, url, body, followRedirects, timeout } = fields;
  const timeoutMs = Number(timeout) * 1000;
  const request = { method, url, headers, body, followRedirects, timeoutMs };
  const prepared = prepare(request);
  return prepared.kind === "failure" ? prepared : request;
}
