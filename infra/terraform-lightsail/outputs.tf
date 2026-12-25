###############################################################################
# Outputs
###############################################################################

output "instance_name" {
  description = "Lightsail instance name."
  value       = aws_lightsail_instance.app.name
}

output "instance_ip" {
  description = "Static IPv4 address of the server. Create Cloudflare DNS A records pointing here."
  value       = aws_lightsail_static_ip.app.ip_address
}

output "ssh_command" {
  description = "SSH command after saving the deploy private key to ~/.ssh/tradealgo-lightsail.pem."
  value       = "ssh -i ~/.ssh/tradealgo-lightsail.pem ubuntu@${aws_lightsail_static_ip.app.ip_address}"
}

output "deploy_private_key" {
  description = "Private key for the Lightsail deploy user when Terraform generated the key pair (ssh_public_key was empty). Null when you supplied your own public key."
  value       = try(aws_lightsail_key_pair.deploy.private_key, null)
  sensitive   = true
}

output "backup_bucket" {
  description = "S3 bucket receiving nightly PostgreSQL dumps."
  value       = aws_s3_bucket.backups.bucket
}

output "budget_name" {
  description = "Monthly budget canary name (or disabled note)."
  value       = var.enable_budget ? aws_budgets_budget.monthly[0].name : "budget disabled"
}

output "next_steps" {
  description = "Short post-apply checklist."
  value = [
    "1. Cloudflare DNS: A @ -> ${aws_lightsail_static_ip.app.ip_address} (proxy OFF / DNS only), A admin -> ${aws_lightsail_static_ip.app.ip_address} (DNS only), optional CNAME www -> @.",
    "2. GitHub repo secrets: LIGHTSAIL_HOST=${aws_lightsail_static_ip.app.ip_address}, LIGHTSAIL_SSH_KEY=<private key>, ADMINER_PASSWORD=<choose a strong password>.",
    "3. GitHub repo variables: APP_DOMAIN=yourdomain.com and LIGHTSAIL_PUBLIC_KEY=<public key matching LIGHTSAIL_SSH_KEY>.",
    "4. Push to main (or run the 'Deploy Lightsail' workflow). It creates /opt/tradealgo/.env, starts the stack and prints the smoke-test URL.",
    "5. Adminer: https://admin.yourdomain.com (user from ADMIN_USER, default admin; password = ADMINER_PASSWORD).",
  ]
}
