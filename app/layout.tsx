import type { Metadata } from "next";
import type { ReactNode } from "react";
import { RootLayoutClient } from "./layout-client";
import "./globals.css";

export const metadata: Metadata = {
  title: "RankTheProduct",
  description: "Discover and rate food products.",
  icons: [
    { rel: 'icon', type: 'image/x-icon', url: '/favicon.ico' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <RootLayoutClient>{children}</RootLayoutClient>;
}