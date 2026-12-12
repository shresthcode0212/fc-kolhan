import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  Post,
  Req,
  UseGuards
} from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Prisma } from "@prisma/client";
import type { Request } from "express";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard.js";
import { AuthService } from "../auth/auth.service.js";
import { PasswordChangeGuard } from "../auth/password-change.guard.js";
import { Permissions } from "../auth/permissions.decorator.js";
import { PermissionsGuard } from "../auth/permissions.guard.js";
import { PrismaService } from "../prisma.service.js";

const createPlayerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  number: z.number().int().min(1).max(99),
  position: z.enum(["Goalkeeper", "Defender", "Midfielder", "Forward"]),
  teamId: z.string().uuid(),
  status: z.enum(["Active", "Pending"]).default("Active")
});

@ApiTags("Players")
@Controller("players")
@UseGuards(AuthGuard, PasswordChangeGuard, PermissionsGuard)
export class PlayersController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuthService) private readonly auth: AuthService
  ) {}

  @Get()
  @Permissions("players:read")
  @ApiOperation({ summary: "List club players" })
  listPlayers() {
    return this.prisma.player.findMany({
      include: { team: { select: { name: true } } },
      orderBy: [{ createdAt: "desc" }, { name: "asc" }]
    }).then((players) => players.map(({ team, ...player }) => ({
      ...player,
      team: team.name
    })));
  }

  @Post()
  @Permissions("players:write")
  @ApiOperation({ summary: "Register a player" })
  @ApiResponse({ status: 201, description: "Player created" })
  async createPlayer(@Body() body: unknown, @Req() request: Request) {
    const parsed = createPlayerSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message
      })));
    }

    try {
      const player = await this.prisma.player.create({
        data: parsed.data,
        include: { team: { select: { name: true } } }
      }).then(({ team, ...player }) => ({ ...player, team: team.name }));
      await this.auth.recordActivity(request.user!.id, "player.created", "player", player.id, {
        teamId: player.teamId
      });
      return player;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("That shirt number is already assigned to a player in this team.");
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        throw new BadRequestException("Select a valid team.");
      }
      throw error;
    }
  }
}
