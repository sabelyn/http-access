import type { RequestHandler } from "express";
import { failure } from "../shared/contract.ts";

export default function guard(devOrigin?: string): RequestHandler {
  return (req, res, next) => {
    const { host, origin } = req.headers;
    const { localPort } = req.socket;
    const suffix = localPort === 80 ? "" : `:${localPort}`;

    if (host !== `localhost${suffix}` && host !== `127.0.0.1${suffix}`) {
      res.status(403).send(failure("rejected", "Unrecognized Host header."));
      return;
    }
    if (req.method === "GET" || req.method === "HEAD") {
      next();
      return;
    }
    if (!origin || (origin !== `http://${host}` && origin !== devOrigin)) {
      res.status(403).send(failure("rejected", "Unrecognized Origin header."));
      return;
    }
    if (!req.is("application/json")) {
      res.status(415).send(failure("rejected", "Requests must be JSON."));
      return;
    }
    next();
  };
}
