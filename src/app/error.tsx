"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Navigate away after a moment
    const timer = setTimeout(() => {
      reset();
    }, 5000);
    return () => clearTimeout(timer);
  }, [error, reset]);

  return (
    <div className="min-h-screen flex items-center justify-center p-4 text-center">
      <div className="bg-white p-8 rounded-lg shadow-xl max-w-sm">
        <h2 className="text-2xl font-bold text-red-600 mb-4">
          Something went wrong
        </h2>
        <p className="text-muted mb-6">
          {error.message || "Please try again later"}
        </p>
        <button
          onClick={reset}
          className="bg-accent text-foreground py-2 px-4 rounded hover:bg-primary/90"
        >
          Try again
        </button>
      </div>
    </div>
  );
}