import { useRequest } from "../RequestContext.tsx";
import "./ResponseDisplay.css";

export default function ResponseDisplay() {
  const { response } = useRequest();

  return (
    <div id="response">
      <h2>Response</h2>
      <label id="status">
        <h3>Status</h3>
        <input
          type="text"
          value={response.status}
          readOnly
          aria-readonly="true"
          aria-live="polite"
          aria-atomic="true"
        />
      </label>
      <label className="block">
        <h3>Response Body</h3>
        <textarea
          value={response.body}
          spellCheck="false"
          readOnly
          aria-readonly="true"
        />
      </label>
      <label className="block">
        <h3>Response Headers</h3>
        <textarea
          value={response.headers}
          spellCheck="false"
          readOnly
          aria-readonly="true"
        />
      </label>
    </div>
  );
}
