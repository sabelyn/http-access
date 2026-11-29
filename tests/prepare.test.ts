import { expect, test } from "vitest";
import { parseSendRequest } from "../shared/contract.ts";
import { normalizeUrl } from "../shared/prepare.ts";
import { makeRequest } from "./helpers.ts";

test.each([
  ["http://example.com/a", "http://example.com/a"],
  ["HTTPS://example.com/a", "https://example.com/a"],
  ["  http://example.com/  ", "http://example.com/"],
  ["localhost:3000/x", "http://localhost:3000/x"],
  ["localhost", "http://localhost/"],
  ["127.0.0.1:8080", "http://127.0.0.1:8080/"],
  ["[::1]:3000/x", "http://[::1]:3000/x"],
  ["example.com/a?b=c:d", "http://example.com/a?b=c:d"],
  ["example.com?next=http://b.com", "http://example.com/?next=http://b.com"],
  ["http://a.com/?q=100%", "http://a.com/?q=100%"],
  ["http://a.com/?q=100%25", "http://a.com/?q=100%25"],
  ["http://a.com/?q=a%2520b", "http://a.com/?q=a%2520b"],
])("normalizes %s", (input, value) => {
  expect(normalizeUrl(input)).toEqual({ kind: "ok", value });
});

test.each([
  "",
  "   ",
  "/path",
  "//host/path",
  "http://",
  "http://a b/",
  "localhost:99999",
  "data:text/plain,hi",
  "file:///etc/passwd",
  "file:/etc/passwd",
  "ftp://example.com",
  "javascript:alert(1)",
  "http://user:pass@example.com",
  "http://user@example.com",
  "user:pass@example.com",
])("rejects %j", input => {
  expect(normalizeUrl(input)).toMatchObject({
    kind: "failure",
    reason: "invalid-url",
    field: "url",
  });
});

test.each([
  null,
  "text",
  [],
  {},
  { ...makeRequest(), method: "BREW" },
  { ...makeRequest(), method: "get" },
  { ...makeRequest(), url: 5 },
  { ...makeRequest(), headers: { a: "b" } },
  { ...makeRequest(), headers: [["a"]] },
  { ...makeRequest(), headers: [["a", 1]] },
  { ...makeRequest(), body: {} },
  { ...makeRequest(), timeoutMs: "5" },
])("doesn't accept %j as a request", value => {
  expect(parseSendRequest(value)).toBeNull();
});

test("accepts a valid request", () => {
  const request = makeRequest({ url: "a.com", headers: [["a", "b"]] });
  expect(parseSendRequest(request)).toBe(request);
});
