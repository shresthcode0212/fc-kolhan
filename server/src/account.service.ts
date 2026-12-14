import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { v2 as cloudinary } from "cloudinary";
import { PrismaService } from "./prisma.service.js";
import { verifyPassword } from "./auth/password.js";

const MAX_PROFILE_IMAGE_SIZE = 2 * 1024 * 1024;

interface AccountSettingsUpdate {
  displayName?: string;
  email?: string;
  currentPassword?: string;
}

interface UploadedProfileImage {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

@Injectable()
export class AccountService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private getCloudinary() {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException("Profile image storage is not configured.");
    }

    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true
    });

    return cloudinary;
  }

  async getSettings(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, isActive: true },
      select: {
        id: true,
        email: true,
        displayName: true,
        designation: true,
        role: true,
        profileImageUrl: true
      }
    });

    if (!user) throw new NotFoundException("Account not found.");
    return user;
  }

  async updateSettings(userId: string, input: AccountSettingsUpdate) {
    const currentUser = await this.prisma.user.findFirst({
      where: { id: userId, isActive: true },
      select: {
        id: true,
        email: true,
        passwordHash: true
      }
    });

    if (!currentUser) throw new NotFoundException("Account not found.");

    const displayName = input.displayName?.trim();
    const email = input.email?.trim().toLowerCase();
    const emailChanged = email !== undefined && email !== currentUser.email;

    if (displayName !== undefined && (displayName.length < 2 || displayName.length > 120)) {
      throw new BadRequestException("Username must contain between 2 and 120 characters.");
    }

    if (emailChanged) {
      if (!input.currentPassword) {
        throw new BadRequestException("Enter your current password to change your email.");
      }

      if (!await verifyPassword(input.currentPassword, currentUser.passwordHash)) {
        throw new UnauthorizedException("The current password is incorrect.");
      }
    }

    if (displayName === undefined && !emailChanged) {
      throw new BadRequestException("There are no account changes to save.");
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const updatedUser = await transaction.user.update({
          where: { id: userId },
          data: {
            ...(displayName !== undefined ? { displayName } : {}),
            ...(emailChanged ? { email } : {})
          },
          select: {
            id: true,
            email: true,
            displayName: true,
            designation: true,
            role: true,
            profileImageUrl: true
          }
        });

        await transaction.auditLog.create({
          data: {
            actorUserId: userId,
            action: emailChanged ? "account.settings.email_updated" : "account.settings.profile_updated",
            entity: "user",
            entityId: userId
          }
        });

        return updatedUser;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException("An account with this email already exists.");
      }
      throw error;
    }
  }

  private detectImageType(file: UploadedProfileImage): "image/jpeg" | "image/png" {
    const isPng = file.buffer.subarray(0, 8).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    );

    const isJpeg =
      file.buffer.length >= 3 &&
      file.buffer[0] === 0xff &&
      file.buffer[1] === 0xd8 &&
      file.buffer[2] === 0xff;

    if (isPng && file.mimetype === "image/png") return "image/png";
    if (isJpeg && file.mimetype === "image/jpeg") return "image/jpeg";

    throw new BadRequestException("The uploaded file must be a valid JPG, JPEG, or PNG image.");
  }

  private uploadToCloudinary(buffer: Buffer): Promise<{ secure_url: string; public_id: string }> {
    const storage = this.getCloudinary();

    return new Promise((resolve, reject) => {
      const stream = storage.uploader.upload_stream(
        {
          folder: "fc-kolhan/profile-images",
          resource_type: "image",
          allowed_formats: ["jpg", "jpeg", "png"],
          transformation: [
            { width: 512, height: 512, crop: "fill", gravity: "auto" },
            { quality: "auto", fetch_format: "auto" }
          ]
        },
        (error, result) => {
          if (error || !result) {
            reject(new ServiceUnavailableException("Profile image upload failed. Please try again."));
            return;
          }

          resolve({
            secure_url: result.secure_url,
            public_id: result.public_id
          });
        }
      );

      stream.end(buffer);
    });
  }

  async uploadProfileImage(userId: string, file: UploadedProfileImage) {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException("Choose a profile picture to upload.");
    }

    if (
      file.buffer.length > MAX_PROFILE_IMAGE_SIZE ||
      file.size !== file.buffer.length
    ) {
      throw new BadRequestException("Profile pictures must not exceed 2 MB.");
    }

    this.detectImageType(file);

    const existingUser = await this.prisma.user.findFirst({
      where: { id: userId, isActive: true },
      select: {
        id: true,
        profileImagePublicId: true
      }
    });

    if (!existingUser) throw new NotFoundException("Account not found.");

    const uploaded = await this.uploadToCloudinary(file.buffer);

    try {
      const updatedUser = await this.prisma.$transaction(async (transaction) => {
        const user = await transaction.user.update({
          where: { id: userId },
          data: {
            profileImageUrl: uploaded.secure_url,
            profileImagePublicId: uploaded.public_id
          },
          select: {
            id: true,
            email: true,
            displayName: true,
            designation: true,
            role: true,
            profileImageUrl: true
          }
        });

        await transaction.auditLog.create({
          data: {
            actorUserId: userId,
            action: "account.settings.profile_image_updated",
            entity: "user",
            entityId: userId
          }
        });

        return user;
      });

      if (existingUser.profileImagePublicId) {
        try {
          await this.getCloudinary().uploader.destroy(existingUser.profileImagePublicId);
        } catch {
          // Keep the successful account update even if old-image cleanup fails.
        }
      }

      return updatedUser;
    } catch (error) {
      try {
        await this.getCloudinary().uploader.destroy(uploaded.public_id);
      } catch {
        // The database error remains the primary failure.
      }
      throw error;
    }
  }
}
