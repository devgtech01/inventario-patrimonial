import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateInventoryExcel } from "@/lib/excel-export";

// GET /api/inventarios/[id]/export - Exportar inventário para Excel (.xlsx)
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const inventario = await prisma.inventory.findUnique({
      where: { id: params.id },
    });

    if (!inventario) {
      return NextResponse.json({ error: "Inventário não encontrado." }, { status: 404 });
    }

    const { searchParams } = new URL(req.url);
    const filter = searchParams.get("filter") || "ALL"; // ALL, ENCONTRADOS, PENDENTE

    const whereClause: Record<string, unknown> = {
      inventoryId: params.id,
    };

    if (filter === "ENCONTRADOS") {
      // Apenas tudo que foi encontrado fisicamente (Conferidos + Não Listados)
      whereClause.status = {
        in: ["CONFERIDO", "IDENTIFICADO", "NAO_LISTADO", "MANUAL"],
      };
    } else if (filter === "PENDENTE") {
      whereClause.status = "PENDENTE";
    }

    const records = await prisma.inventoryRecord.findMany({
      where: whereClause,
      orderBy: { recordedAt: "asc" },
      include: {
        recorder: {
          select: { name: true, username: true },
        },
      },
    });

    const items = records.map((r) => ({
      assetNumber: r.assetNumber,
      description: r.description,
      brand: r.brand,
      model: r.model,
      serialNumber: r.serialNumber,
      location: r.location || inventario.location,
      status: r.status,
      notes: r.notes,
      recordedAt: r.recordedAt,
      recordedBy: r.recorder?.name || r.recorder?.username || "Sistema",
    }));

    const isEncontradosOnly = filter === "ENCONTRADOS";
    const title = isEncontradosOnly
      ? `Bens Encontrados: ${inventario.name}`
      : `Inventário: ${inventario.name}`;

    const buffer = await generateInventoryExcel({
      title,
      inventoryName: inventario.name,
      location: inventario.location || undefined,
      items,
      generatedAt: new Date(),
    });

    const sanitize = (str: string) =>
      str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_-]/g, "_");

    const dateStr = new Date().toISOString().split("T")[0];
    const safeName = sanitize(inventario.name);
    const safeLoc = inventario.location ? `_${sanitize(inventario.location)}` : "";
    const prefix = isEncontradosOnly ? "Encontrados_" : "Inventario_";
    const filename = `${prefix}${safeName}${safeLoc}_${dateStr}.xlsx`;

    return new NextResponse(buffer as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error("Erro ao exportar inventário para Excel:", error);
    return NextResponse.json({ error: "Falha ao gerar arquivo Excel." }, { status: 500 });
  }
}
