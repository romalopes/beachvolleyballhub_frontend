import { useEffect, useState } from "react";
import { Link2, Share2 } from "lucide-react";
import { api } from "../../api";

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  sessionId: number;
  sessionName: string;
  currentShareUrl?: string | null;
  onShareLinkGenerated?: (url: string) => void;
}

/**
 * Assessment share modal.
 *
 * Uses scoped CSS classes on semantic tokens (`App.css` `.share-modal`) so it
 * adapts to Day/Night. Previously it used hardcoded `bg-white` / `text-gray-*`
 * / `bg-red-50` utility names and rendered a light island inside Night, and it
 * had no Escape handling — a keyboard user could close every other modal with
 * Escape except this one.
 */
export function ShareModal(props: ShareModalProps) {
  const [shareUrl, setShareUrl] = useState(props.currentShareUrl || "");
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!props.isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [props.isOpen, props]);

  const handleGenerate = async () => {
    setIsGenerating(true);
    setError(null);
    try {
      const response = await api.regenerateAssessmentSessionShareLink(props.sessionId);
      const newUrl = response.share_url;
      setShareUrl(newUrl);
      props.onShareLinkGenerated?.(newUrl);
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate share link");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy to clipboard");
    }
  };

  const handleWhatsAppShare = () => {
    if (!shareUrl) return;
    const message = encodeURIComponent(`Check out this assessment session: ${props.sessionName}`);
    const whatsappUrl = `https://wa.me/?text=${message}%20${encodeURIComponent(shareUrl)}`;
    window.open(whatsappUrl, "_blank", "noopener,noreferrer");
  };

  if (!props.isOpen) return null;

  return (
    <div className="share-modal" role="dialog" aria-modal="true" aria-labelledby="share-modal-title">
      <div className="share-modal__inner">
        <div className="share-modal__overlay" onClick={props.onClose} aria-hidden="true" />
        <div className="share-modal__card">
          <div className="share-modal__header">
            <h2 id="share-modal-title" className="share-modal__title">
              Share &quot;{props.sessionName}&quot;
            </h2>
            <button type="button" onClick={props.onClose} className="share-modal__close" aria-label="Close">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="share-modal__body">
            {shareUrl ? renderShareContent() : renderGenerateForm()}
            {error && (
              <div className="share-modal__error" role="alert">
                {error}
              </div>
            )}
            <div className="share-modal__note">
              This session is <strong>unlisted</strong>. Anyone with the link can view it
              without logging in. The link can be regenerated at any time, which will
              invalidate the previous link.
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  function renderGenerateForm() {
    return (
      <div className="text-center py-8">
        <Link2 className="share-modal__empty-icon" aria-hidden="true" />
        <p className="share-modal__empty-title">No share link yet</p>
        <p className="share-modal__empty-sub">
          Generate a share link to allow anyone with the link to view this unlisted session.
        </p>
        <button
          type="button"
          onClick={handleGenerate}
          disabled={isGenerating}
          className="share-modal__button share-modal__generate"
        >
          {isGenerating ? "Generating..." : "Generate Share Link"}
        </button>
      </div>
    );
  }

  function renderShareContent() {
    return (
      <>
        <div>
          <label className="share-modal__label">Share Link</label>
          <div className="share-modal__row">
            <input
              type="text"
              value={shareUrl}
              readOnly
              className="share-modal__input"
              aria-label="Share link"
            />
            <button
              type="button"
              onClick={handleCopy}
              className={copied ? "share-modal__button share-modal__button--success" : "share-modal__button"}
            >
              {copied ? "Copied!" : "Copy"}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={handleWhatsAppShare}
          className="share-modal__button share-modal__button--whatsapp"
        >
          <Share2 className="w-5 h-5" aria-hidden="true" />
          Share via WhatsApp
        </button>
      </>
    );
  }
}