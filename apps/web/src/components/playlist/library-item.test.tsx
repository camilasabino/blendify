import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PlaylistAvailability, PlaylistSummary } from "@blendify/contracts";
import { LibraryItem } from "@/components/playlist/library-item";
import {
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
} from "@/test/app-harness";
import { playlistCoverUrl } from "@/lib/api";
import { spotifyJazzPlaylist } from "@/test/playlist-fixtures";

function summary(
  hasCover = false,
  state: PlaylistAvailability = "available",
): PlaylistSummary {
  return {
    ...spotifyJazzPlaylist,
    kind: "artist_mix",
    hasCover,
    publication: {
      ...spotifyJazzPlaylist.publication,
      state,
    },
  };
}

function renderItem(
  playlist: PlaylistSummary,
  routes: Parameters<typeof stubApi>[0] = {},
) {
  setAuthState(testUser);
  const api = stubApi(routes);
  const view = renderWithProviders(
    <ul>
      <LibraryItem
        playlist={playlist}
        selecting={false}
        selected={false}
        onToggleSelect={vi.fn()}
        onAskConfirm={vi.fn()}
      />
    </ul>,
    { route: "/app/library" },
  );
  return { ...view, ...api };
}

afterEach(() => vi.unstubAllGlobals());

describe("LibraryItem cover", () => {
  it("never shows seed artwork as the playlist cover", () => {
    const { container } = renderItem(summary());

    expect(
      container.querySelector('img[src="https://i.scdn.co/image/sade"]'),
    ).toBeNull();
  });

  it("shows the stored Blendify cover, not a Spotify image", () => {
    const { container } = renderItem(summary(true));
    const src = playlistCoverUrl("playlist-1");

    expect(container.querySelector(`img[src="${src}"]`)).not.toBeNull();
    expect(container.querySelector('img[src*="scdn.co"]')).toBeNull();
  });

  it("falls back to the placeholder when the cover fails to load", () => {
    const { container } = renderItem(summary(true));

    fireEvent.error(container.querySelector("img") as HTMLImageElement);

    expect(container.querySelector("img")).toBeNull();
  });
});

describe("LibraryItem publication actions", () => {
  it("offers Open in Spotify and Copy link while the publication can still be opened", async () => {
    const user = userEvent.setup();
    renderItem(summary());

    expect(screen.getByRole("link", { name: "Open in Spotify" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "More actions" }));
    expect(screen.getByRole("menuitem", { name: "Copy link" })).toBeVisible();
    expect(
      screen.getByRole("menuitem", { name: "Remove from Spotify" }),
    ).toBeVisible();
  });

  it.each(["absent", "not_found"] as const)(
    "hides Open in Spotify and Copy link when the publication is %s",
    async (state) => {
      const user = userEvent.setup();
      renderItem(summary(false, state));

      expect(screen.queryByRole("link", { name: "Open in Spotify" })).toBeNull();
      await user.click(screen.getByRole("button", { name: "More actions" }));
      expect(screen.queryByRole("menuitem", { name: "Copy link" })).toBeNull();
      expect(
        screen.queryByRole("menuitem", { name: "Remove from Spotify" }),
      ).toBeNull();
      expect(
        screen.getByRole("menuitem", { name: "Remove from Blendify" }),
      ).toBeVisible();
    },
  );
});

describe("LibraryItem cover link-back", () => {
  function coverLink(container: HTMLElement) {
    return container.querySelector(
      'a[aria-label^="Open"][href*="open.spotify.com/playlist"]',
    );
  }

  it("links the stored cover to the playlist on Spotify", () => {
    const { container } = renderItem(summary(true));
    const src = playlistCoverUrl(summary().id);

    const link = coverLink(container) as HTMLElement;
    expect(link).toHaveAccessibleName(/^Open .+ in Spotify$/);
    expect(link).toHaveAttribute(
      "href",
      spotifyJazzPlaylist.publication.spotifyUrl,
    );
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link.querySelector(`img[src="${src}"]`)).not.toBeNull();
  });

  it("renders the stored cover whole, with the shared radius and no overlay", () => {
    const { container } = renderItem(summary(true));
    const src = playlistCoverUrl(summary().id);

    const image = container.querySelector(
      `img[src="${src}"]`,
    ) as HTMLImageElement;
    expect(image).toHaveClass("object-cover", "rounded-art");
    expect(image.parentElement?.children).toHaveLength(1);
  });

  it("does not link a placeholder cover", () => {
    const { container } = renderItem(summary());

    expect(coverLink(container)).toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });

  it("drops the link when the cover fails to load", () => {
    const { container } = renderItem(summary(true));
    const src = playlistCoverUrl(summary().id);

    fireEvent.error(
      container.querySelector(`img[src="${src}"]`) as HTMLImageElement,
    );

    expect(coverLink(container)).toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });

  it("does not link an unsafe playlist URL", () => {
    const playlist = summary(true);
    const { container } = renderItem({
      ...playlist,
      publication: {
        ...playlist.publication,
        spotifyUrl: "javascript:alert(1)",
      },
    });

    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
    expect(coverLink(container)).toBeNull();
  });

  it("keeps the cover unlinked while selecting so the row stays a single control", () => {
    setAuthState(testUser);
    stubApi({});
    const { container } = renderWithProviders(
      <ul>
        <LibraryItem
          playlist={summary(true)}
          selecting
          selected={false}
          onToggleSelect={vi.fn()}
          onAskConfirm={vi.fn()}
        />
      </ul>,
      { route: "/app/library" },
    );

    expect(coverLink(container)).toBeNull();
    expect(container.querySelector("button a")).toBeNull();
  });
});
