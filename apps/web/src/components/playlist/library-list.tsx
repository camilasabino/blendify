import { useId } from "react";
import { ListChecks, Minus, RefreshCw, Trash2, X } from "lucide-react";
import type { PlaylistSummary } from "@blendify/contracts";
import { Checkbox } from "@/components/ui/checkbox";
import { LibraryItem } from "@/components/playlist/library-item";
import {
  spotifySelectionNote,
  toBulkPending,
  type ConfirmCopy,
} from "@/components/playlist/library-list-helpers";
import type { PendingLibraryConfirm } from "@/components/playlist/library-types";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { EmptyState, ErrorState } from "@/components/ui/feedback";
import { SearchField } from "@/components/ui/search-field";
import { LoadingState } from "@/components/ui/spinner";
import { useLibraryList } from "@/hooks/use-library-list";
import { useT } from "@/i18n/use-t";

function LibraryToolbar({
  search,
  onSearchChange,
  showSelectionToggle,
  selecting,
  onToggleSelecting,
  refreshing,
  busy,
  onRefresh,
}: Readonly<{
  search: string;
  onSearchChange: (value: string) => void;
  showSelectionToggle: boolean;
  selecting: boolean;
  onToggleSelecting: () => void;
  refreshing: boolean;
  busy: boolean;
  onRefresh: () => void;
}>) {
  const t = useT();
  const hintId = useId();
  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchField
          value={search}
          onChange={onSearchChange}
          placeholder={t("library.searchPlaceholder")}
          clearLabel={t("library.clearSearch")}
          className="min-w-0 flex-1 sm:max-w-md lg:max-w-lg"
        />
        <div className="flex flex-wrap gap-2">
          {showSelectionToggle ? (
            <Button size="sm" variant="ghost" onClick={onToggleSelecting}>
              {selecting ? (
                <X aria-hidden className="size-3.5" />
              ) : (
                <ListChecks aria-hidden className="size-3.5" />
              )}
              {selecting
                ? t("library.doneSelecting")
                : t("library.editSelection")}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            loading={refreshing}
            disabled={busy || selecting}
            aria-describedby={hintId}
            onClick={onRefresh}
          >
            {!refreshing ? (
              <RefreshCw aria-hidden className="size-3.5" />
            ) : null}
            {t("library.refresh")}
          </Button>
        </div>
      </div>
      <p id={hintId} className="type-caption max-w-[62ch] text-ink-muted">
        {t("library.refreshHint")}
      </p>
    </div>
  );
}

function LibrarySelectionBar({
  selectedPlaylists,
  selectedRemovable,
  allVisibleSelected,
  onToggleAllVisible,
  onAskConfirm,
}: Readonly<{
  selectedPlaylists: PlaylistSummary[];
  selectedRemovable: PlaylistSummary[];
  allVisibleSelected: boolean;
  onToggleAllVisible: (selectAll: boolean) => void;
  onAskConfirm: (confirm: PendingLibraryConfirm) => void;
}>) {
  const t = useT();
  const hasSelection = selectedPlaylists.length > 0;
  const eligibility = spotifySelectionNote(
    selectedPlaylists.length,
    selectedRemovable.length,
    t,
  );

  return (
    <div className="flex flex-col gap-3 rounded-card border border-divider bg-card p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-2">
        {hasSelection ? (
          <p className="type-label text-ink">
            {selectedPlaylists.length === 1
              ? t("library.selectedCountOne")
              : t("library.selectedCountMany", {
                  count: selectedPlaylists.length,
                })}
          </p>
        ) : (
          <p className="text-sm text-ink-secondary">{t("library.selectHint")}</p>
        )}
        {eligibility ? (
          <p className="type-caption max-w-[48ch] text-pretty text-ink-secondary">
            {eligibility}
          </p>
        ) : null}
        <label className="inline-flex items-center gap-2 text-sm text-ink-secondary">
          <Checkbox
            checked={allVisibleSelected}
            onChange={() => onToggleAllVisible(!allVisibleSelected)}
          />
          {allVisibleSelected
            ? t("library.deselectAll")
            : t("library.selectAllVisible")}
        </label>
      </div>
      {hasSelection ? (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              onAskConfirm(
                toBulkPending({
                  action: "remove_from_blendify",
                  playlists: selectedPlaylists,
                }),
              )
            }
          >
            <Minus aria-hidden className="size-3.5" />
            {t("library.bulkRemoveSelected", {
              count: selectedPlaylists.length,
            })}
          </Button>
          {selectedRemovable.length ? (
            <Button
              size="sm"
              variant="danger"
              onClick={() =>
                onAskConfirm(
                  toBulkPending({
                    action: "remove_from_spotify",
                    playlists: selectedRemovable,
                  }),
                )
              }
            >
              <Trash2 aria-hidden className="size-3.5" />
              {t("library.bulkPurgeSelected", {
                count: selectedRemovable.length,
              })}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function LibraryConfirmDialog({
  pending,
  confirmCopy,
  busy,
  onCancel,
  onConfirm,
}: Readonly<{
  pending: PendingLibraryConfirm | null;
  confirmCopy: ConfirmCopy;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}>) {
  const t = useT();
  const isAlert = pending?.kind === "alert";
  return (
    <ConfirmDialog
      open
      title={confirmCopy.title}
      description={confirmCopy.description}
      confirmLabel={isAlert ? t("library.dismiss") : t("library.confirmAction")}
      cancelLabel={isAlert ? undefined : t("common.cancel")}
      workingLabel={t("library.working")}
      danger={confirmCopy.danger}
      busy={busy}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}

function LibraryPlaylistList({
  playlists,
  total,
  selecting,
  selectedIds,
  onToggleSelect,
  onAskConfirm,
  hasNextPage,
  fetchingNextPage,
  onLoadMore,
}: Readonly<{
  playlists: PlaylistSummary[];
  total: number;
  selecting: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onAskConfirm: (confirm: PendingLibraryConfirm) => void;
  hasNextPage: boolean;
  fetchingNextPage: boolean;
  onLoadMore: () => void;
}>) {
  const t = useT();
  return (
    <>
      <p className="type-caption tabular-nums text-ink-muted">
        {t("library.showingCount", { shown: playlists.length, total })}
      </p>
      <ul className="m-0 divide-y divide-row-line overflow-visible rounded-card border border-divider bg-card p-0">
        {playlists.map((playlist) => (
          <LibraryItem
            key={playlist.id}
            playlist={playlist}
            selecting={selecting}
            selected={selectedIds.has(playlist.id)}
            onToggleSelect={onToggleSelect}
            onAskConfirm={onAskConfirm}
          />
        ))}
      </ul>
      {hasNextPage ? (
        <div className="flex justify-center">
          <Button
            variant="secondary"
            loading={fetchingNextPage}
            onClick={onLoadMore}
          >
            {t("library.loadMore")}
          </Button>
        </div>
      ) : null}
    </>
  );
}

export function LibraryList() {
  const list = useLibraryList();
  const t = list.t;

  if (list.libraryQuery.isLoading) {
    return <LoadingState label={t("library.loading")} />;
  }
  if (list.libraryQuery.isError) {
    return (
      <ErrorState
        message={t("library.loadError")}
        retryLabel={t("common.retry")}
        onRetry={() => void list.libraryQuery.refetch()}
      />
    );
  }

  const emptyTitle = list.debouncedSearch
    ? "library.searchEmptyTitle"
    : "library.emptyTitle";
  const emptyBody = list.debouncedSearch
    ? "library.searchEmptyBody"
    : "library.emptyBody";

  return (
    <div className="space-y-6">
      {!list.isLibraryEmpty ? (
        <LibraryToolbar
          search={list.search}
          onSearchChange={list.setSearch}
          showSelectionToggle={list.playlists.length > 0}
          selecting={list.selecting}
          onToggleSelecting={list.toggleSelecting}
          refreshing={list.refreshing}
          busy={list.busy}
          onRefresh={() => void list.refreshLibrary()}
        />
      ) : null}

      {list.refreshError ? (
        <ErrorState
          message={list.refreshError}
          retryLabel={t("common.retry")}
          onRetry={() => void list.refreshLibrary()}
        />
      ) : null}

      {!list.refreshError && list.refreshSummary ? (
        <p
          role="status"
          aria-live="polite"
          className="rounded-card border border-divider bg-card px-4 py-3 text-sm text-pretty text-ink-secondary"
        >
          {list.refreshSummary}
        </p>
      ) : null}

      {list.selecting && list.playlists.length ? (
        <LibrarySelectionBar
          selectedPlaylists={list.selectedPlaylists}
          selectedRemovable={list.selectedRemovable}
          allVisibleSelected={list.allVisibleSelected}
          onToggleAllVisible={list.setAllVisibleSelected}
          onAskConfirm={list.setPending}
        />
      ) : null}

      {list.playlists.length === 0 ? (
        <EmptyState
          title={t(emptyTitle)}
          body={t(emptyBody)}
          action={
            list.debouncedSearch
              ? undefined
              : { to: "/app/mix", label: t("library.emptyCta") }
          }
        />
      ) : (
        <LibraryPlaylistList
          playlists={list.playlists}
          total={list.total}
          selecting={list.selecting}
          selectedIds={list.selectedIds}
          onToggleSelect={list.toggleSelection}
          onAskConfirm={list.setPending}
          hasNextPage={Boolean(list.libraryQuery.hasNextPage)}
          fetchingNextPage={list.libraryQuery.isFetchingNextPage}
          onLoadMore={() => void list.libraryQuery.fetchNextPage()}
        />
      )}
      {list.confirmCopy ? (
        <LibraryConfirmDialog
          pending={list.pending}
          confirmCopy={list.confirmCopy}
          busy={list.busy}
          onCancel={() => !list.busy && list.setPending(null)}
          onConfirm={list.confirmPending}
        />
      ) : null}
    </div>
  );
}
