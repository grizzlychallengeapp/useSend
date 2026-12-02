import "./globals.css";

import { Inter } from "next/font/google";
import { JetBrains_Mono } from "next/font/google";
import { ThemeProvider } from "@usesend/ui";
import { Toaster } from "@usesend/ui/src/toaster";

import { TRPCReactProvider } from "~/trpc/react";
import { Metadata } from "next";
import { appPath } from "~/lib/app-path";
import { env } from "~/env";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export function generateMetadata(): Metadata {
  if (env.USESEND_TRUSTED_DASHBOARD) {
    return {
      title: "School email",
      icons: [
        { rel: "icon", url: appPath("/school-email-icon"), type: "image/png" },
      ],
    };
  }
  return {
    title: "useSend",
    description: "Open source email platform",
    icons: [{ rel: "icon", url: appPath("/favicon.ico") }],
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning className="bg-sidebar-background">
      <body
        className={`font-sans ${inter.variable} ${jetbrainsMono.variable} app bg-sidebar-background`}
      >
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <Toaster />
          <TRPCReactProvider useBufferedBatches={env.USESEND_TRUSTED_DASHBOARD}>
            {children}
          </TRPCReactProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
