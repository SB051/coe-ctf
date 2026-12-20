resource "google_compute_network" "vpc" {
  name                    = "ctf-vpc"
  auto_create_subnetworks = false
}

# Cloud Run (Direct VPC egress) and the Compute Engine VM live here.
resource "google_compute_subnetwork" "main" {
  name                     = "ctf-${var.region}"
  network                  = google_compute_network.vpc.id
  region                   = var.region
  ip_cidr_range            = "10.10.0.0/24"
  private_ip_google_access = true
}

# Private Service Access: lets Cloud SQL take a private IP inside the VPC.
resource "google_compute_global_address" "psa" {
  name          = "ctf-psa"
  purpose       = "VPC_PEERING"
  address_type  = "INTERNAL"
  prefix_length = 20
  network       = google_compute_network.vpc.id
}

resource "google_service_networking_connection" "psa" {
  network                 = google_compute_network.vpc.id
  service                 = "servicenetworking.googleapis.com"
  reserved_peering_ranges = [google_compute_global_address.psa.name]
}
