variable "project" {
  type    = string
  default = "even-aloe-517103-q3"
}

variable "region" {
  type    = string
  default = "asia-southeast1"
}

# Set to false only for `make destroy` after the presentation.
variable "deletion_protection" {
  type    = bool
  default = true
}

locals {
  api_sa    = "ctf-api@${var.project}.iam.gserviceaccount.com" # created by infra/bootstrap.sh
  dr_bucket = "${var.project}-dr"                              # created by infra/bootstrap.sh
}
