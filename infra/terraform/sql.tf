resource "google_sql_database_instance" "main" {
  name                = "ctf-pg"
  database_version    = "POSTGRES_17"
  region              = var.region
  deletion_protection = var.deletion_protection

  settings {
    edition                     = "ENTERPRISE" # shared-core tiers are not offered on Enterprise Plus
    tier                        = "db-f1-micro"
    availability_type           = "ZONAL"
    disk_type                   = "PD_SSD"
    disk_size                   = 10
    deletion_protection_enabled = var.deletion_protection

    ip_configuration {
      ipv4_enabled    = false
      private_network = google_compute_network.vpc.id
    }

    backup_configuration {
      enabled                        = true
      start_time                     = "19:00" # UTC = 02:00 Bangkok
      point_in_time_recovery_enabled = true
      transaction_log_retention_days = 7
      backup_retention_settings {
        retained_backups = 7
      }
    }
  }

  depends_on = [google_service_networking_connection.psa]
}

resource "google_sql_database" "app" {
  name     = "coe_ctf"
  instance = google_sql_database_instance.main.name
}

resource "random_password" "db" {
  length  = 32
  special = false # goes into a URL
}

resource "google_sql_user" "app" {
  name     = "coe"
  instance = google_sql_database_instance.main.name
  password = random_password.db.result
}

# Cloud SQL writes its daily DR exports (Role C) into the DR bucket.
resource "google_storage_bucket_iam_member" "sql_dr_writer" {
  bucket = local.dr_bucket
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_sql_database_instance.main.service_account_email_address}"
}
