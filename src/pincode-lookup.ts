import { useEffect, useState } from "react";

export interface PinCodeLocation {
  city: string;
  district: string;
  state: string;
}

export type PinCodeLookupState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "found"; location: PinCodeLocation }
  | { status: "not-found" }
  | { status: "error"; message: string };

type PinCodeDirectory = Record<string, PinCodeLocation>;

let directoryPromise: Promise<PinCodeDirectory> | undefined;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseDirectory(value: unknown): PinCodeDirectory {
  if (!isRecord(value)) {
    throw new Error("The local PIN directory has an invalid format.");
  }

  const directory: PinCodeDirectory = {};
  for (const [pinCode, entry] of Object.entries(value)) {
    if (
      !/^\d{6}$/.test(pinCode) ||
      !isRecord(entry) ||
      typeof entry.city !== "string" ||
      typeof entry.district !== "string" ||
      typeof entry.state !== "string"
    ) {
      throw new Error(`The local PIN directory has an invalid entry for ${pinCode}.`);
    }

    directory[pinCode] = {
      city: entry.city,
      district: entry.district,
      state: entry.state
    };
  }
  return directory;
}

function loadDirectory(): Promise<PinCodeDirectory> {
  directoryPromise ??= fetch("/data/pincode-locations.json", { cache: "force-cache" })
    .then((response) => {
      if (!response.ok) {
        throw new Error(`The local PIN directory request failed (HTTP ${response.status}).`);
      }
      return response.json() as Promise<unknown>;
    })
    .then(parseDirectory)
    .catch((error: unknown) => {
      directoryPromise = undefined;
      throw error;
    });

  return directoryPromise;
}

export function usePinCodeLookup(pinCode: string): PinCodeLookupState {
  const [lookup, setLookup] = useState<PinCodeLookupState>({ status: "idle" });

  useEffect(() => {
    if (!/^\d{6}$/.test(pinCode)) {
      setLookup({ status: "idle" });
      return;
    }

    let active = true;
    setLookup({ status: "loading" });
    loadDirectory()
      .then((directory) => {
        if (!active) return;
        const location = directory[pinCode];
        setLookup(location ? { status: "found", location } : { status: "not-found" });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLookup({
          status: "error",
          message: error instanceof Error ? error.message : "Unknown PIN directory error."
        });
      });

    return () => {
      active = false;
    };
  }, [pinCode]);

  return lookup;
}

export function getPinCodeLookupMessage(lookup: PinCodeLookupState): string {
  switch (lookup.status) {
    case "idle":
      return "City, district and state are looked up locally after you enter a 6-digit PIN.";
    case "loading":
      return "Looking up this PIN in the local directory...";
    case "found":
      return "Local PIN match found. Verify the location details and edit them if needed.";
    case "not-found":
      return "PIN code not found in the local directory. Enter the city, district and state manually.";
    case "error":
      return `Could not load the local PIN directory: ${lookup.message} Enter the location manually.`;
  }
}
