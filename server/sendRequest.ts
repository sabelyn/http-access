import type { ApiRequest, ApiResponse } from "../shared/contract.ts";

const bodyMethods = ["POST", "PUT", "PATCH"];

export default async function sendRequest(
  url: string,
  { method, headers, body }: ApiRequest,
): Promise<ApiResponse> {
  const outgoing = new Headers(headers);
  const init: RequestInit = { method, headers: outgoing };

  if (bodyMethods.includes(method)) {
    init.body = JSON.stringify(body || {});
    if (!outgoing.has("content-type")) {
      outgoing.set("content-type", "application/json");
    }
  }

  const response = await fetch(url, init);
  const responseHeaders: ApiResponse["headers"] = Object.fromEntries(
    response.headers,
  );
  const cookies = response.headers.getSetCookie();
  if (cookies.length > 0) {
    responseHeaders["set-cookie"] = cookies;
  }

  return {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders,
    data: parse(await response.text()),
  };
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
