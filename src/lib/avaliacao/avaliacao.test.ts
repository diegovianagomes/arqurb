import { describe, expect, it } from "vitest";
import { folhas, folhasEmOrdem, montarArvore } from "./arvore";
import { mediaFolha, notaEtapa, notaItem } from "./calculo";
import type { Etapa, Item, Nota } from "./tipos";
import { descreverSaldo, validarEstrutura } from "./validacao";

const oferta = { id: "o", nota_total: 100 };
const etapas: Etapa[] = [
  { id: "e1", oferta_id: "o", ordem: 1, nome: "Etapa 1", valor: 50, publicada: false },
  { id: "e2", oferta_id: "o", ordem: 2, nome: "Etapa 2", valor: 50, publicada: false },
];
const it_ = (id: string, etapa: string, parent: string | null, valor: number, ordem = 0): Item => ({
  id, etapa_id: etapa, parent_id: parent, tipo: parent ? "subavaliacao" : "entrega", nome: id, valor, ordem,
});

// Etapa 1: A(20) -> a1 7.5 + a2 12.5 ; B(30) -> b1(20) -> b1x 10 + b1y 10 ; b2 10
// Etapa 2: C(50) folha
const itens: Item[] = [
  it_("A", "e1", null, 20, 1),
  it_("a2", "e1", "A", 12.5, 2),
  it_("a1", "e1", "A", 7.5, 1),
  it_("B", "e1", null, 30, 2),
  it_("b1", "e1", "B", 20, 1),
  it_("b1x", "e1", "b1", 10, 1),
  it_("b1y", "e1", "b1", 10, 2),
  it_("b2", "e1", "B", 10, 2),
  it_("C", "e2", null, 50, 1),
];

describe("árvore", () => {
  it("monta e ordena, com 3 níveis", () => {
    const r = montarArvore(itens, "e1");
    expect(r.map((n) => n.id)).toEqual(["A", "B"]);
    expect(r[0].filhos.map((n) => n.id)).toEqual(["a1", "a2"]);
    expect(r[1].filhos[0].filhos.map((n) => n.id)).toEqual(["b1x", "b1y"]);
  });

  it("encontra as folhas com caminho", () => {
    expect(folhas(itens).map((i) => i.id).sort()).toEqual(["C", "a1", "a2", "b1x", "b1y", "b2"].sort());
    const f = folhasEmOrdem(montarArvore(itens, "e1"));
    expect(f.map((x) => x.item.id)).toEqual(["a1", "a2", "b1x", "b1y", "b2"]);
    expect(f[2].caminho).toEqual(["B", "b1"]);
  });
});

describe("somatório", () => {
  it("estrutura exata não tem divergência (inclusive decimais)", () => {
    expect(validarEstrutura(oferta, etapas, itens)).toEqual([]);
  });

  it("aponta item cujos filhos faltam pontos", () => {
    const alterado = itens.map((i) => (i.id === "a2" ? { ...i, valor: 10 } : i));
    const d = validarEstrutura(oferta, etapas, alterado);
    expect(d).toEqual([{ nivel: "item", ref_id: "A", nome: "A", esperado: 20, encontrado: 17.5 }]);
  });

  it("aponta etapa excedida e total do semestre", () => {
    const e = etapas.map((x) => (x.id === "e2" ? { ...x, valor: 60 } : x));
    const d = validarEstrutura(oferta, e, itens);
    expect(d.map((x) => x.nivel)).toEqual(["oferta", "etapa"]);
  });

  it("não sofre com ponto flutuante (0,1 + 0,2)", () => {
    const sub = [
      it_("P", "e2", null, 0.3),
      it_("p1", "e2", "P", 0.1),
      it_("p2", "e2", "P", 0.2),
    ];
    const d = validarEstrutura({ id: "o", nota_total: 50.3 }, [etapas[0], { ...etapas[1], valor: 0.3 }], [
      ...itens.filter((i) => i.etapa_id === "e1"),
      ...sub,
    ]);
    expect(d).toEqual([]);
  });

  it("descreve o saldo", () => {
    expect(descreverSaldo(20, 15)).toEqual({ ok: false, texto: "faltam 5,00 pts" });
    expect(descreverSaldo(20, 22)).toEqual({ ok: false, texto: "excede 2,00 pts" });
    expect(descreverSaldo(20, 20).ok).toBe(true);
  });
});

describe("cálculo", () => {
  const n = (item: string, prof: string, valor: number, aluno = "al"): Nota => ({
    id: `${item}${prof}${aluno}`, item_id: item, aluno_id: aluno, professor_id: prof, valor,
  });

  it("média parcial e completa", () => {
    const notas = [n("a1", "p1", 6), n("a1", "p2", 7)];
    expect(mediaFolha(notas, "a1", "al", 3)).toEqual({ media: 6.5, lancadas: 2, esperadas: 3, completa: false });
    expect(mediaFolha([...notas, n("a1", "p3", 7.5)], "a1", "al", 3).completa).toBe(true);
    expect(mediaFolha([], "a1", "al", 3).media).toBeNull();
  });

  it("soma médias das folhas por item e por etapa", () => {
    const profs = ["p1", "p2"];
    const notas = profs.flatMap((p, k) => [
      n("a1", p, 7 + k * 0.5),   // média 7,25
      n("a2", p, 12),            // 12
      n("b1x", p, 10),           // 10
      n("b1y", p, 8 + k),        // 8,5
      n("b2", p, 9),             // 9
    ]);
    expect(notaItem(itens, notas, "A", "al", 2)).toEqual({ nota: 19.25, completa: true });
    expect(notaItem(itens, notas, "b1", "al", 2)).toEqual({ nota: 18.5, completa: true });
    expect(notaEtapa(itens, notas, "e1", "al", 2)).toEqual({ nota: 46.75, completa: true });
    expect(notaEtapa(itens, notas, "e2", "al", 2).completa).toBe(false);
  });
});
