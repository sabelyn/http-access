import type { ReactNode } from "react";
import { createContext, useContext, useRef, useState } from "react";
import type { Reply } from "../../shared/contract.ts";
import Announcer from "./components/Announcer.tsx";
import type { RequestFields } from "./fields.ts";
import { toRequest } from "./fields.ts";
import { notesFor, summarize } from "./format.ts";
import { sendThroughServer } from "./transport.ts";

export type Phase = "idle" | "sending" | "slow";

interface RequestContextValue {
  reply: Reply | null;
  phase: Phase;
  send: (fields: RequestFields) => Promise<void>;
  cancel: () => void;
}

const slowAfterMs = 500;

const RequestContext = createContext<RequestContextValue | null>(null);

export function RequestProvider({ children }: { children: ReactNode }) {
  const [reply, setReply] = useState<Reply | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [announcement, setAnnouncement] = useState({ id: 0, text: "" });
  const current = useRef<AbortController | null>(null);

  const announce = (text: string) =>
    setAnnouncement(prev => ({ id: prev.id + 1, text }));

  const finish = (result: Reply) => {
    setReply(result);
    setPhase("idle");
    announce([summarize(result), ...notesFor(result)].join(" "));
  };

  const send = async (fields: RequestFields) => {
    current.current?.abort();
    current.current = null;

    const request = toRequest(fields);
    if ("kind" in request) {
      finish(request);
      return;
    }

    const controller = new AbortController();
    current.current = controller;
    setReply(null);
    setPhase("sending");
    const slow = setTimeout(() => {
      if (current.current === controller) {
        setPhase("slow");
        announce("Sending");
      }
    }, slowAfterMs);

    const result = await sendThroughServer(request, controller.signal);
    clearTimeout(slow);
    if (current.current === controller) {
      current.current = null;
      finish(result);
    }
  };

  const cancel = () => current.current?.abort();

  return (
    <RequestContext value={{ reply, phase, send, cancel }}>
      {children}
      <Announcer {...announcement} />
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
