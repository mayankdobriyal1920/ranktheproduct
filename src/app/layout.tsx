import "./globals.css";
import { Inter } from "next/font/google";
import { Suspense } from "react";

const inter = Inter({ subsets: ["latin"] });

export const metadata = {
  title: "RankTheProduct",
  description: "Compare packaged foods at a glance. Google sign-in to rate foods.",
  icons: {
    icon: [
      { rel: "icon", type: "image/png", sizes: "1254x1254", href: "/official-logo.png" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/official-logo.png" },
    ],
    apple: [{ rel: "apple-touch-icon", sizes: "1254x1254", href: "/official-logo.png" }],
  },
  manifest: "/manifest.json",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <Suspense fallback={<div aria-live="polite">Loading...</div>}>
          {children}
        </Suspense>
      </body>
    </html>
  );
}
