import type {
  AvailabilityCheckResult,
  BulkLibraryAction,
  PlaylistAvailability,
  PlaylistSummary,
} from "@blendify/contracts";
import type { PendingLibraryConfirm } from "@/components/playlist/library-types";
import type { MessageKey } from "@/i18n/messages";

type Translate = (
  key: MessageKey,
  vars?: Record<string, string | number>,
) => string;

export function libraryKindKey(
  kind: PlaylistSummary["kind"],
): "library.kindMix" | "library.kindDiscover" {
  return kind === "artist_mix" || kind === "genre_mix"
    ? "library.kindMix"
    : "library.kindDiscover";
}

export type ConfirmCopy = {
  title: string;
  description: string;
  danger: boolean;
};

export function publicationAvailabilityNote(state: PlaylistAvailability) {
  switch (state) {
    case "available":
      return null;
    case "absent":
      return {
        state,
        key: "library.availabilityAbsent" as const,
        tone: "warning" as const,
      };
    case "not_found":
      return {
        state,
        key: "library.availabilityNotFound" as const,
        tone: "warning" as const,
      };
    case "unknown":
      return {
        state,
        key: "library.availabilityUnknown" as const,
        tone: "neutral" as const,
      };
  }
}

export function canOpenPublication(playlist: PlaylistSummary): boolean {
  const { state, spotifyUrl } = playlist.publication;
  return (
    (state === "available" || state === "unknown") && Boolean(spotifyUrl)
  );
}

export function canRemoveFromSpotify(playlist: PlaylistSummary): boolean {
  const { state } = playlist.publication;
  return state === "available" || state === "unknown";
}

export function buildConfirmCopy(
  pending: PendingLibraryConfirm | null,
  t: Translate,
): ConfirmCopy | null {
  if (!pending) {
    return null;
  }
  if (pending.kind === "alert") {
    return {
      title: pending.title,
      description: pending.description,
      danger: false,
    };
  }
  if (pending.kind === "bulk") {
    return buildBulkConfirmCopy(pending, t);
  }
  return buildSingleConfirmCopy(pending, t);
}

function buildBulkConfirmCopy(
  pending: Extract<PendingLibraryConfirm, { kind: "bulk" }>,
  t: Translate,
): ConfirmCopy {
  const spotify = pending.action === "remove_from_spotify";
  return {
    title: t(spotify ? "library.bulkPurgeTitle" : "library.bulkRemoveTitle"),
    description: t(
      spotify
        ? "library.bulkPurgeSelectedConfirm"
        : "library.bulkRemoveSelectedConfirm",
      { count: pending.count },
    ),
    danger: true,
  };
}

function buildSingleConfirmCopy(
  pending: Extract<PendingLibraryConfirm, { kind: "delete" | "spotify" }>,
  t: Translate,
): ConfirmCopy {
  const spotify = pending.kind === "spotify";
  return {
    title: t(spotify ? "library.purgeTitle" : "library.deleteTitle"),
    description: t(
      spotify ? "library.purgeSpotifyConfirm" : "library.deleteConfirmActive",
      { name: pending.playlist.name },
    ),
    danger: true,
  };
}

export function toggleIdInSet(current: Set<string>, id: string): Set<string> {
  const next = new Set(current);
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  return next;
}

export function visibleSelectionState(
  playlists: PlaylistSummary[],
  selectedIds: Set<string>,
) {
  const selectedPlaylists = playlists.filter((playlist) =>
    selectedIds.has(playlist.id),
  );
  const selectedRemovable = selectedPlaylists.filter(canRemoveFromSpotify);
  const allVisibleSelected =
    playlists.length > 0 &&
    playlists.every((playlist) => selectedIds.has(playlist.id));

  return { selectedPlaylists, selectedRemovable, allVisibleSelected };
}

export type BulkPendingInput = {
  action: BulkLibraryAction;
  playlists: PlaylistSummary[];
};

export function toBulkPending({
  action,
  playlists,
}: BulkPendingInput): PendingLibraryConfirm {
  return {
    kind: "bulk",
    action,
    playlistIds: playlists.map(({ id }) => id),
    count: playlists.length,
  };
}

export function buildAvailabilitySummary(
  result: AvailabilityCheckResult,
  t: Translate,
): string {
  if (!result.completed) {
    return t("library.refreshIncomplete", {
      availableCount: result.availableCount,
    });
  }
  if (result.error) {
    return t("library.refreshPartial", {
      availableCount: result.availableCount,
      absentCount: result.absentCount,
      notFoundCount: result.notFoundCount,
    });
  }
  return t("library.refreshSuccess", {
    availableCount: result.availableCount,
    absentCount: result.absentCount,
    notFoundCount: result.notFoundCount,
  });
}

export function pendingReferencesRemovedPlaylist(
  pending: PendingLibraryConfirm | null,
  visibleIds: Set<string>,
): boolean {
  if (!pending || pending.kind === "alert") {
    return false;
  }
  if (pending.kind === "bulk") {
    return pending.playlistIds.some((id) => !visibleIds.has(id));
  }
  return !visibleIds.has(pending.playlist.id);
}
