/**
 * Utilitário para tratamento e busca flexível de números de tombamento/patrimônio.
 * Trata o padrão institucional onde números de 3, 4 ou 5 dígitos possuem
 * zeros à esquerda para totalizar 6 dígitos na plaqueta/código de barras.
 * Exemplo: '4164' <-> '004164', '523' <-> '000523'
 */

export function getAssetNumberVariants(input: string): string[] {
  const trimmed = String(input || "").trim();
  if (!trimmed) return [];

  const variants = new Set<string>();
  variants.add(trimmed);

  // Se o tombamento for puramente numérico
  if (/^\d+$/.test(trimmed)) {
    // 1. Versão sem zeros à esquerda (ex: "004164" -> "4164")
    const withoutZeros = trimmed.replace(/^0+/, "") || "0";
    variants.add(withoutZeros);

    // 2. Versão com zeros à esquerda completando 6 dígitos (padrão plaqueta)
    if (withoutZeros.length <= 6) {
      variants.add(withoutZeros.padStart(6, "0"));
    }
  }

  return Array.from(variants);
}
