import React, { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

interface DirectorFrameHeroProps {
  /** Path to transparent logo fallback in /public */
  logoSrc?: string;
  /** Path to splash intro video in /public */
  videoSrc?: string;
  onEnterStudio?: () => void;
}

/**
 * Minimal Netflix-style auto-dismissing studio splash using the uploaded video
 * with real-time adaptive corner-pixel background removal onto pure #0A0A0A Noir.
 * Zero buttons, zero text clutter. Click / Esc / Enter / Space skips immediately.
 */
function playTudum(ctx: AudioContext | null) {
  if (!ctx || ctx.state === "suspended") return;
  try {
    const now = ctx.currentTime;
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(68, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.9);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.exponentialRampToValueAtTime(0.22, now + 0.08);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
    sub.connect(subGain).connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 1.1);
  } catch {
    // Ignore autoplay restrictions gracefully
  }
}

export const DirectorFrameHero: React.FC<DirectorFrameHeroProps> = ({
  logoSrc = "/logo-dark.png",
  videoSrc = "/splash-logo.mp4",
  onEnterStudio,
}) => {
  const [fadingOut, setFadingOut] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [muted, setMuted] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgSampleRef = useRef<[number, number, number] | null>(null);
  const doneRef = useRef(false);
  const fadingRef = useRef(false);

  const triggerFinish = () => {
    if (fadingRef.current || doneRef.current) return;
    fadingRef.current = true;
    setFadingOut(true);
    window.setTimeout(() => {
      if (doneRef.current) return;
      doneRef.current = true;
      onEnterStudio?.();
    }, 480);
  };

  useEffect(() => {
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) playTudum(new Ctx());
    } catch {
      // ignore audio failures
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        triggerFinish();
      }
    };
    window.addEventListener("keydown", onKey);

    // Safety cap so the user is never stuck waiting
    const safetyTimer = window.setTimeout(triggerFinish, 7200);

    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(safetyTimer);
    };
  }, []);

  useEffect(() => {
    if (videoFailed) {
      const fallbackTimer = window.setTimeout(triggerFinish, 2100);
      return () => window.clearTimeout(fallbackTimer);
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    let rafId = 0;
    let active = true;

    const processFrame = () => {
      if (!active) return;
      if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        // Keep processing canvas capped for silky 60fps alpha keying
        const targetW = Math.min(960, video.videoWidth);
        const targetH = Math.round((video.videoHeight / video.videoWidth) * targetW);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        ctx.drawImage(video, 0, 0, targetW, targetH);
        const imgData = ctx.getImageData(0, 0, targetW, targetH);
        const d = imgData.data;

        // Sample average background color from the 4 outer corners once
        if (!bgSampleRef.current) {
          const sample = (x: number, y: number): [number, number, number] => {
            const idx = (y * targetW + x) * 4;
            return [d[idx], d[idx + 1], d[idx + 2]];
          };
          const c1 = sample(4, 4);
          const c2 = sample(targetW - 5, 4);
          const c3 = sample(4, targetH - 5);
          const c4 = sample(targetW - 5, targetH - 5);
          bgSampleRef.current = [
            Math.round((c1[0] + c2[0] + c3[0] + c4[0]) / 4),
            Math.round((c1[1] + c2[1] + c3[1] + c4[1]) / 4),
            Math.round((c1[2] + c2[2] + c3[2] + c4[2]) / 4),
          ];
        }

        const [br, bg, bb] = bgSampleRef.current;
        const low = 24;
        const high = 72;
        const span = high - low;

        for (let i = 0; i < d.length; i += 4) {
          const dr = d[i] - br;
          const dg = d[i + 1] - bg;
          const db = d[i + 2] - bb;
          const dist = Math.sqrt(dr * dr + dg * dg + db * db);
          if (dist <= low) {
            d[i + 3] = 0;
          } else if (dist < high) {
            d[i + 3] = Math.round(((dist - low) / span) * 255);
          }
        }

        ctx.putImageData(imgData, 0, 0);
      }

      if (!video.paused && !video.ended) {
        rafId = requestAnimationFrame(processFrame);
      }
    };

    const onPlay = () => {
      rafId = requestAnimationFrame(processFrame);
    };
    const onEnded = () => {
      triggerFinish();
    };
    const onError = () => {
      setVideoFailed(true);
    };

    video.addEventListener("play", onPlay);
    video.addEventListener("ended", onEnded);
    video.addEventListener("error", onError);

    void video.play().catch(() => {
      setVideoFailed(true);
    });

    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      video.pause();
      video.removeEventListener("play", onPlay);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("error", onError);
    };
  }, [videoFailed]);

  return (
    <div
      onClick={triggerFinish}
      role="presentation"
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-[#0A0A0A] transition-opacity duration-500 ease-out cursor-pointer ${
        fadingOut ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      {!videoFailed ? (
        <div className="relative flex items-center justify-center w-full max-w-3xl px-6">
          {/* Hidden source video decoded offscreen for adaptive corner-key background removal */}
          <video
            ref={videoRef}
            src={videoSrc}
            muted={muted}
            playsInline
            preload="auto"
            className="hidden"
          />
          <canvas
            ref={canvasRef}
            className="w-full max-h-[68vh] object-contain"
            style={{
              WebkitMaskImage:
                "radial-gradient(ellipse 88% 84% at center, black 72%, transparent 100%)",
              maskImage:
                "radial-gradient(ellipse 88% 84% at center, black 72%, transparent 100%)",
            }}
          />
        </div>
      ) : (
        <img
          src={logoSrc}
          alt="Dr.Screenplay"
          className="h-28 w-auto select-none object-contain sm:h-36"
        />
      )}

      {!videoFailed && (
        <button
          type="button"
          aria-label={muted ? "Unmute intro" : "Mute intro"}
          onClick={(e) => {
            e.stopPropagation();
            const next = !muted;
            setMuted(next);
            if (videoRef.current) videoRef.current.muted = next;
          }}
          className="fixed bottom-5 right-5 rounded-full border border-[#2C2C2E] bg-[#161618]/80 p-2 text-[#A1A1AA] transition hover:border-[#FDB833] hover:text-[#FDB833]"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      )}
    </div>
  );
};
