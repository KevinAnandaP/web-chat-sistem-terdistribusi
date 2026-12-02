import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SisTer Chat — Web Chat Sistem Terdistribusi",
  description:
    "Aplikasi chat berbasis Client-Server HTTP dengan adaptasi arsitektur WhatsApp dan sinkronisasi waktu Cloud PostgreSQL.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased dark`}
    >
      <body className="min-h-full bg-[#0b141a] text-[#e9edef] font-sans">
        {children}
      </body>
    </html>
  );
}
