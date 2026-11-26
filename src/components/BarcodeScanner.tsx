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
} from "lucide-react";
import { sound } from "@/lib/audio";

interface BarcodeScannerProps {
  onScan: (decodedText: string) => void;
  isPaused?: boolean;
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
  const [continuousMode, setContinuousMode] = useState(true);

  // Formatos patrimoniais e comerciais padrão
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

  // Callback de detecção com anti-duplicação acidental imediata
  const handleScanSuccess = useCallback(
    (decodedText: string) => {
      const cleanCode = decodedText.trim();
      if (!cleanCode) return;

      // Se estiver pausado (modal aberto processando confirmação), ignora leituras subsequentes
      if (isPaused) return;

      // Feedback sonoro e vibração
      if (soundEnabled) {
        sound.beepSuccess();
      }

      setLastScanned(cleanCode);
      onScan(cleanCode);
    },
    [isPaused, soundEnabled, onScan]
  );

  const startScanner = async () => {
    setErrorMsg(null);
    try {
      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode(scannerContainerId, {
          formatsToSupport: supportedFormats,
          verbose: false,
        });
      }

      const config = {
        fps: 15,
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
          // Caixa retangular estilo leitor de código de barras
          const width = Math.floor(viewfinderWidth * 0.85);
          const height = Math.floor(Math.min(viewfinderHeight * 0.45, 220));
          return { width, height };
        },
        aspectRatio: 1.333333,
      };

      // Tenta abrir a câmera traseira
      await scannerRef.current.start(
        { facingMode: { ideal: "environment" } },
        config,
        handleScanSuccess,
        () => {
          // Ignora erros de frame vazio
        }
      );

      setIsScanning(true);

      // Verificar suporte a Lanterna (Torch)
      try {
        const capabilities = scannerRef.current.getRunningTrackCapabilities();
        if (capabilities && (capabilities as unknown as { torch?: boolean }).torch) {
          setTorchSupported(true);
        }
      } catch {
        setTorchSupported(false);
      }
    } catch (err: unknown) {
      console.error("Erro ao inicializar scanner:", err);
      setIsScanning(false);
      const msg =
        err instanceof Error
          ? err.message
          : "Permissão de câmera negada ou dispositivo sem suporte HTTPS.";
      setErrorMsg(
        msg.includes("NotAllowedError") || msg.includes("Permission")
          ? "Permissão da câmera negada. Permita o acesso nas configurações do navegador."
          : "Não foi possível acessar a câmera. Verifique permissões ou HTTPS."
      );
    }
  };

  const stopScanner = async () => {
    if (scannerRef.current && isScanning) {
      try {
        if (torchOn) {
          await toggleTorch();
        }
        await scannerRef.current.stop();
      } catch (err) {
        console.warn("Erro ao parar scanner:", err);
      } finally {
        setIsScanning(false);
      }
    }
  };

  const toggleTorch = async () => {
    if (!scannerRef.current || !isScanning) return;
    try {
      const nextState = !torchOn;
      await scannerRef.current.applyVideoConstraints({
        advanced: [{ torch: nextState } as unknown as MediaTrackConstraintSet],
      });
      setTorchOn(nextState);
    } catch (err) {
      console.warn("Falha ao alternar lanterna:", err);
      setTorchSupported(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;

    if (soundEnabled) {
      sound.beepSuccess();
    }
    setLastScanned(clean);
    onScan(clean);
    setManualCode("");
  };

  useEffect(() => {
    startScanner();
    return () => {
      if (scannerRef.current) {
        try {
          if (scannerRef.current.isScanning) {
            scannerRef.current.stop().catch(() => {});
          }
        } catch {
          // Cleanup seguro
        }
      }
    };
  }, []);

  return (
    <div className="bg-slate-900 rounded-3xl overflow-hidden shadow-xl border border-slate-800 text-white flex flex-col">
      {/* Controles do Topo do Scanner */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-950/80 backdrop-blur-sm border-b border-white/10 z-30">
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

        <div className="flex items-center gap-2">
          {/* Alternar Lanterna */}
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

          {/* Alternar Som */}
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`p-2 rounded-xl text-xs font-semibold transition-all ${
              soundEnabled ? "bg-white/10 text-white" : "bg-red-500/20 text-red-300"
            }`}
            title="Som de bipe"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {/* Ligar/Desligar Câmera */}
          <button
            onClick={isScanning ? stopScanner : startScanner}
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

      {/* Visor da Câmera */}
      <div className="relative min-h-[260px] max-h-[360px] bg-black flex items-center justify-center overflow-hidden">
        <div id={scannerContainerId} className="w-full h-full object-cover" />

        {/* Mira e Guias Visuais Mobile */}
        {isScanning && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            {/* Retângulo de enquadramento com cantos destacados */}
            <div className="relative w-[82%] h-[160px] max-w-[320px] rounded-2xl border border-white/30 flex items-center justify-center bg-black/10">
              {/* Linha laser animada de leitura */}
              {!isPaused && <div className="scanner-laser" />}

              {/* Cantos estilizados da mira */}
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

        {/* Mensagem de Erro ou Bloqueio */}
        {errorMsg && (
          <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center space-y-3 z-30">
            <div className="w-12 h-12 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center">
              <AlertCircle className="w-6 h-6" />
            </div>
            <p className="text-xs text-red-200 font-medium max-w-xs">{errorMsg}</p>
            <button
              onClick={startScanner}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Tentar Novamente
            </button>
          </div>
        )}

        {/* Câmera Desligada */}
        {!isScanning && !errorMsg && (
          <div className="absolute inset-0 bg-slate-900 flex flex-col items-center justify-center p-6 text-center space-y-3 z-20">
            <Camera className="w-12 h-12 text-slate-600" />
            <p className="text-xs text-slate-400">Câmera pausada para economizar bateria.</p>
            <button
              onClick={startScanner}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg shadow-blue-500/25"
            >
              <Camera className="w-4 h-4" />
              Ativar Câmera
            </button>
          </div>
        )}
      </div>

      {/* Entrada Manual de Tombamento (Fallback imediato caso o código esteja rasgado ou ilegível) */}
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
