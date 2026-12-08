import type { VideoReference } from "../../api";
import EmptyState from "../EmptyState";
import VideoPlayer from "../video/VideoPlayer";

export function VideoGallery({ videos }: { videos: VideoReference[] }) {
  if (!videos.length) return <EmptyState title="No public videos" description="Only published videos explicitly shared in this profile appear here." />;
  return <div className="public-video-gallery">
    {videos.map((reference) => <VideoPlayer key={reference.id} reference={reference} />)}
  </div>;
}
