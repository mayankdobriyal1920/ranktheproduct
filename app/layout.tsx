import type { Metadata } from "next";
import type { ReactNode } from "react";
import DemoShell from "./DemoShell";
import "./globals.css";
export const metadata: Metadata = {
  title: "RankTheProduct",
  description: "Discover and rate food products.",
  icons: {
    favicon: "/favicon.ico",
  },
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><DemoShell />{children}</body></html>;
}
