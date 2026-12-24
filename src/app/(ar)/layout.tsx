import type { Metadata } from "next";
import { DocumentShell, arRootMetadata } from "@/components/site/document-shell";

export const metadata: Metadata = arRootMetadata;

export default function ArabicRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DocumentShell locale="ar">{children}</DocumentShell>;
}
