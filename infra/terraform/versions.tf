terraform {
  required_version = ">= 1.9"

  # State bucket is created by infra/bootstrap.sh.
  backend "gcs" {
    bucket = "even-aloe-517103-q3-tfstate"
    prefix = "sda-gcp"
  }

  required_providers {
    google = { source = "hashicorp/google", version = ">= 6.0" }
    random = { source = "hashicorp/random", version = ">= 3.6" }
  }
}

provider "google" {
  project = var.project
  region  = var.region
}
