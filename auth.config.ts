import type { NextAuthConfig } from "next-auth";

import { canAccessPath, isRole } from "@/lib/auth/permissions";

const publicRoutes = ["/login"];

export const authConfig = {
  secret:
    process.env.AUTH_SECRET ??
    (process.env.NODE_ENV === "production"
      ? undefined
      : "veeghub-development-auth-secret"),
  pages: {
    signIn: "/login",
  },
  providers: [],
  session: {
    strategy: "jwt",
  },
  callbacks: {
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const isLoggedIn = Boolean(auth?.user);
      const isPublicRoute = publicRoutes.includes(pathname);

      if (pathname.startsWith("/admin")) {
        if (!isLoggedIn) return false;
        if (canAccessPath(auth?.user?.role, pathname)) return true;
        // Signed in but not allowed here (a collaborator on a finance page):
        // back to their home instead of the login, which would loop.
        return Response.redirect(new URL("/admin", request.nextUrl));
      }

      if (isPublicRoute && isLoggedIn) {
        return Response.redirect(new URL("/admin", request.nextUrl));
      }

      return true;
    },
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }

      return token;
    },
    session({ session, token }) {
      if (session.user && typeof token.id === "string") {
        session.user.id = token.id;
        // Unknown roles get the least access, never admin.
        session.user.role = isRole(token.role) ? token.role : "COLLABORATOR";
      }

      return session;
    },
  },
} satisfies NextAuthConfig;
