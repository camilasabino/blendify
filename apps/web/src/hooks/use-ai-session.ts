import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AiClarification,
  AiCurrentPreservationDto,
  AiGenerationFailureDto,
  AiRefinementDto,
  CreateAiRefinementRequest,
  AiIntentSummary,
  AiSessionDestinationDto,
  GenerationProgress,
  PlaylistTransferDto,
  PublishAiPlaylistRequest,
} from "@melofuse/contracts";
import {
  api,
  ApiError,
  type AiGeneration,
  type AiSession,
  type AiSessionAccess,
  type AiSessionState,
} from "@/lib/api";
import {
  UNCURATED,
  bindCuration,
  curationAt,
  curationKeeping,
  curationKey,
  removedPositions,
  resultFingerprint,
  trackSelectionOf,
  type TrackCuration,
} from "@/components/playlist/track-curation";
import { publishAiPlaylist } from "@/lib/ai-publish";
import { cancelAiAttempt } from "@/lib/ai-attempt-cancellation";
import {
  clearStoredAiSession,
  readStoredAiSession,
  writeStoredAiSession,
  type StoredAiSession,
} from "@/lib/ai-session-storage";
import {
  isCurrentGeneration,
  useGenerationStore,
} from "@/stores/generation-store";

const STATUS_CHECK_INTERVAL_MS = 3_000;
const MAX_STATUS_CHECKS = 60;

export const AI_SESSION_QUERY_KEY = "ai-session";

export type AiGeneratedExecution = Extract<
  NonNullable<AiSessionState["execution"]>,
  { status: "generated" }
>;

export type AiFlowState =
  | {
      phase: "composing";
      error: unknown;
      restoreFailed: boolean;
      isRestoring: boolean;
    }
  | { phase: "restoring" }
  | { phase: "interpreting" }
  | {
      phase: "clarifying";
      clarification: AiClarification;
      isAnswering: boolean;
      error: unknown;
    }
  | { phase: "reviewed"; intent: AiIntentSummary; requestError: unknown }
  | {
      phase: "generating";
      intent: AiIntentSummary;
      progress: GenerationProgress | null;
      isStreaming: boolean;
      isStalled: boolean;
    }
  | {
      phase: "generated";
      intent: AiIntentSummary;
      expiresAt: string;
      result: AiGeneratedExecution;
      destination: AiSessionDestinationDto | null;
      isPublishing: boolean;
      publishError: unknown;
      preservation: AiCurrentPreservationDto | null;
      refinement: AiRefinementDto | null;
      refinementActivity: AiRefinementActivity | null;
      refinementError: unknown;
    }
  | {
      phase: "generation_failed";
      intent: AiIntentSummary;
      failure: AiGenerationFailureDto;
      liveError: unknown;
    };

export type AiFlowPhase = AiFlowState["phase"];

export type AiRefinementActivity = "refining" | "applying" | "dismissing";

export type AiRefinementSettlement = "applied" | "dismissed";

const EMPTY_CURRENT_PRESERVATION: AiCurrentPreservationDto = {
  firstTracks: null,
  positions: [],
  artists: [],
  preservedPositions: [],
};

const SESSION_REFRESH_CODES = new Set([
  "AI_CLARIFICATION_OPTION_UNAVAILABLE",
  "AI_DESTINATION_IN_PROGRESS",
  "AI_DESTINATION_UNAVAILABLE",
  "AI_REFINEMENT_PENDING",
  "AI_REFINEMENT_UNAVAILABLE",
  "AI_REFINEMENT_IN_PROGRESS",
  "AI_REFINEMENT_SUPERSEDED",
  "AI_REFINEMENT_STALE",
  "AI_REFINEMENT_NOT_APPLICABLE",
  "AI_PLAYLIST_NOT_GENERATED",
]);

type GenerationRun = {
  access: AiSessionAccess;
  epoch: number;
  signal: AbortSignal;
  attemptId: string;
};

function aiSessionQueryKey(sessionId: string | null) {
  return [AI_SESSION_QUERY_KEY, sessionId] as const;
}

function reviewedState(session: AiSession): AiSessionState {
  return {
    ...session,
    execution: null,
    destination: null,
    preservation: null,
    refinement: null,
  };
}

function generatedState(generation: AiGeneration): AiSessionState {
  return {
    sessionId: generation.sessionId,
    expiresAt: generation.expiresAt,
    status: "ready",
    intent: generation.intent,
    clarification: null,
    execution: {
      status: "generated",
      playlist: generation.playlist,
      trackCount: generation.trackCount,
      durationMs: generation.durationMs,
      unmetConstraints: generation.unmetConstraints,
      transferAvailable: generation.transferAvailable,
    },
    destination: null,
    preservation: EMPTY_CURRENT_PRESERVATION,
    refinement: null,
  };
}

function isSessionNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.code === "AI_SESSION_NOT_FOUND";
}

function needsSessionRefresh(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.code !== undefined &&
    SESSION_REFRESH_CODES.has(error.code)
  );
}

function sessionFlowState(
  session: AiSessionState,
  context: {
    isAnswering: boolean;
    answerError: unknown;
    progress: GenerationProgress | null;
    isStreaming: boolean;
    statusChecks: number;
    generationError: unknown;
    isPublishing: boolean;
    publishError: unknown;
    refinementActivity: AiRefinementActivity | null;
    refinementError: unknown;
  },
): AiFlowState {
  if (session.clarification) {
    return {
      phase: "clarifying",
      clarification: session.clarification,
      isAnswering: context.isAnswering,
      error: context.answerError,
    };
  }
  if (!session.intent) {
    return {
      phase: "composing",
      error: null,
      restoreFailed: false,
      isRestoring: false,
    };
  }

  const intent = session.intent;
  switch (session.execution?.status) {
    case undefined:
      return {
        phase: "reviewed",
        intent,
        requestError: context.generationError,
      };
    case "generating":
      return {
        phase: "generating",
        intent,
        progress: context.isStreaming ? context.progress : null,
        isStreaming: context.isStreaming,
        isStalled:
          !context.isStreaming && context.statusChecks >= MAX_STATUS_CHECKS,
      };
    case "generated":
      return {
        phase: "generated",
        intent,
        expiresAt: session.expiresAt,
        result: session.execution,
        destination: session.destination,
        isPublishing: context.isPublishing,
        publishError: context.publishError,
        preservation: session.preservation,
        refinement: session.refinement,
        refinementActivity: context.refinementActivity,
        refinementError: context.refinementError,
      };
    case "generation_failed":
      return {
        phase: "generation_failed",
        intent,
        failure: session.execution.error,
        liveError: context.generationError,
      };
  }
}

export function useAiSession() {
  const queryClient = useQueryClient();
  const [stored, setStored] = useState<StoredAiSession | null>(
    readStoredAiSession,
  );
  const [composeError, setComposeError] = useState<unknown>(null);
  const [progress, setProgress] = useState<GenerationProgress | null>(null);
  const [generationError, setGenerationError] = useState<unknown>(null);
  const [statusChecks, setStatusChecks] = useState(0);
  const sessionId = stored?.sessionId ?? null;
  const activeSessionId = useRef(sessionId);
  const access = useMemo<AiSessionAccess | null>(
    () =>
      stored
        ? { sessionId: stored.sessionId, accessKey: stored.accessKey }
        : null,
    [stored],
  );

  const sessionQuery = useQuery({
    queryKey: aiSessionQueryKey(sessionId),
    queryFn: () =>
      access
        ? api.getAiSession(access)
        : Promise.reject(new ApiError("Create with AI session missing", 404)),
    enabled: access !== null,
    staleTime: Infinity,
    refetchOnMount: "always",
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const remember = useCallback((next: StoredAiSession | null) => {
    activeSessionId.current = next?.sessionId ?? null;
    if (next) {
      writeStoredAiSession(next);
    } else {
      clearStoredAiSession();
    }
    setStored(next);
  }, []);

  const cancelStream = useCallback(() => {
    useGenerationStore.getState().cancelActive();
  }, []);

  const forgetAttempt = useCallback(
    (finishedSessionId: string) => {
      const current = readStoredAiSession();
      if (current?.sessionId === finishedSessionId && current.attemptId) {
        remember({ ...current, attemptId: null });
      }
    },
    [remember],
  );

  const expire = useCallback(
    (error: unknown, expiredSessionId: string) => {
      queryClient.removeQueries({
        queryKey: aiSessionQueryKey(expiredSessionId),
      });
      if (activeSessionId.current !== expiredSessionId) {
        return;
      }
      remember(null);
      setComposeError(error);
    },
    [queryClient, remember],
  );

  const interpret = useMutation({
    mutationFn: (prompt: string) => api.createAiSession(prompt),
    onSuccess: (session, prompt) => {
      queryClient.setQueryData(
        aiSessionQueryKey(session.sessionId),
        reviewedState(session),
      );
      remember({
        sessionId: session.sessionId,
        accessKey: session.accessKey,
        prompt,
        playlistTitle: null,
        removedPositions: [],
        curatedResult: null,
      });
    },
    onError: setComposeError,
  });

  const clarify = useMutation({
    mutationFn: ({
      access: target,
      optionId,
    }: {
      access: AiSessionAccess;
      optionId: string;
    }) => api.answerAiClarification(target, optionId),
    onSuccess: (session) => {
      queryClient.setQueryData(
        aiSessionQueryKey(session.sessionId),
        reviewedState(session),
      );
    },
    onError: (error, { access: target }) => {
      if (isSessionNotFound(error)) {
        expire(error, target.sessionId);
        return;
      }
      if (needsSessionRefresh(error)) {
        void queryClient.invalidateQueries({
          queryKey: aiSessionQueryKey(target.sessionId),
        });
      }
    },
  });

  const generation = useMutation({
    mutationFn: (run: GenerationRun) =>
      api.generateAiPlaylist(run.access, {
        attemptId: run.attemptId,
        signal: run.signal,
        onProgress: (next) => {
          if (isCurrentGeneration(run.epoch)) {
            setProgress(next);
          }
        },
      }),
    onMutate: (run) => {
      setProgress(null);
      setGenerationError(null);
      setStatusChecks(0);
      queryClient.setQueryData<AiSessionState>(
        aiSessionQueryKey(run.access.sessionId),
        (current) =>
          current
            ? { ...current, execution: { status: "generating" } }
            : current,
      );
    },
    onSuccess: (result, run) => {
      useGenerationStore.getState().finish(run.epoch);
      forgetAttempt(run.access.sessionId);
      queryClient.setQueryData(
        aiSessionQueryKey(run.access.sessionId),
        generatedState(result),
      );
    },
    onError: (error, run) => {
      useGenerationStore.getState().finish(run.epoch);
      if (isCurrentGeneration(run.epoch) && isSessionNotFound(error)) {
        expire(error, run.access.sessionId);
        return;
      }
      if (isCurrentGeneration(run.epoch)) {
        setGenerationError(error);
      }
      void queryClient.invalidateQueries({
        queryKey: aiSessionQueryKey(run.access.sessionId),
      });
    },
  });

  const publication = useMutation({
    mutationFn: ({
      access: target,
      input,
    }: {
      access: AiSessionAccess;
      input: PublishAiPlaylistRequest;
    }) => publishAiPlaylist(target, input),
    onSuccess: (state, variables) => {
      queryClient.setQueryData(aiSessionQueryKey(state.sessionId), state);
      const destination = state.destination;
      if (
        variables.input.persistToLibrary &&
        destination?.status === "published" &&
        destination.savedToLibrary
      ) {
        void queryClient.invalidateQueries({ queryKey: ["playlists"] });
      }
    },
    onError: (error, { access: target }) => {
      if (isSessionNotFound(error)) {
        expire(error, target.sessionId);
        return;
      }
      if (needsSessionRefresh(error)) {
        void queryClient.invalidateQueries({
          queryKey: aiSessionQueryKey(target.sessionId),
        });
      }
    },
  });

  const refinementBusy = useRef(false);
  const [refinementSettlement, setRefinementSettlement] =
    useState<AiRefinementSettlement | null>(null);

  const handleRefinementError = useCallback(
    (error: unknown, id: string) => {
      if (isSessionNotFound(error)) {
        expire(error, id);
        return;
      }
      if (needsSessionRefresh(error)) {
        void queryClient.invalidateQueries({ queryKey: aiSessionQueryKey(id) });
      }
    },
    [expire, queryClient],
  );

  const refinement = useMutation({
    mutationFn: ({
      access: target,
      input,
      attemptId,
    }: {
      access: AiSessionAccess;
      input: CreateAiRefinementRequest;
      attemptId: string;
    }) => api.refineAiPlaylist(target, input, attemptId),
    onSuccess: (result) => {
      forgetAttempt(result.sessionId);
      queryClient.setQueryData<AiSessionState>(
        aiSessionQueryKey(result.sessionId),
        (current) =>
          current
            ? {
                ...current,
                expiresAt: result.expiresAt,
                refinement: result.refinement,
              }
            : current,
      );
    },
    onError: (error, { access: target }) =>
      handleRefinementError(error, target.sessionId),
    onSettled: () => {
      refinementBusy.current = false;
    },
  });

  const settlement = useMutation({
    mutationFn: ({
      access: target,
      refinementId,
      action,
    }: {
      access: AiSessionAccess;
      refinementId: string;
      action: AiRefinementSettlement;
    }) =>
      action === "applied"
        ? api.applyAiRefinement(target, refinementId)
        : api.dismissAiRefinement(target, refinementId),
    onSuccess: (state, { action }) => {
      queryClient.setQueryData(aiSessionQueryKey(state.sessionId), state);
      setRefinementSettlement(action);
    },
    onError: (error, { access: target }) =>
      handleRefinementError(error, target.sessionId),
    onSettled: () => {
      refinementBusy.current = false;
    },
  });

  const session = sessionQuery.data ?? null;
  const generatedTracks =
    session?.execution?.status === "generated"
      ? session.execution.playlist.tracks
      : null;
  const [editedCuration, setEditedCuration] = useState<{
    sessionId: string;
    curation: TrackCuration;
  } | null>(null);
  const storedPositions = stored?.removedPositions;
  const storedResult = stored?.curatedResult;
  const curation = useMemo<TrackCuration>(() => {
    if (!generatedTracks) {
      return UNCURATED;
    }
    if (editedCuration?.sessionId === sessionId) {
      return bindCuration(generatedTracks, editedCuration.curation);
    }
    return storedPositions &&
      storedResult === resultFingerprint(generatedTracks)
      ? curationAt(generatedTracks, storedPositions)
      : UNCURATED;
  }, [editedCuration, generatedTracks, sessionId, storedPositions, storedResult]);
  const isStreaming = generation.isPending;
  const isWaitingForGeneration =
    (session?.execution?.status === "generating" && !isStreaming) ||
    (session?.destination?.status === "publishing" && !publication.isPending);

  useEffect(() => {
    if (sessionId && sessionQuery.error && isSessionNotFound(sessionQuery.error)) {
      expire(sessionQuery.error, sessionId);
    }
  }, [expire, sessionId, sessionQuery.error]);

  useEffect(() => {
    if (!generatedTracks || !stored) {
      return;
    }
    setEditedCuration((current) =>
      current?.sessionId === stored.sessionId && current.curation === curation
        ? current
        : { sessionId: stored.sessionId, curation },
    );
    const positions = removedPositions(curation);
    const fingerprint = resultFingerprint(generatedTracks);
    const isStored =
      stored.curatedResult === fingerprint &&
      positions.length === stored.removedPositions.length &&
      positions.every(
        (position, index) => position === stored.removedPositions[index],
      );
    if (!isStored) {
      remember({
        ...stored,
        removedPositions: positions,
        curatedResult: fingerprint,
      });
    }
  }, [curation, generatedTracks, remember, stored]);

  const { refetch } = sessionQuery;
  useEffect(() => {
    if (!isWaitingForGeneration || statusChecks >= MAX_STATUS_CHECKS) {
      return;
    }
    const timer = window.setTimeout(() => {
      void refetch().finally(() => setStatusChecks((count) => count + 1));
    }, STATUS_CHECK_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [isWaitingForGeneration, refetch, statusChecks]);

  function flowState(): AiFlowState {
    if (interpret.isPending) {
      return { phase: "interpreting" };
    }
    if (!sessionId) {
      return {
        phase: "composing",
        error: composeError,
        restoreFailed: false,
        isRestoring: false,
      };
    }
    if (!session) {
      if (sessionQuery.isError) {
        return {
          phase: "composing",
          error: sessionQuery.error,
          restoreFailed: !isSessionNotFound(sessionQuery.error),
          isRestoring: sessionQuery.isFetching,
        };
      }
      return { phase: "restoring" };
    }
    return sessionFlowState(session, {
      isAnswering: clarify.isPending,
      answerError: clarify.error,
      progress,
      isStreaming,
      statusChecks,
      generationError,
      isPublishing: publication.isPending,
      publishError: publication.isPending ? null : publication.error,
      refinementActivity: refinementActivity(),
      refinementError: refinement.error ?? settlement.error,
    });
  }

  function refinementActivity(): AiRefinementActivity | null {
    if (refinement.isPending) {
      return "refining";
    }
    if (!settlement.isPending) {
      return null;
    }
    return settlement.variables.action === "applied"
      ? "applying"
      : "dismissing";
  }

  function clearGeneration() {
    if (generation.isPending) {
      cancelStream();
    }
    void cancelAiAttempt(stored);
    generation.reset();
    publication.reset();
    refinement.reset();
    settlement.reset();
    refinementBusy.current = false;
    setRefinementSettlement(null);
    setProgress(null);
    setGenerationError(null);
    setStatusChecks(0);
  }

  function submit(prompt: string) {
    if (interpret.isPending) {
      return;
    }
    clearGeneration();
    clarify.reset();
    setComposeError(null);
    remember(null);
    interpret.mutate(prompt);
  }

  function choose(optionId: string) {
    if (clarify.isPending || !access) {
      return;
    }
    clarify.mutate({ access, optionId });
  }

  function generate() {
    if (generation.isPending || !access || !stored) {
      return;
    }
    const { epoch, signal } = useGenerationStore.getState().start();
    const attemptId = crypto.randomUUID();
    remember({ ...stored, attemptId });
    generation.mutate({ access, epoch, signal, attemptId });
  }

  function checkStatus() {
    setStatusChecks(0);
    void refetch();
  }

  function retryRestore() {
    if (!access || sessionQuery.isFetching) {
      return;
    }
    void refetch();
  }

  function publish(input: PublishAiPlaylistRequest) {
    if (publication.isPending || !access) {
      return;
    }
    const trackSelection = generatedTracks
      ? trackSelectionOf(generatedTracks, curation)
      : undefined;
    publication.mutate({ access, input: { ...input, trackSelection } });
  }

  function refine(input: CreateAiRefinementRequest) {
    if (refinementBusy.current || !access || !stored || session?.refinement) {
      return;
    }
    refinementBusy.current = true;
    refinement.reset();
    settlement.reset();
    setRefinementSettlement(null);
    const attemptId = crypto.randomUUID();
    remember({ ...stored, attemptId });
    refinement.mutate({ access, input, attemptId });
  }

  function settleRefinement(action: AiRefinementSettlement) {
    const refinementId = session?.refinement?.id;
    if (refinementBusy.current || !access || !refinementId) {
      return;
    }
    refinementBusy.current = true;
    refinement.reset();
    settlement.reset();
    setRefinementSettlement(null);
    settlement.mutate({ access, refinementId, action });
  }

  function clearRefinementError() {
    refinement.reset();
    settlement.reset();
  }

  async function prepareTransfer(name: string): Promise<PlaylistTransferDto> {
    if (!access) {
      throw new ApiError("Create with AI session missing", 404);
    }
    try {
      const trackSelection = generatedTracks
        ? trackSelectionOf(generatedTracks, curation)
        : undefined;
      const state = await api.transferAiPlaylist(access, {
        name,
        trackSelection,
      });
      queryClient.setQueryData(aiSessionQueryKey(access.sessionId), state);
      if (state.destination?.status !== "transfer_prepared") {
        throw new ApiError("Invalid Create with AI response", 502);
      }
      return state.destination.transfer;
    } catch (error) {
      if (isSessionNotFound(error)) {
        expire(error, access.sessionId);
      } else if (needsSessionRefresh(error)) {
        void queryClient.invalidateQueries({
          queryKey: aiSessionQueryKey(access.sessionId),
        });
      }
      throw error;
    }
  }

  const destination = session?.destination ?? null;
  const publishedCuration =
    generatedTracks &&
    (destination?.status === "published" ||
      destination?.status === "publish_incomplete")
      ? curationKeeping(generatedTracks, destination.positions)
      : null;

  function setCuration(next: TrackCuration) {
    if (stored && next !== curation) {
      setEditedCuration({ sessionId: stored.sessionId, curation: next });
    }
  }

  function renamePlaylist(playlistTitle: string | null) {
    if (stored) {
      remember({ ...stored, playlistTitle });
    }
  }

  function reset() {
    clearGeneration();
    interpret.reset();
    clarify.reset();
    setComposeError(null);
    if (sessionId) {
      queryClient.removeQueries({ queryKey: aiSessionQueryKey(sessionId) });
    }
    remember(null);
  }

  return {
    flow: flowState(),
    submittedPrompt: stored?.prompt ?? "",
    playlistTitle:
      publishedCuration !== null && session?.execution?.status === "generated"
        ? session.execution.playlist.name
        : (stored?.playlistTitle ?? null),
    renamePlaylist,
    curation: publishedCuration ?? curation,
    savedWithAnotherSelection:
      publishedCuration !== null &&
      curationKey(publishedCuration) !== curationKey(curation),
    setCuration,
    submit,
    choose,
    generate,
    publish,
    prepareTransfer,
    refine,
    applyRefinement: () => settleRefinement("applied"),
    dismissRefinement: () => settleRefinement("dismissed"),
    refinementSettlement,
    clearRefinementError,
    checkStatus,
    retryRestore,
    reset,
  };
}
