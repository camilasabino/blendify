import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PlaylistAvailability, PlaylistSummary } from "@melofuse/contracts";
import { LibraryItem } from "@/components/playlist/library-item";
import {
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
} from "@/test/app-harness";
import { playlistCoverUrl } from "@/lib/api";
import {
  jazzGeneration,
  spotifyJazzPlaylist,
} from "@/test/playlist-fixtures";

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
    { route: "/library" },
  );
  return { ...view, ...api };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("LibraryItem cover", () => {
  it("never shows seed artwork as the playlist cover", () => {
    const { container } = renderItem(summary());

    expect(
      container.querySelector('img[src="https://i.scdn.co/image/sade"]'),
    ).toBeNull();
  });

  it("shows the stored Melofuse cover, not a Spotify image", () => {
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

const AVAILABILITY_COPY = {
  absent: "Not in your Spotify library",
  not_found: "Not reachable on Spotify",
  unknown: "Availability not verified",
} as const;

describe("LibraryItem publication availability", () => {
  it("shows no availability note while the publication is available", () => {
    renderItem(summary());

    expect(screen.queryByText(AVAILABILITY_COPY.absent)).toBeNull();
    expect(screen.queryByText(AVAILABILITY_COPY.not_found)).toBeNull();
    expect(screen.queryByText(AVAILABILITY_COPY.unknown)).toBeNull();
    expect(
      screen.getByRole("heading", { name: spotifyJazzPlaylist.name }),
    ).toBeVisible();
    expect(screen.getByText(/Artist Mix/)).toBeVisible();
  });

  it.each([
    ["absent", AVAILABILITY_COPY.absent, "text-warning"],
    ["not_found", AVAILABILITY_COPY.not_found, "text-warning"],
    ["unknown", AVAILABILITY_COPY.unknown, "text-ink-secondary"],
  ] as const)(
    "explains a %s publication beside its metadata, without an error treatment",
    (state, label, tone) => {
      const { container } = renderItem(summary(true, state));
      const note = screen.getByText(label);

      expect(note).toBeVisible();
      expect(note).toHaveClass(tone);
      expect(note.className).not.toMatch(/danger/);
      expect(note.querySelector("svg")).not.toBeNull();
      expect(
        screen.getByRole("heading", { name: spotifyJazzPlaylist.name }),
      ).toBeVisible();
      expect(screen.getByText(/Artist Mix/)).toBeVisible();
      expect(
        container.querySelector(`img[src="${playlistCoverUrl("playlist-1")}"]`),
      ).not.toBeNull();
    },
  );

  it("keeps the availability note visible while the row is being selected", () => {
    setAuthState(testUser);
    stubApi({});
    renderWithProviders(
      <ul>
        <LibraryItem
          playlist={summary(false, "absent")}
          selecting
          selected={false}
          onToggleSelect={vi.fn()}
          onAskConfirm={vi.fn()}
        />
      </ul>,
      { route: "/library" },
    );

    expect(screen.getByText(AVAILABILITY_COPY.absent)).toBeVisible();
    expect(screen.queryByRole("link", { name: "Open in Spotify" })).toBeNull();
  });
});

describe("LibraryItem publication actions", () => {
  it.each(["available", "unknown"] as const)(
    "offers Open in Spotify and Copy link while the publication is %s",
    async (state) => {
      const user = userEvent.setup();
      renderItem(summary(false, state));

      expect(screen.getByRole("link", { name: "Open in Spotify" })).toBeVisible();
      await user.click(screen.getByRole("button", { name: /More actions/ }));
      expect(screen.getByRole("menuitem", { name: "Copy link" })).toBeVisible();
      expect(
        screen.getByRole("menuitem", { name: "Remove from Spotify" }),
      ).toBeVisible();
      expect(
        screen.getByRole("menuitem", { name: "Remove from Melofuse" }),
      ).toBeVisible();
      if (state === "unknown") {
        expect(screen.getByText(AVAILABILITY_COPY.unknown)).toBeVisible();
      } else {
        expect(screen.queryByText(AVAILABILITY_COPY.unknown)).toBeNull();
      }
    },
  );

  it("keeps removal from Spotify when availability is unknown and there is no link", async () => {
    const user = userEvent.setup();
    const playlist = summary(false, "unknown");
    renderItem({
      ...playlist,
      publication: { ...playlist.publication, spotifyUrl: null },
    });

    expect(screen.getByText(AVAILABILITY_COPY.unknown)).toBeVisible();
    expect(screen.queryByRole("link", { name: "Open in Spotify" })).toBeNull();
    await user.click(screen.getByRole("button", { name: /More actions/ }));
    expect(screen.queryByRole("menuitem", { name: "Copy link" })).toBeNull();
    expect(
      screen.getByRole("menuitem", { name: "Remove from Spotify" }),
    ).toBeVisible();
    expect(
      screen.getByRole("menuitem", { name: "Remove from Melofuse" }),
    ).toBeVisible();
  });

  it.each(["absent", "not_found"] as const)(
    "hides Open in Spotify and Copy link when the publication is %s",
    async (state) => {
      const user = userEvent.setup();
      renderItem(summary(false, state));

      expect(screen.getByText(AVAILABILITY_COPY[state])).toBeVisible();
      expect(screen.queryByRole("link", { name: "Open in Spotify" })).toBeNull();
      await user.click(screen.getByRole("button", { name: /More actions/ }));
      expect(screen.queryByRole("menuitem", { name: "Copy link" })).toBeNull();
      expect(
        screen.queryByRole("menuitem", { name: "Remove from Spotify" }),
      ).toBeNull();
      expect(
        screen.getByRole("menuitem", { name: "Remove from Melofuse" }),
      ).toBeVisible();
    },
  );
});

describe("LibraryItem playlist link-back", () => {
  function playlistLinks(container: HTMLElement) {
    return container.querySelectorAll('a[href*="open.spotify.com/playlist"]');
  }

  it("links the playlist once, from Open in Spotify and not from the cover", () => {
    const { container } = renderItem(summary(true));
    const src = playlistCoverUrl(summary().id);

    const links = playlistLinks(container);
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent("Open in Spotify");
    expect(links[0]).toHaveAttribute(
      "href",
      spotifyJazzPlaylist.publication.spotifyUrl,
    );
    expect(links[0]).toHaveAttribute("target", "_blank");
    expect(links[0]).toHaveAttribute("rel", "noopener noreferrer");

    const image = container.querySelector(`img[src="${src}"]`);
    expect(image).not.toBeNull();
    expect(image?.closest("a")).toBeNull();
  });

  it("renders the stored cover whole, with the shared radius and no overlay", () => {
    const { container } = renderItem(summary(true));
    const src = playlistCoverUrl(summary().id);

    const image = container.querySelector(
      `img[src="${src}"]`,
    ) as HTMLImageElement;
    expect(image).toHaveClass("object-cover", "rounded-art");
    expect(image.parentElement?.querySelector(".absolute")).toBeNull();
  });

  it("falls back to the placeholder when the cover fails to load", () => {
    const { container } = renderItem(summary(true));
    const src = playlistCoverUrl(summary().id);

    fireEvent.error(
      container.querySelector(`img[src="${src}"]`) as HTMLImageElement,
    );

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
  });

  it("keeps the row free of links inside controls while selecting", () => {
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
      { route: "/library" },
    );

    expect(container.querySelector("button a")).toBeNull();
  });
});

describe("LibraryItem recipe actions", () => {
  it("offers view and reuse on every publication state", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-30T12:00:00.000Z"));
    renderItem(summary(false, "absent"));

    expect(
      screen.getByRole("button", { name: /View recipe for/ }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("link", { name: /Reuse recipe for/ })).toHaveAttribute(
      "href",
      "/create/mix?reuse=playlist-1",
    );
    expect(screen.getByText("Checked Sep 25")).toBeVisible();
  });

  it("opens Discover when the creation is a track discovery", () => {
    renderItem({ ...summary(), kind: "discover_track" });

    expect(screen.getByRole("link", { name: /Reuse recipe for/ })).toHaveAttribute(
      "href",
      "/create/discover?reuse=playlist-1",
    );
  });

  it("loads the saved recipe locally and keeps the rest of the row usable", async () => {
    const user = userEvent.setup();
    const { calls } = renderItem(summary(), {
      "GET /api/playlists/playlist-1": () =>
        jsonResponse({
          ...spotifyJazzPlaylist,
          kind: "discover_track",
          trackCount: 12,
          totalDurationMs: 2_400_000,
          generation: {
            ...jazzGeneration,
            kind: "discover_track",
            targetTrackCount: 30,
            seed: {
              id: "track-1",
              name: "So What",
              artistId: "artist-1",
              artistName: "Miles Davis",
            },
            exclusions: {
              artists: ["Cover Band"],
              tracks: [{ title: "Live Take", artist: null }],
            },
            targetDurationMinutes: 45,
          },
        }),
    });

    await user.click(screen.getByRole("button", { name: /View recipe for/ }));

    expect(await screen.findByText("So What — Miles Davis")).toBeVisible();
    expect(screen.getByText("30 songs")).toBeVisible();
    expect(screen.getByText(/12 songs/)).toBeVisible();
    expect(screen.getByText("Cover Band · Live Take")).toBeVisible();
    expect(screen.getByText("45 min")).toBeVisible();
    expect(screen.getByRole("link", { name: /Reuse recipe for/ })).toBeVisible();
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      "GET /api/playlists/playlist-1",
    ]);
    expect(calls.some((call) => call.url.includes("/api/catalog/artwork"))).toBe(
      false,
    );
    expect(calls.some((call) => call.url.includes("/api/artists"))).toBe(false);
    expect(calls.some((call) => call.url.includes("/api/tracks"))).toBe(false);
  });
});
