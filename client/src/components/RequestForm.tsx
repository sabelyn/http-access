import type { ChangeEvent, ReactNode, SubmitEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { methods } from "../../../shared/contract.ts";
import type { HeaderRow } from "../fields.ts";
import { emptyFields, headerInputId } from "../fields.ts";
import { useRequest } from "../RequestContext.tsx";
import HeaderFields from "./HeaderFields.tsx";
import styles from "./RequestForm.module.css";

interface InputProps {
  id: string;
  spellCheck: boolean;
  autoCapitalize: string;
  autoComplete: string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
}

export interface FieldErrors {
  inputProps: (id: string) => InputProps;
  fieldError: (id: string) => ReactNode;
}

export default function RequestForm() {
  const { reply, phase, send, cancel } = useRequest();
  const [fields, setFields] = useState(emptyFields);
  const [submittedFrom, setSubmittedFrom] = useState("");
  const [submittedRows, setSubmittedRows] = useState<HeaderRow[]>([]);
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

  const handleSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmittedFrom(document.activeElement?.id ?? "");
    setSubmittedRows(fields.headers);
    void send(fields);
  };

  const failed = reply?.kind === "failure" ? reply : null;
  const header = failed?.header;
  const badRow = header && submittedRows[header.index];
  const badId =
    header && badRow ? headerInputId(badRow.id, header.part) : failed?.field;
  const errorId = (id: string) => `${id}-error`;

  const inputProps = (id: string): InputProps => {
    const invalid = badId === id;
    const described = invalid && submittedFrom !== id;
    return {
      id,
      spellCheck: false,
      autoCapitalize: "off",
      autoComplete: "off",
      "aria-invalid": invalid || undefined,
      "aria-describedby": described ? errorId(id) : undefined,
    };
  };
  const fieldProps = (field: "url" | "body" | "timeout") => ({
    ...inputProps(field),
    name: field,
    value: fields[field],
    onChange: handleChange,
  });
  const fieldError = (id: string) =>
    badId === id && (
      <p id={errorId(id)} className="error">
        {failed?.message}
      </p>
    );

  return (
    <div>
      <h2>Request</h2>
      <form
        ref={form}
        className={styles.form}
        onSubmit={handleSubmit}
        onBlur={() => setSubmittedFrom("")}
      >
        <div className={styles.line}>
          <div className={`${styles.field} ${styles.method}`}>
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
          <div className={`${styles.field} ${styles.endpoint}`}>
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
        </div>
        <div className={styles.actions}>
          <button className={styles.send}>Send</button>
          <button
            type="button"
            aria-disabled={phase === "idle"}
            onClick={cancel}
          >
            Cancel
          </button>
        </div>
        {failed && !failed.field && <p className="error">{failed.message}</p>}
        <div className={styles.field}>
          <h3>
            <label htmlFor="body">Request Body</label>
          </h3>
          <textarea {...fieldProps("body")} />
          {fieldError("body")}
        </div>
        <HeaderFields
          rows={fields.headers}
          onChange={headers => setFields(prev => ({ ...prev, headers }))}
          inputProps={inputProps}
          fieldError={fieldError}
        />
        <div className={styles.group}>
          <h3>Options</h3>
          <p className={styles.option}>
            <input
              type="checkbox"
              id="follow-redirects"
              checked={fields.followRedirects}
              onChange={e =>
                setFields(prev => ({
                  ...prev,
                  followRedirects: e.target.checked,
                }))
              }
            />
            <label htmlFor="follow-redirects">Follow redirects</label>
          </p>
          <p className={styles.option}>
            <label htmlFor="timeout">Timeout in seconds</label>
            <input
              type="text"
              inputMode="decimal"
              className={styles.timeout}
              {...fieldProps("timeout")}
            />
          </p>
          {fieldError("timeout")}
        </div>
      </form>
    </div>
  );
}
