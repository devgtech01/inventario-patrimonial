import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// GET /api/inventarios - Listar todos os inventários com estatísticas
export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const inventarios = await prisma.inventory.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        creator: {
          select: { id: true, name: true, username: true },
        },
        _count: {
          select: { records: true },
        },
      },
    });

    return NextResponse.json({ inventarios });
  } catch (error) {
    console.error("Erro ao listar inventários:", error);
    return NextResponse.json({ error: "Erro ao buscar inventários." }, { status: 500 });
  }
}

// POST /api/inventarios - Criar novo inventário
export async function POST(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const { name, description, location } = await req.json();

    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: "O nome do inventário é obrigatório." },
        { status: 400 }
      );
    }

    const inventario = await prisma.inventory.create({
      data: {
        name: name.trim(),
        description: description ? description.trim() : null,
        location: location ? location.trim() : null,
        status: "EM_ANDAMENTO",
        createdBy: session.userId,
      },
    });

    return NextResponse.json({ success: true, inventario }, { status: 201 });
  } catch (error) {
    console.error("Erro ao criar inventário:", error);
    return NextResponse.json({ error: "Erro ao criar inventário." }, { status: 500 });
  }
}
