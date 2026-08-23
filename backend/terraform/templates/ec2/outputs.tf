output "instance_id" {
  description = "ID of the created EC2 instance"
  value       = aws_instance.minimal_ec2.id
}

output "instance_arn" {
  description = "ARN of the created EC2 instance"
  value       = aws_instance.minimal_ec2.arn
}

output "instance_state" {
  description = "State of the EC2 instance"
  value       = aws_instance.minimal_ec2.instance_state
}

output "public_ip" {
  description = "Public IP address of the instance"
  value       = aws_instance.minimal_ec2.public_ip
}

output "private_ip" {
  description = "Private IP address of the instance"
  value       = aws_instance.minimal_ec2.private_ip
}

output "availability_zone" {
  description = "Availability zone where the instance is placed"
  value       = aws_instance.minimal_ec2.availability_zone
}

output "postgres_instance_id" {
  value = var.enable_postgres ? aws_db_instance.golang_postgres[0].id : ""
}

output "postgres_endpoint" {
  value = var.enable_postgres ? aws_db_instance.golang_postgres[0].endpoint : ""
}

output "postgres_port" {
  value = var.enable_postgres ? aws_db_instance.golang_postgres[0].port : 0
}
