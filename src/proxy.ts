import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  estimateMarkdownTokens,
  getMarkdownForPath,
} from "@/lib/markdown-pages";

export function proxy(request: NextRequest) {
  const acceptHeader = request.headers.get("accept") ?? "";

  if (acceptHeader.toLowerCase().includes("text/markdown")) {
    const markdown = getMarkdownForPath(request.nextUrl.pathname);

    if (markdown !== null) {
      const tokens = estimateMarkdownTokens(markdown);

      return new NextResponse(markdown, {
        status: 200,
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "x-markdown-tokens": String(tokens),
          Vary: "Accept",
        },
      });
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};
