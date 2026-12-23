import { useEffect, useRef, useState } from "react";
import { t } from "../lib/language";
import { Modal } from "./presentation";

const prefix = "uzta:pickup:";
const reservationId = (value?: string) =>
  value?.startsWith(prefix) ? value.slice(prefix.length) || null : null;

export function ReservationScanner({
  close,
  onRead,
  onPhoto,
}: {
  close: () => void;
  onRead: (id: string) => void;
  onPhoto: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const reader = useRef(onRead);
  reader.current = onRead;
  const [cameraError, setCameraError] = useState(false);
  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    const stop = () => {
      stopped = true;
      window.clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (stopped || !video.current) {
          stop();
          return;
        }
        const preview = video.current;
        preview.srcObject = stream;
        await preview.play();
        const { default: decode } = await import("jsqr");
        if (stopped) return;
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) throw Error("No canvas context");
        timer = window.setInterval(() => {
          if (
            preview.readyState < 2 ||
            !preview.videoWidth ||
            !preview.videoHeight
          )
            return;
          const scale = Math.min(
            1,
            900 / Math.max(preview.videoWidth, preview.videoHeight),
          );
          canvas.width = Math.round(preview.videoWidth * scale);
          canvas.height = Math.round(preview.videoHeight * scale);
          context.drawImage(preview, 0, 0, canvas.width, canvas.height);
          const pixels = context.getImageData(
            0,
            0,
            canvas.width,
            canvas.height,
          );
          const id = reservationId(
            decode(pixels.data, pixels.width, pixels.height)?.data,
          );
          if (id) {
            stop();
            reader.current(id);
          }
        }, 200);
      } catch {
        if (!stopped) setCameraError(true);
        stop();
      }
    }
    void start();
    return stop;
  }, []);
  return (
    <Modal title={t("Escanear QR de reserva")} close={close}>
      <video
        ref={video}
        playsInline
        muted
        className="pickup-scanner-video"
        hidden={cameraError}
      />
      <p role={cameraError ? "alert" : undefined}>
        {t(
          cameraError
            ? "No se pudo abrir la cámara."
            : "Enfoca el QR del comprador. La lectura es automática.",
        )}
      </p>
      <button className="text-button" type="button" onClick={onPhoto}>
        {t("Usar una foto del QR")}
      </button>
    </Modal>
  );
}

export function ReservationQr({ id }: { id: string }) {
  const [image, setImage] = useState<{ id: string; url: string }>();
  useEffect(() => {
    let active = true;
    void import("qrcode")
      .then(({ toDataURL }) =>
        toDataURL(prefix + id, {
          width: 240,
          margin: 4,
          errorCorrectionLevel: "H",
        }),
      )
      .then((url) => {
        if (active) setImage({ id, url });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id]);
  return image?.id === id ? (
    <div className="reservation-qr">
      <img
        width={240}
        height={240}
        src={image.url}
        alt={t("QR de la reserva")}
      />
    </div>
  ) : null;
}

export async function readReservationQr(file: File) {
  const [bitmap, { default: decode }] = await Promise.all([
    createImageBitmap(file),
    import("jsqr"),
  ]);
  try {
    const ratio = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const value = decode(pixels.data, pixels.width, pixels.height)?.data;
    return reservationId(value);
  } finally {
    bitmap.close();
  }
}
