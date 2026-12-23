import { PRODUCT_NAME } from "@/lib/product";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

// Se descargan al compilar y se sirven desde el propio sistema. Variables: un archivo por familia con todos los pesos.
const body = Inter({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});
const heading = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-heading",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: `${PRODUCT_NAME} | Administración`, template: `%s | ${PRODUCT_NAME}` },
  description: "El espacio de administración de tu gimnasio.",
  robots: { index: false, follow: false },
};

// Color de la barra del navegador en el celular: coincide con el fondo claro y con el oscuro del panel.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f1f3f6" },
    { media: "(prefers-color-scheme: dark)", color: "#132219" },
  ],
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Aplica el tema guardado antes de pintar para evitar el destello. Lleva el nonce de la CSP (src/proxy.ts).
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const theme = `try{if(localStorage.getItem("theme")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}`;
  return (
    <html lang="es-GT" className={`${body.variable} ${heading.variable}`} suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: theme }} />
      </head>
      <body>
        {children}
        <Toaster position="bottom-right" richColors closeButton visibleToasts={3} />
      </body>
    </html>
  );
}
