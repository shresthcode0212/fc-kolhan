import { Controller, Get, Inject, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "../auth/auth.guard.js";
import { PasswordChangeGuard } from "../auth/password-change.guard.js";
import { Permissions } from "../auth/permissions.decorator.js";
import { PermissionsGuard } from "../auth/permissions.guard.js";
import { PrismaService } from "../prisma.service.js";

@ApiTags("Teams")
@Controller("teams")
@UseGuards(AuthGuard, PasswordChangeGuard, PermissionsGuard)
export class TeamsController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  @Permissions("teams:read")
  @ApiOperation({ summary: "List teams for player registration" })
  listTeams() {
    return this.prisma.team.findMany({
      select: { id: true, name: true, ageGroup: true },
      orderBy: { name: "asc" }
    });
  }
}
