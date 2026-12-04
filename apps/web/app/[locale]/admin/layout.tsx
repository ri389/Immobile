import { AdminShell } from "@/components/admin/admin-shell";

/** Back-office : sa propre mise en page (barre latérale), sans l'en-tête ni le pied du site public. */
export default function AdminLayout({ children }: LayoutProps<"/[locale]/admin">) {
  return <AdminShell>{children}</AdminShell>;
}
