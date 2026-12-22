resource "google_artifact_registry_repository" "images" {
  repository_id = "coe-ctf"
  location      = var.region
  format        = "DOCKER"

  cleanup_policies {
    id     = "keep-last-10"
    action = "KEEP"
    most_recent_versions {
      keep_count = 10
    }
  }
  cleanup_policies {
    id     = "delete-old"
    action = "DELETE"
    condition {
      older_than = "604800s" # 7 days
    }
  }
}

resource "random_password" "auth" {
  length  = 48
  special = false
}

locals {
  secrets = {
    BETTER_AUTH_SECRET  = random_password.auth.result
    DATABASE_URL        = "postgresql://${google_sql_user.app.name}:${random_password.db.result}@${google_sql_database_instance.main.private_ip_address}:5432/${google_sql_database.app.name}"
    S3_ACCESS_KEY       = google_storage_hmac_key.api.access_id
    S3_SECRET_KEY       = google_storage_hmac_key.api.secret
    SEED_ADMIN_PASSWORD = random_password.admin.result
  }
}

resource "google_secret_manager_secret" "app" {
  for_each  = nonsensitive(toset(keys(local.secrets)))
  secret_id = each.key
  replication {
    user_managed {
      replicas { location = var.region }
    }
  }
}

resource "google_secret_manager_secret_version" "app" {
  for_each    = google_secret_manager_secret.app
  secret      = each.value.id
  secret_data = local.secrets[each.key]
}

resource "google_secret_manager_secret_iam_member" "api" {
  for_each  = google_secret_manager_secret.app
  secret_id = each.value.id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${local.api_sa}"
}
