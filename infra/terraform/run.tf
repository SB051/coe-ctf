# Cloud Build (make deploy) runs as ctf-build: push images, run the migrate job, deploy Cloud Run.
locals {
  build_sa = "ctf-build@${var.project}.iam.gserviceaccount.com" # created by infra/bootstrap.sh
  web_sa   = "ctf-web@${var.project}.iam.gserviceaccount.com"
}

resource "google_project_iam_member" "build" {
  for_each = toset([
    "roles/run.admin",
    "roles/artifactregistry.writer",
    "roles/logging.logWriter",
    "roles/storage.objectViewer", # read the uploaded source in gs://PROJECT_cloudbuild
  ])
  project = var.project
  role    = each.value
  member  = "serviceAccount:${local.build_sa}"
}

# Deploying a service that runs as ctf-api / ctf-web needs actAs on them.
resource "google_service_account_iam_member" "build_acts_as" {
  for_each           = toset([local.api_sa, local.web_sa])
  service_account_id = "projects/${var.project}/serviceAccounts/${each.value}"
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${local.build_sa}"
}

# Admin password for the seed, so the public demo does not keep the default one.
resource "random_password" "admin" {
  length  = 20
  special = false
}

data "google_project" "this" {}

# The GitHub connection for the trigger keeps its OAuth token in Secret Manager.
resource "google_project_iam_member" "cloudbuild_agent_secrets" {
  project = var.project
  role    = "roles/secretmanager.admin"
  member  = "serviceAccount:service-${data.google_project.this.number}@gcp-sa-cloudbuild.iam.gserviceaccount.com"
}
