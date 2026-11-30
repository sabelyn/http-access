export const themes = [
  { id: "system", name: "Match System" },
  { id: "dark", name: "Dark Theme" },
  { id: "light", name: "Light Theme" },
  { id: "high-contrast-dark", name: "High Contrast Dark Theme" },
  { id: "high-contrast-light", name: "High Contrast Light Theme" },
] as const;

export type ThemeId = (typeof themes)[number]["id"];

const storageKey = "theme";

export function startingTheme(): ThemeId {
  const saved = document.documentElement.dataset.theme;
  return themes.find(t => t.id === saved)?.id ?? "system";
}

export function applyTheme(theme: ThemeId) {
  if (theme === "system") {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = theme;
  }
}

export function saveTheme(theme: ThemeId) {
  try {
    if (theme === "system") {
      localStorage.removeItem(storageKey);
    } else {
      localStorage.setItem(storageKey, theme);
    }
  } catch {
    return;
  }
}
