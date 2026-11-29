import type { ChangeEvent, SubmitEvent } from "react";
import { useState } from "react";
import { maxTimeoutMs, methods } from "../../../shared/contract.ts";
import { emptyFields } from "../fields.ts";
import { useRequest } from "../RequestContext.tsx";
import "./RequestForm.css";

export default function RequestForm() {
  const { reply, sending, send, cancel } = useRequest();
  const [fields, setFields] = useState(emptyFields);

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;
    setFields(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    void send(fields);
  };

  return (
    <div id="request">
      <h2>Request</h2>
      <form onSubmit={handleSubmit}>
        <div id="main-request">
          <label>
            <h3>Method</h3>
            <select name="method" value={fields.method} onChange={handleChange}>
              {methods.map(m => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <label>
            <h3>Endpoint</h3>
            <input
              type="text"
              inputMode="url"
              autoCapitalize="off"
              autoComplete="off"
              spellCheck="false"
              name="url"
              value={fields.url}
              onChange={handleChange}
              required
            />
          </label>
          <button>Send</button>
          <button type="button" aria-disabled={!sending} onClick={cancel}>
            Cancel
          </button>
        </div>
        {reply?.kind === "failure" && (
          <div className="error" role="alert">
            {reply.message}
          </div>
        )}
        <label className="block">
          <h3>Request Body</h3>
          <textarea
            name="body"
            value={fields.body}
            onChange={handleChange}
            spellCheck="false"
          />
        </label>
        <label className="block">
          <h3>Request Headers</h3>
          <textarea
            name="headers"
            value={fields.headers}
            onChange={handleChange}
            spellCheck="false"
          />
        </label>
        <h3>Options</h3>
        <label className="block">
          <input
            type="checkbox"
            checked={fields.followRedirects}
            onChange={e =>
              setFields(prev => ({ ...prev, followRedirects: e.target.checked }))
            }
          />
          Follow redirects
        </label>
        <label className="block">
          Timeout in seconds{" "}
          <input
            type="number"
            name="timeout"
            min="0.1"
            max={maxTimeoutMs / 1000}
            step="any"
            value={fields.timeout}
            onChange={handleChange}
            required
          />
        </label>
      </form>
    </div>
  );
}
