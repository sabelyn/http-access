import styles from "./Footer.module.css";

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.section}>
        <h2>Help</h2>
        <ul className={styles.list}>
          <li>Press Ctrl+Enter anywhere to send the request.</li>
          <li>
            The body is sent as JSON unless you add a Content-Type header. GET and
            HEAD requests don't send a body.
          </li>
        </ul>
        <p>
          For more information and instructions on running the app locally (for
          testing locally hosted servers), check this out on{" "}
          <a href="https://github.com/sabelyn/http-access" target="_new">
            GitHub
          </a>
          .
        </p>
      </div>
      <div className={styles.section}>
        <h2>Security Notice</h2>
        <p>
          HTTP Access neither tracks nor stores data from requests or responses.
          That said, it is always best when accessing external API endpoints to
          use the https protocol if available to prevent man-in-the-middle attacks
          that might capture or modify the data as it moves across the web.
        </p>
      </div>
    </footer>
  );
}
