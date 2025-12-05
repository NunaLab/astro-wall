import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Astro Wall | Lienzo Descentralizado en Stellar",
  description: "El primer lienzo digital 100% descentralizado y comunitario en Stellar/Soroban. Sin empresas, sin intermediarios.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
