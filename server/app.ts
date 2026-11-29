import type { ErrorRequestHandler, Express } from "express";
import express from "express";
import { failure, maxRequestBytes, MEGABYTE } from "../shared/contract.ts";
import guard from "./guard.ts";
import requestRouter from "./requestRouter.ts";

interface Options {
  publicDir: string;
  devOrigin?: string;
}

const handleError: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err.type === "entity.too.large") {
    const limit = `${maxRequestBytes / MEGABYTE} MB`;
    res
      .status(413)
      .send(
        failure("too-large", `The request is larger than the ${limit} limit.`),
      );
  } else if (err.status >= 400 && err.status < 500) {
    res
      .status(err.status)
      .send(
        failure("rejected", "The app sent a request the server can't read."),
      );
  } else {
    console.error(err);
    res
      .status(500)
      .send(failure("rejected", "Something went wrong in HTTP Access."));
  }
};

export default function createApp({ publicDir, devOrigin }: Options): Express {
  const app = express();
  app.use(guard(devOrigin));
  app.use(express.json({ limit: 2 * maxRequestBytes }));
  app.use("/api", requestRouter);
  app.use(express.static(publicDir));
  app.use(handleError);
  return app;
}
