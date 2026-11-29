import { Router } from "express";
import type { ApiError, ApiRequest } from "../shared/contract.ts";
import { methods } from "../shared/contract.ts";
import sendRequest from "./sendRequest.ts";

const requestRouter = Router();

requestRouter.post("/", async (req, res) => {
  const { url } = req.query;
  const request = req.body as ApiRequest | undefined;

  if (typeof url !== "string") {
    res.status(400).send({ error: "No URL was given." } satisfies ApiError);
    return;
  }
  if (!request || !methods.includes(request.method)) {
    res.status(400).send({
      error: `Unrecognized HTTP method ${request?.method}.`,
    } satisfies ApiError);
    return;
  }

  try {
    res.send(await sendRequest(url, request));
  } catch (err) {
    res.status(400).send({
      error: `There was a problem with the request: ${describe(err)}`,
    } satisfies ApiError);
  }
});

function describe(err: unknown): string {
  if (!(err instanceof Error)) {
    return String(err);
  }
  if (err.cause instanceof Error) {
    const { code } = err.cause as NodeJS.ErrnoException;
    return err.cause.message || code || err.message;
  }
  return err.message;
}

export default requestRouter;
