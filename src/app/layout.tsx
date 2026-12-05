import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fivetran | Data Movement",
  description: "A local-only Fivetran-style data integration reference app.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
