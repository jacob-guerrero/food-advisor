import { useEffect, useRef } from "react";

type Props = { onCode: (code: string) => void; onError: () => void };

/** Cámara en vivo. Solo funciona en HTTPS o localhost. */
export function LiveScanner({ onCode, onError }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const callbacks = useRef({ onCode, onError });
  callbacks.current = { onCode, onError };

  useEffect(() => {
    let stopped = false;
    let stop = () => {};
    async function start() {
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      if (stopped || !video.current) return;
      const controls = await new BrowserMultiFormatReader().decodeFromConstraints(
        { video: { facingMode: "environment" } },
        video.current,
        (result) => {
          if (!result || stopped) return;
          stopped = true;
          stop();
          callbacks.current.onCode(result.getText());
        },
      );
      stop = () => controls.stop();
      // Si se cerró mientras abría la cámara, hay que apagarla igual.
      if (stopped) stop();
    }
    start().catch(() => callbacks.current.onError());
    return () => {
      stopped = true;
      stop();
    };
  }, []);

  return <video ref={video} className="camera" muted playsInline />;
}
