import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { ProfilePhoto } from "../../api";
import EmptyState from "../EmptyState";
import { AuthorizedImage } from "./AuthorizedImage";

export function PhotoGallery({ photos }: { photos: ProfilePhoto[] }) {
  const [selected, setSelected] = useState<ProfilePhoto | null>(null);
  useEffect(() => {
    if (!selected) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setSelected(null); };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [selected]);

  if (!photos.length) return <EmptyState title="No public photos" description="Only photos explicitly marked public appear in this gallery." />;
  return <>
    <div className="public-photo-grid">
      {photos.map((photo, index) => <button type="button" key={photo.id} className="public-photo-grid__item"
        onClick={() => setSelected(photo)} aria-label={`Open ${photo.caption || `profile photo ${index + 1}`}`}>
        <AuthorizedImage path={photo.image_path} alt={photo.caption || `Profile photo ${index + 1}`}
          fallback={<span>Photo unavailable</span>} />
        {photo.caption && <span>{photo.caption}</span>}
      </button>)}
    </div>
    {selected && <div className="profile-lightbox" role="dialog" aria-modal="true"
      aria-label={selected.caption || "Profile photo"} onClick={() => setSelected(null)}>
      <div className="profile-lightbox__content" onClick={(event) => event.stopPropagation()}>
        <button type="button" autoFocus className="profile-lightbox__close" onClick={() => setSelected(null)} aria-label="Close photo">
          <X size={24} />
        </button>
        <AuthorizedImage path={selected.image_path} alt={selected.caption || "Profile photo"} />
        {selected.caption && <p>{selected.caption}</p>}
        {selected.taken_on && <time>{selected.taken_on}</time>}
      </div>
    </div>}
  </>;
}
