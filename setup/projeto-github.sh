#!/usr/bin/env bash
# Na raiz do repositório, com Bash, jq e GitHub CLI autenticado com escopo project:
#   gh auth refresh -h github.com -s project
#   bash setup/projeto-github.sh
# Opcional: REPO=dono/repositorio PROJECT_TITLE="Meu painel" bash setup/projeto-github.sh
# Execute de novo para importar novas issues. Cartões com status definido são preservados.
set -euo pipefail

for ferramenta in gh jq; do
  command -v "$ferramenta" >/dev/null || { echo "Instale $ferramenta para continuar." >&2; exit 1; }
done

repositorio=$(gh repo view ${REPO:+"$REPO"} --json nameWithOwner,projectsV2)
nome_completo=$(jq -er '.nameWithOwner' <<<"$repositorio")
dono=${nome_completo%%/*}
nome=${nome_completo#*/}
titulo=${PROJECT_TITLE:-$nome}

projeto=$(gh project list --owner "$dono" --closed --limit 10000 --format json |
  jq -c --arg titulo "$titulo" '
    if .totalCount > (.projects | length) then error("Lista de projetos incompleta.") else .projects end
    | map(select(.title == $titulo))
    | if length > 1 then error("Há mais de um projeto com esse nome. Use um título único.")
      elif .[0].closed then error("O projeto está fechado. Reabra-o ou escolha outro título.")
      else .[0] // empty end')
if [[ -z $projeto ]]; then
  projeto=$(gh project create --owner "$dono" --title "$titulo" --format json)
fi
numero=$(jq -er '.number' <<<"$projeto")
id_projeto=$(jq -er '.id' <<<"$projeto")
if ! jq -e --arg id "$id_projeto" 'any(.projectsV2 | .. | objects; (.id // .ID) == $id)' <<<"$repositorio" >/dev/null; then
  gh project link "$numero" --owner "$dono" --repo "$nome"
fi

campo=$(gh project field-list "$numero" --owner "$dono" --limit 100 --format json |
  jq -ce '.fields[] | select(.name == "Status")')
id_campo=$(jq -er '.id' <<<"$campo")
opcao_status() {
  jq -er --arg filtro "$1" '
    first(.options[] | select(.name | test($filtro; "i")) | .id)
    // error("Confira as opções Todo e Done do campo Status.")' <<<"$campo"
}
pendente=$(opcao_status '^(to ?do|a fazer|pendente)$')
concluida=$(opcao_status '^(done|conclu[íi]d[oa])$')

# Compare URLs completas, pois um projeto pode conter issues de mais de um repositório.
cartoes=$(gh project item-list "$numero" --owner "$dono" --limit 10000 --format json |
  jq -c 'if .totalCount > (.items | length) then error("Lista de cartões incompleta.") else .items end
    | map(select(.content.url) | {key: .content.url, value: {id, status}}) | from_entries')
issues=$(gh issue list --repo "$nome_completo" --state all --limit 10001 --json url,state)
fila=$(printf '%s\n%s\n' "$cartoes" "$issues" | jq -rs '
  .[0] as $cartoes | .[1] | if length > 10000 then error("Mais de 10 mil issues.") else .[] end
  | $cartoes[.url] as $cartao | select(($cartao.status // "") == "")
  | [.url, .state, $cartao.id] | @tsv')

while IFS=$'\t' read -r url estado id_cartao; do
  [[ -n $url ]] || continue
  if [[ -z $id_cartao ]]; then
    id_cartao=$(gh project item-add "$numero" --owner "$dono" --url "$url" --format json | jq -er '.id')
  fi
  opcao=$pendente
  if [[ $estado == CLOSED ]]; then opcao=$concluida; fi
  gh project item-edit --project-id "$id_projeto" --id "$id_cartao" \
    --field-id "$id_campo" --single-select-option-id "$opcao"
done <<<"$fila"

jq -r '.url' <<<"$projeto"
