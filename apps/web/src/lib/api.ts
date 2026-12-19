import {
  AiGenerationSchema,
  AiGenerationStreamEventSchema,
  AiRefinementResultSchema,
  AiSessionCreatedSchema,
  AiSessionSchema,
  AiSessionStateSchema,
  GeneratedPlaylistSchema,
  GeneratedPlaylistStreamEventSchema,
  RecipeArtworkSchema,
  PlaylistTransferSchema,
  SpotifyPreviewSchema,
  SpotifyPreviewStateSchema,
  SpotifyPreviewStreamEventSchema,
  type AiGenerationDto,
  type AiRefinementResultDto,
  type CreateAiRefinementRequest,
  type AiSessionCreatedDto,
  type AiSessionDto,
  type AiSessionStateDto,
  type PublishAiPlaylistRequest,
  type TransferAiPlaylistRequest,
  type ArtistDto,
  type ArtistImages,
  type RecipeArtwork,
  type RecipeArtworkRequest,
  type AuthSession,
  type TermsStatus,
  type BulkLibraryAction,
  type BulkLibraryResult,
  type GenerateDiscoverRequest,
  type GenerateMixRequest,
  type GeneratedPlaylistDto,
  type GenreDto,
  type GenerationProgress,
  type AvailabilityCheckResult,
  type OkResponse,
  type PlaybackDeviceDto,
  type PlaylistDetail,
  type PlaylistPublication,
  type PlaylistLibraryPage,
  type PlaylistTransferDto,
  type SaveToSpotifyRequest,
  type SpotifyPreviewDto,
  type SpotifyPreviewStateDto,
  type StartPlaybackRequest,
  type TrackDto,
  type UserDto,
  type UserUsageStats,
} from "@melofuse/contracts";

const API_BASE = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:3000";

export function playlistCoverUrl(id: string): string {
  return `${API_BASE}/api/playlists/${encodeURIComponent(id)}/cover`;
}

export {
  ApiError,
  getApiErrorMessage,
  getTransferErrorMessage,
  getTransferErrorRecovery,
  isRequestLimited,
  isSpotifyProviderFailure,
  isSpotifyRateLimited,
} from "@/lib/api-error";
export type { EmptyResultFamily } from "@/lib/api-error";
import {
  ApiError,
  invalidGenerationResponseError,
  SPOTIFY_ACCESS_RESTRICTED,
  TERMS_ACCEPTANCE_REQUIRED,
} from "@/lib/api-error";
import {
  readGenerationStream,
  type GenerationContract,
  type GenerationProgressHandler,
} from "@/lib/generation-stream";

export type User = UserDto;
export type AiSession = AiSessionDto;
export type AiSessionCreated = AiSessionCreatedDto;
export type AiSessionState = AiSessionStateDto;
export type AiGeneration = AiGenerationDto;
export type Artist = ArtistDto;
export type Genre = GenreDto;
export type {
  BulkLibraryAction,
  BulkLibraryResult,
  GenerateDiscoverRequest,
  GenerateMixRequest,
  GeneratedPlaylistDto,
  GenerationProgress,
  PlaylistDetail,
  PlaylistLibraryPage,
  PlaylistTransferDto,
  SaveToSpotifyRequest,
  SpotifyPreviewDto,
  SpotifyPreviewStateDto,
  UserUsageStats,
};
export type {
  DiscoverTrackTarget,
  RankedSeedUsage,
  TermsStatus,
} from "@melofuse/contracts";

export type SimilarArtistSuggestion = {
  name: string;
  mbid?: string;
  match?: number;
  url?: string;
};

type RequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
};

let sessionAccessListener: (() => void) | null = null;

export function onSessionAccessChanged(listener: () => void): () => void {
  sessionAccessListener = listener;
  return () => {
    if (sessionAccessListener === listener) {
      sessionAccessListener = null;
    }
  };
}

function responseError(status: number, payload: unknown): ApiError {
  const message =
    typeof payload === "object" &&
    payload !== null &&
    "message" in payload &&
    typeof (payload as { message: unknown }).message === "string"
      ? (payload as { message: string }).message
      : `Request failed (${status})`;
  const error = new ApiError(message, status, payload);
  if (
    error.code === SPOTIFY_ACCESS_RESTRICTED ||
    error.code === TERMS_ACCEPTANCE_REQUIRED
  ) {
    sessionAccessListener?.();
  }
  return error;
}

async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { body, headers, ...rest } = options;
  const response = await fetch(`${API_BASE}${path}`, {
    ...rest,
    credentials: "include",
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    throw responseError(response.status, payload);
  }

  return payload as T;
}

export type AiSessionAccess = { sessionId: string; accessKey: string };

const AI_SESSION_KEY_HEADER = "X-Ai-Session-Key";

function aiSessionPath({ sessionId }: AiSessionAccess, suffix = "") {
  return `/api/ai/sessions/${encodeURIComponent(sessionId)}${suffix}`;
}

function attemptQuery(attemptId: string | undefined) {
  return attemptId ? `?${new URLSearchParams({ attemptId })}` : "";
}

function aiSessionHeaders({ accessKey }: AiSessionAccess) {
  return { [AI_SESSION_KEY_HEADER]: accessKey };
}

async function requestAiSession(
  path: string,
  body: Record<string, string>,
  access: AiSessionAccess,
): Promise<AiSession> {
  const parsed = AiSessionSchema.safeParse(
    await request<unknown>(path, {
      method: "POST",
      body,
      headers: aiSessionHeaders(access),
    }),
  );
  if (!parsed.success) {
    throw new ApiError("Invalid Create with AI response", 502);
  }
  return parsed.data;
}

async function requestCreatedAiSession(
  prompt: string,
): Promise<AiSessionCreated> {
  const parsed = AiSessionCreatedSchema.safeParse(
    await request<unknown>("/api/ai/sessions", {
      method: "POST",
      body: { prompt },
    }),
  );
  if (!parsed.success) {
    throw new ApiError("Invalid Create with AI response", 502);
  }
  return parsed.data;
}

async function requestAiSessionState(
  path: string,
  access: AiSessionAccess,
  body?: PublishAiPlaylistRequest | TransferAiPlaylistRequest,
  method: "GET" | "POST" = body ? "POST" : "GET",
): Promise<AiSessionState> {
  const parsed = AiSessionStateSchema.safeParse(
    await request<unknown>(path, {
      method,
      headers: aiSessionHeaders(access),
      ...(body ? { body } : {}),
    }),
  );
  if (!parsed.success) {
    throw new ApiError("Invalid Create with AI response", 502);
  }
  return parsed.data;
}

async function requestAiRefinement(
  path: string,
  body: CreateAiRefinementRequest,
  access: AiSessionAccess,
): Promise<AiRefinementResultDto> {
  const parsed = AiRefinementResultSchema.safeParse(
    await request<unknown>(path, {
      method: "POST",
      body,
      headers: aiSessionHeaders(access),
    }),
  );
  if (!parsed.success) {
    throw new ApiError("Invalid Create with AI response", 502);
  }
  return parsed.data;
}

function refinementPath(
  access: AiSessionAccess,
  refinementId: string,
  action: "apply" | "dismiss",
) {
  return aiSessionPath(
    access,
    `/refinements/${encodeURIComponent(refinementId)}/${action}`,
  );
}

const AI_GENERATION: GenerationContract<AiGeneration> = {
  events: AiGenerationStreamEventSchema,
  result: AiGenerationSchema,
};

const SPOTIFY_PREVIEW_GENERATION: GenerationContract<SpotifyPreviewDto> = {
  events: SpotifyPreviewStreamEventSchema,
  result: SpotifyPreviewSchema,
};

const GUEST_GENERATION: GenerationContract<GeneratedPlaylistDto> = {
  events: GeneratedPlaylistStreamEventSchema,
  result: GeneratedPlaylistSchema,
};

type GenerationOptions = {
  onProgress?: GenerationProgressHandler;
  signal?: AbortSignal;
};

async function requestGeneration<T>(
  path: string,
  body: unknown,
  contract: GenerationContract<T>,
  onProgress?: GenerationProgressHandler,
  signal?: AbortSignal,
  headers?: Record<string, string>,
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    credentials: "include",
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      Accept: "application/x-ndjson",
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  const contentType = response.headers.get("content-type") ?? "";

  if (!response.ok && !contentType.includes("application/x-ndjson")) {
    const payload = contentType.includes("application/json")
      ? await response.json()
      : await response.text();
    throw responseError(response.status, payload);
  }

  if (contentType.includes("application/x-ndjson")) {
    return readGenerationStream(response, contract.events, onProgress);
  }

  if (!response.ok) {
    throw new ApiError(`Request failed (${response.status})`, response.status);
  }

  const parsed = contract.result.safeParse(await response.json());
  if (!parsed.success) {
    throw invalidGenerationResponseError();
  }
  return parsed.data;
}

function previewPath(previewId: string, suffix = "") {
  return `/api/previews/${encodeURIComponent(previewId)}${suffix}`;
}

async function requestSpotifyPreviewState(
  path: string,
  options: RequestOptions,
): Promise<SpotifyPreviewStateDto> {
  const parsed = SpotifyPreviewStateSchema.safeParse(
    await request<unknown>(path, options),
  );
  if (!parsed.success) {
    throw invalidGenerationResponseError();
  }
  return parsed.data;
}

export const api = {
  getMe: () => request<AuthSession>("/api/auth/me"),

  acceptTerms: (version: string) =>
    request<TermsStatus>("/api/terms/accept", {
      method: "POST",
      body: { version },
    }),

  logout: () => request<OkResponse>("/api/auth/logout", { method: "POST" }),

  deleteAccount: () =>
    request<OkResponse>("/api/account", { method: "DELETE" }),

  loginUrl: () => `${API_BASE}/api/auth/spotify`,

  searchArtists: (q: string) =>
    request<{ artists: Artist[] }>(
      `/api/artists/search?q=${encodeURIComponent(q)}`,
    ),

  searchTracks: (q: string) =>
    request<{ tracks: TrackDto[] }>(
      `/api/tracks/search?q=${encodeURIComponent(q)}`,
    ),

  similarArtists: (
    seedName: string,
    options: {
      excludeNames?: string[];
      offset?: number;
      limit?: number;
    } = {},
  ) => {
    const params = new URLSearchParams({
      name: seedName,
      offset: String(options.offset ?? 0),
      limit: String(options.limit ?? 8),
    });
    if (options.excludeNames?.length) {
      params.set("exclude", options.excludeNames.join(","));
    }
    return request<{
      artists: SimilarArtistSuggestion[];
      hasMore: boolean;
      source: "lastfm";
    }>(`/api/artists/similar?${params.toString()}`);
  },

  resolveArtists: (names: string[], origin?: "suggestion") =>
    request<{ artists: Artist[]; unresolved?: string[] }>("/api/artists/resolve", {
      method: "POST",
      body: { names, origin },
    }),

  lookupRecipeArtwork: async (
    input: RecipeArtworkRequest,
    signal?: AbortSignal,
  ): Promise<RecipeArtwork> => {
    const parsed = RecipeArtworkSchema.safeParse(
      await request<unknown>("/api/catalog/artwork", {
        method: "POST",
        body: input,
        signal,
      }),
    );
    if (!parsed.success) {
      throw new ApiError("Invalid artwork response", 502);
    }
    return parsed.data;
  },

  createMixPreview: (input: GenerateMixRequest, options?: GenerationOptions) =>
    requestGeneration(
      "/api/previews/mix",
      input,
      SPOTIFY_PREVIEW_GENERATION,
      options?.onProgress,
      options?.signal,
    ),

  createDiscoverPreview: (
    input: GenerateDiscoverRequest,
    options?: GenerationOptions,
  ) =>
    requestGeneration(
      "/api/previews/discover",
      input,
      SPOTIFY_PREVIEW_GENERATION,
      options?.onProgress,
      options?.signal,
    ),

  getSpotifyPreview: (
    previewId: string,
    options: { signal?: AbortSignal } = {},
  ) =>
    requestSpotifyPreviewState(previewPath(previewId), {
      signal: options.signal,
    }),

  saveSpotifyPreview: (previewId: string, input: SaveToSpotifyRequest) =>
    requestSpotifyPreviewState(previewPath(previewId, "/save"), {
      method: "POST",
      body: input,
    }),

  generateMix: (input: GenerateMixRequest, options?: GenerationOptions) =>
    requestGeneration(
      "/api/generate/mix",
      input,
      GUEST_GENERATION,
      options?.onProgress,
      options?.signal,
    ),

  generateDiscover: (
    input: GenerateDiscoverRequest,
    options?: GenerationOptions,
  ) =>
    requestGeneration(
      "/api/generate/discover",
      input,
      GUEST_GENERATION,
      options?.onProgress,
      options?.signal,
    ),

  createTransfer: async (
    transferToken: string,
    trackPositions?: readonly number[],
  ): Promise<PlaylistTransferDto> => {
    const parsed = PlaylistTransferSchema.safeParse(
      await request<unknown>("/api/transfers", {
        method: "POST",
        body: trackPositions ? { transferToken, trackPositions } : { transferToken },
      }),
    );
    if (!parsed.success) {
      throw new ApiError("Invalid transfer response", 502);
    }
    return parsed.data;
  },

  getUsageStats: () => request<UserUsageStats>("/api/stats"),

  getStatsArtistImages: () => request<ArtistImages>("/api/stats/artist-images"),

  resetUsageStats: () =>
    request<{ ok: true }>("/api/stats", {
      method: "DELETE",
    }),

  listGenres: () => request<{ genres: Genre[] }>("/api/genres"),

  searchGenres: (
    q: string,
    options: { offset?: number; limit?: number } = {},
  ) => {
    const params = new URLSearchParams({
      q,
      offset: String(options.offset ?? 0),
      limit: String(options.limit ?? 8),
    });
    return request<{
      genres: Genre[];
    }>(`/api/genres/search?${params.toString()}`);
  },

  exploreGenres: (
    ids: string[],
    options: { offset?: number; limit?: number } = {},
  ) => {
    const params = new URLSearchParams({
      ids: ids.join(","),
      offset: String(options.offset ?? 0),
      limit: String(options.limit ?? 8),
    });
    return request<{ genres: Genre[]; hasMore: boolean }>(
      `/api/genres/explore?${params.toString()}`,
    );
  },

  listPlaylists: (
    options: {
      limit?: number;
      offset?: number;
      q?: string;
    } = {},
  ) => {
    const params = new URLSearchParams();
    if (options.limit != null) {
      params.set("limit", String(options.limit));
    }
    if (options.offset != null) {
      params.set("offset", String(options.offset));
    }
    if (options.q?.trim()) {
      params.set("q", options.q.trim());
    }
    const query = params.toString();
    const path = query ? `/api/playlists?${query}` : "/api/playlists";
    return request<PlaylistLibraryPage>(path);
  },

  checkAvailability: () =>
    request<AvailabilityCheckResult>("/api/playlists/availability", {
      method: "POST",
    }),

  getPlaylist: (id: string) =>
    request<PlaylistDetail>(`/api/playlists/${encodeURIComponent(id)}`),

  deletePlaylist: (id: string) =>
    request<OkResponse>(`/api/playlists/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  removePublication: (id: string) =>
    request<PlaylistPublication>(
      `/api/playlists/${encodeURIComponent(id)}/publication/remove`,
      { method: "POST" },
    ),

  bulkPlaylists: (action: BulkLibraryAction, playlistIds: string[]) =>
    request<BulkLibraryResult>("/api/playlists/bulk", {
      method: "POST",
      body: { action, playlistIds },
    }),

  playOnSpotify: (input: StartPlaybackRequest) =>
    request<{ ok: boolean }>("/api/player/play", {
      method: "POST",
      body: input,
    }),

  listPlaybackDevices: () =>
    request<{ devices: PlaybackDeviceDto[] }>("/api/player/devices"),

  createAiSession: (prompt: string) => requestCreatedAiSession(prompt),

  answerAiClarification: (access: AiSessionAccess, optionId: string) =>
    requestAiSession(
      aiSessionPath(access, "/clarification"),
      { optionId },
      access,
    ),

  getAiSession: (access: AiSessionAccess) =>
    requestAiSessionState(aiSessionPath(access), access),

  publishAiPlaylist: (
    access: AiSessionAccess,
    input: PublishAiPlaylistRequest,
  ) => requestAiSessionState(aiSessionPath(access, "/publish"), access, input),

  transferAiPlaylist: (
    access: AiSessionAccess,
    input: TransferAiPlaylistRequest,
  ) => requestAiSessionState(aiSessionPath(access, "/transfer"), access, input),

  cancelAiAttempt: (
    access: AiSessionAccess,
    attemptId: string,
    options: { signal?: AbortSignal } = {},
  ) =>
    request<void>(aiSessionPath(access, "/cancel"), {
      method: "POST",
      body: { attemptId },
      headers: aiSessionHeaders(access),
      signal: options.signal,
    }),

  refineAiPlaylist: (
    access: AiSessionAccess,
    input: CreateAiRefinementRequest,
    attemptId?: string,
  ) =>
    requestAiRefinement(
      aiSessionPath(access, `/refinements${attemptQuery(attemptId)}`),
      input,
      access,
    ),

  applyAiRefinement: (access: AiSessionAccess, refinementId: string) =>
    requestAiSessionState(
      refinementPath(access, refinementId, "apply"),
      access,
      undefined,
      "POST",
    ),

  dismissAiRefinement: (access: AiSessionAccess, refinementId: string) =>
    requestAiSessionState(
      refinementPath(access, refinementId, "dismiss"),
      access,
      undefined,
      "POST",
    ),

  generateAiPlaylist: (
    access: AiSessionAccess,
    options: GenerationOptions & { attemptId?: string } = {},
  ) =>
    requestGeneration(
      aiSessionPath(access, `/generate${attemptQuery(options.attemptId)}`),
      undefined,
      AI_GENERATION,
      options.onProgress,
      options.signal,
      aiSessionHeaders(access),
    ),
};
