# App uploads (avatars, challenge files, media). The api reaches it through the S3-compatible XML API.
resource "google_storage_bucket" "uploads" {
  name                        = "${var.project}-uploads"
  location                    = var.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = !var.deletion_protection
}

resource "google_storage_bucket_iam_member" "api_uploads" {
  bucket = google_storage_bucket.uploads.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${local.api_sa}"
}

# HMAC key = S3_ACCESS_KEY / S3_SECRET_KEY, acting as ctf-api.
resource "google_storage_hmac_key" "api" {
  service_account_email = local.api_sa
}
