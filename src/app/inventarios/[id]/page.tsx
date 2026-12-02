"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Download,
  Plus,
  Trash2,
  Edit3,
  MapPin,
  Lock,
  Unlock,
  X,
  Search,
  Filter,
  Save,
  Check,
  Upload,
  FileSpreadsheet,
  RefreshCw,
  HelpCircle,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { sound } from "@/lib/audio";

const BarcodeScanner = dynamic(() => import("@/components/BarcodeScanner"), {
  ssr: false,
});

interface InventoryRecord {
  id: string;
  assetNumber: string;
  description: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  location: string | null;
  status: string; // PENDENTE, CONFERIDO, NAO_LISTADO, IDENTIFICADO, MANUAL
  notes: string | null;
  recordedAt: string;
  recorder?: {
    name: string;
    username: string;
  };
}

interface InventoryDetails {
  id: string;
  name: string;
  description: string | null;
  location: string | null;
  status: string;
  startedAt: string;
  creator?: {
    name: string;
    username: string;
  };
}

interface Stats {
  total: number;
  previstos: number;
  conferidos: number;
  pendentes: number;
  naoListados: number;
  percentual: number;
  lastRecord?: {
    recordedAt: string;
    assetNumber: string;
    description: string;
  };
}

export default function InventarioDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [inventario, setInventario] = useState<InventoryDetails | null>(null);
  const [stats, setStats] = useState<Stats>({
    total: 0,
    previstos: 0,
    conferidos: 0,
    pendentes: 0,
    naoListados: 0,
    percentual: 0,
  });

  const [records, setRecords] = useState<InventoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState<"PENDENTE" | "CONFERIDO" | "NAO_LISTADO" | "ALL">("PENDENTE");

  // Scanner
  const [scannerOpen, setScannerOpen] = useState(true);
  const [lastCheckMessage, setLastCheckMessage] = useState<{
    text: string;
    type: "success" | "info" | "warning";
  } | null>(null);

  // Modal de Bem Não Listado
  const [modalNaoListadoOpen, setModalNaoListadoOpen] = useState(false);
  const [scannedTombo, setScannedTombo] = useState("");
  const [formDescricao, setFormDescricao] = useState("");
  const [formLocal, setFormLocal] = useState("");
  const [formObs, setFormObs] = useState("");
  const [knownAssetFound, setKnownAssetFound] = useState<{
    assetNumber: string;
    description: string;
    defaultLocation?: string;
  } | null>(null);
  const [savingRecord, setSavingRecord] = useState(false);

  // Modal de Importação de Planilha da Unidade
  const [modalImportarOpen, setModalImportarOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [uploadingSpreadsheet, setUploadingSpreadsheet] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Modal de Edição de Registro
  const [editingRecord, setEditingRecord] = useState<InventoryRecord | null>(null);

  // Modal de Limpar Lista de Equipamentos
  const [modalLimparOpen, setModalLimparOpen] = useState(false);
  const [clearingList, setClearingList] = useState(false);

  // Carregar dados do inventário e estatísticas
  const fetchInventario = useCallback(async () => {
    try {
      const res = await fetch(`/api/inventarios/${id}`);
      if (!res.ok) {
        toast.error("Inventário não encontrado.");
        router.push("/");
        return;
      }
      const data = await res.json();
      setInventario(data.inventario);
      if (data.stats) {
        setStats(data.stats);
      }
    } catch {
      toast.error("Erro ao carregar dados do inventário.");
    }
  }, [id, router]);

  // Carregar lista de bens
  const fetchRecords = useCallback(async () => {
    try {
      const statusParam = activeTab === "ALL" ? "ALL" : activeTab;
      const res = await fetch(
        `/api/inventarios/${id}/records?q=${encodeURIComponent(searchTerm)}&status=${statusParam}`
      );
      const data = await res.json();
      if (data.records) {
        setRecords(data.records);
      }
    } catch {
      console.error("Erro ao carregar registros");
    } finally {
      setLoading(false);
    }
  }, [id, searchTerm, activeTab]);

  useEffect(() => {
    fetchInventario();
  }, [fetchInventario]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  // ─────────────────────────────────────────────────────────────
  // FLUXO DO SCANNER: CONFERÊNCIA RÁPIDA
  // ─────────────────────────────────────────────────────────────
  const handleBarcodeCaptured = async (rawCode: string) => {
    const tombo = rawCode.trim();
    if (!tombo) return;

    if (inventario?.status === "FINALIZADO") {
      toast.warning("Este inventário está finalizado. Reabra-o para conferir itens.");
      sound.beepWarning();
      return;
    }

    try {
      const res = await fetch(`/api/inventarios/${id}/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetNumber: tombo,
          currentLocation: inventario?.location || null,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || "Erro ao consultar bem.");
        return;
      }

      // CENÁRIO 1: BEM CONFERIDO (ESTAVA PENDENTE NA UNIDADE)
      if (data.result === "CONFERIDO") {
        sound.beepSuccess();
        const desc = data.record?.description || "Item";
        toast.success(`✅ Conferido: ${tombo} – ${desc}`);
        setLastCheckMessage({
          text: `Conferido com sucesso: ${tombo} (${desc})`,
          type: "success",
        });
        fetchInventario();
        fetchRecords();
        return;
      }

      // CENÁRIO 2: BEM JÁ HAVIA SIDO CONFERIDO ANTERIORMENTE
      if (data.result === "JA_CONFERIDO") {
        sound.beepWarning();
        toast.info(`ℹ️ O tombo ${tombo} já foi conferido anteriormente!`);
        setLastCheckMessage({
          text: `Tombo ${tombo} já foi conferido anteriormente.`,
          type: "info",
        });
        return;
      }

      // CENÁRIO 3: BEM NÃO CONSTA NA RELAÇÃO DESTA UNIDADE
      if (data.result === "NAO_LISTADO") {
        sound.beepWarning();
        setScannedTombo(tombo);
        setKnownAssetFound(data.knownAsset || null);
        setFormDescricao(data.knownAsset?.description || "");
        setFormLocal(inventario?.location || "");
        setFormObs(
          data.knownAsset?.defaultLocation
            ? `Bem cadastrado originalmente na lotação: ${data.knownAsset.defaultLocation}`
            : "Bem não localizado na relação oficial da unidade."
        );
        setModalNaoListadoOpen(true);
        setLastCheckMessage({
          text: `Atenção: Tombo ${tombo} não consta na relação oficial!`,
          type: "warning",
        });
      }
    } catch {
      toast.error("Erro de conexão ao consultar bem.");
    }
  };

  // Salvar Bem Não Listado
  const handleSaveNaoListado = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formDescricao.trim()) {
      toast.warning("Informe o que é o bem (descrição).");
      return;
    }

    setSavingRecord(true);
    try {
      const res = await fetch(`/api/inventarios/${id}/records`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetNumber: scannedTombo,
          description: formDescricao.trim(),
          location: formLocal.trim() || inventario?.location || null,
          notes: formObs.trim() || null,
          status: "NAO_LISTADO",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Erro ao salvar bem não listado.");
        setSavingRecord(false);
        return;
      }

      sound.beepSuccess();
      toast.success(`Tombo ${scannedTombo} registrado como Não Listado!`);
      setModalNaoListadoOpen(false);
      fetchInventario();
      fetchRecords();
    } catch {
      toast.error("Erro ao registrar bem.");
    } finally {
      setSavingRecord(false);
    }
  };

  // Upload de Planilha da Unidade
  const handleUploadSpreadsheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) {
      toast.warning("Selecione um arquivo de planilha (.xlsx ou .csv).");
      return;
    }

    setUploadingSpreadsheet(true);
    const formData = new FormData();
    formData.append("file", importFile);

    try {
      const res = await fetch(`/api/inventarios/${id}/importar`, {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Falha ao importar planilha.");
        setUploadingSpreadsheet(false);
        return;
      }

      toast.success(data.message || "Bens carregados para conferência!");
      setModalImportarOpen(false);
      setImportFile(null);
      fetchInventario();
      fetchRecords();
    } catch {
      toast.error("Erro ao enviar planilha para o servidor.");
    } finally {
      setUploadingSpreadsheet(false);
    }
  };

  // Marcar manualmente um item como Conferido
  const handleMarcarConferido = async (record: InventoryRecord) => {
    try {
      const res = await fetch(`/api/inventarios/${id}/records/${record.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "CONFERIDO" }),
      });
      if (res.ok) {
        sound.beepSuccess();
        toast.success(`Tombo ${record.assetNumber} marcado como Conferido!`);
        fetchInventario();
        fetchRecords();
      }
    } catch {
      toast.error("Erro ao atualizar status.");
    }
  };

  // Excluir registro do inventário (especialmente não listados / inseridos por engano)
  const handleDeleteRecord = async (record: InventoryRecord) => {
    const isNaoListado = record.status === "NAO_LISTADO" || record.status === "MANUAL";
    const msg = isNaoListado
      ? `Deseja realmente remover o bem não listado ${record.assetNumber} (${record.description})?`
      : `Deseja excluir o registro ${record.assetNumber} deste inventário?`;

    if (!confirm(msg)) return;

    try {
      const res = await fetch(`/api/inventarios/${id}/records/${record.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success(`Tombo ${record.assetNumber} excluído com sucesso!`);
        fetchInventario();
        fetchRecords();
      } else {
        toast.error("Erro ao excluir registro.");
      }
    } catch {
      toast.error("Erro de conexão ao excluir.");
    }
  };

  // Limpar lista de equipamentos do inventário
  const handleClearList = async (scope: "ALL" | "PENDENTE") => {
    setClearingList(true);
    try {
      const res = await fetch(`/api/inventarios/${id}/records?scope=${scope}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Erro ao limpar lista de equipamentos.");
        return;
      }

      toast.success(
        scope === "PENDENTE"
          ? `${data.deletedCount} itens pendentes removidos!`
          : `Lista limpa (${data.deletedCount} itens removidos). Agora você pode importar uma nova planilha.`
      );
      setModalLimparOpen(false);
      setLastCheckMessage(null);
      fetchInventario();
      fetchRecords();
    } catch {
      toast.error("Erro de conexão ao limpar lista.");
    } finally {
      setClearingList(false);
    }
  };

  // Alternar finalização do inventário
  const handleToggleStatus = async () => {
    if (!inventario) return;
    const isFinalizing = inventario.status !== "FINALIZADO";

    if (
      isFinalizing &&
      !confirm(
        "Deseja finalizar este inventário? Novos registros não poderão ser adicionados até reabertura."
      )
    ) {
      return;
    }

    try {
      const res = await fetch(`/api/inventarios/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: isFinalizing ? "FINALIZADO" : "EM_ANDAMENTO",
        }),
      });

      if (res.ok) {
        toast.success(
          isFinalizing ? "Inventário finalizado com sucesso!" : "Inventário reaberto!"
        );
        fetchInventario();
      }
    } catch {
      toast.error("Erro ao alterar status do inventário.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col pb-16">
      <Navbar />

      <main className="flex-1 max-w-5xl mx-auto w-full px-3 py-4 space-y-4">
        {/* ── Barra Superior com Título e Ações ── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="p-2 -ml-1 text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black text-slate-900 leading-tight">
                  {inventario?.name || "Carregando Inventário..."}
                </h1>
                {inventario?.status === "FINALIZADO" ? (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                    Finalizado
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Em Conferência
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>{inventario?.location || "Unidade não especificada"}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Botão Carregar Planilha */}
            <button
              onClick={() => setModalImportarOpen(true)}
              className="px-3 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
              title="Carregar relação de bens da unidade"
            >
              <Upload className="w-4 h-4" />
              <span>Carregar Planilha</span>
            </button>

            {/* Botão Limpar Lista */}
            {stats.total > 0 && inventario?.status !== "FINALIZADO" && (
              <button
                onClick={() => setModalLimparOpen(true)}
                className="px-3 py-2 bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
                title="Limpar lista de equipamentos para importar outra planilha"
              >
                <Trash2 className="w-4 h-4" />
                <span>Limpar Lista</span>
              </button>
            )}

            {/* Exportar Apenas o que foi Encontrado */}
            <a
              href={`/api/inventarios/${id}/export?filter=ENCONTRADOS`}
              download
              className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
              title="Baixar planilha com tudo que foi encontrado (Conferidos + Não Listados)"
            >
              <Download className="w-4 h-4" />
              <span>Exportar Encontrados</span>
            </a>

            {/* Exportar Completo */}
            <a
              href={`/api/inventarios/${id}/export`}
              download
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-slate-200 transition-all"
              title="Baixar relatório completo com todas as abas (Conferidos, Faltantes e Não Listados)"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span className="hidden sm:inline">Exportar Completo</span>
            </a>

            {/* Finalizar/Reabrir */}
            <button
              onClick={handleToggleStatus}
              className={`p-2 rounded-xl text-xs font-bold transition-all border ${
                inventario?.status === "FINALIZADO"
                  ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                  : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
              }`}
              title={inventario?.status === "FINALIZADO" ? "Reabrir Inventário" : "Finalizar Inventário"}
            >
              {inventario?.status === "FINALIZADO" ? (
                <Unlock className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* ── Painel de Métricas da Conferência ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {/* Previstos */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Bens Previstos
            </span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-2xl font-black text-slate-900">{stats.previstos}</span>
              <span className="text-[11px] text-slate-400">itens</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-1">Relação da unidade</p>
          </div>

          {/* Conferidos */}
          <div className="bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-200/80 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                ✅ Conferidos
              </span>
              <span className="text-xs font-black text-emerald-700">{stats.percentual}%</span>
            </div>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-2xl font-black text-emerald-700">{stats.conferidos}</span>
              <span className="text-[11px] text-emerald-600 font-medium">encontrados</span>
            </div>
            {/* Barra de progresso */}
            <div className="w-full bg-emerald-200/60 rounded-full h-1.5 mt-2 overflow-hidden">
              <div
                className="bg-emerald-600 h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, stats.percentual)}%` }}
              />
            </div>
          </div>

          {/* Faltantes */}
          <div className="bg-amber-50/70 p-3.5 rounded-2xl border border-amber-200/80 shadow-sm flex flex-col justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
              ⏳ Faltam Achar
            </span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-2xl font-black text-amber-700">{stats.pendentes}</span>
              <span className="text-[11px] text-amber-600 font-medium">pendentes</span>
            </div>
            <p className="text-[10px] text-amber-700/80 mt-1">Ainda não localizados</p>
          </div>

          {/* Não Listados */}
          <div className="bg-blue-50/70 p-3.5 rounded-2xl border border-blue-200/80 shadow-sm flex flex-col justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-800">
              ⚠️ Não Listados
            </span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-2xl font-black text-blue-700">{stats.naoListados}</span>
              <span className="text-[11px] text-blue-600 font-medium">excedentes</span>
            </div>
            <p className="text-[10px] text-blue-700/80 mt-1">Fora da relação oficial</p>
          </div>
        </div>

        {/* ── Scanner de Câmera ── */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <button
              onClick={() => setScannerOpen(!scannerOpen)}
              className="text-xs font-bold text-slate-700 hover:text-slate-900 flex items-center gap-1.5 py-1"
            >
              <Camera className="w-4 h-4 text-blue-600" />
              <span>{scannerOpen ? "Ocultar Câmera" : "Abrir Câmera de Leitura"}</span>
            </button>

            {lastCheckMessage && (
              <span
                className={`text-xs font-bold truncate max-w-xs ${
                  lastCheckMessage.type === "success"
                    ? "text-emerald-600"
                    : lastCheckMessage.type === "warning"
                    ? "text-amber-600"
                    : "text-blue-600"
                }`}
              >
                {lastCheckMessage.text}
              </span>
            )}
          </div>

          {scannerOpen && (
            <BarcodeScanner onScan={handleBarcodeCaptured} />
          )}
        </div>

        {/* ── Aviso se ainda não tiver bens carregados ── */}
        {stats.previstos === 0 && (
          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-blue-600 text-white shrink-0 mt-0.5 sm:mt-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-blue-900">
                  Nenhum bem carregado para esta unidade ainda
                </h3>
                <p className="text-xs text-blue-700 leading-relaxed mt-0.5">
                  Suba a planilha com os bens esperados da unidade para conferir com a câmera se estão no local.
                </p>
              </div>
            </div>
            <button
              onClick={() => setModalImportarOpen(true)}
              className="w-full sm:w-auto px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 shrink-0 flex items-center justify-center gap-1.5"
            >
              <Upload className="w-4 h-4" />
              <span>Carregar Planilha Agora</span>
            </button>
          </div>
        )}

        {/* ── Abas de Registros e Busca ── */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Cabeçalho das abas */}
          <div className="border-b border-slate-200 px-3 pt-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
            <button
              onClick={() => setActiveTab("PENDENTE")}
              className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 shrink-0 ${
                activeTab === "PENDENTE"
                  ? "border-amber-600 text-amber-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <span>⏳ Faltam Achar</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                  activeTab === "PENDENTE"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {stats.pendentes}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("CONFERIDO")}
              className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 shrink-0 ${
                activeTab === "CONFERIDO"
                  ? "border-emerald-600 text-emerald-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <span>✅ Conferidos</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                  activeTab === "CONFERIDO"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {stats.conferidos}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("NAO_LISTADO")}
              className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 shrink-0 ${
                activeTab === "NAO_LISTADO"
                  ? "border-blue-600 text-blue-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <span>⚠️ Não Listados</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                  activeTab === "NAO_LISTADO"
                    ? "bg-blue-100 text-blue-800"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {stats.naoListados}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("ALL")}
              className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 shrink-0 ${
                activeTab === "ALL"
                  ? "border-slate-800 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <span>📋 Todos</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-slate-100 text-slate-600">
                {stats.total}
              </span>
            </button>
          </div>

          {/* Campo de Busca Rápida na Lista */}
          <div className="p-3 border-b border-slate-100 bg-slate-50/50">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar por tombo, descrição, sala ou observação..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Lista de Registros */}
          <div className="divide-y divide-slate-100">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">Carregando itens...</div>
            ) : records.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <HelpCircle className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-xs font-bold text-slate-600">Nenhum item nesta lista.</p>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  {activeTab === "PENDENTE"
                    ? "Todos os bens previstos já foram encontrados ou ainda não foram carregados!"
                    : activeTab === "CONFERIDO"
                    ? "Nenhum bem conferido ainda. Aponte a câmera para os códigos de barras."
                    : activeTab === "NAO_LISTADO"
                    ? "Nenhum bem excedente/não listado foi encontrado até o momento."
                    : "Nenhum item cadastrado."}
                </p>
              </div>
            ) : (
              records.map((r) => {
                const isConferido = r.status === "CONFERIDO" || r.status === "IDENTIFICADO";
                const isPendente = r.status === "PENDENTE";
                const isNaoListado = r.status === "NAO_LISTADO" || r.status === "MANUAL";

                return (
                  <div
                    key={r.id}
                    className="p-3.5 hover:bg-slate-50/80 transition-colors flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-sm font-black text-slate-900 bg-slate-100 px-2 py-0.5 rounded-lg border border-slate-200">
                          {r.assetNumber}
                        </span>

                        {isConferido && (
                          <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-full">
                            Conferido
                          </span>
                        )}
                        {isPendente && (
                          <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded-full">
                            Falta Achar
                          </span>
                        )}
                        {isNaoListado && (
                          <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold rounded-full">
                            Não Listado
                          </span>
                        )}
                      </div>

                      <p className="text-xs font-bold text-slate-800 leading-snug truncate">
                        {r.description}
                      </p>

                      <div className="flex items-center gap-3 text-[11px] text-slate-500 flex-wrap">
                        {r.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-slate-400" />
                            <span>{r.location}</span>
                          </span>
                        )}
                        {r.recordedAt && isConferido && (
                          <span className="flex items-center gap-1 text-slate-400">
                            <Clock className="w-3 h-3" />
                            <span>{new Date(r.recordedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
                          </span>
                        )}
                      </div>

                      {r.notes && (
                        <p className="text-[11px] text-amber-700 bg-amber-50/80 p-1.5 rounded-lg border border-amber-200/50 mt-1">
                          <strong>Obs:</strong> {r.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0 pt-0.5">
                      {isPendente && (
                        <button
                          onClick={() => handleMarcarConferido(r)}
                          className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-sm transition-all"
                          title="Marcar como conferido manualmente"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Conferir</span>
                        </button>
                      )}

                      <button
                        onClick={() => setEditingRecord(r)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
                        title="Editar"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => handleDeleteRecord(r)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                        title={isNaoListado ? "Excluir bem não listado" : "Excluir registro"}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </main>

      {/* ── MODAL: BEM NÃO LISTADO NA UNIDADE ── */}
      {modalNaoListadoOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl border border-slate-100 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 leading-tight">
                    Bem Não Listado nesta Unidade
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    O tombo não consta na relação oficial desta unidade.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setModalNaoListadoOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNaoListado} className="space-y-3">
              {/* Tombo */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Número do Tombamento
                </label>
                <input
                  type="text"
                  value={scannedTombo}
                  readOnly
                  className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-900 outline-none"
                />
              </div>

              {/* Sugestão se achou no catálogo geral */}
              {knownAssetFound && (
                <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-xs space-y-1">
                  <span className="font-bold text-blue-900 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                    Bem identificado no sistema geral:
                  </span>
                  <p className="text-blue-800">{knownAssetFound.description}</p>
                  {knownAssetFound.defaultLocation && (
                    <p className="text-[11px] text-blue-600">
                      Lotação original: {knownAssetFound.defaultLocation}
                    </p>
                  )}
                </div>
              )}

              {/* O que é (Descrição) */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  O que é? (Descrição do Bem) *
                </label>
                <input
                  type="text"
                  value={formDescricao}
                  onChange={(e) => setFormDescricao(e.target.value)}
                  placeholder="Ex: Monitor Dell 24 pol, Cadeira Giratória..."
                  required
                  autoFocus
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              {/* Onde está (Localização) */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Onde está? (Sala / Local Físico)
                </label>
                <input
                  type="text"
                  value={formLocal}
                  onChange={(e) => setFormLocal(e.target.value)}
                  placeholder="Ex: Sala de Audiências, Gabinete, Copa..."
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              {/* Observação */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Observações
                </label>
                <textarea
                  rows={2}
                  value={formObs}
                  onChange={(e) => setFormObs(e.target.value)}
                  placeholder="Ex: Veio transferido de outra vara, etiqueta danificada, etc..."
                  className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setModalNaoListadoOpen(false)}
                  className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingRecord}
                  className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/25 transition-all flex items-center justify-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingRecord ? "Salvando..." : "Salvar Bem"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: CARREGAR PLANILHA DA UNIDADE ── */}
      {modalImportarOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl border border-slate-100 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 leading-tight">
                    Carregar Planilha da Unidade
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Importe a relação oficial dos bens desta unidade (.xlsx ou .csv).
                  </p>
                </div>
              </div>
              <button
                onClick={() => setModalImportarOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUploadSpreadsheet} className="space-y-4">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50/70 p-6 rounded-2xl text-center cursor-pointer transition-colors space-y-2"
              >
                <Upload className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-xs font-bold text-slate-700">
                  {importFile ? importFile.name : "Clique para selecionar o arquivo Excel"}
                </p>
                <p className="text-[11px] text-slate-400">
                  Formatos suportados: .xlsx, .xls ou .csv
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) setImportFile(e.target.files[0]);
                  }}
                />
              </div>

              <div className="p-3 bg-slate-50 rounded-xl text-[11px] text-slate-500 space-y-1">
                <p className="font-bold text-slate-700">Dica sobre a planilha:</p>
                <p>
                  A planilha precisa ter uma coluna com o <strong>Tombamento</strong> (ou Tombo, Patrimônio, Código) e uma com a <strong>Descrição</strong>.
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setModalImportarOpen(false)}
                  className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={uploadingSpreadsheet || !importFile}
                  className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/25 flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-4 h-4" />
                  <span>{uploadingSpreadsheet ? "Processando..." : "Carregar Bens"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: EDITAR REGISTRO ── */}
      {editingRecord && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl border border-slate-100 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900 leading-tight">
                Editar Bem: {editingRecord.assetNumber}
              </h3>
              <button
                onClick={() => setEditingRecord(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const res = await fetch(
                    `/api/inventarios/${id}/records/${editingRecord.id}`,
                    {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        description: editingRecord.description,
                        location: editingRecord.location,
                        status: editingRecord.status,
                        notes: editingRecord.notes,
                      }),
                    }
                  );
                  if (res.ok) {
                    toast.success("Bem atualizado!");
                    setEditingRecord(null);
                    fetchInventario();
                    fetchRecords();
                  }
                } catch {
                  toast.error("Erro ao atualizar bem.");
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Descrição
                </label>
                <input
                  type="text"
                  value={editingRecord.description}
                  onChange={(e) =>
                    setEditingRecord({ ...editingRecord, description: e.target.value })
                  }
                  required
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Localização Física
                </label>
                <input
                  type="text"
                  value={editingRecord.location || ""}
                  onChange={(e) =>
                    setEditingRecord({ ...editingRecord, location: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Status
                </label>
                <select
                  value={editingRecord.status}
                  onChange={(e) =>
                    setEditingRecord({ ...editingRecord, status: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none bg-white"
                >
                  <option value="PENDENTE">⏳ Falta Achar (Pendente)</option>
                  <option value="CONFERIDO">✅ Conferido (Encontrado)</option>
                  <option value="NAO_LISTADO">⚠️ Não Listado (Excedente)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Observações
                </label>
                <textarea
                  rows={2}
                  value={editingRecord.notes || ""}
                  onChange={(e) =>
                    setEditingRecord({ ...editingRecord, notes: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="flex-1 py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/25"
                >
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: LIMPAR LISTA DE EQUIPAMENTOS ── */}
      {modalLimparOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl border border-slate-100 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-red-500/10 text-red-600">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 leading-tight">
                    Limpar Lista de Equipamentos
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Use esta opção caso tenha importado a planilha errada.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setModalLimparOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-800 space-y-1">
              <p className="font-bold">Atenção: esta ação não pode ser desfeita.</p>
              <p>
                Este inventário possui atualmente <strong>{stats.total}</strong> equipamentos (
                {stats.pendentes} pendentes, {stats.conferidos} conferidos e{" "}
                {stats.naoListados} não listados).
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={clearingList}
                onClick={() => handleClearList("ALL")}
                className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-md shadow-red-500/25 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>
                  {clearingList
                    ? "Limpando..."
                    : `Limpar Toda a Lista (${stats.total} itens)`}
                </span>
              </button>

              {stats.pendentes > 0 && stats.conferidos + stats.naoListados > 0 && (
                <button
                  type="button"
                  disabled={clearingList}
                  onClick={() => handleClearList("PENDENTE")}
                  className="w-full py-2.5 px-4 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 disabled:opacity-50 rounded-xl text-xs font-bold"
                >
                  Limpar Apenas Pendentes ({stats.pendentes} itens)
                </button>
              )}

              <button
                type="button"
                disabled={clearingList}
                onClick={() => setModalLimparOpen(false)}
                className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
