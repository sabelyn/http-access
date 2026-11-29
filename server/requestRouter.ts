import { Router } from "express";
import { failure, parseSendRequest } from "../shared/contract.ts";
import sendRequest from "./sendRequest.ts";

const requestRouter = Router();

requestRouter.post("/", async (req, res) => {
  const request = parseSendRequest(req.body);
  if (!request) {
    res
      .status(400)
      .send(failure("rejected", "Invalid request."));
    return;
  }

  const controller = new AbortController();
  res.on("close", () => controller.abort());
  res.send(await sendRequest(request, controller.signal));
});

export default requestRouter;
