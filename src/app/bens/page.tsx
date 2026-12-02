"use client";

import { useEffect, useState, useCallback } from "react";
import Navbar from "@/components/Navbar";
import {
  Boxes,
  Plus,
  Search,
  FileSpreadsheet,
  Trash2,
  Edit,
  X,
  Save,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
} from "lucide-react";
import { toast } from "sonner";
import { formatDateShort } from "@/lib/utils";

interface Asset {
  id: string;
  assetNumber: string;
  description: string;
  category: string | null;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  defaultLocation: string | null;
  notes: string | null;
  source: string | null;
  updatedAt: string;
}

export default function BensCatalogoPage() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Modal Novo Bem
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTombo, setNewTombo] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newBrand, setNewBrand] = useState("");
  const [newModel, setNewModel] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchAssets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/bens?q=${encodeURIComponent(search)}&page=${page}&limit=20`
      );
      const data = await res.json();
      if (data.assets) {
        setAssets(data.assets);
        setTotalPages(data.pagination.totalPages || 1);
        setTotalCount(data.pagination.total || 0);
      }
    } catch {
      toast.error("Erro ao carregar catálogo de bens.");
    } finally {
      setLoading(false);
    }
  }, [search, page]);

  useEffect(() => {
    fetchAssets();
  }, [fetchAssets]);

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTombo.trim() || !newDescription.trim()) {
      toast.warning("Informe o número de tombamento e a descrição.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/bens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetNumber: newTombo.trim(),
          description: newDescription.trim(),
          brand: newBrand.trim() || null,
          model: newModel.trim() || null,
          category: newCategory.trim() || null,
          defaultLocation: newLocation.trim() || null,
          notes: newNotes.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Erro ao cadastrar bem.");
        setSaving(false);
        return;
      }

      toast.success("Bem adicionado ao catálogo histórico!");
      setIsModalOpen(false);
      resetForm();
      fetchAssets();
    } catch {
      toast.error("Erro ao salvar bem no catálogo.");
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    setNewTombo("");
    setNewDescription("");
    setNewBrand("");
    setNewModel("");
    setNewCategory("");
    setNewLocation("");
    setNewNotes("");
  };

  const handleClearCatalog = async () => {
    if (
      !confirm(
        `Tem certeza que deseja limpar toda a base do catálogo (${totalCount} bens)? Esta ação remove todos os equipamentos importados no catálogo geral para permitir uma nova importação.`
      )
    ) {
      return;
    }

    try {
      const res = await fetch("/api/bens", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Erro ao limpar catálogo.");
        return;
      }
      toast.success(`Catálogo limpo (${data.deletedCount} bens removidos).`);
      setPage(1);
      fetchAssets();
    } catch {
      toast.error("Erro de conexão ao limpar catálogo.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col pb-16">
      <Navbar />

      <main className="flex-1 p-4 max-w-4xl mx-auto w-full space-y-4">
        {/* Topo / Título & Ações */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
              <Boxes className="w-6 h-6 text-blue-600" />
              Catálogo de Bens Patrimoniais
            </h2>
            <p className="text-xs text-slate-500">
              Base de referência histórica para reconhecimento automático nos inventários ({totalCount} bens cadastrados)
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {totalCount > 0 && (
              <button
                onClick={handleClearCatalog}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl text-xs font-bold shadow-sm transition-colors"
                title="Limpar todos os bens do catálogo geral"
              >
                <Trash2 className="w-4 h-4" />
                <span>Limpar Base</span>
              </button>
            )}

            <a
              href="/api/bens/export"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm transition-colors"
              title="Baixar planilha Excel do catálogo completo"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Exportar Base</span>
            </a>

            <button
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Novo Bem</span>
            </button>
          </div>
        </div>

        {/* Barra de Pesquisa */}
        <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por número de tombo, descrição, marca ou local..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 font-medium"
            />
          </div>
        </div>

        {/* Lista de Bens */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-4 space-y-3">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">
              Carregando catálogo...
            </div>
          ) : assets.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs space-y-2">
              <HelpCircle className="w-8 h-8 mx-auto text-slate-300" />
              <p className="font-semibold text-slate-700">Nenhum bem encontrado</p>
              <p>Importe uma planilha ou cadastre novos bens manualmente.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {assets.map((asset) => (
                <div
                  key={asset.id}
                  className="p-3.5 rounded-xl border border-slate-200/90 bg-slate-50/50 hover:bg-white hover:border-blue-300 transition-all space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-black text-slate-900 bg-white px-2.5 py-0.5 rounded-lg border border-slate-200 shadow-2xs">
                        {asset.assetNumber}
                      </span>
                      {asset.category && (
                        <span className="text-[10px] font-bold text-slate-600 bg-slate-200 px-2 py-0.5 rounded-full">
                          {asset.category}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 font-medium">
                      Atualizado em {formatDateShort(asset.updatedAt)}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm font-bold text-slate-800 leading-snug pt-0.5">
                    {asset.description}
                  </p>

                  <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 pt-0.5">
                    {asset.brand && <span>Marca: <strong className="text-slate-700">{asset.brand}</strong></span>}
                    {asset.model && <span>Modelo: <strong className="text-slate-700">{asset.model}</strong></span>}
                    {asset.defaultLocation && (
                      <span>Local: <strong className="text-slate-700">{asset.defaultLocation}</strong></span>
                    )}
                    {asset.source && (
                      <span className="text-slate-400 italic">Origem: {asset.source}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Paginação */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs text-slate-500">
              <span>
                Página {page} de {totalPages} ({totalCount} bens)
              </span>
              <div className="flex items-center gap-1">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Modal Adicionar Novo Bem */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-lg p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">
                Cadastrar Bem no Catálogo Histórico
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateAsset} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Número de Tombamento *
                </label>
                <input
                  type="text"
                  value={newTombo}
                  onChange={(e) => setNewTombo(e.target.value)}
                  placeholder="Ex: 208541"
                  required
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 font-mono font-bold focus:border-blue-600 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Descrição Completa *
                </label>
                <input
                  type="text"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Ex: Cadeira Giratória Diretor em Couro"
                  required
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:border-blue-600 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Marca
                  </label>
                  <input
                    type="text"
                    value={newBrand}
                    onChange={(e) => setNewBrand(e.target.value)}
                    placeholder="Ex: Flexform"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Modelo
                  </label>
                  <input
                    type="text"
                    value={newModel}
                    onChange={(e) => setNewModel(e.target.value)}
                    placeholder="Ex: Tecton"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Categoria
                  </label>
                  <input
                    type="text"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    placeholder="Ex: Mobiliário"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Localização Padrão
                  </label>
                  <input
                    type="text"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    placeholder="Ex: Secretaria Geral"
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
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Informações adicionais..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-3 px-4 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold rounded-xl text-sm shadow-md shadow-blue-500/25 flex items-center justify-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? "Salvando..." : "Salvar no Catálogo"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
