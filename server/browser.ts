import { spawn } from "node:child_process";

export function openCommand(
  platform: NodeJS.Platform,
  url: string,
): [command: string, ...args: string[]] {
  switch (platform) {
    case "win32":
      return ["rundll32.exe", "url.dll,FileProtocolHandler", url];
    case "darwin":
      return ["open", url];
    default:
      return ["xdg-open", url];
  }
}

export function openBrowser(url: string): void {
  const [command, ...args] = openCommand(process.platform, url);
  const child = spawn(command, args, { detached: true, stdio: "ignore" });
  child.on("error", () => {});
  child.unref();
}
