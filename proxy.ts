import { getToken } from "next-auth/jwt";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED_PATH_PREFIXES = [
  "/dashboard",
  "/tasks",
  "/agenda",
  "/backlog",
  "/notes",
  "/anotacoes",
  "/conquistas",
  "/achievements",
  "/loja",
  "/profile",
  "/friends",
  "/amigos",
  "/settings",
];

function isProtectedPath(pathname: string) {
  return pathname === "/" || PROTECTED_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function redirectTo(request: NextRequest, pathname: string) {
  return NextResponse.redirect(new URL(pathname, request.url));
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isAcceptTermsPath = pathname === "/aceitar-termos";

  if (!isProtectedPath(pathname) && !isAcceptTermsPath) {
    return NextResponse.next();
  }

  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  if (!token) {
    return redirectTo(request, "/login");
  }

  const termsAcceptedAt = (token as { termsAcceptedAt?: string | null }).termsAcceptedAt;

  if (isAcceptTermsPath) {
    return termsAcceptedAt ? redirectTo(request, "/dashboard") : NextResponse.next();
  }

  return termsAcceptedAt
    ? NextResponse.next()
    : redirectTo(request, "/aceitar-termos");
}

// As rotas de API (incluindo auth, webhooks, cron e legal) ficam fora do proxy.
export const config = {
  matcher: [
    "/",
    "/aceitar-termos",
    "/dashboard/:path*",
    "/tasks/:path*",
    "/agenda/:path*",
    "/backlog/:path*",
    "/notes/:path*",
    "/anotacoes/:path*",
    "/conquistas/:path*",
    "/achievements/:path*",
    "/loja/:path*",
    "/profile/:path*",
    "/friends/:path*",
    "/amigos/:path*",
    "/settings/:path*",
  ],
};
