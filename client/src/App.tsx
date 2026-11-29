import { useState } from "react";
import { RequestProvider } from "./RequestContext.tsx";
import Footer from "./components/Footer.tsx";
import RequestForm from "./components/RequestForm.tsx";
import ResponseDisplay from "./components/ResponseDisplay.tsx";
import ThemeForm from "./components/ThemeForm.tsx";
import type { ThemeName } from "./themes.ts";
import "./themes.css";

export default function App() {
  const [theme, setTheme] = useState<ThemeName>("dark-theme");

  return (
    <RequestProvider>
      <div id="app" className={theme}>
        <header>
          <div>
            <h1>HTTP Access</h1>
            <em>A simple and accessible REST client</em>
          </div>
          <div role="complementary">
            <ThemeForm theme={theme} changeTheme={setTheme} />
          </div>
        </header>
        <main>
          <RequestForm />
          <ResponseDisplay />
        </main>
        <Footer />
      </div>
    </RequestProvider>
  );
}
