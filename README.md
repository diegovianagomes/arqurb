# Ateliê · Avaliação

Sistema de avaliação para disciplinas de ateliê, com 2 ou 3 professores por oferta.

- Cada oferta (disciplina + semestre) tem **2 etapas**. Cada etapa tem **entregas** e **orientações pontuadas**, divididas em **sub-avaliações** com quantos níveis forem necessários.
- **Somatório obrigatório e exato**: as sub-avaliações somam o valor do item, os itens somam o valor da etapa e as duas etapas somam o total do semestre. A estrutura só fecha quando tudo bate.
- **Nota = média de todos os professores** em cada sub-avaliação. As médias somam por item, por etapa e no semestre, e o cálculo oficial é feito no banco.
- **Notas ao vivo**: o lançamento de um professor aparece na tela dos colegas em segundos, pelo Supabase Realtime.
- **Alunos** entram só para ler o boletim, e só das etapas publicadas.

## Stack
Next.js 15 (App Router, Server Actions) · TypeScript · Tailwind · Supabase (Postgres, Auth, Realtime, RLS) · Zod · Vitest · Playwright · pgTAP.

## Rodar localmente
Pré-requisitos: Node 22 e Docker Desktop aberto.

```powershell
npm install
npx supabase start          # sobe Postgres, Auth e Realtime locais
npx supabase status         # copie a anon key e a service_role key
copy .env.example .env.local   # preencha as chaves
npm run dev                 # http://localhost:3000
```

O `supabase start` aplica as migrations e o `supabase/seed.sql`, que cria usuários de teste (admin, 3 professores e 4 alunos, com a senha em `.env.example`), uma oferta em lançamento e outra em rascunho.

## Testes
```powershell
npm test            # Vitest: árvore, somatório e médias
npm run test:db     # pgTAP: RLS, triggers e regras do banco
npm run test:e2e    # Playwright: dois professores ao mesmo tempo
```

## Fluxo da oferta
`rascunho` → **Fechar estrutura** (exige somas exatas e equipe completa) → `estrutura_fechada` → **Abrir lançamento** → `em_lancamento` → **Encerrar** → `encerrada`.

## Segurança
- RLS em todas as tabelas, e um teste falha se alguma ficar sem.
- A `service_role` só é usada no servidor. O navegador recebe apenas a chave `anon`.
- Não há cadastro público: a administração cria as contas, e a pessoa troca a senha provisória no primeiro acesso.
- Admin com MFA (TOTP) obrigatório, e a exigência é conferida também no banco (`aal2`). Em dev, o seed desliga essa exigência em `config_seguranca`.
- `professor_id` vem sempre do usuário logado. Cada professor só altera as próprias notas.
- Auditoria em `notas_historico`. Cabeçalhos CSP, HSTS e frame-ancestors em `next.config.ts`.

## Produção
1. Crie um projeto no Supabase Cloud e rode `npx supabase link` e `npx supabase db push`. Não rode o seed.
2. No painel do Auth: desligue o signup, defina a política de senha (10+ caracteres, maiúscula, minúscula e número), ligue a proteção contra senhas vazadas e o TOTP.
3. Crie o primeiro admin pelo painel com `app_metadata = {"papel":"admin","trocar_senha":true}`.
4. Faça o deploy na Vercel com `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`.
