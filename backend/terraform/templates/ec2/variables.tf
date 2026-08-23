variable "aws_region" {
  type        = string
  description = "AWS Region"
  default     = "us-east-1"
}

variable "ministack_endpoint" {
  type        = string
  description = "MiniStack endpoint URL"
  default     = "http://localhost:4566"
}

variable "instance_name" {
  type        = string
  description = "Name tag for the EC2 instance"
  default     = "minimal-ec2"
}

variable "instance_type" {
  type        = string
  description = "EC2 instance type"
  default     = "t2.micro"
}

variable "ami_id" {
  type        = string
  description = "AMI ID"
  default     = "ami-12345678"
}

variable "enable_postgres" {
  type        = bool
  description = "Create a MiniStack-managed PostgreSQL RDS instance"
  default     = false
}
