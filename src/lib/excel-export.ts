import ExcelJS from "exceljs";

export interface ExportItem {
  assetNumber: string;
  description: string;
  brand?: string | null;
  model?: string | null;
  serialNumber?: string | null;
  location?: string | null;
  status: string;
  notes?: string | null;
  recordedAt?: Date | string | null;
  recordedBy?: string | null;
  source?: string | null;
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

  const worksheet = workbook.addWorksheet("Bens Inventariados", {
    views: [{ state: "frozen", ySplit: 4 }], // Congela o cabeçalho
  });

  // 1. Título do Relatório
  worksheet.mergeCells("A1:J1");
  const titleCell = worksheet.getCell("A1");
  titleCell.value = options.title.toUpperCase();
  titleCell.font = { name: "Arial", size: 14, bold: true, color: { argb: "FFFFFFFF" } };
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1E3A8A" }, // Azul institucional escuro
  };
  titleCell.alignment = { vertical: "middle", horizontal: "center" };
  worksheet.getRow(1).height = 30;

  // 2. Metadados / Subtítulo
  worksheet.mergeCells("A2:J2");
  const subCell = worksheet.getCell("A2");
  const nowStr = (options.generatedAt || new Date()).toLocaleString("pt-BR");
  subCell.value = `Unidade / Local: ${options.location || "Geral"} | Total de Bens: ${options.items.length} | Exportado em: ${nowStr}`;
  subCell.font = { name: "Arial", size: 10, italic: true, color: { argb: "FF374151" } };
  subCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF3F4F6" },
  };
  subCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  worksheet.getRow(2).height = 20;

  // Linha 3 vazia para espaçamento
  worksheet.getRow(3).height = 6;

  // 3. Cabeçalho das Colunas
  const headers = [
    { header: "TOMBAMENTO", key: "assetNumber", width: 18 },
    { header: "DESCRIÇÃO DO BEM", key: "description", width: 45 },
    { header: "MARCA", key: "brand", width: 18 },
    { header: "MODELO", key: "model", width: 18 },
    { header: "Nº DE SÉRIE", key: "serialNumber", width: 18 },
    { header: "LOCALIZAÇÃO", key: "location", width: 22 },
    { header: "STATUS", key: "status", width: 18 },
    { header: "OBSERVAÇÕES", key: "notes", width: 30 },
    { header: "DATA REGISTRO", key: "recordedAt", width: 20 },
    { header: "REGISTRADO POR", key: "recordedBy", width: 20 },
  ];

  const headerRow = worksheet.getRow(4);
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h.header;
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF2563EB" }, // Azul primário
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = {
      top: { style: "thin", color: { argb: "FF9CA3AF" } },
      bottom: { style: "medium", color: { argb: "FF1E3A8A" } },
      left: { style: "thin", color: { argb: "FF9CA3AF" } },
      right: { style: "thin", color: { argb: "FF9CA3AF" } },
    };
  });
  headerRow.height = 24;

  // 4. Inserção das Linhas de Dados
  options.items.forEach((item, index) => {
    const rowNum = index + 5;
    const row = worksheet.getRow(rowNum);

    const dateFormatted = item.recordedAt
      ? new Date(item.recordedAt).toLocaleString("pt-BR")
      : "-";

    const values = [
      item.assetNumber,
      item.description || "",
      item.brand || "-",
      item.model || "-",
      item.serialNumber || "-",
      item.location || options.location || "-",
      item.status,
      item.notes || "",
      dateFormatted,
      item.recordedBy || "Sistema",
    ];

    values.forEach((val, colIdx) => {
      const cell = row.getCell(colIdx + 1);
      // Tombamento sempre texto explícito para manter zeros à esquerda
      if (colIdx === 0) {
        cell.numFmt = "@";
        cell.value = String(val);
        cell.alignment = { vertical: "middle", horizontal: "center" };
      } else if (colIdx === 6) {
        cell.value = val;
        cell.alignment = { vertical: "middle", horizontal: "center" };
      } else if (colIdx === 8) {
        cell.value = val;
        cell.alignment = { vertical: "middle", horizontal: "center" };
      } else {
        cell.value = val;
        cell.alignment = { vertical: "middle", horizontal: "left" };
      }

      // Zebra striping para melhor leitura
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: index % 2 === 0 ? "FFFFFFFF" : "FFF9FAFB" },
      };

      cell.font = { name: "Arial", size: 9 };
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFE5E7EB" } },
        right: { style: "thin", color: { argb: "FFE5E7EB" } },
        left: { style: "thin", color: { argb: "FFE5E7EB" } },
      };

      // Destaque para status PENDENTE
      if (colIdx === 6 && val === "PENDENTE") {
        cell.font = { name: "Arial", size: 9, bold: true, color: { argb: "FFB45309" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } };
      }
    });

    row.height = 20;
  });

  // Ativar filtro automático na linha 4
  worksheet.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4, column: headers.length },
  };

  // Ajustar larguras das colunas
  headers.forEach((h, idx) => {
    worksheet.getColumn(idx + 1).width = h.width;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
