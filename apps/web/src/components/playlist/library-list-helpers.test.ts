import { describe, expect, it } from "vitest";
import {
  buildAvailabilitySummary,
  libraryKindKey,
  pendingReferencesRemovedPlaylist,
  publicationAvailabilityNote,
} from "./library-list-helpers";
import type { AvailabilityCheckResult } from "@blendify/contracts";
import { activePlaylist } from "@/test/playlist-fixtures";

describe("libraryKindKey", () => {
  it("groups playlist kinds into Mix and Discover", () => {
    expect(libraryKindKey("artist_mix")).toBe("library.kindMix");
    expect(libraryKindKey("genre_mix")).toBe("library.kindMix");
    expect(libraryKindKey("discover_artist")).toBe("library.kindDiscover");
    expect(libraryKindKey("discover_track")).toBe("library.kindDiscover");
  });
});

describe("publicationAvailabilityNote", () => {
  it("stays quiet for a publication that is still available", () => {
    expect(publicationAvailabilityNote("available")).toBeNull();
  });

  it.each([
    ["absent", "library.availabilityAbsent", "warning"],
    ["not_found", "library.availabilityNotFound", "warning"],
    ["unknown", "library.availabilityUnknown", "neutral"],
  ] as const)("describes %s without an error tone", (state, key, tone) => {
    expect(publicationAvailabilityNote(state)).toEqual({ state, key, tone });
  });
});

describe("buildAvailabilitySummary", () => {
  const translate = (key: string, vars?: Record<string, string | number>) => {
    const table: Record<string, string> = {
      "library.refreshSuccess":
        "Checked. {availableCount} available, {absentCount} absent, {notFoundCount} not found.",
      "library.refreshIncomplete":
        "Stopped. {availableCount} confirmed. The rest were left unchanged.",
      "library.refreshPartial":
        "Partial. {availableCount} available, {absentCount} absent, {notFoundCount} not found.",
    };
    let text = table[key] ?? key;
    for (const [name, value] of Object.entries(vars ?? {})) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
    return text;
  };

  const base: AvailabilityCheckResult = {
    completed: true,
    checkedCount: 3,
    availableCount: 1,
    absentCount: 1,
    notFoundCount: 1,
    unchangedCount: 0,
    error: null,
  };

  it("reports the three outcomes when the check finished", () => {
    expect(buildAvailabilitySummary(base, translate as never)).toBe(
      "Checked. 1 available, 1 absent, 1 not found.",
    );
  });

  it("does not present an unfinished listing as a complete check", () => {
    expect(
      buildAvailabilitySummary(
        { ...base, completed: false, error: { category: "rate_limit" } },
        translate as never,
      ),
    ).toBe("Stopped. 1 confirmed. The rest were left unchanged.");
  });

  it("reports individual failures separately from a finished listing", () => {
    expect(
      buildAvailabilitySummary(
        { ...base, error: { category: "forbidden" } },
        translate as never,
      ),
    ).toBe("Partial. 1 available, 1 absent, 1 not found.");
  });
});

describe("pendingReferencesRemovedPlaylist", () => {
  it("is false when there is no pending confirm", () => {
    expect(
      pendingReferencesRemovedPlaylist(null, new Set(["playlist-1"])),
    ).toBe(false);
  });

  it("is false for an alert, which references no playlist", () => {
    expect(
      pendingReferencesRemovedPlaylist(
        { kind: "alert", title: "t", description: "d" },
        new Set(),
      ),
    ).toBe(false);
  });

  it("is true when the pending single playlist is no longer visible", () => {
    expect(
      pendingReferencesRemovedPlaylist(
        { kind: "delete", playlist: activePlaylist },
        new Set(["other-id"]),
      ),
    ).toBe(true);
  });

  it("is false when the pending single playlist is still visible", () => {
    expect(
      pendingReferencesRemovedPlaylist(
        { kind: "delete", playlist: activePlaylist },
        new Set([activePlaylist.id]),
      ),
    ).toBe(false);
  });

  it("is true when any id in a pending bulk action was removed", () => {
    expect(
      pendingReferencesRemovedPlaylist(
        {
          kind: "bulk",
          action: "remove_from_blendify",
          playlistIds: ["a", "b"],
          count: 2,
        },
        new Set(["a"]),
      ),
    ).toBe(true);
  });

  it("is false when every id in a pending bulk action is still visible", () => {
    expect(
      pendingReferencesRemovedPlaylist(
        {
          kind: "bulk",
          action: "remove_from_blendify",
          playlistIds: ["a", "b"],
          count: 2,
        },
        new Set(["a", "b"]),
      ),
    ).toBe(false);
  });
});
