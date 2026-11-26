import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// GET /api/inventarios/[id] - Obter detalhes e métricas do inventário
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
      include: {
        creator: {
          select: { id: true, name: true, username: true },
        },
        _count: {
          select: { records: true },
        },
      },
    });

    if (!inventario) {
      return NextResponse.json({ error: "Inventário não encontrado." }, { status: 404 });
    }

    // Calcular métricas
    const [identificados, manuais, pendentes] = await Promise.all([
      prisma.inventoryRecord.count({
        where: { inventoryId: params.id, status: "IDENTIFICADO" },
      }),
      prisma.inventoryRecord.count({
        where: { inventoryId: params.id, status: "MANUAL" },
      }),
      prisma.inventoryRecord.count({
        where: { inventoryId: params.id, status: "PENDENTE" },
      }),
    ]);

    // Contagem da base histórica de referência se houver localidade correspondente
    let baseTotal = 0;
    if (inventario.location) {
      baseTotal = await prisma.asset.count({
        where: {
          defaultLocation: {
            contains: inventario.location,
          },
        },
      });
    }

    // Último registro realizado
    const lastRecord = await prisma.inventoryRecord.findFirst({
      where: { inventoryId: params.id },
      orderBy: { recordedAt: "desc" },
      select: { recordedAt: true, assetNumber: true, description: true },
    });

    return NextResponse.json({
      inventario,
      stats: {
        total: inventario._count.records,
        identificados,
        manuais,
        pendentes,
        baseTotal,
        percentual:
          baseTotal > 0
            ? Math.min(100, Math.round((inventario._count.records / baseTotal) * 100))
            : null,
        lastRecord,
      },
    });
  } catch (error) {
    console.error("Erro ao buscar inventário:", error);
    return NextResponse.json({ error: "Erro ao buscar inventário." }, { status: 500 });
  }
}

// PATCH /api/inventarios/[id] - Editar ou alternar status (encerrar / reabrir)
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { name, description, location, status } = body;

    const existing = await prisma.inventory.findUnique({
      where: { id: params.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Inventário não encontrado." }, { status: 404 });
    }

    const dataToUpdate: Record<string, unknown> = {};
    if (name !== undefined) dataToUpdate.name = name.trim();
    if (description !== undefined) dataToUpdate.description = description ? description.trim() : null;
    if (location !== undefined) dataToUpdate.location = location ? location.trim() : null;

    if (status !== undefined) {
      if (status === "FINALIZADO") {
        dataToUpdate.status = "FINALIZADO";
        dataToUpdate.completedAt = new Date();
      } else if (status === "EM_ANDAMENTO") {
        dataToUpdate.status = "EM_ANDAMENTO";
        dataToUpdate.completedAt = null;
      }
    }

    const updated = await prisma.inventory.update({
      where: { id: params.id },
      data: dataToUpdate,
    });

    return NextResponse.json({ success: true, inventario: updated });
  } catch (error) {
    console.error("Erro ao atualizar inventário:", error);
    return NextResponse.json({ error: "Erro ao atualizar inventário." }, { status: 500 });
  }
}

// DELETE /api/inventarios/[id] - Excluir inventário
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    await prisma.inventory.delete({
      where: { id: params.id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Erro ao excluir inventário:", error);
    return NextResponse.json({ error: "Erro ao excluir inventário." }, { status: 500 });
  }
}
