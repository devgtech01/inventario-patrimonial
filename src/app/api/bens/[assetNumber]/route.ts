import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// GET /api/bens/[assetNumber] - Consulta rápida do scanner por número de tombamento
export async function GET(
  req: NextRequest,
  { params }: { params: { assetNumber: string } }
) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const rawTombo = params.assetNumber?.trim();
  if (!rawTombo) {
    return NextResponse.json({ error: "Número inválido." }, { status: 400 });
  }

  try {
    const asset = await prisma.asset.findUnique({
      where: { assetNumber: rawTombo },
    });

    if (!asset) {
      return NextResponse.json({ found: false, asset: null }, { status: 200 });
    }

    return NextResponse.json({ found: true, asset }, { status: 200 });
  } catch (error) {
    console.error("Erro ao consultar tombamento:", error);
    return NextResponse.json({ error: "Erro ao consultar bem." }, { status: 500 });
  }
}
