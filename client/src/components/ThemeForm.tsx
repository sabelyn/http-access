import type { ThemeName } from "../themes.ts";
import { themes } from "../themes.ts";

interface Props {
  theme: ThemeName;
  changeTheme: (theme: ThemeName) => void;
}

export default function ThemeForm({ theme, changeTheme }: Props) {
  return (
    <form>
      <label>
        <h3>Select Theme</h3>
        <select
          value={theme}
          onChange={e => changeTheme(e.target.value as ThemeName)}
        >
          {themes.map(t => (
            <option key={t.className} value={t.className}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
    </form>
  );
}
