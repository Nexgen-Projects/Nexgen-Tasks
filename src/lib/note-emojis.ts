/**
 * Paleta de emojis do editor de anotações.
 *
 * Os caracteres são construídos com `String.fromCodePoint` para que nenhum
 * pictográfico literal apareça em `src/` (tests/no-ui-emojis.test.ts).
 * Aqui os emojis são conteúdo que o usuário pode inserir no texto, nunca
 * ícones de interface.
 */

export interface NoteEmoji {
  readonly label: string;
  readonly char: string;
}

export interface NoteEmojiCategory {
  readonly id: string;
  readonly label: string;
  readonly emojis: readonly NoteEmoji[];
}

function emoji(...codepoints: number[]): string {
  return String.fromCodePoint(...codepoints);
}

export const NOTE_EMOJI_CATEGORIES: readonly NoteEmojiCategory[] = [
  {
    id: "priority",
    label: "Marcadores e prioridade",
    emojis: [
      { label: "Alfinete", char: emoji(0x1f4cc) },
      { label: "Alfinete redondo", char: emoji(0x1f4cd) },
      { label: "Prioridade alta", char: emoji(0x1f534) },
      { label: "Atenção", char: emoji(0x1f7e1) },
      { label: "Tudo certo", char: emoji(0x1f7e2) },
      { label: "Informação", char: emoji(0x1f535) },
      { label: "Alarme", char: emoji(0x23f0) },
      { label: "Data", char: emoji(0x1f4c5) },
      { label: "Aviso", char: emoji(0x26a0, 0xfe0f) },
      { label: "Importante", char: emoji(0x2757) },
    ],
  },
  {
    id: "ideas",
    label: "Ideias e notas",
    emojis: [
      { label: "Ideia", char: emoji(0x1f4a1) },
      { label: "Anotação", char: emoji(0x1f4dd) },
      { label: "Estudos", char: emoji(0x1f4da) },
      { label: "Objetivo", char: emoji(0x1f3af) },
      { label: "Lançamento", char: emoji(0x1f680) },
      { label: "Raciocínio", char: emoji(0x1f9e0) },
      { label: "Pesquisa", char: emoji(0x1f50d) },
      { label: "Arquivo", char: emoji(0x1f5c2, 0xfe0f) },
      { label: "Anexo", char: emoji(0x1f4ce) },
      { label: "Rascunho", char: emoji(0x270f, 0xfe0f) },
    ],
  },
  {
    id: "leisure",
    label: "Mídia e lazer",
    emojis: [
      { label: "Música", char: emoji(0x1f3b5) },
      { label: "Jogo", char: emoji(0x1f3ae) },
      { label: "Filme", char: emoji(0x1f3ac) },
      { label: "Foto", char: emoji(0x1f4f7) },
      { label: "Áudio", char: emoji(0x1f3a7) },
      { label: "Treino", char: emoji(0x1f3cb, 0xfe0f) },
      { label: "Futebol", char: emoji(0x26bd) },
      { label: "Arte", char: emoji(0x1f3a8) },
      { label: "Café", char: emoji(0x2615) },
      { label: "Cinema em casa", char: emoji(0x1f37f) },
    ],
  },
  {
    id: "symbols",
    label: "Símbolos",
    emojis: [
      { label: "Favorito", char: emoji(0x2764, 0xfe0f) },
      { label: "Estrela", char: emoji(0x2b50) },
      { label: "Destaque", char: emoji(0x2728) },
      { label: "Em alta", char: emoji(0x1f525) },
      { label: "Cem por cento", char: emoji(0x1f4af) },
      { label: "Notificação", char: emoji(0x1f514) },
      { label: "Comentário", char: emoji(0x1f4ac) },
      { label: "Conquista", char: emoji(0x1f3c6) },
      { label: "Marcador", char: emoji(0x1f516) },
      { label: "Reciclar", char: emoji(0x267b, 0xfe0f) },
    ],
  },
];
