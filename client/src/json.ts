const maxDepth = 200;
const indent = "  ";

export function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

export function formatJson(text: string): string | null {
  if (!isJson(text)) {
    return null;
  }

  const parts: string[] = [];
  let depth = 0;
  let i = 0;

  const skipSpace = () => {
    while (i < text.length && " \t\n\r".includes(text.charAt(i))) {
      i++;
    }
  };
  const newLine = () => parts.push("\n", indent.repeat(depth));

  for (skipSpace(); i < text.length; skipSpace()) {
    const char = text.charAt(i);
    if (char === "{" || char === "[") {
      i++;
      skipSpace();
      const close = char === "{" ? "}" : "]";
      if (text.charAt(i) === close) {
        parts.push(char, close);
        i++;
        continue;
      }
      if (++depth > maxDepth) {
        return null;
      }
      parts.push(char);
      newLine();
    } else if (char === "}" || char === "]") {
      depth--;
      newLine();
      parts.push(char);
      i++;
    } else if (char === ",") {
      parts.push(char);
      newLine();
      i++;
    } else if (char === ":") {
      parts.push(": ");
      i++;
    } else {
      const start = i;
      i = char === '"' ? stringEnd(text, i) : literalEnd(text, i);
      parts.push(text.slice(start, i));
    }
  }
  return parts.join("");
}

function stringEnd(text: string, start: number): number {
  let i = start + 1;
  while (text.charAt(i) !== '"') {
    i += text.charAt(i) === "\\" ? 2 : 1;
  }
  return i + 1;
}

function literalEnd(text: string, start: number): number {
  let i = start;
  while (i < text.length && !" \t\n\r,]}".includes(text.charAt(i))) {
    i++;
  }
  return i;
}
