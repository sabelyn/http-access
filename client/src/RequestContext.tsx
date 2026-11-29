import type { ReactNode } from "react";
import { createContext, useContext, useState } from "react";
import type {
  ApiError,
  ApiRequest,
  ApiResponse,
  Method,
} from "../../shared/contract.ts";

export interface RequestFields {
  method: Method;
  url: string;
  headers: string;
  body: string;
}

interface DisplayedResponse {
  status: string;
  headers: string;
  body: string;
}

interface RequestContextValue {
  response: DisplayedResponse;
  send: (
    fields: RequestFields,
    setError: (message: string) => void,
  ) => Promise<void>;
}

const emptyResponse: DisplayedResponse = { status: "", headers: "", body: "" };

const RequestContext = createContext<RequestContextValue | null>(null);

export function RequestProvider({ children }: { children: ReactNode }) {
  const [response, setResponse] = useState(emptyResponse);

  const send: RequestContextValue["send"] = async (fields, setError) => {
    setResponse(emptyResponse);

    try {
      const request: ApiRequest = {
        method: fields.method,
        headers: parseField("headers", fields.headers),
        body: parseField("body", fields.body),
      };
      setResponse(format(await post(fields.url, request)));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <RequestContext value={{ send, response }}>{children}</RequestContext>
  );
}

export function useRequest(): RequestContextValue {
  const value = useContext(RequestContext);
  if (!value) {
    throw new Error("useRequest must be used inside a RequestProvider");
  }
  return value;
}

function parseField(name: string, text: string) {
  if (!text) {
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new Error(`Error in request ${name}: ${(err as Error).message}`);
  }
}

async function post(url: string, request: ApiRequest): Promise<ApiResponse> {
  const result = await fetch(`/api?${new URLSearchParams({ url })}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  const reply: ApiResponse | ApiError = await result.json();
  if ("error" in reply) {
    throw new Error(reply.error);
  }
  return reply;
}

function format(reply: ApiResponse): DisplayedResponse {
  return {
    status: `${reply.status} - ${reply.statusText}`,
    headers: JSON.stringify(reply.headers, null, 2),
    body: JSON.stringify(reply.data || {}, null, 2),
  };
}
