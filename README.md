<a id="readme-top"></a>

[![Stargazers][stars-shield]][stars-url]
[![Issues][issues-shield]][issues-url]
[![License][license-shield]][license-url]

<br />
<div align="center">
  <a href="https://github.com/Nadizin/faculdade-hub">
    <img src="public/icon.svg" alt="Logo Faculdade Hub" width="80" height="80">
  </a>

  <h3 align="center">Faculdade Hub</h3>

  <p align="center">
    Dashboard acadêmica em tema AMOLED conectada à API oficial do Moodle Mobile, pronta para Docker e ZimaOS.
    <br />
    <a href="https://github.com/Nadizin/faculdade-hub"><strong>Explorar repositório »</strong></a>
    <br />
    <br />
    <a href="https://github.com/Nadizin/faculdade-hub/issues/new?labels=bug">Reportar Bug</a>
    &middot;
    <a href="https://github.com/Nadizin/faculdade-hub/issues/new?labels=enhancement">Sugerir Melhoria</a>
  </p>
</div>

<details>
  <summary>Índice</summary>
  <ol>
    <li>
      <a href="#sobre-o-projeto">Sobre o Projeto</a>
      <ul>
        <li><a href="#feito-com">Feito Com</a></li>
      </ul>
    </li>
    <li>
      <a href="#comecando">Começando</a>
      <ul>
        <li><a href="#pre-requisitos">Pré-requisitos</a></li>
        <li><a href="#instalacao">Instalação</a></li>
      </ul>
    </li>
    <li><a href="#uso">Uso</a></li>
    <li><a href="#estrutura-do-projeto">Estrutura do Projeto</a></li>
    <li><a href="#licenca">Licença</a></li>
    <li><a href="#contato">Contato</a></li>
  </ol>
</details>

## Sobre o Projeto

<p align="center">
  <img src="public/screenshot.png" alt="Faculdade Hub Desktop" width="72%" />
  &nbsp;
  <img src="public/screenshot-mobile.png" alt="Faculdade Hub Mobile" width="23%" />
</p>

O **Faculdade Hub** é uma dashboard acadêmica minimalista feita em Node.js puro, sem dependências externas, que usa a API oficial do **Moodle Mobile App (`moodle_mobile_app`)** para reunir prazos, matérias, notas e materiais em uma interface **AMOLED Matrix Monochrome**.

O que ele faz na prática:
- **Configuração na tela inicial**: você cola a URL do Moodle da instituição e o seu `wstoken` (ou o link `moodlemobile://token=...`) e tudo fica salvo localmente em `/app/data`.
- **Radar de prioridades e abas por tipo**: separa automaticamente `Todas`, `APs / Questionários` e `Atividades & Trabalhos`, com filtros para `A Fazer`, `Atrasadas`, `Urgentes <48h`, `Esta Semana`, `Sem Prazo Fixo`, `Concluídas`, `It's Over` (prazos encerrados) e `Todas Faltando`.
- **Modo Foco nas matérias**: esconde rótulos secundários dentro das disciplinas para destacar apenas pendências, provas, PDFs (com visualizador integrado), fóruns e boletim de notas.
- **Calendário por cores**: marca datas de início em verde, prazos abertos em vermelho e datas encerradas em preto.
- **Ocultar itens e exportar Auth**: permite esconder atividades ou matérias com um clique e exportar as credenciais em `.json` ou `.env`.

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

### Feito Com

* [![Node.js][node-shield]][node-url]
* [![JavaScript][js-shield]][js-url]
* [![Docker][docker-shield]][docker-url]

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

## Começando

### Pré-requisitos

- Docker e Docker Compose (ou Node.js 18+ para rodar localmente).

### Instalação

1. Clone o repositório:
   ```bash
   git clone https://github.com/Nadizin/faculdade-hub.git
   cd faculdade-hub
   ```
2. Suba com Docker Compose:
   ```bash
   docker compose up -d --build
   ```

Se preferir rodar direto com Node.js:
```bash
npm start
```

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

## Uso

Depois de subir o projeto, abra `http://localhost:3080` no navegador. No primeiro acesso, informe a URL do Moodle e o seu `wstoken` na tela inicial (ou configure pelas variáveis `MOODLE_URL`, `MOODLE_TOKEN` e `MOODLE_PRIVATE_TOKEN` no `.env`).

Para quem usa ZimaOS ou CasaOS, o repositório já traz o arquivo `zimaos-compose.yml` pronto para importação.

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

## Estrutura do Projeto

```text
├── public/              # Frontend estático (HTML, CSS, JS, icon.svg, screenshot.png e screenshot-mobile.png)
├── server.js            # Servidor HTTP em Node.js puro e cliente Moodle Mobile API
├── Dockerfile           # Imagem baseada em node:22-alpine
├── docker-compose.yml   # Configuração padrão na porta 3080
├── zimaos-compose.yml   # Manifesto pronto para ZimaOS / CasaOS
└── .env.example         # Exemplo de variáveis MOODLE_URL e tokens
```

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

## Licença

Distribuído sob a licença **MIT**, conforme especificado em `package.json`.

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

## Contato

Nadizin - [GitHub](https://github.com/Nadizin)

Link do Projeto: [https://github.com/Nadizin/faculdade-hub](https://github.com/Nadizin/faculdade-hub)

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

<!-- MARKDOWN LINKS & IMAGES -->
[stars-shield]: https://img.shields.io/github/stars/Nadizin/faculdade-hub.svg?style=for-the-badge
[stars-url]: https://github.com/Nadizin/faculdade-hub/stargazers
[issues-shield]: https://img.shields.io/github/issues/Nadizin/faculdade-hub.svg?style=for-the-badge
[issues-url]: https://github.com/Nadizin/faculdade-hub/issues
[license-shield]: https://img.shields.io/badge/License-MIT-green.svg?style=for-the-badge
[license-url]: ./package.json
[node-shield]: https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white
[node-url]: https://nodejs.org/
[js-shield]: https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black
[js-url]: https://developer.mozilla.org/docs/Web/JavaScript
[docker-shield]: https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white
[docker-url]: https://www.docker.com/
[product-screenshot]: public/screenshot.png
