export const applicationDocumentAccept = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

const maxApplicationDocumentSize = 2 * 1024 * 1024;
const allowedDocumentExtensions = new Set(["pdf", "jpg", "jpeg", "png"]);
const allowedDocumentMimeTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);

export function getApplicationDocumentError(file: File): string | undefined {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (file.size === 0 || file.size > maxApplicationDocumentSize) {
    return "Choose a file up to 2 MB.";
  }
  if (!allowedDocumentExtensions.has(extension) || (file.type && !allowedDocumentMimeTypes.has(file.type))) {
    return "Choose a PDF, JPG, JPEG, or PNG file.";
  }
  return undefined;
}
