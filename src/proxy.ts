import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isProtectedAppPath } from "@/lib/routeAccess";
import { authCompletionDestination, englishAuthDestination } from "@/lib/authReturnPath";
import { isPermanentAuthUser } from "@/lib/authIdentity";

const NO_CACHE_HEADERS = ["cache-control", "expires", "pragma"] as const;

function redirectWithRefreshedCookies(destination: URL, response: NextResponse): NextResponse {
  const redirect = NextResponse.redirect(destination);
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  // A redirect can carry freshly issued auth cookies, so it gets the same
  // no-store headers the auth library asked for, and never relies on a default.
  for (const name of NO_CACHE_HEADERS) {
    const value = response.headers.get(name);
    if (value) redirect.headers.set(name, value);
  }
  if (!redirect.headers.has("cache-control")) redirect.headers.set("cache-control", "private, no-store");
  return redirect;
}

/**
 * A guest who opens a member page from an English page (/en/...) signs in on /en/login. Only the
 * same-site Referer path is read, and it only picks the language of the sign-in page; without it
 * (or from any other page) the guest gets the Thai /login, as before.
 */
export function cameFromEnglishPage(request: Pick<NextRequest, "headers" | "nextUrl">): boolean {
  const referer = request.headers.get("referer");
  if (!referer) return false;
  try {
    const from = new URL(referer);
    return from.origin === request.nextUrl.origin && (from.pathname === "/en" || from.pathname.startsWith("/en/"));
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
          // A response that carries refreshed auth cookies must never be
          // cached by a CDN or shared cache, or one visitor's session could
          // be served to another. The library supplies the no-store headers.
          Object.entries(headers ?? {}).forEach(([key, value]) =>
            response.headers.set(key, value)
          );
        },
      },
    }
  );

  let hasPermanentUser = false;
  try {
    const authResult = await supabase.auth.getUser();
    hasPermanentUser = !authResult.error && isPermanentAuthUser(authResult.data.user);
  } catch {
    // An expired or temporarily unreadable session is a guest for routing.
  }

  const protectedPath = isProtectedAppPath(request.nextUrl.pathname);

  if (request.nextUrl.pathname === "/login" && hasPermanentUser) {
    const mode = request.nextUrl.searchParams.get("mode") === "signup" ? "signup" : "signin";
    const destination = authCompletionDestination(mode, request.nextUrl.searchParams.get("next"));
    return redirectWithRefreshedCookies(new URL(destination, request.url), response);
  }

  if (request.nextUrl.pathname === "/en/login" && hasPermanentUser) {
    const mode = request.nextUrl.searchParams.get("mode") === "signup" ? "signup" : "signin";
    const destination = englishAuthDestination(mode, request.nextUrl.searchParams.get("next"));
    return redirectWithRefreshedCookies(new URL(destination, request.url), response);
  }

  if (protectedPath && !hasPermanentUser) {
    const url = request.nextUrl.clone();
    const requestedPath = `${url.pathname}${url.search}`;
    // The English member page (/en/app) always signs in in English.
    url.pathname = request.nextUrl.pathname.startsWith("/en/") || cameFromEnglishPage(request) ? "/en/login" : "/login";
    url.search = "";
    url.searchParams.set("next", requestedPath);
    return redirectWithRefreshedCookies(url, response);
  }

  return response;
}

// /resources pages (and their English copies under /en/resources) are rendered on the server and read the member's session
// (viewer-specific access labels). Running the proxy there lets an expired
// access token be refreshed and the new cookies saved to the browser, instead
// of the refresh being lost when a Server Component cannot write cookies.
export const config = {
  matcher: ["/login", "/en/login", "/app/:path*", "/en/app", "/en/app/:path*", "/admin/:path*", "/resources", "/resources/:path*", "/en/resources", "/en/resources/:path*"],
};
