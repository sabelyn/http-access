import type { Reply, SendRequest } from "../../shared/contract.ts";
import { failure } from "../../shared/contract.ts";

export type Transport = (
  request: SendRequest,
  signal: AbortSignal,
) => Promise<Reply>;

export const sendThroughServer: Transport = async (request, signal) => {
  try {
    const result = await fetch("/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal,
    });
    return (await result.json()) as Reply;
  } catch {
    return signal.aborted
      ? failure("canceled", "The request was canceled.")
      : failure(
          "app-unavailable",
          "Couldn't reach HTTP Access itself. Check that it is still running.",
        );
  }
};
