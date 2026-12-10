import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const PUBLIC_PATHS = ["/sign-in"];

/** Keeps the Supabase session fresh and sends signed-out visitors to /sign-in. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, headers) => {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers ?? {})) response.headers.set(name, value);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const isPublic = PUBLIC_PATHS.some((path) => request.nextUrl.pathname.startsWith(path));

  if (!signedIn && !isPublic) {
    const target = request.nextUrl.clone();
    target.pathname = "/sign-in";
    target.search = "";
    return NextResponse.redirect(target);
  }
  return response;
}

export const config = {
  // api/ballots is left out on purpose: the ballot carries no session, so nothing here should read or refresh one.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/ballots|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?)$).*)"],
};
