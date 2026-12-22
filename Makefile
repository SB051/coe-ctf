# GCP (SDA project, branch sda-gcp). Run `infra/bootstrap.sh` once before the first `make plan`.
TF := terraform -chdir=infra/terraform

.PHONY: init plan apply deploy destroy logs

init:
	$(TF) init

plan: init
	$(TF) plan -out=tfplan

apply:
	$(TF) apply tfplan

# Build both images, migrate + seed Cloud SQL, deploy ctf-api and ctf-web (cloudbuild.yaml).
deploy:
	gcloud builds submit --config cloudbuild.yaml --region=asia-southeast1 \
	  --substitutions=_APP_URL=$$($(TF) output -raw app_url) .

# Turns deletion protection off first, then removes everything Terraform made.
destroy: init
	$(TF) apply -var deletion_protection=false
	$(TF) destroy -var deletion_protection=false

logs:
	gcloud logging read 'resource.type="cloud_run_revision"' --limit=50 --freshness=1h \
	  --format='table(timestamp, resource.labels.service_name, severity, textPayload)'
