import {
  useEffect,
  useId,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { Link } from "react-router-dom";
import {
  Check,
  ChevronDown,
  CircleHelp,
  CircleMinus,
  Copy,
  Minus,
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
  libraryGenerationKindKey,
  publicationAvailabilityNote,
} from "@/components/playlist/library-list-helpers";
import { LibraryRecipePanel } from "@/components/playlist/library-recipe-panel";
import { SavedPlaylistCover } from "@/components/playlist/saved-playlist-cover";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { StatusBadge } from "@/components/ui/feedback";
import { popoverSurfaceClass, usePopover } from "@/hooks/use-popover";
import { useLocaleStore } from "@/i18n/use-locale";
import { useT } from "@/i18n/use-t";
import { reusePath } from "@/lib/recipe-reuse";
import { formatSongCount } from "@/lib/song-count";
import {
  cn,
  copyToClipboard,
  focusRing,
  formatListeningTime,
  formatShortDate,
  toSpotifyUrl,
} from "@/lib/utils";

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
  const checked =
    availability &&
    availability.state !== "unknown" &&
    playlist.publication.checkedAt
      ? formatShortDate(playlist.publication.checkedAt, locale)
      : null;
  const details = [
    t(libraryGenerationKindKey(playlist.kind)),
    formatShortDate(playlist.createdAt, locale),
    formatSongCount(playlist.trackCount, t),
    playlist.totalDurationMs > 0
      ? formatListeningTime(playlist.totalDurationMs)
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="min-w-0 flex-1 space-y-1">
      <h2
        className="truncate type-control font-semibold text-ink"
        title={playlist.name}
      >
        {playlist.name}
      </h2>
      <p className="type-caption text-ink-secondary">
        <span className="tabular-nums">{details}</span>
      </p>
      {availability ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <StatusBadge
            tone={availability.tone}
            icon={availabilityIcon[availability.state]}
            className="min-w-0 max-w-full shrink whitespace-normal text-left"
          >
            {t(availability.key)}
          </StatusBadge>
          {checked ? (
            <span className="type-caption text-ink-muted">
              {t("library.checkedOn", { date: checked })}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const menuItemClass =
  "flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left type-control transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus";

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
      className={cn(popoverSurfaceClass, "w-max min-w-56 max-w-[calc(100vw-2rem)] rounded-card py-1")}
    >
      {showLink ? (
        <li>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            data-popover-item
            className={cn(menuItemClass, "text-ink")}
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
          className={cn(menuItemClass, "text-ink")}
          onClick={() => onAskConfirm({ kind: "delete", playlist })}
        >
          <Minus aria-hidden className="size-3.5" />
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
  const [recipeOpen, setRecipeOpen] = useState(false);
  const menu = usePopover<HTMLUListElement>({ align: "end" });
  const { open: menuOpen, setOpen: setMenuOpen } = menu;
  const menuId = useId();
  const recipeId = useId();
  const recipeToggleId = useId();
  const spotifyUrl = canOpenPublication(playlist)
    ? playlist.publication.spotifyUrl
    : null;
  const expanded = recipeOpen && !selecting;

  useEffect(() => {
    if (!selecting) {
      return;
    }
    setMenuOpen(false);
    setRecipeOpen(false);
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
  const identity = (
    <>
      {cover}
      <LibraryItemMeta playlist={playlist} />
    </>
  );

  return (
    <li
      className={cn(
        "rounded-card border border-divider bg-card px-3 py-3 transition-colors sm:px-4",
        selecting && selected && "border-line-strong bg-selected",
        selecting && !selected && "hover:bg-hover",
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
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
            {identity}
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-3">{identity}</div>
        )}

        {!selecting ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:justify-end">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                id={recipeToggleId}
                size="sm"
                variant="ghost"
                aria-expanded={expanded}
                aria-controls={expanded ? recipeId : undefined}
                aria-label={t(
                  expanded ? "library.hideRecipeNamed" : "library.viewRecipeNamed",
                  { name: playlist.name },
                )}
                onClick={() => setRecipeOpen((open) => !open)}
              >
                <ChevronDown
                  aria-hidden
                  className={cn(
                    "size-3.5 transition-transform duration-200 ease-standard motion-reduce:transition-none",
                    expanded && "rotate-180",
                  )}
                />
                {expanded ? t("library.hideRecipe") : t("library.viewRecipe")}
              </Button>
              <Link
                to={reusePath(playlist.kind, playlist.id)}
                aria-label={t("library.reuseRecipeNamed", { name: playlist.name })}
                className={buttonVariants({ size: "sm", variant: "secondary" })}
              >
                {t("library.reuseRecipe")}
              </Link>
            </div>
            <div className="flex items-center gap-1.5">
              {spotifyUrl ? (
                <a
                  href={toSpotifyUrl(spotifyUrl) ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                >
                  <ExternalLink aria-hidden className="size-3.5" />
                  {t("library.openSpotify")}
                </a>
              ) : null}
              <div ref={menu.rootRef} className="relative">
                <Button
                  ref={menu.triggerRef}
                  size="sm"
                  variant="ghost"
                  aria-label={t("library.moreNamed", { name: playlist.name })}
                  aria-expanded={menuOpen}
                  aria-controls={menuOpen ? menuId : undefined}
                  onClick={menu.toggle}
                  className={cn("w-9 px-0", menuOpen && "bg-hover text-ink")}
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
            </div>
          </div>
        ) : null}
      </div>
      {expanded ? (
        <div
          id={recipeId}
          role="region"
          aria-labelledby={recipeToggleId}
          className="mt-3 border-t border-row-line pt-3 sm:ml-[4.25rem]"
        >
          <LibraryRecipePanel playlistId={playlist.id} />
        </div>
      ) : null}
    </li>
  );
}
