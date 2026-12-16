import { describe, expect, it } from "vitest";
import {
  buildAvailabilitySummary,
  buildBulkPartialMessage,
  libraryGenerationKindKey,
  libraryKindKey,
  pendingReferencesRemovedPlaylist,
  publicationAvailabilityNote,
  spotifySelectionNote,
} from "./library-list-helpers";
import type { AvailabilityCheckResult } from "@melofuse/contracts";
import { en } from "@/i18n/locales/en";
import type { MessageKey } from "@/i18n/messages";
import { activePlaylist } from "@/test/playlist-fixtures";

function translate(
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  let text: string = en[key];
  for (const [name, value] of Object.entries(vars ?? {})) {
    text = text.replaceAll(`{${name}}`, String(value));
  }
  return text;
}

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

describe("libraryGenerationKindKey", () => {
  it("names each generation kind", () => {
    expect(libraryGenerationKindKey("artist_mix")).toBe("library.kindArtistMix");
    expect(libraryGenerationKindKey("genre_mix")).toBe("library.kindGenreMix");
    expect(libraryGenerationKindKey("discover_artist")).toBe(
      "library.kindDiscoverArtist",
    );
    expect(libraryGenerationKindKey("discover_track")).toBe(
      "library.kindDiscoverTrack",
    );
  });
});

describe("buildAvailabilitySummary", () => {
  const base: AvailabilityCheckResult = {
    completed: true,
    checkedCount: 3,
    availableCount: 1,
    absentCount: 1,
    notFoundCount: 1,
    unchangedCount: 0,
    error: null,
  };

  it("reports only the outcomes that actually changed", () => {
    expect(buildAvailabilitySummary(base, translate)).toBe(
      "Checked. 1 still in your Spotify library, 1 not in your Spotify library, 1 not reachable on Spotify.",
    );
  });

  it("omits zero counts from a clean check", () => {
    expect(
      buildAvailabilitySummary(
        {
          ...base,
          checkedCount: 2,
          availableCount: 2,
          absentCount: 0,
          notFoundCount: 0,
        },
        translate,
      ),
    ).toBe("Checked. 2 still in your Spotify library.");
  });

  it("does not present an unfinished listing as a complete check", () => {
    expect(
      buildAvailabilitySummary(
        {
          ...base,
          completed: false,
          availableCount: 1,
          absentCount: 0,
          notFoundCount: 0,
          error: { category: "rate_limit", retryAfterSeconds: 30 },
        },
        translate,
      ),
    ).toBe(
      "Spotify is temporarily limiting requests from Melofuse and asked to wait about 30 seconds before trying again. 1 confirmed in your Spotify library. The rest kept their previous status.",
    );
  });

  it("does not describe a finished check as successful when an error remains", () => {
    expect(
      buildAvailabilitySummary(
        {
          ...base,
          unchangedCount: 2,
          error: { category: "forbidden" },
        },
        translate,
      ),
    ).toBe(
      "Some publications couldn’t be confirmed. 1 still in your Spotify library, 1 not in your Spotify library, 1 not reachable on Spotify. 2 kept their previous status.",
    );
    expect(
      buildAvailabilitySummary(
        { ...base, error: { category: "authentication" } },
        translate,
      ),
    ).not.toMatch(/^Checked\./);
  });

  it("says when nothing was published to check", () => {
    expect(
      buildAvailabilitySummary(
        {
          ...base,
          checkedCount: 0,
          availableCount: 0,
          absentCount: 0,
          notFoundCount: 0,
        },
        translate,
      ),
    ).toBe("No publications to check. Saved creations stay in Melofuse.");
  });
});

describe("spotifySelectionNote", () => {
  it("stays quiet when every selected publication can be removed", () => {
    expect(spotifySelectionNote(2, 2, translate)).toBeNull();
  });

  it("names how many of a mixed selection can leave Spotify", () => {
    expect(spotifySelectionNote(4, 2, translate)).toBe(
      "2 of 4 can be removed from Spotify. The others are not in your Spotify library or were not found there.",
    );
  });

  it("says when none of the selection can leave Spotify", () => {
    expect(spotifySelectionNote(3, 0, translate)).toBe(
      "None of the selected publications can be removed from Spotify.",
    );
  });
});

describe("buildBulkPartialMessage", () => {
  it("does not claim removals that did not happen", () => {
    expect(
      buildBulkPartialMessage(
        { action: "remove_from_spotify", affected: 0, failed: 3 },
        translate,
      ),
    ).toBe("Nothing was removed. 3 left unchanged.");
  });

  it("separates Spotify removals from rows left unchanged", () => {
    expect(
      buildBulkPartialMessage(
        { action: "remove_from_spotify", affected: 2, failed: 1 },
        translate,
      ),
    ).toBe("Removed 2 from your Spotify library. 1 left unchanged.");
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
          action: "remove_from_melofuse",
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
          action: "remove_from_melofuse",
          playlistIds: ["a", "b"],
          count: 2,
        },
        new Set(["a", "b"]),
      ),
    ).toBe(false);
  });
});
