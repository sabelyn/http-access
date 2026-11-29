import type { ReactNode } from "react";
import { createContext, useContext, useRef, useState } from "react";
import type { Reply } from "../../shared/contract.ts";
import type { RequestFields } from "./fields.ts";
import { toRequest } from "./fields.ts";
import { sendThroughServer } from "./transport.ts";

interface RequestContextValue {
  reply: Reply | null;
  sending: boolean;
  send: (fields: RequestFields) => Promise<void>;
  cancel: () => void;
}

const RequestContext = createContext<RequestContextValue | null>(null);

export function RequestProvider({ children }: { children: ReactNode }) {
  const [reply, setReply] = useState<Reply | null>(null);
  const [sending, setSending] = useState(false);
  const current = useRef<AbortController | null>(null);

  const send = async (fields: RequestFields) => {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;

    setReply(null);
    setSending(true);
    const request = toRequest(fields);
    const result =
      "kind" in request
        ? request
        : await sendThroughServer(request, controller.signal);

    if (current.current === controller) {
      current.current = null;
      setReply(result);
      setSending(false);
    }
  };

  const cancel = () => current.current?.abort();

  return (
    <RequestContext value={{ reply, sending, send, cancel }}>
      {children}
    </RequestContext>
  );
}

export function useRequest(): RequestContextValue {
  const value = useContext(RequestContext);
  if (!value) {
    throw new Error("useRequest must be used inside a RequestProvider");
  }
  return value;
}
