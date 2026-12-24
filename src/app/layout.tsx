import "./globals.css";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";

export const metadata = {
  title: "RankTheProduct",
  description: "Compare packaged foods at a glance. Google sign-in to rate foods.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <html lang="en">
      <body>
        <Suspense fallback={<div aria-live="polite">Loading...</div>}>
          <SiteHeader />
          <div id="site-content" tabIndex={-1}>
            {children}
          </div>
        </Suspense>
      </body>
    </html>
  );
}
