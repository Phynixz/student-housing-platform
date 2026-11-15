import type { Metadata } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";

import AuthHashHandler from "@/components/auth/AuthHashHandler";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Student Housing",
    template: "%s | Student Housing",
  },
  description:
    "Discover student accommodation with clearer pricing, availability and property information near your campus.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <AuthHashHandler />
      </body>
    </html>
  );
}
