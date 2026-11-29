import type { ChangeEvent, SubmitEvent } from "react";
import { useEffect, useRef, useState } from "react";
import type { RequestField } from "../../../shared/contract.ts";
import { methods } from "../../../shared/contract.ts";
import { bodyNote, emptyFields } from "../fields.ts";
import { useRequest } from "../RequestContext.tsx";
import "./RequestForm.css";

export default function RequestForm() {
  const { reply, phase, send, cancel } = useRequest();
  const [fields, setFields] = useState(emptyFields);
  const [note, setNote] = useState("");
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const onLink = e.target instanceof Element && e.target.closest("a");
      if (e.key === "Enter" && e.ctrlKey && !onLink) {
        e.preventDefault();
        if (!e.repeat) {
          form.current?.requestSubmit();
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;
    setFields(prev => ({ ...prev, [name]: value }));
  };

  const updateNote = () => setNote(bodyNote(fields));

  const handleSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    updateNote();
    void send(fields);
  };

  const failed = reply?.kind === "failure" ? reply : null;
  const errorId = (field: RequestField) => `${field}-error`;
  const fieldProps = (field: RequestField, ...descriptions: string[]) => {
    const invalid = failed?.field === field;
    const ids = invalid ? [errorId(field), ...descriptions] : descriptions;
    return {
      id: field,
      name: field,
      value: fields[field],
      onChange: handleChange,
      spellCheck: false,
      autoCapitalize: "off",
      autoComplete: "off",
      "aria-invalid": invalid || undefined,
      "aria-describedby": ids.join(" ") || undefined,
    };
  };
  const fieldError = (field: RequestField) =>
    failed?.field === field && (
      <p id={errorId(field)} className="error">
        {failed.message}
      </p>
    );

  return (
    <div id="request">
      <h2>Request</h2>
      <form ref={form} onSubmit={handleSubmit} onBlur={updateNote}>
        <div id="main-request">
          <div>
            <h3>
              <label htmlFor="method">Method</label>
            </h3>
            <select
              id="method"
              name="method"
              value={fields.method}
              onChange={handleChange}
            >
              {methods.map(m => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <h3>
              <label htmlFor="url">Endpoint</label>
            </h3>
            <input
              type="text"
              inputMode="url"
              aria-required="true"
              {...fieldProps("url")}
            />
            {fieldError("url")}
          </div>
          <button>Send</button>
          <button
            type="button"
            aria-disabled={phase === "idle"}
            onClick={cancel}
          >
            Cancel
          </button>
        </div>
        {failed && !failed.field && <p className="error">{failed.message}</p>}
        <h3>
          <label htmlFor="body">Request Body</label>
        </h3>
        <textarea
          {...fieldProps("body", ...(note ? ["body-note"] : []), "body-hint")}
        />
        {fieldError("body")}
        {note && <p id="body-note">{note}</p>}
        <p id="body-hint">Sent as typed, as JSON by default.</p>
        <h3>
          <label htmlFor="headers">Request Headers</label>
        </h3>
        <textarea {...fieldProps("headers", "headers-hint")} />
        {fieldError("headers")}
        <p id="headers-hint">One per line, as Name: value.</p>
        <h3>Options</h3>
        <p>
          <input
            type="checkbox"
            id="follow-redirects"
            checked={fields.followRedirects}
            onChange={e =>
              setFields(prev => ({ ...prev, followRedirects: e.target.checked }))
            }
          />
          <label htmlFor="follow-redirects">Follow redirects</label>
        </p>
        <p>
          <label htmlFor="timeout">Timeout in seconds</label>{" "}
          <input type="text" inputMode="decimal" {...fieldProps("timeout")} />
        </p>
        {fieldError("timeout")}
      </form>
    </div>
  );
}
