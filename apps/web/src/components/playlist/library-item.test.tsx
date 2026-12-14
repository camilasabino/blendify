import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  PLAYLIST_NAME_MAX_LENGTH,
  type PlaylistSummary,
} from "@blendify/contracts";
import { LibraryItem } from "@/components/playlist/library-item";
import {
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
} from "@/test/app-harness";
import { playlistCoverUrl } from "@/lib/api";
import { spotifyJazzPlaylist } from "@/test/playlist-fixtures";

function summary(hasCover = false): PlaylistSummary {
  return {
    ...spotifyJazzPlaylist,
    kind: "artist_mix",
    seeds: [
      {
        type: "artist",
        id: "artist-1",
        name: "Sade",
        imageUrl: "https://i.scdn.co/image/sade",
      },
    ],
    hasCover,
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

const RENAME_ROUTE = "PATCH /api/playlists/playlist-1";

async function openRename(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "More actions" }));
  await user.click(screen.getByRole("menuitem", { name: "Rename" }));
  return screen.getByRole("textbox", { name: "Playlist name" });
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

const DETAIL_ROUTE = "GET /api/playlists/playlist-1";
const EMBED_SELECTOR =
  'iframe[src*="open.spotify.com/embed/playlist/playlist-1"]';

function apiFailure(status: number, code: string) {
  return () =>
    jsonResponse({ statusCode: status, code, message: code }, status);
}

async function openPreview(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Preview" }));
}

describe("LibraryItem preview", () => {
  it("asks Spotify for the songs only when the preview is opened", async () => {
    const user = userEvent.setup();
    const { calls } = renderItem(summary(), {
      [DETAIL_ROUTE]: () => jsonResponse(spotifyJazzPlaylist),
    });
    expect(calls).toHaveLength(0);

    await openPreview(user);

    await vi.waitFor(() => expect(calls).toHaveLength(1));
  });

  it("keeps playback available and offers a retry when Spotify is unavailable", async () => {
    const user = userEvent.setup();
    const { container, calls } = renderItem(summary(), {
      [DETAIL_ROUTE]: apiFailure(503, "SPOTIFY_UNAVAILABLE"),
    });

    await openPreview(user);

    expect(await screen.findByRole("alert")).toBeVisible();
    await vi.waitFor(() => {
      expect(container.querySelector(EMBED_SELECTOR)).not.toBeNull();
    });
    expect(calls).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Try again" }));

    await vi.waitFor(() => expect(calls).toHaveLength(2));
  });

  it("explains the wait when Spotify is rate limiting", async () => {
    const user = userEvent.setup();
    renderItem(summary(), {
      [DETAIL_ROUTE]: apiFailure(429, "SPOTIFY_RATE_LIMITED"),
    });

    await openPreview(user);

    expect(await screen.findByRole("alert")).not.toHaveTextContent(
      "We couldn’t load the songs from Spotify.",
    );
  });

  it("offers neither playback nor retry for a playlist that is gone from Spotify", async () => {
    const user = userEvent.setup();
    const { container } = renderItem(summary(), {
      [DETAIL_ROUTE]: apiFailure(422, "SPOTIFY_PLAYLIST_UNAVAILABLE"),
    });

    await openPreview(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This playlist is no longer available on Spotify.",
    );
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(container.querySelector("iframe")).toBeNull();
  });
});

describe("LibraryItem rename", () => {
  it("labels the name field and applies the shared playlist name limit", async () => {
    const user = userEvent.setup();
    renderItem(summary());

    const input = await openRename(user);

    expect(input).toHaveFocus();
    expect(input).toHaveAttribute(
      "maxLength",
      String(PLAYLIST_NAME_MAX_LENGTH),
    );
  });

  it("sends a single rename while the first one is still saving", async () => {
    const user = userEvent.setup();
    let resolveRename: (response: Response) => void = () => {};
    const { calls } = renderItem(summary(), {
      [RENAME_ROUTE]: () =>
        new Promise<Response>((resolve) => {
          resolveRename = resolve;
        }),
    });

    const input = await openRename(user);
    await user.clear(input);
    await user.type(input, "Late night{Enter}{Enter}");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.keyboard("{Escape}");

    expect(calls.filter((call) => call.method === "PATCH")).toHaveLength(1);
    expect(input).toBeInTheDocument();

    resolveRename(jsonResponse({ ...summary(), name: "Late night" }));
    await vi.waitFor(() => {
      expect(
        screen.queryByRole("textbox", { name: "Playlist name" }),
      ).toBeNull();
    });
    expect(screen.getByRole("button", { name: "More actions" })).toHaveFocus();
  });

  it("announces a failed rename on the field and keeps the draft", async () => {
    const user = userEvent.setup();
    renderItem(summary(), {
      [RENAME_ROUTE]: () =>
        jsonResponse(
          { statusCode: 500, code: "INTERNAL_ERROR", message: "Boom" },
          500,
        ),
    });

    const input = await openRename(user);
    await user.clear(input);
    await user.type(input, "Late night{Enter}");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Couldn’t rename the playlist. Try again.");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(
      "Couldn’t rename the playlist. Try again.",
    );
    expect(input).toHaveValue("Late night");

    await user.type(input, "!");

    expect(screen.queryByRole("alert")).toBeNull();
    expect(input).not.toHaveAttribute("aria-invalid");
  });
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
    expect(link).toHaveAttribute("href", spotifyJazzPlaylist.spotifyUrl);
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
    const { container } = renderItem({
      ...summary(true),
      spotifyUrl: "javascript:alert(1)",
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
