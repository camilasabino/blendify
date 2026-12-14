import { useEffect, useId, useState, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import {
  Check,
  CircleHelp,
  CircleMinus,
  Copy,
  ExternalLink,
  MoreHorizontal,
  SearchX,
  Trash2,
} from "lucide-react";
import type { PlaylistSummary } from "@blendify/contracts";
import type { PendingLibraryConfirm } from "@/components/playlist/library-types";
import {
  canOpenPublication,
  canRemoveFromSpotify,
  libraryKindKey,
  publicationAvailabilityNote,
} from "@/components/playlist/library-list-helpers";
import { SavedPlaylistCover } from "@/components/playlist/saved-playlist-cover";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { StatusBadge } from "@/components/ui/feedback";
import { popoverSurfaceClass, usePopover } from "@/hooks/use-popover";
import { useLocaleStore } from "@/i18n/use-locale";
import { useT } from "@/i18n/use-t";
import { formatSongCount } from "@/lib/song-count";
import {
  cn,
  copyToClipboard,
  focusRing,
  formatListeningTime,
  formatShortDate,
  toSpotifyUrl,
} from "@/lib/utils";

function itemBorderClass(selecting: boolean, selected: boolean) {
  if (selecting && selected) {
    return "border-accent-line bg-accent-soft";
  }
  if (selecting) {
    return "border-control hover:border-control-hover hover:bg-hover";
  }
  return "border-divider";
}

function LibraryItemCover({
  playlist,
  href,
  label,
}: Readonly<{
  playlist: PlaylistSummary;
  href: string | null;
  label: string;
}>) {
  const [unavailable, setUnavailable] = useState(false);
  const visible = playlist.hasCover && !unavailable;
  const cover = (
    <SavedPlaylistCover
      id={playlist.id}
      hasCover={visible}
      onUnavailable={() => setUnavailable(true)}
    />
  );
  const url = visible ? toSpotifyUrl(href) : null;
  if (!url) {
    return cover;
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className={cn("shrink-0 rounded-art", focusRing)}
    >
      {cover}
    </a>
  );
}

const availabilityIcon = {
  absent: CircleMinus,
  not_found: SearchX,
  unknown: CircleHelp,
} as const;

function LibraryItemMeta({
  playlist,
}: Readonly<{ playlist: PlaylistSummary }>) {
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const availability = publicationAvailabilityNote(playlist.publication.state);
  const details = [
    formatShortDate(playlist.createdAt, locale),
    formatSongCount(playlist.trackCount, t),
    playlist.totalDurationMs > 0
      ? formatListeningTime(playlist.totalDurationMs)
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <h3
        className="truncate font-sans text-base font-semibold text-cream-50"
        title={playlist.name}
      >
        {playlist.name}
      </h3>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <StatusBadge>{t(libraryKindKey(playlist.kind))}</StatusBadge>
        <span className="text-xs tabular-nums text-cream-400">{details}</span>
        {availability ? (
          <StatusBadge
            tone={availability.tone}
            icon={availabilityIcon[availability.state]}
            className="min-w-0 max-w-full shrink whitespace-normal text-left"
          >
            {t(availability.key)}
          </StatusBadge>
        ) : null}
      </div>
    </>
  );
}

const menuItemClass =
  "flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus";

function LibraryItemMenu({
  id,
  panelRef,
  panelStyle,
  placement,
  onKeyDown,
  playlist,
  copied,
  onCopyLink,
  onAskConfirm,
}: Readonly<{
  id: string;
  panelRef: RefObject<HTMLUListElement | null>;
  panelStyle: CSSProperties;
  placement: string | undefined;
  onKeyDown: (event: KeyboardEvent) => void;
  playlist: PlaylistSummary;
  copied: boolean;
  onCopyLink: () => void;
  onAskConfirm: (confirm: PendingLibraryConfirm) => void;
}>) {
  const t = useT();
  const showLink = canOpenPublication(playlist);
  const showSpotifyRemoval = canRemoveFromSpotify(playlist);

  return (
    <ul
      ref={panelRef}
      id={id}
      role="menu"
      tabIndex={-1}
      aria-label={t("library.more")}
      data-popover-panel
      data-placement={placement}
      style={panelStyle}
      onKeyDown={onKeyDown}
      className={cn(popoverSurfaceClass, "w-56 rounded-card py-1")}
    >
      {showLink ? (
        <li>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            data-popover-item
            className={cn(menuItemClass, "text-cream-100")}
            onClick={onCopyLink}
          >
            {copied ? (
              <Check aria-hidden className="size-3.5" />
            ) : (
              <Copy aria-hidden className="size-3.5" />
            )}
            {copied ? t("library.copied") : t("library.copy")}
          </button>
        </li>
      ) : null}
      <li>
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          data-popover-item
          className={cn(menuItemClass, "text-cream-200")}
          onClick={() => onAskConfirm({ kind: "delete", playlist })}
        >
          <Trash2 aria-hidden className="size-3.5" />
          {t("library.removeFromLibrary")}
        </button>
      </li>
      {showSpotifyRemoval ? (
        <li>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            data-popover-item
            className={cn(menuItemClass, "text-danger")}
            onClick={() => onAskConfirm({ kind: "spotify", playlist })}
          >
            <Trash2 aria-hidden className="size-3.5" />
            {t("library.purgeSpotify")}
          </button>
        </li>
      ) : null}
    </ul>
  );
}

export function LibraryItem({
  playlist,
  selecting,
  selected,
  onToggleSelect,
  onAskConfirm,
}: Readonly<{
  playlist: PlaylistSummary;
  selecting: boolean;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  onAskConfirm: (confirm: PendingLibraryConfirm) => void;
}>) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const menu = usePopover<HTMLUListElement>({ align: "end" });
  const { open: menuOpen, setOpen: setMenuOpen } = menu;
  const menuId = useId();
  const spotifyUrl = canOpenPublication(playlist)
    ? playlist.publication.spotifyUrl
    : null;

  useEffect(() => {
    if (!selecting) {
      return;
    }
    setMenuOpen(false);
  }, [selecting, setMenuOpen]);

  async function copyLink() {
    if (!spotifyUrl) {
      return;
    }
    if (await copyToClipboard(spotifyUrl)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1_600);
    }
  }

  const cover = (
    <LibraryItemCover
      playlist={playlist}
      href={selecting ? null : spotifyUrl}
      label={t("spotify.openPlaylist", { name: playlist.name })}
    />
  );

  return (
    <li
      className={cn(
        "animate-fade-up rounded-card border bg-card p-4 transition-colors",
        itemBorderClass(selecting, selected),
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        {selecting ? (
          <button
            type="button"
            onClick={() => onToggleSelect(playlist.id)}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-3 rounded-control text-left",
              focusRing,
            )}
            aria-pressed={selected}
            aria-label={t("library.selectItem", { name: playlist.name })}
          >
            <Checkbox
              checked={selected}
              readOnly
              tabIndex={-1}
              aria-hidden
              className="pointer-events-none"
            />
            {cover}
            <div className="min-w-0 flex-1 space-y-1.5">
              <LibraryItemMeta playlist={playlist} />
            </div>
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {cover}
            <div className="min-w-0 flex-1 space-y-1.5">
              <LibraryItemMeta playlist={playlist} />
            </div>
          </div>
        )}

        {!selecting ? (
          <div ref={menu.rootRef} className="relative flex items-center gap-1.5">
            {spotifyUrl ? (
              <a
                href={toSpotifyUrl(spotifyUrl) ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonVariants({ size: "sm", variant: "secondary" }))}
              >
                <ExternalLink aria-hidden className="size-3.5" />
                {t("library.openSpotify")}
              </a>
            ) : null}
            <Button
              ref={menu.triggerRef}
              size="sm"
              variant="ghost"
              aria-label={t("library.more")}
              aria-expanded={menuOpen}
              aria-controls={menuOpen ? menuId : undefined}
              onClick={menu.toggle}
              className={cn("w-8 px-0", menuOpen && "bg-hover text-cream-50")}
            >
              <MoreHorizontal aria-hidden className="size-4" />
            </Button>
            {menuOpen ? (
              <LibraryItemMenu
                id={menuId}
                panelRef={menu.panelRef}
                panelStyle={menu.panelStyle}
                placement={menu.placement}
                onKeyDown={menu.onPanelKeyDown}
                playlist={playlist}
                copied={copied}
                onCopyLink={() => void copyLink()}
                onAskConfirm={(confirm) => {
                  menu.close();
                  onAskConfirm(confirm);
                }}
              />
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}
