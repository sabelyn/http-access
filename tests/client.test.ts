import { describe, expect, test } from "vitest";
import { describeBody } from "../client/src/body.ts";
import { emptyFields, toRequest } from "../client/src/fields.ts";
import {
  formatDuration,
  formatSize,
  notesFor,
  outcomeOf,
  summarize,
} from "../client/src/format.ts";
import { formatJson } from "../client/src/json.ts";
import type { ResponseReply } from "../shared/contract.ts";
import { failure } from "../shared/contract.ts";

const makeReply = (
  body: string | Uint8Array,
  contentType: string | null = null,
  rest: Partial<ResponseReply> = {},
): ResponseReply => {
  const bytes = Buffer.from(body as string);
  return {
    kind: "response",
    url: "http://localhost/",
    status: 200,
    statusText: "OK",
    headers: [],
    contentType,
    body: bytes.toString("base64"),
    size: bytes.length,
    truncated: false,
    durationMs: 85,
    redirected: false,
    notes: [],
    ...rest,
  };
};

describe("formatJson", () => {
  test.each([
    '{"a":[1,2,{"b":null}],"c":"d"}',
    '[[],{},[[]],{"a":{}}]',
    '"text"',
    "true",
    '"a\\"b\\\\"',
    '{"a:b,c":"{[]}"}',
    '["☃",""," "]',
  ])("matches JSON.stringify for %s", text => {
    expect(formatJson(text)).toBe(JSON.stringify(JSON.parse(text), null, 2));
  });

  test.each([
    ["12345678901234567890", "12345678901234567890"],
    ["[1.0,1e5,-0]", "[\n  1.0,\n  1e5,\n  -0\n]"],
    ['{"b":1,"10":2,"2":3}', '{\n  "b": 1,\n  "10": 2,\n  "2": 3\n}'],
    ['{"a":1,"a":2}', '{\n  "a": 1,\n  "a": 2\n}'],
    ['"\\u0041"', '"\\u0041"'],
    [' { "a" :\t1 }\r\n', '{\n  "a": 1\n}'],
    ["[ ]", "[]"],
  ])("formats %j without changing its values", (text, expected) => {
    expect(formatJson(text)).toBe(expected);
  });

  test.each(["", "{bad", "hello", "{'a':1}", "[1,]"])(
    "leaves %j alone",
    text => {
      expect(formatJson(text)).toBeNull();
    },
  );

  test("gives up on extreme nesting", () => {
    expect(formatJson("[".repeat(5000) + "]".repeat(5000))).toBeNull();
  });

  test("handles a 5 MB string", () => {
    const text = JSON.stringify(["x\\".repeat(1_700_000)]);
    expect(formatJson(text)?.length).toBe(text.length + 4);
  });
});

describe("describeBody", () => {
  test("says when the body is empty", () => {
    expect(describeBody(makeReply(""))).toBe("Empty response");
  });

  test.each(["0", "false", "null", '""'])("shows %s", text => {
    expect(describeBody(makeReply(text, "application/json"))).toBe(text);
  });

  test("formats JSON, whatever its type", () => {
    for (const type of ["application/json", "text/plain", null]) {
      expect(describeBody(makeReply('{"a":1}', type))).toBe('{\n  "a": 1\n}');
    }
  });

  test.each([
    ["<p>Hi</p>\n", "text/html"],
    ['say "hi"', "text/plain"],
    ["plain", null],
    ["<svg/>", "image/svg+xml"],
    ["a=b", "application/x-www-form-urlencoded"],
    ["{bad", "application/json"],
    ["some text", "application/octet-stream"],
  ])("shows %j as is", (text, type) => {
    expect(describeBody(makeReply(text, type))).toBe(text);
  });

  test.each([
    ["png", "image/png"],
    ["%PDF-1.7", "application/pdf"],
    [new Uint8Array([0xff, 0xfe, 0xfd]), "application/octet-stream"],
    [new Uint8Array([65, 0, 66]), "application/octet-stream"],
  ])("describes binary data", (bytes, type) => {
    const text = describeBody(makeReply(bytes, type));
    expect(text).toContain("Binary data");
    expect(text).toContain(type);
  });

  test("describes binary data of unknown type", () => {
    const text = describeBody(makeReply(new Uint8Array([0xff])));
    expect(text).toContain("unknown type, 1 byte");
  });

  test("uses the charset", () => {
    const bytes = new Uint8Array([0xe9]);
    for (const charset of ["iso-8859-1", '"iso-8859-1"; x=y']) {
      const type = `text/plain; charset=${charset}`;
      expect(describeBody(makeReply(bytes, type))).toBe("é");
    }
  });

  test("falls back to UTF-8 for a charset it doesn't know", () => {
    const type = "text/plain; charset=nonsense";
    expect(describeBody(makeReply("é", type))).toBe("é");
  });

  test("shows text cut off partway through a character", () => {
    const bytes = Buffer.from("aé").subarray(0, 2);
    const reply = makeReply(bytes, null, { truncated: true });
    expect(describeBody(reply)).toBe("a");
  });
});

describe("summaries", () => {
  test.each([
    [0, "0 bytes"],
    [1, "1 byte"],
    [1023, "1023 bytes"],
    [1024, "1 KB"],
    [1229, "1.2 KB"],
    [1024 * 1024 - 1, "1 MB"],
    [5 * 1024 * 1024, "5 MB"],
  ])("format %i bytes", (bytes, expected) => {
    expect(formatSize(bytes)).toBe(expected);
  });

  test.each([
    [0, "0 milliseconds"],
    [1, "1 millisecond"],
    [999, "999 milliseconds"],
    [1000, "1 second"],
    [1500, "1.5 seconds"],
  ])("format %i milliseconds", (ms, expected) => {
    expect(formatDuration(ms)).toBe(expected);
  });

  test.each([
    [makeReply("x".repeat(1229)), "200 OK, 1.2 KB, 85 milliseconds"],
    [
      makeReply("", null, { status: 204, statusText: "No Content" }),
      "204 No Content, empty, 85 milliseconds",
    ],
    [
      makeReply("", null, {
        status: 302,
        statusText: "Found",
        headers: [["location", "/x"]],
      }),
      "302 Found, redirects to /x, empty, 85 milliseconds",
    ],
    [
      makeReply("", null, { status: 201, statusText: "", headers: [["location", "/x"]] }),
      "201, empty, 85 milliseconds",
    ],
    [failure("refused", "Connection refused."), "Connection refused."],
  ])("describe the reply: %#", (reply, expected) => {
    expect(summarize(reply)).toBe(expected);
  });

  test.each([
    [200, "good"],
    [204, "good"],
    [299, "good"],
    [300, "moved"],
    [304, "moved"],
    [399, "moved"],
    [400, "bad"],
    [599, "bad"],
  ])("a %i is %s", (status, expected) => {
    expect(outcomeOf(makeReply("", null, { status }))).toBe(expected);
  });

  test("a failure is bad", () => {
    expect(outcomeOf(failure("refused", "Connection refused."))).toBe("bad");
  });

  test("long URLs are cut short", () => {
    const headers: ResponseReply["headers"] = [["location", "/" + "x".repeat(5000)]];
    expect(summarize(makeReply("", null, { status: 302, headers })).length).toBeLessThan(300);
    const reply = makeReply("", null, { redirected: true, url: "x".repeat(5000) });
    expect(notesFor(reply)[0]?.length).toBeLessThan(300);
  });

  test("notes say where a followed redirect ended up", () => {
    const reply = makeReply("", null, { redirected: true, notes: ["A."] });
    expect(notesFor(reply)).toEqual(["A.", "Redirected to http://localhost/."]);
  });
});

test.each([
  [{ url: "" }, "url"],
  [{ url: "ftp://a" }, "url"],
  [{ timeout: "" }, "timeout"],
  [{ timeout: "abc" }, "timeout"],
  [{ timeout: "0" }, "timeout"],
])("toRequest catches %j before it is sent", (fields, field) => {
  const request = toRequest({ ...emptyFields, url: "localhost", ...fields });
  expect(request).toMatchObject({ kind: "failure", field });
});

describe("toRequest headers", () => {
  const send = (...headers: [string, string][]) =>
    toRequest({
      ...emptyFields,
      url: "localhost",
      headers: headers.map(([name, value], i) => ({ id: i + 7, name, value })),
    });

  test("are trimmed, in order, and keep duplicates", () => {
    expect(send([" a ", " 1 "], ["b", ""], ["a", "2:3"])).toMatchObject({
      headers: [["a", "1"], ["b", ""], ["a", "2:3"]],
    });
  });

  test("can be left blank", () => {
    expect(send([" ", ""])).toMatchObject({ url: "localhost" });
  });

  test.each([
    [["", "x"], "name", "Enter a name for header 3."],
    [["bad name", "x"], "name", "Invalid header name"],
    [["a", "☃"], "value", "Invalid value for a."],
    [["content-length", "5"], "value", "Content-Length should be 0."],
  ] as const)("errors point at the right part of %j", ([name, value], part, message) => {
    const result = send(["a", "1"], ["", ""], [name, value]);
    expect(result).toMatchObject({
      field: "headers",
      header: { index: 2, part },
      message: expect.stringContaining(message),
    });
  });
});
