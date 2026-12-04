import { expect, test, type Browser, type Page } from "@playwright/test";

const SENHA = process.env.SEED_PASSWORD ?? "Atelie2026teste";
const OFERTA = "20000000-0000-4000-a000-000000000001";

async function logar(browser: Browser, email: string): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(SENHA);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL("**/ofertas");
  await page.goto(`/ofertas/${OFERTA}/lancamento`);
  await expect(page.getByText("Ao vivo")).toBeVisible({ timeout: 15_000 });
  return page;
}

test("nota lançada por um professor aparece para o outro sem recarregar", async ({ browser }) => {
  const ana = await logar(browser, "prof1@atelie.test");
  const bruno = await logar(browser, "prof2@atelie.test");

  const valor = (1 + Math.floor(Math.random() * 4) + 0.5).toFixed(1); // 1,5 a 4,5
  const campoAna = ana.getByLabel("Nota de Elisa Aluna em Orientação 2");
  await campoAna.fill(valor.replace(".", ","));
  await campoAna.press("Enter");
  await expect(ana.locator("td", { has: campoAna }).getByText("✓")).toBeVisible();

  // Bruno vê a nota da Ana na mesma célula, sem reload
  const celulaBruno = bruno.locator("td", { has: bruno.getByLabel("Nota de Elisa Aluna em Orientação 2") });
  await expect(celulaBruno).toContainText(`Ana ${valor.replace(".", ",")}0`, { timeout: 10_000 });
});

test("nota acima do valor do item mostra erro na célula", async ({ browser }) => {
  const ana = await logar(browser, "prof1@atelie.test");
  const campo = ana.getByLabel("Nota de Felipe Aluno em Orientação 3");
  await campo.fill("9");
  await campo.press("Enter");
  await expect(ana.locator("td", { has: campo }).getByRole("alert")).toContainText("Use um número de 0 a 5,00");
});
