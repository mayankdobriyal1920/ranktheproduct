export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 text-center">
      <h1>404 - Page not found</h1>
      <p>The page you're looking for doesn't exist.</p>
      <button onClick={() => window.history.back()} className="mt-4 bg-primary text-white px-4 py-2 rounded">
        Go back
      </button>
    </div>
  );
}