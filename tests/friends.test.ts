import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  FRIENDS_SEARCH_LIMIT,
  FRIENDS_SEARCH_MIN_LENGTH,
  canonicalFriendPair,
  getFriendshipRelationship,
  isFriendshipStatus,
  isValidFriendSearchQuery,
  isValidFriendshipId,
  normalizeFriendSearchQuery,
  parseFriendUserId,
  resolveFriendRequestOutcome,
  summarizeFriendships,
} from "../src/lib/friends.ts";

function readSource(relativePath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

describe("regras puras do sistema de amigos", () => {
  it("normaliza a busca e exige o mínimo de caracteres", () => {
    assert.equal(normalizeFriendSearchQuery("  Enzo   Silva  "), "Enzo Silva");
    assert.equal(normalizeFriendSearchQuery("100%_teste\\"), "100 teste");
    assert.equal(normalizeFriendSearchQuery(null), "");
    assert.equal(normalizeFriendSearchQuery(123), "");
    assert.ok(normalizeFriendSearchQuery("a".repeat(200)).length <= 60);

    assert.equal(FRIENDS_SEARCH_MIN_LENGTH, 3);
    assert.equal(FRIENDS_SEARCH_LIMIT, 10);
    assert.equal(isValidFriendSearchQuery("ab"), false);
    assert.equal(isValidFriendSearchQuery("abc"), true);
  });

  it("valida ids de usuário e ids de amizade", () => {
    assert.equal(parseFriendUserId(7), 7);
    assert.equal(parseFriendUserId("7"), 7);
    assert.equal(parseFriendUserId(" 7 "), 7);
    assert.equal(parseFriendUserId(0), null);
    assert.equal(parseFriendUserId(-1), null);
    assert.equal(parseFriendUserId("7.5"), null);
    assert.equal(parseFriendUserId("abc"), null);
    assert.equal(parseFriendUserId(null), null);

    assert.equal(
      isValidFriendshipId("3f1c2d4e-5a6b-7c8d-9e0f-1a2b3c4d5e6f"),
      true,
    );
    assert.equal(isValidFriendshipId("nao-e-uuid"), false);
  });

  it("mantém o par canônico independente da direção", () => {
    assert.deepEqual(canonicalFriendPair(7, 3), [3, 7]);
    assert.deepEqual(canonicalFriendPair(3, 7), [3, 7]);
    assert.deepEqual(canonicalFriendPair(5, 5), [5, 5]);
  });

  it("classifica o relacionamento entre dois usuários", () => {
    const pending = { requesterId: 1, addresseeId: 2, status: "pending" };

    assert.equal(getFriendshipRelationship(pending, 1), "outgoing_pending");
    assert.equal(getFriendshipRelationship(pending, 2), "incoming_pending");
    assert.equal(
      getFriendshipRelationship({ ...pending, status: "accepted" }, 1),
      "friend",
    );
    assert.equal(getFriendshipRelationship(null, 1), "none");
    assert.equal(
      getFriendshipRelationship(
        { requesterId: 3, addresseeId: 4, status: "pending" },
        1,
      ),
      "none",
    );
    assert.equal(isFriendshipStatus("pending"), true);
    assert.equal(isFriendshipStatus("accepted"), true);
    assert.equal(isFriendshipStatus("blocked"), false);
  });

  it("resume contadores e resolve o resultado de um convite", () => {
    const summary = summarizeFriendships(
      [
        { requesterId: 1, addresseeId: 2, status: "accepted" },
        { requesterId: 3, addresseeId: 1, status: "accepted" },
        { requesterId: 3, addresseeId: 1, status: "pending" },
        { requesterId: 1, addresseeId: 4, status: "pending" },
        { requesterId: 5, addresseeId: 6, status: "accepted" },
      ],
      1,
    );

    assert.deepEqual(summary, { friends: 2, incoming: 1, outgoing: 1 });

    assert.equal(resolveFriendRequestOutcome(null, 1), "requested");
    assert.equal(
      resolveFriendRequestOutcome(
        { requesterId: 1, addresseeId: 2, status: "pending" },
        1,
      ),
      "already_pending",
    );
    assert.equal(
      resolveFriendRequestOutcome(
        { requesterId: 2, addresseeId: 1, status: "pending" },
        1,
      ),
      "accepted",
    );
    assert.equal(
      resolveFriendRequestOutcome(
        { requesterId: 1, addresseeId: 2, status: "accepted" },
        1,
      ),
      "already_friends",
    );
  });
});

describe("modelagem e migration de amizade", () => {
  it("declara o modelo com relações nomeadas e unicidade do par", () => {
    const schema = readSource("prisma/schema.prisma");

    assert.match(schema, /model Friendship \{/);
    assert.match(schema, /@@map\("friendship"\)/);
    assert.match(schema, /@@unique\(\[requesterId, addresseeId\]\)/);
    assert.match(schema, /@relation\("FriendshipRequester"/);
    assert.match(schema, /@relation\("FriendshipAddressee"/);
    assert.match(schema, /onDelete: Cascade/);
  });

  it("entrega SQL idempotente com CHECKs, FKs e índice canônico", () => {
    const sql = readSource("prisma/migrations/20261130_add_friendship.sql");

    assert.match(sql, /CREATE TABLE IF NOT EXISTS "friendship"/);
    assert.match(sql, /"requester_id" <> "addressee_id"/);
    assert.match(sql, /"status" IN \('pending', 'accepted'\)/);
    assert.match(sql, /ON DELETE CASCADE/);
    assert.match(sql, /LEAST\("requester_id", "addressee_id"\)/);
    assert.match(sql, /GREATEST\("requester_id", "addressee_id"\)/);
    assert.match(sql, /friendship_requester_id_addressee_id_key/);
    assert.match(sql, /friendship_pair_key/);
    assert.match(sql, /friendship_addressee_id_status_created_at_idx/);
  });
});

describe("APIs de amigos", () => {
  const routes = [
    "src/app/api/friends/route.ts",
    "src/app/api/friends/search/route.ts",
    "src/app/api/friends/requests/route.ts",
    "src/app/api/friends/requests/[id]/route.ts",
    "src/app/api/friends/[id]/route.ts",
  ];

  it("exige sessão e não expõe dados privados de terceiros", () => {
    for (const route of routes) {
      const source = readSource(route);

      assert.match(source, /getUsuarioId\(\)/);
      assert.doesNotMatch(source, /\bemail\b/);
      assert.doesNotMatch(source, /\bcoins\b/);
      assert.doesNotMatch(source, /\brole\b/);
    }
  });

  it("valida o alvo antes de criar a solicitação", () => {
    const source = readSource("src/app/api/friends/requests/route.ts");

    assert.match(source, /targetUserId === userId/);
    assert.match(source, /status: 400/);
    assert.match(source, /id_usuario: targetUserId/);
    assert.match(source, /status: 404/);
    assert.match(source, /acceptedAt: new Date\(\)/);
    assert.match(source, /isUniqueViolation/);
  });

  it("usa params assíncronos e restringe quem pode responder ou remover", () => {
    const requests = readSource(
      "src/app/api/friends/requests/[id]/route.ts",
    );
    const friendship = readSource("src/app/api/friends/[id]/route.ts");

    assert.match(requests, /params: Promise<\{ id: string \}>/);
    assert.match(requests, /addresseeId: userId/);
    assert.match(requests, /requesterId: userId/);
    assert.match(requests, /status: "pending"/);

    assert.match(friendship, /params: Promise<\{ id: string \}>/);
    assert.match(friendship, /status: "accepted"/);
    assert.match(friendship, /requesterId: userId/);
    assert.match(friendship, /addresseeId: userId/);
  });
});

describe("camada de dados de amigos", () => {
  it("busca somente por nome e limita resultados", () => {
    const loader = readSource("src/lib/friends-data.ts");

    assert.match(loader, /name: \{ contains: query, mode: "insensitive" \}/);
    assert.match(loader, /take: FRIENDS_SEARCH_LIMIT/);
    assert.match(loader, /id_usuario: \{ not: viewerId \}/);
  });

  it("resolve avatares pelo NextAuth sem devolver e-mail", () => {
    const loader = readSource("src/lib/friends-data.ts");

    assert.match(loader, /prisma\.user\.findMany/);
    assert.match(loader, /avatars\.get\(usuario\.email\)/);
    assert.doesNotMatch(
      loader,
      /export type FriendUserSummary = \{[^}]*\bemail\b/,
    );
  });

  it("só carrega o perfil do amigo com amizade aceita", () => {
    const loader = readSource("src/lib/friends-data.ts");

    assert.match(loader, /getAcceptedFriendship\(viewerId, targetId\)/);
    assert.match(loader, /if \(!friendship\) return null/);
    assert.match(loader, /loadProfileShowcase\(usuario\.id_usuario\)/);
  });
});

describe("páginas e navegação de amigos", () => {
  it("mantém /friends como server component protegido", () => {
    const page = readSource("src/app/friends/page.tsx");

    assert.match(page, /export const dynamic = "force-dynamic"/);
    assert.match(page, /getServerSession\(authOptions\)/);
    assert.match(page, /redirect\("\/login"\)/);
    assert.match(page, /loadFriendsOverview\(usuario\.id_usuario\)/);
    assert.match(page, /<MobileNavigation \/>/);
  });

  it("bloqueia o perfil do amigo sem amizade aceita e usa isOwner=false", () => {
    const page = readSource("src/app/friends/[id]/page.tsx");

    assert.match(page, /params: Promise<\{ id: string \}>/);
    assert.match(page, /notFound\(\)/);
    assert.match(page, /loadFriendProfile\(viewer\.id_usuario, targetId\)/);
    assert.match(page, /isOwner=\{false\}/);
    assert.match(page, /coins: 0/);
  });

  it("cria o alias /amigos e integra o card no perfil", () => {
    const alias = readSource("src/app/amigos/page.tsx");
    const profilePage = readSource("src/app/profile/page.tsx");
    const profileClient = readSource(
      "src/app/profile/_components/ProfileClient.tsx",
    );

    assert.match(alias, /redirect\("\/friends"\)/);
    assert.match(profilePage, /loadFriendsSummary/);
    assert.match(profilePage, /friendsSummary=\{friendsSummary\}/);
    assert.match(profileClient, /href="\/friends"/);
    assert.match(profileClient, /friendsSummary\.incoming/);
  });

  it("registra títulos no MobileHeader sem link na Sidebar", () => {
    const header = readSource("src/components/MobileHeader.tsx");
    const sidebar = readSource("src/components/Sidebar.tsx");

    assert.match(header, /"\/friends": \{/);
    assert.ok(header.includes("/^\\/friends\\/[^/]+\\/?$/"));
    assert.doesNotMatch(sidebar, /href="\/friends"/);
    assert.doesNotMatch(sidebar, /href="\/amigos"/);
  });
});

describe("experiência da tela de amigos", () => {
  it("usa busca com debounce, travas de duplo clique e ConfirmModal", () => {
    const client = readSource("src/app/friends/_components/FriendsClient.tsx");

    assert.match(client, /FRIENDS_SEARCH_MIN_LENGTH/);
    assert.match(client, /setTimeout\(/);
    assert.match(client, /300\)/);
    assert.match(client, /isSubmitting/);
    assert.match(client, /disabled=\{isSubmitting\}/);
    assert.match(client, /<ConfirmModal/);
    assert.match(client, /aria-pressed=\{activeTab === "friends"\}/);
  });

  it("mantém contraste nos 12 temas e layout mobile sem overflow", () => {
    const client = readSource("src/app/friends/_components/FriendsClient.tsx");

    assert.match(client, /bg-\[var\(--button\)\] text-white/);
    assert.match(client, /bg-\[var\(--buttonRed\)\]/);
    assert.match(client, /text-\[var\(--buttonRedText\)\]/);
    assert.match(client, /bg-\[var\(--bgcard\)\]/);
    assert.match(client, /text-\[var\(--text\)\]/);
    assert.match(client, /text-\[var\(--subText\)\]/);
    assert.match(client, /min-w-0 flex-1/);
    assert.match(client, /shrink-0/);
    assert.doesNotMatch(client, /[\u{1F300}-\u{1FAFF}]/u);
  });

  it("usa ConfirmModal e trava isSubmitting no perfil do amigo", () => {
    const actions = readSource(
      "src/app/friends/[id]/_components/FriendProfileActions.tsx",
    );

    assert.match(actions, /<ConfirmModal/);
    assert.match(actions, /isSubmitting/);
    assert.match(actions, /bg-\[var\(--buttonRed\)\]/);
    assert.match(actions, /text-\[var\(--buttonRedText\)\]/);
  });

  it("oculta moedas, extrato e membro desde com isOwner=false", () => {
    const showcase = readSource("src/components/profile/ProfileShowcase.tsx");

    assert.match(showcase, /isOwner && memberSinceLabel/);
    assert.match(
      showcase,
      /\{isOwner && \(\s*<div className="mt-3 flex flex-wrap items-center justify-between gap-2">/,
    );
    assert.match(
      showcase,
      /isOwner\s*\?\s*"Sua vitrine está esperando a primeira conquista"/,
    );
  });
});

describe("polimento da experiência de amigos", () => {
  it("usa type=text na busca e mantém apenas o botão customizado", () => {
    const client = readSource("src/app/friends/_components/FriendsClient.tsx");

    assert.match(client, /id="friend-search"\s*\n\s*type="text"/);
    assert.doesNotMatch(client, /type="search"/);
    assert.match(client, /aria-label="Limpar busca"/);
  });

  it("dispara friends:updated após mutações na lista e no perfil", () => {
    const client = readSource("src/app/friends/_components/FriendsClient.tsx");
    const actions = readSource(
      "src/app/friends/[id]/_components/FriendProfileActions.tsx",
    );
    const rules = readSource("src/lib/friends.ts");

    assert.match(rules, /FRIENDS_UPDATED_EVENT = "friends:updated"/);
    assert.match(client, /FRIENDS_UPDATED_EVENT/);
    assert.match(
      client,
      /window\.dispatchEvent\(new CustomEvent\(FRIENDS_UPDATED_EVENT\)\)/,
    );
    assert.match(
      actions,
      /window\.dispatchEvent\(new CustomEvent\(FRIENDS_UPDATED_EVENT\)\)/,
    );
  });

  it("expõe resumo leve e atualiza o badge do Perfil na Sidebar", () => {
    const route = readSource("src/app/api/friends/summary/route.ts");
    const sidebar = readSource("src/components/Sidebar.tsx");

    assert.match(route, /getUsuarioId\(\)/);
    assert.match(route, /loadFriendsSummary\(userId\)/);
    assert.match(route, /status: 401/);
    assert.match(route, /status: 500/);

    assert.match(sidebar, /fetch\("\/api\/friends\/summary"\)/);
    assert.match(sidebar, /FRIENDS_UPDATED_EVENT/);
    assert.match(
      sidebar,
      /window\.removeEventListener\(FRIENDS_UPDATED_EVENT, onFriendsUpdated\)/,
    );
    assert.match(sidebar, /item\.href === "\/profile"/);
    assert.match(sidebar, /badge: pendingFriendRequests/);
    assert.match(sidebar, /items=\{accountNavItemsWithBadge\}/);
  });

  it("aplica o tema ativo do amigo na vitrine sem min-h-screen", () => {
    const page = readSource("src/app/friends/[id]/page.tsx");
    const css = readSource("src/app/globals.css");

    assert.match(page, /className=\{`theme-\$\{theme\.id\}/);
    assert.doesNotMatch(page, /theme-\$\{theme\.id\}[^`]*min-h-screen/);
    assert.match(page, /isOwner=\{false\}/);
    assert.match(css, /\.theme-default\s*\{/);
    assert.match(css, /--background: #f4faff;/);
    assert.match(css, /--text: #0f2740;/);
  });
});

describe("registro dos testes", () => {
  it("inclui friends.test.ts no npm test e documenta no AGENTS.md", () => {
    const pkg = JSON.parse(readSource("package.json")) as {
      scripts: { test: string };
    };
    const agents = readSource("AGENTS.md");

    assert.match(pkg.scripts.test, /tests\/friends\.test\.ts/);
    assert.match(agents, /### Sistema de Amigos/);
    assert.match(agents, /\/api\/friends\/summary/);
    assert.match(agents, /friends:updated/);
  });
});
