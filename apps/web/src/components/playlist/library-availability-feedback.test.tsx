import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PlaylistAvailability } from "@blendify/contracts";
import { LibraryList } from "@/components/playlist/library-list";
import {
  jsonResponse,
  renderWithProviders,
  stubApi,
} from "@/test/app-harness";
import {
  activePlaylist,
  cleanAvailabilityResult,
  emptyLibraryPage,
} from "@/test/playlist-fixtures";

function libraryPage(state: PlaylistAvailability) {
  return jsonResponse({
    ...emptyLibraryPage,
    playlists: [
      {
        ...activePlaylist,
        publication: { ...activePlaylist.publication, state },
      },
    ],
    total: 1,
  });
}

function requestPaths(calls: { method: string; url: string }[]) {
  return calls.map((call) => `${call.method} ${call.url.split("?")[0]}`);
}

describe("Library publication availability feedback", () => {
  it("labels the row after Check availability using the refreshed list", async () => {
    const user = userEvent.setup();
    let state: PlaylistAvailability = "available";
    const { calls } = stubApi({
      "GET /api/playlists": () => libraryPage(state),
      "POST /api/playlists/availability": () => {
        state = "absent";
        return jsonResponse({
          ...cleanAvailabilityResult,
          availableCount: 0,
          absentCount: 1,
        });
      },
    });
    renderWithProviders(<LibraryList />, { route: "/app/library" });

    expect(
      await screen.findByRole("link", { name: "Open in Spotify" }),
    ).toBeVisible();
    expect(screen.queryByText("Not in your Spotify library")).toBeNull();

    await user.click(
      screen.getByRole("button", { name: "Check availability" }),
    );

    expect(
      await screen.findByText("Not in your Spotify library"),
    ).toBeVisible();
    expect(screen.queryByRole("link", { name: "Open in Spotify" })).toBeNull();
    expect(
      screen.getByRole("heading", { name: activePlaylist.name }),
    ).toBeVisible();
    expect(requestPaths(calls)).toEqual([
      "GET /api/playlists",
      "POST /api/playlists/availability",
      "GET /api/playlists",
    ]);
  });

  it("labels the row after the publication is removed from Spotify", async () => {
    const user = userEvent.setup();
    let state: PlaylistAvailability = "available";
    const { calls } = stubApi({
      "GET /api/playlists": () => libraryPage(state),
      "POST /api/playlists/playlist-1/publication/remove": () => {
        state = "not_found";
        return jsonResponse({
          state,
          spotifyUrl: activePlaylist.publication.spotifyUrl,
          checkedAt: activePlaylist.publication.checkedAt,
        });
      },
    });
    renderWithProviders(<LibraryList />, { route: "/app/library" });

    expect(
      await screen.findByRole("link", { name: "Open in Spotify" }),
    ).toBeVisible();

    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(
      screen.getByRole("menuitem", { name: "Remove from Spotify" }),
    );
    await user.click(screen.getByRole("button", { name: "Remove" }));

    expect(
      await screen.findByText("Playlist not found on Spotify"),
    ).toBeVisible();
    expect(screen.queryByRole("link", { name: "Open in Spotify" })).toBeNull();
    expect(
      screen.getByRole("heading", { name: activePlaylist.name }),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "More actions" }));
    expect(
      screen.getByRole("menuitem", { name: "Remove from Blendify" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("menuitem", { name: "Remove from Spotify" }),
    ).toBeNull();
    expect(requestPaths(calls)).toEqual([
      "GET /api/playlists",
      "POST /api/playlists/playlist-1/publication/remove",
      "GET /api/playlists",
    ]);
  });
});
