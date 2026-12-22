# Push to sda-gcp -> Cloud Build runs cloudbuild.yaml (same as make deploy).
# The connection ctf-github is made once by hand, because GitHub needs a browser OAuth:
#   gcloud builds connections create github ctf-github --region=asia-southeast1
resource "google_cloudbuildv2_repository" "app" {
  name              = "coe-ctf"
  location          = var.region
  parent_connection = "projects/${var.project}/locations/${var.region}/connections/ctf-github"
  remote_uri        = "https://github.com/SB051/coe-ctf.git"
}

resource "google_cloudbuild_trigger" "deploy" {
  name            = "deploy-sda-gcp"
  location        = var.region
  filename        = "cloudbuild.yaml"
  service_account = "projects/${var.project}/serviceAccounts/${local.build_sa}"

  repository_event_config {
    repository = google_cloudbuildv2_repository.app.id
    push {
      branch = "^sda-gcp$"
    }
  }

  substitutions = {
    _APP_URL = "https://${local.domain}"
  }
}
