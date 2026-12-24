import type { Metadata } from "next";
import { DocumentShell, enRootMetadata } from "@/components/site/document-shell";

export const metadata: Metadata = enRootMetadata;

export default function EnglishRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DocumentShell locale="en">{children}</DocumentShell>;
}
