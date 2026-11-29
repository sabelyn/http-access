import path from "node:path";
import createApp from "./app.ts";

const port = process.env.PORT ?? 8000;
const app = createApp(path.resolve(import.meta.dirname, "../public"));

app.listen(port, error => {
  if (error) {
    throw error;
  }
  console.log(`HTTP Access is running at http://localhost:${port}`);
});
