import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocation } from "react-router-dom";
import App from "@/App";
import {
  cleanAvailabilityResult,
  emptyLibraryPage,
  guestJazzPlaylist,
  jazzPreview,
  PREVIEW_ID,
  previewState,
  publishedDestination,
} from "@/test/playlist-fixtures";
import {
  jsonResponse,
  pendingNdjsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
  type FetchCall,
  type PendingNdjsonStream,
  ACCEPTED_TERMS,
} from "@/test/app-harness";
import { usePlaylistRunStore } from "@/stores/playlist-run-store";

vi.mock("@/lib/playlist-cover", () => ({
  renderPlaylistCoverBase64: vi.fn().mockResolvedValue("cover-data"),
}));

const matchingProgress = {
  type: "progress",
  phase: "matching_tracks",
  current: 21,
  total: 50,
  percent: 42,
};

const spotifyDiscoverPreview = jazzPreview({
  previewId: "BBBBBBBBBBBBBBBBBBBBBB",
  playlist: {
    ...jazzPreview().playlist,
    name: "Melofuse · Discover · Sade",
    seeds: [{ type: "artist", id: "artist-1", name: "Sade" }],
    generation: {
      version: 2,
      exclusions: { artists: [], tracks: [] },
      targetDurationMinutes: null,
      kind: "discover_artist",
      targetTrackCount: 30,
      seed: { id: "artist-1", name: "Sade" },
      filters: {
        region: null,
        femaleVocals: false,
        releaseRange: null,
        excludeLive: false,
      },
      popularity: "balanced",
      orderMode: "random",
    },
  },
});

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname}</p>;
}

function renderApp(route: string, options: { strict?: boolean } = {}) {
  return renderWithProviders(
    <>
      <App />
      <LocationProbe />
    </>,
    { route, ...options },
  );
}

function stubSpotifyApi(overrides: Parameters<typeof stubApi>[0] = {}) {
  const streams: PendingNdjsonStream[] = [];
  const pendingStream = (_call: unknown, signal?: AbortSignal) => {
    const stream = pendingNdjsonResponse(signal);
    streams.push(stream);
    return stream.response;
  };
  const api = stubApi({
    "GET /api/genres": () =>
      jsonResponse({ genres: [{ id: "jazz", name: "Jazz" }] }),
    "GET /api/artists/search": () =>
      jsonResponse({
        artists: [
          {
            id: "artist-1",
            name: "Sade",
            imageUrl: "https://i.scdn.co/image/sade",
            externalUrl: "https://open.spotify.com/artist/artist-1",
          },
        ],
      }),
    "POST /api/previews/mix": pendingStream,
    "POST /api/previews/discover": pendingStream,
    "GET /api/playlists": () => jsonResponse(emptyLibraryPage),
    "POST /api/playlists/availability": () =>
      jsonResponse(cleanAvailabilityResult),
    "GET /api/player/devices": () => jsonResponse({ devices: [] }),
    ...overrides,
  });
  return { ...api, streams };
}

function generationCalls(calls: FetchCall[]) {
  return calls.filter(
    (call) =>
      call.method === "POST" &&
      (call.url === "/api/previews/mix" ||
        call.url === "/api/previews/discover"),
  );
}

async function startJazzMix(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("radio", { name: "Genres" }));
  await user.click(await screen.findByRole("button", { name: /Jazz/ }));
  await user.click(screen.getByRole("button", { name: 'Create Fuselist' }));
  await screen.findByText('Melofusing your songs');
}

async function startSadeDiscover(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByRole("combobox"), "sade");
  await user.click(
    (await screen.findByRole("option", { name: "Sade" })).firstElementChild!,
  );
  await user.click(screen.getByRole("button", { name: 'Create Fuselist' }));
  await screen.findByText('Melofusing your songs');
}

type User = ReturnType<typeof userEvent.setup>;

async function clickIn(user: User, navigation: string, name: string) {
  await user.click(
    within(screen.getByRole("navigation", { name: navigation })).getByRole(
      "link",
      { name },
    ),
  );
}

async function goTo(
  user: User,
  name: "Library" | "Stats" | "Mix" | "Discover",
) {
  if (name === "Library") {
    await clickIn(user, "Main menu", "Library");
    return;
  }
  if (name === "Stats") {
    if (!screen.queryByRole("navigation", { name: "Library sections" })) {
      await clickIn(user, "Main menu", "Library");
    }
    await clickIn(user, "Library sections", "Stats");
    return;
  }
  if (!screen.queryByRole("navigation", { name: "Create sections" })) {
    await clickIn(user, "Main menu", "Create");
    await user.click(
      await screen.findByRole("link", { name: new RegExp(`^${name}`) }),
    );
    return;
  }
  await clickIn(user, "Create sections", name);
}

function statusRegion() {
  return screen.getByRole("region", { name: "Playlist creation" });
}

beforeEach(() => {
  setAuthState(testUser);
});

afterEach(() => {
  usePlaylistRunStore.getState().discard();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Spotify Mix generation across navigation", () => {
  it("stays visible in the shell, finishes once, and is restored when returning to Mix", async () => {
    const user = userEvent.setup();
    const { calls, streams } = stubSpotifyApi();
    const { queryClient } = renderApp("/create/mix");
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    await startJazzMix(user);
    streams[0].push(matchingProgress);
    await screen.findByText("42%");

    await goTo(user, "Library");
    await screen.findByRole("heading", { name: "Your Library" });

    const region = statusRegion();
    expect(within(region).getByText("Creating your Mix")).toBeVisible();
    expect(within(region).getByText(/Finding songs/)).toBeVisible();
    expect(within(region).getByText(/42%/)).toBeVisible();
    expect(
      within(region).getByRole("link", { name: "View progress" }),
    ).toHaveAttribute("href", "/create/mix");
    expect(generationCalls(calls)).toHaveLength(1);

    streams[0].push({ type: "result", playlist: jazzPreview() });
    streams[0].close();

    expect(
      await within(statusRegion()).findByText(
        'Your Mix is ready · not saved yet',
      ),
    ).toBeVisible();
    expect(invalidate).not.toHaveBeenCalled();

    await user.click(
      within(statusRegion()).getByRole("link", { name: 'View Fuselist' }),
    );
    expect(screen.getByTestId("location")).toHaveTextContent("/create/mix");
    expect(
      await screen.findByRole("heading", { name: "Melofuse · Mix · Jazz" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("region", { name: "Playlist creation" }),
    ).toBeNull();

    await goTo(user, "Library");
    await goTo(user, "Mix");

    expect(
      await screen.findByRole("heading", { name: "Melofuse · Mix · Jazz" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("region", { name: "Playlist creation" }),
    ).toBeNull();
    expect(invalidate).not.toHaveBeenCalled();
    expect(generationCalls(calls)).toHaveLength(1);
  });

  it("restores progress and blocks a second submit when returning before completion", async () => {
    const user = userEvent.setup();
    const { calls, streams } = stubSpotifyApi();
    renderApp("/create/mix");

    await startJazzMix(user);
    streams[0].push(matchingProgress);
    await goTo(user, "Stats");
    await goTo(user, "Mix");

    expect(await screen.findByText('Melofusing your songs')).toBeVisible();
    expect(await screen.findByText("42%")).toBeVisible();
    await user.click(screen.getByRole("button", { name: /Show settings/ }));
    expect(screen.getByRole("button", { name: 'Creating…' })).toBeDisabled();
    expect(
      screen.queryByRole("region", { name: "Playlist creation" }),
    ).toBeNull();
    expect(generationCalls(calls)).toHaveLength(1);

    streams[0].push({ type: "result", playlist: jazzPreview() });
    streams[0].close();
    expect(
      await screen.findByRole("heading", { name: "Melofuse · Mix · Jazz" }),
    ).toBeVisible();
  });

  it("shows a failure raised after navigating away and retries from the stored request", async () => {
    const user = userEvent.setup();
    const { calls, streams } = stubSpotifyApi();
    renderApp("/create/mix");

    await startJazzMix(user);
    await goTo(user, "Library");
    streams[0].push({
      type: "error",
      statusCode: 502,
      code: "CATALOG_UNAVAILABLE",
      message: "Catalog unavailable",
    });
    streams[0].close();

    expect(
      await within(statusRegion()).findByText("Couldn’t create your Mix"),
    ).toBeVisible();

    await user.click(
      within(statusRegion()).getByRole("link", { name: "View details" }),
    );
    expect(
      await screen.findByText('We couldn’t create your Fuselist'),
    ).toBeVisible();
    expect(
      screen.queryByRole("region", { name: "Playlist creation" }),
    ).toBeNull();
    expect(generationCalls(calls)).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(generationCalls(calls)).toHaveLength(2));
    expect(generationCalls(calls)[1].body).toEqual(
      generationCalls(calls)[0].body,
    );
  });

  it("announces a terminal outcome once and does not replay it on remount", async () => {
    const user = userEvent.setup();
    const { streams } = stubSpotifyApi();
    renderApp("/create/mix");

    await startJazzMix(user);
    await goTo(user, "Library");
    streams[0].push({ type: "result", playlist: jazzPreview() });
    streams[0].close();
    await within(statusRegion()).findByText(
      'Your Mix is ready · not saved yet',
    );

    await goTo(user, "Mix");
    await goTo(user, "Stats");
    await goTo(user, "Mix");
    await goTo(user, "Library");

    expect(
      screen.queryByRole("region", { name: "Playlist creation" }),
    ).toBeNull();
    expect(
      screen.queryByText('Your Mix is ready · not saved yet'),
    ).toBeNull();
  });
});

describe("Spotify generation lifecycle boundaries", () => {
  it("keeps the same single run under React StrictMode double mounting", async () => {
    const user = userEvent.setup();
    const { calls, streams } = stubSpotifyApi();
    renderApp("/create/mix", { strict: true });

    await startJazzMix(user);
    await goTo(user, "Library");
    expect(within(statusRegion()).getByText("Creating your Mix")).toBeVisible();

    streams[0].push({ type: "result", playlist: jazzPreview() });
    streams[0].close();
    await within(statusRegion()).findByText(
      'Your Mix is ready · not saved yet',
    );
    await goTo(user, "Mix");

    expect(
      await screen.findByRole("heading", { name: "Melofuse · Mix · Jazz" }),
    ).toBeVisible();
    expect(generationCalls(calls)).toHaveLength(1);
  });

  it("aborts the run and clears the shell status when the account is deleted", async () => {
    const user = userEvent.setup();
    const { streams } = stubSpotifyApi({
      "DELETE /api/account": () => jsonResponse({ ok: true }),
    });
    renderApp("/create/mix");

    await startJazzMix(user);
    await goTo(user, "Library");
    expect(
      await screen.findByRole("region", { name: "Playlist creation" }),
    ).toBeVisible();

    await user.click(
      screen.getByRole("button", { name: "Account menu: Camila" }),
    );
    await user.click(
      screen.getByRole("menuitem", {
        name: "Disconnect Spotify and delete account…",
      }),
    );
    await user.click(
      await screen.findByRole("button", { name: "Disconnect and delete" }),
    );

    await waitFor(() =>
      expect(
        screen.queryByRole("region", { name: "Playlist creation" }),
      ).toBeNull(),
    );
    expect(streams[0].signal?.aborted).toBe(true);
    expect(usePlaylistRunStore.getState().run).toBeNull();
  });

  it("drops the run on logout so nothing survives into the next session", async () => {
    const user = userEvent.setup();
    const { streams } = stubSpotifyApi({
      "GET /api/auth/me": () =>
        jsonResponse({
          user: null,
          spotifyAccess: true,
          terms: ACCEPTED_TERMS,
        }),
      "POST /api/auth/logout": () => jsonResponse({ ok: true }),
    });
    renderApp("/create/mix");

    await startJazzMix(user);
    await goTo(user, "Discover");
    expect(
      await screen.findByRole("region", { name: "Playlist creation" }),
    ).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Account menu: Camila" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Log out" }));

    await screen.findByRole("heading", { name: 'What are we fusing today?' });
    expect(streams[0].signal?.aborted).toBe(true);
    expect(usePlaylistRunStore.getState().run).toBeNull();
    expect(
      screen.queryByRole("region", { name: "Playlist creation" }),
    ).toBeNull();
  });
});

describe("Logout during a Spotify generation", () => {
  it("drops the run at once, without waiting for the server", async () => {
    const user = userEvent.setup();
    const { streams } = stubSpotifyApi({
      "POST /api/auth/logout": () => new Promise<Response>(() => {}),
    });
    renderApp("/create/mix");
    await startJazzMix(user);
    await goTo(user, "Discover");

    await user.click(
      screen.getByRole("button", { name: "Account menu: Camila" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Log out" }));

    expect(streams[0].signal?.aborted).toBe(true);
    expect(usePlaylistRunStore.getState().run).toBeNull();
  });
});

describe("Spotify Discover generation across navigation", () => {
  it("stays visible in the shell and its result is restored on Discover", async () => {
    const user = userEvent.setup();
    const { calls, streams } = stubSpotifyApi();
    const { queryClient } = renderApp("/create/discover");
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    await startSadeDiscover(user);
    streams[0].push(matchingProgress);
    await goTo(user, "Library");

    expect(
      within(statusRegion()).getByText('Creating your Discover Fuselist'),
    ).toBeVisible();
    expect(
      within(statusRegion()).getByRole("link", { name: "View progress" }),
    ).toHaveAttribute("href", "/create/discover");

    streams[0].push({ type: "result", playlist: spotifyDiscoverPreview });
    streams[0].close();
    await within(statusRegion()).findByText(
      'Your Discover Fuselist is ready · not saved yet',
    );
    expect(invalidate).not.toHaveBeenCalled();

    await goTo(user, "Discover");
    expect(
      await screen.findByRole("heading", {
        name: "Melofuse · Discover · Sade",
      }),
    ).toBeVisible();
    expect(generationCalls(calls)).toHaveLength(1);
  });

  it("does not let another feature start or abort a run that is already active", async () => {
    const user = userEvent.setup();
    const { calls, streams } = stubSpotifyApi();
    renderApp("/create/mix");

    await startJazzMix(user);
    await goTo(user, "Discover");

    await user.type(await screen.findByRole("combobox"), "sade");
    await user.click(
      (await screen.findByRole("option", { name: "Sade" })).firstElementChild!,
    );
    expect(
      screen.getByRole("button", { name: 'Create Fuselist' }),
    ).toBeDisabled();
    expect(
      screen.getByText(
        'Wait for your Mix to finish before starting another.',
      ),
    ).toBeVisible();
    expect(streams[0].signal?.aborted).toBe(false);
    expect(generationCalls(calls)).toHaveLength(1);
  });
});

describe("Guest generation across navigation", () => {
  function stubGuestApi() {
    const { streams, ...api } = stubSpotifyApi({
      "GET /api/auth/me": () =>
        jsonResponse({ terms: ACCEPTED_TERMS, user: null }),
      "POST /api/generate/mix": (_call, signal) => {
        const stream = pendingNdjsonResponse(signal);
        streams.push(stream);
        return stream.response;
      },
    });
    return { ...api, streams };
  }

  async function startGuestJazzMix(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole("radio", { name: "Genres" }));
    await user.click(await screen.findByRole("button", { name: /Jazz/ }));
    await user.click(screen.getByRole("button", { name: 'Create Fuselist' }));
    await screen.findByText('Melofusing your songs');
  }

  function leaveDialog() {
    return screen.getByRole("dialog", {
      name: 'Leave before your Fuselist is ready?',
    });
  }

  beforeEach(() => {
    setAuthState(null);
  });

  it("asks before leaving an active generation and keeps it when the listener stays", async () => {
    const user = userEvent.setup();
    const { streams } = stubGuestApi();
    renderApp("/create/mix");
    await startGuestJazzMix(user);

    await goTo(user, "Discover");

    expect(leaveDialog()).toBeVisible();
    expect(screen.getByTestId("location")).toHaveTextContent("/create/mix");
    await user.click(screen.getByRole("button", { name: "Stay on this page" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("location")).toHaveTextContent("/create/mix");
    expect(screen.getByText('Melofusing your songs')).toBeInTheDocument();
    expect(streams[0].signal?.aborted).toBe(false);
  });

  it("stops the generation only after the listener confirms leaving", async () => {
    const user = userEvent.setup();
    const { streams } = stubGuestApi();
    renderApp("/create/mix");
    await startGuestJazzMix(user);

    await goTo(user, "Discover");
    await user.click(screen.getByRole("button", { name: "Leave" }));

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent("/create/discover"),
    );
    expect(
      screen.queryByRole("region", { name: "Playlist creation" }),
    ).toBeNull();
    expect(streams[0].signal?.aborted).toBe(true);

    await goTo(user, "Mix");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText('Melofusing your songs')).toBeNull();
    expect(
      screen.getByRole("button", { name: 'Create Fuselist' }),
    ).toBeInTheDocument();
  });

  it("also asks before a browser back navigation", async () => {
    const user = userEvent.setup();
    const { streams } = stubGuestApi();
    const { router } = renderWithProviders(
      <>
        <App />
        <LocationProbe />
      </>,
      { route: "/create" },
    );
    await act(() => router.navigate("/create/mix"));
    await startGuestJazzMix(user);

    await act(() => router.navigate(-1));

    expect(leaveDialog()).toBeVisible();
    expect(screen.getByTestId("location")).toHaveTextContent("/create/mix");
    await user.click(screen.getByRole("button", { name: "Stay on this page" }));
    expect(streams[0].signal?.aborted).toBe(false);
  });

  it("keeps a finished result across in-app navigation without asking or generating again", async () => {
    const user = userEvent.setup();
    const { streams, calls } = stubGuestApi();
    renderApp("/create/mix");
    await startGuestJazzMix(user);
    streams[0].push({ type: "result", playlist: guestJazzPlaylist });
    streams[0].close();
    await screen.findByRole("heading", { name: "Melofuse · Mix · Jazz" });

    await goTo(user, "Discover");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("location")).toHaveTextContent("/create/discover");
    expect(
      screen.queryByRole("region", { name: "Playlist creation" }),
    ).toBeNull();

    await goTo(user, "Mix");
    expect(
      await screen.findByRole("heading", { name: "Melofuse · Mix · Jazz" }),
    ).toBeVisible();
    expect(
      calls.filter((call) => call.url === "/api/generate/mix"),
    ).toHaveLength(1);
  });

  it("does not ask before leaving while a Spotify run continues in the shell", async () => {
    setAuthState(testUser);
    const user = userEvent.setup();
    stubSpotifyApi();
    renderApp("/create/mix");
    await startJazzMix(user);

    await goTo(user, "Library");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("location")).toHaveTextContent("/library");
  });
});

describe("Spotify preview save across navigation and reloads", () => {
  const STORAGE_KEY = "melofuse.spotifyPreview";
  const SAVE_ROUTE = `POST /api/previews/${PREVIEW_ID}/save`;
  const STATE_ROUTE = `GET /api/previews/${PREVIEW_ID}`;

  function deferred() {
    let resolve: (response: Response) => void = () => {};
    const promise = new Promise<Response>((done) => {
      resolve = done;
    });
    return { promise, resolve };
  }

  async function reachMixPreview(
    user: ReturnType<typeof userEvent.setup>,
    api: ReturnType<typeof stubSpotifyApi>,
  ) {
    await startJazzMix(user);
    api.streams[0].push({ type: "result", playlist: jazzPreview() });
    api.streams[0].close();
    await screen.findByText('Fuselist · not saved yet');
  }

  function warnsBeforeUnload() {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }

  beforeEach(() => {
    sessionStorage.clear();
  });

  it("keeps a save running while the listener navigates and reports the outcome in the shell", async () => {
    const user = userEvent.setup();
    const save = deferred();
    const api = stubSpotifyApi({ [SAVE_ROUTE]: () => save.promise });
    const { queryClient } = renderApp("/create/mix");
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    await reachMixPreview(user, api);

    await user.click(screen.getByRole("button", { name: "Save to Spotify" }));
    expect(warnsBeforeUnload()).toBe(true);
    await goTo(user, "Library");

    expect(
      await within(statusRegion()).findByText("Saving your Mix to Spotify"),
    ).toBeVisible();
    save.resolve(jsonResponse(previewState(publishedDestination)));
    expect(
      await within(statusRegion()).findByText("Your Mix is saved to Spotify"),
    ).toBeVisible();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["usage-stats"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["playlists"] });

    await goTo(user, "Mix");
    expect(
      await screen.findByRole("heading", { name: "Saved to Spotify" }),
    ).toBeVisible();
    expect(api.calls.filter((call) => call.url.endsWith("/save"))).toHaveLength(
      1,
    );
    expect(warnsBeforeUnload()).toBe(false);
  });

  it("blocks any new generation while a save is in flight", async () => {
    const user = userEvent.setup();
    const save = deferred();
    const api = stubSpotifyApi({ [SAVE_ROUTE]: () => save.promise });
    renderApp("/create/mix");
    await reachMixPreview(user, api);
    await user.click(screen.getByRole("button", { name: "Save to Spotify" }));

    await goTo(user, "Discover");
    await user.type(await screen.findByRole("combobox"), "sade");
    await user.click(
      (await screen.findByRole("option", { name: "Sade" })).firstElementChild!,
    );

    expect(
      screen.getByRole("button", { name: 'Create Fuselist' }),
    ).toBeDisabled();
    expect(
      screen.getByText(
        'Wait for your Mix to finish before starting another.',
      ),
    ).toBeVisible();
    expect(generationCalls(api.calls)).toHaveLength(1);
    save.resolve(jsonResponse(previewState(publishedDestination)));
  });

  it("stores only a reference to the preview, never its tracks or any credential", async () => {
    const user = userEvent.setup();
    const api = stubSpotifyApi();
    renderApp("/create/mix");
    await reachMixPreview(user, api);

    const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
    expect(Object.keys(stored).sort()).toEqual([
      "coverOption",
      "expiresAt",
      "feature",
      "previewId",
      "removedPositions",
      "request",
      "saveAttempted",
      "title",
      "version",
    ]);
    expect(sessionStorage.getItem(STORAGE_KEY)).not.toContain("So What");
  });

  it("restores an unsaved preview after a reload with its title draft, then saves it once", async () => {
    const user = userEvent.setup();
    const first = stubSpotifyApi();
    const view = renderApp("/create/mix");
    await reachMixPreview(user, first);
    await user.click(screen.getByRole("button", { name: "Edit title" }));
    const input = screen.getByRole("textbox", { name: "Playlist title" });
    await user.clear(input);
    await user.type(input, "After reload");
    await user.click(screen.getByRole("button", { name: "Done" }));
    view.unmount();
    usePlaylistRunStore.getState().discard();
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}"),
        title: "After reload",
      }),
    );

    const second = stubSpotifyApi({
      [STATE_ROUTE]: () => jsonResponse(previewState(null)),
      [SAVE_ROUTE]: () => jsonResponse(previewState(publishedDestination)),
    });
    renderApp("/create/mix");

    expect(
      await screen.findByRole("heading", { name: "After reload" }),
    ).toBeVisible();
    expect(generationCalls(second.calls)).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Save to Spotify" }));
    await screen.findByRole("heading", { name: "Saved to Spotify" });
    const saves = second.calls.filter((call) => call.url.endsWith("/save"));
    expect(saves).toHaveLength(1);
    expect(saves[0].body).toMatchObject({ name: "After reload" });
  });

  it("reconciles a publication that was running when the page reloaded without posting again", async () => {
    const user = userEvent.setup();
    const first = stubSpotifyApi();
    const view = renderApp("/create/mix");
    await reachMixPreview(user, first);
    view.unmount();
    usePlaylistRunStore.getState().discard();

    let reads = 0;
    const second = stubSpotifyApi({
      [STATE_ROUTE]: () => {
        reads += 1;
        return jsonResponse(
          previewState(
            reads === 1 ? { status: "publishing" } : publishedDestination,
          ),
        );
      },
    });
    renderApp("/create/mix");

    expect(
      (
        await screen.findAllByText(
          "Confirming whether the playlist was saved to Spotify…",
        )
      ).length,
    ).toBeGreaterThan(0);
    expect(
      await screen.findByRole(
        "heading",
        { name: "Saved to Spotify" },
        { timeout: 4_000 },
      ),
    ).toBeVisible();
    expect(second.calls.filter((call) => call.method === "POST")).toHaveLength(
      0,
    );
  });

  it("shows the retained outcome after a reload even though the preview content expired", async () => {
    const user = userEvent.setup();
    const first = stubSpotifyApi();
    const view = renderApp("/create/mix");
    await reachMixPreview(user, first);
    view.unmount();
    usePlaylistRunStore.getState().discard();

    stubSpotifyApi({
      [STATE_ROUTE]: () =>
        jsonResponse(previewState(publishedDestination, { playlist: null })),
    });
    renderApp("/create/mix");

    expect(
      await screen.findByRole("heading", { name: "Saved to Spotify" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: /Open in Spotify/ })).toBeVisible();
    expect(
      screen.queryByRole("list", { name: 'Songs in this Fuselist' }),
    ).toBeNull();
  });

  it("warns that a save may have happened when a reload finds the preview gone after a recorded attempt", async () => {
    const user = userEvent.setup();
    const first = stubSpotifyApi();
    const view = renderApp("/create/mix");
    await reachMixPreview(user, first);
    view.unmount();
    usePlaylistRunStore.getState().discard();
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}"),
        expiresAt: "2020-01-01T00:00:00.000Z",
        saveAttempted: true,
      }),
    );

    stubSpotifyApi({
      [STATE_ROUTE]: () =>
        jsonResponse(
          { statusCode: 404, code: "PREVIEW_NOT_FOUND", message: "gone" },
          404,
        ),
    });
    renderApp("/create/mix");

    expect(
      await screen.findByRole("heading", {
        name: 'This Fuselist is no longer available',
      }),
    ).toBeVisible();
    expect(
      screen.getAllByText(/check your playlists in Spotify/).length,
    ).toBeGreaterThan(0);
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("clears the reference and the preview when the listener logs out", async () => {
    const user = userEvent.setup();
    const api = stubSpotifyApi({
      "GET /api/auth/me": () =>
        jsonResponse({
          user: null,
          spotifyAccess: true,
          terms: ACCEPTED_TERMS,
        }),
      "POST /api/auth/logout": () => jsonResponse({ ok: true }),
    });
    renderApp("/create/mix");
    await reachMixPreview(user, api);

    await user.click(
      screen.getByRole("button", { name: "Account menu: Camila" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Log out" }));

    await screen.findByRole("heading", { name: 'What are we fusing today?' });
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(usePlaylistRunStore.getState().run).toBeNull();
  });

  it("asks before another feature replaces an unsaved preview and keeps it when cancelled", async () => {
    const user = userEvent.setup();
    const api = stubSpotifyApi();
    renderApp("/create/mix");
    await reachMixPreview(user, api);

    await goTo(user, "Discover");
    await user.type(await screen.findByRole("combobox"), "sade");
    await user.click(
      (await screen.findByRole("option", { name: "Sade" })).firstElementChild!,
    );
    await user.click(screen.getByRole("button", { name: 'Create Fuselist' }));
    const dialog = await screen.findByRole("dialog", {
      name: 'Replace your unsaved Fuselist?',
    });
    expect(dialog).toBeVisible();
    expect(generationCalls(api.calls)).toHaveLength(1);

    await user.click(
      within(dialog).getByRole("button", { name: 'Keep Fuselist' }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(generationCalls(api.calls)).toHaveLength(1);
    await goTo(user, "Mix");
    expect(await screen.findByText('Fuselist · not saved yet')).toBeVisible();
  });

  it("replaces the unsaved preview once the other feature is confirmed", async () => {
    const user = userEvent.setup();
    const api = stubSpotifyApi();
    renderApp("/create/mix");
    await reachMixPreview(user, api);

    await goTo(user, "Discover");
    await user.type(await screen.findByRole("combobox"), "sade");
    await user.click(
      (await screen.findByRole("option", { name: "Sade" })).firstElementChild!,
    );
    await user.click(screen.getByRole("button", { name: 'Create Fuselist' }));
    await user.click(
      await screen.findByRole("button", { name: 'Replace Fuselist' }),
    );

    await screen.findByText('Melofusing your songs');
    expect(generationCalls(api.calls)).toHaveLength(2);
    expect(usePlaylistRunStore.getState().run?.spec.feature).toBe("discover");
  });

  it("does not ask when navigating between pages with an unsaved preview", async () => {
    const user = userEvent.setup();
    const api = stubSpotifyApi();
    renderApp("/create/mix");
    await reachMixPreview(user, api);

    await goTo(user, "Library");
    await goTo(user, "Stats");
    await goTo(user, "Mix");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByText('Fuselist · not saved yet')).toBeVisible();
  });

  it("keeps the previous preview when a same-feature regeneration fails", async () => {
    const user = userEvent.setup();
    const api = stubSpotifyApi();
    renderApp("/create/mix");
    await reachMixPreview(user, api);

    await user.click(
      screen.getByRole("button", { name: "Try different settings" }),
    );
    await user.click(
      screen.getByRole("button", { name: 'Fuse again' }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    await screen.findByText('Melofusing your songs');
    api.streams[1].push({
      type: "error",
      statusCode: 502,
      code: "CATALOG_UNAVAILABLE",
      message: "Catalog unavailable",
    });
    api.streams[1].close();

    expect(await screen.findByText('Fuselist · not saved yet')).toBeVisible();
    expect(
      screen.getByText(
        'We couldn’t create a new Fuselist. This one is still here.',
      ),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Save to Spotify" }),
    ).toBeEnabled();
  });
});
