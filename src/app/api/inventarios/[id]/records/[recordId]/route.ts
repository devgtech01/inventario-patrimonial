import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// PATCH /api/inventarios/[id]/records/[recordId] - Editar registro
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string; recordId: string } }
) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { description, brand, model, serialNumber, location, status, notes } = body;

    const existing = await prisma.inventoryRecord.findUnique({
      where: { id: params.recordId },
    });

    if (!existing || existing.inventoryId !== params.id) {
      return NextResponse.json({ error: "Registro não encontrado." }, { status: 404 });
    }

    const updated = await prisma.inventoryRecord.update({
      where: { id: params.recordId },
      data: {
        ...(description !== undefined && { description: description.trim() }),
        ...(brand !== undefined && { brand: brand ? brand.trim() : null }),
        ...(model !== undefined && { model: model ? model.trim() : null }),
        ...(serialNumber !== undefined && { serialNumber: serialNumber ? serialNumber.trim() : null }),
        ...(location !== undefined && { location: location ? location.trim() : null }),
        ...(status !== undefined && { status }),
        ...(notes !== undefined && { notes: notes ? notes.trim() : null }),
      },
    });

    return NextResponse.json({ success: true, record: updated });
  } catch (error) {
    console.error("Erro ao atualizar registro:", error);
    return NextResponse.json({ error: "Erro ao atualizar registro." }, { status: 500 });
  }
}

// DELETE /api/inventarios/[id]/records/[recordId] - Excluir registro
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string; recordId: string } }
) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const existing = await prisma.inventoryRecord.findUnique({
      where: { id: params.recordId },
    });

    if (!existing || existing.inventoryId !== params.id) {
      return NextResponse.json({ error: "Registro não encontrado." }, { status: 404 });
    }

    await prisma.inventoryRecord.delete({
      where: { id: params.recordId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Erro ao excluir registro:", error);
    return NextResponse.json({ error: "Erro ao excluir registro." }, { status: 500 });
  }
}
