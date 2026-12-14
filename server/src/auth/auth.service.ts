import { ConflictException, Inject, Injectable, NotFoundException, OnModuleInit, UnauthorizedException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { Prisma, UserRole } from "@prisma/client";
import { PrismaService } from "../prisma.service.js";
import { hashPassword, verifyPassword } from "./password.js";

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  displayName: string | null;
  designation: string | null;
  profileImageUrl: string | null;
  permissions: string[];
  mustChangePassword: boolean;
  sessionVersion: number;
}

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyPasswordHash = "";

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    this.dummyPasswordHash = await hashPassword(randomBytes(32).toString("base64url"));
  }

  async authenticate(email: string, password: string): Promise<AuthenticatedUser> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    const passwordMatches = await verifyPassword(password, user?.passwordHash ?? this.dummyPasswordHash);
    if (!user || !user.isActive || !passwordMatches) {
      throw new UnauthorizedException("Email or password is incorrect.");
    }

    return this.toAuthenticatedUser(user);
  }
  async findActiveUser(userId: string, sessionVersion?: number): Promise<AuthenticatedUser> {
  const user = await this.prisma.user.findFirst({
    where: { id: userId, isActive: true },
    select: {
      id: true,
      email: true,
      role: true,
      displayName: true,
      designation: true,
      permissions: true,
      profileImageUrl: true,
      mustChangePassword: true,
      sessionVersion: true
    }
  });

  if (!user || sessionVersion === undefined || user.sessionVersion !== sessionVersion) {
    throw new UnauthorizedException("Session is no longer valid.");
  }

  return this.toAuthenticatedUser(user);
}

async getSessionVersion(userId: string): Promise<number> {
  const user = await this.prisma.user.findFirst({
    where: { id: userId, isActive: true },
    select: { sessionVersion: true }
  });

  if (!user) throw new UnauthorizedException("Account is no longer active.");
  return user.sessionVersion;
}
  async createPublicAccount(displayName: string, email: string, password: string): Promise<AuthenticatedUser> {
    const passwordHash = await hashPassword(password);
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const user = await transaction.user.create({
          data: {
            displayName,
            email,
            passwordHash,
            role: UserRole.PUBLIC
          }
        });
        await transaction.auditLog.create({
          data: {
            action: "public.account.created",
            entity: "user",
            entityId: user.id
          }
        });
        return this.toAuthenticatedUser(user);
      });
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "P2002") {
        throw new ConflictException("An account with this email already exists.");
      }
      throw error;
    }
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<AuthenticatedUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true }
    });
    if (!user) throw new NotFoundException("The account could not be found.");
    if (!await verifyPassword(currentPassword, user.passwordHash)) {
      throw new UnauthorizedException("The current password is incorrect.");
    }
    if (await verifyPassword(newPassword, user.passwordHash)) {
      throw new ConflictException("Choose a new password different from your current password.");
    }

    const passwordHash = await hashPassword(newPassword);
    const updatedUser = await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.user.update({
        where: { id: userId },
        data: {
                 passwordHash,
                 mustChangePassword: false,
                 sessionVersion: { increment: 1 }
              }
      });
      await transaction.auditLog.create({
        data: {
          actorUserId: userId,
          action: "account.password.changed",
          entity: "user",
          entityId: userId
        }
      });
      return updated;
    });
return {
  ...this.toAuthenticatedUser(updatedUser),
  sessionVersion: updatedUser.sessionVersion
};
  }

  recordActivity(
    actorUserId: string,
    action: string,
    entity: string,
    entityId?: string,
    details?: Prisma.InputJsonValue
  ) {
    return this.prisma.auditLog.create({
      data: {
        actorUserId,
        action,
        entity,
        entityId,
        ...(details ? { details } : {})
      }
    });
  }

 private toAuthenticatedUser(user: {
  id: string;
  email: string;
  role: UserRole;
  displayName: string | null;
  designation: string | null;
  permissions: string[];
  mustChangePassword: boolean;
  sessionVersion: number;
  profileImageUrl: string | null;
}): AuthenticatedUser {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    displayName: user.displayName,
    designation: user.designation,
    permissions: user.permissions,
    profileImageUrl: user.profileImageUrl,
    mustChangePassword: user.mustChangePassword,
    sessionVersion: user.sessionVersion

  };
}
}
