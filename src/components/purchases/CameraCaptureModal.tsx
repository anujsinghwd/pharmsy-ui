import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, RotateCcw, ScanLine, SwitchCamera, Upload, X } from 'lucide-react';
import { AppLoader } from '../common/AppLoader';

interface CameraCaptureModalProps {
  onClose: () => void;
  onCaptureAndScan: (file: File) => void;
  onFallbackToFilePicker: () => void;
}

export function CameraCaptureModal({
  onClose,
  onCaptureAndScan,
  onFallbackToFilePicker,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [starting, setStarting] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopStream();
      setStarting(true);
      setCameraError(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStarting(false);
        setCameraError(
          'Live camera is not available in this browser (requires HTTPS or localhost). Use Upload Photo instead.',
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        if (navigator.mediaDevices.enumerateDevices) {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === 'videoinput');
          setCanSwitchCamera(videoInputs.length > 1);
        }
      } catch (err) {
        const message =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access in your browser settings or upload a photo.'
            : err instanceof DOMException && err.name === 'NotFoundError'
              ? 'No camera device was detected on this device. Upload a bill photo or PDF instead.'
              : 'Unable to start the camera. You can upload a photo instead.';
        setCameraError(message);
      } finally {
        setStarting(false);
      }
    },
    [stopStream],
  );

  useEffect(() => {
    void startCamera(facingMode);
    return () => {
      stopStream();
    };
  }, [facingMode, startCamera, stopStream]);

  useEffect(() => {
    return () => {
      if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    };
  }, [capturedUrl]);

  function handleCapture() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.videoWidth === 0 || video.videoHeight === 0) {
      return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const stamp = new Date()
          .toISOString()
          .replace(/[:.]/g, '-')
          .slice(0, 19);
        const file = new File([blob], `bill-scan-${stamp}.jpg`, {
          type: 'image/jpeg',
        });
        if (capturedUrl) URL.revokeObjectURL(capturedUrl);
        setCapturedUrl(URL.createObjectURL(blob));
        setCapturedFile(file);
        stopStream();
      },
      'image/jpeg',
      0.92,
    );
  }

  function handleRetake() {
    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedUrl(null);
    setCapturedFile(null);
    void startCamera(facingMode);
  }

  function handleClose() {
    stopStream();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-stretch justify-center bg-slate-950/75 lg:backdrop-blur-[4px] p-0 sm:items-center sm:p-4">
      <div className="flex h-full w-full flex-col overflow-hidden bg-slate-950 text-white sm:h-auto sm:max-h-[92dvh] sm:max-w-3xl sm:rounded-2xl sm:border sm:border-slate-800 sm:shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5 sm:py-3.5">
          <div className="min-w-0">
            <h3 className="inline-flex items-center gap-2 text-sm sm:text-base font-bold">
              <Camera className="h-4 w-4 text-teal-400" />
              Capture Supplier Bill
            </h3>
            <p className="text-[11px] text-slate-400">
              Keep the bill flat, bright, and fully inside the frame for best OCR accuracy.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close camera"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-slate-200 hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative flex flex-1 min-h-[280px] items-center justify-center overflow-hidden bg-black">
          <canvas ref={canvasRef} className="hidden" />

          {capturedUrl ? (
            <img
              src={capturedUrl}
              alt="Captured supplier bill"
              className="max-h-full max-w-full object-contain"
            />
          ) : cameraError ? (
            <div className="max-w-sm px-6 text-center space-y-3">
              <p className="text-xs text-rose-300">{cameraError}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopStream();
                    onClose();
                    onFallbackToFilePicker();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Photo Instead
                </button>
              </div>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-contain sm:max-h-[65dvh]"
              />
              {!starting && (
                <div className="pointer-events-none absolute inset-5 sm:inset-8 rounded-xl border-2 border-dashed border-teal-400/70" />
              )}
              {starting && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/70">
                  <AppLoader label="Opening camera..." />
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-800 bg-slate-950 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-3.5">
          {capturedFile ? (
            <>
              <button
                type="button"
                onClick={handleRetake}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-100 hover:bg-slate-800"
              >
                <RotateCcw className="h-4 w-4" />
                Retake
              </button>
              <button
                type="button"
                onClick={() => {
                  stopStream();
                  onCaptureAndScan(capturedFile);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-teal-700"
              >
                <ScanLine className="h-4 w-4" />
                Use Photo &amp; Scan
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                {canSwitchCamera && (
                  <button
                    type="button"
                    disabled={starting}
                    onClick={() =>
                      setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                  >
                    <SwitchCamera className="h-4 w-4" />
                    Flip
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={starting || Boolean(cameraError)}
                onClick={handleCapture}
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-bold text-slate-900 shadow-lg hover:bg-slate-100 disabled:opacity-40"
              >
                <Camera className="h-4 w-4 text-teal-700" />
                Capture
              </button>

              <button
                type="button"
                onClick={handleClose}
                className="rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
