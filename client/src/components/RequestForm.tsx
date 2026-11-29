import type { ChangeEvent, SubmitEvent } from "react";
import { useState } from "react";
import { methods } from "../../../shared/contract.ts";
import type { RequestFields } from "../RequestContext.tsx";
import { useRequest } from "../RequestContext.tsx";
import "./RequestForm.css";

const emptyRequest: RequestFields = {
  method: "GET",
  url: "",
  headers: "",
  body: "",
};

export default function RequestForm() {
  const { send } = useRequest();
  const [fields, setFields] = useState(emptyRequest);
  const [error, setError] = useState("");

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;
    setFields(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    void send(fields, setError);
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
              type="url"
              name="url"
              value={fields.url}
              onChange={handleChange}
              required
            />
          </label>
          <button>Send</button>
        </div>
        {error && (
          <div className="error" role="alert">
            {error}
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
      </form>
    </div>
  );
}
