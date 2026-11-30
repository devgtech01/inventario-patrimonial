"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import {
  Camera,
  CameraOff,
  Flashlight,
  FlashlightOff,
  Keyboard,
  Search,
  Volume2,
  VolumeX,
  AlertCircle,
  RefreshCw,
  ZoomIn,
  SwitchCamera,
} from "lucide-react";
import { sound } from "@/lib/audio";

interface BarcodeScannerProps {
  onScan: (decodedText: string) => void;
  isPaused?: boolean;
}

interface ZoomCapabilities {
  min: number;
  max: number;
  step: number;
}

export default function BarcodeScanner({ onScan, isPaused = false }: BarcodeScannerProps) {
  const scannerContainerId = "reader-container";
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [manualCode, setManualCode] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastScanned, setLastScanned] = useState<string | null>(null);
  const [availableCameras, setAvailableCameras] = useState<{ id: string; label: string }[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>("");
  const [showCameraMenu, setShowCameraMenu] = useState(false);

  // Zoom via WebRTC applyVideoConstraints
  const [zoomCapabilities, setZoomCapabilities] = useState<ZoomCapabilities | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);

  const supportedFormats = [
    Html5QrcodeSupportedFormats.CODE_128,
    Html5QrcodeSupportedFormats.CODE_39,
    Html5QrcodeSupportedFormats.EAN_13,
    Html5QrcodeSupportedFormats.EAN_8,
    Html5QrcodeSupportedFormats.UPC_A,
    Html5QrcodeSupportedFormats.UPC_E,
    Html5QrcodeSupportedFormats.ITF,
    Html5QrcodeSupportedFormats.QR_CODE,
  ];

  const handleScanSuccess = useCallback(
    (decodedText: string) => {
      const cleanCode = decodedText.trim();
      if (!cleanCode || isPaused) return;
      if (soundEnabled) sound.beepSuccess();
      setLastScanned(cleanCode);
      onScan(cleanCode);
    },
    [isPaused, soundEnabled, onScan]
  );

  const diagnoseCameraBlock = async (): Promise<string | null> => {
    if (typeof window === "undefined") return null;
    if (!window.isSecureContext) {
      return `O site não está em contexto seguro (HTTPS). Acesse via https://.`;
    }
    const ua = navigator.userAgent || "";
    if (/Instagram|FBAN|FBAV|Line\/|; wv\)/i.test(ua)) {
      return "Você está num navegador embutido (Instagram/Facebook). Abra direto no Chrome ou Safari.";
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      return "Este navegador não suporta acesso à câmera. Use Chrome (Android) ou Safari (iPhone) atualizados.";
    }
    const fp = (document as unknown as { featurePolicy?: { allowsFeature: (f: string) => boolean } }).featurePolicy;
    if (fp?.allowsFeature && !fp.allowsFeature("camera")) {
      return "A câmera está bloqueada pelo servidor (Permissions-Policy). Contate o suporte.";
    }
    try {
      const status = await navigator.permissions?.query({ name: "camera" as PermissionName });
      if (status?.state === "denied") {
        return "Câmera bloqueada pelo navegador. Toque no cadeado → Permissões → Câmera → Permitir e recarregue.";
      }
    } catch { /* Safari não suporta */ }
    return null;
  };

  /**
   * Detecta câmeras disponíveis e classifica telefoto vs. wide-angle.
   * Retorna a lista ordenada: câmeras wide primeiro, telefoto por último.
   */
  const fetchCameras = async (): Promise<{ id: string; label: string }[]> => {
    try {
      const devices = await Html5Qrcode.getCameras();
      if (!devices || devices.length === 0) return [];
      // Ordenar: wide / principal primeiro; telefoto (2x, 3x, tele) depois
      const labeled = devices.map((d) => ({
        id: d.id,
        label: d.label || `Câmera ${d.id.substring(0, 6)}`,
      }));
      labeled.sort((a, b) => {
        const isTelea = /2x|3x|telephoto|tele|zoom/i.test(a.label);
        const isTeleb = /2x|3x|telephoto|tele|zoom/i.test(b.label);
        return Number(isTelea) - Number(isTeleb);
      });
      return labeled;
    } catch {
      return [];
    }
  };

  /** Escolhe a câmera traseira padrão (wide-angle) a partir da lista */
  const pickDefaultCamera = (devices: { id: string; label: string }[]): string => {
    const rear = devices.find((d) =>
      /back|traseira|rear|environment/i.test(d.label) &&
      !/2x|3x|telephoto|tele|zoom/i.test(d.label)
    );
    return rear ? rear.id : devices[devices.length - 1].id;
  };

  /** Aplica zoom via WebRTC (funciona no Chrome Android ≥ 92) */
  const applyZoom = async (level: number) => {
    if (!scannerRef.current || !isScanning) return;
    try {
      await scannerRef.current.applyVideoConstraints({
        advanced: [{ zoom: level } as unknown as MediaTrackConstraintSet],
      });
      setZoomLevel(level);
    } catch (e) {
      console.warn("zoom não suportado:", e);
    }
  };

  const startScannerWithCamera = async (targetCameraId?: string) => {
    setErrorMsg(null);
    setShowCameraMenu(false);

    const blockReason = await diagnoseCameraBlock();
    if (blockReason) {
      setIsScanning(false);
      setErrorMsg(blockReason);
      return;
    }

    try {
      // Parar scanner anterior se ativo
      if (scannerRef.current && isScanning) {
        try { await scannerRef.current.stop(); } catch { /* ignore */ }
      }

      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode(scannerContainerId, {
          formatsToSupport: supportedFormats,
          verbose: false,
        });
      }

      const config = {
        fps: 15,
        qrbox: (w: number, h: number) => ({
          width: Math.floor(w * 0.85),
          height: Math.floor(Math.min(h * 0.45, 220)),
        }),
        aspectRatio: 1.333333,
      };

      // Obter câmeras se ainda não temos
      let cameras = availableCameras;
      if (cameras.length === 0) {
        cameras = await fetchCameras();
        if (cameras.length > 0) setAvailableCameras(cameras);
      }

      let cameraToUse: string | { facingMode: string };

      if (targetCameraId) {
        cameraToUse = targetCameraId;
        setSelectedCameraId(targetCameraId);
      } else if (selectedCameraId) {
        cameraToUse = selectedCameraId;
      } else if (cameras.length > 0) {
        const defaultId = pickDefaultCamera(cameras);
        cameraToUse = defaultId;
        setSelectedCameraId(defaultId);
      } else {
        cameraToUse = { facingMode: "environment" };
      }

      await scannerRef.current.start(
        cameraToUse,
        config,
        handleScanSuccess,
        () => {}
      );

      setIsScanning(true);
      setZoomLevel(1);

      // Verificar lanterna
      try {
        const caps = scannerRef.current.getRunningTrackCapabilities();
        if (caps && (caps as unknown as { torch?: boolean }).torch) {
          setTorchSupported(true);
        } else {
          setTorchSupported(false);
        }
      } catch { setTorchSupported(false); }

      // Verificar zoom via WebRTC
      try {
        const caps = scannerRef.current.getRunningTrackCapabilities() as unknown as {
          zoom?: { min: number; max: number; step: number };
        };
        if (caps?.zoom) {
          setZoomCapabilities({ min: caps.zoom.min, max: caps.zoom.max, step: caps.zoom.step });
        } else {
          setZoomCapabilities(null);
        }
      } catch { setZoomCapabilities(null); }

    } catch (err: unknown) {
      console.error("Erro ao inicializar scanner:", err);
      setIsScanning(false);
      const rawMsg = err instanceof Error ? err.message : String(err);

      if (/permissions policy/i.test(rawMsg)) {
        setErrorMsg("Câmera bloqueada pelo servidor (Permissions-Policy). Contate o suporte.");
      } else if (/NotReadableError|could not start video source/i.test(rawMsg)) {
        setErrorMsg("A câmera está em uso por outro app. Feche outros apps e tente novamente.");
      } else if (/NotAllowedError|Permission/i.test(rawMsg)) {
        setErrorMsg("Permissão negada. Toque no cadeado ao lado do endereço → Câmera → Permitir.");
      } else if (/NotFoundError|OverconstrainedError/i.test(rawMsg)) {
        setErrorMsg("Câmera não encontrada. Tente selecionar outra câmera abaixo.");
      } else {
        setErrorMsg(`Não foi possível iniciar a câmera: ${rawMsg}`);
      }

      // Tentar listar câmeras mesmo após erro para mostrar seletor
      if (availableCameras.length === 0) {
        const cameras = await fetchCameras();
        if (cameras.length > 0) setAvailableCameras(cameras);
      }
    }
  };

  const stopScanner = async () => {
    if (scannerRef.current && isScanning) {
      try {
        if (torchOn) await toggleTorch();
        await scannerRef.current.stop();
      } catch (err) {
        console.warn("Erro ao parar scanner:", err);
      } finally {
        setIsScanning(false);
        setZoomCapabilities(null);
      }
    }
  };

  const toggleTorch = async () => {
    if (!scannerRef.current || !isScanning) return;
    try {
      const next = !torchOn;
      await scannerRef.current.applyVideoConstraints({
        advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch (err) {
      console.warn("Falha ao alternar lanterna:", err);
      setTorchSupported(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    if (soundEnabled) sound.beepSuccess();
    setLastScanned(clean);
    onScan(clean);
    setManualCode("");
  };

  useEffect(() => {
    startScannerWithCamera();
    return () => {
      if (scannerRef.current) {
        try {
          if (scannerRef.current.isScanning) {
            scannerRef.current.stop().catch(() => {});
          }
        } catch { /* cleanup seguro */ }
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Label curta para exibir no botão do seletor de câmera
  const activeCameraLabel = (() => {
    if (!selectedCameraId || availableCameras.length === 0) return "Câmera";
    const cam = availableCameras.find((c) => c.id === selectedCameraId);
    if (!cam) return "Câmera";
    // Extrair o que vier após "camera" ou mostrar curto
    const lbl = cam.label;
    if (/2x/i.test(lbl)) return "2×";
    if (/3x/i.test(lbl)) return "3×";
    if (/telephoto|tele/i.test(lbl)) return "Tele";
    if (/ultra|wide/i.test(lbl)) return "Wide";
    if (/front|frontal|selfie/i.test(lbl)) return "Frontal";
    return "Câmera";
  })();

  return (
    <div className="bg-slate-900 rounded-3xl overflow-hidden shadow-xl border border-slate-800 text-white flex flex-col">
      {/* ── Barra de Controles do Topo ── */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-950/80 backdrop-blur-sm border-b border-white/10 z-30">
        {/* Status */}
        <div className="flex items-center gap-2">
          <span className="relative flex h-3 w-3">
            {isScanning && !isPaused && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={`relative inline-flex rounded-full h-3 w-3 ${
                isScanning ? (isPaused ? "bg-amber-400" : "bg-emerald-500") : "bg-slate-500"
              }`}
            />
          </span>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
            {isPaused ? "Aguardando Confirmação" : isScanning ? "Scanner Ativo" : "Câmera Pausada"}
          </span>
        </div>

        {/* Botões de controle */}
        <div className="flex items-center gap-1.5">
          {/* Seletor de câmera — só mostra se tiver mais de 1 câmera */}
          {availableCameras.length > 1 && (
            <div className="relative">
              <button
                onClick={() => setShowCameraMenu((v) => !v)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center gap-1 text-xs font-semibold transition-all"
                title="Trocar câmera"
              >
                <SwitchCamera className="w-4 h-4" />
                <span className="hidden sm:inline">{activeCameraLabel}</span>
              </button>

              {showCameraMenu && (
                <div className="absolute right-0 top-full mt-1 bg-slate-800 border border-slate-700 rounded-2xl shadow-xl z-50 min-w-[200px] overflow-hidden">
                  <p className="text-[10px] text-slate-400 uppercase font-bold px-3 pt-2 pb-1 tracking-wider">
                    Selecionar Câmera
                  </p>
                  {availableCameras.map((cam) => {
                    const isActive = cam.id === selectedCameraId;
                    const isTele = /2x|3x|telephoto|tele|zoom/i.test(cam.label);
                    return (
                      <button
                        key={cam.id}
                        onClick={async () => {
                          if (!isActive) {
                            setSelectedCameraId(cam.id);
                            await startScannerWithCamera(cam.id);
                          }
                          setShowCameraMenu(false);
                        }}
                        className={`w-full text-left px-3 py-2.5 text-xs flex items-center gap-2 transition-colors ${
                          isActive
                            ? "bg-blue-600/30 text-blue-300 font-bold"
                            : "text-slate-200 hover:bg-slate-700"
                        }`}
                      >
                        {isTele ? (
                          <ZoomIn className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                        ) : (
                          <Camera className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span className="truncate">{cam.label || `Câmera ${cam.id.substring(0, 6)}`}</span>
                        {isTele && (
                          <span className="ml-auto shrink-0 bg-blue-500/20 text-blue-300 text-[9px] font-bold px-1.5 py-0.5 rounded-full">
                            ZOOM
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Lanterna */}
          {torchSupported && isScanning && (
            <button
              onClick={toggleTorch}
              className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
                torchOn
                  ? "bg-amber-400 text-slate-950 font-bold shadow-md shadow-amber-400/30"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
              title="Lanterna"
            >
              {torchOn ? <Flashlight className="w-4 h-4" /> : <FlashlightOff className="w-4 h-4" />}
            </button>
          )}

          {/* Som */}
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`p-2 rounded-xl text-xs font-semibold transition-all ${
              soundEnabled ? "bg-white/10 text-white" : "bg-red-500/20 text-red-300"
            }`}
            title="Som de bipe"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {/* Ligar/Desligar câmera */}
          <button
            onClick={isScanning ? stopScanner : () => startScannerWithCamera()}
            className={`p-2 rounded-xl text-xs font-semibold transition-all ${
              isScanning
                ? "bg-red-600/80 text-white hover:bg-red-600"
                : "bg-emerald-600 text-white hover:bg-emerald-700"
            }`}
            title={isScanning ? "Pausar Câmera" : "Iniciar Câmera"}
          >
            {isScanning ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* ── Visor da Câmera ── */}
      <div className="relative min-h-[260px] max-h-[360px] bg-black flex items-center justify-center overflow-hidden">
        <div id={scannerContainerId} className="w-full h-full object-cover" />

        {/* Mira e guias */}
        {isScanning && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative w-[82%] h-[160px] max-w-[320px] rounded-2xl border border-white/30 flex items-center justify-center bg-black/10">
              {!isPaused && <div className="scanner-laser" />}
              <div className="absolute top-0 left-0 w-5 h-5 border-t-4 border-l-4 border-blue-500 rounded-tl-xl" />
              <div className="absolute top-0 right-0 w-5 h-5 border-t-4 border-r-4 border-blue-500 rounded-tr-xl" />
              <div className="absolute bottom-0 left-0 w-5 h-5 border-b-4 border-l-4 border-blue-500 rounded-bl-xl" />
              <div className="absolute bottom-0 right-0 w-5 h-5 border-b-4 border-r-4 border-blue-500 rounded-br-xl" />
              <span className="absolute -bottom-8 px-3 py-1 rounded-full bg-black/70 text-[11px] font-semibold text-slate-200 tracking-wide backdrop-blur-md">
                Aponte para o código de barras
              </span>
            </div>
          </div>
        )}

        {/* Erro */}
        {errorMsg && (
          <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center space-y-3 z-30">
            <div className="w-12 h-12 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <AlertCircle className="w-6 h-6" />
            </div>
            <p className="text-xs text-slate-200 font-medium max-w-xs leading-relaxed">{errorMsg}</p>
            <div className="flex flex-col gap-2 w-full max-w-xs pt-1">
              {availableCameras.length > 1 && (
                <select
                  value={selectedCameraId}
                  onChange={(e) => {
                    setSelectedCameraId(e.target.value);
                    startScannerWithCamera(e.target.value);
                  }}
                  className="px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white"
                >
                  {availableCameras.map((cam) => (
                    <option key={cam.id} value={cam.id}>
                      {cam.label || `Câmera ${cam.id.substring(0, 5)}`}
                    </option>
                  ))}
                </select>
              )}
              <button
                onClick={() => startScannerWithCamera()}
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-md shadow-blue-500/25"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Solicitar Permissão / Tentar Novamente</span>
              </button>
            </div>
          </div>
        )}

        {/* Câmera desligada */}
        {!isScanning && !errorMsg && (
          <div className="absolute inset-0 bg-slate-900 flex flex-col items-center justify-center p-6 text-center space-y-3 z-20">
            <Camera className="w-12 h-12 text-slate-600" />
            <p className="text-xs text-slate-400">Câmera pausada.</p>
            <button
              onClick={() => startScannerWithCamera()}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg shadow-blue-500/25"
            >
              <Camera className="w-4 h-4" />
              Ativar Câmera
            </button>
          </div>
        )}
      </div>

      {/* ── Controle de Zoom (WebRTC) ── */}
      {isScanning && zoomCapabilities && (
        <div className="px-4 py-2.5 bg-slate-950/90 border-t border-white/10 flex items-center gap-3">
          <ZoomIn className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="text-[11px] text-slate-400 shrink-0">Zoom</span>

          {/* Botões rápidos de nível de zoom */}
          {[1, 2, 3].filter((z) => z <= Math.floor(zoomCapabilities.max)).map((z) => (
            <button
              key={z}
              onClick={() => applyZoom(z)}
              className={`text-[11px] font-bold px-2.5 py-1 rounded-full transition-all ${
                zoomLevel === z
                  ? "bg-blue-500 text-white shadow shadow-blue-500/40"
                  : "bg-white/10 text-slate-300 hover:bg-white/20"
              }`}
            >
              {z}×
            </button>
          ))}

          {/* Slider fino se houver zoom intermediário */}
          {zoomCapabilities.max > 3 && (
            <input
              type="range"
              min={zoomCapabilities.min}
              max={zoomCapabilities.max}
              step={zoomCapabilities.step || 0.1}
              value={zoomLevel}
              onChange={(e) => applyZoom(Number(e.target.value))}
              className="flex-1 accent-blue-500"
            />
          )}

          <span className="text-[11px] text-blue-400 font-mono shrink-0 w-7 text-right">
            {zoomLevel.toFixed(zoomLevel % 1 === 0 ? 0 : 1)}×
          </span>
        </div>
      )}

      {/* ── Entrada Manual ── */}
      <div className="p-3 bg-slate-950/90 border-t border-white/10 space-y-2">
        <form onSubmit={handleManualSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
              <Keyboard className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Digitar tombo manual (ex: 100101)..."
              className="w-full pl-9 pr-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-blue-600/30 shrink-0"
          >
            <Search className="w-4 h-4" />
            Buscar
          </button>
        </form>

        {lastScanned && (
          <div className="text-[11px] text-slate-400 flex items-center justify-between px-1">
            <span>Último tombamento capturado:</span>
            <span className="font-mono font-bold text-blue-400">{lastScanned}</span>
          </div>
        )}
      </div>
    </div>
  );
}
