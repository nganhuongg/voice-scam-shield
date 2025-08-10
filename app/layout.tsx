// app/layout.tsx
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

// import the popup component (make sure correct path)
import CallMonitorPopup from "../components/CallMonitorPopup";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Voice Scam Shield",
  description: "Real-time scam detection for voice calls",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // DEVELOPMENT: toggle these to test behavior
  // - isCallActive: if you set true here, popup will show immediately at page load
  // - allowManualControl: shows Start/End button inside popup so you can trigger a call
  const isCallActive = false;
  const allowManualControl = true;

  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        {children}

        {/* Call monitor mounted app-wide */}
        <CallMonitorPopup isCallActive={isCallActive} allowManualControl={allowManualControl} />
      </body>
    </html>
  );
}
