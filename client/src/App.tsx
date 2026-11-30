import styles from "./App.module.css";
import { RequestProvider } from "./RequestContext.tsx";
import Footer from "./components/Footer.tsx";
import RequestForm from "./components/RequestForm.tsx";
import ResponseDisplay from "./components/ResponseDisplay.tsx";
import ThemeForm from "./components/ThemeForm.tsx";

export default function App() {
  return (
    <RequestProvider>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title}>HTTP Access</h1>
            <p className={styles.tagline}>A simple and accessible REST client</p>
          </div>
          <ThemeForm />
        </header>
        <main className={styles.main}>
          <RequestForm />
          <ResponseDisplay />
        </main>
        <Footer />
      </div>
    </RequestProvider>
  );
}
