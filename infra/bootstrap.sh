#!/usr/bin/env bash
# One-time GCP setup that has to exist before Terraform can run. Safe to re-run.
#
#   ROLE_B_EMAILS="a@psu.ac.th" ROLE_C_EMAILS="b@psu.ac.th" infra/bootstrap.sh
#
# Env: PROJECT, REGION, DR_REGION, BUDGET_THB, ROLE_B_EMAILS, ROLE_C_EMAILS (space-separated; empty skips that role).
set -euo pipefail

PROJECT=${PROJECT:-even-aloe-517103-q3}
REGION=${REGION:-asia-southeast1}
BUDGET_THB=${BUDGET_THB:-10000}  # ~ the 300 USD trial credit; adjust to what the Billing page shows
STATE_BUCKET="gs://${PROJECT}-tfstate"
DR_REGION=${DR_REGION:-asia-east1}
DR_BUCKET="gs://${PROJECT}-dr"

gcloud config set project "$PROJECT" >/dev/null

echo "== APIs"
gcloud services enable \
  run.googleapis.com sqladmin.googleapis.com compute.googleapis.com servicenetworking.googleapis.com \
  artifactregistry.googleapis.com secretmanager.googleapis.com cloudbuild.googleapis.com \
  pubsub.googleapis.com cloudfunctions.googleapis.com eventarc.googleapis.com \
  monitoring.googleapis.com logging.googleapis.com iam.googleapis.com \
  cloudresourcemanager.googleapis.com cloudbilling.googleapis.com billingbudgets.googleapis.com \
  storage.googleapis.com cloudscheduler.googleapis.com workflows.googleapis.com

echo "== Terraform state bucket $STATE_BUCKET"
gcloud storage buckets describe "$STATE_BUCKET" >/dev/null 2>&1 ||
  gcloud storage buckets create "$STATE_BUCKET" --location="$REGION" --uniform-bucket-level-access
gcloud storage buckets update "$STATE_BUCKET" --versioning >/dev/null

echo "== Service accounts (roles are granted by Terraform)"
for sa in ctf-web ctf-api ctf-build; do
  gcloud iam service-accounts describe "$sa@$PROJECT.iam.gserviceaccount.com" >/dev/null 2>&1 ||
    gcloud iam service-accounts create "$sa" --display-name="coe-ctf $sa"
done

grant() { # grant <email> <role>...
  local who=$1; shift
  for role in "$@"; do
    gcloud projects add-iam-policy-binding "$PROJECT" --member="user:$who" --role="$role" \
      --condition=None >/dev/null
  done
  echo "granted $who: $*"
}

echo "== DR bucket $DR_BUCKET (Cloud SQL exports, kept 7 days)"
gcloud storage buckets describe "$DR_BUCKET" >/dev/null 2>&1 ||
  gcloud storage buckets create "$DR_BUCKET" --location="$DR_REGION" --uniform-bucket-level-access
LIFECYCLE=$(mktemp); printf '{"rule":[{"action":{"type":"Delete"},"condition":{"age":7}}]}' > "$LIFECYCLE"
gcloud storage buckets update "$DR_BUCKET" --lifecycle-file="$LIFECYCLE" --public-access-prevention >/dev/null

echo "== DR export service account (Cloud Scheduler -> Workflows -> Cloud SQL export)"
DR_SA="ctf-dr@$PROJECT.iam.gserviceaccount.com"
gcloud iam service-accounts describe "$DR_SA" >/dev/null 2>&1 ||
  gcloud iam service-accounts create ctf-dr --display-name="coe-ctf daily DR export"
# No predefined role is this narrow: cloudsql.viewer cannot export, cloudsql.editor can change the instance.
gcloud iam roles describe ctfSqlExport --project="$PROJECT" >/dev/null 2>&1 ||
  gcloud iam roles create ctfSqlExport --project="$PROJECT" --title="coe-ctf Cloud SQL export" \
    --permissions=cloudsql.instances.get,cloudsql.instances.export >/dev/null
for role in "projects/$PROJECT/roles/ctfSqlExport" roles/workflows.invoker; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$DR_SA" --role="$role" \
    --condition=None >/dev/null
done

echo "== On-prem service account (worker + probe on the department VM)"
ONPREM="ctf-onprem@$PROJECT.iam.gserviceaccount.com"
gcloud iam service-accounts describe "$ONPREM" >/dev/null 2>&1 ||
  gcloud iam service-accounts create ctf-onprem --display-name="coe-ctf on-prem worker/probe"
for role in roles/pubsub.subscriber roles/logging.logWriter roles/monitoring.metricWriter; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$ONPREM" --role="$role" \
    --condition=None >/dev/null
done

BILLING=$(gcloud billing projects describe "$PROJECT" --format='value(billingAccountName)')
BILLING=${BILLING#billingAccounts/}

# Only Role A touches the repo; B and C work in the Console/gcloud and in their own repos.
echo "== Team IAM"
for who in ${ROLE_B_EMAILS:-}; do  # Role B: storage test, Cloud Function, monitoring, FinOps
  grant "$who" roles/viewer roles/logging.viewer roles/monitoring.editor \
    roles/cloudfunctions.developer roles/iam.serviceAccountUser roles/storage.objectAdmin
  gcloud billing accounts add-iam-policy-binding "$BILLING" --member="user:$who" \
    --role=roles/billing.viewer >/dev/null && echo "granted $who: billing.viewer"
done
for who in ${ROLE_C_EMAILS:-}; do  # Role C: on-prem VM, Compute VM, backup DR, restore test, k6
  grant "$who" roles/viewer roles/logging.viewer roles/compute.instanceAdmin.v1 roles/iam.serviceAccountUser \
    roles/cloudsql.admin roles/cloudscheduler.admin roles/workflows.editor roles/pubsub.editor
  gcloud storage buckets add-iam-policy-binding "$DR_BUCKET" --member="user:$who" \
    --role=roles/storage.objectAdmin >/dev/null
  gcloud iam service-accounts add-iam-policy-binding "$ONPREM" --member="user:$who" \
    --role=roles/iam.serviceAccountKeyAdmin >/dev/null && echo "granted $who: DR bucket, ctf-onprem keys"
done

echo "== Budget"
NAME="coe-ctf SDA"
if gcloud billing budgets list --billing-account="$BILLING" --format='value(displayName)' | grep -qxF "$NAME"; then
  echo "budget '$NAME' exists"
else
  # Credits are excluded, or the trial credit would hide all spend and no alert would ever fire.
  gcloud billing budgets create --billing-account="$BILLING" --display-name="$NAME" \
    --budget-amount="${BUDGET_THB}THB" --filter-projects="projects/$PROJECT" \
    --credit-types-treatment=exclude-all-credits \
    --threshold-rule=percent=0.5 --threshold-rule=percent=0.9 --threshold-rule=percent=1.0
fi
