# Contas, perfis e sincronização do casal (Firebase, gratuito)

Cada pessoa entra com a **própria conta Google**, cria seu perfil (nome e foto) e as duas se conectam ao **mesmo casal** por um código de convite. Faça a configuração abaixo **uma vez**.

## 1. Criar o projeto
1. https://console.firebase.google.com → **Adicionar projeto** (ex.: `financas-casal`). Pode desativar o Google Analytics.

## 2. Ligar o login com Google
1. **Build → Authentication → Começar → Método de login → Google → Ativar** (escolha um e-mail de suporte) → **Salvar**.

## 3. Criar o banco Firestore
1. **Build → Firestore Database → Criar banco de dados** (modo produção).
2. Aba **Regras**: substitua tudo por isto e **Publicar**:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // ponteiro "qual casal eu uso" — só o próprio usuário
    match /users/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }

    match /couples/{id} {
      // só membros leem
      allow get: if request.auth != null && request.auth.uid in resource.data.members;

      // quem cria entra como único membro
      allow create: if request.auth != null
        && request.resource.data.members.size() == 1
        && request.resource.data.members[0] == request.auth.uid;

      allow update: if request.auth != null && (
        // membros editam (no máximo 2 pessoas, ninguém é removido)
        ( request.auth.uid in resource.data.members
          && request.resource.data.members.size() <= 2
          && request.resource.data.members.hasAll(resource.data.members) )
        ||
        // quem tem o código entra como 2º membro (só o campo members muda)
        ( resource.data.members.size() == 1
          && request.resource.data.members.size() == 2
          && request.resource.data.members.hasAll(resource.data.members)
          && request.auth.uid in request.resource.data.members
          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['members']) )
      );

      allow delete, list: if false;
    }
  }
}
```

## 4. Pegar a configuração do app
1. **Configurações do projeto (engrenagem) → Seus apps → `</>` (Web)** → registre o app (sem Hosting).
2. Cole o `firebaseConfig` em `firebase-config.js`, trocando `window.FIREBASE_CONFIG = null;` por:

```js
window.FIREBASE_CONFIG = { apiKey: "...", authDomain: "...", projectId: "...", appId: "..." };
```
(Essa chave **não é segredo**; a proteção vem do login e das regras acima.)

3. **Authentication → Configurações → Domínios autorizados**: adicione `SEU-USUARIO.github.io`.
4. Commit + push; aguarde o GitHub Pages atualizar.

## 5. Conectar o casal
1. **Pessoa 1**: Ajustes → *Entrar com Google* → informe nome (e foto, se quiser) → **Criar casal e gerar convite** → envie o código à pessoa 2.
2. **Pessoa 2**: Ajustes → *Entrar com Google* → nome/foto → cole o código → **Entrar no casal**.
3. Pronto: lançamentos, metas e categorias sincronizam em tempo real; o campo **Quem** usa o perfil de cada um, com foto nos lançamentos.

## Como funciona / cuidados
- A pessoa 1 (quem criou) é a "pessoa 0" e a pessoa 2 é a "pessoa 1" nos lançamentos; o casal tem no máximo 2 membros.
- Se os dois editarem o mesmo lançamento, vale a edição mais recente; lançamentos diferentes se somam; exclusões sincronizam.
- Quem entra no casal **mescla** os lançamentos que já tinha neste aparelho com os do casal. Se for testar com "Carregar exemplo", apague antes de conectar.
- A foto é reduzida para 96×96 px e guardada junto do casal (sem Firebase Storage).
- O código de convite só permite entrar enquanto houver vaga (casal com 1 membro). Depois de completo, ele não dá mais acesso.
- O app funciona offline; ao voltar a conexão, as alterações são enviadas.
- Limite do Firestore: ~1 MB por documento.
- Dados financeiros ficam no seu projeto Firebase, não no GitHub.
