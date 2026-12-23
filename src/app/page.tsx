export default function HomePage() {
  return (
    <div className="min-h-screen">
      <nav className="p-4 border-b">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <a href="/" className="text-lg font-medium">
            RankTheProduct
          </a>
          <div className="flex items-space-x-2">
            <a href="/login" className="text-sm text-muted hover:text-foreground">
              Sign in
            </a>
          </div>
        </div>
      </nav>

      <main className="p-4">
        <h1 className="text-3xl font-bold mb-4">Discover Foods</h1>
        <p className="text-muted">
          Compare packaged foods at a glance. Sign in with Google to rate foods.
        </p>
      </main>
    </div>
  );
}