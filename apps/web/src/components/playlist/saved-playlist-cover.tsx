import { useState } from "react";
import { PlaylistCoverFallback } from "@/components/playlist/playlist-cover-fallback";
import { playlistCoverUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

export function SavedPlaylistCover({
  id,
  hasCover,
  className,
  onUnavailable,
}: Readonly<{
  id: string;
  hasCover: boolean;
  className?: string;
  onUnavailable?: () => void;
}>) {
  const [failed, setFailed] = useState(false);

  if (!hasCover || failed) {
    return <PlaylistCoverFallback id={id} className={className} />;
  }

  return (
    <img
      // No crossOrigin: this stays a no-cors request so the host-only
      // SameSite=Lax session cookie is sent to the API origin.
      src={playlistCoverUrl(id)}
      alt=""
      loading="lazy"
      onError={() => {
        setFailed(true);
        onUnavailable?.();
      }}
      className={cn("size-14 shrink-0 rounded-art object-cover", className)}
    />
  );
}
