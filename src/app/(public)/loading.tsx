"use client";

import { useEffect } from "react";

export default function Loading() {
  useEffect(() => {
    // Could show skeleton or perform initial data fetch
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <span aria-live="polite">Loading RankTheProduct...</span>
    </div>
  );
}