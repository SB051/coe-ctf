# Solve / first-blood events published by the api. Message format: docs/pubsub-events.md.
# Subscriptions belong to the consumers, not to this file.
resource "google_pubsub_topic" "ctf_events" {
  name = "ctf-events"
}

resource "google_pubsub_topic_iam_member" "api_publisher" {
  topic  = google_pubsub_topic.ctf_events.name
  role   = "roles/pubsub.publisher"
  member = "serviceAccount:${local.api_sa}"
}
