export default function NotFound() {
  return (
    <div id="not-found" aria-label="Page not found">
      <h2>Page not found</h2>
      <p>The page you are looking for doesn't exist.</p>
      <nav>
        <ul>
          <li>
            <a href="/" aria-label="Go to home">Go to home</a>
          </li>
        </ul>
      </nav>
    </div>
  )
}