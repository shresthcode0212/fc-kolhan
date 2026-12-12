import { CanActivate, ExecutionContext, Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "./auth.service.js";

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
  const request = context.switchToHttp().getRequest<Request>();

  const userId = request.session.userId;
  const sessionVersion = request.session.sessionVersion;

  if (!userId || typeof sessionVersion !== "number") {
    throw new UnauthorizedException("Sign in to continue.");
  }

  const authenticatedUser = await this.authService.findActiveUser(
  userId,
  sessionVersion
);

 const { sessionVersion: _sessionVersion, ...safeUser } = authenticatedUser;

 request.user = safeUser;

  return true;
}
}
