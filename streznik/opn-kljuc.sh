#!/usr/bin/env bash
# Faza 2 (pogoji OPN): ključ za Claude API shrani v Google Secret Manager in ga da strežniku.
# Zagon v Cloud Shell:  bash opn-kljuc.sh <ID-projekta>
# Ključ ustvariš v Anthropic Console (console.anthropic.com → API Keys); plačuje se po porabi.
set -euo pipefail
PROJEKT="${1:?Podaj ID Google Cloud projekta}"
IME="anthropic-api-key"
TEK_SA="obdelava-parcel@$PROJEKT.iam.gserviceaccount.com"
gcloud config set project "$PROJEKT" >/dev/null

read -rsp "› Prilepi ključ Claude API (sk-ant-...) in pritisni Enter: " KLJUC; echo
if gcloud secrets describe "$IME" >/dev/null 2>&1; then
  printf %s "$KLJUC" | gcloud secrets versions add "$IME" --data-file - >/dev/null
else
  printf %s "$KLJUC" | gcloud secrets create "$IME" --replication-policy automatic --data-file - >/dev/null
fi
unset KLJUC
gcloud secrets add-iam-policy-binding "$IME" \
  --member "serviceAccount:$TEK_SA" --role roles/secretmanager.secretAccessor >/dev/null
cat <<KONEC

Shranjeno. V GitHub → zorctomaz/novogradnja → Settings → Secrets and variables → Actions → Variables
dodaj  ANTHROPIC_SKRIVNOST = $IME  in znova poženi Actions → Strežnik.
KONEC
