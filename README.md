# loja-web

Tela da loja da Loja Demo, um varejo fictício. Código de demonstração. Site estático em `site/`, servido por
S3 + CloudFront.

- **Build:** o builder confiável da organização empacota `site/` e publica como artefato OCI no GHCR, com a
  proveniência assinada pelo digest (`aipdlc-checks`, `build.yml` com `tipo: site`).
- **Deploy:** só por plano de release (G4) aprovado. A release no ar é o *origin path* da distribuição.

Todo PR pertence a uma UoW: o id vai no nome do branch (`uow-loja-2026-0209/tela`) ou no trailer `Correlation-Id`
dos commits. Commits feitos com agente levam o trailer `Agent-Session`.
