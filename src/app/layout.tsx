import type { Metadata } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";

import AuthHashHandler from "@/components/auth/AuthHashHandler";

import "./globals.css";
import "./experience.css";
import "./student.css";
import "./admin/workspace.css";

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
    default: "De Crown Cottage",
    template: "%s | De Crown Cottage",
  },
  description:
    "Explore published student residences, compare annual costs and check verified physical-room capacity by academic session.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <AuthHashHandler />
      </body>
    </html>
  );
}
