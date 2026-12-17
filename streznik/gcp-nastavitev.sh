#!/usr/bin/env bash
# Enkratna nastavitev Google Cloud za strežnik za obdelavo parcel.
# Poženi v Google Cloud Shell (console.cloud.google.com → ikona >_ desno zgoraj):
#
#   bash gcp-nastavitev.sh <ID-projekta>
#
# Naredi: vklopi API-je, ustvari repozitorij slik, servisna računa (za zagon in za
# GitHub objavo), shrani Supabase skrivni ključ v Secret Manager in izpiše ključ za GitHub.
set -euo pipefail

PROJEKT="${1:?Uporaba: bash gcp-nastavitev.sh <ID-projekta>}"
REGIJA="${REGIJA:-europe-west3}"
TEK="obdelava-parcel"          # servisni račun, s katerim teče strežnik
OBJAVA="github-objava"         # servisni račun, s katerim GitHub objavlja

gcloud config set project "$PROJEKT" >/dev/null
echo "› API-ji"
gcloud services enable run.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com iam.googleapis.com

echo "› Repozitorij slik"
gcloud artifacts repositories describe novogradnja --location "$REGIJA" >/dev/null 2>&1 ||
  gcloud artifacts repositories create novogradnja --repository-format docker --location "$REGIJA" \
    --description "Strežnik za obdelavo parcel"
# hrani le zadnjih 10 slik, da prostor ne raste
gcloud artifacts repositories set-cleanup-policies novogradnja --location "$REGIJA" --policy - <<'JSON' >/dev/null
[{"name":"zadnjih-10","action":{"type":"Keep"},"mostRecentVersions":{"keepCount":10}},
 {"name":"brisi-stare","action":{"type":"Delete"},"condition":{"olderThan":"30d"}}]
JSON

echo "› Servisna računa"
for SA in "$TEK" "$OBJAVA"; do
  gcloud iam service-accounts describe "$SA@$PROJEKT.iam.gserviceaccount.com" >/dev/null 2>&1 ||
    gcloud iam service-accounts create "$SA" --display-name "$SA"
done
TEK_SA="$TEK@$PROJEKT.iam.gserviceaccount.com"
OBJAVA_SA="$OBJAVA@$PROJEKT.iam.gserviceaccount.com"
for VLOGA in roles/run.admin roles/artifactregistry.writer; do
  gcloud projects add-iam-policy-binding "$PROJEKT" --member "serviceAccount:$OBJAVA_SA" --role "$VLOGA" \
    --condition None >/dev/null
done
# objava sme zagnati storitev kot TEK (ne kot katerikoli račun)
gcloud iam service-accounts add-iam-policy-binding "$TEK_SA" \
  --member "serviceAccount:$OBJAVA_SA" --role roles/iam.serviceAccountUser >/dev/null

echo "› Supabase skrivni ključ (Supabase → Project Settings → API Keys → Secret keys → default, sb_secret_…)"
read -rsp "  Prilepi ključ in pritisni Enter: " KLJUC; echo
if gcloud secrets describe supabase-service-role-key >/dev/null 2>&1; then
  printf %s "$KLJUC" | gcloud secrets versions add supabase-service-role-key --data-file - >/dev/null
else
  printf %s "$KLJUC" | gcloud secrets create supabase-service-role-key --replication-policy automatic --data-file - >/dev/null
fi
unset KLJUC
gcloud secrets add-iam-policy-binding supabase-service-role-key \
  --member "serviceAccount:$TEK_SA" --role roles/secretmanager.secretAccessor >/dev/null

echo "› Ključ za GitHub"
gcloud iam service-accounts keys create gcp-kljuc.json --iam-account "$OBJAVA_SA"
cat <<KONEC

Nastavljeno. Zdaj v GitHub → zorctomaz/novogradnja → Settings → Secrets and variables → Actions:
  Secret   GCP_SA_KEY   = celotna vsebina datoteke gcp-kljuc.json (cat gcp-kljuc.json)
  Variable GCP_PROJEKT  = $PROJEKT
Nato datoteko izbriši:  rm gcp-kljuc.json
KONEC
