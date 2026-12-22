# Global HTTPS load balancer -> serverless NEG -> ctf-web, guarded by Cloud Armor.
# ctf-web only accepts traffic from this LB; ctf-api only from inside the VPC (see cloudbuild.yaml).

resource "google_compute_global_address" "lb" {
  name = "ctf-lb-ip"
}

locals {
  # shortcut: nip.io maps the LB IP to a hostname so a Google-managed cert works without a domain; use a real domain if the team gets one.
  domain = "${google_compute_global_address.lb.address}.nip.io"
}

resource "google_compute_region_network_endpoint_group" "web" {
  name                  = "ctf-web-neg"
  region                = var.region
  network_endpoint_type = "SERVERLESS"
  cloud_run {
    service = "ctf-web"
  }
}

resource "google_compute_security_policy" "armor" {
  name = "ctf-armor"

  # OWASP rules at the lowest sensitivity. Admin routes are skipped: challenge HTML and flags look like XSS/SQLi.
  rule {
    action      = "deny(403)"
    priority    = 1000
    description = "OWASP SQLi"
    match {
      expr {
        expression = "evaluatePreconfiguredWaf('sqli-v33-stable', {'sensitivity': 1}) && !request.path.startsWith('/api/admin')"
      }
    }
  }
  rule {
    action      = "deny(403)"
    priority    = 1001
    description = "OWASP XSS"
    match {
      expr {
        expression = "evaluatePreconfiguredWaf('xss-v33-stable', {'sensitivity': 1}) && !request.path.startsWith('/api/admin')"
      }
    }
  }

  # A whole classroom can share one NAT IP, so the limit per IP is generous.
  rule {
    action      = "throttle"
    priority    = 2000
    description = "Rate limit per IP"
    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }
    rate_limit_options {
      conform_action = "allow"
      exceed_action  = "deny(429)"
      enforce_on_key = "IP"
      rate_limit_threshold {
        count        = 1000
        interval_sec = 60
      }
    }
  }

  rule {
    action      = "allow"
    priority    = 2147483647
    description = "Default allow"
    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }
  }
}

resource "google_compute_backend_service" "web" {
  name                  = "ctf-web-backend"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  security_policy       = google_compute_security_policy.armor.id
  backend {
    group = google_compute_region_network_endpoint_group.web.id
  }
  log_config {
    enable      = true
    sample_rate = 1
  }
}

resource "google_compute_url_map" "web" {
  name            = "ctf-web-lb"
  default_service = google_compute_backend_service.web.id
}

resource "google_compute_managed_ssl_certificate" "web" {
  name = "ctf-web-cert"
  managed {
    domains = [local.domain]
  }
}

resource "google_compute_target_https_proxy" "web" {
  name             = "ctf-web-https"
  url_map          = google_compute_url_map.web.id
  ssl_certificates = [google_compute_managed_ssl_certificate.web.id]
}

resource "google_compute_global_forwarding_rule" "https" {
  name                  = "ctf-web-https"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  ip_address            = google_compute_global_address.lb.id
  port_range            = "443"
  target                = google_compute_target_https_proxy.web.id
}

# Port 80 only redirects to HTTPS.
resource "google_compute_url_map" "redirect" {
  name = "ctf-web-redirect"
  default_url_redirect {
    https_redirect = true
    strip_query    = false
  }
}

resource "google_compute_target_http_proxy" "redirect" {
  name    = "ctf-web-http"
  url_map = google_compute_url_map.redirect.id
}

resource "google_compute_global_forwarding_rule" "http" {
  name                  = "ctf-web-http"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  ip_address            = google_compute_global_address.lb.id
  port_range            = "80"
  target                = google_compute_target_http_proxy.redirect.id
}
