import type { FailureReply } from "../shared/contract.ts";
import { failure } from "../shared/contract.ts";

const certificateCodes =
  /^(CERT_|ERR_TLS_CERT|DEPTH_ZERO_|SELF_SIGNED_|UNABLE_TO_)/;

export function describeFetchError(err: unknown, url: string): FailureReply {
  const cause = err instanceof Error && err.cause ? err.cause : err;
  const { code = "", name = "", message = "" } = (cause ?? {}) as {
    code?: string;
    name?: string;
    message?: string;
  };
  const { host, hostname, port } = new URL(url);

  if (certificateCodes.test(code)) {
    return failure("tls", describeCertificateError(code, host));
  }
  if (code.startsWith("ERR_SSL_") || code.startsWith("ERR_TLS_")) {
    return failure(
      "tls",
      `Couldn't connect securely to ${host}.`,
    );
  }
  if (name === "HTTPParserError" || code.startsWith("HPE_")) {
    return failure("bad-response", `Invalid HTTP response from ${host}.`);
  }
  if (code.startsWith("Z_") || code.startsWith("ERR__ERROR_")) {
    return failure(
      "bad-response",
      "Couldn't decompress the response.",
    );
  }
  if (message === "bad port") {
    return failure(
      "blocked-port",
      `Port ${port} is blocked.`,
      "url",
    );
  }
  if (message === "redirect count exceeded") {
    return failure("redirects", "Too many redirects.");
  }

  switch (code) {
    case "ECONNREFUSED":
      return failure(
        "refused",
        `Connection refused by ${host}.`,
      );
    case "ENOTFOUND":
    case "EAI_AGAIN":
      return failure("dns", `Couldn't find ${hostname}.`);
    case "EHOSTUNREACH":
    case "ENETUNREACH":
      return failure("unreachable", `Couldn't reach ${host}.`);
    case "ETIMEDOUT":
    case "UND_ERR_CONNECT_TIMEOUT":
    case "UND_ERR_HEADERS_TIMEOUT":
    case "UND_ERR_BODY_TIMEOUT":
      return failure("timeout", `Connection to ${host} timed out.`);
    case "ECONNRESET":
    case "EPIPE":
    case "UND_ERR_SOCKET":
      return failure(
        "closed",
        `Connection closed by ${host}.`,
      );
    case "UND_ERR_HEADERS_OVERFLOW":
      return failure("bad-response", "The response headers are too large.");
    case "UND_ERR_INVALID_ARG":
    case "UND_ERR_NOT_SUPPORTED":
    case "UND_ERR_REQ_CONTENT_LENGTH_MISMATCH":
      return failure(
        "invalid-header",
        `Invalid header: ${message}.`,
        "headers",
      );
    default:
      return failure("network", `Request failed: ${message || code}.`);
  }
}

function describeCertificateError(code: string, host: string): string {
  switch (code) {
    case "CERT_HAS_EXPIRED":
      return `The certificate for ${host} has expired.`;
    case "CERT_NOT_YET_VALID":
      return `The certificate for ${host} isn't valid yet.`;
    case "ERR_TLS_CERT_ALTNAME_INVALID":
      return `The certificate for ${host} is for a different name.`;
    default:
      return `The certificate for ${host} isn't trusted.`;
  }
}
