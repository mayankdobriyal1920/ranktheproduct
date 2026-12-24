import "../../globals.css";
import { Inter } from "next/font/google";
import { SideMenu } from "@/components/admin/side-menu";
import { createSupabaseServerClient } from "@/lib/server/auth-helpers";

const inter = Inter({ subsets: ["latin"] });

export const metadata = {
  title: "Admin · RankTheProduct",
  description: "Operator administration dashboard",
};

interface Props {
  children: React.ReactNode;
}

export default async function AdminLayout({ children }: Props) {
  // Verify operator access - this runs on server side
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    // Return a minimal response without full layout if not authenticated
    return (
      <div className="min-h-screen">
        <p>Operator access required</p>
      </div>
    );
  }

  return (
    <html lang="en">
      <body className={inter.className}>
        <SideMenu />
        <div className="flex min-h-screen">
          <div className="w-64 border-right flex-shrink-0 bg-gray-50">
            <nav className="flex flex-col h-screen p-4 border-b border-gray-200">
              {/* Navigation will be populated by SideMenu */}
            </nav>
          </div>
          <div className="flex-1 p-8">
            {children}
          </div>
        </div>
      </body>
    </html>
  );
}
