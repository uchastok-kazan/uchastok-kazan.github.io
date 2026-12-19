import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

interface PhotoGalleryProps {
  photos: { src: string; caption: string }[];
  statusLabel: string;
  statusKey: 'available' | 'reserved' | 'sold';
}

export function PhotoGallery({ photos, statusLabel, statusKey }: PhotoGalleryProps) {
  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    setIndex(0);
  }, [photos]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight') setIndex((i) => (i + 1) % photos.length);
      if (e.key === 'ArrowLeft') setIndex((i) => (i - 1 + photos.length) % photos.length);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [lightboxOpen, photos.length]);

  const current = photos[index] ?? photos[0];
  if (!current) return null;

  const prev = () => setIndex((i) => (i - 1 + photos.length) % photos.length);
  const next = () => setIndex((i) => (i + 1) % photos.length);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || photos.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const dx = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(dx) > 45) {
      if (dx < 0) next();
      else prev();
    }
  };

  return (
    <div className="gallery">
      <div className="gallery-main">
        <img
          src={current.src}
          alt={current.caption}
          onClick={() => setLightboxOpen(true)}
        />
        {statusLabel?.trim() ? (
          <span className="status-badge">
            <span className={`status-dot ${statusKey}`} />
            {statusLabel}
          </span>
        ) : null}

        {photos.length > 1 && (
          <>
            <button
              type="button"
              className="gallery-nav prev"
              onClick={prev}
              aria-label="Предыдущее фото"
            >
              <ChevronLeft size={18} strokeWidth={2} />
            </button>
            <button
              type="button"
              className="gallery-nav next"
              onClick={next}
              aria-label="Следующее фото"
            >
              <ChevronRight size={18} strokeWidth={2} />
            </button>
            <span className="gallery-counter tabular">
              {index + 1} / {photos.length}
            </span>
          </>
        )}
      </div>

      {photos.length > 1 && (
        <div className="gallery-thumbs" role="list" aria-label="Миниатюры фотографий">
          {photos.map((p, idx) => (
            <button
              key={p.src}
              type="button"
              className={`gallery-thumb ${idx === index ? 'active' : ''}`}
              onClick={() => setIndex(idx)}
              aria-label={`Фото ${idx + 1}: ${p.caption}`}
            >
              <img src={p.src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}

      {lightboxOpen &&
        createPortal(
          <div
            className="lightbox"
            role="dialog"
            aria-modal="true"
            aria-label="Просмотр фотографии"
            onClick={() => setLightboxOpen(false)}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {photos.length > 1 && (
              <span className="lightbox-counter tabular">
                {index + 1} / {photos.length}
              </span>
            )}
            <button
              type="button"
              className="lightbox-close"
              onClick={() => setLightboxOpen(false)}
              aria-label="Закрыть просмотр"
            >
              <X size={22} strokeWidth={2} />
            </button>
            <img
              src={current.src}
              alt={current.caption}
              onClick={(e) => e.stopPropagation()}
            />
            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  className="gallery-nav prev"
                  onClick={(e) => {
                    e.stopPropagation();
                    prev();
                  }}
                  aria-label="Предыдущее фото"
                >
                  <ChevronLeft size={20} strokeWidth={2} />
                </button>
                <button
                  type="button"
                  className="gallery-nav next"
                  onClick={(e) => {
                    e.stopPropagation();
                    next();
                  }}
                  aria-label="Следующее фото"
                >
                  <ChevronRight size={20} strokeWidth={2} />
                </button>
              </>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
