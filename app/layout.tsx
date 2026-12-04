import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource-variable/source-serif-4";
import "./globals.css";
import { Nav } from "@/components/nav";

export const metadata: Metadata = {
  title: "Weekly Meal Planner",
  description: "Monday–Friday lunch and dinner plan for one household",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col antialiased">
        <header className="border-b border-separator bg-surface">
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 sm:px-6">
            <Link href="/" className="text-meal font-semibold text-ink hover:text-accent">
              Weekly Meal Planner
            </Link>
            <Nav />
          </div>
        </header>
        {/* A page marked data-wide (Rules) uses the whole width of the window. */}
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 has-data-wide:max-w-none sm:px-6">{children}</main>
        <footer className="mx-auto w-full max-w-4xl px-4 pb-8 text-caption text-ink-2 sm:px-6">
          <Link href="/style-guide" className="underline underline-offset-2 hover:text-ink">
            Style guide
          </Link>
        </footer>
      </body>
    </html>
  );
}
