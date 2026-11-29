import type { ErrorRequestHandler, Express } from "express";
import express from "express";
import type { ApiError } from "../shared/contract.ts";
import requestRouter from "./requestRouter.ts";

const handleError: ErrorRequestHandler = (err, _req, res, _next) => {
  console.error(err.message);
  res
    .status(err.status ?? 500)
    .send({ error: err.message } satisfies ApiError);
};

export default function createApp(publicDir: string): Express {
  const app = express();
  app.use(express.json());
  app.use("/api", requestRouter);
  app.use(express.static(publicDir));
  app.use(handleError);
  return app;
}
