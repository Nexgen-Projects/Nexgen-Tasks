import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { TERMS_VERSION } from "@/lib/legal";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  try {
    const { name, email, password, acceptedTerms } = await req.json();

    if (!email || !password) {
      return NextResponse.json({ error: "Email e senha são obrigatórios" }, { status: 400 });
    }

    if (acceptedTerms !== true) {
      return NextResponse.json(
        { error: "É necessário aceitar os Termos de Uso e a Política de Privacidade" },
        { status: 400 },
      );
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "Email já cadastrado" }, { status: 400 });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const acceptedAt = new Date();

    const user = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: { name, email, password: hashedPassword },
      });

      // Registra o aceite no domínio do produto. O upsert cobre contas
      // legadas que já tenham linha em `usuario` sem usuário do NextAuth.
      await tx.usuario.upsert({
        where: { email },
        update: {
          termsAcceptedAt: acceptedAt,
          termsVersion: TERMS_VERSION,
        },
        create: {
          email,
          name,
          termsAcceptedAt: acceptedAt,
          termsVersion: TERMS_VERSION,
        },
      });

      return createdUser;
    });

    return NextResponse.json({ id: user.id, email: user.email }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Erro ao criar conta" }, { status: 500 });
  }
}
