import ExcelJS from "exceljs";

export interface ExportItem {
  assetNumber: string;
  description: string;
  brand?: string | null;
  model?: string | null;
  serialNumber?: string | null;
  location?: string | null;
  status: string; // CONFERIDO, PENDENTE, NAO_LISTADO, IDENTIFICADO, MANUAL
  notes?: string | null;
  recordedAt?: Date | string | null;
  recordedBy?: string | null;
}

export interface ExportOptions {
  title: string;
  inventoryName?: string;
  location?: string;
  unit?: string;
  generatedAt?: Date;
  items: ExportItem[];
}

export async function generateInventoryExcel(options: ExportOptions): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sistema de Inventário Patrimonial";
  workbook.created = options.generatedAt || new Date();

  const conferidos = options.items.filter(
    (i) => i.status === "CONFERIDO" || i.status === "IDENTIFICADO"
  );
  const faltantes = options.items.filter((i) => i.status === "PENDENTE");
  const excedentes = options.items.filter(
    (i) => i.status === "NAO_LISTADO" || i.status === "MANUAL"
  );

  const previstos = conferidos.length + faltantes.length;
  const percConcluido =
    previstos > 0 ? Math.round((conferidos.length / previstos) * 100) : 0;

  // ─────────────────────────────────────────────────────────────
  // ABA 1: RESUMO DO INVENTÁRIO
  // ─────────────────────────────────────────────────────────────
  const wsResumo = workbook.addWorksheet("Resumo da Auditoria");
  wsResumo.views = [{ showGridLines: true }];

  // Cabeçalho institucional
  wsResumo.mergeCells("B2:F2");
  const cellTitulo = wsResumo.getCell("B2");
  cellTitulo.value = options.title.toUpperCase();
  cellTitulo.font = { name: "Arial", size: 14, bold: true, color: { argb: "FFFFFFFF" } };
  cellTitulo.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1E3A8A" }, // Azul escuro
  };
  cellTitulo.alignment = { vertical: "middle", horizontal: "center" };
  wsResumo.getRow(2).height = 32;

  // Dados da Unidade
  const metaRows = [
    ["Unidade / Setor:", options.location || "Geral"],
    ["Inventário:", options.inventoryName || options.title],
    ["Data de Emissão:", (options.generatedAt || new Date()).toLocaleString("pt-BR")],
  ];

  metaRows.forEach((row, idx) => {
    const r = wsResumo.getRow(4 + idx);
    r.getCell(2).value = row[0];
    r.getCell(2).font = { name: "Arial", size: 10, bold: true, color: { argb: "FF475569" } };
    r.getCell(3).value = row[1];
    r.getCell(3).font = { name: "Arial", size: 10, color: { argb: "FF0F172A" } };
  });

  // Tabela de Métricas
  const startRow = 8;
  wsResumo.getCell(`B${startRow}`).value = "SITUAÇÃO";
  wsResumo.getCell(`C${startRow}`).value = "QUANTIDADE";
  wsResumo.getCell(`D${startRow}`).value = "% DO TOTAL PREVISTO";

  [2, 3, 4].forEach((col) => {
    const cell = wsResumo.getRow(startRow).getCell(col);
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2563EB" } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  const summaryData = [
    { label: "Bens Previstos na Unidade", qtd: previstos, pct: "100%", color: "FF0F172A" },
    { label: "✅ Conferidos (Encontrados no local)", qtd: conferidos.length, pct: `${percConcluido}%`, color: "FF16A34A" },
    { label: "⏳ Faltantes (Não encontrados)", qtd: faltantes.length, pct: `${previstos > 0 ? Math.round((faltantes.length / previstos) * 100) : 0}%`, color: "FFDC2626" },
    { label: "⚠️ Não Listados (Excedentes encontrados)", qtd: excedentes.length, pct: "-", color: "FFD97706" },
  ];

  summaryData.forEach((item, idx) => {
    const r = wsResumo.getRow(startRow + 1 + idx);
    r.getCell(2).value = item.label;
    r.getCell(2).font = { name: "Arial", size: 10, bold: true, color: { argb: item.color } };
    r.getCell(3).value = item.qtd;
    r.getCell(3).alignment = { horizontal: "center" };
    r.getCell(4).value = item.pct;
    r.getCell(4).alignment = { horizontal: "center" };
  });

  wsResumo.getColumn(2).width = 42;
  wsResumo.getColumn(3).width = 18;
  wsResumo.getColumn(4).width = 24;

  // ─────────────────────────────────────────────────────────────
  // HELPER PARA CRIAR ABAS DE TABELA
  // ─────────────────────────────────────────────────────────────
  const createTableSheet = (
    sheetName: string,
    sheetTitle: string,
    sheetItems: ExportItem[],
    headerColor: string,
    showNotesCol = true
  ) => {
    const ws = workbook.addWorksheet(sheetName, {
      views: [{ state: "frozen", ySplit: 3 }],
    });

    // Título da aba
    ws.mergeCells("A1:H1");
    const titleCell = ws.getCell("A1");
    titleCell.value = `${sheetTitle.toUpperCase()} (${sheetItems.length} ITENS)`;
    titleCell.font = { name: "Arial", size: 12, bold: true, color: { argb: "FFFFFFFF" } };
    titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: headerColor } };
    titleCell.alignment = { vertical: "middle", horizontal: "center" };
    ws.getRow(1).height = 28;

    ws.getRow(2).height = 6; // espaço

    // Colunas
    const cols = [
      { header: "TOMBAMENTO", key: "assetNumber", width: 18 },
      { header: "DESCRIÇÃO DO BEM", key: "description", width: 42 },
      { header: "LOCALIZAÇÃO", key: "location", width: 22 },
      { header: "MARCA", key: "brand", width: 16 },
      { header: "MODELO", key: "model", width: 16 },
      { header: "STATUS", key: "status", width: 16 },
      { header: "OBSERVAÇÕES (O QUE É / ONDE ESTÁ)", key: "notes", width: 32 },
      { header: "DATA CONFERÊNCIA", key: "recordedAt", width: 20 },
    ];

    const hRow = ws.getRow(3);
    cols.forEach((col, idx) => {
      const cell = hRow.getCell(idx + 1);
      cell.value = col.header;
      cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: headerColor } };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      ws.getColumn(idx + 1).width = col.width;
    });
    hRow.height = 24;

    sheetItems.forEach((item, index) => {
      const row = ws.getRow(4 + index);
      const isEven = index % 2 === 0;

      const dateStr = item.recordedAt
        ? new Date(item.recordedAt).toLocaleString("pt-BR")
        : "-";

      row.values = [
        item.assetNumber,
        item.description,
        item.location || options.location || "-",
        item.brand || "-",
        item.model || "-",
        item.status === "CONFERIDO" || item.status === "IDENTIFICADO"
          ? "CONFERIDO"
          : item.status === "PENDENTE"
          ? "FALTANTE"
          : "NÃO LISTADO",
        item.notes || "-",
        dateStr,
      ];

      for (let colIdx = 1; colIdx <= cols.length; colIdx++) {
        const cell = row.getCell(colIdx);
        cell.font = { name: "Arial", size: 9 };
        if (isEven) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF8FAFC" },
          };
        }
        cell.border = {
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        };
      }
      row.height = 20;
    });
  };

  // ─────────────────────────────────────────────────────────────
  // ABA 2: CONFERIDOS (ENCONTRADOS)
  // ─────────────────────────────────────────────────────────────
  createTableSheet(
    "Conferidos",
    "Bens Conferidos / Encontrados",
    conferidos,
    "FF16A34A" // Verde
  );

  // ─────────────────────────────────────────────────────────────
  // ABA 3: FALTANTES (NÃO ENCONTRADOS)
  // ─────────────────────────────────────────────────────────────
  createTableSheet(
    "Faltantes",
    "Bens Faltantes / Não Encontrados na Unidade",
    faltantes,
    "FFDC2626" // Vermelho
  );

  // ─────────────────────────────────────────────────────────────
  // ABA 4: NÃO LISTADOS (EXCEDENTES / DE OUTRO LOCAL)
  // ─────────────────────────────────────────────────────────────
  createTableSheet(
    "Não Listados (Excedentes)",
    "Bens Encontrados Não Listados na Unidade",
    excedentes,
    "FFD97706" // Âmbar / Laranja
  );

  // ─────────────────────────────────────────────────────────────
  // ABA 5: TODOS OS BENS
  // ─────────────────────────────────────────────────────────────
  createTableSheet(
    "Todos os Bens",
    "Relação Completa de Bens do Inventário",
    options.items,
    "FF1E3A8A" // Azul escuro
  );

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
