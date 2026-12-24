import "./globals.css";
import { Inter } from "next/font/google";
import { Suspense } from "react";

const inter = Inter({ subsets: ["latin"] });

export const metadata = {
  title: "RankTheProduct",
  description: "Compare packaged foods at a glance. Google sign-in to rate foods.",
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
