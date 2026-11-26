import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateInventoryExcel } from "@/lib/excel-export";

// GET /api/bens/export - Exportar todo o catálogo histórico de bens para Excel
export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const assets = await prisma.asset.findMany({
      orderBy: { assetNumber: "asc" },
    });

    const items = assets.map((a) => ({
      assetNumber: a.assetNumber,
      description: a.description,
      brand: a.brand,
      model: a.model,
      serialNumber: a.serialNumber,
      location: a.defaultLocation,
      status: "CATÁLOGO",
      notes: a.notes,
      recordedAt: a.createdAt,
      recordedBy: a.source || "IMPORTAÇÃO",
    }));

    const buffer = await generateInventoryExcel({
      title: "Catálogo Geral de Bens Patrimoniais (Base Histórica)",
      location: "Geral",
      items,
      generatedAt: new Date(),
    });

    const dateStr = new Date().toISOString().split("T")[0];
    const filename = `Catalogo_Bens_Patrimoniais_${dateStr}.xlsx`;

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error("Erro na exportação do catálogo:", error);
    return NextResponse.json({ error: "Erro ao exportar base histórica." }, { status: 500 });
  }
}
