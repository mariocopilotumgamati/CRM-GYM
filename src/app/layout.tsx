import { PRODUCT_NAME } from "@/lib/product";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

// Inter en pesos estáticos (400, 500, 600 y 700): cada peso trae su propio archivo con hinting, nítido en ClearType y
// CoreText, sin negritas sintetizadas. Se descarga al compilar y se sirve desde el propio sistema. Títulos y cuerpo
// comparten familia; `--font-heading` apunta a Inter en `tokens.css`.
const body = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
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
    { media: "(prefers-color-scheme: light)", color: "#f1f2ec" },
    { media: "(prefers-color-scheme: dark)", color: "#0a100c" },
  ],
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Aplica el tema guardado antes de pintar para evitar el destello. Lleva el nonce de la CSP (src/proxy.ts).
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const theme = `try{if(localStorage.getItem("theme")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}`;
  return (
    <html lang="es-GT" className={body.variable} suppressHydrationWarning>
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
