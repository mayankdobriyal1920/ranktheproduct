"use client"

import { usePathname } from "next/navigation";
import DemoShell from "./DemoShell";

export function RootLayoutClient({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Don't render DemoShell on auth routes - our login page has its own UI
  const isAuthRoute = pathname.startsWith('/login') || pathname.startsWith('/auth');

  return (
    <>
      {!isAuthRoute && <DemoShell />}
      {children}
    </>
  );
}