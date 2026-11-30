"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import dynamic from "next/dynamic";
const BarcodeScanner = dynamic(() => import("@/components/BarcodeScanner"), { ssr: false });
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Download,
  RotateCcw,
  Plus,
  Trash2,
  Edit3,
  MapPin,
  Lock,
  Unlock,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  X,
  Search,
  Filter,
  Save,
  Check,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { sound } from "@/lib/audio";
import { formatDate } from "@/lib/utils";

interface InventoryRecord {
  id: string;
  assetNumber: string;
  description: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  location: string | null;
  status: "IDENTIFICADO" | "MANUAL" | "PENDENTE" | "REVISADO";
  notes: string | null;
  recordedAt: string;
  recorder: { name: string; username: string } | null;
}

interface KnownAsset {
  id: string;
  assetNumber: string;
  description: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  defaultLocation: string | null;
  source: string | null;
  notes: string | null;
}

export default function InventarioDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [inventario, setInventario] = useState<{
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    status: string;
  } | null>(null);

  const [stats, setStats] = useState({
    total: 0,
    identificados: 0,
    manuais: 0,
    pendentes: 0,
    baseTotal: 0,
    percentual: null as number | null,
    duplicatesAvoided: 0,
  });

  const [records, setRecords] = useState<InventoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("ALL");
  const [scannerOpen, setScannerOpen] = useState(true);

  // Estados do Modal de Identificação do Bem Escaneado
  const [activeModal, setActiveModal] = useState<
    "SCENARIO_A" | "SCENARIO_B" | "SCENARIO_C" | null
  >(null);

  const [scannedTombo, setScannedTombo] = useState("");
  const [identifiedAsset, setIdentifiedAsset] = useState<KnownAsset | null>(null);
  const [existingRecord, setExistingRecord] = useState<InventoryRecord | null>(null);

  // Campos do formulário de registro
  const [formDescription, setFormDescription] = useState("");
  const [formBrand, setFormBrand] = useState("");
  const [formModel, setFormModel] = useState("");
  const [formLocation, setFormLocation] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [saveToHistorical, setSaveToHistorical] = useState(true);
  const [savingRecord, setSavingRecord] = useState(false);

  // Modal de Edição de Registro Existente
  const [editingRecord, setEditingRecord] = useState<InventoryRecord | null>(null);

  // Carregar dados do inventário e registros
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
      setStats((prev) => ({
        ...prev,
        ...data.stats,
      }));
    } catch {
      toast.error("Erro ao carregar dados do inventário.");
    }
  }, [id, router]);

  const fetchRecords = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/inventarios/${id}/records?q=${encodeURIComponent(
          searchTerm
        )}&status=${filterStatus}`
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
  }, [id, searchTerm, filterStatus]);

  useEffect(() => {
    fetchInventario();
    fetchRecords();
  }, [fetchInventario, fetchRecords]);

  // Handler disparado ao escanear ou buscar tombo
  const handleBarcodeCaptured = async (rawCode: string) => {
    const tombo = rawCode.trim();
    if (!tombo) return;

    if (inventario?.status === "FINALIZADO") {
      toast.warning("Este inventário está finalizado. Reabra-o para registrar novos itens.");
      sound.beepWarning();
      return;
    }

    setScannedTombo(tombo);

    // 1. CENÁRIO C: Verificar se já foi inventariado nesta sessão
    const alreadyRegistered = records.find((r) => r.assetNumber === tombo);
    if (alreadyRegistered) {
      sound.beepWarning();
      setExistingRecord(alreadyRegistered);
      setStats((prev) => ({ ...prev, duplicatesAvoided: prev.duplicatesAvoided + 1 }));
      setActiveModal("SCENARIO_C");
      return;
    }

    // 2. Consultar se existe na base histórica de bens conhecidos
    try {
      const res = await fetch(`/api/bens/${encodeURIComponent(tombo)}`);
      const data = await res.json();

      if (data.found && data.asset) {
        // CENÁRIO A: Bem conhecido
        setIdentifiedAsset(data.asset);
        setFormDescription(data.asset.description);
        setFormBrand(data.asset.brand || "");
        setFormModel(data.asset.model || "");
        setFormLocation(data.asset.defaultLocation || inventario?.location || "");
        setFormNotes("");
        setActiveModal("SCENARIO_A");
      } else {
        // CENÁRIO B: Bem desconhecido
        setIdentifiedAsset(null);
        setFormDescription("");
        setFormBrand("");
        setFormModel("");
        setFormLocation(inventario?.location || "");
        setFormNotes("");
        setSaveToHistorical(true);
        setActiveModal("SCENARIO_B");
      }
    } catch {
      // Fallback para desconhecido se houver erro de rede
      setIdentifiedAsset(null);
      setFormDescription("");
      setActiveModal("SCENARIO_B");
    }
  };

  // Salvar registro do bem no inventário
  const handleSaveRecord = async (overrideStatus?: string) => {
    if (!scannedTombo) return;
    setSavingRecord(true);

    try {
      const isPending = !formDescription.trim() && !identifiedAsset;
      const finalStatus =
        overrideStatus ||
        (identifiedAsset ? "IDENTIFICADO" : isPending ? "PENDENTE" : "MANUAL");

      const res = await fetch(`/api/inventarios/${id}/records`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetNumber: scannedTombo,
          description: formDescription.trim() || (identifiedAsset ? identifiedAsset.description : "Descrição pendente"),
          brand: formBrand.trim() || identifiedAsset?.brand || null,
          model: formModel.trim() || identifiedAsset?.model || null,
          location: formLocation.trim() || inventario?.location || null,
          notes: formNotes.trim() || null,
          status: finalStatus,
          updateHistoricalBase: saveToHistorical,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (res.status === 409) {
          sound.beepWarning();
          toast.error("Este bem já foi registrado neste inventário.");
          setExistingRecord(data.existingRecord);
          setActiveModal("SCENARIO_C");
          return;
        }
        toast.error(data.error || "Erro ao salvar registro.");
        return;
      }

      sound.beepSuccess();
      toast.success(`Tombo ${scannedTombo} registrado com sucesso!`);

      // Fechar modal e atualizar listas
      closeModal();
      fetchInventario();
      fetchRecords();
    } catch {
      toast.error("Erro ao registrar bem. Verifique a conexão.");
    } finally {
      setSavingRecord(false);
    }
  };

  // Desfazer último registro com 1 toque
  const handleUndoLastRecord = async () => {
    if (records.length === 0) {
      toast.info("Nenhum registro para desfazer.");
      return;
    }
    const last = records[0];
    if (!confirm(`Deseja remover o último bem registrado (Tombo ${last.assetNumber})?`)) {
      return;
    }

    try {
      const res = await fetch(`/api/inventarios/${id}/records/${last.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success(`Tombo ${last.assetNumber} removido.`);
        fetchInventario();
        fetchRecords();
      } else {
        toast.error("Falha ao desfazer registro.");
      }
    } catch {
      toast.error("Erro ao remover registro.");
    }
  };

  // Excluir registro
  const handleDeleteRecord = async (recordId: string, tombo: string) => {
    if (!confirm(`Tem certeza que deseja excluir o bem com tombo ${tombo}?`)) {
      return;
    }
    try {
      const res = await fetch(`/api/inventarios/${id}/records/${recordId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success(`Tombo ${tombo} excluído.`);
        fetchInventario();
        fetchRecords();
      } else {
        toast.error("Erro ao excluir bem.");
      }
    } catch {
      toast.error("Erro ao excluir registro.");
    }
  };

  // Salvar Edição de Registro
  const handleSaveEdit = async () => {
    if (!editingRecord) return;
    try {
      const res = await fetch(`/api/inventarios/${id}/records/${editingRecord.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: editingRecord.description,
          brand: editingRecord.brand,
          model: editingRecord.model,
          location: editingRecord.location,
          status: editingRecord.status,
          notes: editingRecord.notes,
        }),
      });

      if (res.ok) {
        toast.success("Registro atualizado com sucesso!");
        setEditingRecord(null);
        fetchRecords();
      } else {
        toast.error("Erro ao atualizar.");
      }
    } catch {
      toast.error("Erro ao atualizar registro.");
    }
  };

  // Alternar Status do Inventário (Encerrar / Reabrir)
  const toggleInventoryStatus = async () => {
    if (!inventario) return;
    const isFinishing = inventario.status === "EM_ANDAMENTO";
    const msg = isFinishing
      ? "Deseja realmente finalizar este inventário? Ele ficará bloqueado para novos registros."
      : "Deseja reabrir este inventário para permitir novos registros?";

    if (!confirm(msg)) return;

    try {
      const res = await fetch(`/api/inventarios/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: isFinishing ? "FINALIZADO" : "EM_ANDAMENTO",
        }),
      });

      if (res.ok) {
        toast.success(isFinishing ? "Inventário finalizado com sucesso!" : "Inventário reaberto.");
        fetchInventario();
      }
    } catch {
      toast.error("Erro ao alterar status do inventário.");
    }
  };

  const closeModal = () => {
    setActiveModal(null);
    setScannedTombo("");
    setIdentifiedAsset(null);
    setExistingRecord(null);
    setFormDescription("");
    setFormBrand("");
    setFormModel("");
    setFormNotes("");
  };

  const isFinalizado = inventario?.status === "FINALIZADO";

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col pb-20">
      <Navbar />

      <main className="flex-1 p-3 sm:p-4 max-w-4xl mx-auto w-full space-y-4">
        {/* Barra Superior de Navegação & Ações */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </Link>

          <div className="flex items-center gap-2">
            {/* Botão de Encerrar/Reabrir */}
            <button
              onClick={toggleInventoryStatus}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors shadow-sm ${
                isFinalizado
                  ? "bg-amber-100 text-amber-800 hover:bg-amber-200"
                  : "bg-slate-800 text-white hover:bg-slate-900"
              }`}
            >
              {isFinalizado ? (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  Reabrir
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  Encerrar
                </>
              )}
            </button>

            {/* Exportar para Excel */}
            <a
              href={`/api/inventarios/${id}/export`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm transition-colors"
              title="Baixar planilha Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Exportar Excel</span>
            </a>
          </div>
        </div>

        {/* Card Cabeçalho do Inventário Atual */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                    isFinalizado
                      ? "bg-slate-100 text-slate-700"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  }`}
                >
                  {isFinalizado ? "FINALIZADO (Bloqueado)" : "EM ANDAMENTO"}
                </span>
                {inventario?.location && (
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500 font-medium">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {inventario.location}
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900">
                {inventario ? inventario.name : "Carregando..."}
              </h2>
              {inventario?.description && (
                <p className="text-xs text-slate-500 mt-0.5">{inventario.description}</p>
              )}
            </div>

            <div className="text-right shrink-0 bg-blue-50 px-3 py-2 rounded-xl border border-blue-100">
              <span className="block text-2xl font-black text-blue-600 leading-none">
                {stats.total}
              </span>
              <span className="text-[10px] text-blue-500 font-bold uppercase tracking-wider">
                Registrados
              </span>
            </div>
          </div>

          {/* Métricas Rápidas */}
          <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-slate-100 text-center">
            <div className="bg-slate-50 p-2 rounded-xl">
              <span className="block text-xs font-bold text-slate-400 uppercase">Base</span>
              <span className="text-sm font-extrabold text-slate-800">
                {stats.identificados}
              </span>
            </div>
            <div className="bg-slate-50 p-2 rounded-xl">
              <span className="block text-xs font-bold text-slate-400 uppercase">Manual</span>
              <span className="text-sm font-extrabold text-slate-800">{stats.manuais}</span>
            </div>
            <div className="bg-amber-50 p-2 rounded-xl">
              <span className="block text-xs font-bold text-amber-600 uppercase">Pendente</span>
              <span className="text-sm font-extrabold text-amber-700">
                {stats.pendentes}
              </span>
            </div>
            <div className="bg-slate-50 p-2 rounded-xl">
              <span className="block text-xs font-bold text-slate-400 uppercase">Evitados</span>
              <span className="text-sm font-extrabold text-emerald-600">
                {stats.duplicatesAvoided}
              </span>
            </div>
          </div>

          {/* Progresso com base de referência, se existir */}
          {stats.percentual !== null && (
            <div className="pt-2">
              <div className="flex justify-between text-xs font-semibold text-slate-600 mb-1">
                <span>Progresso da Unidade ({stats.total} / {stats.baseTotal} esperados)</span>
                <span>{stats.percentual}%</span>
              </div>
              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-blue-600 h-full rounded-full transition-all duration-500"
                  style={{ width: `${stats.percentual}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Botão de Alternar Scanner Câmera & Painel */}
        {!isFinalizado && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <button
                onClick={() => setScannerOpen(!scannerOpen)}
                className="w-full py-3 px-4 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-bold rounded-2xl shadow-md shadow-blue-500/25 flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
              >
                <Camera className="w-5 h-5" />
                <span>{scannerOpen ? "Ocultar Câmera do Scanner" : "Escanear Bem com Câmera"}</span>
                {scannerOpen ? <ChevronUp className="w-4 h-4 ml-1" /> : <ChevronDown className="w-4 h-4 ml-1" />}
              </button>
            </div>

            {scannerOpen && (
              <BarcodeScanner
                onScan={handleBarcodeCaptured}
                isPaused={activeModal !== null}
              />
            )}
          </div>
        )}

        {/* Botão de Desfazer Último Registro */}
        {records.length > 0 && !isFinalizado && (
          <div className="flex justify-end">
            <button
              onClick={handleUndoLastRecord}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              Desfazer último registro (Tombo {records[0].assetNumber})
            </button>
          </div>
        )}

        {/* Lista dos Bens Registrados neste Inventário */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden space-y-3 p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-base text-slate-900">
                Bens Registrados
              </h3>
              <span className="text-xs font-semibold bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                {records.length}
              </span>
            </div>

            {/* Filtros e Busca */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-48">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filtrar tombo..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              </div>

              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-blue-500 font-medium text-slate-700"
              >
                <option value="ALL">Todos os status</option>
                <option value="IDENTIFICADO">Identificados</option>
                <option value="MANUAL">Manuais</option>
                <option value="PENDENTE">Pendentes</option>
              </select>
            </div>
          </div>

          {/* Cards Mobile dos Registros */}
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">
              Carregando registros...
            </div>
          ) : records.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs space-y-1">
              <HelpCircle className="w-8 h-8 mx-auto text-slate-300" />
              <p className="font-semibold text-slate-600">Nenhum bem registrado ainda.</p>
              <p>Aponte a câmera para um código de barras ou digite o tombo acima.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {records.map((r, index) => {
                const isPendente = r.status === "PENDENTE";
                const isIdentificado = r.status === "IDENTIFICADO";

                return (
                  <div
                    key={r.id}
                    className={`p-3 rounded-xl border transition-all ${
                      index === 0
                        ? "bg-blue-50/40 border-blue-200"
                        : "bg-slate-50/70 border-slate-200/80 hover:bg-white"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-black text-slate-900 bg-white px-2 py-0.5 rounded-lg border border-slate-200 shadow-2xs">
                            {r.assetNumber}
                          </span>

                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isIdentificado
                                ? "bg-emerald-100 text-emerald-800"
                                : isPendente
                                ? "bg-amber-100 text-amber-800"
                                : "bg-blue-100 text-blue-800"
                            }`}
                          >
                            {r.status}
                          </span>

                          <span className="text-[10px] text-slate-400 font-medium">
                            {formatDate(r.recordedAt)}
                          </span>
                        </div>

                        <p className="text-xs font-semibold text-slate-800 leading-snug">
                          {r.description}
                        </p>

                        {(r.brand || r.model || r.location || r.notes) && (
                          <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
                            {r.brand && <span>Marca: <strong className="text-slate-700">{r.brand}</strong></span>}
                            {r.model && <span>Mod: <strong className="text-slate-700">{r.model}</strong></span>}
                            {r.location && <span>Local: <strong className="text-slate-700">{r.location}</strong></span>}
                            {r.notes && <span className="italic text-slate-600 font-normal">Obs: {r.notes}</span>}
                          </div>
                        )}
                      </div>

                      {/* Ações do item */}
                      {!isFinalizado && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => setEditingRecord(r)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-slate-200/60"
                            title="Editar"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteRecord(r.id, r.assetNumber)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50"
                            title="Excluir"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* ======================================================== */}
      {/* CENÁRIO A: MODAL DE BEM CONHECIDO NA BASE HISTÓRICA       */}
      {/* ======================================================== */}
      {activeModal === "SCENARIO_A" && identifiedAsset && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-lg p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider block">
                    Cenário A — Bem Conhecido
                  </span>
                  <h3 className="text-base font-black text-slate-900">
                    Tombo: {identifiedAsset.assetNumber}
                  </h3>
                </div>
              </div>
              <button
                onClick={closeModal}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Informações da Base Histórica */}
            <div className="bg-emerald-50/60 p-3.5 rounded-2xl border border-emerald-200/80 space-y-1.5">
              <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
                Descrição Encontrada no Catálogo:
              </span>
              <p className="text-sm font-bold text-slate-900">
                {identifiedAsset.description}
              </p>
              <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 pt-1">
                {identifiedAsset.brand && <span>Marca: <strong>{identifiedAsset.brand}</strong></span>}
                {identifiedAsset.model && <span>Modelo: <strong>{identifiedAsset.model}</strong></span>}
                {identifiedAsset.defaultLocation && (
                  <span>Origem: <strong>{identifiedAsset.defaultLocation}</strong></span>
                )}
              </div>
              {identifiedAsset.source && (
                <span className="text-[10px] text-slate-400 block pt-1">
                  Origem do cadastro: {identifiedAsset.source}
                </span>
              )}
            </div>

            {/* Campos Opcionais de Ajuste */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Editar Descrição (se necessário)
                </label>
                <input
                  type="text"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:border-blue-600 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Observações Deste Bem (opcional)
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Ex: Bom estado, com arranhões, etc."
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:border-blue-600 outline-none"
                />
              </div>
            </div>

            {/* Botão de Confirmação Rápida em 1 Toque */}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={closeModal}
                className="py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingRecord}
                onClick={() => handleSaveRecord("IDENTIFICADO")}
                className="flex-1 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-black rounded-xl text-sm shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-2"
              >
                <Check className="w-5 h-5 stroke-[3]" />
                <span>{savingRecord ? "Salvando..." : "Confirmar e Salvar"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* CENÁRIO B: MODAL DE BEM DESCONHECIDO (CADASTRO MANUAL)    */}
      {/* ======================================================== */}
      {activeModal === "SCENARIO_B" && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-lg p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <HelpCircle className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider block">
                    Cenário B — Bem Não Encontrado na Base
                  </span>
                  <h3 className="text-base font-black text-slate-900">
                    Tombo: {scannedTombo}
                  </h3>
                </div>
              </div>
              <button
                onClick={closeModal}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Este número de tombamento não consta no catálogo histórico. Você pode descrevê-lo agora ou salvar com descrição pendente para preencher depois.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Descrição do Bem
                </label>
                <input
                  type="text"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Ex: Cadeira de escritório preta / Monitor Samsung 24"
                  autoFocus
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-blue-600 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Marca (opcional)
                  </label>
                  <input
                    type="text"
                    value={formBrand}
                    onChange={(e) => setFormBrand(e.target.value)}
                    placeholder="Ex: Dell"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Modelo (opcional)
                  </label>
                  <input
                    type="text"
                    value={formModel}
                    onChange={(e) => setFormModel(e.target.value)}
                    placeholder="Ex: Vostro"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Observações
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Ex: Novo, sem tombo anterior..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 outline-none"
                />
              </div>

              {/* Checkbox para salvar na base histórica para futuros inventários */}
              <label className="flex items-center gap-2 p-2.5 bg-blue-50/60 rounded-xl border border-blue-200 cursor-pointer text-xs font-semibold text-blue-900">
                <input
                  type="checkbox"
                  checked={saveToHistorical}
                  onChange={(e) => setSaveToHistorical(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                />
                <span>Adicionar bem ao catálogo histórico para futuros inventários</span>
              </label>
            </div>

            {/* Ações */}
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                disabled={savingRecord}
                onClick={() => handleSaveRecord("PENDENTE")}
                className="py-3 px-3 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold rounded-xl text-xs border border-amber-300"
              >
                Salvar como Pendente
              </button>
              <button
                type="button"
                disabled={savingRecord}
                onClick={() => handleSaveRecord("MANUAL")}
                className="flex-1 py-3 px-4 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold rounded-xl text-sm shadow-md shadow-blue-500/25 flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>{savingRecord ? "Salvando..." : "Salvar Registro"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* CENÁRIO C: ALERTA DE BEM JÁ INVENTARIADO (ANTI-DUPLICADO) */}
      {/* ======================================================== */}
      {activeModal === "SCENARIO_C" && existingRecord && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-lg p-5 shadow-2xl space-y-4 border-2 border-amber-400">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6 stroke-[2.5]" />
                </div>
                <div>
                  <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider block">
                    Cenário C — Bem Já Inventariado
                  </span>
                  <h3 className="text-base font-black text-slate-900">
                    Tombo: {existingRecord.assetNumber}
                  </h3>
                </div>
              </div>
              <button
                onClick={closeModal}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-amber-50 p-4 rounded-2xl border border-amber-200 space-y-2">
              <p className="text-xs font-bold text-amber-900">
                Atenção: Este bem já foi registrado anteriormente neste inventário!
              </p>
              <div className="text-xs text-slate-700 space-y-1">
                <p>
                  <strong>Descrição:</strong> {existingRecord.description}
                </p>
                <p>
                  <strong>Registrado em:</strong> {formatDate(existingRecord.recordedAt)}
                </p>
                {existingRecord.notes && (
                  <p>
                    <strong>Obs:</strong> {existingRecord.notes}
                  </p>
                )}
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={closeModal}
                className="flex-1 py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs"
              >
                Cancelar Nova Leitura
              </button>
              <button
                type="button"
                onClick={() => {
                  const rec = existingRecord;
                  closeModal();
                  setEditingRecord(rec);
                }}
                className="py-3 px-4 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/25"
              >
                <Edit3 className="w-4 h-4" />
                Editar Registro Existente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL DE EDIÇÃO DE REGISTRO                              */}
      {/* ======================================================== */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-lg p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider block">
                  Editar Registro
                </span>
                <h3 className="text-base font-black text-slate-900">
                  Tombo: {editingRecord.assetNumber}
                </h3>
              </div>
              <button
                onClick={() => setEditingRecord(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Descrição
                </label>
                <input
                  type="text"
                  value={editingRecord.description}
                  onChange={(e) =>
                    setEditingRecord({ ...editingRecord, description: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Marca
                  </label>
                  <input
                    type="text"
                    value={editingRecord.brand || ""}
                    onChange={(e) =>
                      setEditingRecord({ ...editingRecord, brand: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Modelo
                  </label>
                  <input
                    type="text"
                    value={editingRecord.model || ""}
                    onChange={(e) =>
                      setEditingRecord({ ...editingRecord, model: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Status da Identificação
                </label>
                <select
                  value={editingRecord.status}
                  onChange={(e) =>
                    setEditingRecord({
                      ...editingRecord,
                      status: e.target.value as InventoryRecord["status"],
                    })
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 outline-none font-medium"
                >
                  <option value="IDENTIFICADO">IDENTIFICADO</option>
                  <option value="MANUAL">MANUAL</option>
                  <option value="PENDENTE">PENDENTE</option>
                  <option value="REVISADO">REVISADO</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Observações
                </label>
                <input
                  type="text"
                  value={editingRecord.notes || ""}
                  onChange={(e) =>
                    setEditingRecord({ ...editingRecord, notes: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 outline-none"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className="flex-1 py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md shadow-blue-500/25"
              >
                <Save className="w-4 h-4" />
                Salvar Alterações
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
