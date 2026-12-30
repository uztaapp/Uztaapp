import { renewSignedPhoto } from "../lib/cloud-photos";
import { t, useLanguage } from "../lib/language";
import {
  useRef,
  useState,
  useEffect,
  useLayoutEffect,
  useId,
  type ReactNode,
  type CSSProperties,
} from "react";
import { Sprout, Apple, Flower2, Milk, UserRound, Store } from "lucide-react";
import { useDemoAssets } from "../demo/demo-assets";
export function LoadingPhoto({
  className = "",
  src,
  style,
  onLoad,
  onError,
  ...props
}: React.ImgHTMLAttributes<HTMLImageElement>) {
  const ref = useRef<HTMLImageElement>(null);
  const [loadedSource, setLoadedSource] = useState<string>();
  const loaded = loadedSource === src;
  useLayoutEffect(() => {
    if (ref.current?.complete && ref.current.naturalWidth > 0)
      setLoadedSource(src);
  }, [src]);
  return (
    <span
      className={`photo uploaded-photo ${loaded ? "" : "photo-skeleton"} ${className}`}
      style={style}
    >
      <img
        {...props}
        ref={ref}
        src={src}
        className="photo-image"
        style={{ opacity: loaded ? 1 : 0 }}
        decoding="async"
        onLoad={(event) => {
          setLoadedSource(src);
          onLoad?.(event);
        }}
        onError={(event) => {
          setLoadedSource(undefined);
          onError?.(event);
        }}
      />
    </span>
  );
}
function RecoveringPhoto({
  src,
  fallback,
  ...props
}: React.ImgHTMLAttributes<HTMLImageElement> & {
  src: string;
  fallback: ReactNode;
}) {
  const attempted = useRef(false);
  const [replacement, setReplacement] = useState<string | null>();
  if (replacement === null) return fallback;
  return (
    <LoadingPhoto
      {...props}
      key={replacement ?? src}
      src={replacement ?? src}
      onError={() => {
        if (replacement) {
          setReplacement(null);
        } else if (src.startsWith("/")) {
          setReplacement(null);
        } else if (!attempted.current) {
          attempted.current = true;
          void renewSignedPhoto(src).then((url) => setReplacement(url ?? null));
        }
      }}
    />
  );
}
export function Photo({
  crop,
  className = "",
  label,
  src,
  priority = false,
}: {
  crop: number[];
  className?: string;
  label: string;
  src?: string | null;
  priority?: boolean;
}) {
  useLanguage();
  const demoAssets = useDemoAssets();
  const [x, y, width, height] = crop;
  const Illustration = /manzana/i.test(label)
    ? Apple
    : /miel/i.test(label)
      ? Flower2
      : /queso/i.test(label)
        ? Milk
        : /avatar|productor/i.test(label)
          ? UserRound
          : /tienda|caserío/i.test(label)
            ? Store
            : Sprout;
  const placeholder = (showName: boolean) => (
    <div
      role="img"
      aria-label={t("Sin foto: {name}", { name: label })}
      className={`photo photo-placeholder ${className}`}
    >
      <Illustration aria-hidden="true" strokeWidth={1.25} />
      {showName && label && (
        <span className="photo-placeholder-name" aria-hidden="true">
          {label}
        </span>
      )}
    </div>
  );
  if (src)
    return (
      <RecoveringPhoto
        key={src}
        src={src}
        alt={label}
        className={className}
        fallback={placeholder(true)}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
      />
    );
  if (width <= 0 || height <= 0) {
    if (demoAssets?.active) {
      const photoSrc = demoAssets.photoForLabel?.(label);
      if (photoSrc) {
        return (
          <span className={`photo uploaded-photo ${className}`}>
            <img
              src={photoSrc}
              alt={label}
              className="photo-image"
              loading={priority ? "eager" : "lazy"}
              decoding="async"
            />
          </span>
        );
      }
      const iconSrc = demoAssets.iconForLabel(label);
      if (iconSrc) {
        return (
          <div className={`photo photo-demo-icon-wrap ${className}`}>
            <img
              src={iconSrc}
              alt={label}
              className="photo-demo-icon"
              loading={priority ? "eager" : "lazy"}
              decoding="async"
            />
          </div>
        );
      }
    }
    return placeholder(false);
  }
  const style: CSSProperties = {
    backgroundImage: "url(/images/uzta-reference.png)",
    backgroundSize: `${(1536 / width) * 100}% ${(1024 / height) * 100}%`,
    backgroundPosition: `${(x / (1536 - width)) * 100}% ${(y / (1024 - height)) * 100}%`,
  };
  return (
    <div
      role="img"
      aria-label={label}
      className={`photo ${className}`}
      style={style}
    />
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  useLanguage();
  const ref = useRef<HTMLElement>(null);
  const titleId = useId();
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current
      ?.querySelector<HTMLElement>("input,select,textarea,button,a[href]")
      ?.focus();
    return () => previous?.focus();
  }, []);
  return (
    <div className="modal-backdrop">
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="notice"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            closeRef.current();
          }
          if (event.key === "Tab") {
            const nodes = Array.from(
              ref.current?.querySelectorAll<HTMLElement>(
                "button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled)",
              ) ?? [],
            );
            const first = nodes[0],
              last = nodes.at(-1);
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <div className="modal-heading">
          <h2 id={titleId}>{t(title)}</h2>
          <button aria-label={t("Cerrar diálogo")} onClick={close}>
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
