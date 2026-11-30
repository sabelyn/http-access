import { useEffect, useState } from "react";
import type { ThemeId } from "../themes.ts";
import { applyTheme, saveTheme, startingTheme, themes } from "../themes.ts";
import styles from "./ThemeForm.module.css";

export default function ThemeForm() {
  const [theme, setTheme] = useState(startingTheme);

  useEffect(() => applyTheme(theme), [theme]);

  const change = (next: ThemeId) => {
    setTheme(next);
    saveTheme(next);
  };

  return (
    <form className={styles.form}>
      <h2 className={styles.label}>
        <label htmlFor="theme">Select Theme</label>
      </h2>
      <select
        id="theme"
        value={theme}
        onChange={e => change(e.target.value as ThemeId)}
      >
        {themes.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </form>
  );
}
