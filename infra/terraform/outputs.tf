###############################################################################
# Outputs
#
# Everything a beginner needs after `terraform apply`, without printing the
# database password.
###############################################################################

output "instance_id" {
  description = "EC2 instance id. Used by SSM and by Cost Explorer filters."
  value       = aws_instance.app.id
}

output "instance_public_ip" {
  description = "Elastic IP of the application host. Stable across stop/start."
  value       = aws_eip.app.public_ip
}

output "instance_public_dns" {
  description = "Public DNS name that resolves to the Elastic IP."
  value       = aws_eip.app.public_dns
}

output "ssh_command" {
  description = "Ready-to-paste SSH command, or null when SSH is disabled (the default: SSM only)."
  value       = local.ssh_enabled && var.ssh_key_name != "" ? "ssh -i ~/.ssh/${var.ssh_key_name}.pem ec2-user@${aws_eip.app.public_ip}" : null
}

output "ssm_start_session_command" {
  description = "Shell access without opening port 22. Requires AWS CLI v2 and the Session Manager plugin."
  value       = "aws ssm start-session --target ${aws_instance.app.id} --region ${var.aws_region}"
}

output "ssm_port_forward_command" {
  description = "Forward the local port 15432 to RDS through the instance, so psql can run from your laptop."
  value       = "aws ssm start-session --target ${aws_instance.app.id} --region ${var.aws_region} --document-name AWS-StartPortForwardingSessionToRemoteHost --parameters host=${aws_db_instance.postgres.address},portNumber=5432,localPortNumber=15432"
}

output "rds_endpoint" {
  description = "RDS endpoint (host:port) reachable only from inside the VPC."
  value       = aws_db_instance.postgres.endpoint
}

output "rds_address" {
  description = "RDS hostname without the port."
  value       = aws_db_instance.postgres.address
}

output "rds_port" {
  description = "RDS PostgreSQL port."
  value       = aws_db_instance.postgres.port
}

output "rds_database_name" {
  description = "Initial database name inside PostgreSQL."
  value       = var.db_name
}

output "rds_username" {
  description = "RDS master username (the password is only in TF_VAR_db_password)."
  value       = var.db_username
}

output "psql_command" {
  description = "psql connection string without the password; run it on the instance or over SSM port forwarding."
  value       = "psql \"host=${aws_db_instance.postgres.address} port=${aws_db_instance.postgres.port} dbname=${var.db_name} user=${var.db_username} sslmode=require\""
}

output "s3_backup_bucket" {
  description = "S3 bucket for pg_dump / app backups. Objects expire automatically."
  value       = aws_s3_bucket.backups.bucket
}

output "s3_backup_uri" {
  description = "s3:// URI of the backup bucket."
  value       = "s3://${aws_s3_bucket.backups.bucket}"
}

output "cloudwatch_log_group" {
  description = "CloudWatch log group with short retention."
  value       = aws_cloudwatch_log_group.app.name
}

output "budget_name" {
  description = "Monthly AWS Budget canary, or a note when budgets were disabled."
  value       = var.enable_budget ? aws_budgets_budget.monthly[0].name : "budget disabled (var.enable_budget = false)"
}

output "app_url" {
  description = "Where the app will answer once the frontend is running on the instance."
  value       = var.domain != "" ? "https://${var.domain}" : "http://${aws_eip.app.public_ip}"
}

output "connection_notes" {
  description = "Short reminders for day-to-day use."
  value = [
    "SSH is disabled by default. Use: aws ssm start-session --target ${aws_instance.app.id} --region ${var.aws_region}",
    "RDS is private. Use the SSM port-forwarding command above, then psql -h 127.0.0.1 -p 15432 -U ${var.db_username} -d ${var.db_name}",
    "When you are not using the stack, run: terraform destroy  (see infra/terraform/README.md)",
  ]
}
