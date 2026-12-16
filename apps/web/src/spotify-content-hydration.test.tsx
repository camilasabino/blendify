import { screen } from "@testing-library/react";
import { LibraryList } from "@/components/playlist/library-list";
import { StatsPage } from "@/pages/stats-page";
import {
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
} from "@/test/app-harness";
import { activePlaylist, emptyLibraryPage } from "@/test/playlist-fixtures";

const ARTIST_URL = "https://i.scdn.co/image/sade";
const LOCAL_COVER = "http://127.0.0.1:3000/api/playlists/playlist-1/cover";

const libraryPage = () =>
  jsonResponse({ ...emptyLibraryPage, playlists: [activePlaylist], total: 1 });

const usageStats = () =>
  jsonResponse({
    artistMixCount: 1,
    genreMixCount: 0,
    uniqueArtists: 1,
    uniqueGenres: 0,
    topArtists: [
      {
        seedKey: "artist-1",
        name: "Sade",
        useCount: 1,
        lastUsedAt: "2026-09-25T00:00:00.000Z",
      },
    ],
    topGenres: [],
  });

const rateLimited = () =>
  jsonResponse(
    { statusCode: 429, code: "SPOTIFY_RATE_LIMITED", message: "Slow down" },
    429,
  );

function render(
  page: "library" | "stats",
  routes: Parameters<typeof stubApi>[0],
) {
  setAuthState(testUser);
  const api = stubApi(routes);
  const view = renderWithProviders(
    page === "library" ? <LibraryList /> : <StatsPage />,
    { route: `/app/${page}` },
  );
  return { ...view, ...api };
}

afterEach(() => vi.unstubAllGlobals());

describe("Library covers", () => {
  it("renders the stored cover without asking Spotify", async () => {
    const { container, calls } = render("library", {
      "GET /api/playlists": () =>
        jsonResponse({
          ...emptyLibraryPage,
          playlists: [{ ...activePlaylist, hasCover: true }],
          total: 1,
        }),
    });

    await vi.waitFor(() => {
      expect(
        container.querySelector(`img[src="${LOCAL_COVER}"]`),
      ).not.toBeNull();
    });
    expect(calls.filter((call) => call.url.includes("/covers"))).toHaveLength(
      0,
    );
    expect(calls.some((call) => call.url.includes("spotify.com"))).toBe(false);
    expect(calls.some((call) => call.url.includes("/api/catalog/artwork"))).toBe(
      false,
    );
    expect(calls.some((call) => call.url.includes("/api/artists"))).toBe(false);
    expect(calls.some((call) => call.url.includes("/api/tracks"))).toBe(false);
  });

  it("lists a creation with the fallback when it has no cover", async () => {
    const { container, calls } = render("library", {
      "GET /api/playlists": libraryPage,
    });

    await vi.waitFor(() => {
      expect(
        screen.getByRole("button", { name: /More actions/ }),
      ).toBeVisible();
    });
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg circle")).not.toBeNull();
    expect(calls.filter((call) => call.url.includes("/covers"))).toHaveLength(
      0,
    );
  });
});

describe("Stats artist images", () => {
  it("adds artist photos to the stored counters", async () => {
    const { container } = render("stats", {
      "GET /api/stats": usageStats,
      "GET /api/stats/artist-images": () =>
        jsonResponse({ images: { "artist-1": ARTIST_URL } }),
    });

    await vi.waitFor(() => {
      expect(
        container.querySelector(`img[src="${ARTIST_URL}"]`),
      ).not.toBeNull();
    });
  });

  it("keeps the counters visible when Spotify cannot provide photos", async () => {
    const { container, calls } = render("stats", {
      "GET /api/stats": usageStats,
      "GET /api/stats/artist-images": rateLimited,
    });

    expect(await screen.findByText("Sade")).toBeVisible();
    await vi.waitFor(() => {
      expect(calls.some((call) => call.url.includes("/artist-images"))).toBe(
        true,
      );
    });
    expect(container.querySelector('img:not([alt="Content from Spotify"])')).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
