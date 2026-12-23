# Finanças a Dois

Site/app (PWA) de finanças para casal: controle mensal, metas por categoria e resumo do ano.
HTML + CSS + JS puro, sem etapa de build. A sincronização do casal usa Firebase (login Google + Firestore); veja `SYNC.md`.

## Como publicar no GitHub Pages
1. Crie um repositório no GitHub e envie estes arquivos na raiz (`git init`, `git add .`, `git commit`, `git push`).
2. No repositório: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`**.
3. Em ~1 minuto o site fica em `https://SEU-USUARIO.github.io/NOME-DO-REPO/`.
4. No celular, abra o link e use **"Adicionar à tela inicial"** para instalar como app.

> Use um repositório **privado** só se seu plano permitir Pages privado; os dados financeiros **não** vão para o GitHub (ficam no navegador e, com o casal conectado, no Firebase), então o repositório público contém apenas o código.

## Dados
Ficam no `localStorage` do navegador. Use **Ajustes → Exportar/Importar backup** para levar os dados de um aparelho ao outro.
Com o casal conectado (Ajustes → Entrar com Google), os dados sincronizam automaticamente entre os dois celulares; nesse caso, **Apagar tudo** e **Importar backup** valem para os dois.

## Funcionalidades
- Dashboard mensal: saldo acumulado, receitas, despesas, resultado, saldo do mês anterior, resumo individual, contas em aberto e gráfico por categoria.
- Lançamentos: receitas/despesas, quem pagou (pessoa 1, 2 ou casal — dividido 50/50), pago/em aberto, repetição por N meses (parcelas/recorrentes).
- Metas de gasto mensal por categoria, com barra de progresso.
- Resumo do ano: totais, taxa de poupança, médias, mês mais caro/econômico, categoria que mais pesa, maior despesa, gráfico mensal, evolução do saldo e tabela mês a mês.
- Backup em JSON e dados de exemplo (Ajustes → Carregar exemplo).

Publicação no GitHub Pages.v