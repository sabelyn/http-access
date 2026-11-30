import { useRef } from "react";
import { flushSync } from "react-dom";
import type { HeaderPart } from "../../../shared/contract.ts";
import type { HeaderRow } from "../fields.ts";
import { headerInputId } from "../fields.ts";
import styles from "./HeaderFields.module.css";
import type { FieldErrors } from "./RequestForm.tsx";

interface Props extends FieldErrors {
  rows: HeaderRow[];
  onChange: (rows: HeaderRow[]) => void;
}

const parts: HeaderPart[] = ["name", "value"];

export default function HeaderFields({
  rows,
  onChange,
  inputProps,
  fieldError,
}: Props) {
  const lastId = useRef(0);

  const changeAndFocus = (next: HeaderRow[], focusId: string) => {
    flushSync(() => onChange(next));
    document.getElementById(focusId)?.focus();
  };

  const add = () => {
    const id = ++lastId.current;
    changeAndFocus(
      [...rows, { id, name: "", value: "" }],
      headerInputId(id, "name"),
    );
  };

  const remove = (index: number) => {
    const next = rows.filter((_, i) => i !== index);
    const neighbor = next[index] ?? next[index - 1];
    changeAndFocus(
      next,
      neighbor ? headerInputId(neighbor.id, "name") : "add-header",
    );
  };

  const edit = (id: number, part: HeaderPart, text: string) =>
    onChange(
      rows.map(row => (row.id === id ? { ...row, [part]: text } : row)),
    );

  return (
    <div
      role="group"
      aria-labelledby="headers-heading"
      className={styles.group}
    >
      <h3 id="headers-heading">Request Headers</h3>
      {rows.map((row, index) => (
        <div key={row.id} className={styles.row}>
          {parts.map(part => {
            const id = headerInputId(row.id, part);
            return (
              <div key={part} className={styles.field}>
                <label htmlFor={id}>
                  Header {part} {index + 1}
                </label>
                <input
                  type="text"
                  value={row[part]}
                  onChange={e => edit(row.id, part, e.target.value)}
                  {...inputProps(id)}
                />
                {fieldError(id)}
              </div>
            );
          })}
          <button type="button" onClick={() => remove(index)}>
            Remove header {index + 1}
          </button>
        </div>
      ))}
      {fieldError("headers")}
      <button type="button" id="add-header" onClick={add}>
        Add Header
      </button>
    </div>
  );
}
