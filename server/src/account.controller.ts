import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors
} from "@nestjs/common";
import {
  FileInterceptor
} from "@nestjs/platform-express";
import { memoryStorage } from "multer";
import { ApiConsumes, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { z } from "zod";
import { AuthGuard } from "./auth/auth.guard.js";
import { AccountService } from "./account.service.js";

const profileImageInterceptor = FileInterceptor("image", {
  storage: memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1,
    fields: 0,
    parts: 1
  },
  fileFilter: (_request, file, callback) => {
    if (!["image/jpeg", "image/png"].includes(file.mimetype)) {
      callback(
        new BadRequestException("Upload JPG, JPEG, or PNG images only."),
        false
      );
      return;
    }

    callback(null, true);
  }
});

const settingsSchema = z.object({
  displayName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()).optional(),
  currentPassword: z.string().min(1).max(128).optional()
});

@ApiTags("Account Settings")
@Controller("account")
@UseGuards(AuthGuard)
export class AccountController {
  constructor(
    @Inject(AccountService)
    private readonly accountService: AccountService
  ) {}

  @Get("settings")
  @ApiOperation({ summary: "Get the current user's account settings" })
  getSettings(@Req() request: Request) {
    return this.accountService.getSettings(request.user!.id);
  }

  @Patch("settings")
  @ApiOperation({ summary: "Update the current user's account settings" })
  updateSettings(
    @Body() body: unknown,
    @Req() request: Request
  ) {
    const parsed = settingsSchema.safeParse(body);

    if (!parsed.success) {
      throw new BadRequestException(
        "Enter a valid username, email address, and current password where required."
      );
    }

    return this.accountService.updateSettings(
      request.user!.id,
      parsed.data
    );
  }

  @Post("profile-image")
  @UseInterceptors(profileImageInterceptor)
  @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "Upload or replace the current user's profile picture" })
  uploadProfileImage(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() request: Request
  ) {
    if (!file) {
      throw new BadRequestException("Choose a profile picture to upload.");
    }

    return this.accountService.uploadProfileImage(
      request.user!.id,
      file
    );
  }
}
