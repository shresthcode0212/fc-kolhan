import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { Injectable, OnModuleInit } from "@nestjs/common";

@Injectable()
export class ApplicationDataCipher implements OnModuleInit {
  private key!: Buffer;

  onModuleInit(): void {
    const key = process.env.APPLICATION_DATA_ENCRYPTION_KEY ?? "";
    if (!/^[a-f\d]{64}$/i.test(key)) {
      throw new Error("APPLICATION_DATA_ENCRYPTION_KEY must be 64 hexadecimal characters.");
    }
    this.key = Buffer.from(key, "hex");
  }

  encrypt(value: unknown): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
    return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), encrypted.toString("base64")].join(".");
  }

  decrypt<T>(value: string): T {
    const [version, ivText, tagText, encryptedText, extra] = value.split(".");
    if (version !== "v1" || !ivText || !tagText || !encryptedText || extra !== undefined) {
      throw new Error("Stored academy application data has an unsupported format.");
    }

    const iv = Buffer.from(ivText, "base64");
    const authTag = Buffer.from(tagText, "base64");
    const encrypted = Buffer.from(encryptedText, "base64");
    if (iv.length !== 12 || authTag.length !== 16 || encrypted.length === 0) {
      throw new Error("Stored academy application data is invalid.");
    }

    const decipher = createDecipheriv("aes-256-gcm", this.key, iv);
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return JSON.parse(plaintext.toString("utf8")) as T;
  }

  encryptBuffer(value: Buffer): Uint8Array<ArrayBuffer> {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const encrypted = Buffer.concat([cipher.update(value), cipher.final()]);
    const stored = new Uint8Array(29 + encrypted.length);
    stored[0] = 1;
    stored.set(iv, 1);
    stored.set(cipher.getAuthTag(), 13);
    stored.set(encrypted, 29);
    return stored;
  }

  decryptBuffer(value: Uint8Array): Buffer {
    const stored = Buffer.from(value);
    if (stored.length <= 29 || stored[0] !== 1) {
      throw new Error("Stored academy document data has an unsupported format.");
    }

    const iv = stored.subarray(1, 13);
    const authTag = stored.subarray(13, 29);
    const encrypted = stored.subarray(29);
    const decipher = createDecipheriv("aes-256-gcm", this.key, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
  }
}
