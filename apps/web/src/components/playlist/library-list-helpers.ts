import type {
  AvailabilityCheckResult,
  BulkLibraryAction,
  BulkLibraryResult,
  PlaylistAvailability,
  PlaylistKind,
  PlaylistSummary,
} from "@blendify/contracts";
import type { PendingLibraryConfirm } from "@/components/playlist/library-types";
import type { MessageKey } from "@/i18n/messages";
import { formatSpotifyLimitMessage } from "@/lib/api-error";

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

export function libraryGenerationKindKey(
  kind: PlaylistKind,
):
  | "library.kindArtistMix"
  | "library.kindGenreMix"
  | "library.kindDiscoverArtist"
  | "library.kindDiscoverTrack" {
  switch (kind) {
    case "artist_mix":
      return "library.kindArtistMix";
    case "genre_mix":
      return "library.kindGenreMix";
    case "discover_artist":
      return "library.kindDiscoverArtist";
    case "discover_track":
      return "library.kindDiscoverTrack";
  }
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

export function spotifySelectionNote(
  selectedCount: number,
  eligibleCount: number,
  t: Translate,
): string | null {
  if (selectedCount === 0 || eligibleCount === selectedCount) {
    return null;
  }
  if (eligibleCount === 0) {
    return t("library.selectionSpotifyNone");
  }
  return t("library.selectionSpotifyMixed", {
    eligible: eligibleCount,
    selected: selectedCount,
  });
}

export function buildBulkPartialMessage(
  result: BulkLibraryResult,
  t: Translate,
): string {
  if (result.affected === 0) {
    return t("library.bulkPartialNone", { failed: result.failed });
  }
  return t(
    result.action === "remove_from_spotify"
      ? "library.bulkPartialSpotify"
      : "library.bulkPartialBlendify",
    { affected: result.affected, failed: result.failed },
  );
}

export function buildAvailabilitySummary(
  result: AvailabilityCheckResult,
  t: Translate,
): string {
  const notice = providerNotice(result, t);
  if (!result.completed) {
    return stoppedSummary(result, t, notice);
  }
  if (result.error) {
    return partialSummary(result, t, notice);
  }
  return successSummary(result, t);
}

function providerNotice(
  result: AvailabilityCheckResult,
  t: Translate,
): string | null {
  const error = result.error;
  if (!error) {
    return null;
  }
  if (error.category === "authentication") {
    return t("errors.spotifyReauthRequired");
  }
  if (error.category === "rate_limit") {
    return formatSpotifyLimitMessage(t, {
      seconds: error.retryAfterSeconds,
      source: error.retryAfterSeconds ? "spotify" : null,
    });
  }
  return null;
}

function stoppedSummary(
  result: AvailabilityCheckResult,
  t: Translate,
  notice: string | null,
): string {
  if (result.availableCount > 0) {
    return joinParts([
      notice,
      notice ? null : t("library.refreshStoppedLead"),
      t("library.refreshConfirmed", { count: result.availableCount }),
      t("library.refreshKeptRest"),
    ]);
  }
  return joinParts([
    notice,
    notice ? t("library.refreshKeptAll") : t("library.refreshStoppedNone"),
  ]);
}

function partialSummary(
  result: AvailabilityCheckResult,
  t: Translate,
  notice: string | null,
): string {
  const details = outcomeDetails(result, t);
  return joinParts([
    notice,
    notice ? null : t("library.refreshPartialLead"),
    details ? `${details}.` : null,
    keptClause(result.unchangedCount, t),
  ]);
}

function successSummary(result: AvailabilityCheckResult, t: Translate): string {
  const details = outcomeDetails(result, t);
  if (!details) {
    return t("library.refreshNone");
  }
  return t("library.refreshChecked", { details });
}

function outcomeDetails(
  result: AvailabilityCheckResult,
  t: Translate,
): string | null {
  const parts = [
    result.availableCount > 0
      ? t("library.refreshAvailable", { count: result.availableCount })
      : null,
    result.absentCount > 0
      ? t("library.refreshAbsent", { count: result.absentCount })
      : null,
    result.notFoundCount > 0
      ? t("library.refreshNotFound", { count: result.notFoundCount })
      : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(", ") : null;
}

function keptClause(count: number, t: Translate): string | null {
  if (count <= 0) {
    return null;
  }
  if (count === 1) {
    return t("library.refreshKeptOne");
  }
  return t("library.refreshKeptMany", { count });
}

function joinParts(parts: Array<string | null>): string {
  return parts.filter((part): part is string => part !== null).join(" ");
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
