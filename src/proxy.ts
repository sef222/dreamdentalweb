import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  estimateMarkdownTokens,
  getMarkdownForPath,
} from "@/lib/markdown-pages";

export function proxy(request: NextRequest) {
  const acceptHeader = request.headers.get("accept") ?? "";

  if (acceptHeader.toLowerCase().includes("text/markdown")) {
    const rawPath = request.nextUrl.pathname;
    const normalizedPath =
      rawPath.length > 1 && rawPath.endsWith("/")
        ? rawPath.slice(0, -1)
        : rawPath;
    const markdown = getMarkdownForPath(normalizedPath);

    if (markdown !== null) {
      const tokens = estimateMarkdownTokens(markdown);
      const canonicalUrl =
        normalizedPath === "/"
          ? "https://dreamdental.app"
          : `https://dreamdental.app${normalizedPath}`;

      return new NextResponse(markdown, {
        status: 200,
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "x-markdown-tokens": String(tokens),
          Link: `<${canonicalUrl}>; rel="canonical"`,
          Vary: "Accept",
        },
      });
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|llms.txt|llms-full.txt).*)",
  ],
};
