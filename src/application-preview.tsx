export interface ApplicationPreviewField {
  label: string;
  value: string;
}

export interface ApplicationPreviewSection {
  title: string;
  fields: ApplicationPreviewField[];
}

export function createApplicationPreviewSection<T extends object>(
  title: string,
  data: T,
  fields: readonly { key: keyof T; label: string }[]
): ApplicationPreviewSection {
  return {
    title,
    fields: fields.map(({ key, label }) => ({ label, value: formatPreviewValue(data[key]) }))
  };
}

function humanizeKey(key: string): string {
  return key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, (letter) => letter.toUpperCase());
}

function formatPreviewValue(value: unknown): string {
  if (typeof value === "string") return value.trim() || "Not provided";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    const formattedItems = value
      .map((item) => formatPreviewValue(item))
      .filter((item) => item !== "Not provided");
    return formattedItems.length ? formattedItems.join("\n") : "Not provided";
  }
  if (value && typeof value === "object") {
    const formattedEntries = Object.entries(value)
      .filter(([, entryValue]) => entryValue !== "" && entryValue !== null && entryValue !== undefined)
      .map(([key, entryValue]) => `${humanizeKey(key)}: ${formatPreviewValue(entryValue)}`);
    return formattedEntries.length ? formattedEntries.join(" · ") : "Not provided";
  }
  return "Not provided";
}

export function ApplicationPreview({ sections }: { sections: ApplicationPreviewSection[] }) {
  return (
    <div className="academy-application-preview" aria-label="Submitted application preview">
      {sections.map((section) => (
        <section className="academy-application-preview-section" key={section.title}>
          <h2>{section.title}</h2>
          <dl>
            {section.fields.map((field) => (
              <div key={field.label}>
                <dt>{field.label}</dt>
                <dd>{field.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];

  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (context.measureText(candidate).width <= maxWidth) {
        line = candidate;
        continue;
      }

      if (line) lines.push(line);
      line = "";
      for (const character of word) {
        const next = line + character;
        if (context.measureText(next).width > maxWidth && line) {
          lines.push(line);
          line = character;
        } else {
          line = next;
        }
      }
    }
    lines.push(line || " ");
  }

  return lines;
}

export async function downloadApplicationPreviewImage(
  title: string,
  registrationNumber: string,
  sections: ApplicationPreviewSection[]
): Promise<void> {
  const width = 1200;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = 1;
  const measureContext = canvas.getContext("2d");
  if (!measureContext) throw new Error("Your browser could not prepare the application preview.");

  measureContext.font = "16px Arial, sans-serif";
  const preparedSections = sections.map((section) => ({
    title: section.title,
    fields: section.fields.map((field) => ({
      label: field.label,
      lines: wrapText(measureContext, field.value, width - 112)
    }))
  }));
  let imageHeight = 236 + 48;
  for (const section of preparedSections) {
    imageHeight += 38;
    for (const field of section.fields) imageHeight += 18 + field.lines.length * 24 + 11;
  }
  canvas.height = imageHeight;

  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser could not prepare the application preview.");
  context.fillStyle = "#f4f2ec";
  context.fillRect(0, 0, width, imageHeight);
  context.fillStyle = "#193a29";
  context.fillRect(0, 0, width, 204);
  context.fillStyle = "#e6c876";
  context.font = "700 17px Arial, sans-serif";
  context.fillText("FC KOLHAN ACADEMY", 56, 49);
  context.fillStyle = "#ffffff";
  context.font = "700 34px Arial, sans-serif";
  context.fillText(title.toUpperCase(), 56, 103);
  context.font = "16px Arial, sans-serif";
  context.fillText(`Registration number: ${registrationNumber}`, 56, 145);
  context.fillText(`Submitted: ${new Date().toLocaleString()}`, 56, 174);

  context.fillStyle = "#ffffff";
  context.fillRect(36, 184, width - 72, imageHeight - 220);
  let y = 236;
  for (const section of preparedSections) {
    context.fillStyle = "#193a29";
    context.font = "700 21px Arial, sans-serif";
    context.fillText(section.title, 56, y);
    y += 30;
    context.fillStyle = "#e7e2d7";
    context.fillRect(56, y - 10, width - 112, 1);
    y += 8;

    for (const field of section.fields) {
      context.fillStyle = "#73796f";
      context.font = "700 12px Arial, sans-serif";
      context.fillText(field.label, 56, y);
      y += 18;
      context.fillStyle = "#17231b";
      context.font = "16px Arial, sans-serif";
      for (const line of field.lines) {
        context.fillText(line, 56, y);
        y += 24;
      }
      y += 11;
    }
  }

  const image = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Your browser could not create the application preview image."));
    }, "image/png");
  });
  const objectUrl = URL.createObjectURL(image);
  const link: HTMLAnchorElement = document.createElement("a");
  const safeRegistrationNumber = registrationNumber.replace(/[^a-z0-9-]+/gi, "-");
  link.href = objectUrl;
  link.download = `fc-kolhan-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${safeRegistrationNumber}.png`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
