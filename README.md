# 🎓 Faculdade Hub — Moodle Mobile API Dashboard (Docker / ZimaOS)

Dashboard acadêmica minimalista em tema **AMOLED Matrix Monochrome / Cyber Gray**, construída em Node.js puro (**zero dependências externas**) usando a API oficial do **Moodle Mobile App (`moodle_mobile_app`)**.

---

## ✨ Recursos

- **🔑 Configuração Instantânea na Tela Inicial**: Ao abrir o aplicativo pela primeira vez, basta colar a URL do Moodle da sua instituição e o seu `wstoken` (ou link `moodlemobile://token=...`) — o app salva automaticamente suas credenciais localmente no volume `/app/data`.
- **📊 Visão Geral & Radar de Prioridades**: Resumo em tempo real das tarefas pendentes, atrasadas/urgentes, matérias ativas e notificações.
- **📝 Abas Separadas por Tipo**:
  - **📋 Todas** (visão geral)
  - **📝 APs / Questionários**
  - **📤 Atividades & Trabalhos**
  - Sub-abas internas: `A Fazer`, `Atrasadas`, `Urgentes <48h`, `Esta Semana`, `Sem Prazo Fixo`, `Concluídas`, `💀 It's Over` (prazos encerrados onde o Moodle bloqueou envio) e `Todas Faltando`.
- **🙈 Sistema Simples de Ocultar / Desocultar**: Oculte atividades ou matérias com 1 clique e restaure quando quiser pelo menu **🙈 Itens Ocultos**.
- **📚 Modo Foco nas Matérias**: Filtra automaticamente rótulos e conteúdos secundários dentro de cada disciplina, mostrando somente pendências, provas, PDFs/materiais essenciais e fóruns — com visualizador integrado de PDFs e boletim de notas.
- **📅 Calendário com Codificação de Cores**:
  - **🟢 Verde**: Datas de início / abertura
  - **🔴 Vermelho**: Prazos que ainda vão acabar
  - **⚫ Preto**: Datas que já passaram (mostrando início original, término e tempo decorrido)
- **💾 Exportação de Arquivo Auth (`.json` / `.env`)**: Exporte um arquivo completo contendo URL, endpoints REST/Upload, token e User ID para usar em outras automações ou scripts.

---

## 🚀 Como Rodar

### Opção 1: Docker Compose Padrão
```bash
docker compose up -d --build
```
Acesse em `http://localhost:3080`.

### Opção 2: ZimaOS / CasaOS (Sem precisar de build)
1. Copie os arquivos do repositório (`server.js`, `package.json`, `public/`) para `/DATA/AppData/faculdade-hub`.
2. Na dashboard do ZimaOS, clique em **`+`** → **Install a customized app** → **Import**.
3. Importe o arquivo `zimaos-compose.yml` e confirme.
4. Acesse em `http://<IP-DO-SEU-ZIMAOS>:8780` e cole a URL do Moodle e seu Token na tela inicial.

### Opção 3: Localmente com Node.js (v18+)
```bash
node server.js
```
Acesse em `http://localhost:3080`.
