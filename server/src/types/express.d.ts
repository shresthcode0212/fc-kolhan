import type { UserRole } from "@prisma/client";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: UserRole;
        displayName: string | null;
        designation: string | null;
        profileImageUrl: string | null;
        permissions: string[];
        mustChangePassword: boolean;
      };
    }
  }
}

declare module "express-session" {
  interface SessionData {
    userId?: string;
    csrfToken?: string;
    sessionVersion?: number;
  }
}

export {};
