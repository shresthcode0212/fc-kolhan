import {
  Body,
  Controller,
  BadRequestException,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards
} from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { randomBytes } from "node:crypto";
import type { Request, Response } from "express";
import { z } from "zod";
import { AuthService } from "./auth.service.js";
import { AuthGuard } from "./auth.guard.js";

const getSessionCookieName = () => process.env.NODE_ENV === "production"
  ? "__Host-fc_kolhan.sid"
  : "fc_kolhan.sid";

const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(128),
  portal: z.enum(["public", "management"])
});

function regenerateSession(request: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    request.session.regenerate((error) => error ? reject(error) : resolve());
  });
}

function destroySession(request: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    request.session.destroy((error) => error ? reject(error) : resolve());
  });
}

@ApiTags("Authentication")
@Controller("auth")
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Get("csrf")
  @ApiOperation({ summary: "Create a session and return its CSRF token" })
  getCsrfToken(@Req() request: Request): { csrfToken: string } {
    request.session.csrfToken ??= randomBytes(32).toString("hex");
    return { csrfToken: request.session.csrfToken };
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Sign in to a public or management account" })
  @ApiResponse({ status: 200, description: "Authenticated user" })
  async login(@Body() body: unknown, @Req() request: Request) {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new UnauthorizedException("Email or password is incorrect.");
    }

    const user = await this.authService.authenticate(parsed.data.email, parsed.data.password);

    const portalRoleMismatch = parsed.data.portal === "public"
      ? user.role !== "PUBLIC"
      : user.role === "PUBLIC";

    if (portalRoleMismatch) {
      throw new UnauthorizedException("Email or password is incorrect.");
    }

    await this.authService.recordActivity(user.id, "auth.login", "user", user.id);
    await this.startSession(request, user);

    const { sessionVersion: _sessionVersion, ...safeUser } = user;
    return safeUser;
  }

  @Post("register")
  @ApiOperation({ summary: "Create a public player or parent account" })
  @ApiResponse({ status: 201, description: "Public account created" })
  async register(@Body() body: unknown, @Req() request: Request) {
    const parsed = z.object({
      displayName: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
      password: z.string().min(12).max(128)
    }).safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException("Enter a name, valid email address, and password with at least 12 characters.");
    }

    const user = await this.authService.createPublicAccount(
      parsed.data.displayName,
      parsed.data.email,
      parsed.data.password
    );
    await this.startSession(request, user);

    const { sessionVersion: _sessionVersion, ...safeUser } = user;
    return safeUser;
  }

  @Post("password")
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: "Change the current account password" })
  async changePassword(@Body() body: unknown, @Req() request: Request) {
    const parsed = z.object({
      currentPassword: z.string().min(1).max(128),
      newPassword: z.string().min(12).max(128)
    }).safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException("Enter your current password and a new password with at least 12 characters.");
    }
    const user = await this.authService.changePassword(
  request.user!.id,
  parsed.data.currentPassword,
  parsed.data.newPassword
);

const { sessionVersion, ...safeUser } = user;
request.session.sessionVersion = sessionVersion;

return safeUser;
  }

  @Get("me")
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: "Return the current authenticated user" })
  getCurrentUser(@Req() request: Request) {
  return request.user;
}

  @Post("logout")
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: "End the current session" })
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.authService.recordActivity(request.user!.id, "auth.logout", "user", request.user!.id);
    await destroySession(request);
    response.clearCookie(getSessionCookieName(), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      path: "/"
    });
    return { ok: true };
  }

  private async startSession(request: Request, user: { id: string }): Promise<void> {
  const csrfToken = request.session.csrfToken ?? randomBytes(32).toString("hex");

  await regenerateSession(request);

  const sessionVersion = await this.authService.getSessionVersion(user.id);

  request.session.userId = user.id;
  request.session.csrfToken = csrfToken;
  request.session.sessionVersion = sessionVersion;
  }
}
