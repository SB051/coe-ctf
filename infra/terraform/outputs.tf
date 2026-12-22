output "sql_private_ip" { value = google_sql_database_instance.main.private_ip_address }
output "sql_connection_name" { value = google_sql_database_instance.main.connection_name }
output "uploads_bucket" { value = google_storage_bucket.uploads.name }
output "registry" { value = "${var.region}-docker.pkg.dev/${var.project}/${google_artifact_registry_repository.images.repository_id}" }
output "subnet" { value = google_compute_subnetwork.main.name }
output "secrets" { value = [for s in google_secret_manager_secret.app : s.secret_id] }
output "app_url" { value = "https://${local.domain}" }
