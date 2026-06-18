import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "jeffs generation",
  description: "Generate AI voiceovers with the 69labs TTS API",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
