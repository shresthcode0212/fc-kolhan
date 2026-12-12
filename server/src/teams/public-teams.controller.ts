import { Controller, Get, Inject, NotFoundException } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../prisma.service.js";

@ApiTags("Public teams")
@Controller("public/teams")
export class PublicTeamsController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get("senior")
  @ApiOperation({ summary: "Get the public senior team roster" })
  async getSeniorTeam() {
    const team = await this.prisma.team.findUnique({
      where: { name: "Senior Team" },
      select: {
        name: true,
        ageGroup: true,
        players: {
          where: { status: "Active" },
          orderBy: [{ number: "asc" }, { name: "asc" }],
          select: { id: true, name: true, number: true, position: true }
        }
      }
    });

    if (!team) throw new NotFoundException("The senior team is not available.");
    return team;
  }
}
