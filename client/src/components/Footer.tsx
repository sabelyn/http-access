export default function Footer() {
  return (
    <footer>
      <h2>Help</h2>
      <ul>
        <li>Press Ctrl+Enter anywhere to send the request.</li>
        <li>
          Enter one header per line, such as <code>Accept: text/plain</code>, or
          paste a JSON object.
        </li>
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
      <h2>Security Notice</h2>
      <p>
        HTTP Access neither tracks nor stores data from requests or responses.
        That said, it is always best when accessing external API endpoints to
        use the https protocol if available to prevent man-in-the-middle attacks
        that might capture or modify the data as it moves across the web.
      </p>
    </footer>
  );
}
