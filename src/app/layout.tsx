import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "MASTER GYM | Administración", template: "%s | MASTER GYM" },
  description: "El espacio de administración de tu gimnasio.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es-GT" className="dark"><body>{children}</body></html>;
}
